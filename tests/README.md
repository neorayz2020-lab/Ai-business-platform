# NovaBuild tests

| Test | Run | What it proves |
|---|---|---|
| `ai-text.test.mjs` | `node tests/ai-text.test.mjs` | Worker `/api/ai-text`: models, quota, fallbacks |
| `generate-website.test.mjs` | `node --experimental-strip-types --no-warnings tests/generate-website.test.mjs` | Site engine time budget, Claude/Gemini hedge, validation |
| `design-learning.test.mjs` | `node --experimental-strip-types --no-warnings tests/design-learning.test.mjs` | Preference precedence, user/project isolation in generation, SSRF/robots, no saving without approval |
| `sql/design-learning-rls.sql` | local Postgres: `psql -f sql/supabase-stubs.sql -f ../supabase/migrations/20261211000000_ai_design_learning.sql -f sql/design-learning-rls.sql` | Row Level Security between users, projects, admin |
| `ui/design-learning-ui.py` | serve the repo on :8765, then `python3 tests/ui/design-learning-ui.py` (Playwright + Chrome) | Teaching panel, review-before-save, change preview, approve, manager (mocked Supabase) |

## Meta (Facebook / Instagram) connection security
- `node --experimental-strip-types --no-warnings tests/social-meta.test.mjs` — signed one-time state, callback replay, cross-account attack blocked, claim single-use, appsecret_proof on every Graph call, encrypted tokens, honest "no pages", Business Portfolio pages, rate limits.
- `python3 tests/ui/social-connect-ui.py` (needs `python3 -m http.server 8765` in the repo root) — the claim is removed from the address bar and sent once.

## Product photo compatibility
- `node --test tests/product-photo-compatibility.test.mjs` uses mocked browser decoding/storage to verify original preservation, conversion bounds, HEIC fallback, mixed batches and user isolation.
- `python3 tests/ui/site-and-product-photos-ui.py` needs a local Chromium executable; it checks the real form and actual PNG decoding at 390px and 1440px with mocked storage. Neither test replaces an authenticated iPhone Safari upload followed by a new anonymous storefront visit.

## Campaign composer

- `python3 tests/ui/campaign-posts-ui.py` exercises real canvas PNG export, editable drafts, owner photograph replacement, format selection, sharing fallback and English controls at 390px/1440px, entirely offline with a local fixture. Native iOS sharing and AI image generation require separate live tests.
## WordPress (disposable real runtime)
- `NOVA_WP_PLAYGROUND_CLI=/path/to/node_modules/.bin/wp-playground-cli bash tests/wordpress-live-local.sh` runs a local-only real WordPress REST fixture with the official CLI 3.1.72, a generated temporary application password, actual read/edit/undo and media upload. Production code still rejects loopback, and this test is not evidence of a public HTTPS scanner or deployed app.
- `node --test tests/external-wordpress.test.mjs` checks pinned HTTPS/DNS/redirect denial, owner-bound encryption and cross-tenant denial upstream of WordPress.
