BEGIN;
DROP SCHEMA IF EXISTS course_invoice41 CASCADE;
CREATE SCHEMA course_invoice41;
CREATE TABLE course_invoice41.subscriptions (id integer PRIMARY KEY, former_recipient text);
CREATE TABLE course_invoice41.recipients (
  subscription_id integer REFERENCES course_invoice41.subscriptions, slot text, email text NOT NULL,
  PRIMARY KEY(subscription_id, slot)
);
CREATE TABLE course_invoice41.issued_invoices (id integer PRIMARY KEY, subscription_id integer REFERENCES course_invoice41.subscriptions, accepted_recipient text);
INSERT INTO course_invoice41.subscriptions VALUES (83, 'accounts@example.test');
INSERT INTO course_invoice41.issued_invoices VALUES (901, 83, 'accounts@example.test');
INSERT INTO course_invoice41.recipients VALUES (83, 'primary', 'finance@example.test'), (83, 'copy', 'audit@example.test');
COMMIT;
