# Lab 44 · Account for a captured charge

Run [setup.sql](setup.sql) in a disposable database. It resets `course_recovery44` and gives you the recovered order 501 plus two independent fictional records. One shop, one merchant account, one operator and one full capture per paid order are the bounds of this exercise. Each order here has one line. The provider is offline. Its simulated outgoing request log starts empty. [Article](../../articles/44-recovering-a-paid-order.md)

```sql
SET search_path = course_recovery44, pg_catalog;
SELECT * FROM orders;
SELECT * FROM receipts;
SELECT * FROM captures;
```

Match the order reference and charge ID. Write down which source establishes the delivery address, whether payment was captured, and the quantity the shop accepted. Predict the order rows, payment links and request count after two passes.

Run [solution.sql](solution.sql). It defines the local reconciliation function and makes the first pass. An existing conflicting row or incomplete evidence produces a review reason. Now repeat the same operation.

```sql
SELECT course_recovery44.reconcile('ch_shop_502');
SELECT * FROM course_recovery44.orders ORDER BY order_id;
SELECT * FROM course_recovery44.payment_links;
SELECT * FROM course_recovery44.unresolved;
SELECT count(*) FROM course_recovery44.provider_requests;
```

Expect `already recovered`, 501 still at `2 Old Wharf`, and one 502 for customer 1 at `8 Market Square` with two TEA packs at 1,200 paise each. Expect one link from 502 to R-502 and ch_shop_502, zero unresolved cases and zero charge requests. The saved order and link commit together. The provider captures table is evidence from outside the restored shop.

## Independent transfer

After setup and solution, run [transfer.sql](transfer.sql) to start a fresh W9 case. It resets the lab’s evidence and result tables. The slip records a Saturday workshop fee of 800 INR (80,000 paise). For each case predict the outcome, then use `SELECT course_recovery44.reconcile('ch_workshop');` and inspect the same four result tables. Run the transfer fixture again **before each case**.

1. Present the matching records twice.
2. Remove the slip with `DELETE FROM course_recovery44.receipts;` and present the capture alone.
3. Keep the slip. Change the provider reference with `UPDATE course_recovery44.captures SET order_ref = 'workshop-W8';`.

<details><summary>Check the decisions</summary>

The first case leaves one W9, one matching charge link and no unresolved entry. The second records `missing receipt`. The third records `conflicting order reference` despite equal amounts. Both unresolved cases retain the capture, create zero bookings or links and identify the charge for review. Every case issues zero charge requests.

</details>

Return a week later with only the charge ID. Which facts could you seek from the provider, and which would still require the shop receipt?
