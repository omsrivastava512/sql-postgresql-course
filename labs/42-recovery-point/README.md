# Lab 42 · Choose the recovery point

Run [setup.sql](setup.sql) in a disposable database. It resets `course_recovery42`. Each row records an event in the fictional incident. A non-null order ID marks an acceptance commit. [Article and incident timeline](../../articles/42-recovery-point.md)

```sql
SELECT * FROM course_recovery42.events ORDER BY event_time;
```

Draw the snapshot and dump finish separately. Put both sale commits, the external capture and the deletion on your drawing. List every order visible at the snapshot and immediately before the deletion. One operator suggests rolling back the deletion. Another suggests applying WAL to the morning dump. What prerequisite does each proposal lack?

Run [solution.sql](solution.sql). Read the two sets of IDs. Only 501 precedes the snapshot. Both 501 and 502 precede the deleting commit. The query works from a supplied history of events. It models a prediction and performs no backup. A rollback requires an open transaction. Point-in-time recovery requires a physical base backup completed before the target, an uninterrupted WAL sequence from the start of that backup, and a target that excludes the deletion.

## Independent transfer

Run [transfer.sql](transfer.sql) after setup. The shop’s workshop dump takes its snapshot at noon and finishes at 12:04. A mistaken cancellation commits at 12:05. Query the booking table for the noon contents. Can an older physical backup reach the instant before cancellation if a required WAL segment before B’s commit is missing?

<details><summary>Check your prediction</summary>

Filter on `committed_at < TIME '12:00'`. A qualifies. B started before noon but committed at 12:01. The missing WAL segment breaks replay before the desired target.

</details>

Return tomorrow with the drawing alone. Which missing order would you *expect* in a successful archive restore?
