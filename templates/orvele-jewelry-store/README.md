# ORVÈLE Jewelry Store — source reference for NovaBuild AI

This folder contains source files read from the user's existing Base44 ORVÈLE jewelry storefront and copied into NovaBuild AI as a reusable implementation reference. It is not yet a deployed or fully migrated store.

## Design to preserve

- Premium minimalist jewelry brand: ORVÈLE / Jewelry Studio.
- Hebrew-first, RTL, responsive on mobile and desktop.
- Near-black / warm ivory / muted gold palette, refined serif headings, thin borders, generous whitespace, editorial photography.
- Announcement strip, centered brand header, navigation, search, cart count, large editorial hero.
- Benefits strip, searchable and filterable catalog, product cards with price/compare-at price, editorial image section, brand story, newsletter section, footer.
- Slide-out cart with quantity controls, subtotal, free shipping threshold, checkout details modal.
- Separate /admin store-management experience for products, stock, and order statuses.

## Files in this folder

- reference/src/routes/index.jsx: storefront page and component wiring.
- reference/src/routes/admin.jsx: admin page for products and orders.
- reference/src/components/oro/*: page sections, product grid, cart, and checkout.
- reference/src/lib/oro-catalog.js: demo products, categories, money formatting, and image references.
- reference/src/oro.css: storefront design system and responsive styles.
- reference/base44/entities/Product.jsonc and Order.jsonc: original data models and access rules.

## Important migration fixes

1. Do not copy the Base44 SDK dependency or call base44.entities.* in the new NovaBuild output. Replace it with the platform's existing Supabase-backed product/order services and authenticated admin permissions.
2. Do not reuse the media.base44.com image URLs as permanent assets. Generate or upload new original jewelry/editorial images into the app's supported media storage and update the catalog URLs.
3. The original checkout is explicitly a demo. It does not create an order or charge a payment method. In NovaBuild, persist an order securely through a server-side function and connect an Israeli payment provider only after its credentials and merchant account are configured. Never collect or store card numbers directly.
4. Validate stock and prices server-side at checkout; never trust client-submitted totals.
5. Store orders with customer details, items, quantity, amount in ILS, payment status, fulfillment status, and timestamps. Restrict customer data and admin routes using authorization and database RLS.
6. Product management must support create/edit/activate/deactivate, category, audience (women/men/unisex), description, price, compare-at price, image, SKU, stock, featured flag, and sort order.
7. Keep a demo mode clearly labeled until real product data, payment, orders, shipping, email notifications, privacy/returns policies, and mobile checkout are verified end-to-end.

## Intended use

Use these files as the visual and feature reference when implementing a jewelry/ecommerce site through NovaBuild AI. Build it into the existing site-builder pipeline rather than creating a disconnected demo or replacing unrelated NovaBuild features. Preserve the source layout and interaction patterns, but adapt its backend to NovaBuild's existing stack.
