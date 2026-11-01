
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY PROVIDERS REGISTRY
Version: 4.2.0
====================================================

المسؤوليات:
- تسجيل وإدارة المزودات الحية.
- حفظ metadata فقط، وليس كائنات الاتصال الحية.
- استعادة المزودات باستخدام factories صريحة.
- دعم المزود الافتراضي.
- التحقق من واجهة المزود الأساسية.
- حماية تعديلات السجل عند فشل persistence.

مهم:
- لا يمكن استعادة instance حي من أسماء المزودات وحدها.
- يجب توفير factory لكل مزود مطلوب استعادته.
====================================================
*/

class ProviderRegistry {

    constructor(options = {}) {

        this.storage = options.storage || null;
        this.cache = options.cache || null;

        this.providers = new Map();
        this.factories = new Map();

        this.defaultProvider =
            options.defaultProvider || 'local';

        this.storageKey =
            options.storageKey || 'deploy.providers';

        this.initialized = false;
        this.destroyed = false;

        this.locks = new Map();

        this.metrics = {
            registered: 0,
            removed: 0,
            resolved: 0,
            restored: 0,
            failed: 0
        };

        this.requiredMethods =
            Array.isArray(options.requiredMethods)
                ? [...options.requiredMethods]
                : ['health'];

        this.providerOptions =
            options.providerOptions || {};

        if (
            options.factories &&
            typeof options.factories === 'object'
        ) {
            for (const [name, factory] of
                Object.entries(options.factories)) {

                this.registerFactory(name, factory);
            }
        }
    }

    // ================================================
    // INTERNAL
    // ================================================

    _assertActive() {

        if (this.destroyed) {
            throw new Error('PROVIDER_REGISTRY_DESTROYED');
        }
    }

    _validateName(name) {

        if (
            typeof name !== 'string' ||
            !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name)
        ) {
            throw new Error('INVALID_PROVIDER_NAME');
        }

        return name;
    }

    _validateProvider(provider) {

        if (
            !provider ||
            typeof provider !== 'object'
        ) {
            throw new Error('INVALID_PROVIDER_INSTANCE');
        }

        for (const method of this.requiredMethods) {

            if (
                typeof method !== 'string' ||
                typeof provider[method] !== 'function'
            ) {
                throw new Error(
                    `PROVIDER_METHOD_REQUIRED: ${method}`
                );
            }
        }

        return true;
    }

    _metadata() {

        return {
            version: 1,
            defaultProvider: this.defaultProvider,
            providers: Array.from(
                this.providers.entries()
            ).map(([name, provider]) => ({
                name,
                className:
                    provider?.constructor?.name || 'Unknown',
                registeredAt:
                    this.providerMetadata?.get(name)?.registeredAt ||
                    Date.now()
            }))
        };
    }

    async _persist() {

        if (!this.storage) {
            return false;
        }

        await this.storage.set(
            this.storageKey,
            this._metadata()
        );

        return true;
    }

    async _warmCache() {

        if (!this.cache) {
            return false;
        }

        await this.cache.set(
            this.storageKey,
            this._metadata()
        );

        return true;
    }

    async _withLock(key, operation) {

        const previous =
            this.locks.get(key) || Promise.resolve();

        let release;

        const current = new Promise(resolve => {
            release = resolve;
        });

        this.locks.set(key, current);

        await previous;

        try {
            this._assertActive();
            return await operation();
        } finally {

            release();

            if (this.locks.get(key) === current) {
                this.locks.delete(key);
            }
        }
    }

    // ================================================
    // FACTORIES
    // ================================================

    registerFactory(name, factory) {

        this._assertActive();

        name = this._validateName(name);

        if (typeof factory !== 'function') {
            throw new Error('INVALID_PROVIDER_FACTORY');
        }

        this.factories.set(name, factory);

        return true;
    }

    unregisterFactory(name) {

        this._assertActive();

        name = this._validateName(name);

        return this.factories.delete(name);
    }

    hasFactory(name) {

        return this.factories.has(name);
    }

    async createFromFactory(name, options = {}) {

        this._assertActive();

        name = this._validateName(name);

        const factory = this.factories.get(name);

        if (!factory) {
            throw new Error(
                `PROVIDER_FACTORY_NOT_FOUND: ${name}`
            );
        }

        const instance = await factory({
            ...this.providerOptions,
            ...options,
            name
        });

        this._validateProvider(instance);

        return instance;
    }

    // ================================================
    // REGISTER
    // ================================================

    async register(name, provider, options = {}) {

        this._assertActive();

        name = this._validateName(name);
        this._validateProvider(provider);

        return this._withLock('registry', async () => {

            const previousProvider =
                this.providers.get(name);

            const previousMetadata =
                this.providerMetadata?.get(name);

            const previousDefault =
                this.defaultProvider;

            if (!this.providerMetadata) {
                this.providerMetadata = new Map();
            }

            this.providers.set(name, provider);

            this.providerMetadata.set(name, {
                registeredAt:
                    previousMetadata?.registeredAt || Date.now(),
                updatedAt: Date.now()
            });

            if (options.makeDefault === true) {
                this.defaultProvider = name;
            }

            try {

                await this._persist();
                await this._warmCache();

                if (!previousProvider) {
                    this.metrics.registered++;
                }

                return provider;

            } catch (error) {

                if (previousProvider) {
                    this.providers.set(name, previousProvider);
                } else {
                    this.providers.delete(name);
                }

                if (previousMetadata) {
                    this.providerMetadata.set(
                        name,
                        previousMetadata
                    );
                } else {
                    this.providerMetadata.delete(name);
                }

                this.defaultProvider = previousDefault;

                this.metrics.failed++;

                throw error;
            }
        });
    }

    // ================================================
    // UNREGISTER
    // ================================================

    async unregister(name, options = {}) {

        this._assertActive();

        name = this._validateName(name);

        return this._withLock('registry', async () => {

            if (!this.providers.has(name)) {
                return false;
            }

            if (
                name === this.defaultProvider &&
                options.allowDefaultRemoval !== true
            ) {
                throw new Error(
                    'CANNOT_REMOVE_DEFAULT_PROVIDER'
                );
            }

            const previousProvider =
                this.providers.get(name);

            const previousMetadata =
                this.providerMetadata?.get(name);

            const previousDefault =
                this.defaultProvider;

            this.providers.delete(name);
            this.providerMetadata?.delete(name);

            if (options.makeDefault === true) {

                const next = this.providers.keys().next();

                this.defaultProvider =
                    next.done ? null : next.value;
            }

            try {

                await this._persist();
                await this._warmCache();

                this.metrics.removed++;

                return true;

            } catch (error) {

                this.providers.set(name, previousProvider);

                if (previousMetadata) {
                    this.providerMetadata.set(
                        name,
                        previousMetadata
                    );
                }

                this.defaultProvider = previousDefault;

                this.metrics.failed++;

                throw error;
            }
        });
    }

    // ================================================
    // GET
    // ================================================

    get(name) {

        this._assertActive();

        this.metrics.resolved++;

        if (name === undefined || name === null) {

            if (!this.defaultProvider) {
                return null;
            }

            return this.providers.get(
                this.defaultProvider
            ) || null;
        }

        name = this._validateName(name);

        // لا نستبدل المزود المطلوب بالافتراضي بصمت.
        return this.providers.get(name) || null;
    }

    require(name) {

        const provider = this.get(name);

        if (!provider) {
            throw new Error(
                `PROVIDER_NOT_REGISTERED: ${name || this.defaultProvider}`
            );
        }

        return provider;
    }

    default() {

        return this.get();
    }

    // ================================================
    // DEFAULT
    // ================================================

    async setDefault(name) {

        this._assertActive();

        name = this._validateName(name);

        return this._withLock('registry', async () => {

            if (!this.providers.has(name)) {
                return false;
            }

            const previous = this.defaultProvider;

            this.defaultProvider = name;

            try {

                await this._persist();
                await this._warmCache();

                return true;

            } catch (error) {

                this.defaultProvider = previous;
                this.metrics.failed++;

                throw error;
            }
        });
    }

    // ================================================
    // EXISTS / LIST / DETAILS
    // ================================================

    exists(name) {

        return this.providers.has(name);
    }

    list() {

        return Array.from(
            this.providers.keys()
        );
    }

    details() {

        return Array.from(
            this.providers.entries()
        ).map(([name, provider]) => ({

            name,

            class:
                provider?.constructor?.name || 'Unknown',

            isDefault:
                name === this.defaultProvider,

            registeredAt:
                this.providerMetadata?.get(name)?.registeredAt ||
                null

        }));
    }

    search(keyword) {

        const value = String(keyword || '')
            .trim()
            .toLowerCase();

        if (!value) {
            return this.list();
        }

        return this.list().filter(name =>
            name.toLowerCase().includes(value)
        );
    }

    // ================================================
    // INITIALIZE / RESTORE
    // ================================================

    async initialize(options = {}) {

        this._assertActive();

        return this._withLock('initialize', async () => {

            if (this.initialized && options.force !== true) {
                return this.list();
            }

            if (!this.providerMetadata) {
                this.providerMetadata = new Map();
            }

            if (!this.storage) {

                this.initialized = true;

                if (
                    this.defaultProvider &&
                    !this.providers.has(this.defaultProvider)
                ) {
                    this.defaultProvider = null;
                }

                return this.list();
            }

            const saved = await this.storage.get(
                this.storageKey
            );

            if (!saved) {

                this.initialized = true;

                return this.list();
            }

            if (
                typeof saved !== 'object' ||
                saved.version !== 1 ||
                !Array.isArray(saved.providers)
            ) {
                throw new Error('INVALID_PROVIDER_REGISTRY_DATA');
            }

            const restored = new Map();
            const metadata = new Map();

            for (const item of saved.providers) {

                if (
                    !item ||
                    typeof item !== 'object' ||
                    typeof item.name !== 'string'
                ) {
                    throw new Error('INVALID_PROVIDER_METADATA');
                }

                const name = this._validateName(item.name);

                // نحتفظ بالـinstance الحالي إن كان مسجلًا.
                let instance = this.providers.get(name);

                // وإلا نحتاج factory صريحة.
                if (!instance && this.factories.has(name)) {

                    instance = await this.createFromFactory(
                        name,
                        options.providerOptions?.[name] || {}
                    );

                    if (typeof instance.initialize === 'function') {
                        await instance.initialize();
                    }

                    this.metrics.restored++;
                }

                // لا نستعيد اسمًا بلا factory على أنه مزود فعال.
                if (!instance) {
                    continue;
                }

                this._validateProvider(instance);

                restored.set(name, instance);

                metadata.set(name, {
                    registeredAt:
                        Number.isFinite(item.registeredAt)
                            ? item.registeredAt
                            : Date.now(),

                    updatedAt: Date.now()
                });
            }

            const previousProviders = this.providers;
            const previousMetadata = this.providerMetadata;
            const previousDefault = this.defaultProvider;

            this.providers = restored;
            this.providerMetadata = metadata;

            this.defaultProvider =
                restored.has(saved.defaultProvider)
                    ? saved.defaultProvider
                    : (restored.keys().next().value || null);

            try {

                await this._warmCache();

                this.initialized = true;

                return this.list();

            } catch (error) {

                this.providers = previousProviders;
                this.providerMetadata = previousMetadata;
                this.defaultProvider = previousDefault;

                this.metrics.failed++;

                throw error;
            }
        });
    }

    // ================================================
    // LOAD DEFAULT PROVIDERS
    // ================================================

    registerDefaultFactories() {

        this._assertActive();

        const definitions = {
            local: './local',
            docker: './docker',
            kubernetes: './kubernetes',
            aws: './aws',
            azure: './azure',
            gcp: './gcp',
            ssh: './ssh'
        };

        for (const [name, modulePath] of
            Object.entries(definitions)) {

            if (this.factories.has(name)) {
                continue;
            }

            this.registerFactory(name, async options => {

                // تحميل كسول: لا يتم require إلا عند الحاجة.
                const Provider = require(modulePath);

                return new Provider(options);
            });
        }

        return Array.from(this.factories.keys());
    }

    async loadDefaults(options = {}) {

        this._assertActive();

        this.registerDefaultFactories();

        const names = options.names || [
            'local',
            'docker',
            'kubernetes',
            'aws',
            'azure',
            'gcp',
            'ssh'
        ];

        const loaded = [];

        for (const name of names) {

            const provider = await this.createFromFactory(
                name,
                options.providerOptions?.[name] || {}
            );

            if (typeof provider.initialize === 'function') {
                await provider.initialize();
            }

            await this.register(name, provider, {
                makeDefault:
                    name === this.defaultProvider
            });

            loaded.push(name);
        }

        return loaded;
    }

    // ================================================
    // STATISTICS
    // ================================================

    statistics() {

        return {

            total: this.providers.size,

            factories: this.factories.size,

            default: this.defaultProvider,

            registered: this.metrics.registered,

            removed: this.metrics.removed,

            resolved: this.metrics.resolved,

            restored: this.metrics.restored,

            failed: this.metrics.failed

        };
    }

    // ================================================
    // HEALTH
    // ================================================

    async health() {

        this._assertActive();

        const results = [];

        for (const [name, provider] of
            this.providers.entries()) {

            let status;

            try {

                if (typeof provider.health !== 'function') {
                    throw new Error('HEALTH_METHOD_NOT_IMPLEMENTED');
                }

                status = await provider.health();

                results.push({
                    name,
                    online: status?.online === true,
                    healthy: status?.healthy === true
                });

            } catch (error) {

                results.push({
                    name,
                    online: false,
                    healthy: false,
                    error: error.message
                });
            }
        }

        const healthy =
            results.length > 0 &&
            results.every(item =>
                item.online && item.healthy
            );

        return {

            online: !this.destroyed,

            healthy,

            service: 'deploy-provider-registry',

            providers: this.providers.size,

            default: this.defaultProvider,

            results,

            statistics: this.statistics(),

            timestamp: Date.now()

        };
    }

    // ================================================
    // DESTROY
    // ================================================

    async destroy(options = {}) {

        if (this.destroyed) {
            return true;
        }

        if (options.destroyProviders === true) {

            const uniqueProviders = new Set(
                this.providers.values()
            );

            for (const provider of uniqueProviders) {

                if (typeof provider.destroy === 'function') {
                    await provider.destroy();
                }
            }
        }

        this.providers.clear();
        this.factories.clear();
        this.providerMetadata?.clear();

        this.defaultProvider = null;
        this.initialized = false;
        this.destroyed = true;

        return true;
    }
}

module.exports = ProviderRegistry;
