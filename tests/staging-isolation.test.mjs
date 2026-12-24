import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { build, hasLive, STAGING } from '../scripts/build-staging.mjs';

test('staging build uses only the staging Worker, database and origin', async () => {
  const { out } = await build();
  const files = (await readdir(out, { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && /\.(js|html|toml|txt|xml|css)$|_headers$/.test(f.name));
  assert.ok(files.length > 60);
  for (const f of files) assert.equal(hasLive(await readFile((f.parentPath || f.path) + '/' + f.name, 'utf8')), false, f.name);
  assert.match(await readFile(out + '/wrangler.toml', 'utf8'), /^name = "novablink-staging"$/m);
  assert.match(await readFile(out + '/public/config.js', 'utf8'), new RegExp(STAGING.ref));
  assert.match(await readFile(out + '/public/config.js', 'utf8'), /turnstileSiteKey: '1x00000000000000000000AA'/);
  assert.match(await readFile(out + '/public/publish-site.js', 'utf8'), new RegExp(STAGING.ref + '.*submit-site-lead'));
  const pub = await readdir(out + '/public');
  for (const secret of ['worker.js', 'supabase', 'tests', 'external-shopify-worker.js']) assert.ok(!pub.includes(secret), secret);
});

test('edge functions default to production and accept a staging origin only from server code', async () => {
  for (const name of await readdir(new URL('../supabase/functions/', import.meta.url))) {
    const src = await readFile(new URL('../supabase/functions/' + name + '/index.ts', import.meta.url), 'utf8');
    if (name === 'text-backup') { assert.doesNotMatch(src, /workers\.dev|cpluijlgsuaamaycwojm|Access-Control/, name); continue; } // server to server only: no address to isolate
    assert.match(src, /NOVA_APP_ORIGIN \|\| "https:\/\/app\.getnovabuild\.workers\.dev"/, name);
  }
});
