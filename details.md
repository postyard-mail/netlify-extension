Connect a project to [Postyard](https://postyard.dev), email on your own domains for people and AI agents. The
extension saves a Postyard API key as a secret environment variable, so that the functions of the project can read mail
and write drafts.

## What it does

- Checks the key with Postyard and saves it as `POSTYARD_API_KEY`: secret, with the Functions scope, for production.
- Saves it for deploy previews and branch deploys too, if you choose that.
- Refuses keys that can manage your Postyard account.
- Adds nothing to your builds and your site.

## Set up

1. In the [Postyard app](https://app.postyard.dev), open **Agents & API > API keys** and create a key with the
   **Read and draft** preset, limited to the domains the project may use. The API can also limit a key to single mailboxes.
2. In Netlify, open your project, choose **Postyard** in its navigation, paste the key and save it.
3. Install the SDK with `npm install @postyard-mail/sdk`, set `INBOX_TOKEN` to a long random string for the function below,
   and redeploy.

```ts
// netlify/functions/inbox.ts
import { Postyard } from "@postyard-mail/sdk";

export default async (request: Request) => {
  // Anyone can call the address of a function: answer only who has the token.
  const token = process.env.INBOX_TOKEN;
  if (!token || request.headers.get("authorization") !== `Bearer ${token}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const postyard = new Postyard({ apiKey: process.env.POSTYARD_API_KEY! });
  const { items } = await postyard.conversations.list({ unread_only: true });
  return Response.json(items.length);
};
```

## Requirements and limits

- A Postyard account, and a role in Netlify that may change environment variables.
- A Netlify plan with scopes for environment variables. The key is never saved without its secret flag and scope.
- Not saved for local development: put a key of its own in your `.env` file.
- **Remove key** deletes the variable in every context, after you confirm it. Revoke the key in Postyard as well.

## Help

[Postyard's guide](https://api.postyard.dev/llms.txt) or support@postyard.dev.
