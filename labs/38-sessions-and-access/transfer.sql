DELETE FROM course_auth38_private.receipts;
DELETE FROM course_auth38_private.memberships;
DELETE FROM course_auth38_private.stores;
INSERT INTO course_auth38_private.stores VALUES
    ('ProjectA', current_setting('course.lifecycle_bob')::uuid),
    ('ProjectB', current_setting('course.lifecycle_reader')::uuid);
INSERT INTO course_auth38_private.memberships (store, actor, active) VALUES
    ('ProjectA', current_setting('course.lifecycle_alice')::uuid, true),
    ('ProjectB', current_setting('course.lifecycle_alice')::uuid, true);
INSERT INTO course_auth38_private.receipts VALUES
    ('ProjectA', current_setting('course.lifecycle_alice')::uuid, 'submitted-work',
     jsonb_build_object('project', 'ProjectA', 'actor', current_setting('course.lifecycle_alice')::uuid,
                        'submission', 'submitted-work', 'hours', 6));
