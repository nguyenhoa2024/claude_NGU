# XTouchVibe implementation brief for Claude Code

## Product boundaries

Build an original iOS utility named XTouchVibe with its own backend, database, API, admin license management and Ubuntu deployment. This is not an implementation of XXTouch internals. Do not crack, bypass, spoof, impersonate, or replace the licensing/authorization service of XXTouch or another third-party product. The XTouchVibe license service must authorize only XTouchVibe software.

The user requested mixed iOS support. Do not invent a supported iOS range: establish it through actual TrollStore compatibility and device testing, record each tested device/iOS/TrollStore combination, and keep unsupported combinations clearly marked.

## Work order

### A. Audit the scaffold
- Inspect all files under this directory.
- Verify dependency versions, TypeScript compiler output paths, Docker build context, migration paths and runtime configuration.
- Fix any issues discovered before adding features.
- Keep all XTouchVibe runtime data and secrets outside Git.

### B. Finish backend and database
- Add unit/integration tests using an ephemeral PostgreSQL service in CI.
- Test activation idempotency and concurrent activation requests; enforce max activations under concurrency.
- Test invalid, expired, suspended, revoked, and unknown license keys.
- Test activation token issuer, audience, expiry, subject, device binding and license state.
- Add admin operations for listing, suspending, revoking and changing license limits/expiry; audit every privileged mutation.
- Add device unbind/rebind policy with explicit limits and audit trail.
- Add pagination and bounded query parameters for admin lists.
- Validate update channel/version input and release metadata. Do not return an update solely because a version string differs; implement proper semantic version comparison.
- Use generic public errors; never log license keys, bearer tokens, admin tokens or secrets.
- Add request correlation IDs, structured logs, graceful shutdown, database health and readiness checks.
- Add rate limits appropriate to activation/admin endpoints and security tests.
- Add migration rollback notes; use new forward migrations rather than editing an applied migration.

### C. Finish Ubuntu deployment
- Validate Dockerfile and Compose from a clean checkout.
- Add health/readiness checks, non-root runtime user, pinned/controlled dependency installation and container hardening.
- Keep PostgreSQL private on an internal Docker network and publish API only to loopback by default.
- Add backup/restore scripts and a tested upgrade procedure.
- Document Nginx TLS, DNS, firewall and systemd/Docker restart behavior.
- Do not connect to or alter the existing iPhone Manager database, PM2 service or port 8000.

### D. Finish iOS Builder and app
- Install/verify Theos on Ubuntu using official Theos documentation.
- Verify compatible iPhoneOS SDK availability; never download unknown SDKs or commit SDK binaries.
- Build the original Objective-C/UIKit application for supported architectures and package format.
- Verify IPA archive structure and Info.plist, bundle identifier, deployment target, architecture and resources.
- Produce TIPA only from a verified IPA; calculate SHA-256 and write a build manifest.
- Add configurable API base URL without hardcoding production secrets.
- Implement a proper app UI for connection status, license activation/validation, device information, settings, update availability and actionable errors.
- Store activation tokens securely in iOS Keychain; never store license secrets in plaintext preferences or logs.
- Handle offline state, server errors, expired/revoked licenses, app background/foreground and retry/backoff.
- Verify the app installs and launches through TrollStore on real devices. Record exact test matrix.
- Do not use private APIs or undocumented entitlements unless there is a documented, justified, tested requirement.

### E. CI and release
Run all of the following from `xtouchvibe/` and fix every failure:
- `npm install`
- `npm run typecheck`
- `npm run build`
- `npm test` (add this script and tests)
- SQL migration tests against fresh PostgreSQL
- `bash -n builder/*.sh`
- Docker Compose config validation
- Docker image build
- API integration/health smoke tests
- Theos build when the actual SDK/toolchain is available

Update the root and XTouchVibe documentation and BUILD_STATUS.md. Commit each coherent change to the existing feature branch and update PR #3. Do not merge/deploy to production without explicit user authorization.

## Definition of done

A green CI pipeline alone is not sufficient. Done means backend + DB + deployment + real IPA/TIPA build + real-device installation/smoke test are evidenced. Clearly report anything blocked by missing hardware, SDK, signing, network or credentials.
