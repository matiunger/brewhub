// pm2 config for production (/var/www/brewhub/prod).
// Run next directly (not via `npm start`): pm2 measures the memory of the
// process it spawns, so with the npm wrapper max_memory_restart would never
// see Next's real usage.
module.exports = {
  apps: [
    {
      name: "brewhub",
      cwd: "/var/www/brewhub/prod",
      script: "node_modules/next/dist/bin/next",
      args: "start -H 127.0.0.1 -p 3004",
      max_memory_restart: "450M",
      watch: false,
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
