# BXS config — V4.2.0

This directory contains the project's shared runtime configuration modules.

## Modules
- `network.js`: network identity, RPC/API/explorer ports and operational paths.
- `server.js`: HTTP(S), request limits, WebSocket, CORS, rate limits and shutdown.
- `security.js`: authentication, authorization, encryption, CORS, rate limits, headers and audit.
- `database.js`: MongoDB, SQLite, MySQL, PostgreSQL and Redis settings.
- `storage.js`: local, S3-compatible and IPFS storage settings.
- `index.js`: central export for all existing modules.

## Usage

```js
const config = require('./config');
console.log(config.network.network.chainId);
```

Existing direct imports remain supported, for example `require('./config/server')`.

## Environment and secrets
Set environment variables before starting the application. Do not commit credentials,
database passwords, API keys, encryption keys, or private certificates. Use a secret
manager or deployment environment variables for production.

## Important
These files describe configuration only. They do not create database connections,
enable TLS by themselves, configure cloud buckets, or establish RPC/network connectivity.
The consuming application must apply the settings and provide the required services.
