BEGIN;
DO $$
BEGIN
    IF to_regclass('auth.users') IS NULL OR to_regprocedure('auth.uid()') IS NULL THEN
        RAISE EXCEPTION 'Run this fixture in the dedicated Supabase course project';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'course_auth36_owner') THEN
        CREATE ROLE course_auth36_owner NOLOGIN NOSUPERUSER NOBYPASSRLS;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'course_auth36_owner' AND (rolcanlogin OR rolsuper OR rolbypassrls))
       OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = 'course_auth36_owner'::regrole) THEN
        RAISE EXCEPTION 'Unexpected privileges on course_auth36_owner';
    END IF;
END;
$$;
GRANT course_auth36_owner TO CURRENT_USER;
DROP SCHEMA IF EXISTS course_auth36_api CASCADE;
DROP SCHEMA IF EXISTS course_auth36_private CASCADE;
CREATE SCHEMA course_auth36_api;
CREATE SCHEMA course_auth36_private;
REVOKE ALL ON SCHEMA course_auth36_api, course_auth36_private FROM PUBLIC, anon, authenticated;
CREATE TABLE course_auth36_api.profiles (
    actor uuid PRIMARY KEY REFERENCES auth.users(id),
    display_name text CHECK (display_name IS NULL OR (display_name = btrim(display_name) AND length(display_name) BETWEEN 1 AND 80))
);
CREATE TABLE course_auth36_private.memberships (
    store text,
    actor uuid REFERENCES auth.users(id),
    active boolean NOT NULL,
    PRIMARY KEY (store, actor)
);
ALTER TABLE course_auth36_api.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA course_auth36_api, course_auth36_private FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA course_auth36_api, course_auth36_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA course_auth36_api TO authenticated;
GRANT USAGE, CREATE ON SCHEMA course_auth36_api TO course_auth36_owner;
GRANT USAGE ON SCHEMA course_auth36_private, auth TO course_auth36_owner;
GRANT EXECUTE ON FUNCTION auth.uid() TO course_auth36_owner;
GRANT SELECT ON ALL TABLES IN SCHEMA course_auth36_private TO course_auth36_owner;
GRANT SELECT, INSERT ON course_auth36_api.profiles TO course_auth36_owner;
GRANT SELECT ON course_auth36_api.profiles TO authenticated;
GRANT UPDATE (display_name) ON course_auth36_api.profiles TO authenticated;
COMMIT;
