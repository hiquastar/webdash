-- Resa becomes three zones (lib/travel.ts). The old single row keeps its id and price as Zon 3, so old jobs and
-- abonnemang read back unchanged; Zon 1 and Zon 2 are new, sorted before it. Quiet: a load, not a staff change
-- (the Ändringslogg triggers refuse a write without an audit_context row).
INSERT INTO audit_context (actor, actor_email, quiet) VALUES ('migration', 'migration', 1);
--> statement-breakpoint
UPDATE price_items SET name = 'Zon 3', sort = sort + 2 WHERE section = 'Resa';
--> statement-breakpoint
INSERT INTO price_items (section, name, price_out, price_in, rut, rut_percent, discount, sort, active)
  SELECT 'Resa', 'Zon 1', 50, NULL, 0, 50, 0, sort - 2, 1 FROM price_items WHERE section = 'Resa' AND name = 'Zon 3';
--> statement-breakpoint
INSERT INTO price_items (section, name, price_out, price_in, rut, rut_percent, discount, sort, active)
  SELECT 'Resa', 'Zon 2', 100, NULL, 0, 50, 0, sort - 1, 1 FROM price_items WHERE section = 'Resa' AND name = 'Zon 3';
--> statement-breakpoint
DELETE FROM audit_context;
