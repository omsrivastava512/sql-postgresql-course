BEGIN;
RESET ROLE;
DROP SCHEMA IF EXISTS course_schema40 CASCADE;
CREATE SCHEMA course_schema40;

DO $roles$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['course_schema40_api_owner', 'course_schema40_v1_client', 'course_schema40_v2_client', 'course_schema40_copy_worker'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN', role_name);
    END IF;
  END LOOP;
END
$roles$;
GRANT USAGE ON SCHEMA course_schema40 TO course_schema40_api_owner, course_schema40_v1_client, course_schema40_v2_client, course_schema40_copy_worker;

CREATE TABLE course_schema40.customers (
  customer_id bigint PRIMARY KEY CHECK (customer_id > 0),
  customer_name text NOT NULL CHECK (customer_name ~ '[^[:space:]]'),
  delivery_address text CHECK (delivery_address ~ '[^[:space:]]'),
  default_revision bigint NOT NULL DEFAULT 1 CHECK (default_revision > 0)
);
INSERT INTO course_schema40.customers (customer_id, customer_name, delivery_address) VALUES
  (1, 'Asha', '14 Cedar Lane'), (2, 'Bilal', '8 River Road'),
  (3, 'Chen', NULL), (4, 'Divya', '14 Cedar Lane');

CREATE TABLE course_schema40.accepted_orders (
  order_id bigint PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES course_schema40.customers,
  accepted_delivery_address text NOT NULL
);
INSERT INTO course_schema40.accepted_orders VALUES (501, 1, '2 Old Wharf');

CREATE TABLE course_schema40.migration_state (
  singleton boolean PRIMARY KEY CHECK (singleton),
  phase text NOT NULL, epoch bigint NOT NULL
);
INSERT INTO course_schema40.migration_state VALUES (true, 'legacy', 0);
CREATE TABLE course_schema40.migration_steps (
  request_id text PRIMARY KEY CHECK (request_id ~ '[^[:space:]]'),
  expected_epoch bigint NOT NULL, target_phase text NOT NULL,
  resulting_epoch bigint NOT NULL, completed_at timestamptz NOT NULL
);
GRANT SELECT, UPDATE (singleton) ON course_schema40.migration_state TO course_schema40_api_owner;
GRANT SELECT, INSERT, UPDATE (delivery_address, default_revision) ON course_schema40.customers TO course_schema40_api_owner;

GRANT CREATE ON SCHEMA course_schema40 TO course_schema40_api_owner;

CREATE TYPE course_schema40.default_result AS (customer_id bigint, address_text text, revision bigint);
CREATE TYPE course_schema40.slot_result AS (address_key text, address_text text, revision bigint);

CREATE FUNCTION course_schema40.phase_for(client_version integer) RETURNS text
LANGUAGE plpgsql SET search_path = pg_catalog, course_schema40, pg_temp AS $$
DECLARE
  current_phase text;
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'requires_read_committed' USING ERRCODE = '25001';
  END IF;
  SELECT phase INTO STRICT current_phase FROM course_schema40.migration_state WHERE singleton FOR SHARE;
  IF client_version = 1 AND current_phase IN ('new_writes', 'address_book', 'retired') THEN
    RAISE EXCEPTION 'old_client_retired';
  ELSIF client_version = 2 AND current_phase = 'legacy' THEN
    RAISE EXCEPTION 'not_expanded';
  END IF;
  RETURN current_phase;
END $$;

CREATE FUNCTION course_schema40.require_id(id bigint) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF id IS NULL OR id <= 0 THEN RAISE EXCEPTION 'invalid_id' USING ERRCODE = '22023'; END IF;
END $$;
CREATE FUNCTION course_schema40.require_revision(expected bigint) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF expected IS NULL OR expected <= 0 THEN RAISE EXCEPTION 'invalid_revision' USING ERRCODE = '22023'; END IF;
END $$;
CREATE FUNCTION course_schema40.sync_default(id bigint, address text, source_revision bigint) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, course_schema40, pg_temp AS $$
BEGIN
  INSERT INTO course_schema40.customer_addresses AS t VALUES (id, 'default', address, source_revision)
  ON CONFLICT (customer_id, address_key) DO UPDATE
    SET address_text = EXCLUDED.address_text, revision = EXCLUDED.revision
    WHERE t.revision < EXCLUDED.revision;
  IF NOT FOUND AND NOT EXISTS (
    SELECT FROM course_schema40.customer_addresses WHERE customer_id = id AND address_key = 'default'
      AND revision = source_revision AND address_text IS NOT DISTINCT FROM address
  ) THEN RAISE EXCEPTION 'copy_conflict'; END IF;
END $$;

CREATE FUNCTION course_schema40.mirror_default() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, course_schema40, pg_temp AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND EXISTS (
    SELECT FROM course_schema40.customer_addresses
    WHERE customer_id = OLD.customer_id AND address_key = 'default'
      AND (revision > OLD.default_revision OR
           (revision = OLD.default_revision AND address_text IS DISTINCT FROM OLD.delivery_address))
  ) THEN RAISE EXCEPTION 'bridge_conflict'; END IF;
  PERFORM course_schema40.sync_default(NEW.customer_id, NEW.delivery_address, NEW.default_revision);
  RETURN NEW;
END $$;

CREATE FUNCTION course_schema40.install_bridge() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  CREATE TRIGGER mirror_default AFTER INSERT OR UPDATE OF delivery_address, default_revision
    ON course_schema40.customers FOR EACH ROW EXECUTE FUNCTION course_schema40.mirror_default();
END $$;

CREATE FUNCTION course_schema40.expand_tables() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  CREATE TABLE course_schema40.customer_addresses (
    customer_id bigint REFERENCES course_schema40.customers, address_key text CHECK (address_key ~ '^[a-z][a-z0-9_-]{0,31}$'),
    address_text text CHECK (address_text ~ '[^[:space:]]'), revision bigint NOT NULL CHECK (revision > 0),
    PRIMARY KEY (customer_id, address_key), CHECK (address_key = 'default' OR address_text IS NOT NULL)
  );
  CREATE TABLE course_schema40.copy_progress (
    job_name text PRIMARY KEY, high_water bigint NOT NULL, last_id bigint NOT NULL, finished boolean NOT NULL
  );
  INSERT INTO course_schema40.copy_progress SELECT 'customer-default-v1', coalesce(max(customer_id), 0), 0, false FROM course_schema40.customers;
  GRANT SELECT, INSERT, UPDATE (address_text, revision) ON course_schema40.customer_addresses TO course_schema40_api_owner;
  GRANT SELECT, UPDATE (last_id, finished) ON course_schema40.copy_progress TO course_schema40_api_owner;
  PERFORM course_schema40.install_bridge();
END $$;
CREATE OR REPLACE FUNCTION course_schema40.v1_create_customer(id bigint, name text, address text) RETURNS SETOF course_schema40.default_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema40, pg_temp AS $$
BEGIN
  PERFORM course_schema40.phase_for(1);
  PERFORM course_schema40.require_id(id);
  INSERT INTO course_schema40.customers (customer_id, customer_name, delivery_address) VALUES (id, name, address);
  RETURN NEXT ROW(id, address, 1::bigint);
END $$;
ALTER FUNCTION course_schema40.v1_create_customer(bigint, text, text) OWNER TO course_schema40_api_owner;
REVOKE ALL ON FUNCTION course_schema40.v1_create_customer(bigint, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema40.v1_create_customer(bigint, text, text) TO course_schema40_v1_client;

CREATE OR REPLACE FUNCTION course_schema40.v1_get_default(id bigint) RETURNS SETOF course_schema40.default_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema40, pg_temp AS $$
BEGIN
  PERFORM course_schema40.phase_for(1);
  PERFORM course_schema40.require_id(id);
  RETURN QUERY SELECT c.customer_id, c.delivery_address, c.default_revision
    FROM course_schema40.customers c WHERE c.customer_id = id;
END $$;
ALTER FUNCTION course_schema40.v1_get_default(bigint) OWNER TO course_schema40_api_owner;
REVOKE ALL ON FUNCTION course_schema40.v1_get_default(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema40.v1_get_default(bigint) TO course_schema40_v1_client;

CREATE OR REPLACE FUNCTION course_schema40.v1_set_default(id bigint, expected bigint, address text) RETURNS SETOF course_schema40.default_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema40, pg_temp AS $$
DECLARE
  current_revision bigint;
BEGIN
  PERFORM course_schema40.phase_for(1);
  PERFORM course_schema40.require_id(id);
  PERFORM course_schema40.require_revision(expected);
  SELECT c.default_revision INTO current_revision FROM course_schema40.customers c WHERE c.customer_id = id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown_customer'; END IF;
  IF current_revision <> expected THEN RAISE EXCEPTION 'stale_revision'; END IF;
  UPDATE course_schema40.customers SET delivery_address = address, default_revision = expected + 1 WHERE customer_id = id;
  RETURN NEXT ROW(id, address, expected + 1);
END $$;
ALTER FUNCTION course_schema40.v1_set_default(bigint, bigint, text) OWNER TO course_schema40_api_owner;
REVOKE ALL ON FUNCTION course_schema40.v1_set_default(bigint, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema40.v1_set_default(bigint, bigint, text) TO course_schema40_v1_client;

CREATE OR REPLACE FUNCTION course_schema40.v2_create_customer(id bigint, name text, address text) RETURNS SETOF course_schema40.default_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema40, pg_temp AS $$
BEGIN
  PERFORM course_schema40.phase_for(2);
  PERFORM course_schema40.require_id(id);
  INSERT INTO course_schema40.customers (customer_id, customer_name, delivery_address) VALUES (id, name, address);
  RETURN NEXT ROW(id, address, 1::bigint);
END $$;
ALTER FUNCTION course_schema40.v2_create_customer(bigint, text, text) OWNER TO course_schema40_api_owner;
REVOKE ALL ON FUNCTION course_schema40.v2_create_customer(bigint, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema40.v2_create_customer(bigint, text, text) TO course_schema40_v2_client;

CREATE OR REPLACE FUNCTION course_schema40.v2_get_default(id bigint) RETURNS SETOF course_schema40.default_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema40, pg_temp AS $$
BEGIN
  PERFORM course_schema40.phase_for(2);
  PERFORM course_schema40.require_id(id);
  RETURN QUERY SELECT c.customer_id, c.delivery_address, c.default_revision
    FROM course_schema40.customers c WHERE c.customer_id = id;
END $$;
ALTER FUNCTION course_schema40.v2_get_default(bigint) OWNER TO course_schema40_api_owner;
REVOKE ALL ON FUNCTION course_schema40.v2_get_default(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema40.v2_get_default(bigint) TO course_schema40_v2_client;

CREATE OR REPLACE FUNCTION course_schema40.v2_set_default(id bigint, expected bigint, address text) RETURNS SETOF course_schema40.default_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema40, pg_temp AS $$
DECLARE
  current_revision bigint;
BEGIN
  PERFORM course_schema40.phase_for(2);
  PERFORM course_schema40.require_id(id);
  PERFORM course_schema40.require_revision(expected);
  SELECT c.default_revision INTO current_revision FROM course_schema40.customers c WHERE c.customer_id = id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown_customer'; END IF;
  IF current_revision <> expected THEN RAISE EXCEPTION 'stale_revision'; END IF;
  UPDATE course_schema40.customers SET delivery_address = address, default_revision = expected + 1 WHERE customer_id = id;
  RETURN NEXT ROW(id, address, expected + 1);
END $$;
ALTER FUNCTION course_schema40.v2_set_default(bigint, bigint, text) OWNER TO course_schema40_api_owner;
REVOKE ALL ON FUNCTION course_schema40.v2_set_default(bigint, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema40.v2_set_default(bigint, bigint, text) TO course_schema40_v2_client;

CREATE OR REPLACE FUNCTION course_schema40.v2_list_addresses(id bigint) RETURNS SETOF course_schema40.slot_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema40, pg_temp AS $$
BEGIN
  PERFORM course_schema40.phase_for(2);
  PERFORM course_schema40.require_id(id);
  RETURN QUERY SELECT 'default'::text, c.delivery_address, c.default_revision
    FROM course_schema40.customers c WHERE c.customer_id = id;
END $$;
ALTER FUNCTION course_schema40.v2_list_addresses(bigint) OWNER TO course_schema40_api_owner;
REVOKE ALL ON FUNCTION course_schema40.v2_list_addresses(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema40.v2_list_addresses(bigint) TO course_schema40_v2_client;

CREATE OR REPLACE FUNCTION course_schema40.v2_save_named(id bigint, key text, expected bigint, address text) RETURNS SETOF course_schema40.slot_result
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, course_schema40, pg_temp AS $$
BEGIN
  PERFORM course_schema40.phase_for(2);
  PERFORM course_schema40.require_id(id);
  RAISE EXCEPTION 'named_addresses_disabled';
END $$;
ALTER FUNCTION course_schema40.v2_save_named(bigint, text, bigint, text) OWNER TO course_schema40_api_owner;
REVOKE ALL ON FUNCTION course_schema40.v2_save_named(bigint, text, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema40.v2_save_named(bigint, text, bigint, text) TO course_schema40_v2_client;

CREATE FUNCTION course_schema40.advance(request text, expected bigint, target text)
RETURNS TABLE(resulting_epoch bigint, current_phase text, current_epoch bigint)
LANGUAGE plpgsql SET search_path = pg_catalog, course_schema40, pg_temp AS $$
DECLARE
  state course_schema40.migration_state%ROWTYPE;
  prior course_schema40.migration_steps%ROWTYPE;
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'requires_read_committed' USING ERRCODE = '25001';
  END IF;
  PERFORM set_config('lock_timeout', '1s', true);
  IF request IS NULL OR request !~ '[^[:space:]]' OR expected IS NULL OR expected < 0 OR target IS NULL THEN
    RAISE EXCEPTION 'invalid_transition' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO STRICT state FROM course_schema40.migration_state WHERE singleton FOR UPDATE;
  SELECT * INTO prior FROM course_schema40.migration_steps WHERE request_id = request;
  IF FOUND THEN
    IF prior.expected_epoch <> expected OR prior.target_phase <> target THEN
      RAISE EXCEPTION 'request_id_reused' USING ERRCODE = '22023';
    END IF;
    RETURN QUERY SELECT prior.resulting_epoch, state.phase, state.epoch;
    RETURN;
  END IF;
  IF state.epoch <> expected THEN RAISE EXCEPTION 'stale_epoch'; END IF;

  IF state.phase = 'legacy' AND target = 'expanded' THEN
    PERFORM course_schema40.expand_tables();
  ELSE
    RAISE EXCEPTION 'unsupported_edge';
  END IF;
  UPDATE course_schema40.migration_state SET phase = target, epoch = state.epoch + 1 WHERE singleton;
  INSERT INTO course_schema40.migration_steps VALUES (request, expected, target, expected + 1, clock_timestamp());
  RETURN QUERY SELECT expected + 1, target, expected + 1;
END $$;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA course_schema40 FROM PUBLIC;
GRANT EXECUTE ON FUNCTION course_schema40.phase_for(integer), course_schema40.require_id(bigint), course_schema40.require_revision(bigint),
  course_schema40.sync_default(bigint,text,bigint), course_schema40.mirror_default() TO course_schema40_api_owner;
SELECT * FROM course_schema40.advance('introduce-addresses', 0, 'expanded');
REVOKE CREATE ON SCHEMA course_schema40 FROM course_schema40_api_owner;
COMMIT;
