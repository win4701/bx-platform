
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE CONSTANTS
Version: 4.2.0
====================================================

Features:
- Immutable constants
- Proposal lifecycle states
- Voting definitions
- Member and delegate states
- Execution states
- Treasury operation types
- Governance event names
- Browser and CommonJS compatibility
- Constant validation helpers

====================================================
*/

(function initializeGovernanceConstants(root) {

    const VERSION = "4.2.0";

    // ================================================
    // CONSTANT DEFINITIONS
    // ================================================

    const DEFINITIONS = {
        VERSION,

        MODULE: "governance",

        API: "/api/governance",

        NETWORK: "BX Mainnet",

        TOKEN: "BX",

        CURRENCY: "USDC",

        PROPOSAL: {
            DRAFT: "draft",
            PENDING: "pending",
            ACTIVE: "active",
            VOTING: "voting",
            APPROVED: "approved",
            REJECTED: "rejected",
            EXECUTED: "executed",
            CANCELLED: "cancelled",
            EXPIRED: "expired"
        },

        VOTE: {
            YES: "yes",
            NO: "no",
            ABSTAIN: "abstain"
        },

        MEMBER: {
            ACTIVE: "active",
            INACTIVE: "inactive",
            SUSPENDED: "suspended"
        },

        DELEGATE: {
            ACTIVE: "active",
            REVOKED: "revoked"
        },

        EXECUTION: {
            PENDING: "pending",
            RUNNING: "running",
            SUCCESS: "success",
            FAILED: "failed"
        },

        TREASURY: {
            DEPOSIT: "deposit",
            WITHDRAW: "withdraw",
            TRANSFER: "transfer"
        },

        EVENTS: {
            READY: "ready",
            LOAD: "load",
            REFRESH: "refresh",
            CREATE: "create",
            UPDATE: "update",
            DELETE: "delete",
            VOTE: "vote",
            EXECUTE: "execute"
        }
    };

    // ================================================
    // IMMUTABLE OBJECT HELPER
    // ================================================

    function deepFreeze(value, seen = new WeakSet()) {

        if (
            value === null ||
            typeof value !== "object" ||
            seen.has(value)
        ) {
            return value;
        }

        seen.add(value);

        for (const key of Reflect.ownKeys(value)) {
            deepFreeze(value[key], seen);
        }

        return Object.freeze(value);
    }

    const GovernanceConstants = deepFreeze(DEFINITIONS);

    // ================================================
    // VALIDATION HELPERS
    // ================================================

    function isValidGroup(group) {
        return Object.prototype.hasOwnProperty.call(
            GovernanceConstants,
            group
        ) && (
            GovernanceConstants[group] !== null &&
            typeof GovernanceConstants[group] === "object"
        );
    }

    function hasValue(group, value) {

        if (!isValidGroup(group)) {
            return false;
        }

        return Object.values(
            GovernanceConstants[group]
        ).includes(value);
    }

    function isProposalStatus(value) {
        return hasValue("PROPOSAL", value);
    }

    function isVote(value) {
        return hasValue("VOTE", value);
    }

    function isMemberStatus(value) {
        return hasValue("MEMBER", value);
    }

    function isDelegateStatus(value) {
        return hasValue("DELEGATE", value);
    }

    function isExecutionStatus(value) {
        return hasValue("EXECUTION", value);
    }

    function isTreasuryOperation(value) {
        return hasValue("TREASURY", value);
    }

    function isEvent(value) {
        return hasValue("EVENTS", value);
    }

    // ================================================
    // LOOKUP HELPERS
    // ================================================

    function getGroup(group) {

        if (!Object.prototype.hasOwnProperty.call(
            GovernanceConstants,
            group
        )) {
            return null;
        }

        const value = GovernanceConstants[group];

        if (
            value === null ||
            typeof value !== "object"
        ) {
            return null;
        }

        return value;
    }

    function getValue(group, key) {

        const values = getGroup(group);

        if (!values) {
            return null;
        }

        return Object.prototype.hasOwnProperty.call(
            values,
            key
        )
            ? values[key]
            : null;
    }

    // ================================================
    // PUBLIC API
    // ================================================

    const ConstantsAPI = Object.freeze({

        VERSION,

        isValidGroup,

        hasValue,

        isProposalStatus,

        isVote,

        isMemberStatus,

        isDelegateStatus,

        isExecutionStatus,

        isTreasuryOperation,

        isEvent,

        getGroup,

        getValue

    });

    // ================================================
    // BROWSER EXPORT
    // ================================================

    if (root) {

        root.GovernanceConstants = GovernanceConstants;

        root.GovernanceConstantsAPI = ConstantsAPI;

    }

    // ================================================
    // COMMONJS EXPORT
    // ================================================

    if (
        typeof module !== "undefined" &&
        module.exports
    ) {

        module.exports = GovernanceConstants;

        module.exports.Constants = GovernanceConstants;

        module.exports.API = ConstantsAPI;

    }

})(
    typeof window !== "undefined"
        ? window
        : typeof globalThis !== "undefined"
            ? globalThis
            : null
);
