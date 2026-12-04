CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`actor` text,
	`actor_email` text,
	`table_name` text NOT NULL,
	`action` text NOT NULL,
	`row_id` text NOT NULL,
	`customer_id` text,
	`booking_id` text,
	`label` text,
	`subject_at` text,
	`changes` text NOT NULL,
	`auto` integer DEFAULT false NOT NULL,
	`ref_no` integer,
	CONSTRAINT "audit_log_action" CHECK("audit_log"."action" in ('insert', 'update', 'delete')),
	CONSTRAINT "audit_log_at" CHECK(strftime('%Y-%m-%dT%H:%M:%fZ', "audit_log"."at") is "audit_log"."at"),
	CONSTRAINT "audit_log_subject_at" CHECK(strftime('%Y-%m-%dT%H:%M:%fZ', "audit_log"."subject_at") is "audit_log"."subject_at")
);
--> statement-breakpoint
CREATE INDEX `audit_log_at` ON `audit_log` (`at`);--> statement-breakpoint
CREATE INDEX `audit_log_actor` ON `audit_log` (`actor_email`,`at`);--> statement-breakpoint
CREATE INDEX `audit_log_customer` ON `audit_log` (`customer_id`,`at`);--> statement-breakpoint
CREATE INDEX `audit_log_booking` ON `audit_log` (`booking_id`,`at`);--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`customer_id` text NOT NULL,
	`service_id` integer NOT NULL,
	`subscription_id` text,
	`starts_at` text NOT NULL,
	`price_sek` integer NOT NULL,
	`status` text DEFAULT 'confirmed' NOT NULL,
	`notes` text,
	`windows` text,
	`job_no` integer,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`subscription_id`) REFERENCES `subscriptions`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "bookings_price" CHECK("bookings"."price_sek" >= 0),
	CONSTRAINT "bookings_status" CHECK("bookings"."status" in ('confirmed', 'in_progress', 'done', 'cancelled')),
	CONSTRAINT "bookings_starts_at" CHECK(strftime('%Y-%m-%dT%H:%M:%fZ', "bookings"."starts_at") is "bookings"."starts_at"),
	CONSTRAINT "bookings_created_at" CHECK(strftime('%Y-%m-%dT%H:%M:%fZ', "bookings"."created_at") is "bookings"."created_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_job_no_unique` ON `bookings` (`job_no`);--> statement-breakpoint
CREATE INDEX `bookings_subscription_id` ON `bookings` (`subscription_id`);--> statement-breakpoint
CREATE INDEX `bookings_starts_at` ON `bookings` (`starts_at`);--> statement-breakpoint
CREATE INDEX `bookings_customer_id` ON `bookings` (`customer_id`);--> statement-breakpoint
CREATE TABLE `counters` (
	`name` text PRIMARY KEY NOT NULL,
	`last` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `customers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`first_name` text,
	`last_name` text,
	`email` text,
	`phone` text,
	`address` text,
	`postal_code` text,
	`city` text,
	`personnummer` text,
	`customer_no` integer,
	`portkod` text,
	`notis` text,
	`staff_note` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "customers_personnummer" CHECK("customers"."personnummer" is null or (length("customers"."personnummer") = 12 and "customers"."personnummer" not glob '*[^0-9]*')),
	CONSTRAINT "customers_first_name" CHECK(length(trim("customers"."first_name")) between 1 and 80),
	CONSTRAINT "customers_last_name" CHECK(length(trim("customers"."last_name")) between 1 and 80),
	CONSTRAINT "customers_staff_note" CHECK(length("customers"."staff_note") <= 1000),
	CONSTRAINT "customers_created_at" CHECK(strftime('%Y-%m-%dT%H:%M:%fZ', "customers"."created_at") is "customers"."created_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customers_personnummer_unique` ON `customers` (`personnummer`);--> statement-breakpoint
CREATE UNIQUE INDEX `customers_customer_no_unique` ON `customers` (`customer_no`);--> statement-breakpoint
CREATE TABLE `plans` (
	`name` text PRIMARY KEY NOT NULL,
	`interval_weeks` integer NOT NULL,
	`includes` text DEFAULT '[]' NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "plans_name" CHECK(length(trim("plans"."name")) between 1 and 30),
	CONSTRAINT "plans_interval" CHECK("plans"."interval_weeks" between 1 and 52)
);
--> statement-breakpoint
CREATE TABLE `price_items` (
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
	CONSTRAINT "price_items_name" CHECK(length(trim("price_items"."name")) between 1 and 80),
	CONSTRAINT "price_items_out" CHECK("price_items"."price_out" between 0 and 100000),
	CONSTRAINT "price_items_in" CHECK("price_items"."price_in" between 0 and 100000),
	CONSTRAINT "price_items_rut_percent" CHECK("price_items"."rut_percent" in (30, 50))
);
--> statement-breakpoint
CREATE TABLE `price_sections` (
	`name` text PRIMARY KEY NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`frames` integer DEFAULT true NOT NULL,
	CONSTRAINT "price_sections_name" CHECK(length(trim("price_sections"."name")) between 1 and 40)
);
--> statement-breakpoint
CREATE TABLE `services` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`price_sek` integer NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	CONSTRAINT "services_price" CHECK("services"."price_sek" >= 0)
);
--> statement-breakpoint
CREATE TABLE `streets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`postal_code` text,
	`city` text NOT NULL,
	`search` text NOT NULL,
	CONSTRAINT "streets_postal_code" CHECK("streets"."postal_code" = '' or (length("streets"."postal_code") = 5 and "streets"."postal_code" not glob '*[^0-9]*'))
);
--> statement-breakpoint
CREATE INDEX `streets_search` ON `streets` (`search`);--> statement-breakpoint
CREATE TABLE `subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`customer_id` text NOT NULL,
	`plan` text NOT NULL,
	`interval_weeks` integer NOT NULL,
	`price_sek` integer NOT NULL,
	`includes` text DEFAULT '[]' NOT NULL,
	`season` text DEFAULT 'Helår' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`started_on` text DEFAULT (date('now')) NOT NULL,
	`cancelled_on` text,
	`paused_on` text,
	`anchor_on` text,
	`anchor_time` text,
	`windows` text,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`plan`) REFERENCES `plans`(`name`) ON UPDATE cascade ON DELETE no action,
	CONSTRAINT "subscriptions_interval" CHECK("subscriptions"."interval_weeks" between 1 and 52),
	CONSTRAINT "subscriptions_price" CHECK("subscriptions"."price_sek" >= 0),
	CONSTRAINT "subscriptions_season" CHECK("subscriptions"."season" in ('Helår', 'Säsong')),
	CONSTRAINT "subscriptions_status" CHECK("subscriptions"."status" in ('active', 'paused', 'cancelled')),
	CONSTRAINT "subscriptions_started_on" CHECK(date("subscriptions"."started_on") is "subscriptions"."started_on"),
	CONSTRAINT "subscriptions_cancelled_on" CHECK(date("subscriptions"."cancelled_on") is "subscriptions"."cancelled_on"),
	CONSTRAINT "subscriptions_paused_on" CHECK(date("subscriptions"."paused_on") is "subscriptions"."paused_on"),
	CONSTRAINT "subscriptions_anchor_on" CHECK(date("subscriptions"."anchor_on") is "subscriptions"."anchor_on"),
	CONSTRAINT "subscriptions_anchor_time" CHECK(time("subscriptions"."anchor_time") is "subscriptions"."anchor_time")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `subscriptions_customer_id_unique` ON `subscriptions` (`customer_id`);