# XTouchVibe

XTouchVibe is an independently developed TrollStore-oriented iOS app and license service. This directory is isolated from the existing iPhone Manager application.

## Phase 1 scope

- Node.js/TypeScript API for health, license activation/validation, device listing, and release checks.
- PostgreSQL schema and versioned migrations.
- Docker Compose deployment for the existing Ubuntu host.
- Theos-based iOS application scaffold and IPA/TIPA packaging scripts.

This is a new product. It does not impersonate, proxy, or replace any third-party license service.

## Layout

- `backend/`: API service.
- `backend/migrations/`: PostgreSQL migrations.
- `deploy/`: Docker and Nginx configuration.
- `builder/`: Ubuntu/Theos build scripts.
- `ios/`: original XTouchVibe Objective-C app source.

## Backend local development

1. Copy `.env.example` to `.env` and replace every secret.
2. Start PostgreSQL (or use the Compose file).
3. Run:

```bash
npm install
npm run migrate
npm run dev
```

The API listens on `127.0.0.1:8180` by default.

## API

See [API.md](API.md).

## Ubuntu deployment

See [DEPLOY.md](DEPLOY.md). The Compose file binds the API to loopback; expose it through a TLS reverse proxy only.

## iOS build

See [builder/README.md](builder/README.md). Theos supports Linux as a host and IPA as a package format, but the actual build still depends on an installed compatible iOS SDK/toolchain. The pipeline deliberately fails when the toolchain or SDK is missing rather than producing a renamed or invalid archive.

## Compatibility

"Mixed iOS" means the product is intended to support multiple TrollStore-compatible iOS versions. The exact supported range must be confirmed on real devices. The initial app deployment target is configurable and must not be interpreted as proof that TrollStore itself supports every iOS version.
