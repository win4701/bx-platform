"use strict";

/* BXS NETWORK - CLEAN - Version: 4.2.0 */
const Cleanup = require("../bx-deploy/scripts/cleanup");
const config = require("../config");

async function clean(options = {}) {
    // Safety default: preview only. Destructive cleanup requires dryRun:false.
    const cleanup = new Cleanup({
        config,
        ...options,
        dryRun: options.dryRun !== false
    });
    return cleanup.run();
}

async function main() {
    const execute = process.argv.includes("--execute");
    const directoriesArg = process.argv.find(arg => arg.startsWith("--directories="));
    const directories = directoriesArg
        ? directoriesArg.slice("--directories=".length).split(",").filter(Boolean)
        : undefined;

    try {
        const result = await clean({
            dryRun: !execute,
            ...(directories ? { directories } : {})
        });
        console.log(execute ? "\nCLEAN EXECUTED\n" : "\nCLEAN PREVIEW (no files deleted)\n");
        console.table({
            version: config.version || "4.2.0",
            dryRun: !execute,
            deleted: result.statistics?.deleted || 0,
            skipped: result.statistics?.skipped || 0,
            errors: result.statistics?.errors || 0
        });
    } catch (error) {
        console.error("\nCLEAN FAILED\n", error.message);
        process.exitCode = 1;
    }
}

if (require.main === module) main();
module.exports = clean;
