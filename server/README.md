
# BXS Network

Backend server for the BXS Network platform, built with Node.js and Express.

The project is organized into modules for user management, assets, wallets, transfers, deposits, withdrawals, governance, validators, treasury operations, emergency controls, monitoring, and real-time communication.

> **Status:** Development scaffold. Configure and test all database adapters, authentication policies, blockchain integrations, and financial safeguards before production use.

## Table of Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Requirements](#requirements)
- [Installation](#installation)
- [Environment Configuration](#environment-configuration)
- [Running the Server](#running-the-server)
- [API Routes](#api-routes)
- [WebSocket](#websocket)
- [Background Jobs](#background-jobs)
- [Security](#security)
- [Health and Monitoring](#health-and-monitoring)
- [Testing](#testing)
- [Production Checklist](#production-checklist)
- [Troubleshooting](#troubleshooting)

## Features

- REST API built with Express.
- JWT-based authentication utilities.
- Role-based authorization helpers.
- User and asset management.
- Wallet records and transfer requests.
- Deposit and withdrawal workflows.
- Governance proposals and voting.
- Validator management.
- Bridge transfer workflows.
- Treasury and emergency operations.
- Audit logging utilities.
- In-memory caching.
- WebSocket connections and subscriptions.
- Health checks and process monitoring.
- Scheduled background tasks.
- Graceful shutdown support.

Some features require database adapters and external services to be supplied by the application.

## Technology Stack

- Node.js
- Express
- MongoDB with Mongoose
- JSON Web Tokens
- WebSocket using `ws`
- Cron scheduling using `node-cron`

Additional packages may be required by individual modules, including `bcryptjs`.

## Project Structure

```text
BXS-Network/
├── server/
│   ├── app.js
│   ├── index.js
│   ├── routes.js
│   ├── middleware.js
│   ├── security.js
│   ├── auth.js
│   ├── permissions.js
│   ├── rate-limit.js
│   ├── database.js
│   ├── cache.js
│   ├── logger.js
│   ├── audit.js
│   ├── monitoring.js
│   ├── scheduler.js
│   ├── websocket.js
│   ├── admin.js
│   ├── users.js
│   ├── assets.js
│   ├── wallets.js
│   ├── transfers.js
│   ├── deposits.js
│   ├── withdrawals.js
│   ├── governance.js
│   ├── validators.js
│   ├── bridge.js
│   ├── treasury.js
│   └── emergency.js
├── .env
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

The tree describes the intended layout. Adjust it to match the files actually present in your repository.

## Requirements

- A supported Node.js LTS release.
- npm.
- MongoDB, if using the included Mongoose connection module.
- Valid secrets and service configuration for the enabled features.

## Installation

Install project dependencies from the project root:

```bash
npm install
```

If `package.json` has not been created yet, initialize it:

```bash
npm init -y
```

Install the packages used by the modules:

```bash
npm install express mongoose jsonwebtoken ws node-cron bcryptjs dotenv
```

For development, you can optionally install a file watcher:

```bash
npm install --save-dev nodemon
```

## Environment Configuration

Create `.env` in the project root.

Example:

```dotenv
NODE_ENV=development
PORT=3000
API_PREFIX=/api

MONGODB_URI=mongodb://127.0.0.1:27017/bxs_network

# Generate a strong random secret of at least 32 characters.
JWT_SECRET=replace_with_a_strong_random_secret_at_least_32_chars
JWT_ISSUER=bxs-network
JWT_AUDIENCE=bxs-network-api

LOG_LEVEL=info
LOG_FORMAT=json

SCHEDULER_TIMEZONE=UTC
```

Never commit real credentials or production secrets.

Generate a secure JWT secret locally:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Ensure the application loads environment variables before initializing database connections or authentication services:

```javascript
require("dotenv").config();
```

## Running the Server

Use the startup command defined in `package.json`. For example, if the entry point is `server/index.js`:

```bash
node server/index.js
```

For development with Nodemon:

```bash
npx nodemon server/index.js
```

Example `package.json` scripts:

```json
{
  "scripts": {
    "start": "node server/index.js",
    "dev": "nodemon server/index.js",
    "test": "node --test"
  }
}
```

Verify that `server/index.js` connects to the database before accepting requests if the application requires MongoDB at startup.

## API Routes

If `app.js` mounts the main router under `/api`, the intended route groups are:

| Route group | Purpose |
|---|---|
| `/api/users` | User management |
| `/api/assets` | Asset records |
| `/api/wallets` | Wallet records |
| `/api/transfers` | Transfer requests |
| `/api/deposits` | Deposit tracking |
| `/api/withdrawals` | Withdrawal workflows |
| `/api/governance` | Proposals and voting |
| `/api/validators` | Validator records |
| `/api/bridge` | Bridge transfer workflows |
| `/api/treasury` | Treasury operations |
| `/api/emergency` | Emergency controls |
| `/api/monitoring` | Monitoring endpoints |
| `/api/admin` | Administrative operations |

Actual endpoints depend on the routers and their configuration.

### Health checks

If the monitoring router is mounted at `/api/monitoring`, it provides:

```text
GET /api/monitoring/live
GET /api/monitoring/ready
```

Detailed monitoring endpoints should be protected by authentication and authorization.

## WebSocket

The WebSocket module can be attached to the existing HTTP server.

Example:

```javascript
const http = require("http");
const app = require("./server/app");
const websocket = require("./server/websocket");

const server = http.createServer(app);

websocket.initialize({
  server,
  path: "/ws",
  jwtSecret: process.env.JWT_SECRET
});

server.listen(process.env.PORT || 3000);
```

Clients connect to:

```text
ws://localhost:3000/ws
```

Use `wss://` behind a properly configured TLS endpoint in production.

Clients must authenticate before subscribing to private channels. Validate subscription authorization against the database before exposing user-specific or wallet-specific information.

## Background Jobs

The scheduler module supports registering recurring tasks.

Example:

```javascript
const scheduler = require("./server/scheduler");

scheduler.initialize();

scheduler.registerTask({
  name: "example-cleanup",
  schedule: "0 0 * * *",
  timezone: "UTC",
  retries: 3,
  handler: async () => {
    // Call a real cleanup service here.
  }
});
```

The example runs daily at midnight UTC.

Scheduled jobs run inside the current process. Multiple server instances require distributed coordination or a dedicated job queue to avoid duplicate execution.

## Security

Before deployment:

- Require authentication for protected endpoints.
- Enforce least-privilege role and permission checks.
- Validate and normalize all user input.
- Use TLS for public HTTP and WebSocket traffic.
- Apply rate limits at appropriate API boundaries.
- Store secrets in a secret manager or secure environment configuration.
- Redact sensitive values from logs.
- Protect audit records against unauthorized modification.
- Use database indexes and unique constraints where required.
- Use idempotency keys for financial operations.
- Validate blockchain addresses and transactions using the relevant chain libraries.
- Never store plaintext passwords or expose private keys.
- Keep dependencies updated and review security advisories.

## Health and Monitoring

The monitoring module can report:

- Process uptime.
- Memory usage.
- System load and CPU usage estimates.
- Database connectivity, when configured.
- Recent in-memory metric samples.

Monitoring data is process-local unless an external metrics system is configured.

Do not expose detailed metrics or internal error information publicly.

## Testing

Run the test script configured in `package.json`:

```bash
npm test
```

At minimum, add automated tests for:

- Authentication and authorization.
- Invalid and expired JWTs.
- Request validation.
- Database adapter behavior.
- Transfer and withdrawal state transitions.
- Idempotency and duplicate requests.
- Audit record persistence.
- Emergency-mode enforcement.
- WebSocket subscription authorization.
- Graceful shutdown and failed dependencies.

Use a test database and mock external blockchain services when appropriate.

## Production Checklist

Before handling real users or funds:

- [ ] Confirm every module loads successfully.
- [ ] Implement and test all required database adapters.
- [ ] Add database migrations, indexes, and unique constraints.
- [ ] Configure authentication and authorization consistently.
- [ ] Verify that emergency mode actually blocks the intended operations.
- [ ] Implement atomic balance reservations and ledger accounting.
- [ ] Add reconciliation for uncertain blockchain transaction outcomes.
- [ ] Implement idempotent financial operations.
- [ ] Verify chain confirmations and transaction finality.
- [ ] Protect administrative actions with appropriate approvals.
- [ ] Add integration, security, and load tests.
- [ ] Configure centralized logging, metrics, alerts, and backups.
- [ ] Test recovery and graceful shutdown procedures.
- [ ] Review all dependencies and deployment settings.

## Troubleshooting

### Missing MongoDB URI

Confirm that `.env` exists and `dotenv` is loaded before database initialization.

### Database connection failure

Verify that MongoDB is running, the URI is correct, and network access is permitted.

### JWT configuration errors

Ensure that the configured secret meets the application's requirements and that issuer and audience settings match the token issuer.

### WebSocket authentication failures

Check that the client sends a valid token and that the WebSocket verifier uses compatible JWT settings.

### Missing adapter methods

Each module expects specific store or service methods. Implement the required interface or adapt the module to your existing database layer.

## License

Add the appropriate license for your project before distributing it.
