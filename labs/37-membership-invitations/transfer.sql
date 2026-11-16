DELETE FROM course_auth37_private.grants;
DELETE FROM course_auth37_private.invitations;
DELETE FROM course_auth37_private.resources;
DELETE FROM course_auth37_private.memberships;
DELETE FROM course_auth37_private.stores;
INSERT INTO course_auth37_private.stores VALUES
    ('Museum', current_setting('course.lifecycle_bob')::uuid);
INSERT INTO course_auth37_private.memberships (store, actor, active) VALUES
    ('Museum', current_setting('course.lifecycle_alice')::uuid, true);
INSERT INTO course_auth37_private.resources VALUES
    ('Museum', 'confidential-file', 'Synthetic guest research notes');
INSERT INTO course_auth37_private.grants
SELECT 'Museum', id, 'confidential-file'
FROM course_auth37_private.memberships
WHERE store = 'Museum' AND actor = current_setting('course.lifecycle_alice')::uuid AND active;
