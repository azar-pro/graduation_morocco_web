# Graduation Morocco | Commercial launch log — 2026-12-25

Release decision: HOLD. No production changes authorized. Only synthetic data in demo-graduation-morocco for automated checks. Never put service account files or customer records in the repository.

## P0 — order safety

- Web work is stacked on #7 (dependency lock, server APIs, idempotency, admin rules). Review bilingual #3 separately against the new forms. Check CI on each revision.
- Implemented in draft: exact SKU and options on individual/group forms, catalog and interval checks (lib/catalog.ts), transactions in both API routes and lib/inventory.ts, stock restoration on cancellation with history in lib/admin-data.ts. Quantities are per product, shared across its variants. One size per group. Missing sale quantity or rental capacity closes that mode. Verify actual counts and outstanding legacy bookings before cutover. Do not duplicate old reservations.
- Delivery uses configured active city records only. Verify all city names and fees, including Fes, payment and deposit settings, contacts, shop hours and policies with owner. No guessed stock or automatic catalog seed.
- Shared database: Web expects privileged server checkout. Flutter draft #3 still writes directly and its rules are incompatible. Keep one authority. Do not deploy either ruleset independently. Before release migrate Flutter order submission, tracking and inventory-changing admin actions to the same authority and test legacy orders. Do not expose service credentials in mobile clients.
- Required checks: npm ci, audit, lint, build, existing Firestore rules and request protection tests, scripts/catalog.test.mjs and scripts/checkout.test.mjs on emulator. Test cancellation twice, simultaneous bookings, configured payments, old order visibility, refunds, late returns, offline retry, uploads, unauthorized access. Check CI evidence in PR.
- Confirm staging domain and isolated Firebase, auth redirects and server account match, private handling of group rosters and customer imagery. Verify tracking confidentiality, hosting limits, upload policy and credential scopes. No production testing.
## P1 — daily operations

- Products: review editor, order, photos, sizes and AR/EN content with staff. Add per-variant allocation where required, rental calendar, late return alerts and reconciliation. Confirm turnaround time.
- Orders: verify status/payment history, admin search, filters, exports, receipts/invoices, reporting, notifications, support, policies, content and discount controls.
- Verify bilingual RTL/LTR, responsive layouts, keyboard navigation, image performance and links in Chrome, Firefox and Safari. Confirm canonical host in robots and sitemap.
## P2

- Tune media sizes and page performance with staging measurements. Review trends after launch.
## Release and rollback

Before approval record both SHAs, deployed rules/indexes, hosting configuration and backup location privately. Obtain verified database backup and rehearse restore in isolation. Freeze new orders during cutover and reconcile counters, active rentals and payments. Smoke-test before reopening. On failure pause intake, restore last compatible app/server/rules set together, preserve post-cutover orders and reconcile inventory before reopening. Never blindly overwrite live orders. Production merge and deployment require explicit owner approval.

2026-12-25: Web CI 51784130354 passed catalog, rules, request protection, lint and build. Dependency gate failed. Resolve locked transitive dependencies and rerun all checks including checkout isolation.

2026-12-25: CI 51784478332 passed both build and audit after updating cross-spawn, tar and websocket-driver. 13 moderate and 1 low notices remain. RentalCalendar.tsx uses scheduledAt timestamps and the 24-hour contract. Group quotes, stale price rejection, bank transfer plan reset, early return release and additional tests follow. Admin UX and cancellation/return flows still need isolated browser acceptance.

2026-12-25: Owner confirmed independent rental capacity and a 24-hour interval. Run 51784707461 passed both jobs including bank rental and group purchase. Flutter draft #3 now sends managed items (rentalCapacity field present) to a verified HTTPS STORE_ORIGIN with /order?sku= and blocks managed direct checkout. Legacy paths remain incompatible with web rules. Keep mobile managed checkout closed until the owner verifies the host and both clients pass staging. Web selects an available purchase first, otherwise rental, and never substitutes a different SKU.

Tracking hardening: app/api/track requires both the exact order number and local phone and only returns status plus order number. Updated firestore.rules, TrackingClient, lib/tracking, request protection and emulator tests. Verify trusted client IP at the host. Legacy Flutter lookup must switch to web tracking before rules cutover.

2026-12-25: Run 51785255476 passed server tracking checks. The new default build targets demo-graduation-morocco on loopback (Firestore 8080, Auth 9099). Start emulators locally, build without NEXT_PUBLIC_STORE_ENV and run with GCLOUD_PROJECT=demo-graduation-morocco and FIRESTORE_EMULATOR_HOST=127.0.0.1:8080. No real credentials. Browser tests require local Chrome and PLAYWRIGHT_CORE set as in CI. External uploads disabled in demo. Only after release approval set NEXT_PUBLIC_STORE_ENV=production at build and runtime, with matching server-only credentials. Do not set production environment for previews. Review possible automatic deployment integrations before any merge.
GroupOrderClient now parses one pasted column locally instead of uploading public spreadsheets. Existing attachment records unchanged. Review old file access separately.

2026-12-25: Run 51785702223 passed isolated Chrome SKU and tracking at 390 and 1366 px. Added Auth emulator on 9099, admin product lifecycle tests and explicit acceptance, maintenance and mode checks for both API routes. Confirm settings/shop fields before allowing traffic. No live accounts used.
