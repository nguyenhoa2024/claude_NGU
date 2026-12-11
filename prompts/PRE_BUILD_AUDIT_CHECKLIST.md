# PRE-BUILD AUDIT CHECKLIST
## iPhone Device Control & Account Manager

**Repository:** nguyenhoa2024/claude_NGU  
**Purpose:** Verify the real environment, requirements, and integration capabilities before any implementation begins.  
**Mode:** AUDIT ONLY — no application build, no dependency installation, no configuration changes, and no service restart.

---

## 1. Non-negotiable rules

- Do not write, modify, delete, move, or overwrite project files during this audit.
- Do not install, update, or remove packages, runtimes, system services, or jailbreak tools.
- Do not change firewall rules, open ports, edit network configuration, create tunnels, configure domains, or expose the server to the internet.
- Do not restart, stop, or reload any running service or device.
- Do not run destructive, cleanup, reset, migration, permission-changing, or database-writing commands.
- Do not print passwords, cookies, tokens, private keys, session identifiers, or other secrets in the report. Redact sensitive values.
- Do not guess XXTouch/XXTLanControl APIs, ports, authentication methods, payload formats, or device capabilities.
- If a check could affect a running system, skip it and explain why.
- Preserve existing project files and all existing server logic. The two V2 prompt documents remain authoritative for product scope and UI requirements.

## 2. Audit report format

Create no files during this phase. Return the report directly in the Claude Code response using this structure:

1. Executive summary: READY / READY WITH BLOCKERS / NOT READY.
2. Findings table: item, observed result, evidence/command, status, impact.
3. Blockers: facts that prevent safe implementation.
4. Risks and unknowns: items requiring confirmation.
5. Recommended next phase: exact scope and prerequisites.
6. Explicit statement confirming no files/configurations/services/firewall rules were changed.

Never mark an item PASS without observed evidence. Use **NOT VERIFIED** when evidence is unavailable and **NOT APPLICABLE** only with an explanation.

---

## 3. Ubuntu host audit (read-only)

Collect, where available:

- Distribution name/version, kernel, architecture, hostname.
- CPU model and logical CPU count.
- Total/available RAM and swap.
- Disk capacity and free space for the intended project filesystem.
- Current user, groups, sudo availability (do not change privileges).
- System time and timezone.
- Network interfaces and local IP addresses; do not disclose public IP unless necessary.
- Existing listening TCP ports and owning process names/PIDs.
- Existing firewall technology and status: UFW, nftables, iptables, or other. Inspect only; do not alter rules.
- Relevant service/process status for Node.js or an existing project process, if present.

Use read-only inspection commands only. Examples include:

```bash
cat /etc/os-release
uname -a
uname -m
lscpu
free -h
df -h
id
groups
timedatectl
ip -brief address
ss -lntup
```

For firewall inspection, choose commands appropriate to tools already installed, such as `ufw status verbose`, `nft list ruleset`, or `iptables -S`. Do not install firewall utilities. Redact sensitive network details in the report.

### Host readiness checks

- Is the Ubuntu version supported and receiving security updates?
- Is there sufficient CPU, RAM, and disk for the intended initial LAN workload?
- Is port **8000** already occupied? If so, identify the process; do not stop it.
- Is the current firewall active? What would need to be reviewed before a later LAN-only deployment?
- Is the machine reachable from the intended LAN clients? Do not change networking to test this.
- Are there existing services or projects that could conflict with the planned application?

Do not open port 8000 during the audit.

---

## 4. Runtime and development-tool audit (read-only)

Check whether these tools already exist and record exact versions/paths:

- Git
- Node.js
- npm (and pnpm/yarn only if already installed)
- Python only if an existing component requires it
- PostgreSQL client/server, if present
- Redis, if present
- Existing process managers such as systemd, PM2, or Docker, if present

Examples:

```bash
git --version
node --version
npm --version
command -v git node npm
```

For optional tools, report **NOT INSTALLED** rather than installing them.

Check repository state:

- Repository root and current branch.
- Working tree status.
- Latest commit.
- Existing files and directories.
- Existing package manifests, lockfiles, environment examples, CI workflows, tests, and application source.
- Whether there is any existing application code that must be preserved.

Do not run dependency installation, build, test commands that write artifacts, formatters, linters that modify files, or automatic fixes. If a read-only test command cannot be guaranteed, do not run it.

---

## 5. XXTouch / XXTLanControl integration audit

This is a critical gate. Verify the actual product and protocol before designing or implementing an adapter.

Collect only from accessible, legitimate sources and the user's supplied environment:

- Exact product name and version (XXTouch, XXTLanControl, or other variant).
- Device-side iOS version and relevant jailbreak/runtime environment, if supplied.
- Official or supplied documentation, SDKs, sample code, and protocol references.
- Supported connection method and transport.
- Authentication and authorization mechanism.
- Actual configured port(s), if documented or observable without probing or changing devices.
- Supported operations: device discovery, status, screenshot/stream, touch, keyboard, buttons, file transfer, and other capabilities.
- Request/response formats, error codes, rate limits, concurrency limits, and session lifecycle.
- Compatibility constraints and known limitations.

Rules:

- Do not scan device ports, brute-force endpoints, bypass authentication, or send speculative requests.
- Do not assume that AutoTouch APIs are the same as XXTouch or XXTLanControl APIs.
- Do not infer an API from a UI screenshot or an undocumented port.
- Do not expose device credentials or tokens in the report.
- If documentation or a test device is unavailable, mark integration **BLOCKED — NOT VERIFIED**.

Deliver an evidence-based capability matrix:

| Capability | Verified support | Evidence/version | Limitation |
|---|---|---|---|
| Device discovery | PASS / NO / NOT VERIFIED | Source | Details |
| Device status | PASS / NO / NOT VERIFIED | Source | Details |
| Screenshot/live stream | PASS / NO / NOT VERIFIED | Source | Details |
| Touch/control | PASS / NO / NOT VERIFIED | Source | Details |
| Keyboard/input | PASS / NO / NOT VERIFIED | Source | Details |
| Authentication | PASS / NO / NOT VERIFIED | Source | Details |
| Concurrent devices | PASS / NO / NOT VERIFIED | Source | Details |
| Disconnect/reconnect | PASS / NO / NOT VERIFIED | Source | Details |

Only verified capabilities may be included in the implementation plan.

---

## 6. Product-scope confirmation

Use the two existing V2 prompts as the source of truth:

- `prompts/IPHONE_CONTROL_ACCOUNT_MANAGER_V2.md`
- `prompts/UI_GREEN_PROFESSIONAL_V2.md`

Confirm that the planned first release remains limited to:

### Roles
- Super Admin
- Admin
- Customer

### Admin
- Dashboard with real system data only.
- Device management, groups, detail, and customer assignment.
- Live Screen Grid View and Single View, limited to verified device capabilities.
- Account management.
- User management.
- Activity/audit history.
- Essential settings.

### Customer
- Own account list and account operations allowed by policy.
- Only devices explicitly assigned to that customer.
- Profile and essential account settings.

### Account data
- UID, Password, Cookie, Token.
- Bulk import format: `UID|PASS|COOKIE|TOKEN`.
- Validate each line and preview before import.
- Do not silently overwrite duplicates.
- Hide secrets by default and enforce server-side authorization for reveal/copy/export operations.

### Explicit exclusions unless the user later requests them
- Billing, payments, subscriptions, CRM, chat, public API marketplace, and complex analytics.
- Empty navigation items or non-functional controls.
- Public internet deployment, domain, reverse proxy, tunnel, or port forwarding.
- Additional roles, multi-tenant organizations, microservices, Redis, workers, or Docker without a demonstrated need.

Record any contradiction between the prompts and observed repository state. Do not silently change the requirements.

---

## 7. Security and data-isolation design review

Do not implement anything in this phase. Determine whether the proposed design has explicit answers for:

- Password hashing using a modern password-hashing algorithm.
- Encryption at rest for Cookie and Token secrets, with key storage outside source control.
- Server-side role checks on every protected operation.
- Customer ownership checks on every Account query and mutation.
- Device assignment checks on every device view/control operation.
- Protection against IDOR and insecure direct object references.
- Session expiration, logout, and session revocation.
- CSRF protection where cookie-based sessions are used.
- Restrictive CORS and secure HTTP headers.
- Rate limits for login and sensitive operations.
- Secret redaction in logs, errors, backups, and exports.
- Audit events for sensitive account and device actions.
- Safe backup and restore approach.

Flag any design item that is not specified. Never create or display real secrets during the audit.

---

## 8. Live Screen and resource-lifecycle review

Before implementation, identify the constraints that must be confirmed:

- Expected total registered devices.
- Expected simultaneously connected devices.
- Expected simultaneous live streams.
- Expected number of Admin and Customer users.
- Target resolution/frame rate and acceptable latency, if known.
- Whether control is exclusive per device.
- How a control lease expires and is released.
- Cleanup behavior on browser close, tab close, network loss, device disconnect, and server shutdown.
- WebSocket reconnect strategy and backoff.
- Stream backpressure and per-user/device resource limits.
- CPU/RAM/network monitoring and a way to detect leaked sockets, timers, listeners, and streams.

Do not invent capacity numbers. If workload targets are unknown, list them as questions for the user and propose conservative configurable limits only in a later design phase.

---

## 9. Database, backup, and recovery review

If a database already exists, inspect its type/version and schema without modifying it. Do not print customer data or secrets.

Determine:

- Whether a database already exists or must be selected later.
- Whether migrations are already present.
- Which data is essential to back up.
- Where encryption keys would be stored separately from database backups.
- Backup frequency and retention requirements still needing user confirmation.
- Restore procedure and how restore integrity will be verified.
- Whether Trash/soft-delete behavior is required by the V2 prompts.

Do not create databases, migrations, backups, or test records during Audit Only.

---

## 10. UI and accessibility review

Use **Sample 09 — Green Professional** as the approved visual direction.

Verify the requirements are represented in the UI prompt:

- Vietnamese and English through centralized i18n.
- Light and Dark themes.
- Responsive PC, laptop, tablet, and phone layouts.
- Admin and Customer navigation kept separate.
- Real data states: loading, empty, error, offline, permission denied, and success.
- No fake buttons, fake device statuses, or mock production data.
- Keyboard accessibility, visible focus, readable contrast, and touch targets.
- Account secrets hidden by default.

No UI implementation or screenshot generation during this audit.

---

## 11. Test and release gates

Recommend a test plan for later phases. Do not run destructive tests against a real device or existing production data.

Minimum planned test coverage:

- Authentication and session revocation.
- Role and customer data isolation.
- Device assignment and assignment revocation.
- Secret encryption and redaction.
- Bulk import validation and duplicate handling.
- Trash/restore behavior, if included.
- Device disconnect/reconnect.
- Exclusive device-control lease.
- Live stream cleanup and resource limits.
- Backup/restore integrity.
- Vietnamese/English and Light/Dark UI.
- Responsive layout at 360, 390, 768, 1024, 1366, and 1920 px.
- Memory/resource soak test using a safe test environment.

Each phase must have:
1. Defined scope.
2. Backup/rollback plan where applicable.
3. Automated tests.
4. Manual acceptance checks.
5. A written result: PASS / FAIL / BLOCKED.
6. User approval before moving to the next phase.

---

## 12. Questions to return only if evidence cannot answer them

Ask only essential unresolved questions, grouped clearly:

1. Exact XXTouch/XXTLanControl version and access to official documentation or a test device.
2. Ubuntu server specifications and whether this is a dedicated machine or shared with other services.
3. Estimated registered devices and simultaneous live streams.
4. Whether the initial system is for one administrator managing customers, or multiple independent administrators.
5. Backup retention and recovery expectations.

Do not ask the user to repeat information already present in the repository or supplied environment.

---

## 13. Final decision rules

### READY
Use only when all critical environment, security, and integration prerequisites are verified.

### READY WITH BLOCKERS
Use when the general architecture can be planned, but one or more non-critical details need confirmation. Clearly separate work that can proceed from work that must wait.

### NOT READY
Use when critical prerequisites are unknown or unsafe, especially when the XXTouch protocol, authentication, or device-control capabilities are unverified.

**Default next action after this audit:** present findings and wait for user approval. Do not automatically start Phase 2 or begin coding.


---

# ADDENDUM – TIPA / TROLLSTORE / JAILBREAK INSTALLATION AUDIT

This audit is read-only. Do not install, uninstall, update, or send test installation commands to devices.

## 1. Package format
- Verify what supplied TIPA files actually contain and how their metadata can be inspected safely.
- Identify reliable sources/documentation for TIPA structure and metadata.
- Record whether package bundle ID, version, minimum OS, architecture, and required capabilities can be extracted reliably.
- Do not trust filename extensions alone.
- Do not execute or install a package during Audit Only.

## 2. Environment matrix
For each available test device, record only verified facts:
- Device model and iOS/iPadOS version.
- Jailbreak state/type, if supplied or safely observable.
- TrollStore presence and exact version, if safely verifiable.
- Device-side helper/installer and exact version, if present.
- Supported installation mechanism and evidence.
- Whether the device is TrollStore-only, jailbreak-only, or jailbreak plus TrollStore.

Important distinction:
- A jailbreak environment does not automatically imply native TIPA installation support.
- TIPA installation on a jailbroken device is allowed only if a verified compatible installer path is available, such as a supported TrollStore installation on that device.
- Do not treat DEB package installation as TIPA installation.
- Do not convert TIPA to DEB or another package format.

## 3. Installation interface verification
For each proposed adapter, obtain authoritative documentation or inspect supplied source code to verify:
- Exact API/command/interface and version.
- Authentication and authorization.
- Transport and actual configured endpoint.
- Request/response format.
- Supported OS/device combinations.
- Timeout, retry, cancellation, and concurrency semantics.
- Reliable post-install verification.
- Failure and disconnect behavior.

Do not scan arbitrary ports, guess endpoints, bypass authentication, or run installation requests. If documentation is unavailable, mark **BLOCKED — NOT VERIFIED**.

## 4. Test prerequisites
Confirm whether the user can provide:
- At least one supported TrollStore test device.
- At least one jailbreak test device.
- A known-good, non-sensitive TIPA test package.
- Official documentation or source for the supported installer interface.

Do not request production credentials or real user package secrets in the audit report.

## 5. Audit result
Provide a matrix with separate rows for:
- TrollStore TIPA install.
- Jailbreak-only TIPA install.
- Jailbreak + TrollStore TIPA install.
- TIPA package metadata inspection.
- Bulk installation.
- Per-device success verification.
- Safe retry and cancellation.

Each result must be PASS / FAIL / NOT VERIFIED, with evidence and limitations.

**Release gate:** If a device environment has no verified TIPA installation interface, mark that environment BLOCKED. Package library and metadata management may be planned separately, but installation must remain disabled. Never create a fake adapter or report simulated installation as success.


---

# PRODUCT DIRECTION ADDENDUM – ORIGINAL TIPA CLIENT & OWNER-MANAGED ACTIVATOR AUDIT

This section extends the read-only pre-build audit. It supersedes the earlier assumption that the TIPA scope is primarily a package manager/bulk installer.

## 1. Product feasibility
Audit the feasibility of building an original iOS application distributed as a TIPA, with an owner-managed Activator Server supporting both online and offline activation.

Identify:
- Available Mac/Xcode or other legitimate build/signing environment and exact versions.
- Existing iOS project/source files, if any.
- Supported packaging workflow and signing requirements.
- Target iOS versions and device models.
- Test devices and their actual environments: standard iOS, TrollStore, jailbreak, or jailbreak plus TrollStore.
- Distribution and installation constraints for each target environment.
- Whether the project owner has authorization to test on the supplied devices.

Do not claim a TIPA can be built, signed, installed, or run on a given OS without evidence. Do not install or modify a device during Audit Only.

## 2. Device feature feasibility matrix
For every requested XXTouch-inspired feature, identify the documented implementation path:
- Public Apple framework/API, where available.
- Supported entitlement and signing requirement.
- Authorized TrollStore capability, only when documented and verified for the exact environment.
- Jailbreak-specific integration, only when the user owns/controls the device and the interface is documented and authorized.
- Required helper/service and lifecycle.
- iOS/jailbreak compatibility.
- Permission and user-consent requirements.

Explicitly distinguish:
- App UI capability.
- Standard iOS app capability.
- TrollStore-specific capability.
- Jailbreak/helper capability.
- Remote server capability.

Do not copy XXTouch code, reverse-engineer private protocols, guess private endpoints, bypass platform security controls, or assume that a TIPA automatically has unrestricted device privileges.

## 3. Activator Server audit
Inspect current repository and environment for an existing server or service that could host the Activator. Record:
- Host OS and resources.
- Existing Node.js/runtime and database availability.
- Existing services/ports and conflicts.
- LAN-only deployment constraints.
- HTTPS/TLS options and certificate approach appropriate to the intended environment.
- Secret/key storage options outside Git.
- Backup and restore requirements.

Do not open ports, alter firewall, create certificates, install dependencies, or restart services in Audit Only.

## 4. Online activation design verification
Determine requirements for:
- Versioned activation API.
- Client authentication and request integrity.
- License state, expiry, device binding, and activation limits.
- Nonces/request IDs/timestamps and replay protection.
- Signed server responses or short-lived entitlement tokens.
- Rate limits and idempotency.
- Revocation and periodic revalidation.
- Safe storage on the client and server.
- Audit logging and secret redaction.

Never embed a permanent server secret in the TIPA.

## 5. Offline activation design verification
Determine a feasible asymmetric-signature workflow:
- Client-generated activation request with minimal device-binding claims.
- Admin/server-generated signed license artifact.
- Public-key verification in the client.
- Private signing key protected outside source control and outside the TIPA.
- License claims, product identity, validity, features, device binding, key ID, and policy version.
- Expiry handling and clock/tamper limitations.
- Key rotation and migration.
- Import/export UX for disconnected devices.
- Explicit limitation: revocation cannot be instantaneous when a client remains offline.

Do not implement cryptography during Audit Only. Do not invent device identifiers or rely on restricted private identifiers without documented authorization.

## 6. Required test materials
Record whether the project owner can provide:
- A Mac/Xcode build environment or other verified TIPA build pipeline.
- One supported TrollStore test device, if that target is required.
- One supported jailbreak test device, if that target is required.
- Exact iOS and jailbreak/TrollStore versions.
- A test Activator hostname or LAN endpoint policy.
- A test license and test signing-key procedure (never request production private keys in chat).
- Feature requirements for the device-control functions expected in the first release.

## 7. Audit output and blockers
Return separate readiness results for:
- iOS TIPA build and packaging.
- TrollStore distribution/installation.
- Jailbreak environment support.
- Device feature/API feasibility.
- Online Activator.
- Offline signed activation.
- Admin license dashboard.
- Integration with existing Account and Device Management.

Use PASS / FAIL / NOT VERIFIED with evidence. If no valid build/signing environment or documented device API is available, mark that part BLOCKED. Do not fabricate a build pipeline, activation protocol, or device-control capability.

**Default next step:** report findings and wait for approval. Do not start coding or change the earlier audit-only safety rules.


---

# DEPLOYMENT AUDIT ADDENDUM – LAN-FIRST ACTIVATOR

The first deployment target is the existing Ubuntu project server on a private LAN.

Audit only; do not change network or server configuration.

Verify and report:
- Actual Ubuntu host and network interface information available to the project.
- Existing LAN address/hostname and whether it is static, reserved, or dynamic (do not assume).
- Existing project service ports, listeners, reverse proxies, and firewall rules, without modifying them.
- Which existing service/port can host the Activator API without conflict; do not invent a port.
- Whether iPhones and the Ubuntu server can reach one another on the same authorized LAN.
- DNS/mDNS or direct private-IP options for resolving the Activator from iOS.
- A suitable private-LAN TLS/certificate trust approach, if TLS is required by the chosen iOS networking design.
- How the TIPA client will receive a configurable Activator base URL.
- Whether online activation can operate entirely over the LAN without public internet access.
- Whether offline signed-license activation can operate with no live connection to the Activator.
- Backup, secret storage, signing-key protection, and recovery for the Activator.

Hard constraints for this phase:
- No public internet exposure.
- No public domain or DNS setup.
- No Cloudflare Tunnel or equivalent tunnel.
- No router port forwarding.
- No new firewall openings.
- No changes to network interfaces, routes, DNS, or existing services.
- No deployment, installation, restart, or build during Audit Only.

The audit must propose a LAN-only deployment design using verified host/network facts and existing project configuration. Mark unknown network details as NOT VERIFIED and request the minimum missing information. A future public HTTPS/domain deployment is a separate phase and requires explicit owner approval.


---

# AUTHORIZED SSH DISCOVERY – EXISTING SYSTEM AT 192.168.5.248

The owner has confirmed that `192.168.5.248` is their system and that SSH administration is authorized. Include it as a separate read-only audit target. Do not assume the target is the Ubuntu Activator host.

## Connection and access
- Verify reachability from the Ubuntu project machine.
- Verify SSH service availability and host identity/fingerprint through the owner's normal trusted process.
- Use only owner-provided SSH credentials or keys. Never request or print secrets in chat, Git, command output, or audit reports.
- Record the authenticated account and privilege level without exposing credential material.
- If SSH access fails, report the exact safe error and stop; do not attempt password guessing, brute force, exploit-based access, or credential extraction.

## Read-only inventory
Where authorized and available, collect:
- OS and kernel version.
- Device model/platform and architecture.
- Product/app version and installed package inventory.
- Running processes and service definitions.
- Listening ports and local network bindings.
- Storage and memory status.
- Application directory/file layout and relevant non-secret configuration.
- Documented APIs, supported configuration options, and integration points.

Use read-only commands. Do not edit files, install packages, restart services, alter firewall/network settings, dump databases containing personal data, or extract secrets.

## Activator replacement feasibility
Determine whether the current client supports a documented/configurable Activator URL or an owner-controlled source-code change. Inspect only authorized source/configuration and redact all secrets.

Report:
- Existing activation flow at a high level.
- Whether endpoint configuration is supported.
- Whether the client and server protocol is documented and owner-controlled.
- Whether license verification is client-side, server-side, or both, based only on authorized evidence.
- Whether the project can integrate its own Activator without changing unrelated device features.
- Compatibility risks, unknowns, and required approvals.

Do not bypass or disable third-party license checks, authentication, code-signing, integrity checks, or other access controls. Do not reverse-engineer undocumented private protocols. If the existing implementation is closed or undocumented, mark integration as NOT VERIFIED and propose an original compatible-by-design implementation rather than claiming a simple server URL swap will work.

## Audit-only boundary
No source modifications, patching, rebuilding, re-signing, package installation, service restart, or device changes during this audit. Deliver evidence, redacted inventory, compatibility matrix, and a proposed minimal-change plan. Wait for explicit approval before implementation.


---

# FINAL PRE-BUILD READINESS GATE – REQUIRED BEFORE ANY BUILD

This is a mandatory gate, not an optional checklist. The agent must not start building, packaging, signing, installing, migrating, or modifying project code until all required reading and audit steps are complete and the owner explicitly approves the report.

## A. Read all authoritative prompts
Read each file fully from the latest Git `main` revision; do not rely on summaries or previous chat context:
- `prompts/IPHONE_CONTROL_ACCOUNT_MANAGER_V2.md`
- `prompts/UI_GREEN_PROFESSIONAL_V2.md`
- `prompts/PRE_BUILD_AUDIT_CHECKLIST.md`

Record the commit SHA and verify there are no uncommitted local prompt changes. Resolve contradictory or obsolete instructions by documenting them; do not silently guess.

## B. Audit actual repository and environment
- Inventory tracked files, source modules, configuration, scripts, dependencies, test suites, and current Git status.
- Identify what exists versus what is only described in prompts.
- Check for stale package-manager assumptions that conflict with the original TIPA client + owner Activator product direction.
- Verify the actual Ubuntu project host and LAN deployment facts without changing them.
- Audit `192.168.5.248` through authorized SSH in read-only mode only, if credentials and connectivity are available.
- Keep the SSH target separate from the Ubuntu Activator host unless evidence proves they are the same machine.

## C. Requirements traceability
Create a matrix with columns:
- Requirement / source prompt.
- Existing implementation (file/module or NOT IMPLEMENTED).
- Dependency/API evidence.
- Security/privacy implications.
- Test or acceptance criterion.
- Status: PASS / FAIL / NOT VERIFIED.
- Blocker / owner decision.

Cover at minimum: TIPA client, packaging/signing, device feature matrix, Activator API, online activation, offline signed license, Admin license UI, Customer license view, Account Manager, Device Manager, Live Screen, RBAC/tenant isolation, LAN-only deployment, SSH integration feasibility, update/rollback, logs/monitoring, backups/recovery.

## D. Cross-prompt and architecture review
Check:
- No conflict between product scope, UI, audit, and deployment constraints.
- No undocumented XXTouch private API/protocol dependency.
- No claim that changing a server URL alone is sufficient without evidence.
- No unsupported device capability, invented port, endpoint, identifier, or signing workflow.
- No secrets or production keys in source, prompts, Git, logs, or chat.
- No fake UI states, mock production data, placeholder actions, or false success paths.
- No unnecessary architecture complexity or unapproved public-internet exposure.

## E. Mandatory readiness report
Deliver:
1. Executive readiness decision: READY FOR OWNER REVIEW / NOT READY.
2. Prompt and Git revision verification.
3. Repository/source inventory.
4. SSH target audit findings (or NOT VERIFIED with reason).
5. Ubuntu LAN Activator findings.
6. TIPA build/signing/packaging feasibility.
7. Device feature compatibility matrix.
8. Online and offline activation security review.
9. UI/menu/role/action traceability.
10. Defects, contradictions, risks, blockers, and owner decisions.
11. Prioritized implementation plan and test plan.
12. Exact commands/actions proposed for the next phase, without executing them.

Every item must have evidence. Mark unsupported assumptions NOT VERIFIED. Do not conceal blockers or convert unknowns into PASS.

## F. Stop condition
If any critical item is FAIL or NOT VERIFIED, report NOT READY and stop. Even if all items pass, stop after presenting the report and wait for the owner's explicit approval before starting implementation/build.

## G. Audit-only safety boundary
Before approval, permitted actions are limited to reading prompts/source/configuration, Git status/log inspection, static analysis, safe read-only diagnostics, and test planning. Prohibited actions include source edits, dependency installation, database migrations, service restarts, firewall/network changes, package build/sign/install, device modification, signing, and changes to `192.168.5.248`.


---

# ACCOUNT MANAGER PATCH AUDIT – NINE-FIELD BULK IMPORT

Before implementing the Account Manager patch, inspect the current Account UI, server routes, database schema/migrations, validation, role checks, logs, and automated tests.

Verify:
- Existing “Thêm 1 Account” label and all locations where it appears.
- Existing single/bulk import behavior and compatibility requirements.
- Whether the server already supports bulk Account ingestion; identify the actual route and request/response schema from source.
- Current Account field schema and mapping for UID, PASS, COOKIE, TOKEN, MAIL, PASSMAIL, GEO, Ghi Chú, Trạng Thái.
- Existing duplicate UID policy and transaction/idempotency behavior.
- Existing per-Account actions and which field-level read/copy operations are authorized.
- Customer ownership isolation and Admin RBAC enforcement on every server endpoint.
- Secret masking, encryption at rest, TLS in transit, and log redaction for PASS, COOKIE, TOKEN, PASSMAIL.
- Database backup and rollback requirements if schema changes are needed.

Expected input contract:
- One Account per non-empty line.
- Exactly nine pipe-separated fields in this order:
  `UID|PASS|COOKIE|TOKEN|MAIL|PASSMAIL|GEO|Ghi Chu|Trạng Thái`
- Server-side parsing and validation are authoritative.
- Malformed lines must report line number and safe reason without returning secrets.
- Literal pipe handling must be explicit; reject ambiguous values until an escaping convention is implemented.

Audit the proposed UI:
- “Thêm 1 Account” becomes “Thêm Account”.
- Bulk paste modal/panel has clear format hint and server-backed result summary.
- Account list displays the nine exact labels.
- Per-Account buttons are scoped to the selected row and field.
- Copy controls copy only one authorized field.
- Delete requires confirmation and audit event.
- Desktop table and mobile card/scroll behavior preserve access to all fields and actions.

Required test cases:
- Valid single row and multiple rows.
- Blank lines and whitespace handling.
- Too few/many fields.
- Duplicate UID behavior.
- Empty/invalid required fields and length limits.
- Literal pipe in a field.
- Partial batch failures and retry/idempotency.
- Customer attempting to access another customer's Account.
- Unauthorized reveal/copy/delete.
- Secret masking and log redaction.
- Existing Account records and APIs remain compatible.

Do not implement until this audit is complete and the owner approves the patch plan. Do not modify unrelated modules.
