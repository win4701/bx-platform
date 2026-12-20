
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY HEALTH MANAGER
Version: 4.2.0
====================================================

Responsibilities:
- Execute real provider health checks.
- Fail closed when provider/check is unavailable.
- Enforce per-check timeout.
- Keep bounded health reports and warnings.
- Restore reports from persistent storage.
- Return defensive copies.

Provider contract:
health(context) -> {
    online: boolean,
    healthy: boolean,
    latency?: number,
    details?: object
}

A provider must explicitly return online and healthy booleans.
This manager does not assume that a missing provider is healthy.
*/

const crypto = require('crypto');

const REPORTS_KEY = 'deploy.health';
const WARNINGS_KEY = 'deploy.health.warnings';

const VALID_STATUSES = new Set([
    'CHECKING',
    'HEALTHY',
    'UNHEALTHY',
    'FAILED',
    'TIMEOUT'
]);

class HealthError extends Error {
    constructor(message, code = 'HEALTH_ERROR', options = {}) {
        super(message);
        this.name = 'HealthError';
        this.code = code;

        if (options.cause) {
            this.cause = options.cause;
        }
    }
}

class Health {
    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.registry = options.registry || null;
        this.providers = options.providers || null;
        this.config = options.config || {};

        this.checks = new Map();
        this.warnings = [];

        this.maxReports = this._positiveInteger(
            options.maxReports ?? 2000,
            'maxReports'
        );

        this.maxWarnings = this._positiveInteger(
            options.maxWarnings ?? 1000,
            'maxWarnings'
        );

        this.checkTimeout = this._positiveInteger(
            options.checkTimeout ?? 10000,
            'checkTimeout'
        );

        this.maxTargetLength = this._positiveInteger(
            options.maxTargetLength ?? 256,
            'maxTargetLength'
        );

        this.metrics = {
            checks: 0,
            healthy: 0,
            unhealthy: 0,
            warnings: 0,
            failed: 0,
            timeouts: 0
        };

        this.listeners = new Set();
        this.persistQueue = Promise.resolve();
        this.activeChecks = new Map();

        this.initialized = false;
        this.destroyed = false;
    }

    // =================================================
    // VALIDATION
    // =================================================

    _positiveInteger(value, name) {
        if (!Number.isSafeInteger(value) || value <= 0) {
            throw new HealthError(
                `${name} must be a positive safe integer`,
                'INVALID_CONFIGURATION'
            );
        }

        return value;
    }

    _assertAvailable() {
        if (this.destroyed) {
            throw new HealthError(
                'Health manager has been destroyed',
                'MANAGER_DESTROYED'
            );
        }
    }

    _validateString(value, field) {
        if (
            typeof value !== 'string' ||
            value.trim().length === 0 ||
            value.trim().length > this.maxTargetLength ||
            /[\u0000-\u001F\u007F]/.test(value)
        ) {
            throw new HealthError(
                `Invalid ${field}`,
                'INVALID_INPUT'
            );
        }

        return value.trim();
    }

    _clone(value) {
        if (value === undefined) {
            return undefined;
        }

        if (typeof structuredClone === 'function') {
            return structuredClone(value);
        }

        return JSON.parse(JSON.stringify(value));
    }

    _safeError(error) {
        return String(error?.message || error || 'Unknown error')
            .slice(0, 1000);
    }

    _normalizeCheckInput(data = {}) {
        if (
            data === null ||
            typeof data !== 'object' ||
            Array.isArray(data)
        ) {
            throw new HealthError(
                'Health check input must be an object',
                'INVALID_INPUT'
            );
        }

        const target = this._validateString(
            data.target ?? 'unknown',
            'target'
        );

        const provider = this._validateString(
            data.provider ?? 'local',
            'provider'
        );

        const timeout = data.timeout === undefined
            ? this.checkTimeout
            : this._positiveInteger(data.timeout, 'timeout');

        const context = {
            ...this._clone(data),
            target,
            provider
        };

        delete context.timeout;

        return {
            target,
            provider,
            timeout,
            context
        };
    }

    _validateResult(result) {
        if (
            !result ||
            typeof result !== 'object' ||
            Array.isArray(result)
        ) {
            throw new HealthError(
                'Provider returned an invalid health result',
                'INVALID_PROVIDER_RESULT'
            );
        }

        if (
            typeof result.online !== 'boolean' ||
            typeof result.healthy !== 'boolean'
        ) {
            throw new HealthError(
                'Provider must explicitly return online and healthy booleans',
                'INVALID_PROVIDER_RESULT'
            );
        }

        let latency = null;

        if (result.latency !== undefined) {
            if (
                typeof result.latency !== 'number' ||
                !Number.isFinite(result.latency) ||
                result.latency < 0
            ) {
                throw new HealthError(
                    'Provider returned invalid latency',
                    'INVALID_PROVIDER_RESULT'
                );
            }

            latency = result.latency;
        }

        let details = {};

        if (result.details !== undefined) {
            if (
                result.details === null ||
                typeof result.details !== 'object' ||
                Array.isArray(result.details)
            ) {
                throw new HealthError(
                    'Provider details must be an object',
                    'INVALID_PROVIDER_RESULT'
                );
            }

            details = this._clone(result.details);
        }

        return {
            online: result.online,
            healthy: result.online && result.healthy,
            latency,
            details
        };
    }

    // =================================================
    // PROVIDERS
    // =================================================

    _getProvider(name) {
        let provider = null;

        if (typeof this.providers?.get === 'function') {
            provider = this.providers.get(name);
        } else if (
            this.providers &&
            typeof this.providers === 'object'
        ) {
            provider = this.providers[name] || null;
        }

        if (!provider || typeof provider !== 'object') {
            throw new HealthError(
                `Provider "${name}" is not registered`,
                'PROVIDER_NOT_FOUND'
            );
        }

        if (typeof provider.health !== 'function') {
            throw new HealthError(
                `Provider "${name}" does not implement health()`,
                'PROVIDER_METHOD_UNAVAILABLE'
            );
        }

        return provider;
    }

    // =================================================
    // EVENTS
    // =================================================

    on(listener) {
        if (typeof listener !== 'function') {
            throw new HealthError(
                'Listener must be a function',
                'INVALID_LISTENER'
            );
        }

        this.listeners.add(listener);

        return () => this.off(listener);
    }

    off(listener) {
        return this.listeners.delete(listener);
    }

    _emit(event, payload = {}) {
        const message = Object.freeze({
            event,
            payload: this._clone(payload),
            timestamp: Date.now()
        });

        for (const listener of this.listeners) {
            try {
                const result = listener(message);

                if (result && typeof result.then === 'function') {
                    result.catch(() => {});
                }
            } catch (_) {
                // Listener errors must not interrupt health checks.
            }
        }
    }

    // =================================================
    // TIMEOUT
    // =================================================

    async _withTimeout(operation, timeout, controller) {
        let timer;

        const timeoutPromise = new Promise((_, reject) => {
            timer = setTimeout(() => {
                controller.abort();

                reject(new HealthError(
                    `Health check timed out after ${timeout}ms`,
                    'HEALTH_TIMEOUT'
                ));
            }, timeout);
        });

        try {
            return await Promise.race([
                Promise.resolve().then(operation),
                timeoutPromise
            ]);
        } finally {
            clearTimeout(timer);
        }
    }

    // =================================================
    // REPORT MANAGEMENT
    // =================================================

    _addReport(report) {
        this.checks.set(report.id, report);

        while (this.checks.size > this.maxReports) {
            const oldestId = this.checks.keys().next().value;
            this.checks.delete(oldestId);
        }
    }

    _recalculateMetrics() {
        let healthy = 0;
        let unhealthy = 0;
        let failed = 0;
        let timeouts = 0;

        for (const report of this.checks.values()) {
            if (report.status === 'HEALTHY') {
                healthy++;
            } else if (report.status === 'UNHEALTHY') {
                unhealthy++;
            } else if (report.status === 'TIMEOUT') {
                timeouts++;
                failed++;
            } else if (report.status === 'FAILED') {
                failed++;
            }
        }

        this.metrics.checks = this.checks.size;
        this.metrics.healthy = healthy;
        this.metrics.unhealthy = unhealthy;
        this.metrics.failed = failed;
        this.metrics.timeouts = timeouts;
        this.metrics.warnings = this.warnings.length;
    }

    _normalizeStoredReport(item) {
        if (
            !item ||
            typeof item !== 'object' ||
            Array.isArray(item)
        ) {
            throw new HealthError(
                'Invalid stored health report',
                'INVALID_STORED_DATA'
            );
        }

        if (
            typeof item.id !== 'string' ||
            item.id.length === 0 ||
            typeof item.target !== 'string' ||
            typeof item.provider !== 'string' ||
            !VALID_STATUSES.has(item.status) ||
            !Number.isSafeInteger(item.createdAt) ||
            item.createdAt <= 0
        ) {
            throw new HealthError(
                'Stored health report has invalid fields',
                'INVALID_STORED_DATA'
            );
        }

        return this._clone(item);
    }

    _normalizeStoredWarning(item) {
        if (
            !item ||
            typeof item !== 'object' ||
            typeof item.id !== 'string' ||
            typeof item.message !== 'string' ||
            !Number.isSafeInteger(item.timestamp) ||
            item.timestamp <= 0
        ) {
            throw new HealthError(
                'Invalid stored health warning',
                'INVALID_STORED_DATA'
            );
        }

        return this._clone(item);
    }

    // =================================================
    // CHECK
    // =================================================

    async check(data = {}) {
        this._assertAvailable();

        const input = this._normalizeCheckInput(data);
        const id = crypto.randomUUID();
        const createdAt = Date.now();

        const controller = new AbortController();

        const report = {
            id,
            target: input.target,
            provider: input.provider,
            status: 'CHECKING',
            services: {},
            createdAt,
            finishedAt: null,
            duration: null,
            error: null
        };

        const startedAt = Date.now();

        this.activeChecks.set(id, controller);

        try {
            const provider = this._getProvider(input.provider);

            const result = await this._withTimeout(
                () => provider.health({
                    ...this._clone(input.context),
                    signal: controller.signal
                }),
                input.timeout,
                controller
            );

            report.services = this._validateResult(result);

            report.status = report.services.healthy
                ? 'HEALTHY'
                : 'UNHEALTHY';

        } catch (error) {
            if (
                error?.code === 'HEALTH_TIMEOUT' ||
                controller.signal.aborted
            ) {
                report.status = 'TIMEOUT';
                report.error = this._safeError(error);
            } else {
                report.status = 'FAILED';
                report.error = this._safeError(error);
            }
        } finally {
            report.finishedAt = Date.now();
            report.duration = Math.max(
                0,
                report.finishedAt - startedAt
            );

            this.activeChecks.delete(id);
        }

        this._addReport(report);
        this._recalculateMetrics();

        try {
            await this._persistReports();
        } catch (error) {
            this._emit('persistence:error', {
                reportId: id,
                message: this._safeError(error)
            });
        }

        this._emit('check:completed', report);

        return this._clone(report);
    }

    // =================================================
    // WARNING
    // =================================================

    warning(message, options = {}) {
        this._assertAvailable();

        const warningMessage = this._validateString(
            message,
            'warning message'
        );

        const warning = {
            id: crypto.randomUUID(),
            level: 'WARNING',
            message: warningMessage,
            target: options.target
                ? this._validateString(options.target, 'target')
                : null,
            timestamp: Date.now()
        };

        this.warnings.push(warning);

        while (this.warnings.length > this.maxWarnings) {
            this.warnings.shift();
        }

        this._recalculateMetrics();

        this._persistWarnings().catch(error => {
            this._emit('persistence:error', {
                warningId: warning.id,
                message: this._safeError(error)
            });
        });

        this._emit('warning:created', warning);

        return this._clone(warning);
    }

    // =================================================
    // PERSISTENCE
    // =================================================

    _serializePersistence(callback) {
        const operation = this.persistQueue.then(callback);

        this.persistQueue = operation.catch(() => {});

        return operation;
    }

    async _persistReports() {
        if (!this.storage) {
            return false;
        }

        return this._serializePersistence(async () => {
            await this.storage.set(
                REPORTS_KEY,
                Array.from(
                    this.checks.values(),
                    report => this._clone(report)
                )
            );

            return true;
        });
    }

    async _persistWarnings() {
        if (!this.storage) {
            return false;
        }

        return this._serializePersistence(async () => {
            await this.storage.set(
                WARNINGS_KEY,
                this._clone(this.warnings)
            );

            return true;
        });
    }

    async persist() {
        this._assertAvailable();

        if (!this.storage) {
            return false;
        }

        await this._persistReports();
        await this._persistWarnings();

        return true;
    }

    async warmCache() {
        this._assertAvailable();

        if (!this.cache) {
            return false;
        }

        await this.cache.set(
            REPORTS_KEY,
            this.list()
        );

        await this.cache.set(
            WARNINGS_KEY,
            this.listWarnings()
        );

        return true;
    }

    async initialize(options = {}) {
        this._assertAvailable();

        if (this.initialized && options.force !== true) {
            return this.statistics();
        }

        const previousChecks = this.checks;
        const previousWarnings = this.warnings;
        const previousInitialized = this.initialized;

        try {
            let storedReports = [];
            let storedWarnings = [];

            if (this.storage) {
                storedReports =
                    await this.storage.get(REPORTS_KEY) ?? [];

                storedWarnings =
                    await this.storage.get(WARNINGS_KEY) ?? [];
            }

            if (
                !Array.isArray(storedReports) ||
                !Array.isArray(storedWarnings)
            ) {
                throw new HealthError(
                    'Stored health data must be arrays',
                    'INVALID_STORED_DATA'
                );
            }

            const restoredChecks = new Map();

            for (const item of storedReports.slice(-this.maxReports)) {
                const report = this._normalizeStoredReport(item);

                if (restoredChecks.has(report.id)) {
                    throw new HealthError(
                        `Duplicate health report ID: ${report.id}`,
                        'DUPLICATE_REPORT'
                    );
                }

                restoredChecks.set(report.id, report);
            }

            const restoredWarnings = storedWarnings
                .slice(-this.maxWarnings)
                .map(item => this._normalizeStoredWarning(item));

            this.checks = restoredChecks;
            this.warnings = restoredWarnings;
            this.initialized = true;

            this._recalculateMetrics();

            await this.warmCache();

            this._emit('initialized', {
                reports: this.checks.size,
                warnings: this.warnings.length
            });

            return this.statistics();
        } catch (error) {
            this.checks = previousChecks;
            this.warnings = previousWarnings;
            this.initialized = previousInitialized;
            this._recalculateMetrics();

            throw error;
        }
    }

    // =================================================
    // SUMMARY / READ OPERATIONS
    // =================================================

    summary() {
        this._recalculateMetrics();

        return {
            total: this.checks.size,
            healthy: this.metrics.healthy,
            unhealthy: this.metrics.unhealthy,
            failed: this.metrics.failed,
            timeouts: this.metrics.timeouts,
            warnings: this.metrics.warnings
        };
    }

    get(id) {
        const report = this.checks.get(id);
        return report ? this._clone(report) : null;
    }

    exists(id) {
        return this.checks.has(id);
    }

    list(options = {}) {
        let reports = Array.from(
            this.checks.values(),
            report => this._clone(report)
        );

        if (options.status) {
            reports = reports.filter(
                report => report.status === options.status
            );
        }

        if (options.target) {
            reports = reports.filter(
                report => report.target === options.target
            );
        }

        if (options.provider) {
            reports = reports.filter(
                report => report.provider === options.provider
            );
        }

        if (Number.isSafeInteger(options.limit) && options.limit >= 0) {
            reports = reports.slice(-options.limit || reports.length);
        }

        return reports;
    }

    healthy() {
        return this.list({ status: 'HEALTHY' });
    }

    unhealthy() {
        return this.list().filter(
            report => report.status !== 'HEALTHY'
        );
    }

    listWarnings(options = {}) {
        let warnings = this._clone(this.warnings);

        if (options.target) {
            warnings = warnings.filter(
                warning => warning.target === options.target
            );
        }

        if (Number.isSafeInteger(options.limit) && options.limit >= 0) {
            warnings = options.limit === 0
                ? []
                : warnings.slice(-options.limit);
        }

        return warnings;
    }

    search(keyword) {
        const query = String(keyword ?? '')
            .trim()
            .toLowerCase();

        if (!query) {
            return this.list();
        }

        return this.list().filter(report =>
            [
                report.target,
                report.provider,
                report.status,
                report.error
            ].some(value =>
                String(value ?? '').toLowerCase().includes(query)
            )
        );
    }

    // =================================================
    // STATISTICS / HEALTH
    // =================================================

    statistics() {
        this._recalculateMetrics();

        return {
            total: this.checks.size,
            checks: this.metrics.checks,
            healthy: this.metrics.healthy,
            unhealthy: this.metrics.unhealthy,
            failed: this.metrics.failed,
            timeouts: this.metrics.timeouts,
            warnings: this.metrics.warnings,
            activeChecks: this.activeChecks.size
        };
    }

    health() {
        const stats = this.statistics();

        return {
            online: !this.destroyed,
            service: 'deploy-health',
            initialized: this.initialized,
            reports: this.checks.size,
            activeChecks: this.activeChecks.size,
            statistics: stats,
            timestamp: Date.now()
        };
    }

    getInfo() {
        return {
            version: '4.2.0',
            initialized: this.initialized,
            destroyed: this.destroyed,
            maxReports: this.maxReports,
            maxWarnings: this.maxWarnings,
            checkTimeout: this.checkTimeout,
            statistics: this.statistics()
        };
    }

    // =================================================
    // RESET / DESTROY
    // =================================================

    async reset(options = {}) {
        this._assertAvailable();

        if (options.confirm !== true) {
            throw new HealthError(
                'reset requires { confirm: true }',
                'CONFIRMATION_REQUIRED'
            );
        }

        if (this.activeChecks.size > 0) {
            throw new HealthError(
                'Cannot reset while health checks are active',
                'CHECKS_ACTIVE'
            );
        }

        const previousChecks = this.checks;
        const previousWarnings = this.warnings;

        this.checks = new Map();
        this.warnings = [];

        this._recalculateMetrics();

        try {
            await this.persist();
            await this.warmCache();
        } catch (error) {
            this.checks = previousChecks;
            this.warnings = previousWarnings;
            this._recalculateMetrics();

            throw error;
        }

        this._emit('reset');

        return true;
    }

    async destroy() {
        if (this.destroyed) {
            return true;
        }

        if (this.activeChecks.size > 0) {
            throw new HealthError(
                'Cannot destroy while health checks are active',
                'CHECKS_ACTIVE'
            );
        }

        await this.persistQueue;

        this.listeners.clear();
        this.destroyed = true;

        return true;
    }
}

Health.HealthError = HealthError;
Health.VERSION = '4.2.0';

module.exports = Health;
