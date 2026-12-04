# How do we know the restore worked?

The command finished. The shop operator counts one order. The expected count is one. Would you let a courier take the address from this copy?

Return to the 09:00 snapshot in [lesson 42](42-recovery-point.md). The expected order is 501 for customer 1. At acceptance, Asha asked for delivery to `2 Old Wharf`. By the time of the dump she had moved her default to `30 Cedar Lane`, and she also had a work address. A copy that substitutes her current default into the order will pass the count and send the courier to the wrong door. [Accepted order facts](29-order-snapshots.md)

## What evidence belongs on the restore ticket?

Before loading the archive, write down the intended server address, port, role and fresh database name. Connect there and compare the observed identity with the ticket. This prevents a common false success: reading the expected rows from the source while the new database is empty. A custom archive’s table of contents identifies the table data available to load. The operator must still inspect the rows in the restored target. [PostgreSQL 17 session information](https://www.postgresql.org/docs/17/functions-info.html) · [Archive restore](https://www.postgresql.org/docs/17/app-pgrestore.html)

Use an empty disposable database created from `template0`. Supply that database to `pg_restore --dbname`. Leave out `--create`, which takes the destination name from the archive. For this small fixture, `--single-transaction` makes the load atomic and stops it on error. Record the exit result. Reconnect, check the target identity again, then read all order identities, customer IDs and accepted destinations. Expect exactly `(501, 1, '2 Old Wharf')`. Read the default and work slots independently. The absence of 502 agrees with the archive boundary. [PostgreSQL 17 pg_restore examples](https://www.postgresql.org/docs/17/app-pgrestore.html)

Try the verifier against the wrong-address copy. Explain the failing field before looking at the reference result. The second archive asks the same question about the accepted fee for a workshop booking. [Lab 43](../labs/43-verifying-a-restore/README.md)
