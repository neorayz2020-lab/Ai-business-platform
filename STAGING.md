# Staging

Staging is fully separate from the live app: its own Worker (`novablink-staging`) and its own Supabase project (`amqqopebuiuumnyvnwpv`).

- `node scripts/build-staging.mjs` writes `.staging/` (git-ignored). It replaces every production address and fails if one is left.
- Deploy: `cd .staging && npx wrangler deploy`. This publishes only the Worker named `novablink-staging`; the live Worker is `app`.
- Search engines are blocked with `robots.txt` and `X-Robots-Tag: noindex`.
- Edge functions: the staging entry file sets `globalThis.NOVA_APP_ORIGIN` and then imports the function from a pinned commit. Without it, functions use the production origin.
- Staging database: `supabase/schema.sql` followed by every file in `supabase/migrations/`, in name order.

## Order for a production release (owner approval required)

1. Apply the `20261223*` and `20261224*` migrations. The new profile screen saves to columns that do not exist before this step. `20261224110000` only aligns fresh databases with the live one.
2. Deploy the changed edge functions. The GitHub workflow skips this unless `SUPABASE_ACCESS_TOKEN` is set.
3. Merge to `main`, which publishes the website.

Known difference: the live database has `billing_webhook_events` and two extra `billing_subscriptions` columns that no file in this repository creates.

The retired `nb-selftest` function answers 410 in production. It can be deleted in the Supabase dashboard.
