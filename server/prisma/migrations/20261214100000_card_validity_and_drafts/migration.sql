-- AlterEnum
ALTER TYPE "ReprintCause" ADD VALUE 'EXPIRED';

-- AlterTable
ALTER TABLE "cards" ADD COLUMN     "valid_till" DATE;

-- CreateTable
CREATE TABLE "person_drafts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "values" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "person_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "person_drafts_user_id_type_id_idx" ON "person_drafts"("user_id", "type_id");

-- AddForeignKey
ALTER TABLE "person_drafts" ADD CONSTRAINT "person_drafts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_drafts" ADD CONSTRAINT "person_drafts_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "person_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Cards made before this have the date their holder had
UPDATE "cards" c SET "valid_till" = p."valid_till" FROM "people" p WHERE p."id" = c."person_id";
