-- Written by hand (drizzle-kit cannot make triggers). Applied by `npm run db:migrate:local` / `:remote`.
-- 1. customer_no and job_no: numbers from 1001, given by the database, never given twice (also after a delete).
-- 2. The Ändringslogg can only grow: update and delete are refused.

-- The last number given out. The first new customer and job get 1001.
INSERT INTO counters (name, last) VALUES ('customer_no', 1000), ('job_no', 1000);
--> statement-breakpoint

-- A new row without a number gets the next one.
-- Note: INSERT ... RETURNING shows the row before this trigger, so read customer_no back after the insert.
CREATE TRIGGER customers_number AFTER INSERT ON customers WHEN NEW.customer_no IS NULL
BEGIN
  UPDATE counters SET last = last + 1 WHERE name = 'customer_no';
  UPDATE customers SET customer_no = (SELECT last FROM counters WHERE name = 'customer_no') WHERE id = NEW.id;
END;
--> statement-breakpoint

-- A row copied with its own number (the data move from Supabase) moves the counter past it.
CREATE TRIGGER customers_number_given AFTER INSERT ON customers WHEN NEW.customer_no IS NOT NULL
BEGIN
  UPDATE counters SET last = max(last, NEW.customer_no) WHERE name = 'customer_no';
END;
--> statement-breakpoint

CREATE TRIGGER bookings_number AFTER INSERT ON bookings WHEN NEW.job_no IS NULL
BEGIN
  UPDATE counters SET last = last + 1 WHERE name = 'job_no';
  UPDATE bookings SET job_no = (SELECT last FROM counters WHERE name = 'job_no') WHERE id = NEW.id;
END;
--> statement-breakpoint

CREATE TRIGGER bookings_number_given AFTER INSERT ON bookings WHEN NEW.job_no IS NOT NULL
BEGIN
  UPDATE counters SET last = max(last, NEW.job_no) WHERE name = 'job_no';
END;
--> statement-breakpoint

-- Nobody can change or delete a log line, not even by a slip in the console.
CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen kan inte ändras eller raderas.');
END;
--> statement-breakpoint

CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen kan inte ändras eller raderas.');
END;
