# Mini HRM v0.1.0 — first release

A small but **real, working HR management app for small companies** —
employees, departments, leave requests with an approval flow, leave
balances, basic attendance, and a dashboard. Vietnamese UI, zero runtime
dependencies, data persisted to a JSON file.

## Highlights

- **Login & roles** — server-side sessions, passwords stored only as
  scrypt hashes. Admins manage everything; employees see only their own
  profile, leave requests and attendance.
- **Employees & departments** — full CRUD with per-field validation,
  live search, combined filters, sorting and pagination; department
  headcounts that always reconcile with the employee list, and a
  department with employees cannot be deleted.
- **Leave requests with approval flow** — submit → approve/reject, a
  decided request cannot be decided twice. Each employee has their own
  annual leave allowance (default 10 days); only approved requests
  deduct, and a request beyond the remaining balance is blocked with a
  clear message.
- **Attendance** — check-in / check-out (one record per employee per
  day) plus a **monthly attendance report**: days present, late days
  (after 08:30), total work hours — for the whole company as admin, or
  just your own row as an employee.
- **CSV both ways** — export exactly the filtered employee list; import
  employees from CSV (admin only) with per-row validation: only valid
  rows are imported, duplicate emails are skipped (never overwritten),
  and every rejected row is reported with its reason.
- **Dashboard** — headcount per department, pending leave requests, and
  company-wide leave used / remaining totals.

## Run it (one command after install)

```bash
npm ci
npm run dev        # builds and starts the server
# open http://localhost:3000
```

Data persists to a JSON file (`data/hrm.json` by default; override with
`HRM_DATA_FILE`). Delete that file to reset to the seed data. `PORT`
changes the port (default 3000).

## Demo accounts (seed data — defaults, for evaluation only)

The app ships with seed data: 4 departments, 20 employees, and these
**default demo accounts**:

| Role     | Email             | Password   |
|----------|-------------------|------------|
| Admin/HR | `admin@demo.com`  | `admin123` |
| Employee | any seeded employee email, e.g. `an.nguyen@demo.com` | `123456` |

These are public demo defaults so anyone can try the app immediately.
**Do not use them for real company data** — if you deploy Mini HRM for
actual use, replace the seed data and credentials first.

## Known limitations

- **Single-machine JSON file storage** — no database, no multi-instance
  deployment; built for one small company on one server.
- **Sessions are in memory** — a server restart logs everyone out.
- **No payroll, by design** — salaries are stored as employee data, but
  there is no payroll calculation, payslip, tax or insurance feature.
- **Only two roles** (admin / employee) — no granular per-department
  permissions yet.
- **Vietnamese UI only.**

## Verification

`npm run check` (ESLint + strict TypeScript + dependency-cruiser layer
gates + Vitest) is fully green: **114/114 tests**, including an automated
test for every one of the 26 acceptance rules from the product spec.
Domain coverage: 96.5% lines, 100% functions. A real end-to-end run with
`curl` (login, CRUD, leave approval, attendance, CSV export/import,
restart persistence) is recorded in `KET-QUA-CHAY-THAT.md` in the repo.
