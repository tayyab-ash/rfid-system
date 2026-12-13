-- People no longer have a date of their own: only cards do.
-- Cards that still have no date keep the one their person had.
UPDATE "cards" c SET "valid_till" = p."valid_till"
FROM "people" p
WHERE p."id" = c."person_id" AND c."valid_till" IS NULL;

-- The field disappears from every person type
UPDATE "person_types" SET "fields" = (
  SELECT coalesce(jsonb_agg(f ORDER BY n), '[]'::jsonb)
  FROM jsonb_array_elements("fields") WITH ORDINALITY AS e(f, n)
  WHERE f->>'field' <> 'validTill'
);

-- AlterTable
ALTER TABLE "people" DROP COLUMN "valid_till";
