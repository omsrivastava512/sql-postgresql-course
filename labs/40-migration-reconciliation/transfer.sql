BEGIN;
DROP SCHEMA IF EXISTS course_threshold40 CASCADE;
CREATE SCHEMA course_threshold40;
CREATE TABLE course_threshold40.devices (id integer PRIMARY KEY, alarm integer, revision integer NOT NULL);
CREATE TABLE course_threshold40.settings (
  device_id integer REFERENCES course_threshold40.devices, slot text, threshold integer, revision integer NOT NULL,
  PRIMARY KEY(device_id, slot)
);
INSERT INTO course_threshold40.devices VALUES (7, 80, 4), (12, NULL, 1);
INSERT INTO course_threshold40.settings VALUES (7, 'alarm', 80, 4), (12, 'alarm', NULL, 1);
COMMIT;
