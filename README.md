# RFID System

ID card management: people records, card requests, printing, RFID assignment, delivery, fees and gate validation.

- `server/`: NestJS API, Prisma, PostgreSQL
- `client/`: React, Vite, shadcn/ui

## Run it locally

Needs Node 22 or later and Docker (or any PostgreSQL 16+).

1. Start PostgreSQL on port 5433: `docker compose -f docker-compose.dev.yml up -d`
2. In `server/`:
   1. `npm install`
   2. Copy `.env.example` to `.env`, then fill in the secrets and the first administrator's password.
   3. `npx prisma migrate deploy && npm run db:seed`
   4. `npm run start:dev` (API on port 3009, API docs at `/docs`)
3. In `client/`: `npm install && npm run dev` (app on port 5175)

Sign-in codes are printed in the server console while `MAIL_DRIVER=log`.

## Everyday commands

| Where | Command | Purpose |
|---|---|---|
| `server/` | `npm test` | Unit and integration tests; uses the `rfid_test` database |
| `server/` | `npm run db:migrate` | Create a migration after editing `prisma/schema.prisma` |
| `server/` | `npm run openapi` | Regenerate the client's API types after changing a route or DTO |
| `client/` | `npm test` | Client tests |
| both | `npm run lint`, `npm run typecheck`, `npm run build` | Checks before finishing a change |

## Conventions

- Every API route needs a session unless it is marked `@Public()`.
- Throw `AppException` with a code from `server/src/common/errors/app.exception.ts`. Every error response has the shape `{ error: { code, message, fields?, requestId } }`.
- Record changes with `AuditService`, passing the transaction so both are saved together.
- Lists use `PageQueryDto` on the server, and `DataTable` with `useTableParams` on the client.
