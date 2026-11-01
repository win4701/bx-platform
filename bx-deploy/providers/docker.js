
'use strict';

/*
====================================================
BXS NETWORK
DOCKER DEPLOYMENT PROVIDER
Version: 4.2.0
====================================================

Requirements:
- Node.js 18+
- Docker CLI installed
- Docker daemon accessible to the current process

Security:
- Uses execFile (no shell interpolation).
- Does not enable privileged containers.
- Does not fabricate contract deployment results.
- Destructive operations require a known deployment/container.
*/

const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');

const executeFile = promisify(execFile);

class DockerProvider {
    constructor(options = {}) {
        this.version = '4.2.0';
        this.provider = 'docker';

        this.image = options.image || 'bxs:latest';
        this.network = options.network || 'bridgex';

        this.commandTimeout = this._positiveInteger(
            options.commandTimeout,
            30000
        );

        this.maxOutputBytes = this._positiveInteger(
            options.maxOutputBytes,
            2 * 1024 * 1024
        );

        this.dockerBinary = options.dockerBinary || 'docker';

        this.running = new Map();
        this.containerIndex = new Map();
        this.locks = new Map();

        this.destroyed = false;

        this.statisticsData = {
            deployments: 0,
            containers: 0,
            removals: 0,
            backups: 0,
            restores: 0,
            migrations: 0,
            verifications: 0,
            failures: 0
        };
    }

    // =================================================
    // VALIDATION
    // =================================================

    _positiveInteger(value, fallback) {
        return Number.isSafeInteger(value) && value > 0
            ? value
            : fallback;
    }

    _assertAvailable() {
        if (this.destroyed) {
            throw new Error('DockerProvider has been destroyed');
        }
    }

    _validateName(value, label = 'container name') {
        if (
            typeof value !== 'string' ||
            !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(value)
        ) {
            throw new TypeError(`Invalid ${label}`);
        }

        return value;
    }

    _validateImage(value) {
        if (
            typeof value !== 'string' ||
            value.length > 255 ||
            !/^[a-zA-Z0-9][a-zA-Z0-9._/:@-]*$/.test(value) ||
            value.startsWith('-')
        ) {
            throw new TypeError('Invalid Docker image');
        }

        return value;
    }

    _validateNetwork(value) {
        if (
            typeof value !== 'string' ||
            !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(value)
        ) {
            throw new TypeError('Invalid Docker network');
        }

        return value;
    }

    _validateEnv(env) {
        if (env === undefined) return [];

        const entries = Array.isArray(env)
            ? env
            : (
                env && typeof env === 'object' && !Array.isArray(env)
                    ? Object.entries(env).map(([key, value]) => `${key}=${value}`)
                    : null
            );

        if (!entries || entries.length > 100) {
            throw new TypeError('Invalid environment configuration');
        }

        return entries.map(entry => {
            if (
                typeof entry !== 'string' ||
                entry.length > 8192 ||
                !/^[A-Za-z_][A-Za-z0-9_]*=/.test(entry)
            ) {
                throw new TypeError('Invalid environment variable');
            }

            return entry;
        });
    }

    _validatePorts(ports) {
        if (ports === undefined) return [];

        if (!ports || typeof ports !== 'object' || Array.isArray(ports)) {
            throw new TypeError('Ports must be an object');
        }

        const result = [];

        for (const [containerPort, hostPort] of Object.entries(ports)) {
            if (
                !/^\d{1,5}(\/tcp|\/udp)?$/.test(containerPort) ||
                !/^\d{1,5}$/.test(String(hostPort))
            ) {
                throw new TypeError('Invalid port mapping');
            }

            const containerNumber = Number(containerPort.split('/')[0]);
            const hostNumber = Number(hostPort);

            if (
                containerNumber < 1 ||
                containerNumber > 65535 ||
                hostNumber < 1 ||
                hostNumber > 65535
            ) {
                throw new RangeError('Port must be between 1 and 65535');
            }

            result.push(`${hostNumber}:${containerPort}`);
        }

        return result;
    }

    _validateCommand(command) {
        if (command === undefined) return [];

        if (
            !Array.isArray(command) ||
            command.length > 100 ||
            command.some(
                item =>
                    typeof item !== 'string' ||
                    item.length > 8192 ||
                    item.includes('\0')
            )
        ) {
            throw new TypeError('Container command must be an array of strings');
        }

        return command;
    }

    // =================================================
    // DOCKER CLI
    // =================================================

    async _run(args, options = {}) {
        this._assertAvailable();

        if (
            !Array.isArray(args) ||
            args.some(
                arg => typeof arg !== 'string' || arg.includes('\0')
            )
        ) {
            throw new TypeError('Invalid Docker command arguments');
        }

        try {
            const result = await executeFile(
                this.dockerBinary,
                args,
                {
                    timeout: options.timeout || this.commandTimeout,
                    maxBuffer: this.maxOutputBytes,
                    windowsHide: true,
                    encoding: 'utf8'
                }
            );

            return {
                stdout: result.stdout || '',
                stderr: result.stderr || ''
            };
        } catch (error) {
            this.statisticsData.failures++;

            const detail = String(
                error.stderr || error.stdout || error.message || 'Unknown Docker error'
            ).trim();

            const wrapped = new Error(`Docker command failed: ${detail}`);
            wrapped.code = error.code || 'DOCKER_COMMAND_FAILED';
            wrapped.exitCode = error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'
                ? null
                : error.code;

            throw wrapped;
        }
    }

    async _inspect(container) {
        const name = this._validateName(container);

        const result = await this._run([
            'inspect',
            name
        ]);

        let parsed;

        try {
            parsed = JSON.parse(result.stdout);
        } catch {
            throw new Error('Docker returned invalid inspect data');
        }

        if (!Array.isArray(parsed) || !parsed[0]) {
            throw new Error('Docker container was not found');
        }

        return parsed[0];
    }

    _getContainerState(inspect) {
        const state = inspect?.State || {};

        return {
            status: state.Status || 'unknown',
            running: state.Running === true,
            paused: state.Paused === true,
            restarting: state.Restarting === true,
            exitCode: Number.isSafeInteger(state.ExitCode)
                ? state.ExitCode
                : null,
            startedAt: state.StartedAt || null,
            finishedAt: state.FinishedAt || null,
            health: state.Health?.Status || null
        };
    }

    _resolveResource(resource) {
        if (typeof resource === 'string') {
            const deployment = this.running.get(resource);

            return deployment
                ? deployment.container
                : this._validateName(resource);
        }

        if (!resource || typeof resource !== 'object') {
            throw new TypeError('A deployment ID or container name is required');
        }

        if (resource.id && this.running.has(resource.id)) {
            return this.running.get(resource.id).container;
        }

        if (resource.container) {
            return this._validateName(resource.container);
        }

        throw new Error('Unknown Docker deployment');
    }

    // =================================================
    // LOCKING
    // =================================================

    async _withLock(key, callback) {
        const previous = this.locks.get(key) || Promise.resolve();

        let release;

        const current = new Promise(resolve => {
            release = resolve;
        });

        this.locks.set(key, current);

        await previous;

        try {
            return await callback();
        } finally {
            release();

            if (this.locks.get(key) === current) {
                this.locks.delete(key);
            }
        }
    }

    // =================================================
    // DEPLOY
    // =================================================

    async deploy(request = {}, target = {}) {
        this._assertAvailable();

        if (!request || typeof request !== 'object' || Array.isArray(request)) {
            throw new TypeError('Invalid deployment request');
        }

        if (!target || typeof target !== 'object' || Array.isArray(target)) {
            throw new TypeError('Invalid deployment target');
        }

        const id = crypto.randomUUID();

        const name = this._validateName(
            target.name || `bxs-${id.slice(0, 8)}`
        );

        const image = this._validateImage(
            request.image || target.image || this.image
        );

        const network = this._validateNetwork(
            target.network || request.network || this.network
        );

        const env = this._validateEnv(request.env || target.env);

        const ports = this._validatePorts(
            request.ports || target.ports
        );

        const command = this._validateCommand(request.command);

        const memory = request.memory || target.memory;
        const cpus = request.cpus || target.cpus;

        const args = [
            'create',
            '--name',
            name,
            '--network',
            network,
            '--label',
            'bxs.managed=true',
            '--label',
            `bxs.deployment=${id}`
        ];

        if (memory !== undefined) {
            if (
                typeof memory !== 'string' ||
                !/^\d+(k|m|g)?$/i.test(memory)
            ) {
                throw new TypeError('Invalid memory limit');
            }

            args.push('--memory', memory);
        }

        if (cpus !== undefined) {
            const cpuValue = Number(cpus);

            if (!Number.isFinite(cpuValue) || cpuValue <= 0 || cpuValue > 256) {
                throw new TypeError('Invalid CPU limit');
            }

            args.push('--cpus', String(cpuValue));
        }

        for (const variable of env) {
            args.push('--env', variable);
        }

        for (const port of ports) {
            args.push('--publish', port);
        }

        args.push(image, ...command);

        return this._withLock(`container:${name}`, async () => {
            let created = false;

            try {
                // Create first; do not report success until start and inspect pass.
                const createResult = await this._run(args);

                const containerId = createResult.stdout.trim();

                if (!/^[a-f0-9]{12,64}$/i.test(containerId)) {
                    throw new Error('Docker returned an invalid container ID');
                }

                created = true;

                await this._run([
                    'start',
                    containerId
                ]);

                const inspect = await this._inspect(containerId);
                const state = this._getContainerState(inspect);

                if (!state.running) {
                    throw new Error(
                        `Container did not enter running state: ${state.status}`
                    );
                }

                const deployment = {
                    id,
                    provider: this.provider,
                    container: name,
                    containerId,
                    image,
                    network,
                    target: target.name || null,
                    status: 'RUNNING',
                    createdAt: Date.now(),
                    state
                };

                this.running.set(id, deployment);
                this.containerIndex.set(name, id);
                this.containerIndex.set(containerId, id);

                this.statisticsData.deployments++;
                this.statisticsData.containers++;

                return {
                    success: true,
                    deployment: { ...deployment }
                };
            } catch (error) {
                if (created) {
                    try {
                        await this._run([
                            'rm',
                            '--force',
                            name
                        ]);
                    } catch {
                        // Preserve the original deployment error.
                    }
                }

                throw error;
            }
        });
    }

    // =================================================
    // VERIFY
    // =================================================

    async verify(resource) {
        const container = this._resolveResource(resource);

        const inspect = await this._inspect(container);
        const state = this._getContainerState(inspect);

        this.statisticsData.verifications++;

        const success =
            state.running &&
            !state.paused &&
            !state.restarting &&
            state.status === 'running';

        const deploymentId =
            inspect.Config?.Labels?.['bxs.deployment'];

        const deployment = deploymentId
            ? this.running.get(deploymentId)
            : null;

        return {
            success,
            provider: this.provider,
            container,
            containerId: inspect.Id || null,
            image: inspect.Config?.Image || null,
            state,
            deployment: deployment ? { ...deployment } : null,
            timestamp: Date.now()
        };
    }

    async verifyContract() {
        this.statisticsData.verifications++;

        return {
            success: false,
            verified: false,
            reason: 'Docker provider does not implement blockchain contract verification'
        };
    }

    // =================================================
    // REMOVE
    // =================================================

    async remove(resource) {
        const container = this._resolveResource(resource);

        return this._withLock(`container:${container}`, async () => {
            await this._run([
                'rm',
                '--force',
                container
            ]);

            const id = this.containerIndex.get(container);

            if (id) {
                this.running.delete(id);
            }

            if (resource && typeof resource === 'object' && resource.id) {
                this.running.delete(resource.id);
            }

            this.containerIndex.delete(container);

            this.statisticsData.removals++;

            return {
                success: true,
                container,
                removedAt: Date.now()
            };
        });
    }

    // =================================================
    // CONTRACT DEPLOYMENT
    // =================================================

    async deployContract() {
        throw new Error(
            'Contract deployment requires a blockchain deployment adapter; Docker alone cannot deploy a contract'
        );
    }

    // =================================================
    // MIGRATION
    // =================================================

    async migrate() {
        this.statisticsData.migrations++;

        return {
            success: false,
            migrated: false,
            reason: 'Migration execution is not configured'
        };
    }

    // =================================================
    // BACKUP
    // =================================================

    async backup() {
        this.statisticsData.backups++;

        return {
            success: false,
            backedUp: false,
            reason: 'Backup storage and retention policy must be configured before backup is enabled'
        };
    }

    // =================================================
    // RESTORE
    // =================================================

    async restore() {
        this.statisticsData.restores++;

        return {
            success: false,
            restored: false,
            reason: 'Restore requires a verified backup format and an explicit target policy'
        };
    }

    // =================================================
    // ROLLBACK
    // =================================================

    async rollback() {
        return {
            success: false,
            rolledBack: false,
            reason: 'Rollback requires a recorded deployment revision and verified recovery image'
        };
    }

    // =================================================
    // HEALTH
    // =================================================

    async health() {
        this._assertAvailable();

        const startedAt = Date.now();

        try {
            await this._run([
                'info',
                '--format',
                '{{.ServerVersion}}'
            ]);

            return {
                online: true,
                healthy: true,
                provider: this.provider,
                dockerAvailable: true,
                latency: Date.now() - startedAt,
                containers: this.running.size,
                timestamp: Date.now()
            };
        } catch (error) {
            return {
                online: false,
                healthy: false,
                provider: this.provider,
                dockerAvailable: false,
                latency: Date.now() - startedAt,
                error: error.message,
                containers: this.running.size,
                timestamp: Date.now()
            };
        }
    }

    // =================================================
    // REGISTRY
    // =================================================

    exists(id) {
        return this.running.has(id);
    }

    get(id) {
        const deployment = this.running.get(id);

        return deployment
            ? { ...deployment, state: { ...deployment.state } }
            : null;
    }

    list() {
        return Array.from(this.running.values()).map(deployment => ({
            ...deployment,
            state: { ...deployment.state }
        }));
    }

    // =================================================
    // STATISTICS
    // =================================================

    statistics() {
        return {
            running: this.running.size,
            ...this.statisticsData
        };
    }

    healthStatus() {
        return {
            online: !this.destroyed,
            provider: this.provider,
            version: this.version,
            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

    // =================================================
    // DESTROY
    // =================================================

    async destroy(options = {}) {
        if (this.destroyed) {
            return true;
        }

        if (options.removeContainers === true) {
            const deployments = this.list();

            for (const deployment of deployments) {
                try {
                    await this.remove(deployment.id);
                } catch {
                    // Continue cleanup; do not hide remaining deployments.
                }
            }
        }

        this.destroyed = true;

        return true;
    }
}

module.exports = DockerProvider;
