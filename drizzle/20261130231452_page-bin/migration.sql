CREATE TABLE "deleted_pages" (
	"id" text PRIMARY KEY,
	"issue_id" text NOT NULL,
	"page" jsonb NOT NULL,
	"after_page_id" text,
	"page_number" integer NOT NULL,
	"deleted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "deleted_pages_issue_deleted_idx" ON "deleted_pages" ("issue_id","deleted_at");--> statement-breakpoint
ALTER TABLE "deleted_pages" ADD CONSTRAINT "deleted_pages_issue_id_issues_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE;