# FARHA DIGITAL — Multi-Vendor Marketplace

## Deploying the database (Supabase)
Run in the Supabase SQL editor (after the existing migrations):

```
supabase/migrations/20261215_multi_vendor_marketplace.sql
```

The migration is idempotent and **does not touch existing users, gifts, templates or orders data**.
It extends `orders` / `order_items` with nullable/defaulted columns and creates:
`product_categories, seller_applications, sellers, stores, products, commissions, seller_wallets,
wallet_transactions, withdrawal_requests, coupons, coupon_usages, product_reviews` + indexes + RLS.

## Flows
| Actor | Path | What |
|---|---|---|
| Visitor | `/marketplace`, `/marketplace/[slug]`, `/stores/[slug]` | Explore, search, filter by occasion/category/price, preview (images + video), reviews |
| Buyer | product page → `/orders/[orderNumber]` | Server-priced order (+coupon), submit payment reference/receipt, customize gift after payment confirmation, download design files, review |
| Buyer | `/dashboard/purchases` | All purchases and statuses |
| Seller applicant | `/sell` | Apply (store name, slug, phone, description) |
| Seller | `/seller/*` | Stats, products CRUD (submit for review / draft / pause / delete), orders, wallet & withdrawals, store coupons, store identity & payout details |
| Owner | `/owner/market?tab=…` | Applications, sellers (commission per seller, suspend), product moderation, categories, review moderation, orders (confirm/reject payment, refund), customers, withdrawals, manual settlements, coupons, settings |

## Money rules (all server-side)
* Amounts are integer piasters; commission rates are basis points (1500 = 15%).
* Commission rate = seller's custom rate, otherwise `default_commission_bps`. Snapshotted on each order item.
* Example: 200 EGP at 15% → platform 30 EGP, seller 170 EGP.
* **Seller coupon** → commission on paid amount. **Platform coupon** → seller earns on full price; platform absorbs the discount.
* Buyer uploading a receipt only moves the order to `under_review`. Funds are recorded **only** when the owner confirms receipt.
* On confirmation: one `commissions` row per item, seller `pending` balance credited, ledger row appended.
* After `earnings_hold_days`, earnings move `pending → available` (lazily on dashboard views, or by the owner).
* Withdrawal request reserves `available → reserved`; owner approves, then marks as paid with a real transfer reference (`reserved → withdrawn`) or rejects (`reserved → available`).
* Refunds reverse the commission from the seller's balance. Manual settlements adjust `available` with a mandatory note.
* Every wallet mutation runs in a transaction with `SELECT … FOR UPDATE` and is written to the append-only `wallet_transactions` ledger.
* Sellers have **read-only** RLS on finance tables and all seller queries are scoped by `seller_id`.


## Wallet platform (security layer)
See `SECURITY.md` and `supabase/migrations/20261220_wallet_library_security.sql`.

* Customers top up manually (`/wallet`), the owner verifies the transfer and credits the
  wallet from `/owner/wallet`. No gateway, no webhook, no auto-credit.
* Purchases run through `buy_product()` (price from DB, idempotency key, no overdraft).
* Test suite: `npx vitest run tests/security.test.ts` (17 checks / 13 required scenarios).
* Demo data for previews: `npx tsx --tsconfig tsconfig.json scripts/seed-demo.ts`
  (admin@farha.local / seller@farha.local / customer@farha.local — never in production).
