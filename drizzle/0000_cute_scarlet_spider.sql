CREATE TABLE "media_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_uid" text NOT NULL,
	"media_type" text NOT NULL,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"work_status" text,
	"title" text NOT NULL,
	"original_title" text,
	"creator" text,
	"release_year" integer,
	"release_date" text,
	"cover_url" text,
	"external_source" text,
	"external_id" text,
	"official_url" text,
	"custom_recap_url" text,
	"synopsis" text,
	"genres" text,
	"seasons_breakdown" jsonb,
	"current_page" integer DEFAULT 0 NOT NULL,
	"total_pages" integer,
	"current_season" integer DEFAULT 1 NOT NULL,
	"total_seasons" integer,
	"current_episode" integer DEFAULT 0 NOT NULL,
	"total_episodes" integer,
	"current_volume" integer DEFAULT 1 NOT NULL,
	"total_volumes" integer,
	"current_chapter" integer DEFAULT 0 NOT NULL,
	"total_chapters" integer,
	"runtime_minutes" integer,
	"started_at" text,
	"completed_at" text,
	"last_activity_at" text,
	"overall_rating" integer,
	"personal_recap" text,
	"personal_notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "unit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"media_item_id" integer NOT NULL,
	"user_uid" text NOT NULL,
	"unit_type" text NOT NULL,
	"season_number" integer,
	"episode_number" integer,
	"volume_number" integer,
	"chapter_number" integer,
	"page_number" integer,
	"unit_title" text,
	"rating" integer,
	"tracked_date" text NOT NULL,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"email" text NOT NULL,
	"display_name" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
ALTER TABLE "media_items" ADD CONSTRAINT "media_items_user_uid_users_uid_fk" FOREIGN KEY ("user_uid") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_logs" ADD CONSTRAINT "unit_logs_media_item_id_media_items_id_fk" FOREIGN KEY ("media_item_id") REFERENCES "public"."media_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_logs" ADD CONSTRAINT "unit_logs_user_uid_users_uid_fk" FOREIGN KEY ("user_uid") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_items_user_uid_idx" ON "media_items" USING btree ("user_uid");--> statement-breakpoint
CREATE INDEX "unit_logs_user_media_idx" ON "unit_logs" USING btree ("user_uid","media_item_id");--> statement-breakpoint
CREATE INDEX "unit_logs_user_date_idx" ON "unit_logs" USING btree ("user_uid","tracked_date");