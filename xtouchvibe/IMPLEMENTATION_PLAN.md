# XTouchVibe Architecture & Delivery Plan

Branch: `feat/xtouchvibe-foundation`. Planning baseline only; modules below are not yet implemented.

## Architecture
```text
iOS TIPA
  UI/navigation -> Domain modules -> API client / Keychain / diagnostics
                                  -> CapabilityKit
                                     -> Public iOS APIs (default)
                                     -> Optional authorized jailbreak adapter
                       HTTPS /api/v1
                              |
Ubuntu Nginx TLS -> Node.js/TypeScript API
                    |-- Auth & License
                    |-- Device Binding
                    |-- Workspace/Profile/Task metadata
                    |-- Release & Artifact
                    |-- Admin RBAC
                    '-- Audit/Health/Observability
                         |-- PostgreSQL
                         '-- Protected artifact storage (TIPA + manifest)
Admin Web UI --------------'
```

Keep XTouchVibe isolated from the existing iPhone Manager, its DB, PM2, port 8000 and Live Screen. Existing XTouchVibe API port 8180 remains loopback-only behind TLS proxy. No production deployment without explicit approval.

## Module boundaries
### iOS
AppShell; Onboarding; License; Dashboard; DeviceInfo; Workspace; Tasks; Files; Updates; Diagnostics; CapabilityKit. Use MVVM or similarly testable presentation/domain separation. Tokens only in Keychain. All capability-dependent controls show why unavailable.

### Backend
auth; licenses; devices; workspaces; profiles; tasks; releases; artifacts; admin; ops. OpenAPI contract, validation, pagination, idempotency, request IDs, redaction, rate limits, graceful shutdown.

### Admin web
Overview, Licenses, Devices, Releases, Artifacts, Admin Users/Roles, Audit Log, System Health. Confirm destructive actions and record audit IDs.

## Forward-only database migrations
Do not edit 0001_init.sql after it has been applied. Add later migrations for admin users/sessions/roles; device events and unbind history; workspace/profile/task/task-run ownership; artifact records and immutable checksum metadata; retention indexes. Store no plaintext tokens, credentials or secrets.

## API proposal (versioned /api/v1)
App: GET /health, GET /ready, POST /license/activate, POST /license/validate, GET /device/me, POST /device/heartbeat, CRUD /workspaces, /profiles and /tasks, GET /updates/check, GET /releases/:id/manifest, authenticated artifact download.
Admin: CRUD/search /admin/licenses; suspend/revoke/unbind actions; GET /admin/devices and device unbind; draft/publish /admin/releases; artifact upload/list; admin user/role management; audit and health.
Do not expose task execution until task semantics, capability allowlist, authorization, resource limits and tests are approved. Never add arbitrary remote shell/command execution.

## Phases
0. Reference discovery: guided device review; inventory menus/workflows/inputs/outputs/permissions/errors; classify each capability as public iOS, optional jailbreak adapter, desktop/LAN companion or unsupported; approve final scope.
1. Foundation hardening: audit scaffold/config; Postgres integration tests; race-safe activation limits; JWT issuer/audience/subject/device checks; license suspend/revoke/expiry/limit changes; device unbind policy; admin identity/RBAC; rate limits, pagination, request IDs, redaction, readiness and graceful shutdown.
2. iOS core: modular navigation/design system; onboarding/API config; license/Keychain; dashboard/device capability view; settings and diagnostics; offline/expired/revoked/error handling.
3. Workspace: profiles and user-selected file import/export; task catalogue only after Phase 0; capability declaration, permission, validation, cancellation, history and tests.
4. Admin/releases: role-based admin UI; artifact upload/storage; immutable manifest/SHA-256; release channels and update verification.
5. Ubuntu: hardened non-root image, pinned deps, health checks, private DB network, loopback API, Nginx TLS, backup/restore and upgrade runbook. Deploy only with approval.
6. Builder/device validation: trusted Theos + compatible SDK; real IPA archive inspection; valid TIPA + checksum; TrollStore install/launch; test all core workflows and record actual matrix.
7. Release readiness: full CI, security/dependency review, restore drill, E2E acceptance, BUILD_STATUS evidence; commit increments to this feature branch and update PR #3. Never merge or production deploy without approval.

## Definition of done
Every approved menu has real behavior, persistence where needed, permissions, loading/empty/error states and tests. API/OpenAPI agree. Fresh/upgrade migrations, backend/admin/Docker tests pass. Real TIPA built and integrity-checked. App installed and smoke-tested on every claimed device/iOS combination. Existing iPhone Manager unchanged. CI green with reproducible evidence in BUILD_STATUS.

## Blockers / user inputs
- Reference device session or screen recordings/screenshots plus a guided walkthrough.
- Confirm need for desktop/LAN companion.
- Confirm required device operations and whether test devices are stock TrollStore, jailbroken or both.
- Real Ubuntu host access and physical iOS devices for deployment and compatibility evidence.
