import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { recipes } from './recipes.mjs';

// Seed only a brand-new database. No owner token, worker, or external model is used.
const dir = await mkdtemp(join(tmpdir(), 'cookbook-demo-'));
process.env.DATA_DIR = dir;
for (const key of ['KANTERLABS_LOGIN', 'KANTERLABS_KEY', 'OWNER_HASH', 'JOB_CHANNEL', 'WORKER_KEY']) {
  delete process.env[key];
}
const screenshots = process.argv.includes('--screenshots');
const server = await createServer({
  server: { host: '127.0.0.1', port: screenshots ? 4174 : 5173, strictPort: true }
});
async function close() {
  await server.close();
  await rm(dir, { recursive: true, force: true });
}
try {
  const { save } = await server.ssrLoadModule('/src/lib/server/store.ts');
  const { empty } = await server.ssrLoadModule('/src/lib/recipe.ts');
  for (const item of recipes.toReversed()) {
    const recipe = { ...empty, ...item, ingredients: item.ingredients.join('\n'), steps: item.steps.join('\n') };
    save(randomUUID(), 0, recipe, null, false, true);
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  await server.listen();
  if (screenshots) {
    const { capture } = await import('./screenshots.mjs');
    await capture(server.resolvedUrls.local[0]);
    await close();
  } else {
    console.log('Demo cookbook · four local recipes · Ctrl+C to stop');
    server.printUrls();
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, close);
  }
} catch (err) {
  await close();
  throw err;
}
