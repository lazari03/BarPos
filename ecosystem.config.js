// PM2 Process Manager Configuration
// Usage:
//   npm install -g pm2
//   pm2 start ecosystem.config.js
//   pm2 save              (persist across reboots)
//   pm2 startup           (generate boot script)
//   pm2 logs barpos       (view live logs)
//   pm2 restart barpos    (restart)
//   pm2 stop barpos       (stop)

module.exports = {
  apps: [
    {
      name:        'barpos',
      script:      'src/server.js',
      instances:   1,          // single instance (POS is stateful)
      autorestart: true,       // restart on crash
      watch:       false,      // do NOT watch files in production
      max_memory_restart: '512M',

      // Graceful restart: give in-flight requests up to 5 s to finish
      kill_timeout: 5000,
      wait_ready:   false,

      // Logs — written to ./logs/ (created automatically by PM2)
      error_file:      'logs/pm2-error.log',
      out_file:        'logs/pm2-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      merge_logs:      true,

      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
