CREATE TABLE `audit_context` (
	`actor` text,
	`actor_email` text,
	`auto` integer DEFAULT false NOT NULL,
	`quiet` integer DEFAULT false NOT NULL
);
