DROP TABLE "results" CASCADE;--> statement-breakpoint
ALTER TABLE "watermarks" ADD COLUMN "inline_data" text;--> statement-breakpoint
ALTER TABLE "user_settings" DROP COLUMN "auto_save_results";