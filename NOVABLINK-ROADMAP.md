# NovaBlink AI: product roadmap
Your Business. Powered by Intelligence.

The target is an international business operating system: one mobile-first workspace for an AI business manager, web and commerce, marketing, sales and service, and operations. Treat this as the target, not a list of live capabilities. Keep the existing project and preserve working customer flows.

## Verified baseline and gaps (2026-12-21)
- The public signup screen loads. Website and store generation, a product dashboard, and lead management exist in source. An existing public shop responded anonymously. This does not establish that signup, generation, publication and ordering work in sequence on a new account.
- The AI store builder saves draft products with zero stock by design. Catalog publication requires an active, priced product in stock. A copyable link was visible before publication. Sharing is gated on both the public store and at least one anonymously visible active product. Local integration tests cover publication, retry, anonymous access and return to draft; they do not prove an authenticated run against live ORO.
- The store order flow represents a request awaiting merchant approval, not a card charge. Payment providers, shipping automation and domain setup are separate launch gates.
- The only verified implementation of an official social publishing connector in the repository is Meta (Facebook/Instagram); actual merchant access still depends on account configuration. Google Ads and TikTok exist as planning channels, not live integrations. Do not display fake connections or metrics.
- There are separate lead and business assistant components; a shared business manager coordinating action, approvals, revenue and expenses is not verified. Commercial plan billing and native apps are not verified.

## Current focus (21 December)
- Improve the builders for any business; do not work on the specific ORO store. Test service websites and shops on desktop and mobile using owner-supplied content and clearly labelled fixtures.
- Verify the shop owner can upload real product photos, select a cover, save the gallery and see it in the storefront. Include a signed-in storage check in a dedicated test account before release.
- Product photo compatibility: browser-side conversion of oversized JPEG/PNG/WebP and HEIC when supported, with clear fallback instructions. Keep the media bucket limit at 5 MiB; preserve original small files. A genuine iPhone HEIC and a large JPEG still need signed-in Safari and anonymous storefront verification.
- Distinguish deterministic render tests from a live AI run and commercial readiness.

## Delivery sequence and acceptance
1. **Store and site reliability.** In a dedicated test account on phone and desktop: sign up, build a simple shop from Hebrew, edit a single product's real price and stock, publish, open in a private browser, add a variant to cart and verify a test order reaches that shop's owner. Verify the site-to-lead flow similarly. No live charge. Compare output against a curated boutique design rather than claiming a general quality level from a mock.
2. **One next action for a nontechnical owner.** Keep separate presets for a service business and a shop, with one goal, a preview and approval. Preserve existing expert options beneath the guided path. Track test completion, time and where people need help. Pilot before paid acquisition.
3. **Marketing channels.** Google Ads Search first for intent-driven local services; TikTok first for short visual creative when appropriate. Create/test each official integration in the provider's test environment. Distinguish planning, account connected, drafts, approved publishing and confirmed results. Approvals must show the channel, destination/account, creative, schedule and maximum total spend. Never spend or add a paid service without approval. TikTok organic posting and paid ads are separate integrations.
4. **Lead-to-sale loop.** Bring real form leads into the CRM, track attribution where possible, give manual review and handoff before automating messages. Add WhatsApp Business and cart recovery subject to official permissions and customer messaging rules.
5. **Business manager and operational safeguards.** Build on reliable shared events and account-scoped data. Add decisions, budgets, reporting, audit trail, model routing and unit costs, backups and restore exercises, role-based permissions and privacy review. Test account isolation, authorization, rollback and accessibility before expanding.
6. **Commercial rollout.** Start with limited free access and a proposed ₪199/month PRO plan, not a claim of live billing. Validate conversion and gross margin before scaling: 100, 500, then 1,000 paying customers, then internationalization. Native mobile apps and wider locale coverage follow verified mobile web workflows.

Official onboarding: [Google Ads API testing](https://developers.google.com/google-ads/api/docs/best-practices/testing), [TikTok Ads Marketing API](https://ads.tiktok.com/resources/help/article/marketing-api?lang=en), [TikTok organic posting audit](https://developers.tiktok.com/docs/en/content-posting-api-get-started).
