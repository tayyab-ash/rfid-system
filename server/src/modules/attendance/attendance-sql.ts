import { Prisma } from '../../../generated/prisma/client';
import { startOfDay, today } from '../../common/dates';
import { ENV } from '../../config/env.config';
import { keptScansFrom } from '../scans/scan-cleanup.service';
import type { GateSettingsDto } from '../settings/dto/gate-settings.dto';

type Options = {
  /** First and last day, "YYYY-MM-DD". Days to come are left out. */
  from: string;
  to: string;
  rules: GateSettingsDto;
  /** Conditions on "people p", each starting with AND. */
  people: Prisma.Sql;
  now?: Date;
};

/**
 * For raw SQL, to follow WITH: the table "attendance", with a row for each
 * person and day on which attendance was kept. This is the only place that
 * decides who was present, late or absent. It is never stored.
 *
 * The first allowed scan of the day counts, also at gates that only check
 * cards. Its direction is not proof: at a gate for both, whoever did not scan
 * out yesterday is recorded as leaving when they arrive. So an exit in time
 * counts as arriving, and a later one as an arrival nobody recorded.
 */
export function attendanceTable({
  from,
  to,
  rules,
  people,
  now = new Date(),
}: Options): Prisma.Sql {
  const zone = Prisma.sql`${ENV.TIMEZONE}::text`;
  const keptFrom = rules.keepScansMonths
    ? keptScansFrom(rules.keepScansMonths, now)
    : new Date(0);
  // The first moment the card could have opened the gate
  const usableFrom = rules.allowUndelivered
    ? Prisma.sql`coalesce(c.assigned_at, c.delivered_at)`
    : Prisma.sql`c.delivered_at`;
  const isUnexpired = rules.allowExpired
    ? Prisma.sql`true`
    : Prisma.sql`(c.valid_till IS NULL OR c.valid_till >= w.day)`;

  return Prisma.sql`
    days AS (
      SELECT day, begins_at, ends_at,
        begins_at >= ${keptFrom} AS is_kept,
        EXISTS (
          SELECT 1 FROM scans s
          WHERE s.created_at >= begins_at AND s.created_at < ends_at
            AND s.result = 'VALID'
        ) AS has_scans
      FROM (
        SELECT d::date AS day,
          d::timestamp AT TIME ZONE ${zone} AS begins_at,
          (d::timestamp + interval '1 day') AT TIME ZONE ${zone} AS ends_at
        FROM generate_series(
          ${from}::date::timestamp,
          least(${to}::date, ${today(now)}::date)::timestamp,
          interval '1 day'
        ) d
      ) calendar
    ),
    plan AS (
      SELECT t.id AS type_id, d.*,
        extract(isodow FROM d.day)::int = ANY(a.weekdays)
          AND NOT EXISTS (
            SELECT 1 FROM holidays h
            WHERE d.day BETWEEN h.starts_on AND h.ends_on
          ) AS is_working,
        -- The whole last minute is still on time
        (d.day + a.start_time::time + make_interval(mins => a.grace_minutes + 1))
          AT TIME ZONE ${zone} AS late_from
      FROM days d
      CROSS JOIN person_types t
      CROSS JOIN LATERAL (
        SELECT * FROM attendance_schedules
        WHERE type_id = t.id AND starts_on <= d.day
        ORDER BY starts_on DESC
        LIMIT 1
      ) a
      WHERE t.is_active AND cardinality(a.weekdays) > 0
    ),
    arrivals AS (
      SELECT s.person_id,
        (s.created_at AT TIME ZONE ${zone})::date AS day,
        min(s.created_at) AS first_at,
        (array_agg(s.direction ORDER BY s.created_at, s.id))[1] AS direction
      FROM scans s
      JOIN people p ON p.id = s.person_id
      WHERE s.created_at >= ${startOfDay(from)}
        AND s.created_at < ${startOfDay(to, 1)}
        AND s.result = 'VALID' ${people}
      GROUP BY 1, 2
    ),
    attendance AS (
      SELECT p.id AS person_id, w.day, w.is_working, r.first_at,
        CASE
          WHEN NOT w.is_kept THEN 'NO_DATA'
          WHEN r.first_at < w.late_from
            OR (r.first_at IS NOT NULL AND NOT w.is_working) THEN 'PRESENT'
          WHEN r.first_at IS NOT NULL AND r.direction = 'EXIT' THEN 'UNCLEAR'
          WHEN r.first_at IS NOT NULL THEN 'LATE'
          WHEN NOT w.is_working THEN 'DAY_OFF'
          -- The readers were down, or everyone had a day off
          WHEN NOT w.has_scans AND w.late_from <= ${now} THEN 'NO_DATA'
          WHEN p.status = 'BLOCKED' THEN 'BLOCKED'
          WHEN NOT EXISTS (
            SELECT 1 FROM cards c
            WHERE c.person_id = p.id
              AND ${usableFrom} < w.late_from
              AND (c.closed_at IS NULL OR c.closed_at >= w.late_from)
              AND ${isUnexpired}
          ) THEN 'NO_CARD'
          WHEN w.late_from > ${now} THEN 'NOT_IN'
          ELSE 'ABSENT'
        END AS status
      FROM plan w
      JOIN people p ON p.type_id = w.type_id AND p.created_at < w.ends_at
      LEFT JOIN arrivals r ON r.person_id = p.id AND r.day = w.day
      WHERE true ${people}
    )`;
}
