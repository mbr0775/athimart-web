# Customer orders and seller inbox

Customers use the existing cart and Cash on Delivery checkout. Approved sellers
open **Incoming orders** in their seller navigation or dashboard. Each seller
sees only their own purchased items, item subtotal, and the customer's delivery
details for those orders. Preparation advances from **New order → Accepted →
Preparing → Ready for dispatch**. Customers see each seller's preparation and
purchased items in **My orders**. Both pages refresh every 30 seconds while
visible and offer manual refresh.

Preparation is separate from the existing overall order and delivery-shipment
lifecycle. Sellers cannot change prices, collect payment, mark the whole order
delivered, or prepare another seller's items. Closed orders cannot be advanced.
Ownerless official-store products retain the administrator dispatch workflow.

The seller workspace uses `seller_order_inbox` and `advance_seller_order`.
The migration is `supabase/migrations/20261121043718_seller_order_inbox.sql`.

## Production application

Applied on December 20, 2026, to `athimartmobile`, project
`rawwckfkugrcodpvvffc`, through the authenticated Supabase SQL Editor after
user approval. The editor reported `Success. No rows returned`.
The applied query is saved at:
https://supabase.com/dashboard/project/rawwckfkugrcodpvvffc/sql/f9453980-4307-40b9-8ec2-94eaf0a6c1c9

Do not rerun the initial migration against this project: its tables and functions
already exist. Future schema changes need a new migration.

Production stores `order_items.product_id` as text and `products.id` as UUID.
The routing function validates and casts the snapshot identifier before the
indexed product lookup. It reads production `price` and `total` snapshots as
well as the alternate column names supported by the migration. Legacy items
without a matching product and without a seller retain the existing admin flow.
The existing vendor-assignment and item-protection triggers remain in place.

Sensitive reads and guarded transitions live in the non-exposed
`athimart_private` schema with explicit ownership checks, fixed search paths and
restricted execution grants. Authenticated clients can select participating
fulfillment and line records but cannot write them directly. Preparation updates
lock the parent order and fulfillment and check the expected status. Retrying a
committed transition is harmless; stale and out-of-sequence writes fail. Routing
shares the checkout transaction, so failures roll back the checkout as well.

## Verification

- Nine transactional PostgreSQL tests passed, including production-shaped text
  identifiers, the existing vendor trigger, purchase snapshots, seller isolation,
  anonymous denial, blocked and pending sellers, status transitions and rollback.
- Both new tables have row-level security enabled.
- Anonymous inbox access is denied; authenticated inbox execution is allowed.
- Direct authenticated fulfillment updates are denied.
- `route_new_order_items_to_sellers` is enabled on `order_items`.
- The approved seller's live dashboard loaded stock, order and delivered-unit
  figures without the previous missing-function error. Its inbox loaded the
  expected empty state and status filters. No production test purchase was made.

## Coverage

Routing begins with new order-item inserts after this migration. Existing order
history is not backfilled by inferring ownership from current products. Historical
orders remain in the existing admin flow. The sales overview counts quantities
from routed orders whose parent status is delivered or completed, excludes
cancelled/refunded orders, and reports currencies separately. It is sales before
fees, not a settlement or payout balance.
