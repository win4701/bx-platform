
'use strict';

/*
====================================================
BXS NETWORK
DEPLOY CLI
Version: 4.2.0
====================================================

Features:
- Async Commander execution
- Dependency validation
- Unified output and error handling
- JSON output mode
- Safe service invocation
- Preserved V3 command names
- No fake deployment success
====================================================
*/

const { Command } = require('commander');

class DeployCLI {
    constructor(options = {}) {
        this.deploy = options.deploy || null;
        this.builder = options.builder || null;
        this.targets = options.targets || null;
        this.nodes = options.nodes || null;
        this.services = options.services || null;
        this.contracts = options.contracts || null;
        this.backup = options.backup || null;
        this.restore = options.restore || null;
        this.health = options.health || null;
        this.registry = options.registry || null;

        this.output = options.output || console;
        this.errorOutput = options.errorOutput || console;

        this.exitOnError = options.exitOnError === true;
        this.program = new Command();

        this.configured = false;
        this.running = false;

        this.configure();
    }

    // ==========================================
    // OUTPUT
    // ==========================================

    _isJson() {
        return this.program.opts().json === true;
    }

    _serialize(value) {
        const seen = new WeakSet();

        return JSON.stringify(
            value,
            (key, item) => {
                if (typeof item === 'bigint') {
                    return item.toString();
                }

                if (item instanceof Error) {
                    return {
                        name: item.name,
                        message: item.message,
                        code: item.code
                    };
                }

                if (item && typeof item === 'object') {
                    if (seen.has(item)) {
                        return '[Circular]';
                    }

                    seen.add(item);
                }

                return item;
            },
            2
        );
    }

    _write(method, value) {
        const writer =
            typeof this.output[method] === 'function'
                ? this.output[method].bind(this.output)
                : console[method].bind(console);

        writer(value);
    }

    _display(value, title = null) {
        if (this._isJson()) {
            this._write('log', this._serialize({
                success: true,
                ...(title ? { command: title } : {}),
                data: value
            }));

            return value;
        }

        if (title) {
            this._write('log', `\n${title}`);
        }

        if (Array.isArray(value)) {
            console.table(value);
        } else if (
            value &&
            typeof value === 'object'
        ) {
            console.dir(value, {
                depth: null,
                colors: true
            });
        } else {
            this._write('log', value);
        }

        return value;
    }

    _displayError(error, commandName) {
        const normalized = {
            success: false,
            command: commandName,
            error: {
                name: error?.name || 'Error',
                message: error?.message || String(error),
                code: error?.code || null
            }
        };

        if (this._isJson()) {
            const writer =
                this.errorOutput.log ||
                console.error;

            writer.call(
                this.errorOutput,
                this._serialize(normalized)
            );
        } else {
            const writer =
                this.errorOutput.error ||
                console.error;

            writer.call(
                this.errorOutput,
                `[${commandName}] ${normalized.error.message}`
            );
        }
    }

    // ==========================================
    // SERVICE VALIDATION
    // ==========================================

    _getMethod(service, method, serviceName) {
        if (!service) {
            throw new Error(
                `Service "${serviceName}" is not configured`
            );
        }

        if (typeof service[method] !== 'function') {
            throw new Error(
                `Service "${serviceName}" does not implement "${method}()"`
            );
        }

        return service[method].bind(service);
    }

    async _call(service, method, serviceName, ...args) {
        const fn = this._getMethod(
            service,
            method,
            serviceName
        );

        return await fn(...args);
    }

    async _execute(commandName, callback) {
        try {
            const result = await callback();

            this._display(result, commandName);

            return result;
        } catch (error) {
            this._displayError(error, commandName);
            throw error;
        }
    }

    _registerAction(command, commandName, callback) {
        command.action(async (...args) => {
            await this._execute(
                commandName,
                () => callback(...args)
            );
        });

        return command;
    }

    // ==========================================
    // CONFIGURE
    // ==========================================

    configure() {
        if (this.configured) {
            return this;
        }

        this.program
            .name('bxs-deploy')
            .description('BXS Network Deployment CLI')
            .version('4.2.0')
            .option(
                '--json',
                'Print command output as JSON'
            )
            .showHelpAfterError();

        this._configureBuild();
        this._configureDeploy();
        this._configureVerify();
        this._configureTargets();
        this._configureNodes();
        this._configureServices();
        this._configureContracts();
        this._configureBackup();
        this._configureRestore();
        this._configureHealth();
        this._configureRegistry();
        this._configureDashboard();
        this._configureStatistics();

        this.configured = true;

        return this;
    }

    // ==========================================
    // BUILD
    // ==========================================

    _configureBuild() {
        const command = this.program
            .command('build')
            .description('Build project')
            .requiredOption('-n, --name <name>', 'Project name')
            .option(
                '-v, --version <version>',
                'Build version',
                '1.0.0'
            );

        this._registerAction(
            command,
            'build',
            async options => {
                return this._call(
                    this.builder,
                    'build',
                    'builder',
                    {
                        name: options.name,
                        version: options.version
                    }
                );
            }
        );
    }

    // ==========================================
    // DEPLOY
    // ==========================================

    _configureDeploy() {
        const command = this.program
            .command('deploy')
            .description('Deploy project')
            .requiredOption('-t, --target <target>', 'Target ID');

        this._registerAction(
            command,
            'deploy',
            async options => {
                return this._call(
                    this.deploy,
                    'deploy',
                    'deploy',
                    {
                        target: options.target
                    }
                );
            }
        );
    }

    // ==========================================
    // VERIFY
    // ==========================================

    _configureVerify() {
        const command = this.program
            .command('verify')
            .description('Verify deployment')
            .requiredOption('-i, --id <id>', 'Deployment ID');

        this._registerAction(
            command,
            'verify',
            async options => {
                return this._call(
                    this.deploy,
                    'verify',
                    'deploy',
                    options.id
                );
            }
        );
    }

    // ==========================================
    // TARGETS
    // ==========================================

    _configureTargets() {
        const command = this.program
            .command('targets')
            .description('List deployment targets');

        this._registerAction(
            command,
            'targets',
            async () => {
                return this._call(
                    this.targets,
                    'list',
                    'targets'
                );
            }
        );
    }

    // ==========================================
    // NODES
    // ==========================================

    _configureNodes() {
        const command = this.program
            .command('nodes')
            .description('List network nodes');

        this._registerAction(
            command,
            'nodes',
            async () => {
                return this._call(
                    this.nodes,
                    'list',
                    'nodes'
                );
            }
        );
    }

    // ==========================================
    // SERVICES
    // ==========================================

    _configureServices() {
        const command = this.program
            .command('services')
            .description('List services');

        this._registerAction(
            command,
            'services',
            async () => {
                return this._call(
                    this.services,
                    'list',
                    'services'
                );
            }
        );
    }

    // ==========================================
    // CONTRACTS
    // ==========================================

    _configureContracts() {
        const command = this.program
            .command('contracts')
            .description('List smart contracts');

        this._registerAction(
            command,
            'contracts',
            async () => {
                return this._call(
                    this.contracts,
                    'list',
                    'contracts'
                );
            }
        );
    }

    // ==========================================
    // BACKUP
    // ==========================================

    _configureBackup() {
        const command = this.program
            .command('backup')
            .description('Create deployment backup')
            .option(
                '-n, --name <name>',
                'Backup name',
                'BXS Backup'
            );

        this._registerAction(
            command,
            'backup',
            async options => {
                return this._call(
                    this.backup,
                    'create',
                    'backup',
                    {
                        name: options.name
                    }
                );
            }
        );
    }

    // ==========================================
    // RESTORE
    // ==========================================

    _configureRestore() {
        const command = this.program
            .command('restore')
            .description('Restore deployment backup')
            .requiredOption(
                '-b, --backup <id>',
                'Backup ID'
            );

        this._registerAction(
            command,
            'restore',
            async options => {
                return this._call(
                    this.restore,
                    'restore',
                    'restore',
                    {
                        backupId: options.backup
                    }
                );
            }
        );
    }

    // ==========================================
    // HEALTH
    // ==========================================

    _configureHealth() {
        const command = this.program
            .command('health')
            .description('Show deployment health');

        this._registerAction(
            command,
            'health',
            async () => {
                return this._call(
                    this.health,
                    'health',
                    'health'
                );
            }
        );
    }

    // ==========================================
    // REGISTRY
    // ==========================================

    _configureRegistry() {
        const command = this.program
            .command('registry')
            .description('List deployment registry');

        this._registerAction(
            command,
            'registry',
            async () => {
                return this._call(
                    this.registry,
                    'list',
                    'registry'
                );
            }
        );
    }

    // ==========================================
    // DASHBOARD
    // ==========================================

    _configureDashboard() {
        const command = this.program
            .command('dashboard')
            .description('Show deployment dashboard');

        this._registerAction(
            command,
            'dashboard',
            async () => {
                return this._call(
                    this.deploy,
                    'dashboard',
                    'deploy'
                );
            }
        );
    }

    // ==========================================
    // STATISTICS
    // ==========================================

    _configureStatistics() {
        const command = this.program
            .command('statistics')
            .description('Show deployment statistics');

        this._registerAction(
            command,
            'statistics',
            async () => {
                const services = {
                    deploy: this.deploy,
                    builder: this.builder,
                    targets: this.targets,
                    nodes: this.nodes,
                    services: this.services,
                    contracts: this.contracts
                };

                const result = {};

                for (const [name, service] of Object.entries(services)) {
                    if (!service) {
                        result[name] = {
                            available: false,
                            reason: 'Service not configured'
                        };

                        continue;
                    }

                    if (typeof service.statistics !== 'function') {
                        result[name] = {
                            available: false,
                            reason: 'statistics() not implemented'
                        };

                        continue;
                    }

                    result[name] = await service.statistics();
                }

                return result;
            }
        );
    }

    // ==========================================
    // RUN
    // ==========================================

    async run(argv = process.argv) {
        if (this.running) {
            throw new Error(
                'Deploy CLI is already running'
            );
        }

        if (!Array.isArray(argv)) {
            throw new TypeError(
                'CLI arguments must be an array'
            );
        }

        this.running = true;

        try {
            return await this.program.parseAsync(argv);
        } catch (error) {
            if (this.exitOnError) {
                process.exitCode = 1;
                return null;
            }

            throw error;
        } finally {
            this.running = false;
        }
    }

    // ==========================================
    // HELPERS
    // ==========================================

    help() {
        this.program.help();
    }

    getProgram() {
        return this.program;
    }

    getInfo() {
        return {
            name: 'bxs-deploy',
            version: '4.2.0',
            configured: this.configured,
            running: this.running,
            commands: this.program.commands.map(command => ({
                name: command.name(),
                description: command.description()
            }))
        };
    }
}

module.exports = DeployCLI;
