"use strict";

/*
 * Conservative legacy migration helper.
 * Converts each non-empty line only when it is valid JSON.
 * Writes a separate .jsonl output; never edits or deletes the source.
 */
const fs = require("fs");
const path = require("path");

function migrateFile(sourcePath, outputPath = `${sourcePath}.migrated.jsonl`) {
    const source = path.resolve(sourcePath);
    const output = path.resolve(outputPath);
    if (!fs.existsSync(source)) throw new Error(`Source file not found: ${source}`);
    if (source === output) throw new Error("Output must differ from source");
    if (fs.existsSync(output)) throw new Error(`Output already exists: ${output}`);

    const lines = fs.readFileSync(source, "utf8").split(/\r?\n/).filter(Boolean);
    const converted = [];
    const rejected = [];

    lines.forEach((line, index) => {
        try {
            const value = JSON.parse(line);
            converted.push(JSON.stringify(value));
        } catch {
            rejected.push({ line: index + 1, reason: "NOT_VALID_JSON" });
        }
    });

    fs.writeFileSync(output, converted.length ? `${converted.join("\n")}\n` : "", {
        encoding: "utf8",
        flag: "wx",
        mode: 0o640
    });

    return {
        source,
        output,
        totalLines: lines.length,
        migrated: converted.length,
        rejected
    };
}

if (require.main === module) {
    const source = process.argv[2];
    if (!source) {
        console.error("Usage: node logs/migrate-legacy.js <source.log> [output.jsonl]");
        process.exitCode = 2;
    } else {
        try {
            console.log(migrateFile(source, process.argv[3]));
        } catch (error) {
            console.error("Migration failed:", error.message);
            process.exitCode = 1;
        }
    }
}

module.exports = { migrateFile };
