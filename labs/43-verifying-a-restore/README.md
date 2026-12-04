# Lab 43 · Verify the recovered shop

Use [setup.sql](setup.sql) to seed the fictional 09:00 state in a disposable database. It resets `course_recovery43`. Before opening [solution.sql](solution.sql), write three expectations from the incident ticket: the complete order tuple, both address slots for customer 1, and the result of looking up 502. Run the solution. It prints the facts and raises an error on a mismatch. [Article](../../articles/43-verifying-a-restore.md)

**Negative control.** In a separate disposable copy, change just one field and rerun the solution.

```sql
UPDATE course_recovery43.accepted_orders
SET accepted_delivery_address = '30 Cedar Lane' WHERE order_id = 501;
```

Expect one order and the error `Order 501: expected 2 Old Wharf, observed 30 Cedar Lane`. The accepted address belongs to the order. The offline course check runs these comparisons against SQL fixtures. Native PostgreSQL 17 dump-and-restore execution remains pending.

## Generate and restore the morning archive

Use an already running, designated disposable PostgreSQL 17 instance with matching client tools. Work in this lab directory in PowerShell. Set `PGHOST`, `PGPORT` and `PGUSER` to the assigned TCP endpoint and fixture owner. Record those values, the expected server IP, client versions and server version. The owner needs permission to create databases. Run each command separately and stop on any nonzero exit, including a name collision on creation. Use fresh names for a repeat drill. Neither fixture belongs in an existing application database.

```powershell
pg_dump --version
pg_restore --version
createdb -T template0 shop_source
psql -X -d shop_source -c "SELECT current_database(), current_user, inet_server_addr(), inet_server_port(), version()"
```

Match that identity to the assigned source before loading [setup.sql](setup.sql). In session A, hold a lock on the address table and export the morning snapshot. The lock gives the operator time to observe the dump waiting while a separate session accepts 502 on the orders table. Use this schedule only on the disposable fixture.

```powershell
psql -X -v ON_ERROR_STOP=1 -d shop_source -f setup.sql
psql -X -d shop_source
```

```sql
BEGIN ISOLATION LEVEL REPEATABLE READ;
LOCK TABLE course_recovery43.customer_addresses IN ACCESS EXCLUSIVE MODE;
SELECT pg_export_snapshot();
```

In terminal B using the same connection settings, start the dump with the returned token. Its snapshot stays fixed while it waits for access to the address table. [PostgreSQL 17 snapshot export](https://www.postgresql.org/docs/17/functions-admin.html) · [pg_dump snapshot option](https://www.postgresql.org/docs/17/app-pgdump.html)

```powershell
$snapshot = Read-Host 'Exported snapshot ID'
$env:PGAPPNAME = 'pg_dump'
pg_dump -Fc --snapshot=$snapshot -d shop_source -f morning.dump
```

In session A, check for a waiting dump with the query below. Proceed when it returns the dump PID. In a third terminal connected to `shop_source` in autocommit mode, run `INSERT INTO course_recovery43.accepted_orders VALUES (502, 1, '8 Market Square');`. Record its successful commit and introduce the fictional receipt and captured-charge card from lesson 44 while B is still waiting. End A’s transaction with `COMMIT;` to release the dump. Wait for B’s successful exit, then run `pg_restore --list morning.dump`. Identify the custom format, source name and `accepted_orders` table data entry.

```sql
SELECT pg_stat_clear_snapshot();
SELECT pid FROM pg_stat_activity
WHERE datname = current_database() AND application_name = 'pg_dump'
  AND pg_backend_pid() = ANY(pg_blocking_pids(pid));
```

With the archive safely closed, finish the fictional incident in terminal C on the confirmed disposable `shop_source`. In autocommit mode run `DELETE FROM course_recovery43.accepted_orders WHERE order_id IN (501, 502) RETURNING order_id;`. Expect both IDs, then zero rows from the source order table. Keep the independent receipt and provider record for lesson 44.

Create the destination and compare the returned database, role, address and port with your target ticket **before** restoring.

```powershell
createdb -T template0 shop_restore_43
psql -X -d shop_restore_43 -c "SELECT current_database(), current_user, inet_server_addr(), inet_server_port()"
pg_restore --single-transaction --dbname=shop_restore_43 morning.dump
psql -X -d shop_restore_43 -c "SELECT current_database(), current_user, inet_server_addr(), inet_server_port()"
psql -X -v ON_ERROR_STOP=1 -d shop_restore_43 -f solution.sql
```

Keep the archive listing, restore exit code and query results. Repeat the restore to a second fresh target for the negative control. Report the target and the observed mismatch.

## Independent transfer

A fictional acceptance slip says W7 booked the Saturday workshop for 800 INR. The current listing says 850 INR. Two candidate copies each contain one W7 row: candidate A records 850, candidate B records 800. Write a query and a verdict for each before revealing the feedback. Generate the workshop archive from [transfer.sql](transfer.sql), which seeds its own schema. Use the same disposable endpoint, check each identity against the ticket before writing, and stop on error.

```powershell
createdb -T template0 workshop_source
psql -X -d workshop_source -c "SELECT current_database(), current_user, inet_server_addr(), inet_server_port()"
psql -X -v ON_ERROR_STOP=1 -d workshop_source -f transfer.sql
pg_dump -Fc -d workshop_source -f workshop.dump
pg_restore --list workshop.dump
createdb -T template0 workshop_restore_43
psql -X -d workshop_restore_43 -c "SELECT current_database(), current_user, inet_server_addr(), inet_server_port()"
pg_restore --single-transaction -d workshop_restore_43 workshop.dump
psql -X -d workshop_restore_43 -c "SELECT current_database(), current_user, inet_server_addr(), inet_server_port()"
```

<details><summary>Check your evidence</summary>

On the confirmed target, read `SELECT * FROM course_workshop43.bookings ORDER BY booking_id;` and `SELECT * FROM course_workshop43.listing;`. Candidate B agrees with the slip. For candidate A, report W7, expected 800, observed 850. A successful restore exit and one booking still leave the accepted fee to verify.

</details>
