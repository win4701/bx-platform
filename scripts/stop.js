"use strict";

/* BXS NETWORK - STOP - Version: 4.2.0 */
const Bootstrap = require("../bootstrap/bootstrap");
const config = require("../config");

async function stop(options = {}) {
    // Prefer an existing Bootstrap instance supplied by the caller.
    const bootstrap = options.bootstrap || new Bootstrap({ config, ...options });
    if (typeof bootstrap.stop !== "function") {
        throw new Error("Bootstrap does not expose stop()");
    }
    await bootstrap.stop();
    return {
        success: true,
        status: bootstrap.state || "STOPPED",
        localInstance: true
    };
}

async function main() {
    try {
        const result = await stop();
        console.log("\nBXS LOCAL BOOTSTRAP STOP REQUEST COMPLETED\n");
        console.table({
            version: config.version || "4.2.0",
            status: result.status,
            note: "A new CLI process cannot stop a separately running process; use its process manager."
        });
    } catch (error) {
        console.error("\nBXS STOP FAILED\n", error.message);
        process.exitCode = 1;
    }
}

if (require.main === module) main();
module.exports = stop;
