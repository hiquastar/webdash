-- Written by hand. Replaces the guard in 0005: a Klar (done) job may be deleted after all when it was a mistake,
-- but only for a month after the job's day. After that it is closed income in the books (Bokföringslagen) and
-- the database refuses. The app's own rule is 30 Swedish days (isLocked in lib/jobs.ts); the database allows
-- 31 days from the exact start, so it never refuses what the app still allows, only what it already locks.
-- Only the demo data loader (scripts/seed-demo.mjs, audit_context.quiet = 1) may remove older made-up jobs.
DROP TRIGGER IF EXISTS bookings_keep_done;
--> statement-breakpoint
CREATE TRIGGER bookings_keep_done BEFORE DELETE ON bookings
WHEN OLD.status = 'done'
  AND OLD.starts_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-31 days')
  AND coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ett klart jobb äldre än en månad kan inte tas bort: det är en intäkt i bokföringen.');
END;
