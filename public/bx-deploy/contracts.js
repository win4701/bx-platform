
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY CONTRACTS MANAGER
Version: 4.2.0
====================================================

Features:
- Fail-closed contract deployment
- BXS smart contract address prefix validation (xb)
- Real provider verification only
- Explicit on-chain upgrade requirement
- Persistent registry recovery
- Serialized registry mutations
- Safe cloned getters
- Metadata and bytecode validation
- Rollback on persistence failure
- Deployment and verification statistics

IMPORTANT:
- Registry removal is NOT on-chain destruction.
- Address prefix alone does NOT prove contract validity.
- Provider operations must implement real network behavior.
====================================================
*/

const crypto = require('crypto');

class Contracts {
    constructor(options = {}) {
        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.providers = options.providers || null;
        this.config = options.config || {};

        this.contracts = new Map();

        this.initialized = false;
        this.destroyed = false;
        this.initializing = null;
        this.mutationQueue = Promise.resolve();

        this.maxContracts = this._positiveInteger(
            options.maxContracts ?? 10000,
            'maxContracts'
        );

        this.maxBytecodeLength = this._positiveInteger(
            options.maxBytecodeLength ?? 10 * 1024 * 1024,
            'maxBytecodeLength'
        );

        this.metrics = {
            deployed: 0,
            upgraded: 0,
            verified: 0,
            removed: 0,
            failed: 0
        };

        this.lastError = null;
        this.lastUpdated = null;
    }

    // ==========================================
    // VALIDATION
    // ==========================================

    _positiveInteger(value, name) {
        if (
            !Number.isSafeInteger(value) ||
            value <= 0
        ) {
            throw new TypeError(
                `${name} must be a positive safe integer`
            );
        }

        return value;
    }

    _assertAvailable() {
        if (this.destroyed) {
            throw new Error(
                'Contracts manager has been destroyed'
            );
        }
    }

    _requiredString(value, name, maxLength = 256) {
        if (
            typeof value !== 'string' ||
            value.trim().length === 0 ||
            value.length > maxLength
        ) {
            throw new TypeError(
                `Invalid ${name}`
            );
        }

        return value.trim();
    }

    _optionalString(value, name, maxLength = 256) {
        if (value === null || value === undefined) {
            return null;
        }

        return this._requiredString(
            value,
            name,
            maxLength
        );
    }

    _validateAddress(address) {
        if (address === null || address === undefined) {
            return null;
        }

        const value = this._requiredString(
            address,
            'contract address',
            256
        );

        if (!value.startsWith('xb')) {
            throw new Error(
                'Smart contract address must start with "xb"'
            );
        }

        return value;
    }

    _validateBytecode(bytecode) {
        if (bytecode === null || bytecode === undefined) {
            return null;
        }

        if (typeof bytecode !== 'string') {
            throw new TypeError(
                'Contract bytecode must be a string'
            );
        }

        if (bytecode.length > this.maxBytecodeLength) {
            throw new RangeError(
                'Contract bytecode exceeds configured size limit'
            );
        }

        return bytecode;
    }

    _validateVersion(version) {
        return this._requiredString(
            version,
            'contract version',
            64
        );
    }

    _validateMetadata(metadata) {
        if (
            metadata === null ||
            metadata === undefined
        ) {
            return {};
        }

        if (
            typeof metadata !== 'object' ||
            Array.isArray(metadata)
        ) {
            throw new TypeError(
                'Contract metadata must be an object'
            );
        }

        const serialized = JSON.stringify(metadata);

        if (serialized === undefined) {
            throw new TypeError(
                'Contract metadata is not serializable'
            );
        }

        if (serialized.length > 256 * 1024) {
            throw new RangeError(
                'Contract metadata exceeds size limit'
            );
        }

        return JSON.parse(serialized);
    }

    _validateABI(abi) {
        if (abi === undefined || abi === null) {
            return [];
        }

        if (!Array.isArray(abi)) {
            throw new TypeError(
                'Contract ABI must be an array'
            );
        }

        if (abi.length > 10000) {
            throw new RangeError(
                'Contract ABI contains too many entries'
            );
        }

        const serialized = JSON.stringify(abi);

        if (serialized === undefined) {
            throw new TypeError(
                'Contract ABI is not serializable'
            );
        }

        if (serialized.length > 1024 * 1024) {
            throw new RangeError(
                'Contract ABI exceeds size limit'
            );
        }

        return JSON.parse(serialized);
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

    _normalizeProviderName(provider) {
        return this._requiredString(
            provider,
            'provider name',
            128
        );
    }

    _normalizeNetwork(network) {
        return this._requiredString(
            network,
            'network',
            128
        );
    }

    _getProvider(name) {
        if (!this.providers) {
            throw new Error(
                'Contract provider registry is not configured'
            );
        }

        let provider = null;

        if (typeof this.providers.get === 'function') {
            provider = this.providers.get(name);
        } else if (
            typeof this.providers === 'object'
        ) {
            provider = this.providers[name];
        }

        if (!provider) {
            throw new Error(
                `Contract provider "${name}" is unavailable`
            );
        }

        return provider;
    }

    _assertProviderMethod(provider, method, providerName) {
        if (typeof provider[method] !== 'function') {
            throw new Error(
                `Provider "${providerName}" does not implement ${method}()`
            );
        }

        return provider[method].bind(provider);
    }

    // ==========================================
    // MUTATION SERIALIZATION
    // ==========================================

    async _withMutationLock(callback) {
        const previous = this.mutationQueue;

        let release;

        this.mutationQueue = new Promise(resolve => {
            release = resolve;
        });

        await previous;

        try {
            this._assertAvailable();
            return await callback();
        } finally {
            release();
        }
    }

    // ==========================================
    // REGISTRY PERSISTENCE
    // ==========================================

    _snapshot() {
        return Array.from(
            this.contracts.values()
        ).map(contract => this._clone(contract));
    }

    async _persist() {
        if (!this.storage) {
            return false;
        }

        const result = await this.storage.set(
            'deploy.contracts',
            this._snapshot()
        );

        if (result === false) {
            throw new Error(
                'Failed to persist contract registry'
            );
        }

        return true;
    }

    async persist() {
        this._assertAvailable();

        return this._persist();
    }

    async warmCache() {
        this._assertAvailable();

        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== 'function') {
            throw new Error(
                'Cache does not implement set()'
            );
        }

        const result = await this.cache.set(
            'deploy.contracts',
            this._snapshot()
        );

        if (result === false) {
            throw new Error(
                'Failed to warm contract cache'
            );
        }

        return true;
    }

    async _persistAndCache() {
        await this._persist();
        await this.warmCache();
    }

    async initialize(options = {}) {
        this._assertAvailable();

        if (this.initialized && !options.force) {
            return this.getInfo();
        }

        if (this.initializing) {
            return this.initializing;
        }

        this.initializing = (async () => {
            if (!this.storage) {
                this.initialized = true;
                return this.getInfo();
            }

            if (typeof this.storage.get !== 'function') {
                throw new Error(
                    'Storage does not implement get()'
                );
            }

            const stored = await this.storage.get(
                'deploy.contracts',
                []
            );

            if (
                stored !== null &&
                stored !== undefined &&
                !Array.isArray(stored)
            ) {
                throw new Error(
                    'Stored contract registry has an invalid format'
                );
            }

            const restored = new Map();

            for (const item of stored || []) {
                const contract = this._normalizeStoredContract(item);

                if (restored.has(contract.id)) {
                    throw new Error(
                        `Duplicate contract ID in storage: ${contract.id}`
                    );
                }

                restored.set(
                    contract.id,
                    contract
                );
            }

            if (restored.size > this.maxContracts) {
                throw new RangeError(
                    'Stored contract registry exceeds maxContracts'
                );
            }

            this.contracts = restored;
            this.initialized = true;
            this.lastUpdated = Date.now();

            await this.warmCache();

            return this.getInfo();
        })();

        try {
            return await this.initializing;
        } catch (error) {
            this.lastError = error.message;
            throw error;
        } finally {
            this.initializing = null;
        }
    }

    _normalizeStoredContract(item) {
        if (
            !item ||
            typeof item !== 'object' ||
            Array.isArray(item)
        ) {
            throw new TypeError(
                'Invalid stored contract record'
            );
        }

        const id = this._requiredString(
            item.id,
            'contract ID',
            128
        );

        const status = this._requiredString(
            item.status,
            'contract status',
            32
        );

        const address = this._validateAddress(
            item.address
        );

        const contract = {
            id,
            name: this._requiredString(
                item.name,
                'contract name',
                128
            ),
            network: this._normalizeNetwork(item.network),
            address,
            bytecode: this._validateBytecode(item.bytecode),
            abi: this._validateABI(item.abi),
            provider: this._normalizeProviderName(item.provider),
            version: this._validateVersion(item.version),
            status,
            metadata: this._validateMetadata(item.metadata),
            deployedAt: item.deployedAt ?? null,
            upgradedAt: item.upgradedAt ?? null,
            verified: item.verified === true,
            verifiedAt: item.verifiedAt ?? null,
            transactionHash: item.transactionHash ?? null,
            blockNumber: item.blockNumber ?? null
        };

        if (
            contract.transactionHash !== null &&
            typeof contract.transactionHash !== 'string'
        ) {
            throw new TypeError(
                'Invalid stored transaction hash'
            );
        }

        return contract;
    }

    // ==========================================
    // DEPLOY
    // ==========================================

    async deploy(data = {}) {
        this._assertAvailable();

        if (
            !data ||
            typeof data !== 'object' ||
            Array.isArray(data)
        ) {
            throw new TypeError(
                'Deployment data must be an object'
            );
        }

        const contract = {
            id: crypto.randomUUID(),
            name: this._requiredString(
                data.name || 'Contract',
                'contract name',
                128
            ),
            network: this._normalizeNetwork(
                data.network || 'local'
            ),
            address: this._validateAddress(data.address),
            bytecode: this._validateBytecode(data.bytecode),
            abi: this._validateABI(data.abi),
            provider: this._normalizeProviderName(
                data.provider || 'local'
            ),
            version: this._validateVersion(
                data.version || '1.0.0'
            ),
            status: 'DEPLOYING',
            metadata: this._validateMetadata(data.metadata),
            deployedAt: null,
            upgradedAt: null,
            verified: false,
            verifiedAt: null,
            transactionHash: null,
            blockNumber: null
        };

        const provider = this._getProvider(
            contract.provider
        );

        const deployContract = this._assertProviderMethod(
            provider,
            'deployContract',
            contract.provider
        );

        try {
            const result = await deployContract(
                this._clone(contract)
            );

            if (
                !result ||
                typeof result !== 'object' ||
                Array.isArray(result) ||
                result.success !== true
            ) {
                throw new Error(
                    'Provider did not confirm successful contract deployment'
                );
            }

            const address = this._validateAddress(
                result.address
            );

            if (!address) {
                throw new Error(
                    'Provider did not return a contract address'
                );
            }

            const deployedAt = Date.now();

            const deployedContract = {
                ...contract,
                ...this._pickDeploymentResult(result),
                id: contract.id,
                name: contract.name,
                network: contract.network,
                provider: contract.provider,
                version: contract.version,
                address,
                status: 'DEPLOYED',
                deployedAt,
                verified: false,
                verifiedAt: null,
                metadata: contract.metadata
            };

            await this._withMutationLock(async () => {
                if (this.contracts.size >= this.maxContracts) {
                    throw new RangeError(
                        'Maximum contract registry capacity reached'
                    );
                }

                this.contracts.set(
                    deployedContract.id,
                    deployedContract
                );

                try {
                    await this._persistAndCache();
                } catch (error) {
                    this.contracts.delete(
                        deployedContract.id
                    );

                    throw error;
                }

                this.metrics.deployed++;
                this.lastUpdated = Date.now();
                this.lastError = null;
            });

            return this._clone(deployedContract);
        } catch (error) {
            this.metrics.failed++;
            this.lastError = error.message;
            throw error;
        }
    }

    _pickDeploymentResult(result) {
        const allowed = [
            'transactionHash',
            'blockNumber',
            'gasUsed',
            'deployer',
            'chainId'
        ];

        const output = {};

        for (const key of allowed) {
            if (result[key] !== undefined) {
                output[key] = this._clone(result[key]);
            }
        }

        return output;
    }

    // ==========================================
    // UPGRADE
    // ==========================================

    async upgrade(id, changes = {}) {
        this._assertAvailable();

        const contractId = this._requiredString(
            id,
            'contract ID',
            128
        );

        if (
            !changes ||
            typeof changes !== 'object' ||
            Array.isArray(changes)
        ) {
            throw new TypeError(
                'Upgrade changes must be an object'
            );
        }

        const current = this.contracts.get(contractId);

        if (!current) {
            return null;
        }

        const provider = this._getProvider(
            current.provider
        );

        const upgradeContract = this._assertProviderMethod(
            provider,
            'upgradeContract',
            current.provider
        );

        const allowedChanges = {};

        if (changes.bytecode !== undefined) {
            allowedChanges.bytecode = this._validateBytecode(
                changes.bytecode
            );
        }

        if (changes.abi !== undefined) {
            allowedChanges.abi = this._validateABI(
                changes.abi
            );
        }

        if (changes.version !== undefined) {
            allowedChanges.version = this._validateVersion(
                changes.version
            );
        }

        if (changes.metadata !== undefined) {
            allowedChanges.metadata = this._validateMetadata(
                changes.metadata
            );
        }

        if (Object.keys(allowedChanges).length === 0) {
            throw new Error(
                'No valid upgrade changes were provided'
            );
        }

        const result = await upgradeContract(
            this._clone(current),
            this._clone(allowedChanges)
        );

        if (
            !result ||
            typeof result !== 'object' ||
            result.success !== true
        ) {
            throw new Error(
                'Provider did not confirm successful contract upgrade'
            );
        }

        return this._withMutationLock(async () => {
            const latest = this.contracts.get(contractId);

            if (!latest) {
                throw new Error(
                    'Contract was removed during upgrade'
                );
            }

            const previous = this._clone(latest);

            const updated = {
                ...latest,
                ...allowedChanges,
                upgradedAt: Date.now(),
                verified: false,
                verifiedAt: null
            };

            if (result.transactionHash !== undefined) {
                if (typeof result.transactionHash !== 'string') {
                    throw new TypeError(
                        'Invalid upgrade transaction hash'
                    );
                }

                updated.transactionHash = result.transactionHash;
            }

            if (result.blockNumber !== undefined) {
                updated.blockNumber = result.blockNumber;
            }

            this.contracts.set(contractId, updated);

            try {
                await this._persistAndCache();
            } catch (error) {
                this.contracts.set(contractId, previous);
                throw error;
            }

            this.metrics.upgraded++;
            this.lastUpdated = Date.now();

            return this._clone(updated);
        });
    }

    // ==========================================
    // VERIFY
    // ==========================================

    async verify(id) {
        this._assertAvailable();

        const contractId = this._requiredString(
            id,
            'contract ID',
            128
        );

        const contract = this.contracts.get(contractId);

        if (!contract) {
            return false;
        }

        const provider = this._getProvider(
            contract.provider
        );

        const verifyContract = this._assertProviderMethod(
            provider,
            'verifyContract',
            contract.provider
        );

        const result = await verifyContract(
            this._clone(contract)
        );

        if (result !== true) {
            return false;
        }

        return this._withMutationLock(async () => {
            const latest = this.contracts.get(contractId);

            if (!latest) {
                return false;
            }

            const previous = this._clone(latest);

            latest.verified = true;
            latest.verifiedAt = Date.now();

            this.contracts.set(contractId, latest);

            try {
                await this._persistAndCache();
            } catch (error) {
                this.contracts.set(contractId, previous);
                throw error;
            }

            this.metrics.verified++;
            this.lastUpdated = Date.now();

            return true;
        });
    }

    // ==========================================
    // REMOVE FROM LOCAL REGISTRY
    // ==========================================

    async remove(id) {
        this._assertAvailable();

        const contractId = this._requiredString(
            id,
            'contract ID',
            128
        );

        return this._withMutationLock(async () => {
            const contract = this.contracts.get(contractId);

            if (!contract) {
                return false;
            }

            this.contracts.delete(contractId);

            try {
                await this._persistAndCache();
            } catch (error) {
                this.contracts.set(contractId, contract);
                throw error;
            }

            this.metrics.removed++;
            this.lastUpdated = Date.now();

            return true;
        });
    }

    // ==========================================
    // GET
    // ==========================================

    get(id) {
        const contract = this.contracts.get(id);

        return contract
            ? this._clone(contract)
            : null;
    }

    // ==========================================
    // EXISTS
    // ==========================================

    exists(id) {
        return this.contracts.has(id);
    }

    // ==========================================
    // LIST
    // ==========================================

    list(options = {}) {
        let contracts = this._snapshot();

        if (options.network) {
            contracts = contracts.filter(
                item => item.network === options.network
            );
        }

        if (options.provider) {
            contracts = contracts.filter(
                item => item.provider === options.provider
            );
        }

        if (options.verified !== undefined) {
            contracts = contracts.filter(
                item => item.verified === (options.verified === true)
            );
        }

        if (options.status) {
            contracts = contracts.filter(
                item => item.status === options.status
            );
        }

        if (options.limit !== undefined) {
            const limit = this._positiveInteger(
                options.limit,
                'limit'
            );

            contracts = contracts.slice(0, limit);
        }

        return contracts;
    }

    // ==========================================
    // VERIFIED CONTRACTS
    // ==========================================

    verified() {
        return this.list({
            verified: true
        });
    }

    // ==========================================
    // SEARCH
    // ==========================================

    search(keyword) {
        const query = String(keyword ?? '')
            .trim()
            .toLowerCase();

        if (!query) {
            return [];
        }

        return this.list().filter(contract => {
            return [
                contract.name,
                contract.network,
                contract.version,
                contract.address,
                contract.provider,
                contract.id
            ].some(value =>
                typeof value === 'string' &&
                value.toLowerCase().includes(query)
            );
        });
    }

    // ==========================================
    // STATISTICS
    // ==========================================

    statistics() {
        const records = this.list();

        return {
            total: records.length,

            deployed: records.filter(
                item => item.status === 'DEPLOYED'
            ).length,

            verified: records.filter(
                item => item.verified === true
            ).length,

            unverified: records.filter(
                item => item.verified !== true
            ).length,

            deploying: records.filter(
                item => item.status === 'DEPLOYING'
            ).length,

            upgraded: this.metrics.upgraded,
            removed: this.metrics.removed,
            failed: this.metrics.failed
        };
    }

    // ==========================================
    // HEALTH
    // ==========================================

    health() {
        return {
            online: !this.destroyed,
            initialized: this.initialized,
            service: 'deploy-contracts',
            contracts: this.contracts.size,
            statistics: this.statistics(),
            lastUpdated: this.lastUpdated,
            lastError: this.lastError,
            timestamp: Date.now()
        };
    }

    // ==========================================
    // INFORMATION
    // ==========================================

    getInfo() {
        return {
            version: '4.2.0',
            initialized: this.initialized,
            destroyed: this.destroyed,
            totalContracts: this.contracts.size,
            maxContracts: this.maxContracts,
            statistics: this.statistics(),
            lastUpdated: this.lastUpdated
        };
    }

    // ==========================================
    // RESET
    // ==========================================

    async reset(options = {}) {
        this._assertAvailable();

        if (options.confirm !== true) {
            throw new Error(
                'Reset requires { confirm: true }'
            );
        }

        return this._withMutationLock(async () => {
            const previous = this.contracts;
            this.contracts = new Map();

            try {
                await this._persistAndCache();
            } catch (error) {
                this.contracts = previous;
                throw error;
            }

            this.metrics = {
                deployed: 0,
                upgraded: 0,
                verified: 0,
                removed: 0,
                failed: 0
            };

            this.lastUpdated = Date.now();
            this.lastError = null;

            return true;
        });
    }

    // ==========================================
    // DESTROY
    // ==========================================

    async destroy() {
        if (this.destroyed) {
            return true;
        }

        await this.mutationQueue;

        this.destroyed = true;
        this.initialized = false;

        return true;
    }
}

module.exports = Contracts;
