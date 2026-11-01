
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY CONFIGURATION
Version: 4.2.0
====================================================

Responsibilities:
- Environment configuration
- Deployment settings
- Build configuration
- Registry settings
- Health monitoring
- Backup policy
- Security settings
- API configuration
- Provider registry configuration

Compatibility:
Preserves the original configuration sections
and their existing property names.
*/

const path = require('path');

// =================================================
// ENVIRONMENT HELPERS
// =================================================

function readString(value, fallback, name, maxLength = 2048) {
    if (value === undefined || value === null || value === '') {
        return fallback;
    }

    if (
        typeof value !== 'string' ||
        value.length > maxLength ||
        value.includes('\0') ||
        /[\r\n]/.test(value)
    ) {
        throw new TypeError(`Invalid environment variable: ${name}`);
    }

    return value.trim();
}

function readBoolean(value, fallback, name) {
    if (value === undefined || value === null || value === '') {
        return fallback;
    }

    if (value === 'true') return true;
    if (value === 'false') return false;

    throw new TypeError(
        `${name} must be either "true" or "false"`
    );
}

function readInteger(value, fallback, name, min, max) {
    if (value === undefined || value === null || value === '') {
        return fallback;
    }

    const parsed = Number(value);

    if (
        !Number.isSafeInteger(parsed) ||
        parsed < min ||
        parsed > max
    ) {
        throw new RangeError(
            `${name} must be an integer between ${min} and ${max}`
        );
    }

    return parsed;
}

function positiveInteger(value, name, max = Number.MAX_SAFE_INTEGER) {
    if (
        !Number.isSafeInteger(value) ||
        value < 1 ||
        value > max
    ) {
        throw new RangeError(
            `${name} must be a positive safe integer`
        );
    }

    return value;
}

function normalizePath(value, name) {
    if (
        typeof value !== 'string' ||
        !value.trim() ||
        value.includes('\0')
    ) {
        throw new TypeError(`Invalid path: ${name}`);
    }

    return path.resolve(value);
}

// =================================================
// GENERAL
// =================================================

const environment = readString(
    process.env.BXS_ENV,
    'development',
    'BXS_ENV',
    64
);

const supportedEnvironments = [
    'local',
    'development',
    'testing',
    'staging',
    'production',
    'mainnet'
];

if (!supportedEnvironments.includes(environment)) {
    throw new Error(
        `Unsupported BXS_ENV: ${environment}`
    );
}

const debug = readBoolean(
    process.env.BXS_DEBUG,
    false,
    'BXS_DEBUG'
);

// =================================================
// PATHS
// =================================================

const rootPath = normalizePath(
    process.cwd(),
    'root'
);

const paths = {
    root: rootPath,

    build: path.resolve(rootPath, 'build'),

    artifacts: path.resolve(rootPath, 'artifacts'),

    packages: path.resolve(rootPath, 'packages'),

    backups: path.resolve(rootPath, 'backups'),

    logs: path.resolve(rootPath, 'logs')
};

// =================================================
// DEPLOYMENT
// =================================================

const deployment = {
    autoBuild: true,

    autoVerify: true,

    autoHealthCheck: true,

    autoBackup: false,

    rollbackOnFailure: true,

    timeout: 300000,

    retries: 3
};

positiveInteger(
    deployment.timeout,
    'deployment.timeout',
    86400000
);

if (
    !Number.isSafeInteger(deployment.retries) ||
    deployment.retries < 0 ||
    deployment.retries > 20
) {
    throw new RangeError(
        'deployment.retries must be between 0 and 20'
    );
}

// =================================================
// BUILD
// =================================================

const build = {
    minify: false,

    sourcemaps: true,

    compress: false
};

// =================================================
// REGISTRY
// =================================================

const registry = {
    enabled: true,

    persist: true
};

// =================================================
// HEALTH
// =================================================

const health = {
    interval: 30000,

    timeout: 5000
};

positiveInteger(
    health.interval,
    'health.interval',
    86400000
);

positiveInteger(
    health.timeout,
    'health.timeout',
    600000
);

if (health.timeout > health.interval) {
    throw new Error(
        'health.timeout cannot exceed health.interval'
    );
}

// =================================================
// BACKUP
// =================================================

const backup = {
    enabled: true,

    keep: 20,

    compress: true
};

positiveInteger(
    backup.keep,
    'backup.keep',
    100000
);

// =================================================
// SECURITY
// =================================================

const masterKey = readString(
    process.env.BXS_MASTER_KEY,
    null,
    'BXS_MASTER_KEY',
    4096
);

const security = {
    algorithm: 'aes-256-gcm',

    secrets: masterKey
};

// =================================================
// API
// =================================================

const apiHost = readString(
    process.env.BXS_HOST,
    '0.0.0.0',
    'BXS_HOST',
    255
);

const apiPort = readInteger(
    process.env.BXS_PORT,
    8080,
    'BXS_PORT',
    1,
    65535
);

const api = {
    enabled: true,

    host: apiHost,

    port: apiPort
};

// =================================================
// PROVIDERS
// =================================================

const providers = {
    default: 'local',

    enabled: [
        'local',
        'docker',
        'kubernetes',
        'aws',
        'azure',
        'gcp',
        'ssh'
    ]
};

const validProviderName = /^[a-zA-Z0-9_-]{1,64}$/;

if (!validProviderName.test(providers.default)) {
    throw new Error('Invalid default provider name');
}

if (
    !Array.isArray(providers.enabled) ||
    providers.enabled.length === 0
) {
    throw new Error('At least one provider must be enabled');
}

if (
    providers.enabled.some(
        name =>
            typeof name !== 'string' ||
            !validProviderName.test(name)
    )
) {
    throw new Error('Invalid provider name in providers.enabled');
}

if (new Set(providers.enabled).size !== providers.enabled.length) {
    throw new Error('Duplicate providers are not allowed');
}

if (!providers.enabled.includes(providers.default)) {
    throw new Error(
        'Default provider must be included in providers.enabled'
    );
}

// =================================================
// ENVIRONMENTS
// =================================================

const environments = {
    local: {
        debug: true
    },

    development: {
        debug: true
    },

    testing: {
        debug: true
    },

    staging: {
        debug: false
    },

    production: {
        debug: false
    },

    mainnet: {
        debug: false
    }
};

// =================================================
// FINAL CONFIGURATION
// =================================================

const config = {
    version: '4.2.0',

    application: 'BXS Network',

    environment,

    debug,

    paths,

    deployment,

    build,

    registry,

    health,

    backup,

    security,

    api,

    providers,

    environments
};

// =================================================
// FINAL VALIDATION
// =================================================

function validateConfig(value) {
    if (!value || typeof value !== 'object') {
        throw new TypeError('Configuration must be an object');
    }

    if (!supportedEnvironments.includes(value.environment)) {
        throw new Error('Invalid configuration environment');
    }

    if (
        !value.providers.enabled.includes(
            value.providers.default
        )
    ) {
        throw new Error('Default provider is not enabled');
    }

    if (
        value.api.port < 1 ||
        value.api.port > 65535
    ) {
        throw new RangeError('Invalid API port');
    }

    if (
        value.deployment.timeout <= 0 ||
        value.health.interval <= 0 ||
        value.health.timeout <= 0
    ) {
        throw new RangeError('Invalid timeout configuration');
    }

    for (const [name, directory] of Object.entries(value.paths)) {
        if (
            typeof directory !== 'string' ||
            !path.isAbsolute(directory)
        ) {
            throw new Error(`Invalid absolute path: ${name}`);
        }
    }

    return true;
}

validateConfig(config);

module.exports = config;
