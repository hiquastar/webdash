CREATE TABLE `booking_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`phone` text NOT NULL,
	`email` text NOT NULL,
	`address` text NOT NULL,
	`postal_code` text NOT NULL,
	`city` text NOT NULL,
	`personnummer` text NOT NULL,
	`plan` text,
	`windows` text NOT NULL,
	`price_sek` integer NOT NULL,
	`message` text,
	`booking_id` text,
	`handled_by` text,
	`handled_at` text,
	CONSTRAINT "booking_requests_status" CHECK("booking_requests"."status" in ('open', 'confirmed', 'declined')),
	CONSTRAINT "booking_requests_created_at" CHECK(strftime('%Y-%m-%dT%H:%M:%fZ', "booking_requests"."created_at") is "booking_requests"."created_at")
);
--> statement-breakpoint
CREATE INDEX `booking_requests_status` ON `booking_requests` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
