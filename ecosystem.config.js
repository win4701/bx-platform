/**
 * BXS NETWORK
 * PM2 ECOSYSTEM CONFIGURATION
 * Version: 4.2.0 (ESM)
 */

import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT_DIR = path.dirname(__filename);
const LOG_DIR = path.join(ROOT_DIR, "logs");

const NODE_ENV = process.env.NODE_ENV || "production";

const COMMON_ENV = {
  NODE_ENV,
  BXS_NETWORK: "MAIN",
};

function createService(options) {
  const { name, script, service, memory, maxRestarts = 10 } = options;

  return {
    name,
    cwd: ROOT_DIR,
    script: path.join(ROOT_DIR, script),
    interpreter: "node",
    instances: 1,
    exec_mode: "fork",
    autorestart: true,
    watch: false,
    ignore_watch: ["node_modules", "logs", ".git"],
    max_memory_restart: memory,
    min_uptime: "10s",
    max_restarts: maxRestarts,
    exp_backoff_restart_delay: 100,
    restart_delay: 1000,
    kill_timeout: 10000,
    listen_timeout: 10000,
    shutdown_with_message: false,
    time: true,
    merge_logs: true,
    env: {
      ...COMMON_ENV,
      SERVICE: service,
    },
    error_file: path.join(LOG_DIR, `${service.toLowerCase()}-error.log`),
    out_file: path.join(LOG_DIR, `${service.toLowerCase()}-out.log`),
    log_date_format: "YYYY-MM-DD HH:mm:ss Z",
  };
}

export default {
  apps: [
    createService({ name: "bxs-api", script: "server/index.js", service: "API", memory: "1G" }),
    createService({ name: "bxs-node", script: "bx-chain/node.js", service: "NODE", memory: "2G", maxRestarts: 20 }),
    createService({ name: "bxs-consensus", script: "bx-consensus/consensus.js", service: "CONSENSUS", memory: "1G" }),
    createService({ name: "bxs-mempool", script: "bx-mempool/mempool.js", service: "MEMPOOL", memory: "1G" }),
    createService({ name: "bxs-bridge", script: "bx-bridge/bridge.js", service: "BRIDGE", memory: "1G" }),
    createService({ name: "bxs-security", script: "bx-security/security-core.js", service: "SECURITY", memory: "512M" }),
    createService({ name: "bxs-monitoring", script: "server/monitoring.js", service: "MONITORING", memory: "512M" }),
  ],
};
