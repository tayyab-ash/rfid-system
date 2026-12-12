-- Students started with an extra "Student ID" field that is not needed. Only
-- the field goes; any values already recorded stay in "people"."custom_fields".
UPDATE "person_types"
SET "custom_fields" = (
  SELECT coalesce(jsonb_agg(item ORDER BY position), '[]')
  FROM jsonb_array_elements("custom_fields") WITH ORDINALITY AS list(item, position)
  WHERE item->>'key' <> 'student_id'
)
WHERE "key" = 'students' AND "custom_fields" @> '[{"key": "student_id"}]';
