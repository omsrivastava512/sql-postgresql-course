BEGIN;
CREATE OR REPLACE FUNCTION course_schema41.check_handoff(source_phase text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  target_table regclass := 'course_schema41.customer_addresses'::regclass;
BEGIN
  IF NOT coalesce((SELECT finished FROM course_schema41.copy_progress WHERE job_name = 'customer-default-v1'), false) THEN
    RAISE EXCEPTION 'copy_unfinished';
  END IF;
  IF EXISTS (SELECT FROM course_schema41.reconcile_defaults()) THEN RAISE EXCEPTION 'reconciliation_failed'; END IF;
  IF EXISTS (SELECT definition FROM course_schema41.target_constraints EXCEPT
    SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = target_table AND convalidated) THEN RAISE EXCEPTION 'target_constraints_changed'; END IF;
  IF source_phase IN ('expanded','new_reads') AND NOT EXISTS (
    SELECT FROM pg_trigger WHERE tgrelid = 'course_schema41.customers'::regclass AND tgname = 'mirror_default'
      AND tgfoid = 'course_schema41.mirror_default()'::regprocedure AND tgenabled IN ('O','A')
  ) THEN RAISE EXCEPTION 'bridge_disabled'; END IF;
END $$;
REVOKE ALL ON FUNCTION course_schema41.check_handoff(text) FROM PUBLIC;

CREATE FUNCTION course_schema41.retire_contract() RETURNS void LANGUAGE plpgsql AS $retire$
BEGIN
  IF EXISTS (SELECT definition FROM course_schema41.target_constraints EXCEPT
    SELECT pg_get_constraintdef(oid) FROM pg_constraint
    WHERE conrelid = 'course_schema41.customer_addresses'::regclass AND convalidated) THEN
    RAISE EXCEPTION 'target_constraints_changed';
  END IF;
  IF EXISTS (SELECT FROM course_schema41.customers c LEFT JOIN course_schema41.customer_addresses a
    ON a.customer_id = c.customer_id AND a.address_key = 'default'
    WHERE a.revision IS DISTINCT FROM c.default_revision) THEN
    RAISE EXCEPTION 'default_conflict';
  END IF;
  CREATE OR REPLACE FUNCTION course_schema41.v1_create_customer(id bigint, name text, address text) RETURNS SETOF course_schema41.default_result
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $body$
  BEGIN
    PERFORM course_schema41.phase_for(1);
    RAISE EXCEPTION 'old_client_retired';
  END $body$;

  CREATE OR REPLACE FUNCTION course_schema41.v1_get_default(id bigint) RETURNS SETOF course_schema41.default_result
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $body$
  BEGIN
    PERFORM course_schema41.phase_for(1);
    RAISE EXCEPTION 'old_client_retired';
  END $body$;

  CREATE OR REPLACE FUNCTION course_schema41.v1_set_default(id bigint, expected bigint, address text) RETURNS SETOF course_schema41.default_result
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $body$
  BEGIN
    PERFORM course_schema41.phase_for(1);
    RAISE EXCEPTION 'old_client_retired';
  END $body$;

  CREATE OR REPLACE FUNCTION course_schema41.v2_create_customer(id bigint, name text, address text) RETURNS SETOF course_schema41.default_result
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $body$
  BEGIN
    PERFORM course_schema41.phase_for(2);
    PERFORM course_schema41.require_id(id);
    INSERT INTO course_schema41.customers (customer_id, customer_name) VALUES (id, name);
    INSERT INTO course_schema41.customer_addresses VALUES (id, 'default', address, 1);
    RETURN NEXT ROW(id, address, 1::bigint);
  END $body$;

  CREATE OR REPLACE FUNCTION course_schema41.v2_get_default(id bigint) RETURNS SETOF course_schema41.default_result
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $body$
  DECLARE
    item record;
  BEGIN
    PERFORM course_schema41.phase_for(2);
    PERFORM course_schema41.require_id(id);
    FOR item IN SELECT c.customer_id, a.address_key, a.address_text, a.revision,
      EXISTS (SELECT FROM course_schema41.customer_addresses d WHERE d.customer_id = id AND d.address_key = 'default') AS has_default
      FROM course_schema41.customers c LEFT JOIN course_schema41.customer_addresses a ON a.customer_id = c.customer_id AND a.address_key = 'default'
      WHERE c.customer_id = id ORDER BY a.address_key LOOP
      IF NOT item.has_default THEN RAISE EXCEPTION 'missing_default'; END IF;
      RETURN NEXT ROW(item.customer_id, item.address_text, item.revision);
    END LOOP;
  END $body$;

  CREATE OR REPLACE FUNCTION course_schema41.v2_set_default(id bigint, expected bigint, address text) RETURNS SETOF course_schema41.default_result
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $body$
  DECLARE
    current_revision bigint;
  BEGIN
    PERFORM course_schema41.phase_for(2);
    PERFORM course_schema41.require_id(id);
    PERFORM course_schema41.require_revision(expected);
    SELECT c.default_revision INTO current_revision FROM course_schema41.customers c WHERE c.customer_id = id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'unknown_customer'; END IF;
    IF current_revision <> expected THEN RAISE EXCEPTION 'stale_revision'; END IF;
    UPDATE course_schema41.customer_addresses SET address_text = address, revision = expected + 1
      WHERE customer_id = id AND address_key = 'default' AND revision = expected;
    IF NOT FOUND THEN RAISE EXCEPTION 'default_conflict'; END IF;
    UPDATE course_schema41.customers SET default_revision = expected + 1 WHERE customer_id = id;
    RETURN NEXT ROW(id, address, expected + 1);
  END $body$;

  CREATE OR REPLACE FUNCTION course_schema41.v2_list_addresses(id bigint) RETURNS SETOF course_schema41.slot_result
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $body$
  DECLARE
    item record;
  BEGIN
    PERFORM course_schema41.phase_for(2);
    PERFORM course_schema41.require_id(id);
    FOR item IN SELECT c.customer_id, a.address_key, a.address_text, a.revision,
      EXISTS (SELECT FROM course_schema41.customer_addresses d WHERE d.customer_id = id AND d.address_key = 'default') AS has_default
      FROM course_schema41.customers c LEFT JOIN course_schema41.customer_addresses a ON a.customer_id = c.customer_id
      WHERE c.customer_id = id ORDER BY a.address_key LOOP
      IF NOT item.has_default THEN RAISE EXCEPTION 'missing_default'; END IF;
      RETURN NEXT ROW(item.address_key, item.address_text, item.revision);
    END LOOP;
  END $body$;

  DROP FUNCTION course_schema41.copy_next_batch(), course_schema41.reconcile_defaults(), course_schema41.check_handoff(text),
    course_schema41.expand_tables(), course_schema41.install_bridge(), course_schema41.mirror_default(), course_schema41.sync_default(bigint,text,bigint);
  ALTER TABLE course_schema41.customers DROP COLUMN delivery_address RESTRICT;
END $retire$;
REVOKE ALL ON FUNCTION course_schema41.retire_contract() FROM PUBLIC;
COMMIT;
