DROP SCHEMA IF EXISTS course_recovery42 CASCADE;
CREATE SCHEMA course_recovery42;
SET search_path = course_recovery42, pg_catalog;

CREATE TABLE events (
  event_time time PRIMARY KEY,
  event_name text NOT NULL,
  accepted_order integer
);
INSERT INTO events VALUES
  ('08:30', 'order accepted', 501),
  ('08:45', 'customer moved', NULL),
  ('09:00', 'snapshot', NULL),
  ('09:04', 'order accepted', 502),
  ('09:05', 'charge captured', NULL),
  ('09:10', 'dump finished', NULL),
  ('10:00', 'both orders deleted', NULL);
