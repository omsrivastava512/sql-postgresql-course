# Lab 41 · Switch readers, switch writers, then remove a field

Use a disposable database and run [setup.sql](setup.sql) followed by [solution.sql](solution.sql) as administrator. Setup resets `course_schema41`, copies all four defaults and leaves phase expanded at epoch 1. The solution installs the handoff checks and retirement procedure. Run each example in autocommit mode, stopping to inspect the results. The focused in-memory route from the repository root is `node tests/verify-schema-evolution.mjs --embedded`. [Article](../../articles/41-retiring-old-contracts.md)

## Can the first reader move?

```sql
DELETE FROM course_schema41.customer_addresses WHERE customer_id=3;
SELECT * FROM course_schema41.advance('read',1,'new_reads');
SELECT * FROM course_schema41.reconcile_defaults();
```

Predict whether that first call records a successful step. The missing row for customer 3 blocks the change even though copying finished. SQL NULL is a valid copied address. Restore it while the original is authoritative.

```sql
BEGIN;
SELECT phase FROM course_schema41.migration_state WHERE singleton FOR UPDATE;
INSERT INTO course_schema41.customer_addresses
  SELECT customer_id,'default',delivery_address,default_revision FROM course_schema41.customers WHERE customer_id=3;
SELECT * FROM course_schema41.reconcile_defaults();
COMMIT;
SELECT * FROM course_schema41.advance('read',1,'new_reads');
SELECT * FROM course_schema41.v1_set_default(1,1,'22 Cedar Lane');
SELECT * FROM course_schema41.v2_get_default(1);
```

V2 sees revision 2 through the new table. In a deployment, review results from the new reader before accepting that route. If it misbehaves, `new_reads → expanded` restores original reads while keeping the bridge and copied records.

## Rehearse fallback while the mirror is current

```sql
SELECT * FROM course_schema41.advance('write',2,'new_writes');
SELECT * FROM course_schema41.v1_get_default(1);
SELECT * FROM course_schema41.v2_set_default(1,2,'25 Cedar Lane');
SELECT delivery_address,default_revision FROM course_schema41.customers WHERE customer_id=1;
SELECT * FROM course_schema41.advance('return',3,'new_reads');
SELECT * FROM course_schema41.v1_get_default(1);
SELECT * FROM course_schema41.advance('write-again',4,'new_writes');
SELECT * FROM course_schema41.advance('read',1,'new_reads');
```

The first old read is rejected with `old_client_retired`. The V2 write mirrors 25 Cedar Lane at revision 3. After fallback, V1 can read that revision. Replaying the first read-switch request returns resulting epoch 2 and current epoch 5. The saved request ID binds its original payload. Supplying a different target under that ID fails. The [JavaScript helper](migration.mjs) wraps the same SQL step in a bounded transaction retry. For a lost reply, reconnect and replay the original key and payload. For a lock timeout, investigate the blocker before retrying.

## Close the fallback window and retire the column

Before enabling named slots, account for old web workers, scheduled jobs and queued retries. Predict what the old customer row will say after the following calls.

```sql
SELECT * FROM course_schema41.advance('multiple',5,'address_book');
SELECT * FROM course_schema41.v2_save_named(1,'work',0,'8 Market Square');
SELECT * FROM course_schema41.v2_set_default(1,3,'30 Cedar Lane');
SELECT * FROM course_schema41.v2_list_addresses(1);
SELECT delivery_address FROM course_schema41.customers WHERE customer_id=1;
SELECT * FROM course_schema41.advance('unsafe',6,'new_reads');
```

The legacy address froze at 25 Cedar Lane. One customer now has two distinct slots. Switching the old binary back would lose the new read/write contract. Correct a defect in the address-book path going forward. Before removal, inventory readers with cached column metadata, database views and report queries.

```sql
CREATE VIEW course_schema41.test_report AS SELECT delivery_address FROM course_schema41.customers;
SELECT * FROM course_schema41.advance('drop',6,'retired');
TABLE course_schema41.migration_state;
DROP VIEW course_schema41.test_report;
SELECT * FROM course_schema41.advance('drop',6,'retired');
SELECT * FROM course_schema41.v2_list_addresses(1);
TABLE course_schema41.accepted_orders;
```

RESTRICT identifies the deliberately introduced report dependency. Only that teaching view should be removed here. The failed transaction leaves epoch 6 and no success receipt. Retry succeeds at epoch 7. The address book still has two slots and order 501 still says 2 Old Wharf. Transaction rollback undoes an uncommitted step. The earlier mirrored phase permitted application fallback. After multiple-address support begins, forward repair preserves new information. Backup restoration would require a tested restore point and a decision about subsequent writes. [Recovery review](../../REVIEW.md)

## Independent transfer

Run [transfer.sql](transfer.sql) to reset `course_invoice41`. Read the following three results before deciding whether a subscription app can go back to its single-recipient binary.

```sql
TABLE course_invoice41.subscriptions;
TABLE course_invoice41.recipients;
TABLE course_invoice41.issued_invoices;
```

Subscription 83 has two current destinations. The former field still says accounts@example.test, while finance@example.test is now primary. Invoice 901 retains its accepted recipient. A complete, verified single-recipient mirror could have supported fallback before the list opened. Now repair the list-aware path. Next month, explain why restoring an old database backup would require reconciling invoices issued since that backup.
