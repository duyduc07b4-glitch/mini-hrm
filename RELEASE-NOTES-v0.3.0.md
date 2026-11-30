# Mini HRM v0.3.0 — login sessions that survive restarts

A **session-persistence release**. Everything from v0.2.0 is unchanged —
employees, departments, leave with approval flow and balances,
attendance, CSV both ways, dashboard, and self-service password change
with revocation of other sessions — and on top of it, login sessions are
now **stored server-side in a JSON file** and **survive server
restarts**. Restarting the server no longer signs everyone out.

## Highlights

- **Persistent sessions (`FileSessionManager`)** — the composition root
  now wires a file-backed session manager (infra) instead of the
  in-memory one. Sessions are persisted to `sessions.json` next to the
  data file (override with `HRM_SESSIONS_FILE`), written atomically
  (temp file + rename, the same discipline as the data repository), and
  reloaded on startup, so a restart no longer signs everyone out.
- **Only token hashes on disk** — the file stores only the SHA-256 hash
  of each session token, never the raw token, so leaking the file does
  not leak live sessions: a hash cannot be presented as a token.
- **Revocations persist too** — the v0.2.0 behavior is unchanged while
  the server runs and now also across restarts: a successful password
  change revokes every other session of that user, and those revocations
  are written to the file, so a revoked session stays revoked after a
  restart (verified end-to-end against a real server across restarts).
- **Fail-closed storage** — a corrupt sessions file does not crash the
  server; it is treated as "no sessions" and everyone simply signs in
  again.
- **Nothing else moved** — no new dependencies (still zero runtime
  dependencies), no data-format change for the main data file, no new
  settings beyond the optional `HRM_SESSIONS_FILE` override. Session
  lifetime rules are unchanged (sessions have no expiry); stored records
  that do carry an expiry are pruned on load.

## Upgrading from v0.2.0

No migration. Replace the code, reinstall, restart:

```bash
npm ci
npm run dev        # builds and starts the server
```

Your existing data file (`data/hrm.json` by default) is read as-is:
accounts, passwords, leave balances and attendance are untouched, and
the demo accounts below keep working with the same credentials. On
first start, the server creates `sessions.json` next to the data file
and keeps it updated from then on.

One visible effect of the upgrade: because v0.2.0 kept sessions in
memory, the restart that performs the upgrade itself signs everyone out
once — that is the pre-existing v0.2.0 behavior. From that restart
onward, sessions persist.

## Run it (one command after install)

```bash
npm ci
npm run dev        # builds and starts the server
# open http://localhost:3000
```

Data persists to a JSON file (`data/hrm.json` by default; override with
`HRM_DATA_FILE`). Login sessions persist separately to `sessions.json`
next to the data file (override with `HRM_SESSIONS_FILE`). Delete the
data file to reset to the seed data; delete `sessions.json` to sign
everyone out. `PORT` changes the port (default 3000).

## Demo accounts (seed data — defaults, for evaluation only)

The app ships with seed data: 4 departments, 20 employees, and these
**default demo accounts**:

| Role     | Email             | Password   |
|----------|-------------------|------------|
| Admin/HR | `admin@demo.com`  | `admin123` |
| Employee | any seeded employee email, e.g. `an.nguyen@demo.com` | `123456` |

These are public demo defaults so anyone can try the app immediately.
**Do not use them for real company data** — if you deploy Mini HRM for
actual use, replace the seed data and credentials first. (Since v0.2.0,
each user can change their own password after signing in, but the seed
credentials themselves stay public knowledge.)

## Known limitations

- **Deleting `sessions.json` signs everyone out** — the file is the
  session store; treat it like part of the app's data.
- **Write access to the sessions file is trusted** — the stored hashes
  cannot be used as tokens, but anyone who can *write* the file can
  forge session records, so it needs the same protection as the data
  file.
- **One server process at a time** — the storage model is still a
  single process on a single machine; two processes sharing one
  sessions file can overwrite each other's latest writes.
- **Sessions have no expiry** — unchanged from previous releases; a
  session stays valid until sign-out, a password change revoking it,
  or deletion of the sessions file. (Stored records that carry an
  expiry are pruned on load, so adding expiry later needs no format
  change.)
- **Single-machine JSON file storage** — no database, no multi-instance
  deployment; built for one small company on one server.
- **No payroll, by design** — salaries are stored as employee data, but
  there is no payroll calculation, payslip, tax or insurance feature.
- **Only two roles** (admin / employee) — no granular per-department
  permissions yet.
- **Vietnamese UI only.**

## Verification

`npm run check` (ESLint + strict TypeScript + dependency-cruiser layer
gates + Vitest) is fully green: **137/137 tests** — the 131 tests of
v0.2.0 plus 6 new ones covering the file-backed session manager:
sessions surviving a reload from the same file, only SHA-256 token
hashes (never raw tokens) present in the file on disk, an end-to-end
login → restart → change-password flow in which the other session is
revoked and stays revoked after another reload, `destroyAllForUserExcept`
persisting to the file, expired stored records being pruned on load,
and a corrupt sessions file failing closed instead of crashing. Domain
coverage: 96.3% lines, 100% functions, 82.3% branches. The release
package was additionally smoke-tested from a clean unpack: the server
starts, the demo admin signs in, the server process is restarted, and
the pre-restart session is still valid afterwards; sign-out then works
normally.
