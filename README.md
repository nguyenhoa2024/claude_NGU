# iPhone Manager — Device Control & Account Manager

Web console (Admin + Customer) to manage iPhones via XXTouch/XXTLanControl and to
manage per-user Accounts. LAN-only, Ubuntu, TCP port **8000**. Not exposed to the Internet.

- **Frontend:** React + TypeScript + Vite + Tailwind (Green Professional, VI/EN, Light/Dark, responsive)
- **Backend:** Node.js + Express + TypeScript + Socket.IO (modular monolith)
- **Database:** PostgreSQL 14 (dedicated cluster in `./.pgdata`, port 54330)
- **Process manager:** PM2

> **Device control status:** the XXTouch/XXTLanControl protocol is **not verified yet**
> (no test device/docs at build time). Device discovery, live stream and touch control
> are therefore **not implemented** — the UI shows honest "not connected / no stream"
> states and the adapter interface (`backend/src/modules/devices/xxtouch.adapter.ts`) is
> ready for a concrete implementation once a device is available. Nothing is faked.

## Prerequisites

Node.js is at `~/.local/node/bin` (not on PATH by default):

```bash
export PATH=$HOME/.local/node/bin:$PATH
```

## First-time setup

```bash
# 1) Install deps
(cd backend && npm install)
(cd frontend && npm install)

# 2) Create .env from the example and fill real secrets
cp .env.example .env
node -e "console.log('JWT_SECRET='+require('crypto').randomBytes(48).toString('hex'))"
node -e "console.log('ENCRYPTION_KEY='+require('crypto').randomBytes(32).toString('hex'))"
#   -> paste both into .env, set a strong SEED_ADMIN_PASSWORD, chmod 600 .env

# 3) Start the dedicated database cluster + run migrations (seeds the first Super Admin)
scripts/db.sh start
(cd backend && npm run migrate)

# 4) Build
(cd backend && npm run build)
(cd frontend && npm run build)
```

## Run (production, LAN)

```bash
scripts/db.sh start
~/.local/node/bin/pm2 start ecosystem.config.cjs
~/.local/node/bin/pm2 save          # survive reboot (needs `pm2 startup` once, as root)
```

Open from any LAN client: `http://<UBUNTU_LAN_IP>:8000`
Default login: `admin` / the `SEED_ADMIN_PASSWORD` you set (change it on first login).

## Develop

```bash
scripts/db.sh start
(cd backend && npm run dev)     # API+WS on :8000
(cd frontend && npm run dev)    # Vite on :5173, proxies /api -> :8000
```

## Test

```bash
(cd backend && npm run typecheck && npx tsx --test src/**/*.test.ts)
(cd frontend && npm run typecheck)
```

## Backup / Restore

```bash
scripts/backup.sh                       # -> backups/iphone_manager-<ts>.sql.gz (keeps last 30)
BACKUP_PASSPHRASE=... scripts/backup.sh # also openssl-encrypt the dump file
scripts/restore.sh backups/<file> iphone_manager_restore_test   # safe restore into a test DB
```

The dump contains only **encrypted** account secrets; the `ENCRYPTION_KEY` is kept in
`.env`, outside the dump. Keep `.env` backed up **separately and securely** — without it,
encrypted secrets cannot be decrypted.

## Update / Rollback

```bash
git pull                                   # or deploy new build
(cd backend && npm run build && npm run migrate)
(cd frontend && npm run build)
~/.local/node/bin/pm2 reload iphone-manager
# rollback: check out the previous commit/build, rebuild, pm2 reload.
# DB migrations are versioned in schema_migrations; take a backup before migrating.
```

## Device discovery

Admin → Devices → **Scan LAN** probes a /24 subnet on port 46952 and lists XXTouch
devices found; register any with one click. Leave the subnet blank to use the server's
own /24, or type a prefix like `192.168.6`.

## LAN HTTPS (optional)

```bash
scripts/gen-cert.sh 192.168.7.254     # self-signed cert for your LAN IP
# add TLS_CERT_FILE / TLS_KEY_FILE to .env, then pm2 reload iphone-manager
```
With TLS on, the session cookie is automatically marked `Secure`.

## Auto-start on boot

```bash
sudo env PATH=$PATH:$HOME/.local/node/bin pm2 startup systemd -u $USER --hp $HOME
~/.local/node/bin/pm2 save
```

## Security notes

- Passwords: bcrypt (cost 12). Account secrets: AES-256-GCM at rest.
- RBAC enforced on the backend for every protected route (frontend only mirrors it).
- Sessions are server-side (revocable); login is rate-limited with auto-lockout.
- Binds `0.0.0.0:8000` for LAN. Do **not** port-forward or expose to the Internet.
  When HTTPS is added, set the session cookie `secure` flag in `auth.routes.ts`.

See `docs/PHASE-REPORT.md` for the build report and open items.
