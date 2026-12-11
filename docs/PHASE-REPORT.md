# PHASE REPORT — iPhone Manager

## PHASE 1 — AUDIT (2026-12-11) · READY WITH BLOCKERS
Environment: Ubuntu 22.04.5, 32 vCPU, 62 GiB RAM, 2.7 TB free. Port 8000 free.
Node v20.20.2 at `~/.local/node/bin`. Shared host (mail/web/DB stack present) → project isolated.
Blocker: XXTouch/XXTLanControl protocol unverified (no device/docs). → Device/Live-Screen
built as honest stubs; Web + Account features proceed.

## PHASE 2–3 + partial 4–5 — FOUNDATION / ACCOUNTS / DEVICE+LIVE SCAFFOLD (2026-12-11)

### Environment & versions
- Node 20.20.2, PostgreSQL 14.25 (dedicated cluster `.pgdata`, 127.0.0.1:54330), PM2.
- Served at `http://<LAN_IP>:8000` (same-origin API `/api`, Socket.IO same origin).

### Files created
- `backend/` — Express+TS modular monolith: config, db(pool+migrate), middleware(auth,error),
  modules(auth, accounts, users, devices, livescreen, dashboard, audit, settings), realtime(socket), utils(crypto,logger,http).
- `backend/migrations/0001_init.sql` — full schema.
- `frontend/` — Vite+React+TS+Tailwind SPA: contexts(auth,theme,i18n), ui components, 12 pages.
- `scripts/` — db.sh, backup.sh, restore.sh. `ecosystem.config.cjs`. `.env`(600)/`.env.example`. README.

### DB / config / ports
- New DB `iphone_manager` + role `iphone_admin`, localhost-only, trust local. Port 54330.
- Web/API/WS on 8000. No existing service touched; no firewall/port changes.

### Features implemented (status)
| Area | Status |
|---|---|
| Auth: login, logout, me, change-password, rate-limit, auto-lockout | implemented, tested |
| Sessions: server-side, revocable, expiry cleanup | implemented, tested |
| RBAC: super_admin/admin/customer matrix, backend-enforced | implemented, tested |
| Accounts: CRUD, search/filter/pagination, status | implemented, tested |
| Account secrets: AES-256-GCM at rest, masked list, reveal/copy (audited) | implemented, tested |
| Bulk import: preview (valid/invalid/dup/existing) + commit (skip/update), per-line result | implemented, tested |
| Export: masked + full (privileged, audited) | implemented |
| Trash: soft-delete, restore, permanent delete (super admin) | implemented, tested |
| Users: list/create/update, lock/disable, reset-sessions, anti-escalation, last-super-admin guard | implemented, tested |
| Devices: register/update/delete, groups, assignment (revoke ends lease) | implemented |
| Live Screen: grid/single UI, exclusive lease API, takeover | implemented (no stream) |
| Dashboard: admin + customer stats, device status chart | implemented, tested |
| Audit/activity logs: categorized, secret-redacted, paginated | implemented, tested |
| Settings: general + system status (DB + adapter) | implemented |
| i18n VI/EN, Light/Dark, responsive, Green Professional | implemented |
| XXTouch device discovery/stream/touch | NOT IMPLEMENTED (unverified protocol) |

### Tests run (actual results)
- Backend unit: crypto round-trip/tamper (9 assertions), bulk parser → **9 pass / 0 fail**.
- Backend typecheck: pass. Frontend `tsc -b && vite build`: pass.
- API smoke (prod on :8000): health, login, me, dashboard, account create/list/import, encryption-at-rest verified (DB stores `v1:` ciphertext), reveal.
- Security acceptance (live API): IDOR cross-tenant read → **404**; customer account list → **0**;
  customer → admin Users API → **403**; cross-tenant delete → **404**; owner isolation confirmed.
- Backup → restore into test DB → **users restored OK**.

### RAM/CPU
- Backend process idle ≈ 70 MB RSS under PM2 (`max_memory_restart: 400M`). Host load negligible.
  No soak/load test for streaming (no device). Baseline only.

### Bugs found & handled
- `npm`/`pm2` failed via `env node` (Node off PATH) → documented `export PATH` + PM2 env PATH.
- Postgres on 55432 (allow_phobo) required a password we don't own → created an isolated cluster instead.

### Blocked / not tested
- XXTouch discovery, live stream, touch/keyboard/screenshot: **blocked** on protocol verification.
- Memory soak under real streaming: **not testable** without a device.
- HTTPS cookie `secure` flag: off (LAN HTTP); flip when TLS is added.

### Backup / rollback reference
- `scripts/backup.sh` (retains 30), `scripts/restore.sh` (safe into test DB). Verified round-trip.

### To confirm before next phase
1. XXTouch/XXTLanControl version + access to a test device/docs → to implement a real adapter.
2. Expected device count / concurrent streams → to set stream & resource limits.
3. Whether to add HTTPS for the LAN (enables `secure` cookies, stricter CSP).

## PHASE 4–5 — XXTOUCH VERIFIED + LIVE SCREEN (2026-12-11, same day)

A real device was made available (192.168.6.35) and the protocol was verified live.

### Verified facts (evidence: live HTTP calls)
- Device: iPhone 6s (iPhone8,1 / A1633), iOS 15.8.5, 750×1334, TrollStore install.
- API: TouchSprite/XXTouch-Elite style, GCDWebServer, TCP **46952**.
  - `GET /deviceinfo` → JSON (model, iOS, resolution, battery, is_locked, is_running, …).
  - `GET /snapshot` → PNG screenshot (750×1334). **Live screen works via snapshot polling.**
- Open ports observed: 46952 (API), 62078 (iOS lockdownd). 22/80/443/8100 closed.

### Capability matrix (verified)
| Capability | Support | Evidence |
|---|---|---|
| Device status | ✅ PASS | GET /deviceinfo returns live JSON |
| Screenshot / live stream | ✅ PASS | GET /snapshot returns PNG; UI polls 1s (single) / 4s (grid) |
| Device discovery (mDNS) | ❌ not implemented | manual registration (ip + port) |
| Touch / swipe | ✅ PASS | `touch.tap(x,y)` + `touch.on():move():off()` via Lua; verified tap & swipe change the screen |
| Buttons (Home/Lock/Vol) | ✅ PASS | `key.press("HOMEBUTTON"/"LOCK"/"VOLUME_UP"/…)` verified |
| Text input | ✅ implemented | `app.input_text(...)` (byte-safe Lua encoding) |
| Authentication | ⚠ none observed on API | LAN-only; device API is unauthenticated. Mitigate by network isolation |

### Implemented
- `xxtouch.client.ts` (read-only HTTP client), `TouchSpriteAdapter` (status + snapshot, stream=true).
- `POST /api/devices/:id/connect` → pulls live info, updates row (status/model/iOS/res/battery/last_seen).
- `GET /api/devices/:id/snapshot` → access-checked PNG proxy.
- Frontend Live Screen: real snapshot polling with object-URL cleanup (no leak); grid + single; play/pause.
  Device list: Connect/refresh button; register form takes API port (default 46952).
- End-to-end verified through port 8000: register → connect (online, 100% battery) → snapshot (PNG).

### Control implementation (authorized by user, verified on device)
- Mechanism: XXTouch runs one Lua script at a time via `PUT /write_file` →
  `POST /select_script_file` → `POST /launch_script_file`. Launch returns code 3
  ("A script is running already") if busy, so the client waits for `is_running=false`
  (polls /deviceinfo) before each launch and retries. Verified reliable for rapid
  consecutive tap/swipe/home actions.
- Backend: `runLua` + `control.{tap,swipe,key,text}`; routes `POST /api/live-screen/:id/{tap,swipe,key,text}`
  — all require an active control **lease** held by the caller (one controller per device).
- Frontend Single View: click image = tap, drag = swipe (coords mapped object-contain aware);
  Home/Lock/Vol± buttons; "Take control"/"Release" lease; ~0.9s snapshot refresh.
- Allowed keys restricted server-side; text content never logged (only length).

### Still open
- mDNS discovery (`_touchelf._tcp` / bonjour) to auto-find devices (currently manual register).
- The device API has **no auth** — keep strictly LAN-isolated; never port-forward 46952.
- Soak/load test with multiple concurrent streams; adaptive snapshot rate/limits.
- Text input relies on the on-screen focus/keyboard context on the device.

## PHASE 6 — HARDENING & OPS (2026-12-11)

- **Auto-discovery**: `POST /api/devices/discover` scans a LAN /24 (default = server subnet,
  or a given prefix) on port 46952 `/deviceinfo`, concurrency 48. Live test on 192.168.6.x:
  **found 55 real XXTouch iPhones in ~5.4s**, correctly flags already-registered ones.
  Frontend: "Scan LAN" modal with per-device Register.
- **Optional LAN HTTPS**: set `TLS_CERT_FILE`/`TLS_KEY_FILE` → server runs HTTPS and the
  session cookie becomes `Secure` automatically. `scripts/gen-cert.sh` makes a self-signed pair.
- **CI**: `.github/workflows/ci.yml` runs backend typecheck+unit tests and frontend typecheck+build.
- **Soak test**: 630 snapshot requests + 30 connects through the app; backend RSS plateaued at
  ~112 MB (66→96→99→112→112.8), i.e. **no linear leak**; process stayed online.
- **Bug fixed (found via testing)**: wrong-password login returned HTTP 500 instead of 401 —
  the lockout UPDATE used an untyped NULL `$2` (`could not determine data type`). Fixed with
  explicit `$2::timestamptz` casts. Re-verified: wrong pw → 401, correct pw → 200.
- **Admin password** reset to a strong random value (handed to the user to change in Profile).
- Dropped 2FA per user request.

Remaining optional: mDNS (vs current subnet scan), multi-stream load test, `pm2 startup` (needs sudo).

**Priority:** Security > Data Integrity > Stability > Performance > UI.

---

## Patch — Account Manager nine-field model (2026-12-11)

Scope-limited patch per `prompts/PATCH_ACCOUNT_MANAGER_NINE_FIELDS.md`. Workflow followed:
audit → owner approval (status kept as existing enum) → implement → test.

**Schema (additive, backward-compatible)** — `backend/migrations/0003_accounts_nine_fields.sql`:
added `mail TEXT` (non-secret), `passmail_enc TEXT` (AES-256-GCM, sensitive), `geo TEXT` (non-secret).
Existing rows unaffected. Rollback = `DROP COLUMN` the three (documented in the migration).

**9 fields** (import/export order): `UID | PASS | COOKIE | TOKEN | MAIL | PASSMAIL | GEO | Ghi Chú | Trạng Thái`.
Sensitive (masked/reveal/encrypted): PASS, COOKIE, TOKEN, PASSMAIL. Status kept to the existing
enum `active/inactive/error`; imported values are normalized (empty→active, synonyms like
`Pending`→inactive, unknown→rejected with a safe per-line reason).

**Files changed**
- `backend/src/modules/accounts/accounts.parse.ts` — rewritten: exactly-9-field parser, per-line
  validation (missing/extra fields, inner `|`, email format, status), error messages never contain
  PASS/COOKIE/TOKEN/PASSMAIL values.
- `backend/src/modules/accounts/accounts.routes.ts` — create/update/list/reveal/import(preview+commit)/
  export extended to 9 fields; reveal now serves `passmail`; export (masked & full) emits 9 columns.
- `backend/src/modules/accounts/accounts.parse.test.ts` — rewritten for 9-field (12 cases incl. secret-
  redaction + status mapping).
- `backend/package.json` — `test` script fixed to actually discover nested `*.test.ts` (was missing the
  parse suite because the shell glob only matched one directory level).
- Frontend: `lib/types.ts` (Account += mail, geo, hasPassmail), `i18n/strings.ts` (button renamed
  "Thêm 1 Account"→"Thêm Account", 9-field hints, new field labels), `pages/Accounts.tsx` (the Add
  button opens a multi-line 9-field paste modal; table shows all 9 columns with per-field copy, reveal
  for sensitive fields, per-row View/Edit modal + delete-with-confirm).

**API/compat**: no endpoint removed or renamed. Request/response shapes are additive. The bulk import
**text format** intentionally changed from 4 to 9 fields (the point of the patch). Old DB data still
lists and reveals correctly (new columns default to '' / NULL).

**Tests**: backend unit `16/16` (4 crypto + 12 parse). Live integration `12/12` against the running
server: preview counts (valid/invalid/dup), commit (inserted/skipped/failed), list returns mail/geo/
hasPassmail, passmail reveal decrypts, `Pending`→inactive mapping, full export has 9 fields. Test data
cleaned up afterward (0 rows left). RBAC/tenant isolation unchanged (reused existing guards).

**Rollback**: revert the files above and run the migration's documented `DROP COLUMN` statements.

---

## Patch — TIPA Package Manager (Package Library) (2026-12-11)

Implements the Admin-only **Quản lý TIPA / Package Manager** library from
`prompts/UI_GREEN_PROFESSIONAL_V2.md` + the TIPA audit in `prompts/PRE_BUILD_AUDIT_CHECKLIST.md`.
Built only the parts that are real and verifiable; honored the spec's no-fake-controls rule.

### TIPA installation audit result (per PRE_BUILD checklist §5)

| Capability | Status |
| --- | --- |
| TIPA package metadata inspection | **VERIFIED / BUILT** — real zip + Info.plist parse (Python `zipfile`+`plistlib`), SHA-256 checksum |
| TrollStore TIPA install | **BLOCKED — NOT VERIFIED** (no TrollStore confirmed on available devices) |
| Jailbreak-only TIPA install | **BLOCKED — NOT VERIFIED** |
| Jailbreak + TrollStore install | **BLOCKED — NOT VERIFIED** |
| Bulk installation / install jobs | **BLOCKED — NOT VERIFIED** (depends on an installer path above) |
| Per-device success verification | **BLOCKED — NOT VERIFIED** |

Available devices run XXTouch (UI automation), which is **not** a TIPA installer. The spec forbids
inert/fake install controls, so the Bulk Install Wizard / Installation Jobs / device-install UI are
**intentionally not shipped**; the Package page shows an honest "install not available" notice. These
unblock only once the user supplies a verified TrollStore (or equivalent) installer path + docs.

### Built (real data, Admin-only)

- **DB**: migration `0004_packages.sql` — `packages` table (name, bundle_id, version, build, min_os,
  platforms, size_bytes, sha256 UNIQUE, original_filename, storage_path, metadata jsonb, uploaded_by,
  archived). Files stored on disk content-addressed by sha256 under `backend/packages_store/` (gitignored).
- **Inspector** `backend/src/modules/packages/tipa.inspect.ts` — spawns `python3 -I` (only the file PATH
  is untrusted; parsers don't execute package contents) to read Payload/*.app/Info.plist; Node computes
  SHA-256.
- **Routes** `backend/src/modules/packages/packages.routes.ts` — list/detail/upload(raw octet-stream, no
  multipart dep)/archive/delete/download. Upload validates: real zip, Info.plist present, bundle id,
  optional expected-checksum match, dedup by sha256. New RBAC perms `packages.view/upload/delete`
  (admin + super_admin only; customers 403). Every mutation audited.
- **Frontend**: `pages/Packages.tsx` (Admin nav "Quản lý TIPA"), real upload with XHR progress, table
  (name, bundle id, version, min iOS, size, checksum, date), detail modal, archive, delete-with-confirm,
  download, and the install-not-available notice. `lib/api.ts` gained a progress-capable `upload()`.

### Tests

- Backend unit `16/16`. Live integration `15/15` against the running server: valid .tipa upload →
  201 with correct extracted bundleId/version/minOs; duplicate sha → 409; non-zip → 422 `not_a_zip`;
  zip without Info.plist → 422 `no_info_plist`; checksum mismatch → 422; list/detail; content-addressed
  file on disk; delete removes row + file; customer blocked (403) on list and upload. Test artifacts and
  rows cleaned up afterward (0 packages, empty store).

**Rollback**: revert the files above, `DROP TABLE packages;`, remove `backend/packages_store/`.

---

## Patch — Activator / License Management (TIPA Phase C + D, server-side)

**Date:** 2026-12-12 · **Priority gate:** Security > Data Integrity > Stability > Performance > UI ·
**Scope decision (owner-approved):** Admin-only first (no customer self-service portal yet); signing
scheme **RSA-2048 / RSASSA-PSS (PS256, SHA-256)**.

### Capability audit — what is BUILT vs BLOCKED

The spec splits the TIPA product into an **iOS client app** (Phases A/B/E) and the **owner-managed
Activator backend** (Phases C/D). Only the backend is implementable + verifiable in this environment.

| Capability | Status |
|---|---|
| License DB + lifecycle (create/suspend/revoke/restore/renew) | ✅ BUILT |
| Online activation endpoint (device binding, replay protection, short-lived signed entitlement) | ✅ BUILT |
| Periodic re-validation (server authoritative) | ✅ BUILT |
| Offline signed license issuance (RSA-2048/PS256, private key encrypted at rest) | ✅ BUILT |
| Public-key verification + tamper rejection + key rotation (kid) | ✅ BUILT |
| Admin RBAC + audit + activation history/failures + CSV export | ✅ BUILT |
| **iOS TIPA client application itself** (app bundle, on-device secure storage, device features) | 🚫 **BLOCKED — NOT VERIFIED** (needs iOS toolchain + verified device; no-fake-controls rule) |
| **On-device install of the client** | 🚫 **BLOCKED** (same verified-installer gap as the Package Manager) |

The Activator page shows an honest banner stating the iOS client is out of scope/BLOCKED, while the
online endpoints and signed offline licenses here are tested and ready for a real client to connect.

### Built (real data, Admin-only, LAN-first on existing port 8000)

- **DB** migration `0005_activator.sql` — `activator_keys` (RSA keypairs; **private key AES-256-GCM
  encrypted**, partial-unique index enforces one active key), `licenses` (license_key UNIQUE, product,
  plan, features jsonb, status enum active/suspended/revoked, owner tenant, max_activations, expiry,
  policy_version, revoke reason), `license_activations` (opaque device_binding_id, unique per license,
  nonce, counts), `activation_events` (queryable history + failures).
- **Crypto** `backend/src/modules/activator/activator.crypto.ts` — RSA-2048/PS256 keygen, encrypted-at-rest
  private key (never leaves server / never in git), compact JWS-like signed tokens
  (`b64url(header).b64url(payload).b64url(sig)`, `kid` in header), verify-by-kid (old keys still verify
  after rotation), Crockford-base32 license-key generator (~100-bit entropy, no ambiguous chars).
- **Routes** `backend/src/modules/activator/activator.routes.ts`:
  - **Public (rate-limited, no session):** `GET /pubkey`, `POST /activate`, `POST /validate`. License key
    is the client credential; nonce+timestamp replay protection (±300s skew); explicit denials
    `invalid_license / suspended / revoked / expired / over_limit / replay / stale_timestamp / not_bound`;
    server is always authoritative.
  - **Admin (session + RBAC + audit):** list/search/filter, create, detail (bindings+events), update,
    suspend/restore/revoke/renew, device unbind/transfer, **offline license issue** (downloadable signed
    artifact carrying a revocation-limitation notice), **verify** tool (signature + live-status
    cross-check), activation events, CSV export, signing-key list + **rotate**.
- **RBAC** new perms `licenses.view/create/update/revoke/issue_offline/export` (admin + super_admin);
  `licenses.manage_keys` (key rotation) **reserved for super_admin** — a root-operation boundary.
  Customers have none (403 verified).
- **Frontend** `pages/Activator.tsx` (Admin nav "Activator / License"): license table + status badges,
  signing-keys card (copy public key, rotate), create modal, detail modal (fields + devices with unbind +
  activation history), lifecycle actions, renew, offline-license issue with browser download, and a
  paste-to-verify tool. i18n vi/en. Out-of-scope banner for the iOS client.

### Tests

- Backend unit `20/20` (16 prior + 4 new license-key format/uniqueness).
- **Live integration `37/37`** against the running server, including: admin login; `/pubkey` returns the
  active key and **never leaks private material**; create license; activate device → entitlement whose
  signature **independently verifies against the published public key**, with correct claims + PS256+kid
  header; **tampered entitlement fails verification**; replay nonce → denied; stale timestamp → denied;
  over-activation-limit → denied; invalid key → generic denial; validate (revalidation); suspend → activate
  denied, restore; offline license issued + signature verifies + bound-to-device + offline flag + notice;
  admin verify **rejects tampered** token and accepts genuine artifact with live-status; revoke → validate
  denied + offline token still signature-valid but `liveStatus=revoked`, `verdict=invalid` (documented
  offline limitation proven); expired license → denied; **key rotation** (new active, old retired, and an
  artifact signed by the OLD key still verifies by kid); list/export/events; **no private key material in
  any admin response**; **customer 403** on list, create, and key rotate.
- Cleanup verified afterward: 0 licenses / 0 activations / 0 events / 0 test users; signing keys reset so
  production starts with one fresh auto-generated active key.

**Rollback**: revert the files above, `DROP TABLE activation_events, license_activations, licenses,
activator_keys; DROP TYPE license_status;`, remove the `licenses.*` perms and the `/activator` route.
