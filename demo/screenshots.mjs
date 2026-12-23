// Produce the README image from the local demo with no external requests.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import sharp from 'sharp';

export async function capture(url) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const width = 390, height = 760, scale = 2, gap = 24, pad = 32;
  const W = scale * (width*3 + 2*gap + 2*pad), H = scale * (height + 2*pad);
  const layers = [];
  try {
    const page = await browser.newPage({ viewport: {width, height}, deviceScaleFactor: scale });
    await page.route('**/*', route => route.request().url().startsWith(url) ? route.continue() : route.abort());
    async function frame(index) {
      const png = await page.screenshot({ animations:'disabled' });
      const mask = Buffer.from(`<svg width="${width*scale}" height="${height*scale}">
        <rect width="100%" height="100%" rx="38" fill="white"/></svg>`);
      const input = await sharp(png).composite([{input:mask, blend:'dest-in'}]).png().toBuffer();
      layers.push({input, left: scale*(pad+index*(width+gap)), top:scale*pad});
    }
    await page.goto(url,{waitUntil:'networkidle'});
    assert.equal(await page.locator('a.dish').count(), 4);
    await frame(0);
    const search = page.getByRole('searchbox');
    await search.fill('tomato');
    assert.equal(await page.locator('a.dish').count(), 1);
    await page.locator('a.dish').click();
    await page.waitForLoadState('networkidle');
    for (const item of (await page.getByRole('checkbox').all()).slice(0,2)) await item.check();
    await frame(1);
    await page.getByRole('button',{name:'Cook mode'}).click();
    await page.getByRole('button',{name:'Next step'}).click();
    await page.getByRole('button',{name:'Next step'}).click();
    await frame(2);
  } finally {
    await browser.close();
  }
  const backdrop = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs><pattern id="tile" width="96" height="96" patternUnits="userSpaceOnUse">
    <rect width="96" height="96" fill="#dcdcc8"/><path d="M24 0v96M0 24h96" stroke="#fffaec" stroke-opacity=".28" stroke-width="48"/>
    </pattern></defs><rect width="100%" height="100%" fill="url(#tile)"/>
    ${layers.map(({left, top})=>`<rect x="${left-2}" y="${top-2}" width="${width*scale+4}" height="${height*scale+8}" rx="40" fill="#243d31" opacity=".18"/>`).join('')}
    </svg>`);
  await sharp(backdrop).composite(layers).png({palette:true, colours:256}).toFile('docs/cookbook.png');
}
