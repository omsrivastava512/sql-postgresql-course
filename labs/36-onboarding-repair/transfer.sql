DELETE FROM course_auth36_api.profiles;
DELETE FROM course_auth36_private.memberships;
INSERT INTO course_auth36_api.profiles VALUES
    (current_setting('course.lifecycle_bob')::uuid, 'Student Bob');
INSERT INTO course_auth36_private.memberships VALUES
    ('SQL101', current_setting('course.lifecycle_bob')::uuid, true);
