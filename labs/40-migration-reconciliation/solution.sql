BEGIN;
GRANT CREATE ON SCHEMA course_schema40 TO course_schema40_api_owner;
CREATE OR REPLACE FUNCTION course_schema40.copy_next_batch()
RETURNS TABLE(selected_count integer, last_id bigint, high_water bigint, finished boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, course_schema40, pg_temp AS $$
DECLARE
  progress course_schema40.copy_progress%ROWTYPE;
  customer record;
BEGIN
  IF course_schema40.phase_for(0) <> 'expanded' THEN RAISE EXCEPTION 'copy_closed'; END IF;
  SELECT * INTO STRICT progress FROM course_schema40.copy_progress WHERE job_name = 'customer-default-v1' FOR UPDATE;
  selected_count := 0;
  IF NOT progress.finished THEN
    FOR customer IN SELECT c.customer_id, c.delivery_address, c.default_revision FROM course_schema40.customers c
      WHERE c.customer_id > progress.last_id AND c.customer_id <= progress.high_water
      ORDER BY c.customer_id LIMIT 2 FOR UPDATE LOOP
      PERFORM course_schema40.sync_default(customer.customer_id, customer.delivery_address, customer.default_revision);
      progress.last_id := customer.customer_id;
      selected_count := selected_count + 1;
    END LOOP;
    IF selected_count = 0 THEN progress.last_id := progress.high_water; END IF;
    progress.finished := progress.last_id = progress.high_water;
    UPDATE course_schema40.copy_progress p SET last_id = progress.last_id, finished = progress.finished
      WHERE p.job_name = progress.job_name;
  END IF;
  RETURN QUERY SELECT selected_count, progress.last_id, progress.high_water, progress.finished;
END $$;
ALTER FUNCTION course_schema40.copy_next_batch() OWNER TO course_schema40_api_owner;
REVOKE ALL ON FUNCTION course_schema40.copy_next_batch() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema40.copy_next_batch() TO course_schema40_copy_worker;

CREATE OR REPLACE FUNCTION course_schema40.reconcile_defaults()
RETURNS TABLE(customer_id bigint, problem text, legacy_text text, target_text text, legacy_revision bigint, target_revision bigint)
LANGUAGE sql STABLE SET search_path = pg_catalog, course_schema40, pg_temp AS $$
  SELECT coalesce(c.customer_id, a.customer_id), issue.problem, c.delivery_address, a.address_text,
         c.default_revision, a.revision
  FROM course_schema40.customers c FULL JOIN (SELECT * FROM course_schema40.customer_addresses WHERE address_key = 'default') a USING (customer_id)
  CROSS JOIN LATERAL (VALUES
    ('missing', a.customer_id IS NULL),
    ('orphan', c.customer_id IS NULL),
    ('text_mismatch', c.customer_id IS NOT NULL AND a.customer_id IS NOT NULL AND c.delivery_address IS DISTINCT FROM a.address_text),
    ('revision_mismatch', c.customer_id IS NOT NULL AND a.customer_id IS NOT NULL AND c.default_revision <> a.revision)
  ) issue(problem, bad) WHERE issue.bad
  UNION ALL
  SELECT a.customer_id, 'premature_named', NULL, a.address_text, NULL, a.revision
  FROM course_schema40.customer_addresses a WHERE a.address_key <> 'default'
  ORDER BY 1, 2
$$;
REVOKE ALL ON FUNCTION course_schema40.reconcile_defaults() FROM PUBLIC;
REVOKE CREATE ON SCHEMA course_schema40 FROM course_schema40_api_owner;
COMMIT;

BEGIN;
SELECT * FROM course_schema40.copy_next_batch();
COMMIT;
BEGIN;
SELECT * FROM course_schema40.copy_next_batch();
COMMIT;
SELECT * FROM course_schema40.reconcile_defaults();
