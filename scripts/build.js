"use strict";

/* BXS NETWORK - BUILD - Version: 4.2.0 */
const path = require("path");
const Builder = require("../bx-deploy/builder");
const config = require("../config");

async function build(options = {}) {
    const builder = new Builder({
        config,
        projectRoot: path.resolve(options.projectRoot || process.cwd()),
        ...options
    });

    const result = await builder.build();
    if (!result || result.success === false || result.status === "FAILED") {
        throw new Error(result?.message || "Build did not complete successfully");
    }
    return result;
}

async function main() {
    try {
        const result = await build();
        console.log("\nBXS BUILD COMPLETED\n");
        console.table({
            version: config.version || "4.2.0",
            output: result.output || "-",
            duration: result.duration ?? "-",
            status: result.status || "OK"
        });
    } catch (error) {
        console.error("\nBXS BUILD FAILED\n", error.message);
        process.exitCode = 1;
    }
}

if (require.main === module) main();
module.exports = build;
