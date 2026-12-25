# RFID System

ID card management: people records, card requests, printing, RFID assignment, delivery, fees and gate validation.

- `server/`: NestJS API, Prisma, PostgreSQL
- `client/`: React, Vite, shadcn/ui

To set it up for a new customer, see [docs/CUSTOMIZING.md](docs/CUSTOMIZING.md).

## Run it locally

Needs Node 22 or later and Docker (or any PostgreSQL 16+).

1. Start PostgreSQL on port 5433: `docker compose -f docker-compose.dev.yml up -d`

   Cards and vouchers also need [Gotenberg](https://gotenberg.dev). If you have none running yet, add `--profile pdf` before `up` to start it on port 3100. Otherwise set `GOTENBERG_URL` in `server/.env` to yours.
2. In `server/`:
   1. `npm install`
   2. Copy `.env.example` to `.env`, then fill in the secrets and the first administrator's password.
   3. `npx prisma migrate deploy && npm run db:seed`
   4. `npm run start:dev` (API on port 3009, API docs at `/docs`)
3. In `client/`: `npm install && npm run dev` (app on port 5175)

Emails, including sign-in codes and invite links, are printed in the server console while `MAIL_DRIVER=log`. Set `SEED_SAMPLE_DATA=true` before seeding to get example departments, programs and sessions.

After pulling changes, run `npm install`, `npx prisma migrate deploy` and `npm run db:seed` again in `server/`. All three are safe to repeat.

## Everyday commands

| Where | Command | Purpose |
|---|---|---|
| `server/` | `npm test` | Unit and integration tests; uses the `rfid_test` database. Tests of real PDFs are skipped when Gotenberg is not running |
| `server/` | `npm run db:migrate` | Create a migration after editing `prisma/schema.prisma` |
| `server/` | `npm run openapi` | Regenerate the client's API types after changing a route or DTO |
| `client/` | `npm test` | Client tests |
| both | `npm run format` | Format the code with Prettier |
| both | `npm run lint`, `npm run typecheck`, `npm run build` | Checks before finishing a change |

## Cards

| Status | Next step | Permission |
|---|---|---|
| `PENDING` | Print. A reprint with a fee waits here until its voucher is paid | `card.print` |
| `PRINTED` | Assign an RFID number | `card.assign` |
| `ASSIGNED` | Deliver, after comparing a number the person shows | `card.deliver` |
| `DELIVERED` | In use, until it is reported lost or replaced | `card.request` |
| `LOST`, `CANCELLED` | The end | |

The steps are in `server/src/modules/cards/card-state.ts`. Only `card.override` can set a status outside them, with a reason.

- **Validity:** each card has its own "Valid till" date, chosen when it is requested. For anyone with a session it can be no later than 31 December of the session's last year (2025-2029 → 31/12/2029). People have no date of their own. Without a date, a card lasts until the session ends, or has no end for people without a session.
- **Card status** in the people lists is the person's newest card that is not cancelled: "Not requested yet", "To be printed" and so on, or "Expired" once a card in use is past its date. A blocked person shows "Blocked".
- **Reprints** for a lost, damaged or expired card cost the card type's fee. Only "our own mistake" is free.
- **Request cards** (`/request-cards`) requests first cards for up to 500 people at once. People who could not get one are listed with the reason.
- **Drafts:** while someone new is added, the form is kept as a draft on the server, for that user only. Drafts are under the Drafts button on the people list and are deleted after 30 days.

## Self-service portal

At `/my`, cardholders see their card, report it lost, request a reprint, download the voucher and send a new photo. It is off until someone switches it on for a person type, under Person types.

- **Signing in** takes the ID number and the email on record, then a code sent to that email. Whoever reads that inbox can cancel the card, so the emails on record must be correct. The page says when the ID number does not exist or the email is not the one on record, and only sends a code when both are right. With `MAIL_DRIVER=log` the code is in the server console.
- **Sessions** last 7 days. They end at once when staff change the email or switch the portal off. They have cookies and tables of their own (`server/src/modules/portal/`), so a cardholder can never reach a route for staff.
- **Limits:** 30 seconds between codes, 5 unused codes an hour and 10 a day for the same details, 5 guesses for each code, and 20 tries in 15 minutes for one ID number.
- **Photos** wait under "Photos to approve" for someone with `person.manage`. The current photo stays in use until then.
- **Emails:** cardholders of a type with the portal switched on get one when their card is requested, paid, printed, ready to collect, handed over, reported lost or cancelled, and when staff correct its status. They wait in `card_emails` and are sent in the background, about 90 a minute, with new tries for about 21 hours. Nobody without an email on record gets one.
- **Cancelled requests** show with the reason staff gave, until there is a newer request. So write it for the cardholder.
- **Blocked people** can only look and report a loss.
- **Many people behind one address**, as on a campus network, share `RATE_LIMIT_LIMIT`. Raise it if they see "Too many attempts".

What cardholders do is marked "Cardholder" in the history and the audit log.

## Card and voucher designs

A design is an HTML file, or a ZIP with the HTML, its images and fonts. Import it on the Designs screen, which lists every placeholder, then choose it under Card types (cards) or Bank details (vouchers). The files in `server/prisma/seeds/designs/` are good examples to start from.

- Each element with `data-page` is one side of the card.
- `<meta name="page-size" content="54mm 85.6mm">` is the paper size, and `<meta name="design-width" content="638">` the width in pixels the design was drawn at.
- `{{fullName}}` shows a value. `data-if="photo"` prints an element only when there is one, `data-unless="photo"` only when there is none.
- Scripts, links to other websites and unknown tags are removed on import, and the screen says what was removed.
- Gotenberg only has a few fonts. Put others in the ZIP and use `@font-face`.

## Gate

Cards are checked in two ways. Both write to the scan log and follow the rules on the Gate setup screen:

- **Gate screen** (`/gate`), for a person with a USB reader that types into the browser. Needs `gate.validate`.
- **Device API**, for readers on the network. Add the device under Gate setup to get its key.

```bash
curl http://localhost:3009/api/v1/device/scans -H "X-Device-Key: <key>" -H "Content-Type: application/json" -d '{"rfidNumber":"04:A2:1B:9F"}'
```

The answer is always status 200 for a valid key, with `allowed` (open the gate or not), `result`, a short `message` for a display, and `person`. `GET /api/v1/device` tests the address and key. `direction` is `ENTRY`, `EXIT` or null. What decides a result is in `server/src/modules/scans/judge-scan.ts`. The gate screen is green for allowed, yellow for an expired card, red for every other refusal and gray when the server could not be reached.

### Entry and exit

Each network reader has a mode under Gate setup, and each gate screen has one that its browser remembers:

- **Check only** (the default) checks the card and does not record who is inside.
- **Entry** and **Exit** are for gates with separate lanes.
- **Entry and exit** works it out: someone who is inside is leaving, anyone else is entering. The same card at the same gate within 30 seconds counts once.

Whoever wants out may leave, even with an expired card or when blocked, so that nobody is locked in. Those who can block people are told when a blocked person leaves. Lost, cancelled and unknown cards are refused both ways.

**Use separate lanes where blocked people must be kept out.** A gate for both cannot see that someone left without a scan. Until they drop off the list, their next scan counts as leaving, and passes even when they are blocked.

`/inside` lists who is inside now and prints an evacuation list. Whoever does not scan out drops off after 24 hours, which Gate setup can change to 12 hours or never. The rules are in `server/src/modules/scans/movement.ts`. The list is kept in its own table, so deleting old scans does not change it.

## Attendance

Under Reports, "Attendance" shows who was present, late or absent on a day, and adds it up over a period. The person page shows the last 30 days. Working hours for each person type and the holidays are set under Attendance setup, which needs `person_type.manage`. Types without working hours have no attendance.

- **Nothing is stored.** Each report works it out again from the scans, in `server/src/modules/attendance/attendance-sql.ts`, the only place with the rules. So attendance goes back only as far as the scan log is kept (Gate setup).
- **The first allowed scan of the day decides**, also at gates that only check cards. Refused scans do not count.
- **An exit as the first scan** counts as arriving when it is in time, because a gate for both records whoever did not scan out yesterday as leaving. When it is later, the status is "Present, arrival not recorded".
- **Nobody is absent** without a card that would have opened the gate, while blocked, on holidays, before they were added, or on a day without any allowed scan ("No data").
- **Hours change by adding new ones** with a later first day. Editing hours that started already, or adding a holiday in the past, changes past reports.
- **Limits:** a day ends at midnight, so night shifts do not fit. Blocking is not kept by date: whoever is blocked now is "Blocked" on past days without a scan too. Correcting a card to "Delivered" makes it count from that moment on.

## Live updates and notifications

- After each successful change, the API tells all signed-in browsers what *kind* of record changed, such as `card`. They load what is on screen again through the normal API, so no data and no permission rules are needed on this connection.
- Everything recorded with `AuditService` is announced by itself. Call `noteChange()` for other changes, or `RealtimeService.announce()` for work in the background. Which queries a kind reloads is listed in `client/src/features/live/changed-queries.ts`.
- `NotificationsService` saves news for single users, inside the transaction of the change. Unread news of one group is counted in one notification. To add a kind: the enum in the schema, the list in `notification.dto.ts`, and its text in `client/src/features/notifications/describe.ts`.
- This works for one server process. Several would need a socket.io Redis adapter.

## Reports, exports and saved views

- The dashboard (`/`) is one page for everyone. `DashboardService` fills only the parts a user has the permission for.
- Reports link each number to the list behind it, so a report and its list must use the same filter. The card report, for example, uses the `card` filter of the people list.
- To let people save a list as a file, call `ExportService.fromList()` with the list's own method. Its filters and access checks then apply to the file too. Wrap the user in `limitedTo(actor, 'data.export')`, and add an `<ExportMenu>` to the table on the client. Every export is in the audit log.
- `<SavedViews table="...">` works on any table that uses `useTableParams`.

## Conventions

- New screens follow [docs/DESIGN.md](docs/DESIGN.md).
- Every API route declares who may use it: `@Can('user.read')`, `@SignedIn()`, `@ForCardholders()`, `@ForDevices()` or `@Public()`. A route with none is refused, and a test fails.
- Permissions are listed in `server/src/common/permissions.ts`. Add one there and it appears in the roles screen. The Super Admin role has new permissions automatically; add them to the other starting roles in `server/prisma/seeds/roles.ts`.
- Some permissions can be limited to a person type, such as `person.read` for students only. Routes using them must also check the type, with `assertCan()` or `permittedTypes()`.
- What is recorded about a kind of person (student, employee, visitor) is set on the Person types screen. `checkPerson()` in `server/src/modules/people/person-rules.ts` is the only place that checks it; the form and the import both use it.
- Calendar dates are "YYYY-MM-DD" text in the API. Use the helpers in `server/src/common/dates.ts`.
- Names, colors, roles and lists belong in the database, not in code, so each customer can change them.
- Throw `AppException` with a code from `server/src/common/errors/app.exception.ts`. Every error response has the shape `{ error: { code, message, fields?, requestId } }`.
- Record changes with `AuditService`, passing the transaction so both are saved together.
- Everything sent to Gotenberg goes through `renderDocument()` or `renderPreview()` in `server/src/modules/designs/render-design.ts`. They add the policy that blocks scripts and network access.
- Lists use `PageQueryDto` on the server, and `DataTable` with `useTableParams` on the client.
