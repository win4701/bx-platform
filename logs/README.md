
# BXS Network Logging System

**Version:** 3.2.0  
**Status:** Development  
**Format:** JSON Lines (JSONL)  
**Module:** `logs/`

---

## 1. Overview

The BXS Network Logging System provides centralized application and API logging.

It supports:

- Structured JSON logging.
- Standardized log levels.
- Application event tracking.
- API request and response logging.
- Sensitive data redaction.
- Operational log rotation.
- Legacy log migration.
- Logging health checks.
- Graceful queue flushing.

The logging system is designed to help developers monitor application activity, diagnose errors, and investigate operational issues.

---

## 2. Directory Structure

```text
logs/
├── config.js
├── logger.js
├── index.js
├── migrate-legacy.js
├── README.md
│
├── app/
│   ├── current.log
│   ├── error.log
│   └── archive/
│
├── api/
│   ├── errors.log
│   ├── requests.log
│   ├── responses.log
│   └── archive/
│
└── pm2/
    ├── api-error.log
    ├── api-out.log
    └── ...
```

The `pm2/` directory is reserved for PM2 process output and error logs. Create it before starting PM2 if it does not exist.

---

## 3. Log Format

All new records use JSON Lines.

Each line represents one independent JSON object.

Example:

```json
{
  "timestamp": "2026-10-29T07:00:00.000Z",
  "level": "SUCCESS",
  "event": "Database Connected",
  "category": "app",
  "metadata": {
    "provider": "mongodb"
  },
  "service": "bxs-network",
  "version": "3.1.0",
  "environment": "production",
  "pid": 1234,
  "id": "unique-operation-id"
}
```

### Standard fields

| Field | Description |
|---|---|
| timestamp | Event timestamp in ISO 8601 |
| level | Log severity |
| event | Event name or message |
| category | Application or API |
| metadata | Additional event information |
| service | Service identifier |
| version | Logging configuration version |
| environment | Runtime environment |
| pid | Node.js process ID |
| id | Unique log record identifier |

---

## 4. Log Levels

The logging engine supports six levels.

| Level | Purpose |
|---|---|
| DEBUG | Detailed diagnostic information |
| INFO | Normal application events |
| SUCCESS | Successful operations |
| WARN | Potential problems |
| ERROR | Application errors |
| FATAL | Critical failures |

Example:

```javascript
logger.debug("Debug Information");

logger.info("Server Started");

logger.success("Database Connected");

logger.warn("High Memory Usage");

logger.error("Database Connection Failed");

logger.fatal("Critical Service Failure");
```

---

## 5. Installation and Initialization

The logging module is loaded through:

```javascript
const logger = require("../logs");
```

The module initializes automatically when required.

Manual initialization is also available:

```javascript
logger.initialize();
```

Initialization is idempotent within the same process.

---

## 6. Application Logging

Application logs are stored in:

```text
logs/app/current.log
logs/app/error.log
```

Example:

```javascript
const logger = require("../logs");

logger.info("Server Started", {
    version: "3.0.0",
    environment: process.env.NODE_ENV
});

logger.success("Scheduler Started", {
    jobs: 12
});

logger.error("Database Connection Failed", {
    reason: "Connection timeout"
});
```

---

## 7. API Logging

API logs are stored separately.

```text
logs/api/requests.log
logs/api/responses.log
logs/api/errors.log
```

Example:

```javascript
const logger = require("../logs");

logger.api.info("API Request Received", {
    method: "GET",
    path: "/api/v1/health"
});

logger.api.success("API Request Completed", {
    statusCode: 200
});

logger.api.error("API Request Failed", {
    statusCode: 500
});
```

Do not log request bodies or response bodies indiscriminately.

Authentication credentials, personal information, and financial secrets must not be written to logs.

---

## 8. Sensitive Data Protection

The logger redacts configured sensitive fields.

Examples include:

- Passwords
- Authentication tokens
- Authorization headers
- API keys
- Private keys
- Wallet seeds
- Mnemonic phrases
- Signatures
- Cookies

Example:

```javascript
logger.info("User Authentication", {
    userId: "user-123",
    password: "example-password",
    token: "example-token"
});
```

Sensitive fields should appear as:

```json
{
  "userId": "user-123",
  "password": "[REDACTED]",
  "token": "[REDACTED]"
}
```

Redaction is a defense-in-depth measure, not a guarantee that every secret format will be detected.

Never intentionally pass private keys, wallet seeds, passwords, or payment credentials to the logging engine.

---

## 9. Log Rotation and Archives

Operational log files are rotated when they reach the configured maximum size.

Default maximum size:

```text
10 MB
```

Archived files are stored in:

```text
logs/app/archive/
logs/api/archive/
```

The default archive retention limit is:

```text
30 files per archive directory
```

**Important:** Automatic archive deletion must not be used for financial audit records, security evidence, or records subject to regulatory retention requirements.

---

## 10. Legacy Log Migration

The migration utility is:

```text
logs/migrate-legacy.js
```

It converts supported legacy records into JSON Lines.

Before migration:

1. Stop services that write to the affected files.
2. Create an external backup.
3. Confirm the legacy log format is supported.
4. Run the migration utility.
5. Verify the converted JSON records.
6. Keep the generated `.legacy.bak` files.

Run:

```bash
node logs/migrate-legacy.js
```

The migration utility must not be treated as a universal parser for arbitrary log formats.

---

## 11. Health Check

The logging module exposes:

```javascript
const status = logger.health();

console.log(status);
```

The result includes:

- Initialization state.
- Logging version.
- Output format.
- Failed write count.
- Pending write count.
- Storage mode.
- Durability indicator.

A successful health check does not prove that logs are backed up or protected against modification.

---

## 12. Flush and Shutdown

Before a controlled shutdown:

```javascript
await logger.flush();

await logger.shutdown();
```

This waits for the current process's queued logging operations.

It does not coordinate multiple PM2 workers or guarantee physical disk durability.

---

## 13. PM2 Integration

PM2 process logs should use separate files.

Example:

```javascript
error_file: path.join(
    ROOT_DIR,
    "logs",
    "pm2",
    "api-error.log"
),

out_file: path.join(
    ROOT_DIR,
    "logs",
    "pm2",
    "api-out.log"
)
```

Do not configure PM2 and the application logger to write to the same file.

---

## 14. Operational Security

Production deployments should:

- Restrict log directory permissions.
- Protect logs from unauthorized modification.
- Use controlled access to archived records.
- Monitor disk usage.
- Maintain backups.
- Avoid logging authentication credentials.
- Define retention policies.
- Monitor logger write failures.

The logging engine currently uses local filesystem storage.

It does not provide:

- Immutable audit storage.
- Cryptographic log signatures.
- Cross-process write coordination.
- Centralized remote log storage.
- Guaranteed disk synchronization.
- Financial transaction reconciliation.

---

## 15. Financial Audit Requirements

The logging system is not a replacement for the BXS Treasury audit engine.

Financial records require separate controls, including:

- Durable database storage.
- Transaction identifiers.
- Integrity verification.
- Access control.
- Backup and recovery.
- Reconciliation.
- Tamper-evident audit history.

Do not use ordinary application logs as the authoritative record of financial balances or transactions.

---

## 16. Testing

Syntax checks:

```bash
node --check logs/config.js
node --check logs/logger.js
node --check logs/index.js
node --check logs/migrate-legacy.js
```

Basic logging test:

```bash
node -e "
const logger = require('./logs');

Promise.all([
    logger.info('Test INFO'),
    logger.success('Test SUCCESS'),
    logger.error('Test ERROR'),
    logger.api.info('Test API')
])
.then(() => logger.flush())
.then(() => console.log(logger.health()))
.catch(error => {
    console.error(error);
    process.exitCode = 1;
});
"
```

Verify JSON:

```bash
node -e "
const fs = require('fs');

const files = [
    'logs/app/current.log',
    'logs/app/error.log',
    'logs/api/requests.log',
    'logs/api/responses.log',
    'logs/api/errors.log'
];

for (const file of files) {
    if (!fs.existsSync(file)) continue;

    const lines = fs.readFileSync(file, 'utf8')
        .split(/\\r?\\n/)
        .filter(Boolean);

    for (const [index, line] of lines.entries()) {
        try {
            JSON.parse(line);
        } catch (error) {
            console.error(file, 'Invalid JSON:', index + 1);
            process.exitCode = 1;
        }
    }
}
"
```

---

## 17. Version History

| Version | Changes |
|---|---|
| V1 | Initial logging structure |
| V2 | Application and API log separation |
| V3.0 | Centralized logging architecture |
| V3.1 | JSON Lines, SUCCESS level, legacy migration |
| V3.2 | Unified entry point and documentation |

---

## 18. Project Status

**Current version:** 3.2.0

**Storage mode:** Local filesystem

**Format:** JSON Lines

**Production financial audit readiness:** Not verified

The logging system must pass integration, security, rotation, recovery, and multi-process tests before production approval.
```

## ملاحظات التكامل المهمة

- هذا التوثيق يصف الواجهات التي كتبناها في النسخ السابقة، وليس دليلاً على نجاح اختبارها على الخادم.
- `logger.js` الحالي لا يضمن التنسيق بين عدة عمليات PM2.
- ملفات `api/archive/` موجودة في التصميم، لكن تدوير الملفات وحذف الأرشيف يحتاجان اختباراً عملياً قبل اعتماد سياسة الاحتفاظ.
- إصدار README هو 3.2.0، بينما محرك التسجيل نفسه في الكود السابق 3.1.0؛ هذا مقصود لتوثيق إصدار واجهة الوحدة، وليس الادعاء بأن كل المحركات أصبحت 3.2.0.

**بعد إضافة README، ننتقل إلى اختبار تكامل مجلد `logs` بالكامل قبل الانتقال إلى ملفات `bx-treasury` المتبقية.**
