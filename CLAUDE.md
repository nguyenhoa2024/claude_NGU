# Claude Code — repository operating instructions

## Current task: finish XTouchVibe

The active implementation is in `xtouchvibe/`. Treat this as the current product scope unless the user explicitly changes it.

1. Read `xtouchvibe/CLAUDE.md`, `xtouchvibe/README.md`, `xtouchvibe/API.md`, and `xtouchvibe/DEPLOY.md` before coding.
2. Work only on the XTouchVibe branch/PR unless explicitly instructed otherwise. Never push directly to `main`.
3. Preserve the existing iPhone Manager application, its database/migrations, port 8000, PM2 setup, account management, device management, and Live Screen.
4. Do not modify existing `sever-config.js` or `sever-log.js` logic if those files are present.
5. Implement missing features end-to-end; do not leave mock APIs, fake success states, placeholder controls, or undocumented TODOs.
6. After every change, run the relevant typecheck, tests, build, migration validation, shell lint/syntax checks, and Docker Compose validation. Fix failures before committing.
7. Inspect GitHub Actions after pushing. Read failing job logs, fix the root cause, push the fix, and repeat until all relevant checks pass. Never report success based only on a local run.
8. Do not claim the iOS app builds or runs on devices until a real Theos build and install/test on supported iOS/TrollStore versions succeeds.
9. Keep secrets, signing certificates, private keys, production .env files, device credentials and user data out of Git. Add new secret files to .gitignore.
10. Use safe database migrations. Do not rewrite already-applied migrations; add forward-only migrations and document rollback/data-loss risks.

## Required finish criteria

- XTouchVibe API has tests for activation, validation, activation limits, expiry, revoked/suspended keys, invalid payloads and admin authorization.
- PostgreSQL migrations apply cleanly to a fresh database and upgrade an existing test database.
- API build/typecheck/tests all pass.
- Ubuntu Docker image builds; Compose starts API and PostgreSQL; health endpoint returns healthy.
- Reverse proxy/TLS instructions are verified against the actual Ubuntu host.
- Theos toolchain/SDK is installed and the app builds to a valid IPA, then a valid TrollStore-compatible TIPA.
- App is installed and smoke-tested on each explicitly supported iOS version/device family.
- API base URL, app settings, offline/error states, update checks and license activation are tested.
- GitHub Actions is green; changes are committed to the feature branch and PR #3 is updated with truthful test evidence.
- Update `xtouchvibe/BUILD_STATUS.md` with exact commands, environment, results, supported device matrix, and remaining blockers.
