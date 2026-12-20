"use strict";

const crypto = require("crypto");

function normalizeHex32(value, label) {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error(`Invalid ${label}: expected 32-byte hex string`);
  }
  return value.toLowerCase();
}

function hashPairSha256(leftHex, rightHex) {
  const left = Buffer.from(leftHex.slice(2), "hex");
  const right = Buffer.from(rightHex.slice(2), "hex");
  const digest = crypto
    .createHash("sha256")
    .update(Buffer.concat([left, right]))
    .digest("hex");
  return `0x${digest}`;
}

function verifyMerkleProof({ leaf, root, proof, positions, chainId, expectedChainId }) {
  if (expectedChainId !== undefined && String(chainId) !== String(expectedChainId)) {
    return { valid: false, reason: "CHAIN_ID_MISMATCH" };
  }

  if (!Array.isArray(proof) || proof.length === 0) {
    return { valid: false, reason: "EMPTY_PROOF" };
  }

  if (!Array.isArray(positions) || positions.length !== proof.length) {
    return { valid: false, reason: "POSITIONS_LENGTH_MISMATCH" };
  }

  let computed = normalizeHex32(leaf, "leaf");
  const targetRoot = normalizeHex32(root, "root");

  for (let i = 0; i < proof.length; i += 1) {
    const sibling = normalizeHex32(proof[i], `proof[${i}]`);
    const dir = positions[i];
    if (dir !== 0 && dir !== 1) {
      return { valid: false, reason: "INVALID_POSITION" };
    }
    computed =
      dir === 0
        ? hashPairSha256(computed, sibling)
        : hashPairSha256(sibling, computed);
  }

  const valid = computed === targetRoot;
  return {
    valid,
    reason: valid ? null : "ROOT_MISMATCH",
    computedRoot: computed,
  };
}

module.exports = { verifyMerkleProof };
