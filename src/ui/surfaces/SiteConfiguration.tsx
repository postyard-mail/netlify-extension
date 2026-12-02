import { useNetlifyExtensionUIFetch } from "@netlify/sdk/ui/react";
import {
  Alert,
  Button,
  ButtonGroup,
  Card,
  CardLoader,
  CardTitle,
  Checkbox,
  Form,
  FormFieldSecret,
  Link,
  SiteConfigurationSurface,
} from "@netlify/sdk/ui/react/components";
import { useEffect, useState } from "react";
import { z } from "zod";
import type { KeyState } from "../../server/key.ts";

const Fields = z.object({ apiKey: z.string().min(1), previews: z.boolean() });

const CONTEXTS: Record<string, string> = {
  all: "all deploy contexts",
  production: "production",
  "deploy-preview": "deploy previews",
  "branch-deploy": "branch deploys",
  branch: "a branch",
  dev: "local development",
};

function savedFor(contexts: string[]): string {
  const names = new Intl.ListFormat("en").format([...new Set(contexts.map((context) => CONTEXTS[context] ?? context))]);
  return names ? `A key is saved for ${names}.` : "The variable exists, without a key.";
}

export const SiteConfiguration = () => {
  const fetch = useNetlifyExtensionUIFetch();
  const [state, setState] = useState<KeyState>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);

  const call = async (init?: RequestInit) => {
    setError(undefined);
    setBusy(true);
    try {
      const response = await fetch("/api/key", init);
      const body = await response.json();
      if (response.ok) setState(body);
      else setError(body.error);
    } catch {
      setError("The extension did not answer. Try again.");
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => void call(), []);

  if (!state && !error) return <CardLoader />;
  return (
    <SiteConfigurationSurface>
      <Card>
        <CardTitle>Postyard API key</CardTitle>
        <p>
          Saved as the secret POSTYARD_API_KEY for this project&apos;s functions. In Postyard, open{" "}
          <Link href="https://app.postyard.dev/developer/api-keys">Agents &amp; API &gt; API keys</Link>{" "}
          and create a key with the Read and draft preset, limited to the domains this project may use.
        </p>
        {error && <Alert type="error">{error}</Alert>}
        {state?.connected && (
          <Alert type="success">
            {savedFor(state.contexts)} Saving one here replaces it in every context. Redeploy to use a new one.
          </Alert>
        )}
        {state?.canSend && <Alert type="warn">This key can send mail. A Read and draft key cannot.</Alert>}
        <Form
          schema={Fields}
          defaultValues={{ apiKey: "", previews: state?.previews ?? false }}
          disabled={busy}
          submitButtonLabel={state?.connected ? "Replace key" : "Save key"}
          onSubmit={(fields) => call({ method: "PUT", body: JSON.stringify(fields) })}
        >
          <FormFieldSecret name="apiKey" label="API key" accessibleCopyName="API key" required />
          <Checkbox
            name="previews"
            label="Also in deploy previews and branch deploys"
            helpText="Code in a pull request can then use the key."
          />
        </Form>
        {state?.connected && !removing && (
          <Button variant="danger" disabled={busy} onClick={() => setRemoving(true)}>
            Remove key
          </Button>
        )}
        {state?.connected && removing && (
          <>
            <Alert type="warn">
              This deletes POSTYARD_API_KEY in every context. Functions lose access to your mail with the next deploy. The
              key itself stays valid until you revoke it in Postyard.
            </Alert>
            <ButtonGroup>
              <Button variant="danger" loading={busy} onClick={() => call({ method: "DELETE" }).then(() => setRemoving(false))}>
                Delete the variable
              </Button>
              <Button level="secondary" disabled={busy} onClick={() => setRemoving(false)}>
                Cancel
              </Button>
            </ButtonGroup>
          </>
        )}
      </Card>
    </SiteConfigurationSurface>
  );
};
