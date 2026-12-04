-- Written by hand. A Klar (done) job is income in the books (Bokföringslagen: kept 7 years, and RUT is claimed
-- per job): it can never be deleted, from the app or by a slip in the console. A mistake is fixed by changing the
-- status or the windows, which the Ändringslogg records.
-- Only the demo data loader (scripts/seed-demo.mjs, audit_context.quiet = 1) may remove its own made-up jobs.
CREATE TRIGGER bookings_keep_done BEFORE DELETE ON bookings
WHEN OLD.status = 'done' AND coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ett klart jobb kan inte tas bort: det är en intäkt i bokföringen.');
END;
