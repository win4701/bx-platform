"use strict";

/* BXS NETWORK - UPDATE - Version: 4.2.0 */
const Builder = require("../bx-deploy/builder");
const Release = require("../bx-deploy/release");
const config = require("../config");

async function update(options = {}) {
    const builder = new Builder({ config, ...options });
    const buildResult = await builder.build();

    if (!buildResult || buildResult.success === false || buildResult.status === "FAILED") {
        throw new Error(buildResult?.message || "Update stopped: build was not successful");
    }

    // Publishing is a separate explicit step; callers can request build-only mode.
    if (options.publish === false) {
        return { build: buildResult, release: null, status: "BUILT_NOT_PUBLISHED" };
    }

    const manager = new Release({ config, ...options });
    const releaseResult = await manager.release();

    if (!releaseResult || releaseResult.success === false || releaseResult.status === "FAILED") {
        throw new Error(releaseResult?.message || "Build succeeded but release was not confirmed");
    }

    return { build: buildResult, release: releaseResult, status: "UPDATED" };
}

async function main() {
    const publish = process.argv.includes("--publish");
    if (publish && !process.argv.includes("--confirm")) {
        console.error("Publishing requires both --publish and --confirm.");
        process.exitCode = 2;
        return;
    }

    try {
        const result = await update({ publish });
        console.log("\nBXS UPDATE COMPLETED\n");
        console.table({
            version: config.version || "4.2.0",
            build: result.build?.status || "OK",
            release: result.release?.status || (result.release ? "OK" : "NOT PUBLISHED"),
            status: result.status
        });
    } catch (error) {
        console.error("\nBXS UPDATE FAILED\n", error.message);
        process.exitCode = 1;
    }
}

if (require.main === module) main();
module.exports = update;
