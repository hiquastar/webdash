PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_price_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`section` text NOT NULL,
	`name` text NOT NULL,
	`price_out` integer NOT NULL,
	`price_in` integer,
	`rut` integer DEFAULT true NOT NULL,
	`rut_percent` integer DEFAULT 50 NOT NULL,
	`discount` integer DEFAULT false NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`section`) REFERENCES `price_sections`(`name`) ON UPDATE cascade ON DELETE no action,
	CONSTRAINT "price_items_name" CHECK(length(trim("__new_price_items"."name")) between 1 and 80),
	CONSTRAINT "price_items_out" CHECK("__new_price_items"."price_out" between 0 and 100000),
	CONSTRAINT "price_items_in" CHECK("__new_price_items"."price_in" between 0 and 100000),
	CONSTRAINT "price_items_rut_percent" CHECK("__new_price_items"."rut_percent" in (30, 40, 50))
);
--> statement-breakpoint
INSERT INTO `__new_price_items`("id", "section", "name", "price_out", "price_in", "rut", "rut_percent", "discount", "sort", "active") SELECT "id", "section", "name", "price_out", "price_in", "rut", "rut_percent", "discount", "sort", "active" FROM `price_items`;--> statement-breakpoint
DROP TABLE `price_items`;--> statement-breakpoint
ALTER TABLE `__new_price_items` RENAME TO `price_items`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
-- Rebuilding price_items dropped its Ändringslogg triggers: the whole set again.
-- Made by scripts/audit-triggers.mjs from lib/db/schema.ts. Do not edit by hand: change the script and run it again.

DROP TRIGGER IF EXISTS audit_bookings_insert;
--> statement-breakpoint
CREATE TRIGGER audit_bookings_insert AFTER INSERT ON bookings
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'bookings', 'insert', CAST(NEW.id AS TEXT), NEW.customer_id,
    NEW.id, (SELECT name FROM customers WHERE id = NEW.customer_id), NEW.starts_at,
    json_object('id', NEW.id, 'customer_id', NEW.customer_id, 'service_id', NEW.service_id, 'subscription_id', NEW.subscription_id, 'starts_at', NEW.starts_at, 'price_sek', NEW.price_sek, 'status', NEW.status, 'notes', CASE WHEN NEW.notes IS NULL THEN NULL ELSE '(dolt)' END, 'windows', json(NEW.windows)), NEW.job_no
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_bookings_update;
--> statement-breakpoint
CREATE TRIGGER audit_bookings_update AFTER UPDATE ON bookings
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0 AND (OLD.id IS NOT NEW.id OR OLD.customer_id IS NOT NEW.customer_id OR OLD.service_id IS NOT NEW.service_id OR OLD.subscription_id IS NOT NEW.subscription_id OR OLD.starts_at IS NOT NEW.starts_at OR OLD.price_sek IS NOT NEW.price_sek OR OLD.status IS NOT NEW.status OR OLD.notes IS NOT NEW.notes OR OLD.windows IS NOT NEW.windows)
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'bookings', 'update', CAST(NEW.id AS TEXT), NEW.customer_id,
    NEW.id, (SELECT name FROM customers WHERE id = NEW.customer_id), NEW.starts_at,
    json_remove(json_object('id', json_array(OLD.id, NEW.id), 'customer_id', json_array(OLD.customer_id, NEW.customer_id), 'service_id', json_array(OLD.service_id, NEW.service_id), 'subscription_id', json_array(OLD.subscription_id, NEW.subscription_id), 'starts_at', json_array(OLD.starts_at, NEW.starts_at), 'price_sek', json_array(OLD.price_sek, NEW.price_sek), 'status', json_array(OLD.status, NEW.status), 'notes', json_array(CASE WHEN OLD.notes IS NULL THEN NULL ELSE '(dolt)' END, CASE WHEN NEW.notes IS NULL THEN NULL ELSE '(dolt)' END), 'windows', json_array(json(OLD.windows), json(NEW.windows))), CASE WHEN OLD.id IS NEW.id THEN '$.id' ELSE '$.-' END, CASE WHEN OLD.customer_id IS NEW.customer_id THEN '$.customer_id' ELSE '$.-' END, CASE WHEN OLD.service_id IS NEW.service_id THEN '$.service_id' ELSE '$.-' END, CASE WHEN OLD.subscription_id IS NEW.subscription_id THEN '$.subscription_id' ELSE '$.-' END, CASE WHEN OLD.starts_at IS NEW.starts_at THEN '$.starts_at' ELSE '$.-' END, CASE WHEN OLD.price_sek IS NEW.price_sek THEN '$.price_sek' ELSE '$.-' END, CASE WHEN OLD.status IS NEW.status THEN '$.status' ELSE '$.-' END, CASE WHEN OLD.notes IS NEW.notes THEN '$.notes' ELSE '$.-' END, CASE WHEN OLD.windows IS NEW.windows THEN '$.windows' ELSE '$.-' END), NEW.job_no
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_bookings_delete;
--> statement-breakpoint
CREATE TRIGGER audit_bookings_delete AFTER DELETE ON bookings
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'bookings', 'delete', CAST(OLD.id AS TEXT), OLD.customer_id,
    OLD.id, (SELECT name FROM customers WHERE id = OLD.customer_id), OLD.starts_at,
    json_object('id', OLD.id, 'customer_id', OLD.customer_id, 'service_id', OLD.service_id, 'subscription_id', OLD.subscription_id, 'starts_at', OLD.starts_at, 'price_sek', OLD.price_sek, 'status', OLD.status, 'notes', CASE WHEN OLD.notes IS NULL THEN NULL ELSE '(dolt)' END, 'windows', json(OLD.windows)), OLD.job_no
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_customers_insert;
--> statement-breakpoint
CREATE TRIGGER audit_customers_insert AFTER INSERT ON customers
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'customers', 'insert', CAST(NEW.id AS TEXT), NEW.id,
    NULL, NEW.name, NULL,
    json_object('id', NEW.id, 'first_name', NEW.first_name, 'last_name', NEW.last_name, 'email', CASE WHEN NEW.email IS NULL THEN NULL ELSE '(dolt)' END, 'phone', CASE WHEN NEW.phone IS NULL THEN NULL ELSE '(dolt)' END, 'address', NEW.address, 'postal_code', NEW.postal_code, 'city', NEW.city, 'personnummer', CASE WHEN NEW.personnummer IS NULL THEN NULL ELSE '(dolt)' END, 'portkod', CASE WHEN NEW.portkod IS NULL THEN NULL ELSE '(dolt)' END, 'notis', CASE WHEN NEW.notis IS NULL THEN NULL ELSE '(dolt)' END, 'staff_note', CASE WHEN NEW.staff_note IS NULL THEN NULL ELSE '(dolt)' END), NEW.customer_no
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_customers_update;
--> statement-breakpoint
CREATE TRIGGER audit_customers_update AFTER UPDATE ON customers
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0 AND (OLD.id IS NOT NEW.id OR OLD.first_name IS NOT NEW.first_name OR OLD.last_name IS NOT NEW.last_name OR OLD.email IS NOT NEW.email OR OLD.phone IS NOT NEW.phone OR OLD.address IS NOT NEW.address OR OLD.postal_code IS NOT NEW.postal_code OR OLD.city IS NOT NEW.city OR OLD.personnummer IS NOT NEW.personnummer OR OLD.portkod IS NOT NEW.portkod OR OLD.notis IS NOT NEW.notis OR OLD.staff_note IS NOT NEW.staff_note)
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'customers', 'update', CAST(NEW.id AS TEXT), NEW.id,
    NULL, NEW.name, NULL,
    json_remove(json_object('id', json_array(OLD.id, NEW.id), 'first_name', json_array(OLD.first_name, NEW.first_name), 'last_name', json_array(OLD.last_name, NEW.last_name), 'email', json_array(CASE WHEN OLD.email IS NULL THEN NULL ELSE '(dolt)' END, CASE WHEN NEW.email IS NULL THEN NULL ELSE '(dolt)' END), 'phone', json_array(CASE WHEN OLD.phone IS NULL THEN NULL ELSE '(dolt)' END, CASE WHEN NEW.phone IS NULL THEN NULL ELSE '(dolt)' END), 'address', json_array(OLD.address, NEW.address), 'postal_code', json_array(OLD.postal_code, NEW.postal_code), 'city', json_array(OLD.city, NEW.city), 'personnummer', json_array(CASE WHEN OLD.personnummer IS NULL THEN NULL ELSE '(dolt)' END, CASE WHEN NEW.personnummer IS NULL THEN NULL ELSE '(dolt)' END), 'portkod', json_array(CASE WHEN OLD.portkod IS NULL THEN NULL ELSE '(dolt)' END, CASE WHEN NEW.portkod IS NULL THEN NULL ELSE '(dolt)' END), 'notis', json_array(CASE WHEN OLD.notis IS NULL THEN NULL ELSE '(dolt)' END, CASE WHEN NEW.notis IS NULL THEN NULL ELSE '(dolt)' END), 'staff_note', json_array(CASE WHEN OLD.staff_note IS NULL THEN NULL ELSE '(dolt)' END, CASE WHEN NEW.staff_note IS NULL THEN NULL ELSE '(dolt)' END)), CASE WHEN OLD.id IS NEW.id THEN '$.id' ELSE '$.-' END, CASE WHEN OLD.first_name IS NEW.first_name THEN '$.first_name' ELSE '$.-' END, CASE WHEN OLD.last_name IS NEW.last_name THEN '$.last_name' ELSE '$.-' END, CASE WHEN OLD.email IS NEW.email THEN '$.email' ELSE '$.-' END, CASE WHEN OLD.phone IS NEW.phone THEN '$.phone' ELSE '$.-' END, CASE WHEN OLD.address IS NEW.address THEN '$.address' ELSE '$.-' END, CASE WHEN OLD.postal_code IS NEW.postal_code THEN '$.postal_code' ELSE '$.-' END, CASE WHEN OLD.city IS NEW.city THEN '$.city' ELSE '$.-' END, CASE WHEN OLD.personnummer IS NEW.personnummer THEN '$.personnummer' ELSE '$.-' END, CASE WHEN OLD.portkod IS NEW.portkod THEN '$.portkod' ELSE '$.-' END, CASE WHEN OLD.notis IS NEW.notis THEN '$.notis' ELSE '$.-' END, CASE WHEN OLD.staff_note IS NEW.staff_note THEN '$.staff_note' ELSE '$.-' END), NEW.customer_no
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_customers_delete;
--> statement-breakpoint
CREATE TRIGGER audit_customers_delete AFTER DELETE ON customers
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'customers', 'delete', CAST(OLD.id AS TEXT), OLD.id,
    NULL, OLD.name, NULL,
    json_object('id', OLD.id, 'first_name', OLD.first_name, 'last_name', OLD.last_name, 'email', CASE WHEN OLD.email IS NULL THEN NULL ELSE '(dolt)' END, 'phone', CASE WHEN OLD.phone IS NULL THEN NULL ELSE '(dolt)' END, 'address', OLD.address, 'postal_code', OLD.postal_code, 'city', OLD.city, 'personnummer', CASE WHEN OLD.personnummer IS NULL THEN NULL ELSE '(dolt)' END, 'portkod', CASE WHEN OLD.portkod IS NULL THEN NULL ELSE '(dolt)' END, 'notis', CASE WHEN OLD.notis IS NULL THEN NULL ELSE '(dolt)' END, 'staff_note', CASE WHEN OLD.staff_note IS NULL THEN NULL ELSE '(dolt)' END), OLD.customer_no
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_subscriptions_insert;
--> statement-breakpoint
CREATE TRIGGER audit_subscriptions_insert AFTER INSERT ON subscriptions
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'subscriptions', 'insert', CAST(NEW.id AS TEXT), NEW.customer_id,
    NULL, (SELECT name FROM customers WHERE id = NEW.customer_id), NULL,
    json_object('id', NEW.id, 'customer_id', NEW.customer_id, 'plan', NEW.plan, 'interval_weeks', NEW.interval_weeks, 'price_sek', NEW.price_sek, 'includes', json(NEW.includes), 'season', NEW.season, 'status', NEW.status, 'started_on', NEW.started_on, 'cancelled_on', NEW.cancelled_on, 'paused_on', NEW.paused_on, 'anchor_on', NEW.anchor_on, 'anchor_time', NEW.anchor_time, 'windows', json(NEW.windows)), NULL
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_subscriptions_update;
--> statement-breakpoint
CREATE TRIGGER audit_subscriptions_update AFTER UPDATE ON subscriptions
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0 AND (OLD.id IS NOT NEW.id OR OLD.customer_id IS NOT NEW.customer_id OR OLD.plan IS NOT NEW.plan OR OLD.interval_weeks IS NOT NEW.interval_weeks OR OLD.price_sek IS NOT NEW.price_sek OR OLD.includes IS NOT NEW.includes OR OLD.season IS NOT NEW.season OR OLD.status IS NOT NEW.status OR OLD.started_on IS NOT NEW.started_on OR OLD.cancelled_on IS NOT NEW.cancelled_on OR OLD.paused_on IS NOT NEW.paused_on OR OLD.anchor_on IS NOT NEW.anchor_on OR OLD.anchor_time IS NOT NEW.anchor_time OR OLD.windows IS NOT NEW.windows)
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'subscriptions', 'update', CAST(NEW.id AS TEXT), NEW.customer_id,
    NULL, (SELECT name FROM customers WHERE id = NEW.customer_id), NULL,
    json_remove(json_object('id', json_array(OLD.id, NEW.id), 'customer_id', json_array(OLD.customer_id, NEW.customer_id), 'plan', json_array(OLD.plan, NEW.plan), 'interval_weeks', json_array(OLD.interval_weeks, NEW.interval_weeks), 'price_sek', json_array(OLD.price_sek, NEW.price_sek), 'includes', json_array(json(OLD.includes), json(NEW.includes)), 'season', json_array(OLD.season, NEW.season), 'status', json_array(OLD.status, NEW.status), 'started_on', json_array(OLD.started_on, NEW.started_on), 'cancelled_on', json_array(OLD.cancelled_on, NEW.cancelled_on), 'paused_on', json_array(OLD.paused_on, NEW.paused_on), 'anchor_on', json_array(OLD.anchor_on, NEW.anchor_on), 'anchor_time', json_array(OLD.anchor_time, NEW.anchor_time), 'windows', json_array(json(OLD.windows), json(NEW.windows))), CASE WHEN OLD.id IS NEW.id THEN '$.id' ELSE '$.-' END, CASE WHEN OLD.customer_id IS NEW.customer_id THEN '$.customer_id' ELSE '$.-' END, CASE WHEN OLD.plan IS NEW.plan THEN '$.plan' ELSE '$.-' END, CASE WHEN OLD.interval_weeks IS NEW.interval_weeks THEN '$.interval_weeks' ELSE '$.-' END, CASE WHEN OLD.price_sek IS NEW.price_sek THEN '$.price_sek' ELSE '$.-' END, CASE WHEN OLD.includes IS NEW.includes THEN '$.includes' ELSE '$.-' END, CASE WHEN OLD.season IS NEW.season THEN '$.season' ELSE '$.-' END, CASE WHEN OLD.status IS NEW.status THEN '$.status' ELSE '$.-' END, CASE WHEN OLD.started_on IS NEW.started_on THEN '$.started_on' ELSE '$.-' END, CASE WHEN OLD.cancelled_on IS NEW.cancelled_on THEN '$.cancelled_on' ELSE '$.-' END, CASE WHEN OLD.paused_on IS NEW.paused_on THEN '$.paused_on' ELSE '$.-' END, CASE WHEN OLD.anchor_on IS NEW.anchor_on THEN '$.anchor_on' ELSE '$.-' END, CASE WHEN OLD.anchor_time IS NEW.anchor_time THEN '$.anchor_time' ELSE '$.-' END, CASE WHEN OLD.windows IS NEW.windows THEN '$.windows' ELSE '$.-' END), NULL
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_subscriptions_delete;
--> statement-breakpoint
CREATE TRIGGER audit_subscriptions_delete AFTER DELETE ON subscriptions
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'subscriptions', 'delete', CAST(OLD.id AS TEXT), OLD.customer_id,
    NULL, (SELECT name FROM customers WHERE id = OLD.customer_id), NULL,
    json_object('id', OLD.id, 'customer_id', OLD.customer_id, 'plan', OLD.plan, 'interval_weeks', OLD.interval_weeks, 'price_sek', OLD.price_sek, 'includes', json(OLD.includes), 'season', OLD.season, 'status', OLD.status, 'started_on', OLD.started_on, 'cancelled_on', OLD.cancelled_on, 'paused_on', OLD.paused_on, 'anchor_on', OLD.anchor_on, 'anchor_time', OLD.anchor_time, 'windows', json(OLD.windows)), NULL
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_price_items_insert;
--> statement-breakpoint
CREATE TRIGGER audit_price_items_insert AFTER INSERT ON price_items
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'price_items', 'insert', CAST(NEW.id AS TEXT), NULL,
    NULL, NEW.name, NULL,
    json_object('id', NEW.id, 'section', NEW.section, 'name', NEW.name, 'price_out', NEW.price_out, 'price_in', NEW.price_in, 'rut', json(CASE WHEN NEW.rut THEN 'true' ELSE 'false' END), 'rut_percent', NEW.rut_percent, 'discount', json(CASE WHEN NEW.discount THEN 'true' ELSE 'false' END), 'active', json(CASE WHEN NEW.active THEN 'true' ELSE 'false' END)), NULL
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_price_items_update;
--> statement-breakpoint
CREATE TRIGGER audit_price_items_update AFTER UPDATE ON price_items
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0 AND (OLD.id IS NOT NEW.id OR OLD.section IS NOT NEW.section OR OLD.name IS NOT NEW.name OR OLD.price_out IS NOT NEW.price_out OR OLD.price_in IS NOT NEW.price_in OR OLD.rut IS NOT NEW.rut OR OLD.rut_percent IS NOT NEW.rut_percent OR OLD.discount IS NOT NEW.discount OR OLD.active IS NOT NEW.active)
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'price_items', 'update', CAST(NEW.id AS TEXT), NULL,
    NULL, NEW.name, NULL,
    json_remove(json_object('id', json_array(OLD.id, NEW.id), 'section', json_array(OLD.section, NEW.section), 'name', json_array(OLD.name, NEW.name), 'price_out', json_array(OLD.price_out, NEW.price_out), 'price_in', json_array(OLD.price_in, NEW.price_in), 'rut', json_array(json(CASE WHEN OLD.rut THEN 'true' ELSE 'false' END), json(CASE WHEN NEW.rut THEN 'true' ELSE 'false' END)), 'rut_percent', json_array(OLD.rut_percent, NEW.rut_percent), 'discount', json_array(json(CASE WHEN OLD.discount THEN 'true' ELSE 'false' END), json(CASE WHEN NEW.discount THEN 'true' ELSE 'false' END)), 'active', json_array(json(CASE WHEN OLD.active THEN 'true' ELSE 'false' END), json(CASE WHEN NEW.active THEN 'true' ELSE 'false' END))), CASE WHEN OLD.id IS NEW.id THEN '$.id' ELSE '$.-' END, CASE WHEN OLD.section IS NEW.section THEN '$.section' ELSE '$.-' END, CASE WHEN OLD.name IS NEW.name THEN '$.name' ELSE '$.-' END, CASE WHEN OLD.price_out IS NEW.price_out THEN '$.price_out' ELSE '$.-' END, CASE WHEN OLD.price_in IS NEW.price_in THEN '$.price_in' ELSE '$.-' END, CASE WHEN OLD.rut IS NEW.rut THEN '$.rut' ELSE '$.-' END, CASE WHEN OLD.rut_percent IS NEW.rut_percent THEN '$.rut_percent' ELSE '$.-' END, CASE WHEN OLD.discount IS NEW.discount THEN '$.discount' ELSE '$.-' END, CASE WHEN OLD.active IS NEW.active THEN '$.active' ELSE '$.-' END), NULL
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_price_items_delete;
--> statement-breakpoint
CREATE TRIGGER audit_price_items_delete AFTER DELETE ON price_items
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'price_items', 'delete', CAST(OLD.id AS TEXT), NULL,
    NULL, OLD.name, NULL,
    json_object('id', OLD.id, 'section', OLD.section, 'name', OLD.name, 'price_out', OLD.price_out, 'price_in', OLD.price_in, 'rut', json(CASE WHEN OLD.rut THEN 'true' ELSE 'false' END), 'rut_percent', OLD.rut_percent, 'discount', json(CASE WHEN OLD.discount THEN 'true' ELSE 'false' END), 'active', json(CASE WHEN OLD.active THEN 'true' ELSE 'false' END)), NULL
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_price_sections_insert;
--> statement-breakpoint
CREATE TRIGGER audit_price_sections_insert AFTER INSERT ON price_sections
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'price_sections', 'insert', CAST(NEW.name AS TEXT), NULL,
    NULL, NEW.name, NULL,
    json_object('name', NEW.name, 'frames', json(CASE WHEN NEW.frames THEN 'true' ELSE 'false' END)), NULL
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_price_sections_update;
--> statement-breakpoint
CREATE TRIGGER audit_price_sections_update AFTER UPDATE ON price_sections
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0 AND (OLD.name IS NOT NEW.name OR OLD.frames IS NOT NEW.frames)
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'price_sections', 'update', CAST(NEW.name AS TEXT), NULL,
    NULL, NEW.name, NULL,
    json_remove(json_object('name', json_array(OLD.name, NEW.name), 'frames', json_array(json(CASE WHEN OLD.frames THEN 'true' ELSE 'false' END), json(CASE WHEN NEW.frames THEN 'true' ELSE 'false' END))), CASE WHEN OLD.name IS NEW.name THEN '$.name' ELSE '$.-' END, CASE WHEN OLD.frames IS NEW.frames THEN '$.frames' ELSE '$.-' END), NULL
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_price_sections_delete;
--> statement-breakpoint
CREATE TRIGGER audit_price_sections_delete AFTER DELETE ON price_sections
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'price_sections', 'delete', CAST(OLD.name AS TEXT), NULL,
    NULL, OLD.name, NULL,
    json_object('name', OLD.name, 'frames', json(CASE WHEN OLD.frames THEN 'true' ELSE 'false' END)), NULL
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_plans_insert;
--> statement-breakpoint
CREATE TRIGGER audit_plans_insert AFTER INSERT ON plans
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'plans', 'insert', CAST(NEW.name AS TEXT), NULL,
    NULL, NEW.name, NULL,
    json_object('name', NEW.name, 'interval_weeks', NEW.interval_weeks, 'includes', json(NEW.includes)), NULL
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_plans_update;
--> statement-breakpoint
CREATE TRIGGER audit_plans_update AFTER UPDATE ON plans
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0 AND (OLD.name IS NOT NEW.name OR OLD.interval_weeks IS NOT NEW.interval_weeks OR OLD.includes IS NOT NEW.includes)
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'plans', 'update', CAST(NEW.name AS TEXT), NULL,
    NULL, NEW.name, NULL,
    json_remove(json_object('name', json_array(OLD.name, NEW.name), 'interval_weeks', json_array(OLD.interval_weeks, NEW.interval_weeks), 'includes', json_array(json(OLD.includes), json(NEW.includes))), CASE WHEN OLD.name IS NEW.name THEN '$.name' ELSE '$.-' END, CASE WHEN OLD.interval_weeks IS NEW.interval_weeks THEN '$.interval_weeks' ELSE '$.-' END, CASE WHEN OLD.includes IS NEW.includes THEN '$.includes' ELSE '$.-' END), NULL
  FROM audit_context;
END;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_plans_delete;
--> statement-breakpoint
CREATE TRIGGER audit_plans_delete AFTER DELETE ON plans
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, 'plans', 'delete', CAST(OLD.name AS TEXT), NULL,
    NULL, OLD.name, NULL,
    json_object('name', OLD.name, 'interval_weeks', OLD.interval_weeks, 'includes', json(OLD.includes)), NULL
  FROM audit_context;
END;
