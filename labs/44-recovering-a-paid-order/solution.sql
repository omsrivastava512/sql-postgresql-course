SET search_path = course_recovery44, pg_catalog;

CREATE FUNCTION reconcile(p_charge_id text) RETURNS text
LANGUAGE plpgsql SET search_path = course_recovery44, pg_catalog AS $$
DECLARE
  payment captures%ROWTYPE;
  slip receipts%ROWTYPE;
  saved orders%ROWTYPE;
  problem text;
  outcome text;
BEGIN
  SELECT * INTO payment FROM captures WHERE charge_id = p_charge_id;
  IF NOT FOUND THEN
    problem := 'missing provider record';
  ELSIF payment.charge_id !~ '[^[:space:]]' THEN
    problem := 'missing charge identifier';
  ELSIF (SELECT count(*) FROM receipts WHERE charge_id = p_charge_id) > 1 THEN
    problem := 'ambiguous receipts';
  ELSE
    SELECT * INTO slip FROM receipts WHERE charge_id = p_charge_id;
    IF NOT FOUND THEN
      problem := 'missing receipt';
    ELSIF slip.receipt_id !~ '[^[:space:]]' THEN
      problem := 'missing receipt identifier';
    ELSIF num_nonnulls(slip.order_id, slip.order_ref, slip.customer_id, slip.destination,
                       slip.sku, slip.quantity, slip.unit_amount, slip.total, slip.currency) <> 9
       OR '' IN (btrim(slip.order_id), btrim(slip.order_ref), btrim(slip.destination), btrim(slip.sku), btrim(slip.currency)) THEN
      problem := 'incomplete receipt';
    ELSIF slip.order_ref <> payment.order_ref THEN
      problem := 'conflicting order reference';
    ELSIF NOT payment.captured OR payment.currency <> slip.currency
       OR payment.amount <> slip.total OR slip.quantity <= 0 OR slip.unit_amount <= 0
       OR slip.quantity::bigint * slip.unit_amount <> slip.total THEN
      problem := 'capture and receipt totals or status disagree';
    ELSIF EXISTS (
      SELECT FROM receipts AS other
      WHERE other.receipt_id <> slip.receipt_id
        AND (other.order_ref = slip.order_ref OR other.order_id = slip.order_id)
    ) OR EXISTS (
      SELECT FROM captures AS other
      WHERE other.order_ref = slip.order_ref AND other.charge_id <> p_charge_id
    ) THEN
      problem := 'ambiguous order evidence';
    ELSE
      SELECT * INTO saved FROM orders WHERE order_id = slip.order_id;
      IF FOUND AND (saved.customer_id, saved.destination, saved.sku, saved.quantity,
                    saved.unit_amount, saved.total, saved.currency) IS DISTINCT FROM
                   (slip.customer_id, slip.destination, slip.sku, slip.quantity,
                    slip.unit_amount, slip.total, slip.currency) THEN
        problem := 'conflicting saved order';
      ELSIF EXISTS (
        SELECT FROM payment_links
        WHERE (order_id = slip.order_id OR receipt_id = slip.receipt_id
               OR charge_id = p_charge_id OR order_ref = slip.order_ref)
          AND (order_id, receipt_id, charge_id, order_ref) <>
              (slip.order_id, slip.receipt_id, p_charge_id, slip.order_ref)
      ) THEN
        problem := 'conflicting payment link';
      ELSE
        IF saved.order_id IS NULL THEN
          INSERT INTO orders VALUES (slip.order_id, slip.customer_id, slip.destination,
            slip.sku, slip.quantity, slip.unit_amount, slip.total, slip.currency);
        END IF;
        INSERT INTO payment_links VALUES (slip.order_id, slip.order_ref, slip.receipt_id, p_charge_id)
          ON CONFLICT (order_id) DO NOTHING;
        outcome := CASE WHEN FOUND THEN 'recovered' ELSE 'already recovered' END;
      END IF;
    END IF;
  END IF;

  IF problem IS NOT NULL THEN
    INSERT INTO unresolved VALUES (p_charge_id, problem)
      ON CONFLICT (charge_id) DO UPDATE SET reason = EXCLUDED.reason;
    RETURN problem;
  END IF;
  DELETE FROM unresolved WHERE charge_id = p_charge_id;
  RETURN outcome;
END
$$;

SELECT reconcile('ch_shop_502');
