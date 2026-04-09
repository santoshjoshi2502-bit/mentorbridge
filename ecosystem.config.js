// PM2 Ecosystem Config - for production server management
// Usage: pm2 start ecosystem.config.js

module.exports = {
  apps: [{
    name: 'mentorbridge',
    script: './backend/server.js',
    instances: 1,          // Single instance (increase if multi-core)
    autorestart: true,     // Auto-restart on crash
    watch: false,          // Don't watch files in production
    max_memory_restart: '500M', // Restart if RAM exceeds 500MB
    env: {
      NODE_ENV: 'development',
      PORT: 5000
    },
    env_production: {
      NODE_ENV: 'production',
      PORT: 5000
    },
    error_file: './logs/error.log',
    out_file: './logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
    merge_logs: true
  }]
};
