# Postyard extension for Netlify

> **Status:** 0.1.0, not published on Netlify yet. Built with Netlify's CLI and tested with a stand-in for its API, not
> inside Netlify.

Saves a [Postyard](https://postyard.dev) API key as the secret `POSTYARD_API_KEY` of a Netlify project, with a short
settings page. What users read is in [details.md](details.md).

| File | What it is |
|---|---|
| `extension.yaml` | Name, slug and the settings page. Permission scopes are not in it: Netlify's SDK 5.0.5 does not read them from there. They are set in Netlify when the extension is created: environment variables only |
| `src/server/key.ts` | Reads, saves and deletes the variable |
| `src/endpoints/key.ts` | Its endpoint, `/api/key`, with the signed-in user's Netlify token |
| `src/ui` | The settings page |

How the key is handled:

- Netlify's API is asked first, as the signed-in user: without access to the project nothing else happens.
- The key is checked with `GET /v1/me`. A key that can do more than mail is refused.
- It is saved as a secret with the Functions scope, for production, and for previews only when chosen. If Netlify
  refuses that, it is not saved at all.
- It is never sent back to the browser, stored elsewhere or logged.

## Develop

```sh
pnpm install
pnpm typecheck && pnpm test
npm install --global netlify-cli   # `pnpm build` runs `netlify build --offline`, without an account
pnpm build
```

`pnpm dev` shows the page inside Netlify, and only for an extension that is published there.

Report a security problem as [SECURITY.md](SECURITY.md) says.

## License

[MIT](LICENSE)
