CREATE TABLE `trash` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`booking_id` text NOT NULL,
	`booking` text NOT NULL,
	`customer` text,
	`deleted_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`deleted_by` text,
	CONSTRAINT "trash_deleted_at" CHECK(strftime('%Y-%m-%dT%H:%M:%fZ', "trash"."deleted_at") is "trash"."deleted_at")
);
--> statement-breakpoint
CREATE INDEX `trash_deleted_at` ON `trash` (`deleted_at`);