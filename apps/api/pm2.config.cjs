module.exports = {
  apps: [
    {
      name: "smart-cooking-api",
      script: "./dist/main.js",
      cwd: "/opt/smart-cooking/api",
      instances: 1,
      exec_mode: "fork",
      max_memory_restart: "200M",
      env: { NODE_ENV: "production" },
      out_file: "/var/log/smart-cooking/api-out.log",
      error_file: "/var/log/smart-cooking/api-err.log",
      merge_logs: true,
      time: true,
      kill_timeout: 5000,
      wait_ready: true,
      listen_timeout: 10000,
    },
  ],
};
