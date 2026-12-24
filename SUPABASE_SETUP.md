# Supabase setup for NovaBuild AI

## Current status

The Supabase project is already configured in `config.js`, and the database migration has been applied. These tables were verified in the project: `public.profiles`, `public.agent_runs`, and `public.agent_tasks`. Row Level Security (RLS) is enabled on all three.

The remaining steps are to deploy the website, set the deployed URL in Supabase Auth settings, and test the full flow. Do not run the initial schema again unless you intentionally need to reconcile the database.

## 1. Deploy to Cloudflare Pages

1. Open https://dash.cloudflare.com/ and sign in.
2. Go to **Workers & Pages** → **Create application** → **Pages** → **Connect to Git**.
3. Connect GitHub and select `neorayz2020-lab/Ai-business-platform`.
4. Use production branch `main`, build command `exit 0`, and build output directory `/` (the repository root where `index.html` lives).
5. Deploy and copy the resulting Pages URL.

## 2. Configure Supabase Auth URLs

1. Open the Supabase project at https://supabase.com/dashboard/project/cpluijlgsuaamaycwojm.
2. Open **Authentication** → **URL Configuration**.
3. Set **Site URL** to the exact deployed Cloudflare Pages URL.
4. Add the same URL to **Redirect URLs** and save.

If email confirmation is enabled, signup may require a confirmation email. Do not disable security settings just to avoid an email problem; use a mailbox you can access.

## 3. Test the website

1. Open the deployed URL.
2. In **AI Agent Command Center**, create a test account or sign in.
3. Generate a sample plan and click **Save plan to account**.
4. Sign out and sign back in; confirm the account state persists.
5. If possible, test with a second test account and confirm it cannot see the first account's rows.
6. If a step fails, capture the exact error and check Supabase Auth/database logs.

Do not enter real customer information until privacy, retention, recovery, and security controls have been reviewed.

## Security notes

- `config.js` is browser-visible and may contain only the public project URL and publishable key.
- Never put database passwords, Supabase secret keys, service_role keys, or AI-provider keys in browser code.
- RLS must remain enabled. The database policies scope data to the signed-in user's ID, and task policies verify ownership of the linked run.

## Current limits

- The planner is rule-based, not a connected LLM.
- Saving stores a proposed plan and task rows; it does not enqueue or execute them.
- No server-side AI key, background worker, external integration, billing, or autonomous action is active.

## Backup AI providers (optional)

Gemini (`gemini_api_key`) is the main AI engine. When every Gemini model fails (quota or outage), the
functions `ai-assistant`, `business-agent`, `ad-strategist` and `business-trends` try these backups, in order,
only if their secrets exist (Supabase Dashboard → Edge Functions → Secrets):

1. Cloudflare Workers AI (`@cf/google/gemma-4-26b-a4b-it`): `CF_ACCOUNT_ID` and `CF_AI_TOKEN`
   (Cloudflare Dashboard → My Profile → API Tokens → Create Token → template "Workers AI").
   10,000 Neurons per day are free; more needs the Workers Paid plan.
2. Claude (`claude-haiku-5-5`): `ANTHROPIC_API_KEY`. `generate-website` already uses Claude first when this key is set.

Image generation (`generate-creative`) uses Gemini only. After adding a secret, redeploy the four functions.

### Claude: where the key goes and which model runs (Dec 2026)

The Claude API is billed per use (console.anthropic.com → Billing). A Claude Pro subscription does not include API use.
The same `ANTHROPIC_API_KEY` is needed in **two places**, because two different servers call Claude:

| Where | Secret | What uses it | Model (default) | Change model with |
|---|---|---|---|---|
| Supabase → Edge Functions → Secrets | `ANTHROPIC_API_KEY` | `generate-website` (sites + stores) | `claude-sonnet-5-5` | `CLAUDE_SITE_MODEL` |
| Cloudflare → Worker `app` → Settings → Variables and Secrets (type Secret) | `ANTHROPIC_API_KEY` | `/api/ai-text` (store bot catalogue, extra products, help bot backup) | `claude-haiku-5-5`; store catalogue: `claude-sonnet-5-5` | `CLAUDE_TEXT_MODEL`, `CLAUDE_PREMIUM_MODEL` |

- `generate-website` works inside a 46-second budget (phones drop longer requests): Claude alone for 15 s, then the
  Gemini models join and the first valid result wins. Gemini is only spent when Claude is slow or fails.
- Every `/api/ai-text` call costs one unit of the user's daily `text` quota. If the quota service cannot be reached,
  the request is answered by the free Workers AI model, never by the paid Claude API.
- No expensive model (Opus/Fable) is a default anywhere; use one only after checking cost on real tasks.

## Luxe website builder, daily AI quota and lead emails (Dec 2026)

Do these in order after merging the pull request:

1. **Database** — run `supabase/migrations/20261205_ai_daily_quota.sql` (SQL Editor or `supabase db push`).
   It adds `public.ai_usage` and `public.consume_ai_quota()`. Daily limits per signed-in user: 60 AI requests,
   15 research runs, 10 AI websites, 30 generated images. Change them inside the function if needed.
   Until it runs, the functions keep working with only the old in-memory limit (they log "AI quota check skipped").
2. **New function** — deploy `generate-site-images` (needs the existing `gemini_api_key`). It creates the hero,
   about and call-to-action photographs for AI websites and saves them in the `media` bucket under the user's folder
   (requires `20261203_media_library.sql`, already in the repo).
3. **Redeploy** `generate-website`, `ai-assistant`, `business-agent`, `ad-strategist`, `business-trends`,
   `generate-creative` (quota check + photo briefs) and `submit-site-lead` (owner email).
4. **Lead emails (optional but recommended)** — create a Resend account, add secret `RESEND_API_KEY`, and once you
   own a domain verify it in Resend and add `LEAD_EMAIL_FROM` (e.g. `NovaBuild AI <leads@your-domain.com>`).
   Without a verified domain Resend only delivers to the Resend account's own email address.
5. **Test** — sign in, build a site with "AI", wait for the photos, publish it, send the contact form from the
   published page, and check that the lead appears under "Leads & CRM" and the email arrives.

To switch every generated site back to the previous template, set `window.NOVABUILD_CLASSIC_SITES = true` in `config.js`.

## Admin screen, error log and account deletion (Dec 2026)

1. Run `supabase/migrations/20261205_admin_and_error_log.sql`, then make yourself admin (SQL editor):
   `insert into public.app_admins (user_id) select id from auth.users where email = 'YOUR_EMAIL';`
   A "ניהול המערכת" item then appears in the menu for that account only (the data function checks the list on the server).
2. Deploy the new function `delete-account` (verify_jwt on). It deletes the user's media files, then the auth user;
   all app tables cascade. The button is in "חשבון והתחברות" → "מחיקת החשבון".
3. Browser errors are reported by `error-monitor.js` to `public.log_client_error` (no form contents; emails, phone numbers
   and tokens are masked; 30-day retention) and shown in the admin screen.
4. Fill in the accessibility coordinator name and phone in `accessibility.html` and have a lawyer / accessibility
   consultant review it and the statement inside generated sites (`site-luxe.js`).

## Admin panel v2: actions and statistics (Dec 2026)

1. Run `supabase/migrations/20261206_admin_panel.sql` in the SQL editor (after the 20261205 migrations). Safe to run twice.
2. Deploy the new function `admin-user` (verify_jwt on). It blocks/unblocks users with the service-role key, only after
   checking `public.is_app_admin()` with the caller's own token. Admins cannot block themselves or other admins.
3. Redeploy `ai-assistant`, `business-agent`, `generate-website`, `ad-strategist` and `business-trends`: they now count
   which provider answered (Gemini / Cloudflare / Claude) through `public.log_ai_provider` (service role only; counts, no content).
4. The admin screen now has tabs: overview, users (search, block/unblock, reset daily AI quota, grant a manual plan
   for 30 days), sites & bots (take a site offline / back online, recent agent runs), AI usage (30-day chart, providers,
   top users), subscriptions & leads (lead COUNTS per business only — never names or contact details), and a log of
   every admin action plus app errors (`public.admin_actions`).

## Bot protection (Cloudflare Turnstile)

Order matters. Turning Supabase protection on before the site sends tokens blocks every sign-in.

1. Cloudflare dashboard → Turnstile → Add widget. Hostname `app.getnovabuild.workers.dev`, mode Managed.
2. Put the **Site key** (public) in `turnstileSiteKey` in `config.js` and release. Confirm the check appears when signing in on the live site.
3. Only then: Supabase → Authentication → Attack Protection → Enable Captcha protection → Turnstile, and paste the **Secret key** there. Never put it in this repository.
4. In a private window test sign-up, sign-in and password reset. If anything is stuck, turn the same switch off.

Staging uses Cloudflare's public test key; its Supabase project would need the matching test secret `1x0000000000000000000000000000000AA`.
