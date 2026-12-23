# Model policy and launch verification (December 2026)
Current repository routing, **not proof of production usage**:
- Website Edge function prefers configured Claude site model (`CLAUDE_SITE_MODEL`, currently fallback literal `claude-sonnet-5-5`), then races configured Gemini models, and finally Cloudflare and the Worker.
- Dedicated catalog agent now used for new stores; it uses Worker text route with high-quality setting (configured Claude premium model if quota allows; Cloudflare fallback).
- New code returns the model/provider actually selected; a missing key/unavailable model is an explicit error, never a disguised starter website.
- `NOVABUILD_AI_PROVIDER=cloudflare-only` in **both** Worker and generate-website Edge environment constrains routing (including Edge → Worker fallback) to Cloudflare; default `auto` preserves current routing. No change to production credentials, model, billing, or deploy. Restore `auto` to roll back routing.
- Cloudflare Workers AI has a quota/allocation, not a guarantee of zero charges. Check provider dashboard/plan and alerting before intended evaluation. Browser must never hold service or LLM API secrets.

## Quality benchmark
Use the same factual business descriptions for a barber, law office and restaurant; compare three plans from each candidate, with only test-owned assets. Score actual returned model and valid schema, specificity/faithfulness (no invented facts), visual diversity, service-image relevance, 390px/1440px screenshots, latency and measured provider spend. No live paid calls made for this branch. Fixture tests exercise controlled responses, not model quality.
- Barber: haircuts and beard shaping by appointment; do not invent staff or prices.
- Legal: contract review and small business law, consultations by appointment; do not invent qualifications or results.
- Restaurant: Mediterranean dishes; menu with supplied items only, no made-up prices or opening hours.
Use staging or a dedicated test account, run provider variants only after budget approval, remove test projects. Recommendation until measured: retain validated multi-provider fallback; test Cloudflare-only for cost-sensitive draft workflow and premium Claude only if superior quality/outcomes justify measured price.
