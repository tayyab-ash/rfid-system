-- CreateEnum
CREATE TYPE "PersonStatus" AS ENUM ('ACTIVE', 'BLOCKED');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('PREVIEW', 'RUNNING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "ImportRowStatus" AS ENUM ('READY', 'INVALID', 'IMPORTED', 'SKIPPED');

-- AlterTable
ALTER TABLE "role_permissions" DROP CONSTRAINT "role_permissions_pkey",
ADD COLUMN     "scope" TEXT NOT NULL DEFAULT '*',
ADD CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id", "permission", "scope");

-- CreateTable
CREATE TABLE "person_types" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "plural_name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "fields" JSONB NOT NULL,
    "custom_fields" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "person_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "people" (
    "id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "identifier" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "national_id" TEXT,
    "guardian_name" TEXT,
    "designation" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "date_of_birth" DATE,
    "issue_date" DATE,
    "valid_till" DATE,
    "notes" TEXT,
    "department_id" UUID,
    "program_id" UUID,
    "session_id" UUID,
    "photo_version" UUID,
    "status" "PersonStatus" NOT NULL DEFAULT 'ACTIVE',
    "block_reason" TEXT,
    "custom_fields" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "people_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_jobs" (
    "id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "created_by_id" UUID,
    "file_name" TEXT NOT NULL,
    "status" "ImportStatus" NOT NULL DEFAULT 'PREVIEW',
    "columns" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_rows" (
    "job_id" UUID NOT NULL,
    "row_number" INTEGER NOT NULL,
    "status" "ImportRowStatus" NOT NULL,
    "source" JSONB NOT NULL,
    "values" JSONB,
    "problems" TEXT[],
    "photo_key" TEXT,

    CONSTRAINT "import_rows_pkey" PRIMARY KEY ("job_id","row_number")
);

-- CreateIndex
CREATE UNIQUE INDEX "person_types_key_key" ON "person_types"("key");

-- CreateIndex
CREATE UNIQUE INDEX "person_types_name_key" ON "person_types"("name");

-- CreateIndex
CREATE UNIQUE INDEX "person_types_plural_name_key" ON "person_types"("plural_name");

-- CreateIndex
CREATE INDEX "people_type_id_created_at_idx" ON "people"("type_id", "created_at");

-- CreateIndex
CREATE INDEX "people_department_id_idx" ON "people"("department_id");

-- CreateIndex
CREATE INDEX "people_program_id_idx" ON "people"("program_id");

-- CreateIndex
CREATE INDEX "people_session_id_idx" ON "people"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "people_type_id_identifier_key" ON "people"("type_id", "identifier");

-- CreateIndex
CREATE UNIQUE INDEX "people_type_id_national_id_key" ON "people"("type_id", "national_id");

-- CreateIndex
CREATE INDEX "import_jobs_created_at_idx" ON "import_jobs"("created_at");

-- CreateIndex
CREATE INDEX "import_rows_job_id_status_row_number_idx" ON "import_rows"("job_id", "status", "row_number");

-- AddForeignKey
ALTER TABLE "people" ADD CONSTRAINT "people_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "person_types"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "people" ADD CONSTRAINT "people_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "people" ADD CONSTRAINT "people_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "people" ADD CONSTRAINT "people_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "person_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "import_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Identifiers are normalized by the API; this keeps it that way
ALTER TABLE "people" ADD CONSTRAINT "people_identifier_uppercase" CHECK ("identifier" = upper("identifier"));

-- Fast "contains" search over the columns the people list searches
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "people_full_name_trgm" ON "people" USING GIN ("full_name" gin_trgm_ops);
CREATE INDEX "people_identifier_trgm" ON "people" USING GIN ("identifier" gin_trgm_ops);
CREATE INDEX "people_national_id_trgm" ON "people" USING GIN ("national_id" gin_trgm_ops);
CREATE INDEX "people_phone_trgm" ON "people" USING GIN ("phone" gin_trgm_ops);
CREATE INDEX "people_email_trgm" ON "people" USING GIN ("email" gin_trgm_ops);
