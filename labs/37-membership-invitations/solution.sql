BEGIN;
CREATE FUNCTION course_auth37_api.create_invitation(p_store text, p_key text, p_target_actor uuid, p_expires_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    caller uuid := auth.uid();
    result jsonb;
    owner_id uuid;
    saved course_auth37_private.invitations%ROWTYPE;
    created timestamptz;
BEGIN
    IF caller IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
    SELECT owner_actor INTO owner_id FROM course_auth37_private.stores WHERE store = p_store FOR UPDATE;
    IF NOT FOUND OR owner_id <> caller THEN RAISE EXCEPTION 'Store authority required' USING ERRCODE = '42501'; END IF;
    IF p_key IS NULL OR p_key <> btrim(p_key) OR length(p_key) NOT BETWEEN 1 AND 100 THEN
        RAISE EXCEPTION 'Supply a valid key' USING ERRCODE = '22023';
    END IF;
    IF p_target_actor IS NULL OR p_expires_at IS NULL OR NOT isfinite(p_expires_at) THEN
        RAISE EXCEPTION 'Supply a recipient and finite deadline' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO saved FROM course_auth37_private.invitations WHERE store = p_store AND request_key = p_key FOR UPDATE;
    IF FOUND THEN
        IF (saved.created_by, saved.target_actor, saved.expires_at) IS DISTINCT FROM (caller, p_target_actor, p_expires_at) THEN
            RAISE EXCEPTION 'Invitation conflict' USING ERRCODE = 'P0001', DETAIL = 'invitation_payload_conflict';
        END IF;
    ELSE
        created := clock_timestamp();
        IF p_expires_at <= created THEN RAISE EXCEPTION 'Supply a future deadline' USING ERRCODE = '22023'; END IF;
        IF EXISTS (SELECT 1 FROM course_auth37_private.memberships WHERE store = p_store AND actor = p_target_actor AND active) THEN
            RAISE EXCEPTION 'Membership conflict' USING ERRCODE = 'P0001', DETAIL = 'already_member';
        END IF;
        INSERT INTO course_auth37_private.invitations (store, request_key, target_actor, created_by, created_at, expires_at, state)
        VALUES (p_store, p_key, p_target_actor, caller, created, p_expires_at, 'pending');
    END IF;
    SELECT jsonb_build_object('store', i.store, 'request_key', i.request_key, 'state', i.state, 'target_actor', i.target_actor, 'expires_at', i.expires_at, 'accepted_membership_id', i.accepted_membership_id, 'membership_active', m.active) INTO result FROM course_auth37_private.invitations i LEFT JOIN course_auth37_private.memberships m ON m.id = i.accepted_membership_id WHERE i.store = p_store AND i.request_key = p_key;
    RETURN result;
END;
$$;
CREATE FUNCTION course_auth37_api.accept_invitation(p_store text, p_key text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    caller uuid := auth.uid();
    result jsonb;
    saved course_auth37_private.invitations%ROWTYPE;
    member_id integer;
BEGIN
    IF caller IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
    IF p_key IS NULL OR p_key <> btrim(p_key) OR length(p_key) NOT BETWEEN 1 AND 100 THEN
        RAISE EXCEPTION 'Supply a valid key' USING ERRCODE = '22023';
    END IF;
    PERFORM 1 FROM course_auth37_private.stores WHERE store = p_store FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invitation unavailable' USING ERRCODE = '42501'; END IF;
    SELECT * INTO saved FROM course_auth37_private.invitations WHERE store = p_store AND request_key = p_key FOR UPDATE;
    IF NOT FOUND OR saved.target_actor <> caller THEN RAISE EXCEPTION 'Invitation unavailable' USING ERRCODE = '42501'; END IF;
    IF saved.state = 'cancelled' THEN RAISE EXCEPTION 'Invitation unavailable' USING ERRCODE = 'P0001', DETAIL = 'invitation_cancelled'; END IF;
    IF saved.state = 'pending' THEN
        IF saved.expires_at <= clock_timestamp() THEN RAISE EXCEPTION 'Invitation unavailable' USING ERRCODE = 'P0001', DETAIL = 'invitation_expired'; END IF;
        IF EXISTS (SELECT 1 FROM course_auth37_private.memberships WHERE store = p_store AND actor = caller AND active) THEN
            RAISE EXCEPTION 'Membership conflict' USING ERRCODE = 'P0001', DETAIL = 'already_member';
        END IF;
        INSERT INTO course_auth37_private.memberships (store, actor, active) VALUES (p_store, caller, true) RETURNING id INTO member_id;
        UPDATE course_auth37_private.invitations SET state = 'accepted', accepted_membership_id = member_id, accepted_at = clock_timestamp()
        WHERE store = p_store AND request_key = p_key;
    END IF;
    SELECT jsonb_build_object('store', i.store, 'request_key', i.request_key, 'state', i.state, 'target_actor', i.target_actor, 'expires_at', i.expires_at, 'accepted_membership_id', i.accepted_membership_id, 'membership_active', m.active) INTO result FROM course_auth37_private.invitations i LEFT JOIN course_auth37_private.memberships m ON m.id = i.accepted_membership_id WHERE i.store = p_store AND i.request_key = p_key;
    RETURN result;
END;
$$;
CREATE FUNCTION course_auth37_api.cancel_invitation(p_store text, p_key text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    caller uuid := auth.uid();
    result jsonb;
    owner_id uuid;
    saved course_auth37_private.invitations%ROWTYPE;
BEGIN
    IF caller IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
    SELECT owner_actor INTO owner_id FROM course_auth37_private.stores WHERE store = p_store FOR UPDATE;
    IF NOT FOUND OR owner_id <> caller THEN RAISE EXCEPTION 'Store authority required' USING ERRCODE = '42501'; END IF;
    IF p_key IS NULL OR p_key <> btrim(p_key) OR length(p_key) NOT BETWEEN 1 AND 100 THEN
        RAISE EXCEPTION 'Supply a valid key' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO saved FROM course_auth37_private.invitations WHERE store = p_store AND request_key = p_key FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invitation not found' USING ERRCODE = 'P0002'; END IF;
    IF saved.state = 'accepted' THEN RAISE EXCEPTION 'Remove the accepted membership instead' USING ERRCODE = 'P0001', DETAIL = 'invitation_accepted'; END IF;
    IF saved.state = 'pending' THEN
        UPDATE course_auth37_private.invitations SET state = 'cancelled', cancelled_at = clock_timestamp()
        WHERE store = p_store AND request_key = p_key;
    END IF;
    SELECT jsonb_build_object('store', i.store, 'request_key', i.request_key, 'state', i.state, 'target_actor', i.target_actor, 'expires_at', i.expires_at, 'accepted_membership_id', i.accepted_membership_id, 'membership_active', m.active) INTO result FROM course_auth37_private.invitations i LEFT JOIN course_auth37_private.memberships m ON m.id = i.accepted_membership_id WHERE i.store = p_store AND i.request_key = p_key;
    RETURN result;
END;
$$;
CREATE FUNCTION course_auth37_api.my_invitations()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    caller uuid := auth.uid();
    result jsonb;

BEGIN
    IF caller IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
    SELECT COALESCE(jsonb_agg(jsonb_build_object('store', i.store, 'request_key', i.request_key, 'state', i.state, 'target_actor', i.target_actor, 'expires_at', i.expires_at, 'accepted_membership_id', i.accepted_membership_id, 'membership_active', m.active) ORDER BY i.store, i.request_key), '[]'::jsonb) INTO result
    FROM course_auth37_private.invitations i LEFT JOIN course_auth37_private.memberships m ON m.id = i.accepted_membership_id WHERE i.target_actor = caller;
    RETURN result;
END;
$$;
CREATE FUNCTION course_auth37_api.read_resource(p_store text, p_resource_key text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    caller uuid := auth.uid();
    result jsonb;

BEGIN
    IF caller IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
    PERFORM 1 FROM course_auth37_private.stores WHERE store = p_store FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Resource unavailable' USING ERRCODE = '42501'; END IF;
    SELECT jsonb_build_object('store', r.store, 'resource_key', r.resource_key, 'body', r.body) INTO result
    FROM course_auth37_private.resources r JOIN course_auth37_private.grants g ON (g.store, g.resource_key) = (r.store, r.resource_key)
    JOIN course_auth37_private.memberships m ON (m.store, m.id) = (g.store, g.membership_id)
    WHERE r.store = p_store AND r.resource_key = p_resource_key AND m.actor = caller AND m.active;
    IF NOT FOUND THEN RAISE EXCEPTION 'Resource unavailable' USING ERRCODE = '42501'; END IF;
    RETURN result;
END;
$$;
CREATE FUNCTION course_auth37_api.remove_member(p_store text, p_membership_id integer)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    caller uuid := auth.uid();
    owner_id uuid;
    member course_auth37_private.memberships%ROWTYPE;
BEGIN
    IF caller IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;
    SELECT owner_actor INTO owner_id FROM course_auth37_private.stores WHERE store = p_store FOR UPDATE;
    IF NOT FOUND OR owner_id <> caller THEN
        RAISE EXCEPTION 'Store authority required' USING ERRCODE = '42501';
    END IF;
    IF p_membership_id IS NULL THEN
        RAISE EXCEPTION 'Supply a membership ID' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO member FROM course_auth37_private.memberships
    WHERE store = p_store AND id = p_membership_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Membership not found' USING ERRCODE = 'P0002';
    END IF;
    IF member.active THEN
        UPDATE course_auth37_private.memberships SET active = false, removed_at = clock_timestamp()
        WHERE id = member.id RETURNING * INTO member;
        UPDATE course_auth37_private.invitations SET state = 'cancelled', cancelled_at = clock_timestamp()
        WHERE store = p_store AND target_actor = member.actor AND state = 'pending';
    END IF;
    RETURN jsonb_build_object('membership_id', member.id, 'active', false, 'removed_at', member.removed_at);
END;
$$;
ALTER FUNCTION course_auth37_api.create_invitation(text, text, uuid, timestamptz) OWNER TO course_auth37_owner;
ALTER FUNCTION course_auth37_api.accept_invitation(text, text) OWNER TO course_auth37_owner;
ALTER FUNCTION course_auth37_api.cancel_invitation(text, text) OWNER TO course_auth37_owner;
ALTER FUNCTION course_auth37_api.my_invitations() OWNER TO course_auth37_owner;
ALTER FUNCTION course_auth37_api.read_resource(text, text) OWNER TO course_auth37_owner;
ALTER FUNCTION course_auth37_api.remove_member(text, integer) OWNER TO course_auth37_owner;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA course_auth37_api FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION course_auth37_api.create_invitation(text, text, uuid, timestamptz), course_auth37_api.accept_invitation(text, text), course_auth37_api.cancel_invitation(text, text), course_auth37_api.my_invitations(), course_auth37_api.read_resource(text, text), course_auth37_api.remove_member(text, integer) TO authenticated;
REVOKE CREATE ON SCHEMA course_auth37_api FROM course_auth37_owner;
NOTIFY pgrst, 'reload schema';
COMMIT;
