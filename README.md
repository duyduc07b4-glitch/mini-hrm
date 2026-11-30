# Mini HRM

**A small but real, working HR management app for small companies** — employees, departments, leave requests with an approval flow, basic attendance, and a dashboard. Vietnamese UI, zero runtime dependencies, one command to run.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)
![Gates](https://img.shields.io/badge/gates-lint%20%7C%20types%20%7C%20layers%20%7C%20tests-brightgreen)
![Tests](https://img.shields.io/badge/tests-131%20passing-brightgreen)

> **The first real product built by the AI factory** on top of the
> [`ai-factory-template`](../ai-factory-template) — the tidy software-factory
> frame with machine-enforced guardrails (ESLint bans, dependency-cruiser
> layer boundaries, strict TypeScript, CI gates, evidence-based PRs).
> Mini HRM was built inside those rails without loosening a single rule:
> `npm run check` is fully green, and every one of the 26 acceptance rules
> from the product spec has an automated test.

## Quick start

```bash
npm ci
npm run dev        # builds and starts the server
# open http://localhost:3000
```

Demo accounts (seed data: 4 departments, 20 employees):

| Role     | Email             | Password   |
|----------|-------------------|------------|
| Admin/HR | `admin@demo.com`  | `admin123` |
| Employee | any seeded employee email, e.g. `an.nguyen@demo.com` | `123456` |

Data persists to a JSON file (`data/hrm.json` by default; override with
`HRM_DATA_FILE`). Delete that file to reset to the seed data. Login
sessions persist separately to `sessions.json` next to the data file
(override with `HRM_SESSIONS_FILE`) — see Authentication below. `PORT`
changes the port (default 3000).

## Features

- **Authentication** — login/logout with server-side sessions; passwords are
  stored only as scrypt hashes, never in plain text. Unauthenticated visits
  are redirected to the login page. Every signed-in user (admin or employee)
  can change their own password (Đổi mật khẩu): the current password must be
  verified, the new one needs at least 8 characters, must differ from the
  current password and must be typed twice; the current session stays
  signed in, and every *other* session of the same user is revoked on a
  successful change — other devices must sign in again with the new
  password. Sessions of other users are never affected, and a failed
  change attempt revokes nothing. Sessions are stored server-side in a
  JSON file and **survive server restarts** — restarting the server no
  longer signs everyone out. The file stores only SHA-256 hashes of the
  session tokens, never the tokens themselves, so leaking the file does
  not leak live sessions; deleting the file signs everyone out.
  Sessions have no expiry (unchanged); if a stored record ever carries
  an expiry, expired records are pruned when the server starts.
- **Dashboard** — total employees, total departments, pending leave
  requests, and a per-department headcount chart that always reconciles
  with the employee list.
- **Employees** — create / view / edit / delete with per-field validation
  (required fields, email format, duplicate-email detection), live search
  by name / code / email, combined department + status filters, sorting,
  and pagination (10 per page). Status badges: green = active,
  yellow = probation, gray = resigned.
- **Departments** — create / edit / delete (with confirmation), live
  headcount per department; a department that still has employees cannot
  be deleted.
- **Leave requests** — employees submit requests; admins approve or reject;
  a decided request cannot be decided twice. Each employee has their own
  annual leave allowance (default 10 days, editable by admins in the
  employee profile); only approved requests deduct from the balance,
  creating a request beyond the remaining balance is blocked with a clear
  message, and used / remaining days show in the employee profile and on
  the dashboard.
- **Attendance** — basic check-in / check-out, one record per employee per
  day, with duplicate check-in protection.
- **Monthly attendance report** — per-employee summary for a month
  (YYYY-MM): days present, late days (check-in after 08:30), and total
  work hours (check-out − check-in). Admins see the whole company,
  employees only their own row; exportable as CSV.
- **CSV export** — exports exactly the currently filtered employee list
  with the columns: code, name, email, phone, department, position,
  start date, status.
- **CSV import** (admin only) — paste or upload a CSV (name, email,
  department, position, start date, salary). Every row is validated
  individually; only valid rows are imported, duplicate emails are
  skipped (never overwritten), and the result is a transparent report:
  how many rows imported and exactly why each rejected row failed.
- **Roles** — admins manage everything; employees see only their own
  profile, their own leave requests, and their own attendance.

## Architecture

The factory frame's 3-layer architecture, enforced by machine gates —
not by convention:

```
src/ui/       HTTP routing + HTML pages. Talks only to domain services.
src/domain/   Pure business logic: types, validation, services.
              Defines ports (repository, password hasher, sessions).
src/infra/    Port implementations: JSON-file repository, scrypt hasher,
              JSON-file session manager (persistent sessions, hashed
              tokens) plus an in-memory session manager.
src/main.ts   Composition root — the only place the layers are wired.
```

- `eslint.config.js` — bans (e.g. direct `setTimeout`, `process.env` and
  cross-layer imports in domain) with guidance messages.
- `.dependency-cruiser.cjs` — layer boundaries: domain touches neither ui
  nor infra; ui never reaches infra directly; no circular imports.
- `tsconfig.json` — strict TypeScript.
- CI (`.github/workflows/ci.yml`) runs all four gates plus a domain
  coverage threshold (≥ 80% lines/functions).

## Verification

```bash
npm run check          # lint + typecheck + depcruise + tests (137 tests)
npm run test:coverage  # domain coverage: 96.3% lines, 100% functions, 82.3% branches
```

The 26 acceptance rules from the spec each map to an automated test
(login errors, search/filter/pagination, status colors, delete
confirmations, seed-data counts, dashboard reconciliation, department
headcounts, CSV columns, hashed passwords, …). A real end-to-end run —
server started, main flows exercised with `curl`, including a restart to
prove persistence — is recorded in
[`KET-QUA-CHAY-THAT.md`](KET-QUA-CHAY-THAT.md).

Release history lives in [`CHANGELOG.md`](CHANGELOG.md); the notes for
the current release are in
[`RELEASE-NOTES-v0.2.0.md`](RELEASE-NOTES-v0.2.0.md).

## Scope notes

Payroll is intentionally out of scope. Leave requests and attendance were
added beyond the original demo spec as the "first real product" upgrade;
the spec's rule 15 (which excluded them from the demo) is therefore
honored only for payroll, and the corresponding test asserts exactly that.

## License

MIT © Nguyen Duy Duc
