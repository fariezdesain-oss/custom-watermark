CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"display_name" text,
	"avatar_url" text,
	"storage_quota_bytes" bigint DEFAULT 262144000 NOT NULL,
	"max_presets" integer DEFAULT 20 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_quota_positive" CHECK ("profiles"."storage_quota_bytes" > 0),
	CONSTRAINT "profiles_max_presets_positive" CHECK ("profiles"."max_presets" > 0)
);
--> statement-breakpoint
CREATE TABLE "results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"watermark_id" uuid,
	"media_type" text NOT NULL,
	"original_filename" text NOT NULL,
	"output_format" text NOT NULL,
	"mime_type" text NOT NULL,
	"storage_key" text NOT NULL,
	"thumbnail_storage_key" text,
	"file_size_bytes" bigint NOT NULL,
	"thumbnail_size_bytes" bigint DEFAULT 0 NOT NULL,
	"width" integer,
	"height" integer,
	"duration_seconds" numeric(10, 2),
	"config_snapshot" jsonb NOT NULL,
	"status" text DEFAULT 'ready' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone DEFAULT now() + interval '30 days' NOT NULL,
	CONSTRAINT "results_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "results_thumbnail_storage_key_unique" UNIQUE("thumbnail_storage_key"),
	CONSTRAINT "results_media_type_valid" CHECK ("results"."media_type" IN ('image', 'video')),
	CONSTRAINT "results_filename_length" CHECK (char_length("results"."original_filename") BETWEEN 1 AND 255),
	CONSTRAINT "results_output_format_valid" CHECK ("results"."output_format" IN ('jpg', 'png', 'webp', 'mp4')),
	CONSTRAINT "results_file_size_positive" CHECK ("results"."file_size_bytes" > 0),
	CONSTRAINT "results_thumbnail_size_nonnegative" CHECK ("results"."thumbnail_size_bytes" >= 0),
	CONSTRAINT "results_status_valid" CHECK ("results"."status" IN ('pending_upload', 'ready', 'expired', 'deleted'))
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "user_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"theme" text DEFAULT 'system' NOT NULL,
	"auto_save_results" boolean DEFAULT false NOT NULL,
	"default_watermark_id" uuid,
	"default_mode" text DEFAULT 'single' NOT NULL,
	"default_position_preset" text DEFAULT 'bottom-right' NOT NULL,
	"default_x_ratio" numeric(6, 4) DEFAULT '0.9000' NOT NULL,
	"default_y_ratio" numeric(6, 4) DEFAULT '0.9000' NOT NULL,
	"default_scale_percent" numeric(5, 2) DEFAULT '20.00' NOT NULL,
	"default_opacity" integer DEFAULT 75 NOT NULL,
	"default_margin_percent" numeric(5, 2) DEFAULT '4.00' NOT NULL,
	"default_rotation_deg" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"default_tile_spacing_percent" numeric(5, 2) DEFAULT '25.00' NOT NULL,
	"default_image_format" text DEFAULT 'png' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_settings_theme_valid" CHECK ("user_settings"."theme" IN ('light', 'dark', 'system')),
	CONSTRAINT "user_settings_mode_valid" CHECK ("user_settings"."default_mode" IN ('single', 'tiling')),
	CONSTRAINT "user_settings_position_valid" CHECK ("user_settings"."default_position_preset" IN ('top-left', 'top-center', 'top-right', 'middle-left', 'center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right', 'custom')),
	CONSTRAINT "user_settings_x_ratio_range" CHECK ("user_settings"."default_x_ratio" >= 0 AND "user_settings"."default_x_ratio" <= 1),
	CONSTRAINT "user_settings_y_ratio_range" CHECK ("user_settings"."default_y_ratio" >= 0 AND "user_settings"."default_y_ratio" <= 1),
	CONSTRAINT "user_settings_scale_range" CHECK ("user_settings"."default_scale_percent" >= 5 AND "user_settings"."default_scale_percent" <= 80),
	CONSTRAINT "user_settings_opacity_range" CHECK ("user_settings"."default_opacity" BETWEEN 1 AND 100),
	CONSTRAINT "user_settings_margin_range" CHECK ("user_settings"."default_margin_percent" >= 0 AND "user_settings"."default_margin_percent" <= 25),
	CONSTRAINT "user_settings_rotation_range" CHECK ("user_settings"."default_rotation_deg" >= -180 AND "user_settings"."default_rotation_deg" <= 180),
	CONSTRAINT "user_settings_tile_spacing_range" CHECK ("user_settings"."default_tile_spacing_percent" >= 5 AND "user_settings"."default_tile_spacing_percent" <= 200),
	CONSTRAINT "user_settings_image_format_valid" CHECK ("user_settings"."default_image_format" IN ('jpg', 'png', 'webp'))
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "watermarks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"storage_key" text NOT NULL,
	"mime_type" text NOT NULL,
	"file_size_bytes" bigint NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watermarks_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "watermarks_name_length" CHECK (char_length("watermarks"."name") BETWEEN 1 AND 80),
	CONSTRAINT "watermarks_mime_type_valid" CHECK ("watermarks"."mime_type" IN ('image/png', 'image/jpeg', 'image/webp')),
	CONSTRAINT "watermarks_file_size_range" CHECK ("watermarks"."file_size_bytes" > 0 AND "watermarks"."file_size_bytes" <= 10485760),
	CONSTRAINT "watermarks_dimensions_positive" CHECK ("watermarks"."width" > 0 AND "watermarks"."height" > 0)
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_id_user_id_fk" FOREIGN KEY ("id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "results" ADD CONSTRAINT "results_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "results" ADD CONSTRAINT "results_watermark_id_watermarks_id_fk" FOREIGN KEY ("watermark_id") REFERENCES "public"."watermarks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_default_watermark_id_watermarks_id_fk" FOREIGN KEY ("default_watermark_id") REFERENCES "public"."watermarks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watermarks" ADD CONSTRAINT "watermarks_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_results_user_created" ON "results" USING btree ("user_id","created_at" DESC);--> statement-breakpoint
CREATE INDEX "idx_results_expires_ready" ON "results" USING btree ("expires_at") WHERE "results"."status" = 'ready';--> statement-breakpoint
CREATE INDEX "idx_watermarks_user_created" ON "watermarks" USING btree ("user_id","created_at" DESC);--> statement-breakpoint
CREATE UNIQUE INDEX "idx_watermarks_single_default" ON "watermarks" USING btree ("user_id") WHERE "watermarks"."is_default" = true;