CREATE TABLE `app_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`app_name` text DEFAULT 'Osmora-Mails' NOT NULL,
	`icon_key` text,
	`updated_at` integer NOT NULL
);

INSERT INTO `app_settings` (`id`, `app_name`, `updated_at`)
VALUES ('default', 'Osmora-Mails', unixepoch());
