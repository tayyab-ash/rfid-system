# Setting up the system for a new customer

Each customer gets their own installation and database. Almost everything that differs between customers is set in the app, without changing code.

## 1. Before the first start

Copy `server/.env.example` to `server/.env` and fill in:

| Setting | What to enter |
|---|---|
| `NODE_ENV` | `production` for a real installation |
| `DATABASE_URL` | The customer's own database |
| `JWT_*_SECRET`, `TOKEN_HASH_SECRET` | A new value for each, made with `openssl rand -hex 32`. Never reuse them between customers |
| `TIMEZONE` | Such as `Asia/Karachi`. Decides when a card's last valid day ends |
| `APP_URL`, `CORS_ORIGINS` | The address where people open the app |
| `TRUST_PROXY` | `true` only behind a reverse proxy. Let the proxy pass web sockets for `/api/v1/socket` |
| `MAIL_DRIVER`, `MAIL_FROM`, `RESEND_API_KEY` | `resend` and the customer's sender address. `log` is refused in production |
| `GOTENBERG_URL` | Needed for printing cards and vouchers |
| `STORAGE_DIR` | Photos and designs. Back it up together with the database |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | The first administrator. Remove the password after the first start |
| `SEED_SAMPLE_DATA` | `false`. The sample departments and programs belong to one university |

For the client, set `VITE_API_URL` in `client/.env` to the address of the API before building it.

Then run `npx prisma migrate deploy` and `npm run db:seed` in `server/`, and sign in as the first administrator.

## 2. In the app, in this order

Later steps use what earlier ones create.

1. **Branding**: name, logo and main color. Used in the app, in emails and on the standard card.
2. **Person types**: who gets cards, such as students, employees, visitors or contractors. For each type, choose which fields are shown or required, rename them, and add your own fields. The layout of a national ID is set here too, with `#` for each digit. Switch on the self-service portal only after checking the email addresses on record, because people sign in with them. Every sign-in sends an email, so also check the daily limit of your email service.
3. **Departments, programs, levels and sessions**: only the ones their person types use. Programs are added inside their department on the Departments page, and a person can only get a program of their own department.
4. **Roles**: start from the ones that are there, then rename or change them. Most permissions can be limited to one person type.
5. **Designs**: the standard card works for everyone. To use the customer's own, see [Card and voucher designs](../README.md#card-and-voucher-designs).
6. **Card types**: which card each person type can get, its design and the reprint fee. Use 0 for no fee.
7. **Bank details**: currency, account and voucher design. Only needed when reprints cost money.
8. **Gate setup**: whether expired cards or cards not handed over may pass, how long scans are kept, and the network readers. Set each reader and gate screen to entry, exit or both to record who is inside, and choose when someone who did not scan out counts as gone.
9. **Attendance setup**: working days, start time and minutes of grace for each person type, and the holidays. Leave out types that do not pass a gate every day, such as people who live on the premises, or they count as absent. Attendance comes from the scans, so choose under Gate setup to keep them long enough.
10. **Users**: invite the staff. Then import the people from Excel or CSV.

## 3. What needs a change in the code

| To change | Where |
|---|---|
| Characters allowed in names (now letters and spaces) | `isName()` in `server/src/modules/people/person-rules.ts`, and the same rule in `client/src/features/people/field-rules.ts` |
| Icon in the browser tab | `client/public/favicon.svg` |
| Roles and person types that a new installation starts with | `server/prisma/seeds/` |
| A new permission | `server/src/common/permissions.ts` |
| A new value on cards | `server/src/modules/designs/placeholders.ts` and `server/src/modules/cards/card-values.ts` |
| A new reason to refuse a card at the gate | `server/src/modules/scans/judge-scan.ts` |
| What counts as present, late or absent | `server/src/modules/attendance/attendance-sql.ts` |
| Another email provider | `server/src/common/mail/mail.service.ts` |
| File storage other than the local disk | `server/src/common/storage/storage.service.ts` |

All texts are in English and written in the code. There is no translation system yet.

## 4. Check before handing over

1. Invite a second person and sign in as them. This proves that email works.
2. Add one person with a photo, request a card, print it, assign an RFID number and deliver it.
3. Scan that card on the gate screen, and on each network reader.
4. Request a reprint, download the voucher and record the payment.
5. Sign in once with each role and check that it sees only what it should.
