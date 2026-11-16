BEGIN;
CREATE FUNCTION course_auth36_api.repair_profile()
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    caller uuid := auth.uid();
    result jsonb;
BEGIN
    IF caller IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;
    INSERT INTO course_auth36_api.profiles (actor) VALUES (caller) ON CONFLICT (actor) DO NOTHING;
    SELECT jsonb_build_object('actor', actor, 'display_name', display_name) INTO result
    FROM course_auth36_api.profiles WHERE actor = caller;
    RETURN result;
END;
$$;
CREATE FUNCTION course_auth36_api.my_stores()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    caller uuid := auth.uid();
    result jsonb;
BEGIN
    IF caller IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;
    SELECT COALESCE(jsonb_agg(store ORDER BY store), '[]'::jsonb) INTO result
    FROM course_auth36_private.memberships WHERE actor = caller AND active;
    RETURN result;
END;
$$;
ALTER FUNCTION course_auth36_api.repair_profile() OWNER TO course_auth36_owner;
ALTER FUNCTION course_auth36_api.my_stores() OWNER TO course_auth36_owner;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA course_auth36_api FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION course_auth36_api.repair_profile(), course_auth36_api.my_stores() TO authenticated;
REVOKE CREATE ON SCHEMA course_auth36_api FROM course_auth36_owner;
CREATE POLICY own_read ON course_auth36_api.profiles FOR SELECT TO authenticated, course_auth36_owner USING (actor = auth.uid());
CREATE POLICY own_repair ON course_auth36_api.profiles FOR INSERT TO course_auth36_owner WITH CHECK (actor = auth.uid());
CREATE POLICY own_update ON course_auth36_api.profiles FOR UPDATE TO authenticated
USING (actor = auth.uid()) WITH CHECK (actor = auth.uid());
NOTIFY pgrst, 'reload schema';
COMMIT;
