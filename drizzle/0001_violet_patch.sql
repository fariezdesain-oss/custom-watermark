ALTER TABLE "user_settings" DROP CONSTRAINT "user_settings_scale_range";--> statement-breakpoint
ALTER TABLE "user_settings" DROP CONSTRAINT "user_settings_opacity_range";--> statement-breakpoint
ALTER TABLE "user_settings" DROP CONSTRAINT "user_settings_margin_range";--> statement-breakpoint
ALTER TABLE "user_settings" DROP CONSTRAINT "user_settings_tile_spacing_range";--> statement-breakpoint
ALTER TABLE "user_settings" ALTER COLUMN "default_scale_percent" SET DEFAULT '22.00';--> statement-breakpoint
ALTER TABLE "user_settings" ALTER COLUMN "default_opacity" SET DEFAULT 78;--> statement-breakpoint
ALTER TABLE "user_settings" ALTER COLUMN "default_tile_spacing_percent" SET DEFAULT '24.00';--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_scale_range" CHECK ("user_settings"."default_scale_percent" >= 5 AND "user_settings"."default_scale_percent" <= 100);--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_opacity_range" CHECK ("user_settings"."default_opacity" BETWEEN 0 AND 100);--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_margin_range" CHECK ("user_settings"."default_margin_percent" >= 0 AND "user_settings"."default_margin_percent" <= 20);--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_tile_spacing_range" CHECK ("user_settings"."default_tile_spacing_percent" >= 5 AND "user_settings"."default_tile_spacing_percent" <= 100);