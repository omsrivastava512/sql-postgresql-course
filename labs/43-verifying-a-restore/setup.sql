DROP SCHEMA IF EXISTS course_recovery43 CASCADE;
CREATE SCHEMA course_recovery43;
SET search_path = course_recovery43, pg_catalog;

CREATE TABLE accepted_orders (
  order_id integer PRIMARY KEY,
  customer_id integer NOT NULL,
  accepted_delivery_address text NOT NULL
);
CREATE TABLE customer_addresses (
  customer_id integer NOT NULL,
  address_key text NOT NULL,
  address_text text NOT NULL,
  PRIMARY KEY (customer_id, address_key)
);
INSERT INTO accepted_orders VALUES (501, 1, '2 Old Wharf');
INSERT INTO customer_addresses VALUES
  (1, 'default', '30 Cedar Lane'),
  (1, 'work', '8 Market Square');
