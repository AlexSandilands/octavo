CREATE TABLE "bullets" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"image_id" text NOT NULL,
	"scale" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "default_bullet" text;--> statement-breakpoint
CREATE INDEX "bullets_image_id_idx" ON "bullets" ("image_id");--> statement-breakpoint
ALTER TABLE "bullets" ADD CONSTRAINT "bullets_image_id_images_id_fkey" FOREIGN KEY ("image_id") REFERENCES "images"("id") ON DELETE CASCADE;