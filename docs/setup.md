# Deployment guide

For a preview, use [the local demo](../README.md#try-it-locally). This guide describes a separate deployment with your own domain, storage and identity provider. The public source includes the application and worker. Supply your own infrastructure and credentials.

## Web service

Build the [Dockerfile](../Dockerfile) with a Git revision for health reporting.

```sh
docker build --build-arg REVISION="$(git rev-parse HEAD)" -t cookbook:local .
```

The build runs the browser and connector tests before packaging the server. Chromium is confined to the test stage. The runtime uses Node 22, SQLite and libheif.

- Persist `/data` with write access for the container’s Node user. The application stores recipes, revisions and photos in `cookbook.sqlite`.
- Supply the five settings below through your runtime environment or mount a read-only JSON object at `/run/cookbook/settings.json`. When mounted, the file takes precedence for all five settings. Keep it out of the repository and the build context.
- Route HTTPS to the web listener on port 8080. Preserve the exact Host header. Restrict the worker listener on port 8081 to a private connection. Never route that port through public ingress.
- Protect `/owner` and all its descendants with Cloudflare Access and an explicit allow rule for the owner. The server independently checks the signed assertion. Keep public recipe pages, OAuth discovery, token exchange and `/mcp` outside this browser login rule.

| Setting | Value |
| --- | --- |
| `ORIGIN` | Public HTTPS origin, without a trailing slash |
| `ACCESS_ISSUER` | Exact Cloudflare Access team issuer URL |
| `ACCESS_AUD` | Audience of the owner Access application |
| `OWNER_HASH` | Lowercase hexadecimal SHA-256 digest of your lowercased owner email, without a newline |
| `WORKER_KEY` | A randomly generated secret shared only with your import worker, at least 32 characters |

Check `/readyz` for HTTP 200 and the expected `x-cookbook-revision` header. Confirm that anonymous readers cannot open the owner editor or reach the internal job endpoint. The database starts empty. Back it up using SQLite’s online backup facilities and test restores separately.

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
