/**
 * PM2 process config for iPhone Manager.
 *
 * Prerequisites (run once, see README):
 *   scripts/db.sh start          # start the dedicated PostgreSQL cluster
 *   (cd backend && npm run build) # compile backend
 *   (cd frontend && npm run build) # build the SPA served by the backend
 *
 * Start:  ~/.local/node/bin/pm2 start ecosystem.config.cjs && ~/.local/node/bin/pm2 save
 */
const path = require('path');
const NODE_BIN = path.join(process.env.HOME || '/home/hoanguyen', '.local', 'node', 'bin');

module.exports = {
  apps: [
    {
      name: 'iphone-manager',
      cwd: path.join(__dirname, 'backend'),
      script: 'dist/index.js',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
        PATH: `${NODE_BIN}:${process.env.PATH || '/usr/local/bin:/usr/bin:/bin'}`,
      },
      // Keep logs out of the repo and rotate via pm2-logrotate if installed.
      out_file: path.join(__dirname, 'logs', 'app-out.log'),
      error_file: path.join(__dirname, 'logs', 'app-err.log'),
      time: true,
    },
  ],
};
