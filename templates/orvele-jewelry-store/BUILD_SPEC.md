# NovaBuild AI implementation brief: premium jewelry ecommerce

Build a complete, responsive jewelry store based on the ORVÈLE source reference in this directory. This is a store template/reference, not a generic landing page.

## Brand and visual direction
- Brand name: ORVÈLE Jewelry Studio (editable by the store owner).
- Hebrew-first UI with full RTL support; optional English language toggle.
- Luxury editorial aesthetic: near-black, warm ivory, muted champagne gold, understated thin borders, generous spacing, premium serif headlines, subtle transitions, no emojis, no cluttered cards.
- Generate fresh original jewelry photography for the new store. Do not rely on Base44-hosted image URLs or reuse reference screenshots as product content.
- Responsive from small iPhones through desktop.

## Required storefront
1. Announcement bar (shipping offer / promotion).
2. Header with logo/wordmark, navigation, search, cart badge, and mobile menu.
3. Hero with original editorial image, clear headline, concise copy, and shop CTA.
4. Benefits row (shipping, secure checkout, returns/exchanges, product quality) configurable by owner.
5. Catalog with search, category filters, featured products, sort options, product cards, prices and optional compare-at prices.
6. Product details with multiple images, description, material, size/variant selection, SKU, stock status, quantity, related products, and add-to-cart.
7. Cart drawer/page with quantity edits, remove item, subtotal, shipping estimate/free-shipping progress, and checkout CTA.
8. Checkout with customer name, phone, email, address, delivery option, order summary, shipping, and payment through a configured provider. Show no fake success state.
9. Editorial lookbook section, brand-story section, newsletter signup, contact links, FAQ, shipping/returns/privacy/terms pages, footer.
10. SEO title/description, canonical URL support, Open Graph data, accessible labels, keyboard navigation, image alt text, and fast mobile layout.

## Store admin
- Secure admin-only route, not merely a hidden link.
- Product CRUD and inventory management.
- Category, target audience (women/men/unisex), product image uploads, price, compare-at price, SKU, stock, active/featured state, and sort order.
- Order list and order detail with customer, items, totals, payment status, fulfillment status, date, and admin status updates.
- Never expose all customer/order data to regular users. Enforce authorization in backend and database RLS.

## Data and integration requirements
- Use NovaBuild's existing Supabase project/schema and backend conventions; inspect current entities and functions before adding migrations.
- Create or adapt product, order, order-item, and newsletter/contact data structures without damaging existing site-builder functionality.
- The browser may calculate a preview subtotal, but the server must re-read product prices and stock and calculate the final total.
- Use a server-side function to create a pending order and initiate payment with a configured payment provider. Verify provider callback/webhook before marking paid.
- Never store card details. Never hardcode secrets in browser code or commit credentials.
- If no payment provider is configured, show a clear 'checkout not activated' message and keep the store in preview mode. Do not claim an order/payment succeeded.
- Add rate limiting, validation, anti-spam protection, error states, loading states, empty states, and order confirmation only after verified success.
- Avoid external Base44 SDK/runtime dependency in the generated output.

## Acceptance criteria
- The site builder recognizes prompts such as 'build me a jewelry store' as ecommerce, not a brochure website.
- The generated store contains actual catalog, product details, cart, checkout flow, admin inventory, and orders.
- Demo/sample content is clearly marked and editable.
- No button is decorative or silently fake; unconfigured external actions clearly explain that they are not activated.
- Build/lint checks pass and the mobile/RTL flow is tested.
- Preserve all existing NovaBuild functionality and use a small, reversible change set.
