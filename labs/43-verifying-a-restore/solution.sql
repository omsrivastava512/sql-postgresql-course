SET search_path = course_recovery43, pg_catalog;

SELECT * FROM accepted_orders ORDER BY order_id;
SELECT * FROM customer_addresses ORDER BY customer_id, address_key;

CREATE OR REPLACE FUNCTION course_recovery43.verify_snapshot() RETURNS void
LANGUAGE plpgsql SET search_path = course_recovery43, pg_catalog AS $verify$
DECLARE
  observed text;
BEGIN
  SELECT accepted_delivery_address INTO observed FROM accepted_orders WHERE order_id = 501;
  IF observed IS DISTINCT FROM '2 Old Wharf' THEN
    RAISE EXCEPTION 'Order 501: expected 2 Old Wharf, observed %', observed;
  END IF;
  IF (SELECT count(*) FROM accepted_orders) <> 1
     OR NOT EXISTS (SELECT FROM accepted_orders WHERE order_id = 501 AND customer_id = 1) THEN
    RAISE EXCEPTION 'Expected exactly order 501 for customer 1';
  END IF;
  IF (SELECT count(*) FROM customer_addresses WHERE customer_id = 1) <> 2 OR EXISTS (
    SELECT * FROM (VALUES ('default', '30 Cedar Lane'), ('work', '8 Market Square')) AS expected
    EXCEPT
    SELECT address_key, address_text FROM customer_addresses WHERE customer_id = 1
  ) THEN
    RAISE EXCEPTION 'Customer 1 address book differs from the snapshot';
  END IF;
END
$verify$;

SELECT course_recovery43.verify_snapshot();
