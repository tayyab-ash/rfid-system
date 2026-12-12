-- The national ID field of the first person types was called "CNIC". Types
-- where someone already chose another name are left alone.
UPDATE "person_types"
SET "fields" = (
  SELECT jsonb_agg(
    CASE
      WHEN item @> '{"field": "nationalId", "label": "CNIC"}'
        THEN jsonb_set(item, '{label}', '"CNIC/National ID"')
      ELSE item
    END
    ORDER BY position
  )
  FROM jsonb_array_elements("fields") WITH ORDINALITY AS list(item, position)
)
WHERE "fields" @> '[{"field": "nationalId", "label": "CNIC"}]';
