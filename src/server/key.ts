import { Postyard, PostyardApiError } from "@postyard-mail/sdk";

const NAME = "POSTYARD_API_KEY";
/** A key that can do more than mail must not be in a site. */
const MAIL_SCOPES = new Set(["mail.read", "mail.draft", "mail.send", "usage.read"]);
/** Functions, Edge Functions and the server of a framework. Not builds, where logs could show it. */
const SCOPES = ["functions" as const];
const PREVIEWS = ["deploy-preview" as const, "branch-deploy" as const];

interface Variable {
  key: string;
  values: { context: string }[];
}

/** The part of Netlify's client that this needs. It acts as the signed-in user. */
export interface EnvClient {
  getEnvironmentVariables(site: { accountId: string; siteId: string }): Promise<Variable[]>;
  createEnvironmentVariable(variable: NewVariable): Promise<unknown>;
  updateEnvironmentVariable(variable: NewVariable): Promise<unknown>;
  deleteEnvironmentVariable(variable: { accountId: string; siteId: string; key: string }): Promise<unknown>;
}

interface NewVariable {
  accountId: string;
  siteId: string;
  key: string;
  values: { value: string; context: "production" | (typeof PREVIEWS)[number] }[];
  isSecret: boolean;
  scopes: typeof SCOPES;
}

export interface KeyContext {
  client: EnvClient;
  siteId: string | null;
  teamId: string | null;
  netlifyToken: string | null;
}

/** What the settings page shows. The key itself never goes back to the browser. */
export interface KeyState {
  connected: boolean;
  /** Netlify's names of the contexts it is saved for, such as `production`. */
  contexts: string[];
  /** Saved for deploy previews and for branch deploys. */
  previews: boolean;
  /** Only right after saving. */
  canSend?: boolean;
}

/** GET, PUT and DELETE of the site's key. */
export async function handleKey(
  request: Request,
  { client, siteId, teamId, netlifyToken }: KeyContext,
  api: { baseUrl?: string } = {},
): Promise<Response> {
  if (!netlifyToken || !siteId || !teamId) return refuse(401, "Open this page from a project in Netlify.");
  const site = { accountId: teamId, siteId };

  // First, because Netlify checks here that the user may see the site.
  let existing: Variable | undefined;
  try {
    existing = (await client.getEnvironmentVariables(site)).find(({ key }) => key === NAME);
  } catch {
    return refuse(403, "Netlify did not allow reading the environment variables of this project.");
  }

  if (request.method === "GET") return Response.json(state(existing));
  if (request.method === "DELETE") {
    try {
      if (existing) await client.deleteEnvironmentVariable({ ...site, key: NAME });
    } catch {
      return refuse(403, "Netlify did not allow deleting the environment variable.");
    }
    return Response.json(state(undefined));
  }
  if (request.method !== "PUT") return refuse(405, "Method not allowed.");

  const body: { apiKey?: unknown; previews?: unknown } | null = await request.json().catch(() => null);
  const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
  if (!/^py_live_[\x21-\x7e]{1,200}$/.test(apiKey)) {
    return refuse(422, "This is not a Postyard API key. It starts with py_live_.");
  }
  let scopes: string[];
  try {
    scopes = (await new Postyard({ apiKey, ...api, timeoutMs: 8_000, maxRetries: 0 }).me.get()).scopes;
  } catch (error) {
    const rejected = error instanceof PostyardApiError && (error.status === 401 || error.status === 403);
    return rejected
      ? refuse(422, "Postyard does not accept this API key. It may be revoked.")
      : refuse(502, "Postyard did not answer. Nothing was saved; try again.");
  }
  if (!scopes.every((scope) => MAIL_SCOPES.has(scope))) {
    const what = scopes.every((scope) => MAIL_SCOPES.has(scope) || scope === "webhooks.manage") ? "webhooks" : "your account";
    return refuse(422, `This key can manage ${what}. Create one with the Read and draft preset.`);
  }

  const contexts = body?.previews === true ? (["production", ...PREVIEWS] as const) : (["production"] as const);
  const values = contexts.map((context) => ({ context, value: apiKey }));
  const variable = { ...site, key: NAME, values, isSecret: true, scopes: SCOPES };
  try {
    await (existing ? client.updateEnvironmentVariable(variable) : client.createEnvironmentVariable(variable));
  } catch {
    // Never saved in another way: without the secret flag or the scope, more people could read it.
    return refuse(403, "Netlify did not save the secret. Check your role and that your plan has scopes for variables.");
  }
  return Response.json({ ...state({ key: NAME, values }), canSend: scopes.includes("mail.send") } satisfies KeyState);
}

function state(variable: Variable | undefined): KeyState {
  const contexts = variable?.values.map(({ context }) => context) ?? [];
  const everywhere = contexts.includes("all");
  return {
    connected: variable !== undefined,
    contexts,
    previews: everywhere || PREVIEWS.every((context) => contexts.includes(context)),
  };
}

function refuse(status: number, message: string): Response {
  return Response.json({ error: message }, { status });
}
