/* Builds an isolated staging copy in .staging/ . Production files are never modified.
   Every production address is replaced; the build FAILS if one is left, so staging can never write to live data. */
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.staging');
export const STAGING = {
  ref: 'amqqopebuiuumnyvnwpv',
  key: 'sb_publishable_n5U37IHsrzS2NqxOZHQ_1w_bBwr_UJL', // public browser key by design
  origin: process.env.NOVA_STAGING_ORIGIN || 'https://novablink-staging.getnovabuild.workers.dev',
};
const LIVE = { ref: 'cpluijlgsuaamaycwojm', key: 'sb_publishable_dBk-aeHuSykZdSqB8XKwSQ_gU2uJQCO', origin: 'https://app.getnovabuild.workers.dev' };
export const toStaging = (text) => text.replaceAll(LIVE.ref, STAGING.ref).replaceAll(LIVE.key, STAGING.key).replaceAll(LIVE.origin, STAGING.origin);
export const hasLive = (text) => Object.values(LIVE).some((v) => text.includes(v));

const SERVER = new Set(['worker.js', 'external-sites-worker.js', 'external-wordpress-worker.js', 'external-shopify-worker.js']);
const PUBLIC = /\.(js|css|html|txt|xml|webmanifest|jpg|png|svg)$/;
const TEXT = /\.(js|css|html|txt|xml|webmanifest|svg)$/;

async function put(from, to) {
  await mkdir(path.dirname(to), { recursive: true });
  if (!TEXT.test(from)) return cp(from, to);
  const text = toStaging(await readFile(from, 'utf8'));
  if (hasLive(text)) throw new Error('Production address left in ' + from);
  await writeFile(to, text);
}
async function tree(dir) {
  const items = await readdir(path.join(root, dir), { withFileTypes: true });
  return (await Promise.all(items.map((i) => i.isDirectory() ? tree(path.join(dir, i.name)) : [path.join(dir, i.name)]))).flat();
}

export async function build() {
  await rm(out, { recursive: true, force: true });
  const top = (await readdir(root, { withFileTypes: true })).filter((i) => i.isFile()).map((i) => i.name);
  const assets = [...top.filter((n) => PUBLIC.test(n) && !SERVER.has(n)), ...await tree('icons'), ...await tree('templates')];
  for (const f of assets) await put(path.join(root, f), path.join(out, 'public', f));
  // The Worker plus every local module it imports (some, such as vector-logos.js, are also public browser files).
  const server = new Set(SERVER);
  for (const f of server) {
    await put(path.join(root, f), path.join(out, f));
    for (const m of (await readFile(path.join(root, f), 'utf8')).matchAll(/(?:from|import)\s*['"]\.\/([^'"]+)['"]/g)) server.add(m[1]);
  }
  // The live Turnstile key works only on the live address. Staging uses Cloudflare's public always-passes test key.
  const cfg = path.join(out, 'public', 'config.js'), key = /turnstileSiteKey: '[^']*'/;
  const cfgText = await readFile(cfg, 'utf8');
  if (!key.test(cfgText)) throw new Error('turnstileSiteKey is missing from config.js');
  await writeFile(cfg, cfgText.replace(key, "turnstileSiteKey: '1x00000000000000000000AA'"));
  const headers = toStaging(await readFile(path.join(root, '_headers'), 'utf8'));
  if (hasLive(headers)) throw new Error('Production address left in _headers');
  await writeFile(path.join(out, 'public', '_headers'), headers + '\n/*\n  X-Robots-Tag: noindex, nofollow\n');
  await writeFile(path.join(out, 'public', 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  const live = await readFile(path.join(root, 'wrangler.toml'), 'utf8');
  const toml = live.replace(/^name = .*$/m, 'name = "novablink-staging"').replace(/^directory = .*$/m, 'directory = "public"');
  if (!/^name = "novablink-staging"$/m.test(toml) || !/^directory = "public"$/m.test(toml)) throw new Error('Could not derive the staging Worker config');
  await writeFile(path.join(out, 'wrangler.toml'), toml);
  return { assets: assets.length, out };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify({ ...await build(), origin: STAGING.origin }));
