# Lab 40 · Prove that the copy is complete

Run [setup.sql](setup.sql) as administrator on a disposable database. The fixture resets `course_schema40` and starts expanded with four customers, an active bridge and high-water ID 4. For this walkthrough execute the **definitions through the first COMMIT** in [solution.sql](solution.sql). Its remaining statements are the two completed reference batches. Run the whole solution after a fresh setup to see the short successful path. The repository-only checker is `node tests/verify-schema-evolution.mjs --embedded`. [Article](../../articles/40-migration-reconciliation.md)

## Lose a batch, keep a later edit

```sql
SET ROLE course_schema40_copy_worker;
SELECT * FROM course_schema40.copy_next_batch();
BEGIN;
SELECT * FROM course_schema40.copy_next_batch();
ROLLBACK;
RESET ROLE;
TABLE course_schema40.copy_progress;
SELECT customer_id, address_text, revision FROM course_schema40.customer_addresses ORDER BY customer_id;
```

Predict before inspecting. The first call commits IDs 1 and 2. The second tentatively copies 3 and 4, but rolling it back leaves last_id at 2. Now change one copied row, clear a default beyond the cursor and add a customer above the high-water mark.

```sql
SET ROLE course_schema40_v2_client;
SELECT * FROM course_schema40.v2_set_default(2, 1, '16 River Road');
SELECT * FROM course_schema40.v2_set_default(3, 1, NULL);
SELECT * FROM course_schema40.v2_create_customer(5, 'Esha', '7 Hill Walk');
RESET ROLE;
SET ROLE course_schema40_copy_worker;
SELECT * FROM course_schema40.copy_next_batch();
SELECT * FROM course_schema40.copy_next_batch();
RESET ROLE;
SELECT * FROM course_schema40.reconcile_defaults();
```

The resumed batch selects two source rows. Chen's target already holds the same NULL at revision 2, so repeating that copy is harmless. The final invocation selects zero. Esha's row was installed by the bridge. The comparison covers all five customers. In a persistent database, inspect progress after a lost commit reply. Restart the entire transaction on a serialization failure or deadlock, with a maximum of three attempts and a short randomized delay. Stop on a disagreement between a locked source and an equal-version target. The old caller's stale revision needs a fresh user decision.

## Make the counts lie

Predict the output of the comparison after exchanging Asha's and Bilal's values, keeping their revisions and both row counts intact. Use the administrator role to model the data error.

```sql
UPDATE course_schema40.customer_addresses
SET address_text=CASE customer_id WHEN 1 THEN '16 River Road' ELSE '14 Cedar Lane' END
WHERE customer_id IN (1,2) AND address_key='default';
SELECT * FROM course_schema40.reconcile_defaults();
```

The two `text_mismatch` rows identify customers 1 and 2. Before fixing them, identify which phase still grants the original write authority. Under the gate repair just those known defaults, then compare the whole population.

```sql
BEGIN;
SELECT phase FROM course_schema40.migration_state WHERE singleton FOR UPDATE;
UPDATE course_schema40.customer_addresses a
SET address_text=c.delivery_address, revision=c.default_revision
FROM course_schema40.customers c
WHERE a.customer_id=c.customer_id AND c.customer_id IN (1,2) AND a.address_key='default';
SELECT * FROM course_schema40.reconcile_defaults();
COMMIT;
```

A copy file could contain the same destination twice. Run this before attempting the load, then predict what the destination primary key would do to a second plain INSERT.

```sql
WITH staging(customer_id,address_key) AS (VALUES (1,'default'),(1,'default'),(4,'default'))
SELECT customer_id,address_key,count(*) FROM staging GROUP BY customer_id,address_key HAVING count(*)>1;
```

The duplicate is (1, default). Customer 4 legitimately has the same street text as customer 1. A missing default, an extra named row, an absent parent or a revision mismatch also needs investigation. A clean result from the full comparison is part of the next lesson's switch.

## Independent transfer

Run [transfer.sql](transfer.sql) to reset `course_threshold40`. Device 7's revision-4 alarm is 80. A delayed job sends 70 at revision 3. Device 12 has a copied NULL alarm. Predict both rows, then run the defensive upsert.

```sql
INSERT INTO course_threshold40.settings AS s VALUES (7,'alarm',70,3)
ON CONFLICT (device_id,slot) DO UPDATE
SET threshold=EXCLUDED.threshold, revision=EXCLUDED.revision WHERE s.revision < EXCLUDED.revision;
TABLE course_threshold40.settings;
```

Device 7 stays at 80, and 12 keeps its NULL row. In the shop the official copier locks and rereads the current source. This delayed tuple illustrates why a cached copy is dangerous. Equal counts cannot detect swapped thresholds. A week later, explain why a newer target than a freshly locked *source* requires investigation even though rejecting the older *cached tuple* here was routine. [Lab 41](../41-retiring-old-contracts/README.md)
