# Shane’s Cookbook

Turn a photo of a recipe card or a link into a recipe you can cook from on your phone. Review the quantities, publish when ready, then check off ingredients and follow one step at a time.

[Visit the cookbook](https://cookbook.shanekanterman.dev) · [Run the demo](#try-it-locally) · [Explore the code](#inside-the-app)

![Three mobile screenshots showing the illustrated recipe library, a pasta recipe with ingredients checked off, and step three of cook mode](docs/cookbook.png)

## Try it locally

With Node.js 22.22 or later and npm installed, run the following commands.

```sh
git clone https://github.com/KanterLabs/cookbook.git
cd cookbook
npm ci
npm run demo
```

Open [127.0.0.1:5173](http://127.0.0.1:5173). Search for **basil**, open **Burst Tomato Pasta**, check off the spaghetti, and switch to **Cook mode**. Refresh the page to pick up where you left off.

The demo creates four sample recipes in a temporary SQLite database. It runs on your computer without an account, model credentials, or a separate database server. Press Ctrl+C to close it. The screenshots above use this demo. The [live cookbook](https://cookbook.shanekanterman.dev) only shows recipes the owner has published.

## From a handwritten card to dinner

1. **Capture.** The owner can upload up to six photos, paste a recipe link, or combine the two. The importer reads structured recipe data when a page provides it.
2. **Review.** A separate Python worker asks Luna to extract ingredients, times and instructions. Unclear measurements and conflicting sources are flagged in a private draft. The owner can compare the original, edit and preview.
3. **Publish.** Readers get a stable recipe link. Changes stay private until the next publication. Original scans and extraction notes stay out of the public recipe.
4. **Cook.** See amounts like **2 tbsp olive oil** right in the directions and in Cook mode. When a step omits a measurement, the reader can fill it in from a clear ingredient match. For divided ingredients, a label such as “⅓ cup total” covers the whole recipe. Check off ingredients, keep the screen on where supported, or print a copy. Progress stays in the browser for that recipe revision.

## ChatGPT integration

The included [MCP server](src/lib/server/connector.ts) lets the owner search by ingredient, read a recipe, and save a new private draft from a conversation. For example, “Save this as a draft and give me the review link.” The owner decides what goes public in the cookbook.

The local demo is for readers. Owner access, model imports and the ChatGPT connection require [a configured deployment](docs/setup.md).

## Inside the app

| Area | Implementation |
| --- | --- |
| Library and cook mode | [Svelte components](src/lib/Reader.svelte) and browser storage |
| Recipe revisions and search | [SQLite, WAL and FTS5](src/lib/server/store.ts) |
| Photos and public links | [Image normalization and URL checks](src/lib/server/sources.ts) |
| Extraction | [Python worker](worker/luna.py) with schema-constrained Responses API output |
| Owner access | [KanterLabs sign-in](owner-bridge/bridge.mjs) and [one-use session proofs](src/lib/server/owner-login.js) |
| ChatGPT | [Streamable HTTP](src/routes/mcp/+server.ts), [OAuth with PKCE](src/lib/server/chat-auth.js) and revocable scopes |

## Verify a change

```sh
npx playwright install chromium
npm run check
npm run build
npm test
node tests/links.mjs
node owner-bridge/test-bridge.mjs
```

Tests use temporary databases, a local identity issuer and synthetic recipes. They cover mobile layouts, imports, publication, cook mode progress and the owner-authorized MCP flow across a restart. Run `npm run demo:shots` to regenerate the screenshot from the local demo.
