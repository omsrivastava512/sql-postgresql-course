BEGIN;
DO $$
BEGIN
    IF to_regclass('auth.users') IS NULL OR to_regprocedure('auth.uid()') IS NULL THEN
        RAISE EXCEPTION 'Run this fixture in the dedicated Supabase course project';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'course_auth38_owner') THEN
        CREATE ROLE course_auth38_owner NOLOGIN NOSUPERUSER NOBYPASSRLS;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'course_auth38_owner' AND (rolcanlogin OR rolsuper OR rolbypassrls))
       OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = 'course_auth38_owner'::regrole) THEN
        RAISE EXCEPTION 'Unexpected privileges on course_auth38_owner';
    END IF;
END;
$$;
GRANT course_auth38_owner TO CURRENT_USER;
DROP SCHEMA IF EXISTS course_auth38_api CASCADE;
DROP SCHEMA IF EXISTS course_auth38_private CASCADE;
CREATE SCHEMA course_auth38_api;
CREATE SCHEMA course_auth38_private;
REVOKE ALL ON SCHEMA course_auth38_api, course_auth38_private FROM PUBLIC, anon, authenticated;
CREATE TABLE course_auth38_private.stores (
    store text PRIMARY KEY,
    owner_actor uuid NOT NULL REFERENCES auth.users(id)
);
CREATE TABLE course_auth38_private.memberships (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    store text NOT NULL REFERENCES course_auth38_private.stores,
    actor uuid NOT NULL REFERENCES auth.users(id),
    active boolean NOT NULL,
    joined_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    removed_at timestamptz,
    UNIQUE (store, actor, id),
    UNIQUE (store, id),
    CHECK (active = (removed_at IS NULL))
);
CREATE UNIQUE INDEX one_active_membership ON course_auth38_private.memberships (store, actor) WHERE active;
CREATE TABLE course_auth38_private.receipts (
    store text REFERENCES course_auth38_private.stores,
    actor uuid REFERENCES auth.users(id),
    request_key text,
    receipt jsonb NOT NULL,
    PRIMARY KEY (store, actor, request_key)
);
REVOKE ALL ON ALL TABLES IN SCHEMA course_auth38_api, course_auth38_private FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA course_auth38_api, course_auth38_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA course_auth38_api TO authenticated;
GRANT USAGE, CREATE ON SCHEMA course_auth38_api TO course_auth38_owner;
GRANT USAGE ON SCHEMA course_auth38_private, auth TO course_auth38_owner;
GRANT EXECUTE ON FUNCTION auth.uid() TO course_auth38_owner;
GRANT SELECT ON ALL TABLES IN SCHEMA course_auth38_private TO course_auth38_owner;
GRANT UPDATE (owner_actor) ON course_auth38_private.stores TO course_auth38_owner;
GRANT UPDATE (active, removed_at) ON course_auth38_private.memberships TO course_auth38_owner;
COMMIT;
