DROP SCHEMA IF EXISTS course_recovery44 CASCADE;
CREATE SCHEMA course_recovery44;
SET search_path = course_recovery44, pg_catalog;

CREATE TABLE orders (
  order_id text PRIMARY KEY,
  customer_id integer NOT NULL,
  destination text NOT NULL,
  sku text,
  quantity integer,
  unit_amount integer,
  total integer,
  currency text
);
CREATE TABLE receipts (
  receipt_id text PRIMARY KEY,
  order_id text,
  order_ref text,
  charge_id text NOT NULL,
  customer_id integer,
  destination text,
  sku text,
  quantity integer,
  unit_amount integer,
  total integer,
  currency text
);
CREATE TABLE captures (
  charge_id text PRIMARY KEY,
  order_ref text NOT NULL,
  captured boolean NOT NULL,
  amount integer NOT NULL,
  currency text NOT NULL
);
CREATE TABLE payment_links (
  order_id text PRIMARY KEY REFERENCES orders,
  order_ref text UNIQUE NOT NULL,
  receipt_id text UNIQUE NOT NULL,
  charge_id text UNIQUE NOT NULL
);
CREATE TABLE unresolved (charge_id text PRIMARY KEY, reason text NOT NULL);
CREATE TABLE provider_requests (order_ref text NOT NULL);

INSERT INTO orders (order_id, customer_id, destination) VALUES ('501', 1, '2 Old Wharf');
INSERT INTO receipts VALUES
  ('R-502', '502', 'shop-502', 'ch_shop_502', 1, '8 Market Square', 'TEA', 2, 1200, 2400, 'inr');
INSERT INTO captures VALUES ('ch_shop_502', 'shop-502', true, 2400, 'inr');
