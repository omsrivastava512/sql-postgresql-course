SET search_path = course_recovery42, pg_catalog;

CREATE TABLE bookings (
  booking text PRIMARY KEY,
  started_at time NOT NULL,
  committed_at time NOT NULL
);
INSERT INTO bookings VALUES ('A', '11:55', '11:58'), ('B', '11:59', '12:01');
