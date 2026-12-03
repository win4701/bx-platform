"use strict";

/* BXS NETWORK - START - Version: 4.2.0 */
const Bootstrap = require("../bootstrap/bootstrap");
const config = require("../config");

async function start(options = {}) {
    const bootstrap = new Bootstrap({ config, ...options });
    // start() initializes Core and actually starts the Server.
    await bootstrap.start();
    return bootstrap;
}

async function main() {
    try {
        const application = await start();
        console.log("\nBXS NETWORK RUNNING\n");
        console.table({
            version: config.version || "4.2.0",
            network: config.network?.name || "-",
            environment: config.environment || process.env.NODE_ENV || "development",
            status: application.state || "RUNNING"
        });
        return application;
    } catch (error) {
        console.error("\nBXS START FAILED\n", error.message);
        process.exitCode = 1;
    }
}

if (require.main === module) main();
module.exports = start;
