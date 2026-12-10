# NovaBuild tests

| Test | Run | What it proves |
|---|---|---|
| `ai-text.test.mjs` | `node tests/ai-text.test.mjs` | Worker `/api/ai-text`: models, quota, fallbacks |
| `generate-website.test.mjs` | `node --experimental-strip-types --no-warnings tests/generate-website.test.mjs` | Site engine time budget, Claude/Gemini hedge, validation |
| `design-learning.test.mjs` | `node --experimental-strip-types --no-warnings tests/design-learning.test.mjs` | Preference precedence, user/project isolation in generation, SSRF/robots, no saving without approval |
| `sql/design-learning-rls.sql` | local Postgres: `psql -f sql/supabase-stubs.sql -f ../supabase/migrations/20261211000000_ai_design_learning.sql -f sql/design-learning-rls.sql` | Row Level Security between users, projects, admin |
| `ui/design-learning-ui.py` | serve the repo on :8765, then `python3 tests/ui/design-learning-ui.py` (Playwright + Chrome) | Teaching panel, review-before-save, change preview, approve, manager (mocked Supabase) |
