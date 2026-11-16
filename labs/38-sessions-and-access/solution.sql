BEGIN;
CREATE FUNCTION course_auth38_api.remove_member(p_store text, p_membership_id integer)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    caller uuid := auth.uid();
    owner_id uuid;
    member course_auth38_private.memberships%ROWTYPE;
BEGIN
    IF caller IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;
    SELECT owner_actor INTO owner_id FROM course_auth38_private.stores WHERE store = p_store FOR UPDATE;
    IF NOT FOUND OR owner_id <> caller THEN
        RAISE EXCEPTION 'Store authority required' USING ERRCODE = '42501';
    END IF;
    IF p_membership_id IS NULL THEN
        RAISE EXCEPTION 'Supply a membership ID' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO member FROM course_auth38_private.memberships
    WHERE store = p_store AND id = p_membership_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Membership not found' USING ERRCODE = 'P0002';
    END IF;
    IF member.active THEN
        UPDATE course_auth38_private.memberships SET active = false, removed_at = clock_timestamp()
        WHERE id = member.id RETURNING * INTO member;
    END IF;
    RETURN jsonb_build_object('membership_id', member.id, 'active', false, 'removed_at', member.removed_at);
END;
$$;
CREATE FUNCTION course_auth38_api.read_store(p_store text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    caller uuid := auth.uid();
    member_id integer;
BEGIN
    IF caller IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;
    PERFORM 1 FROM course_auth38_private.stores WHERE store = p_store FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Store admission required' USING ERRCODE = '42501';
    END IF;
    SELECT id INTO member_id FROM course_auth38_private.memberships
    WHERE store = p_store AND actor = caller AND active;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Store admission required' USING ERRCODE = '42501';
    END IF;
    RETURN jsonb_build_object('store', p_store, 'actor', caller, 'membership_id', member_id);
END;
$$;
CREATE FUNCTION course_auth38_api.read_own_receipt(p_store text, p_key text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    result jsonb;
BEGIN
    PERFORM course_auth38_api.read_store(p_store);
    IF p_key IS NULL OR p_key = '' THEN
        RAISE EXCEPTION 'Supply a receipt key' USING ERRCODE = '22023';
    END IF;
    SELECT receipt INTO result FROM course_auth38_private.receipts
    WHERE store = p_store AND actor = auth.uid() AND request_key = p_key;
    RETURN result;
END;
$$;
ALTER FUNCTION course_auth38_api.remove_member(text, integer) OWNER TO course_auth38_owner;
ALTER FUNCTION course_auth38_api.read_store(text) OWNER TO course_auth38_owner;
ALTER FUNCTION course_auth38_api.read_own_receipt(text, text) OWNER TO course_auth38_owner;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA course_auth38_api FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION course_auth38_api.remove_member(text, integer), course_auth38_api.read_store(text), course_auth38_api.read_own_receipt(text, text) TO authenticated;
REVOKE CREATE ON SCHEMA course_auth38_api FROM course_auth38_owner;
NOTIFY pgrst, 'reload schema';
COMMIT;
