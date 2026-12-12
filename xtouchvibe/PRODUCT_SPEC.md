# XTouchVibe Product Requirements

Status: proposed original-product baseline; reference-device inspection pending.

## Product direction
Build an original iOS device workspace and automation utility with its own TIPA, API, license service, admin console and Ubuntu deployment. Other products may inform high-level workflows only. Do not copy proprietary code/assets/protocols/branding or bypass third-party licensing.

The user chose a device-based reference review, but no live device session, screenshots, recording or menu inventory was available during this pass. This is a proposed baseline, not a claim that the reference device was inspected. Populate DEVICE_REFERENCE_NOTES.md after a guided review.

## iOS app modules
1. Onboarding: first launch, API endpoint, connection test, privacy/permissions explanation.
2. Home: app version, connection and license status, device capability summary, recent activity.
3. Device: model/OS/app build and only those hardware/software capabilities exposed by documented APIs; clearly label unavailable data.
4. Workspace: user-owned profiles, create/edit/duplicate/import/export/delete.
5. Tasks: catalog, editor, run/pause/cancel, progress and history for explicitly approved and supported local tasks. Every task declares capabilities and permissions.
6. Files: user-selected import/export, app-owned file management, package metadata and integrity checks.
7. Diagnostics: API reachability, latency, sync status, redacted logs and exportable diagnostic bundle.
8. License: activate/validate, plan/expiry, device binding, offline and revoked/expired states.
9. Updates: stable/beta channel, release notes, compatibility, SHA-256 verification and supported installation handoff.
10. Settings/About: API URL, language, theme, privacy, retry policy and app information.

## Admin console
- Overview: license/activation/device/release counts, service health and audit events.
- Licenses: create, search, paginate, suspend, revoke, adjust expiry/activation limit, inspect history.
- Devices: list, search, inspect binding metadata, unbind under policy, last-seen and app version.
- Releases: draft, upload artifact, validate manifest, publish/unpublish by channel, compatibility notes.
- Admin identities/roles: least privilege, expiring sessions, audited privileged operations.
- Operations: health/readiness, migration status, backups and redacted logs.
- Show a raw license key only once at creation; persist only a secure hash.

## Backend domains
Auth; license policy and transactional activations; device bindings; owner-scoped workspace/profile/task metadata; release metadata; protected artifact distribution; role-based admin; audit and observability. PostgreSQL is the source of truth. Store TIPA files in protected artifact storage, not in PostgreSQL. Add Redis only if measured need justifies it.

## Platform/capability boundaries
- TrollStore installation does not itself grant root, jailbreak, SpringBoard, private-framework or arbitrary process access.
- Public iOS APIs are the default. Optional jailbreak-specific adapters must be isolated, explicitly detected, permission-gated and tested.
- Do not report capabilities as available unless runtime detection confirms them.
- No private API/exploit/stealth/evasion, credential theft, third-party license bypass, or unauthorized device/account actions.
- Mixed iOS is a target, not a guarantee. Maintain an evidence-based matrix of device, iOS build, install method, app build and test results.

## Non-functional requirements
TLS; tokens in iOS Keychain; secret rotation; least privilege; rate limits; parameterized SQL; redacted logs; request IDs; offline/error states; bounded retry/backoff; localization-ready Vietnamese-first UX; accessible responsive admin UI; forward-only migrations; artifact provenance and SHA-256.

## Acceptance criteria
A module is complete only when UI, domain behavior, persistence (where applicable), authorization, loading/empty/error states, automated tests and documentation exist. No fake success or placeholder-only controls.

Release requires passing unit/integration and activation-concurrency tests; fresh/upgrade DB migrations; Docker runtime and admin E2E tests; real Theos build to valid TIPA; install/launch and smoke tests on every claimed device/iOS combination; verified artifact checksum; green CI; truthful BUILD_STATUS evidence.

## Decisions requiring reference review
Exact menu/workflows; essential device operations; need for desktop/LAN companion; stock TrollStore versus jailbreak/root requirements; task/script format and runtime; import/export formats; supported iOS matrix; iOS app roles. Do not invent these from another product's name.
