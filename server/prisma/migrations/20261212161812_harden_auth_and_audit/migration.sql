-- "User" becomes "users" by renaming, so existing accounts are kept.
-- Earlier timestamps were stored as UTC without a zone; they are converted as such.

-- Stored token and code hashes change format, so everyone signs in again.
DELETE FROM "auth_sessions";
DELETE FROM "otp_challenges";

-- Users
ALTER TABLE "User" RENAME TO "users";
ALTER TABLE "users" RENAME CONSTRAINT "User_pkey" TO "users_pkey";
ALTER INDEX "User_username_key" RENAME TO "users_username_key";
ALTER INDEX "User_email_key" RENAME TO "users_email_key";
ALTER TABLE "users"
  ALTER COLUMN "phone" DROP NOT NULL,
  ALTER COLUMN "last_login_at" SET DATA TYPE TIMESTAMPTZ(3) USING "last_login_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" DROP DEFAULT,
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" SET DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';
UPDATE "users" SET "email" = lower("email");
ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase" CHECK ("email" = lower("email"));

-- Roles become data in a later migration
DROP TYPE "RoleCode";

-- Sign-in codes
DROP INDEX "otp_challenges_expires_at_idx";
DROP INDEX "otp_challenges_user_id_idx";
ALTER TABLE "otp_challenges"
  DROP COLUMN "destination",
  ALTER COLUMN "expires_at" SET DATA TYPE TIMESTAMPTZ(3),
  ALTER COLUMN "verified_at" SET DATA TYPE TIMESTAMPTZ(3),
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3);
CREATE INDEX "otp_challenges_user_id_created_at_idx" ON "otp_challenges"("user_id", "created_at");

-- Sessions
DROP INDEX "auth_sessions_expires_at_idx";
ALTER TABLE "auth_sessions"
  DROP COLUMN "device_name",
  ADD COLUMN "previous_token_hash" TEXT,
  ADD COLUMN "rotated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN "expires_at" SET DATA TYPE TIMESTAMPTZ(3),
  ALTER COLUMN "revoked_at" SET DATA TYPE TIMESTAMPTZ(3),
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3);

-- Audit log
CREATE TABLE "audit_logs" (
  "id" BIGSERIAL NOT NULL,
  "action" TEXT NOT NULL,
  "entity_type" TEXT,
  "entity_id" TEXT,
  "before" JSONB,
  "after" JSONB,
  "actor_id" UUID,
  "request_id" UUID,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at");
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
