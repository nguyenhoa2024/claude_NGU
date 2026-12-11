import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { env } from './config/env';
import { requestId, notFound, errorHandler } from './middleware/error';
import { loadUser } from './middleware/auth';

import authRoutes from './modules/auth/auth.routes';
import accountRoutes from './modules/accounts/accounts.routes';
import userRoutes from './modules/users/users.routes';
import deviceRoutes from './modules/devices/devices.routes';
import liveScreenRoutes from './modules/devices/livescreen.routes';
import dashboardRoutes from './modules/dashboard/dashboard.routes';
import auditRoutes from './modules/audit/audit.routes';
import settingsRoutes from './modules/settings/settings.routes';
import packageRoutes from './modules/packages/packages.routes';
import activatorRoutes from './modules/activator/activator.routes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 'loopback');
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'default-src': ["'self'"],
          // blob: is required so Live Screen snapshots (fetched as blobs and shown
          // via URL.createObjectURL) can paint; without it the browser silently
          // blocks the <img src="blob:…"> and the screen stays empty.
          'img-src': ["'self'", 'data:', 'blob:'],
          'style-src': ["'self'", "'unsafe-inline'"],
          'connect-src': ["'self'", 'ws:', 'wss:'],
          'script-src': ["'self'"],
          'frame-ancestors': ["'none'"],
          // Only force HTTPS upgrade when actually serving over TLS.
          // On plain-HTTP LAN deployments this directive would upgrade the
          // asset requests to https:// (which has no listener) -> blank page.
          'upgrade-insecure-requests': env.isTls ? [] : null,
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(compression());

  // Same-origin by default; explicit allowlist only if configured.
  if (env.allowedOrigins.length) {
    app.use(cors({ origin: env.allowedOrigins, credentials: true }));
  }

  app.use(express.json({ limit: '8mb' }));
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));
  app.use(cookieParser(env.jwtSecret));
  app.use(requestId);
  app.use(loadUser);

  // Health (no internal details)
  app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'iphone-manager' }));

  app.use('/api/auth', authRoutes);
  app.use('/api/accounts', accountRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/devices', deviceRoutes);
  app.use('/api/live-screen', liveScreenRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/audit', auditRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/packages', packageRoutes);
  app.use('/api/activator', activatorRoutes);

  app.use('/api', notFound);

  // Serve the built frontend (same origin) if present.
  const clientDir = path.resolve(__dirname, '../../frontend/dist');
  if (fs.existsSync(clientDir)) {
    app.use(express.static(clientDir, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => res.json({ ok: true, note: 'Frontend not built yet. Run the frontend build.' }));
  }

  app.use(errorHandler);
  return app;
}
