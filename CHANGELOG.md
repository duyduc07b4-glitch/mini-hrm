# Changelog

All notable changes to Mini HRM are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versioning follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.3.0] — 2026-11-30

Session-persistence release: login sessions are now stored server-side
in a JSON file (hashed tokens only) and survive server restarts, so a
restart no longer signs everyone out. No data migration — existing data
files and demo accounts work unchanged.

### Changed

- **Sessions now survive server restarts** — the composition root wires a
  new `FileSessionManager` (infra) instead of the in-memory one. Sessions
  are persisted to `sessions.json` next to the data file (override with
  `HRM_SESSIONS_FILE`), written atomically (temp file + rename, the same
  discipline as the data repository), and reloaded on startup, so a
  restart no longer signs everyone out. The file stores only the SHA-256
  hash of each token — never the raw token — so leaking the file does not
  leak live sessions. Password changes still revoke the user's other
  sessions, and those revocations are persisted too (verified end-to-end
  against a real server across restarts). Session lifetime rules are
  unchanged (sessions have no expiry); stored records that do carry an
  expiry are pruned on load. Honest remaining limits: deleting
  `sessions.json` signs everyone out; the file's hashes cannot be used
  as tokens, but anyone who can write the file can forge session records,
  so it needs the same protection as the data file; and the storage model
  is still one server process at a time — two processes sharing one
  sessions file can overwrite each other's latest writes. A corrupt
  sessions file fails closed (everyone signs in again) instead of
  crashing the server.

## [0.2.0] — 2026-11-30

Account-security release: signed-in users can now change their own
password, and a successful change signs out every other device. No data
migration — existing data files and demo accounts work unchanged.

### Added

- **Change password** — every signed-in user (admin or employee) can change
  their own password from the new "Đổi mật khẩu" section
  (`POST /api/change-password`): the current password is verified against
  the stored scrypt hash, the new password must be at least 8 characters,
  must differ from the current one and must be typed twice; each failure is
  reported per field in Vietnamese and changes nothing. The current session
  stays signed in; on a successful change, all other sessions of the same
  user are revoked (the `SessionManager` port gained
  `destroyAllForUserExcept`), so other devices must sign in again with the
  new password. Sessions of other users are never affected.

## [0.1.0] — 2026-11-28

First release. A small but real, working HR management app for small
companies: Vietnamese UI, zero runtime dependencies, data persisted to a
JSON file, one command to run.

### Added

- **Authentication & roles** — login/logout with server-side sessions;
  passwords stored only as scrypt hashes, never in plain text.
  Unauthenticated visits are redirected to the login page. Two roles:
  admins manage everything; employees see only their own profile, their
  own leave requests and their own attendance.
- **Employees** — create / view / edit / delete with per-field validation
  (required fields, email format, duplicate-email detection), live search
  by name / code / email, combined department + status filters, sorting,
  and pagination (10 per page). Status badges: active, probation,
  resigned.
- **Departments** — create / edit / delete (with confirmation) and a live
  headcount per department; a department that still has employees cannot
  be deleted.
- **Dashboard** — total employees, total departments, pending leave
  requests, company-wide leave used / remaining totals, and a
  per-department headcount chart that always reconciles with the
  employee list.
- **CSV export** — exports exactly the currently filtered employee list
  (code, name, email, phone, department, position, start date, status).
- **CSV import** (admin only) — paste or upload a CSV (name, email,
  department, position, start date, salary). Every row is validated
  individually; only valid rows are imported, duplicate emails are
  skipped (never overwritten), and the result is a transparent report:
  how many rows were imported and exactly why each rejected row failed.
- **Leave requests with approval flow** — employees submit requests;
  admins approve or reject; a decided request cannot be decided twice.
- **Leave balance per employee** — each employee has their own annual
  leave allowance (default 10 days, editable by admins in the employee
  profile). Only approved requests deduct from the balance; creating a
  request beyond the remaining balance is blocked with a clear message.
  Used / remaining days show in the employee profile and on the
  dashboard.
- **Attendance** — basic check-in / check-out, one record per employee
  per day, with duplicate check-in protection.
- **Monthly attendance report** — per-employee summary for a month
  (YYYY-MM): days present, late days (check-in after 08:30), and total
  work hours (check-out − check-in). Admins see the whole company,
  employees only their own row; exportable as CSV.
- **Seed data** — 4 departments and 20 employees with demo accounts, so
  the app can be explored immediately (see the README for the demo
  credentials).

### Known limitations

- **Single-machine JSON file storage** — all data lives in one JSON file
  on one machine. There is no database, no multi-instance deployment,
  and no concurrent-write protection beyond the single running process.
  Suitable for one small company on one server, not for scale-out.
- **Sessions are in memory** — restarting the server logs everyone out.
- **No payroll, by design** — salaries are stored as employee data and
  shown in profiles, but no payroll calculation, payslips, tax or
  insurance computation is included or planned for this product.
- **Only two roles** — admin and employee. There are no granular,
  per-department permissions (e.g. a department manager who can approve
  leave only for their own team).
- **Vietnamese UI only** — no i18n yet.
