-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'PHOTO_SUBMITTED';

-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "by_cardholder" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "person_types" ADD COLUMN     "has_portal" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "photo_submissions" (
    "person_id" UUID NOT NULL,
    "version" UUID,
    "refused_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "photo_submissions_pkey" PRIMARY KEY ("person_id")
);

-- CreateTable
CREATE TABLE "portal_challenges" (
    "id" UUID NOT NULL,
    "person_id" UUID,
    "lookup_hash" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "otp_hash" TEXT NOT NULL,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "verified_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "portal_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portal_sessions" (
    "id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "portal_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "photo_submissions_created_at_idx" ON "photo_submissions"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "portal_challenges_token_hash_key" ON "portal_challenges"("token_hash");

-- CreateIndex
CREATE INDEX "portal_challenges_lookup_hash_created_at_idx" ON "portal_challenges"("lookup_hash", "created_at");

-- CreateIndex
CREATE INDEX "portal_challenges_person_id_idx" ON "portal_challenges"("person_id");

-- CreateIndex
CREATE INDEX "portal_challenges_created_at_idx" ON "portal_challenges"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "portal_sessions_token_hash_key" ON "portal_sessions"("token_hash");

-- CreateIndex
CREATE INDEX "portal_sessions_person_id_idx" ON "portal_sessions"("person_id");

-- CreateIndex
CREATE INDEX "portal_sessions_expires_at_idx" ON "portal_sessions"("expires_at");

-- AddForeignKey
ALTER TABLE "photo_submissions" ADD CONSTRAINT "photo_submissions_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_challenges" ADD CONSTRAINT "portal_challenges_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_sessions" ADD CONSTRAINT "portal_sessions_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

