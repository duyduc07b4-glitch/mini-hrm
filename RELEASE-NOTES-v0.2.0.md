# Mini HRM v0.2.0 — change your own password, sign out other devices

An **account-security release**. Everything from v0.1.0 is unchanged —
employees, departments, leave with approval flow and balances,
attendance, CSV both ways, dashboard — and on top of it, signed-in users
can now **change their own password**, and a successful change
**revokes every other session of that user**, so a password change on
one device signs out all the others.

## Highlights

- **Change password (Đổi mật khẩu)** — every signed-in user, admin or
  employee, gets a "Đổi mật khẩu" section (`POST /api/change-password`).
  The current password is verified against the stored scrypt hash; the
  new password must be at least 8 characters, must differ from the
  current one, and must be typed twice. Every failure is reported per
  field in Vietnamese and changes nothing — a failed attempt neither
  changes the password nor touches any session.
- **Other sessions revoked on success** — the session you are using
  stays signed in, but every other session of the same user is revoked
  (the `SessionManager` port gained `destroyAllForUserExcept`), so other
  devices must sign in again with the new password. Sessions belonging
  to other users are never affected.
- **Nothing else moved** — no new dependencies (still zero runtime
  dependencies), no data-format change, no new settings.

## Upgrading from v0.1.0

No migration. Replace the code, reinstall, restart:

```bash
npm ci
npm run dev        # builds and starts the server
```

Your existing data file (`data/hrm.json` by default) is read as-is:
accounts, passwords, leave balances and attendance are untouched, and
the demo accounts below keep working with the same credentials.

One visible effect of the upgrade: because sessions live in memory
(see Known limitations), the restart itself signs everyone out once —
that is the pre-existing v0.1.0 behavior, not something v0.2.0 changes.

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
actual use, replace the seed data and credentials first. (v0.2.0's
change-password feature lets each user replace their own password
afterwards, but the seed credentials themselves stay public knowledge.)

## Known limitations

- **Sessions are in memory** — a server restart logs everyone out,
  including sessions that a password change would otherwise have kept
  or revoked. Session revocation on password change applies while the
  server keeps running; there is no persistent session store yet.
- **Single-machine JSON file storage** — no database, no multi-instance
  deployment; built for one small company on one server.
- **No payroll, by design** — salaries are stored as employee data, but
  there is no payroll calculation, payslip, tax or insurance feature.
- **Only two roles** (admin / employee) — no granular per-department
  permissions yet.
- **Vietnamese UI only.**

## Verification

`npm run check` (ESLint + strict TypeScript + dependency-cruiser layer
gates + Vitest) is fully green: **131/131 tests** — the 114 tests of
v0.1.0 (including an automated test for every one of the 26 acceptance
rules from the product spec) plus 17 new ones covering the two v0.2.0
features: correct/incorrect current password, new-password rules
(length, difference, confirmation), per-field errors, the current
session surviving a change, other sessions of the same user being
revoked, and other users' sessions staying untouched. Domain coverage:
96.3% lines, 100% functions, 82.3% branches. The release package was
additionally smoke-tested from a clean unpack: the server starts, the
demo admin signs in, a password change succeeds, the second session is
signed out, and the new password is required to sign back in.
