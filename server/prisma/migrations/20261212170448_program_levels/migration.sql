-- Program levels become a managed list. Levels typed in so far are kept.
CREATE TABLE "program_levels" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "program_levels_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "program_levels_name_key" ON "program_levels"("name");

-- Common levels to start with. They can be renamed or deleted in the app.
INSERT INTO "program_levels" ("id", "name", "updated_at")
SELECT gen_random_uuid(), name, now()
FROM unnest(ARRAY['Certificate', 'Diploma', 'Bachelor', 'Master', 'MPhil', 'PhD']) AS name;

-- One entry per other level in use, ignoring letter case and outer spaces
INSERT INTO "program_levels" ("id", "name", "updated_at")
SELECT gen_random_uuid(), min(trim(p."level")), now()
FROM "programs" p
WHERE NOT EXISTS (
  SELECT 1 FROM "program_levels" l WHERE lower(l."name") = lower(trim(p."level"))
)
GROUP BY lower(trim(p."level"));

ALTER TABLE "programs" ADD COLUMN "level_id" UUID;
UPDATE "programs" p
SET "level_id" = l."id"
FROM "program_levels" l
WHERE lower(l."name") = lower(trim(p."level"));
ALTER TABLE "programs"
  ALTER COLUMN "level_id" SET NOT NULL,
  DROP COLUMN "level";

CREATE INDEX "programs_level_id_idx" ON "programs"("level_id");
ALTER TABLE "programs" ADD CONSTRAINT "programs_level_id_fkey" FOREIGN KEY ("level_id") REFERENCES "program_levels"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
