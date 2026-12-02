BEGIN;
RESET ROLE;
DROP SCHEMA IF EXISTS course_schema41 CASCADE;
CREATE SCHEMA course_schema41;

DO $roles$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['course_schema41_api_owner', 'course_schema41_v1_client', 'course_schema41_v2_client', 'course_schema41_copy_worker'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN', role_name);
    END IF;
  END LOOP;
END
$roles$;
GRANT USAGE ON SCHEMA course_schema41 TO course_schema41_api_owner, course_schema41_v1_client, course_schema41_v2_client, course_schema41_copy_worker;

CREATE TABLE course_schema41.customers (
  customer_id bigint PRIMARY KEY CHECK (customer_id > 0),
  customer_name text NOT NULL CHECK (customer_name ~ '[^[:space:]]'),
  delivery_address text CHECK (delivery_address ~ '[^[:space:]]'),
  default_revision bigint NOT NULL DEFAULT 1 CHECK (default_revision > 0)
);
INSERT INTO course_schema41.customers (customer_id, customer_name, delivery_address) VALUES
  (1, 'Asha', '14 Cedar Lane'), (2, 'Bilal', '8 River Road'),
  (3, 'Chen', NULL), (4, 'Divya', '14 Cedar Lane');

CREATE TABLE course_schema41.accepted_orders (
  order_id bigint PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES course_schema41.customers,
  accepted_delivery_address text NOT NULL
);
INSERT INTO course_schema41.accepted_orders VALUES (501, 1, '2 Old Wharf');

CREATE TABLE course_schema41.migration_state (
  singleton boolean PRIMARY KEY CHECK (singleton),
  phase text NOT NULL, epoch bigint NOT NULL
);
INSERT INTO course_schema41.migration_state VALUES (true, 'legacy', 0);
CREATE TABLE course_schema41.migration_steps (
  request_id text PRIMARY KEY CHECK (request_id ~ '[^[:space:]]'),
  expected_epoch bigint NOT NULL, target_phase text NOT NULL,
  resulting_epoch bigint NOT NULL, completed_at timestamptz NOT NULL
);
GRANT SELECT, UPDATE (singleton) ON course_schema41.migration_state TO course_schema41_api_owner;
GRANT SELECT, INSERT, UPDATE (delivery_address, default_revision) ON course_schema41.customers TO course_schema41_api_owner;

GRANT CREATE ON SCHEMA course_schema41 TO course_schema41_api_owner;

CREATE TYPE course_schema41.default_result AS (customer_id bigint, address_text text, revision bigint);
CREATE TYPE course_schema41.slot_result AS (address_key text, address_text text, revision bigint);

CREATE FUNCTION course_schema41.phase_for(client_version integer) RETURNS text
LANGUAGE plpgsql SET search_path = pg_catalog, course_schema41, pg_temp AS $$
DECLARE
  current_phase text;
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'requires_read_committed' USING ERRCODE = '25001';
  END IF;
  SELECT phase INTO STRICT current_phase FROM course_schema41.migration_state WHERE singleton FOR SHARE;
  IF client_version = 1 AND current_phase IN ('new_writes', 'address_book', 'retired') THEN
    RAISE EXCEPTION 'old_client_retired';
  ELSIF client_version = 2 AND current_phase = 'legacy' THEN
    RAISE EXCEPTION 'not_expanded';
  END IF;
  RETURN current_phase;
END $$;

CREATE FUNCTION course_schema41.require_id(id bigint) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF id IS NULL OR id <= 0 THEN RAISE EXCEPTION 'invalid_id' USING ERRCODE = '22023'; END IF;
END $$;
CREATE FUNCTION course_schema41.require_revision(expected bigint) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF expected IS NULL OR expected <= 0 THEN RAISE EXCEPTION 'invalid_revision' USING ERRCODE = '22023'; END IF;
END $$;
CREATE FUNCTION course_schema41.sync_default(id bigint, address text, source_revision bigint) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, course_schema41, pg_temp AS $$
BEGIN
  INSERT INTO course_schema41.customer_addresses AS t VALUES (id, 'default', address, source_revision)
  ON CONFLICT (customer_id, address_key) DO UPDATE
    SET address_text = EXCLUDED.address_text, revision = EXCLUDED.revision
    WHERE t.revision < EXCLUDED.revision;
  IF NOT FOUND AND NOT EXISTS (
    SELECT FROM course_schema41.customer_addresses WHERE customer_id = id AND address_key = 'default'
      AND revision = source_revision AND address_text IS NOT DISTINCT FROM address
  ) THEN RAISE EXCEPTION 'copy_conflict'; END IF;
END $$;

CREATE FUNCTION course_schema41.mirror_default() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, course_schema41, pg_temp AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND EXISTS (
    SELECT FROM course_schema41.customer_addresses
    WHERE customer_id = OLD.customer_id AND address_key = 'default'
      AND (revision > OLD.default_revision OR
           (revision = OLD.default_revision AND address_text IS DISTINCT FROM OLD.delivery_address))
  ) THEN RAISE EXCEPTION 'bridge_conflict'; END IF;
  PERFORM course_schema41.sync_default(NEW.customer_id, NEW.delivery_address, NEW.default_revision);
  RETURN NEW;
END $$;

CREATE FUNCTION course_schema41.install_bridge() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  CREATE TRIGGER mirror_default AFTER INSERT OR UPDATE OF delivery_address, default_revision
    ON course_schema41.customers FOR EACH ROW EXECUTE FUNCTION course_schema41.mirror_default();
END $$;

CREATE TABLE course_schema41.target_constraints (definition text PRIMARY KEY);

CREATE FUNCTION course_schema41.expand_tables() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  CREATE TABLE course_schema41.customer_addresses (
    customer_id bigint REFERENCES course_schema41.customers, address_key text CHECK (address_key ~ '^[a-z][a-z0-9_-]{0,31}$'),
    address_text text CHECK (address_text ~ '[^[:space:]]'), revision bigint NOT NULL CHECK (revision > 0),
    PRIMARY KEY (customer_id, address_key), CHECK (address_key = 'default' OR address_text IS NOT NULL)
  );
  CREATE TABLE course_schema41.copy_progress (
    job_name text PRIMARY KEY, high_water bigint NOT NULL, last_id bigint NOT NULL, finished boolean NOT NULL
  );
  INSERT INTO course_schema41.copy_progress SELECT 'customer-default-v1', coalesce(max(customer_id), 0), 0, false FROM course_schema41.customers;
  GRANT SELECT, INSERT, UPDATE (address_text, revision) ON course_schema41.customer_addresses TO course_schema41_api_owner;
  GRANT SELECT, UPDATE (last_id, finished) ON course_schema41.copy_progress TO course_schema41_api_owner;
  INSERT INTO course_schema41.target_constraints
    SELECT pg_get_constraintdef(oid) FROM pg_constraint
    WHERE conrelid = 'course_schema41.customer_addresses'::regclass AND contype IN ('c','p','f') AND convalidated;
  PERFORM course_schema41.install_bridge();
END $$;
CREATE OR REPLACE FUNCTION course_schema41.v1_create_customer(id bigint, name text, address text) RETURNS SETOF course_schema41.default_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $$
DECLARE
  p text;
BEGIN
  p := course_schema41.phase_for(1);
  PERFORM course_schema41.require_id(id);
  IF p IN ('legacy', 'expanded', 'new_reads', 'new_writes') THEN
    INSERT INTO course_schema41.customers (customer_id, customer_name, delivery_address) VALUES (id, name, address);
  END IF;
  RETURN NEXT ROW(id, address, 1::bigint);
END $$;
ALTER FUNCTION course_schema41.v1_create_customer(bigint, text, text) OWNER TO course_schema41_api_owner;
REVOKE ALL ON FUNCTION course_schema41.v1_create_customer(bigint, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema41.v1_create_customer(bigint, text, text) TO course_schema41_v1_client;

CREATE OR REPLACE FUNCTION course_schema41.v1_get_default(id bigint) RETURNS SETOF course_schema41.default_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $$
DECLARE
  p text;
BEGIN
  p := course_schema41.phase_for(1);
  PERFORM course_schema41.require_id(id);
    RETURN QUERY SELECT c.customer_id, c.delivery_address, c.default_revision FROM course_schema41.customers c WHERE c.customer_id = id;
END $$;
ALTER FUNCTION course_schema41.v1_get_default(bigint) OWNER TO course_schema41_api_owner;
REVOKE ALL ON FUNCTION course_schema41.v1_get_default(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema41.v1_get_default(bigint) TO course_schema41_v1_client;

CREATE OR REPLACE FUNCTION course_schema41.v1_set_default(id bigint, expected bigint, address text) RETURNS SETOF course_schema41.default_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $$
DECLARE
  p text;
  current_revision bigint;
BEGIN
  p := course_schema41.phase_for(1);
  PERFORM course_schema41.require_id(id);
  PERFORM course_schema41.require_revision(expected);
  SELECT c.default_revision INTO current_revision FROM course_schema41.customers c WHERE c.customer_id = id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown_customer'; END IF;
  IF current_revision <> expected THEN RAISE EXCEPTION 'stale_revision'; END IF;
  UPDATE course_schema41.customers SET delivery_address = address, default_revision = expected + 1 WHERE customer_id = id;
  RETURN NEXT ROW(id, address, expected + 1);
END $$;
ALTER FUNCTION course_schema41.v1_set_default(bigint, bigint, text) OWNER TO course_schema41_api_owner;
REVOKE ALL ON FUNCTION course_schema41.v1_set_default(bigint, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema41.v1_set_default(bigint, bigint, text) TO course_schema41_v1_client;

CREATE OR REPLACE FUNCTION course_schema41.v2_create_customer(id bigint, name text, address text) RETURNS SETOF course_schema41.default_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $$
DECLARE
  p text;
BEGIN
  p := course_schema41.phase_for(2);
  PERFORM course_schema41.require_id(id);
  IF p IN ('expanded', 'new_reads') THEN
    INSERT INTO course_schema41.customers (customer_id, customer_name, delivery_address) VALUES (id, name, address);
  ELSE
    INSERT INTO course_schema41.customers (customer_id, customer_name) VALUES (id, name);
    INSERT INTO course_schema41.customer_addresses VALUES (id, 'default', address, 1);
    IF p = 'new_writes' THEN
      UPDATE course_schema41.customers SET delivery_address = address WHERE customer_id = id;
    END IF;
  END IF;
  RETURN NEXT ROW(id, address, 1::bigint);
END $$;
ALTER FUNCTION course_schema41.v2_create_customer(bigint, text, text) OWNER TO course_schema41_api_owner;
REVOKE ALL ON FUNCTION course_schema41.v2_create_customer(bigint, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema41.v2_create_customer(bigint, text, text) TO course_schema41_v2_client;

CREATE OR REPLACE FUNCTION course_schema41.v2_get_default(id bigint) RETURNS SETOF course_schema41.default_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $$
DECLARE
  p text;
  item record;
BEGIN
  p := course_schema41.phase_for(2);
  PERFORM course_schema41.require_id(id);
  IF p = 'expanded' THEN
    RETURN QUERY SELECT c.customer_id, c.delivery_address, c.default_revision FROM course_schema41.customers c WHERE c.customer_id = id;
    RETURN;
  END IF;
  FOR item IN SELECT c.customer_id, a.address_key, a.address_text, a.revision,
    EXISTS (SELECT FROM course_schema41.customer_addresses d WHERE d.customer_id = id AND d.address_key = 'default') AS has_default
    FROM course_schema41.customers c LEFT JOIN course_schema41.customer_addresses a ON a.customer_id = c.customer_id AND a.address_key = 'default'
    WHERE c.customer_id = id ORDER BY a.address_key LOOP
    IF NOT item.has_default THEN RAISE EXCEPTION 'missing_default'; END IF;
    RETURN NEXT ROW(item.customer_id, item.address_text, item.revision);
  END LOOP;
END $$;
ALTER FUNCTION course_schema41.v2_get_default(bigint) OWNER TO course_schema41_api_owner;
REVOKE ALL ON FUNCTION course_schema41.v2_get_default(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema41.v2_get_default(bigint) TO course_schema41_v2_client;

CREATE OR REPLACE FUNCTION course_schema41.v2_set_default(id bigint, expected bigint, address text) RETURNS SETOF course_schema41.default_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $$
DECLARE
  p text;
  current_revision bigint;
BEGIN
  p := course_schema41.phase_for(2);
  PERFORM course_schema41.require_id(id);
  PERFORM course_schema41.require_revision(expected);
  SELECT c.default_revision INTO current_revision FROM course_schema41.customers c WHERE c.customer_id = id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown_customer'; END IF;
  IF current_revision <> expected THEN RAISE EXCEPTION 'stale_revision'; END IF;
  IF p IN ('new_writes', 'address_book', 'retired') THEN
    UPDATE course_schema41.customer_addresses SET address_text = address, revision = expected + 1
      WHERE customer_id = id AND address_key = 'default' AND revision = expected;
    IF NOT FOUND THEN RAISE EXCEPTION 'default_conflict'; END IF;
  END IF;
  IF p IN ('address_book', 'retired') THEN
    UPDATE course_schema41.customers SET default_revision = expected + 1 WHERE customer_id = id;
  ELSE
    UPDATE course_schema41.customers SET delivery_address = address, default_revision = expected + 1 WHERE customer_id = id;
  END IF;
  RETURN NEXT ROW(id, address, expected + 1);
END $$;
ALTER FUNCTION course_schema41.v2_set_default(bigint, bigint, text) OWNER TO course_schema41_api_owner;
REVOKE ALL ON FUNCTION course_schema41.v2_set_default(bigint, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema41.v2_set_default(bigint, bigint, text) TO course_schema41_v2_client;

CREATE OR REPLACE FUNCTION course_schema41.v2_list_addresses(id bigint) RETURNS SETOF course_schema41.slot_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $$
DECLARE
  p text;
  item record;
BEGIN
  p := course_schema41.phase_for(2);
  PERFORM course_schema41.require_id(id);
  IF p = 'expanded' THEN
    RETURN QUERY SELECT 'default'::text, c.delivery_address, c.default_revision FROM course_schema41.customers c WHERE c.customer_id = id;
    RETURN;
  END IF;
  FOR item IN SELECT c.customer_id, a.address_key, a.address_text, a.revision,
    EXISTS (SELECT FROM course_schema41.customer_addresses d WHERE d.customer_id = id AND d.address_key = 'default') AS has_default
    FROM course_schema41.customers c LEFT JOIN course_schema41.customer_addresses a ON a.customer_id = c.customer_id
    WHERE c.customer_id = id ORDER BY a.address_key LOOP
    IF NOT item.has_default THEN RAISE EXCEPTION 'missing_default'; END IF;
    RETURN NEXT ROW(item.address_key, item.address_text, item.revision);
  END LOOP;
END $$;
ALTER FUNCTION course_schema41.v2_list_addresses(bigint) OWNER TO course_schema41_api_owner;
REVOKE ALL ON FUNCTION course_schema41.v2_list_addresses(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema41.v2_list_addresses(bigint) TO course_schema41_v2_client;

CREATE OR REPLACE FUNCTION course_schema41.v2_save_named(id bigint, key text, expected bigint, address text) RETURNS SETOF course_schema41.slot_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $$
DECLARE
  p text;
BEGIN
  p := course_schema41.phase_for(2);
  PERFORM course_schema41.require_id(id);
  IF p NOT IN ('address_book', 'retired') THEN RAISE EXCEPTION 'named_addresses_disabled'; END IF;
  IF key IS NULL OR key = 'default' OR key !~ '^[a-z][a-z0-9_-]{0,31}$' OR expected IS NULL OR expected < 0 OR address IS NULL THEN
    RAISE EXCEPTION 'invalid_named_address' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM course_schema41.customers WHERE customer_id = id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown_customer'; END IF;
  IF expected = 0 THEN
    INSERT INTO course_schema41.customer_addresses VALUES (id, key, address, 1);
  ELSE
    UPDATE course_schema41.customer_addresses SET address_text = address, revision = expected + 1
      WHERE customer_id = id AND address_key = key AND revision = expected;
    IF NOT FOUND THEN RAISE EXCEPTION 'stale_revision'; END IF;
  END IF;
  RETURN NEXT ROW(key, address, expected + 1);
END $$;
ALTER FUNCTION course_schema41.v2_save_named(bigint, text, bigint, text) OWNER TO course_schema41_api_owner;
REVOKE ALL ON FUNCTION course_schema41.v2_save_named(bigint, text, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema41.v2_save_named(bigint, text, bigint, text) TO course_schema41_v2_client;

CREATE FUNCTION course_schema41.advance(request text, expected bigint, target text)
RETURNS TABLE(resulting_epoch bigint, current_phase text, current_epoch bigint)
LANGUAGE plpgsql SET search_path = pg_catalog, course_schema41, pg_temp AS $$
DECLARE
  state course_schema41.migration_state%ROWTYPE;
  prior course_schema41.migration_steps%ROWTYPE;
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'requires_read_committed' USING ERRCODE = '25001';
  END IF;
  PERFORM set_config('lock_timeout', '1s', true);
  IF request IS NULL OR request !~ '[^[:space:]]' OR expected IS NULL OR expected < 0 OR target IS NULL THEN
    RAISE EXCEPTION 'invalid_transition' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO STRICT state FROM course_schema41.migration_state WHERE singleton FOR UPDATE;
  SELECT * INTO prior FROM course_schema41.migration_steps WHERE request_id = request;
  IF FOUND THEN
    IF prior.expected_epoch <> expected OR prior.target_phase <> target THEN
      RAISE EXCEPTION 'request_id_reused' USING ERRCODE = '22023';
    END IF;
    RETURN QUERY SELECT prior.resulting_epoch, state.phase, state.epoch;
    RETURN;
  END IF;
  IF state.epoch <> expected THEN RAISE EXCEPTION 'stale_epoch'; END IF;

  IF state.phase = 'legacy' AND target = 'expanded' THEN
    PERFORM course_schema41.expand_tables();
  ELSIF state.phase = 'new_reads' AND target = 'expanded' THEN
    NULL;
  ELSIF state.phase = 'address_book' AND target = 'retired' THEN
    PERFORM course_schema41.retire_contract();
  ELSIF (state.phase, target) IN (('expanded','new_reads'), ('new_reads','new_writes'),
                                   ('new_writes','new_reads'), ('new_writes','address_book')) THEN
    PERFORM course_schema41.check_handoff(state.phase);
    IF state.phase = 'new_reads' THEN
      DROP TRIGGER mirror_default ON course_schema41.customers;
    ELSIF state.phase = 'new_writes' AND target = 'new_reads' THEN
      PERFORM course_schema41.install_bridge();
    END IF;
  ELSE
    RAISE EXCEPTION 'unsupported_edge';
  END IF;
  UPDATE course_schema41.migration_state SET phase = target, epoch = state.epoch + 1 WHERE singleton;
  INSERT INTO course_schema41.migration_steps VALUES (request, expected, target, expected + 1, clock_timestamp());
  RETURN QUERY SELECT expected + 1, target, expected + 1;
END $$;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA course_schema41 FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema41.phase_for(integer), course_schema41.require_id(bigint), course_schema41.require_revision(bigint),
  course_schema41.sync_default(bigint,text,bigint), course_schema41.mirror_default() TO course_schema41_api_owner;
SELECT * FROM course_schema41.advance('introduce-addresses', 0, 'expanded');
CREATE OR REPLACE FUNCTION course_schema41.copy_next_batch()
RETURNS TABLE(selected_count integer, last_id bigint, high_water bigint, finished boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, course_schema41, pg_temp AS $$
DECLARE
  progress course_schema41.copy_progress%ROWTYPE;
  customer record;
BEGIN
  IF course_schema41.phase_for(0) <> 'expanded' THEN RAISE EXCEPTION 'copy_closed'; END IF;
  SELECT * INTO STRICT progress FROM course_schema41.copy_progress WHERE job_name = 'customer-default-v1' FOR UPDATE;
  selected_count := 0;
  IF NOT progress.finished THEN
    FOR customer IN SELECT c.customer_id, c.delivery_address, c.default_revision FROM course_schema41.customers c
      WHERE c.customer_id > progress.last_id AND c.customer_id <= progress.high_water
      ORDER BY c.customer_id LIMIT 2 FOR UPDATE LOOP
      PERFORM course_schema41.sync_default(customer.customer_id, customer.delivery_address, customer.default_revision);
      progress.last_id := customer.customer_id;
      selected_count := selected_count + 1;
    END LOOP;
    IF selected_count = 0 THEN progress.last_id := progress.high_water; END IF;
    progress.finished := progress.last_id = progress.high_water;
    UPDATE course_schema41.copy_progress p SET last_id = progress.last_id, finished = progress.finished
      WHERE p.job_name = progress.job_name;
  END IF;
  RETURN QUERY SELECT selected_count, progress.last_id, progress.high_water, progress.finished;
END $$;
ALTER FUNCTION course_schema41.copy_next_batch() OWNER TO course_schema41_api_owner;
REVOKE ALL ON FUNCTION course_schema41.copy_next_batch() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema41.copy_next_batch() TO course_schema41_copy_worker;

CREATE OR REPLACE FUNCTION course_schema41.reconcile_defaults()
RETURNS TABLE(customer_id bigint, problem text, legacy_text text, target_text text, legacy_revision bigint, target_revision bigint)
LANGUAGE sql STABLE SET search_path = pg_catalog, course_schema41, pg_temp AS $$
  SELECT coalesce(c.customer_id, a.customer_id), issue.problem, c.delivery_address, a.address_text,
         c.default_revision, a.revision
  FROM course_schema41.customers c FULL JOIN (SELECT * FROM course_schema41.customer_addresses WHERE address_key = 'default') a USING (customer_id)
  CROSS JOIN LATERAL (VALUES
    ('missing', a.customer_id IS NULL),
    ('orphan', c.customer_id IS NULL),
    ('text_mismatch', c.customer_id IS NOT NULL AND a.customer_id IS NOT NULL AND c.delivery_address IS DISTINCT FROM a.address_text),
    ('revision_mismatch', c.customer_id IS NOT NULL AND a.customer_id IS NOT NULL AND c.default_revision <> a.revision)
  ) issue(problem, bad) WHERE issue.bad
  UNION ALL
  SELECT a.customer_id, 'premature_named', NULL, a.address_text, NULL, a.revision
  FROM course_schema41.customer_addresses a WHERE a.address_key <> 'default'
  ORDER BY 1, 2
$$;
REVOKE ALL ON FUNCTION course_schema41.reconcile_defaults() FROM PUBLIC;

SELECT * FROM course_schema41.copy_next_batch();
SELECT * FROM course_schema41.copy_next_batch();
REVOKE CREATE ON SCHEMA course_schema41 FROM course_schema41_api_owner;
COMMIT;
