# How do we recover a paid order?

The restored shop can show Asha’s first order. She also has a receipt for a second order, and the provider shows that it captured the money. If an operator presses “place order” again, what would checkout be asked to do? The missing fact is in the shop’s recovered database. The payment already happened. [Verifying the restore](43-verifying-a-restore.md)

Read these fictional records side by side. The amounts use paise, the smallest unit for INR in this fixture.

| Asha’s copy of the shop receipt | Provider’s saved charge record |
|---|---|
| Receipt R-502, order 502, merchant reference `shop-502`, charge `ch_shop_502` | Charge `ch_shop_502`, merchant’s order reference `shop-502` |
| Customer 1, two TEA packs at 1,200 each, accepted delivery to `8 Market Square` | Captured in full, 2,400 INR minor units |
| Total 2,400 paise in INR | No order line or accepted delivery address supplied |

Match the references first. Two orders can cost the same amount. Check the capture status, currency and arithmetic next. These records support writing one order line and linking the existing charge. Dispatch time is still unknown. If the receipt is missing, the operator can report the capture and request more evidence. Guessing Asha’s usual destination would invent an accepted fact.

## What happens on the second pass?

In the lab a single operator writes the supported order and its payment link in one database transaction. A repeat compares all accepted facts and references. If they agree, show the existing order. If they disagree, preserve the evidence and record what needs review. Count the local orders *and* the outgoing charge requests. An operator could return the right row while issuing a second charge. [Transactions](https://www.postgresql.org/docs/17/tutorial-transactions.html) · [Recovering a request’s result](32-request-replay.md)

Stripe can retrieve a charge using its ID. An API v1 idempotency key has a different lifetime: Stripe can prune keys once they are at least 24 hours old, and using a pruned key can start a new request. Even a recent retry cannot supply a missing shop receipt if the provider never held its contents. Here the operator has the saved charge extract, so reconciliation needs no provider request. [Retrieve a charge](https://docs.stripe.com/api/charges/retrieve) · [Idempotent requests](https://docs.stripe.com/api/idempotent_requests)

Run the repair twice, then decide three workshop cases with equal amounts. Which evidence would make you leave a booking unresolved? [Lab 44](../labs/44-recovering-a-paid-order/README.md)
