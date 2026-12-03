"use strict";

/* BXS NETWORK - RELEASE - Version: 4.2.0 */
const Release = require("../bx-deploy/release");
const config = require("../config");

async function release(options = {}) {
    const manager = new Release({ config, ...options });
    const result = await manager.release();
    if (!result || result.success === false || result.status === "FAILED") {
        throw new Error(result?.message || "Release manager did not confirm success");
    }
    return result;
}

async function main() {
    if (!process.argv.includes("--confirm")) {
        console.error("Release not started. Add --confirm to authorize the release operation.");
        process.exitCode = 2;
        return;
    }
    try {
        const result = await release();
        console.log("\nBXS RELEASE COMPLETED\n");
        console.table({
            version: config.version || "4.2.0",
            release: result.version || "-",
            target: result.target || "-",
            status: result.status || "OK"
        });
    } catch (error) {
        console.error("\nRELEASE FAILED\n", error.message);
        process.exitCode = 1;
    }
}

if (require.main === module) main();
module.exports = release;
