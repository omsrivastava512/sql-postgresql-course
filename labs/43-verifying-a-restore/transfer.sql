DROP SCHEMA IF EXISTS course_workshop43 CASCADE;
CREATE SCHEMA course_workshop43;
SET search_path = course_workshop43, pg_catalog;
CREATE TABLE bookings (booking_id text PRIMARY KEY, accepted_fee_inr integer NOT NULL);
CREATE TABLE listing (workshop text PRIMARY KEY, current_fee_inr integer NOT NULL);
INSERT INTO bookings VALUES ('W7', 800);
INSERT INTO listing VALUES ('Saturday', 850);
