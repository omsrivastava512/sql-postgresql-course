# Lab 39 · Two checkouts, one current address

Use a disposable database. Run [setup.sql](setup.sql) as the lab administrator. It resets `course_schema39` and uses four dedicated NOLOGIN roles with that prefix. The examples below are SQL for one session in autocommit mode. An expected failure ends its own transaction. For the automated in-memory route, run `node tests/verify-schema-evolution.mjs --embedded` from the repository root. [Article](../../articles/39-synchronized-representations.md)

## Try an old checkout, then introduce the new one

Before expansion, predict which of these two reads works. Both customers and accepted orders already exist.

```sql
SET ROLE course_schema39_v1_client;
SELECT * FROM course_schema39.v1_get_default(1);
SELECT * FROM course_schema39.v1_set_default(1, 1, '22 Cedar Lane');
RESET ROLE;
SET ROLE course_schema39_v2_client;
SELECT * FROM course_schema39.v2_get_default(1);
RESET ROLE;
```

The old caller reads 14 Cedar Lane at revision 1 and changes it at revision 2. V2 receives `not_expanded`. Run [solution.sql](solution.sql) as administrator to install the address table, empty copy progress and one-way trigger as a single recorded step. Predict whether the new table already contains Asha.

```sql
TABLE course_schema39.customer_addresses;
SET ROLE course_schema39_v2_client;
SELECT * FROM course_schema39.v2_list_addresses(1);
SELECT * FROM course_schema39.v2_set_default(1, 2, '25 Cedar Lane');
SELECT * FROM course_schema39.v2_set_default(3, 1, NULL);
SELECT * FROM course_schema39.v2_create_customer(5, 'Esha', '14 Cedar Lane');
RESET ROLE;
SET ROLE course_schema39_v1_client;
SELECT * FROM course_schema39.v1_set_default(4, 1, '14 Cedar Lane');
RESET ROLE;
SELECT * FROM course_schema39.customer_addresses ORDER BY customer_id;
```

The empty target initially leaves V2 able to read 22 Cedar Lane from the customer field. After the writes, compare IDs 4 and 5. Both rows contain the same text. Chen has a default row with NULL text. Bilal has no row yet. Order 501 still records 2 Old Wharf.

## Reject the second write

Introduce a temporary teaching constraint as administrator. Predict Asha's revision in both tables after the next call.

```sql
ALTER TABLE course_schema39.customer_addresses ADD CONSTRAINT reject_example
  CHECK (address_text IS DISTINCT FROM 'Closed Road');
SET ROLE course_schema39_v1_client;
SELECT * FROM course_schema39.v1_set_default(1, 3, 'Closed Road');
RESET ROLE;
SELECT customer_id, delivery_address, default_revision FROM course_schema39.customers WHERE customer_id=1;
SELECT * FROM course_schema39.customer_addresses WHERE customer_id=1;
ALTER TABLE course_schema39.customer_addresses DROP CONSTRAINT reject_example;
```

The error is `23514`. Both rows still say 25 Cedar Lane at revision 3. The target constraint rejected the trigger's write in the original transaction. Two separately committed application writes would leave the first one standing.

## Diagnose a second writer

As administrator, simulate a faulty writer with `UPDATE course_schema39.customer_addresses SET address_text='Wrong Road' WHERE customer_id=1;`. Compare V2's read with the raw target. Which will the next checkout serve? Under the V2 client role try that direct UPDATE. It fails with `42501`. Repair the known row from the currently authoritative field.

```sql
BEGIN;
SELECT phase FROM course_schema39.migration_state WHERE singleton FOR UPDATE;
UPDATE course_schema39.customer_addresses a
SET address_text=c.delivery_address, revision=c.default_revision
FROM course_schema39.customers c
WHERE a.customer_id=c.customer_id AND a.customer_id=1 AND a.address_key='default';
COMMIT;
```

Keep V2 on the compatibility function. The trigger continues running while the copier is paused. A second trigger in the opposite direction would leave the writer's authority ambiguous.

## Independent transfer

Run [transfer.sql](transfer.sql) to reset `course_ticket39`. A helpdesk wants a second ticket contact. Before enabling it, predict the difference between clearing ticket 71 and leaving 72 untouched.

```sql
UPDATE course_ticket39.tickets SET primary_email=NULL WHERE id=71;
TABLE course_ticket39.contacts;
UPDATE course_ticket39.tickets SET primary_email='invalid' WHERE id=71;
SELECT primary_email FROM course_ticket39.tickets WHERE id=71;
```

Ticket 71 keeps a primary row containing NULL. Ticket 72 has no copied row. A rejected email leaves the original NULL intact. An old caller can edit only the primary contact, so keep secondary contacts disabled while single-contact fallback is promised. Next session, explain why a successful bridge still needs a backfill. [Lab 40](../40-migration-reconciliation/README.md)
