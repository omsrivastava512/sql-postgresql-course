BEGIN;
DO $$
BEGIN
    IF to_regclass('auth.users') IS NULL OR to_regprocedure('auth.uid()') IS NULL THEN
        RAISE EXCEPTION 'Run this fixture in the dedicated Supabase course project';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'course_auth37_owner') THEN
        CREATE ROLE course_auth37_owner NOLOGIN NOSUPERUSER NOBYPASSRLS;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'course_auth37_owner' AND (rolcanlogin OR rolsuper OR rolbypassrls))
       OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = 'course_auth37_owner'::regrole) THEN
        RAISE EXCEPTION 'Unexpected privileges on course_auth37_owner';
    END IF;
END;
$$;
GRANT course_auth37_owner TO CURRENT_USER;
DROP SCHEMA IF EXISTS course_auth37_api CASCADE;
DROP SCHEMA IF EXISTS course_auth37_private CASCADE;
CREATE SCHEMA course_auth37_api;
CREATE SCHEMA course_auth37_private;
REVOKE ALL ON SCHEMA course_auth37_api, course_auth37_private FROM PUBLIC, anon, authenticated;
CREATE TABLE course_auth37_private.stores (
    store text PRIMARY KEY,
    owner_actor uuid NOT NULL REFERENCES auth.users(id)
);
CREATE TABLE course_auth37_private.memberships (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    store text NOT NULL REFERENCES course_auth37_private.stores,
    actor uuid NOT NULL REFERENCES auth.users(id),
    active boolean NOT NULL,
    joined_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    removed_at timestamptz,
    UNIQUE (store, actor, id),
    UNIQUE (store, id),
    CHECK (active = (removed_at IS NULL))
);
CREATE UNIQUE INDEX one_active_membership ON course_auth37_private.memberships (store, actor) WHERE active;
CREATE TABLE course_auth37_private.invitations (
    store text REFERENCES course_auth37_private.stores,
    request_key text CHECK (request_key = btrim(request_key) AND length(request_key) BETWEEN 1 AND 100),
    target_actor uuid NOT NULL REFERENCES auth.users(id),
    created_by uuid NOT NULL REFERENCES auth.users(id),
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    state text NOT NULL CHECK (state IN ('pending', 'accepted', 'cancelled')),
    accepted_membership_id integer,
    accepted_at timestamptz,
    cancelled_at timestamptz,
    PRIMARY KEY (store, request_key),
    FOREIGN KEY (store, target_actor, accepted_membership_id) REFERENCES course_auth37_private.memberships (store, actor, id),
    CHECK (expires_at > created_at),
    CHECK (
        (state = 'pending' AND accepted_membership_id IS NULL AND accepted_at IS NULL AND cancelled_at IS NULL)
        OR (state = 'accepted' AND accepted_membership_id IS NOT NULL AND accepted_at IS NOT NULL AND cancelled_at IS NULL)
        OR (state = 'cancelled' AND accepted_membership_id IS NULL AND accepted_at IS NULL AND cancelled_at IS NOT NULL)
    )
);
CREATE TABLE course_auth37_private.resources (
    store text REFERENCES course_auth37_private.stores,
    resource_key text,
    body text NOT NULL,
    PRIMARY KEY (store, resource_key)
);
CREATE TABLE course_auth37_private.grants (
    store text,
    membership_id integer,
    resource_key text,
    PRIMARY KEY (store, membership_id, resource_key),
    FOREIGN KEY (store, membership_id) REFERENCES course_auth37_private.memberships (store, id),
    FOREIGN KEY (store, resource_key) REFERENCES course_auth37_private.resources (store, resource_key)
);
REVOKE ALL ON ALL TABLES IN SCHEMA course_auth37_api, course_auth37_private FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA course_auth37_api, course_auth37_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA course_auth37_api TO authenticated;
GRANT USAGE, CREATE ON SCHEMA course_auth37_api TO course_auth37_owner;
GRANT USAGE ON SCHEMA course_auth37_private, auth TO course_auth37_owner;
GRANT EXECUTE ON FUNCTION auth.uid() TO course_auth37_owner;
GRANT SELECT ON ALL TABLES IN SCHEMA course_auth37_private TO course_auth37_owner;
GRANT UPDATE (owner_actor) ON course_auth37_private.stores TO course_auth37_owner;
GRANT UPDATE (active, removed_at) ON course_auth37_private.memberships TO course_auth37_owner;
GRANT INSERT ON course_auth37_private.memberships, course_auth37_private.invitations TO course_auth37_owner;
GRANT UPDATE (state, accepted_membership_id, accepted_at, cancelled_at) ON course_auth37_private.invitations TO course_auth37_owner;
GRANT USAGE ON SEQUENCE course_auth37_private.memberships_id_seq TO course_auth37_owner;
COMMIT;
