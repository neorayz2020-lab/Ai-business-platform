// Read-only production smoke check. Run: node tests/launch-smoke.mjs [base URL]
import assert from 'node:assert/strict';

const origin = new URL(process.argv[2] || 'https://app.getnovabuild.workers.dev/').origin;
const html = /^text\/html\b/i;
const image = /^image\//i;
let failed = 0;

async function request(path, contentType) {
  const options = { redirect: 'manual', signal: AbortSignal.timeout(15_000) };
  const url = new URL(path, origin);
  let response = await fetch(url, options);
  // Cloudflare redirects /privacy.html and /terms.html to extensionless paths.
  if ([301, 302, 303, 307, 308].includes(response.status)) {
    const location = response.headers.get('location');
    await response.body?.cancel();
    assert.ok(location, 'redirect is missing its destination');
    const next = new URL(location, url);
    assert.equal(next.origin, origin, 'unexpected cross-origin redirect');
    response = await fetch(next, options);
  }
  const type = response.headers.get('content-type') || '';
  if (response.status !== 200 || !contentType.test(type)) {
    await response.body?.cancel();
    throw new Error(`expected HTTP 200 with ${contentType}; got ${response.status} (${type || 'no content type'})`);
  }
  return response;
}

async function check(path, type, verify) {
  try {
    const response = await request(path, type);
    if (verify) await verify(response);
    else await response.body?.cancel();
    console.log(`PASS ${path}`);
  } catch (error) {
    failed++;
    console.error(`FAIL ${path}: ${error.message}${error.cause?.code ? ` (${error.cause.code})` : ''}`);
  }
}

await check('/', html, async response => {
  const page = await response.text();
  assert.match(page, /<title>NovaBuild AI\b/);
  assert.match(page, /id=["']quickPrompt["']/);
});
await Promise.all([
  check('/app.js', /^(?:application|text)\/(?:x-)?javascript\b/i),
  check('/styles.css', /^text\/css\b/i),
  check('/privacy.html', html, async response => {
    const page = await response.text();
    assert.match(page, /<title>[^<]*(?:פרטיות|Privacy)/i);
  }),
  check('/terms.html', html, async response => {
    const page = await response.text();
    assert.match(page, /<title>[^<]*(?:תנאי שימוש|Terms)/i);
  }),
  check('/manifest.webmanifest', /^application\/(?:manifest\+json|json)\b/i, async response => {
    const manifest = await response.json();
    assert.equal(manifest.name, 'NovaBuild AI');
    assert.equal(manifest.display, 'standalone');
    for (const size of ['192x192', '512x512']) {
      const icon = manifest.icons?.find(item => item.sizes === size && item.purpose !== 'maskable');
      assert.ok(icon?.src, `missing ${size} app icon`);
      const url = new URL(icon.src, origin);
      assert.equal(url.origin, origin, 'app icon must be same-origin');
      await check(url.pathname + url.search, image);
    }
  }),
]);
if (failed) process.exitCode = 1;
