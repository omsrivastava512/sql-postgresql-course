BEGIN;
DROP SCHEMA IF EXISTS course_ticket39 CASCADE;
CREATE SCHEMA course_ticket39;
CREATE TABLE course_ticket39.tickets (id integer PRIMARY KEY, primary_email text);
INSERT INTO course_ticket39.tickets VALUES (71, 'old@example.test'), (72, NULL);
CREATE TABLE course_ticket39.contacts (
  ticket_id integer REFERENCES course_ticket39.tickets, slot text CHECK (slot = 'primary'),
  email text CHECK (email IS NULL OR email LIKE '%@%'), PRIMARY KEY(ticket_id, slot)
);
CREATE FUNCTION course_ticket39.copy_primary() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO course_ticket39.contacts VALUES (NEW.id, 'primary', NEW.primary_email)
    ON CONFLICT (ticket_id, slot) DO UPDATE SET email = EXCLUDED.email;
  RETURN NEW;
END $$;
CREATE TRIGGER primary_change AFTER INSERT OR UPDATE OF primary_email ON course_ticket39.tickets
  FOR EACH ROW EXECUTE FUNCTION course_ticket39.copy_primary();
COMMIT;
