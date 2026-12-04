-- Written by hand. A customer who still has jobs or an abonnemang cannot be deleted: their history would go too
-- (bookings and subscriptions have on delete cascade). The same as RESTRICT, done with a trigger, because
-- changing a foreign key in SQLite means building the table again, and dropping subscriptions on the way would
-- empty bookings.subscription_id (on delete set null).
-- To really remove a customer (GDPR), delete their jobs and abonnemang first, on purpose.
CREATE TRIGGER customers_keep_history BEFORE DELETE ON customers
WHEN EXISTS (SELECT 1 FROM bookings WHERE customer_id = OLD.id) OR EXISTS (SELECT 1 FROM subscriptions WHERE customer_id = OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'Kunden har jobb eller abonnemang och kan inte tas bort.');
END;
