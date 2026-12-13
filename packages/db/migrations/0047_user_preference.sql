CREATE TABLE "user_preference" (
	"user_id" text PRIMARY KEY NOT NULL,
	"locale" text NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_preference_locale_check" CHECK ("user_preference"."locale" in ('en', 'he'))
);
--> statement-breakpoint
ALTER TABLE "user_preference" ADD CONSTRAINT "user_preference_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Task 095: each user's language. A person reads, adds and changes only their own row (no access function: the
-- row is the user's, not a workspace's). Nobody deletes one, the app included: the row goes with its user
-- (on delete cascade). The key can't be changed either: app_user updates only the language and its time.
ALTER TABLE user_preference ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY user_preference_select ON user_preference FOR SELECT
  USING (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
CREATE POLICY user_preference_insert ON user_preference FOR INSERT
  WITH CHECK (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
CREATE POLICY user_preference_update ON user_preference FOR UPDATE
  USING (user_id = current_setting('app.user_id', true))
  WITH CHECK (user_id = current_setting('app.user_id', true));
--> statement-breakpoint
REVOKE DELETE ON user_preference FROM app_user;
--> statement-breakpoint
REVOKE UPDATE ON user_preference FROM app_user;
--> statement-breakpoint
GRANT UPDATE (locale, updated_at) ON user_preference TO app_user;
