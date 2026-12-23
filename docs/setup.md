# Deployment guide

For a preview, use [the local demo](../README.md#try-it-locally). This guide describes a separate deployment with your own domain, storage and identity provider. The public source includes the application and worker. Supply your own infrastructure and credentials.

## Web service

Build the [Dockerfile](../Dockerfile) with a Git revision for health reporting.

```sh
docker build --build-arg REVISION="$(git rev-parse HEAD)" -t cookbook:local .
```

The build runs the browser and connector tests before packaging the server. Chromium is confined to the test stage. The runtime uses Node 22, SQLite and libheif.

- Persist `/data` with write access for the container’s Node user. The application stores recipes, revisions and photos in `cookbook.sqlite`.
- Supply the three service settings below through your runtime environment or mount a read-only JSON object at `/run/cookbook/settings.json`. When mounted, the file takes precedence for all three service settings. Keep it out of the repository and the build context.
- Route HTTPS to the web listener on port 8080. Preserve the exact Host header. Restrict the worker listener on port 8081 to a private connection. Never route that port through public ingress.
- Set up the [owner sign-in bridge](#owner-sign-in) before starting the production server. Public recipe pages and ChatGPT discovery remain accessible without an owner session.

| Setting | Value |
| --- | --- |
| `ORIGIN` | Public HTTPS origin, without a trailing slash |
| `OWNER_HASH` | Lowercase hexadecimal SHA-256 digest of your lowercased owner email, without a newline |
| `WORKER_KEY` | A randomly generated secret shared only with your import worker, at least 32 characters |

Check `/readyz` for HTTP 200 and the expected `x-cookbook-revision` header. Confirm that anonymous readers cannot open the owner editor or reach the internal job endpoint. The database starts empty. Back it up using SQLite’s online backup facilities and test restores separately.

## Owner sign-in

The deployment uses KanterLabs single sign-on. The [bridge](../owner-bridge/bridge.mjs) is an adapter to an existing single-owner gateway. The gateway itself is a separate service. The demo and automated tests work without it.

The cookbook sends a random browser challenge to the bridge. The bridge checks an authenticated **owner** session via a Cloudflare service binding. It posts a signed, audience-bound proof back to `/auth/kanterlabs`. Only the initiating browser can redeem that proof, once, within 45 seconds. The app issues a local session lasting at most 15 minutes, bounded by the remaining gateway lifetime. Only the bridge handles shared session cookies.

For an equivalent deployment, use HTTPS and keep the bridge and cookbook on the same registrable domain. The bridge must be on the existing login host so passkeys and gateway cookies work.

| Worker binding | Purpose |
| --- | --- |
| `GATEWAY` | Service binding to the trusted login gateway. See [the contract tests](../owner-bridge/test-bridge.mjs) for the session response. |
| `LOGIN_URL` | Absolute HTTPS URL of the bridge on the gateway origin, including the exact path |
| `COOKBOOK_ORIGIN` | Public cookbook origin, matching `ORIGIN` |
| `SIGNING_KEY` | Secret binding containing a private P-256 JWK for ES256 signatures |

Mount a read-only `/run/cookbook/owner.json` with `issuer` equal to `LOGIN_URL` and `publicKey` set to the corresponding public JWK object. Alternatively, set `KANTERLABS_LOGIN` and `KANTERLABS_KEY` (public JWK as JSON) in the server environment. Keep private signing material out of the application. If using a different identity provider, adapt the bridge’s session check to your provider’s verified owner identity and test it before exposing the site.

## Optional import worker

Manual editing works without the worker. To enable extraction, run [luna.py](../worker/luna.py) with Python 3 on a trusted host. Give it a private `CREDENTIALS_DIRECTORY` containing two read-only files. The file `codex` contains a credential for your Responses API provider. The file `queue` contains the same secret as `WORKER_KEY`.

Configure `COOKBOOK_QUEUE` with the private job URL ending in `/internal`. Configure `LUNA_RESPONSES_URL` and `LUNA_MODEL` for your provider. The defaults expect a local Responses API proxy and the Luna model. Your chosen model must support image inputs and strict JSON schema output. Only use trusted endpoints over HTTPS or protected local connections. Source photos and extracted text are sent to the configured model for transcription.

## Optional ChatGPT connection

On your HTTPS deployment, open `/owner/chatgpt` and follow the instructions to register your own `/mcp` URL in ChatGPT. This requires an account that supports custom MCP servers. The authorization server accepts ChatGPT’s pinned client metadata and redirect URI. Sign in as the owner and review the requested permissions.

Use `recipes.read` for search and retrieval, including private drafts on request, and `recipes.create` for saving drafts. No tool publishes, edits or deletes a recipe. Disconnect from the owner page to revoke grants. Keep `connections.sqlite` separate from recipe backups so a content restore cannot reactivate revoked credentials.

Run the read-only discovery test against your own origin after deployment.

```sh
COOKBOOK_ORIGIN=https://cookbook.example.org node tests/discovery.mjs
```
