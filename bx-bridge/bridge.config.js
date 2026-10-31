
"use strict";

/*
========================================================
BXS NETWORK
CROSS-CHAIN BRIDGE CONFIGURATION
Version: 4.2.0
========================================================

Project:
    BXS Network

Module:
    bx-bridge/bridge.config.js

Purpose:
    Multi-chain financial bridge configuration.

Core Principles:
    1. Source transaction verification.
    2. Source chain finality verification.
    3. Validator attestation.
    4. Replay protection.
    5. Idempotent message processing.
    6. Secure destination settlement.
    7. Emergency pause and recovery.

Native Currency:
    Bloxio (BX)
    Decimals: 12

IMPORTANT:
    Configuration does not itself verify proofs.
    Adapters and validators must implement verification.
========================================================
*/

/*
========================================================
CONSTANTS
========================================================
*/

const VERSION = "4.2.0";

const NATIVE_CURRENCY = Object.freeze({
    name: "Bloxio",
    symbol: "BX",
    decimals: 12
});

const MESSAGE_STATUSES = Object.freeze([
    "PENDING",
    "SOURCE_DETECTED",
    "CONFIRMING",
    "SOURCE_FINALIZED",
    "PROOF_VERIFIED",
    "VALIDATOR_APPROVED",
    "READY",
    "EXECUTING",
    "COMPLETED",
    "RETRYING",
    "FAILED",
    "REJECTED",
    "EXPIRED",
    "CANCELLED"
]);

const SUPPORTED_PROOF_TYPES = Object.freeze([
    "EVM_RECEIPT",
    "EVM_LIGHT_CLIENT",
    "BITCOIN_SPV",
    "APTOS_PROOF",
    "COSMOS_LIGHT_CLIENT",
    "CUSTOM"
]);

/*
========================================================
ENVIRONMENT HELPERS
========================================================
*/

function envString(name, fallback) {
    const value = process.env[name];

    if (
        value === undefined ||
        value.trim() === ""
    ) {
        return fallback;
    }

    return value.trim();
}

function envNumber(name, fallback) {
    const raw = process.env[name];

    if (
        raw === undefined ||
        raw.trim() === ""
    ) {
        return fallback;
    }

    const value = Number(raw);

    if (
        !Number.isFinite(value) ||
        !Number.isSafeInteger(value)
    ) {
        throw new Error(
            `BXS_BRIDGE_INVALID_NUMBER: ${name}`
        );
    }

    return value;
}

function envBoolean(name, fallback) {
    const raw = process.env[name];

    if (
        raw === undefined ||
        raw.trim() === ""
    ) {
        return fallback;
    }

    const value = raw.trim().toLowerCase();

    if (
        ["true", "1", "yes", "on"].includes(value)
    ) {
        return true;
    }

    if (
        ["false", "0", "no", "off"].includes(value)
    ) {
        return false;
    }

    throw new Error(
        `BXS_BRIDGE_INVALID_BOOLEAN: ${name}`
    );
}

function envList(name, fallback = []) {
    const raw = process.env[name];

    if (
        raw === undefined ||
        raw.trim() === ""
    ) {
        return [...fallback];
    }

    return raw
        .split(",")
        .map(value => value.trim())
        .filter(Boolean);
}

/*
========================================================
NETWORK REGISTRY
========================================================

All external networks are disabled by default.

An adapter must exist and implement the required
proof and finality checks before a network is enabled.
========================================================
*/

const networks = {

    bxs: {
        id: "bxs-mainnet",
        name: "BXS Mainnet",
        type: "NATIVE",
        chainId: 7777,
        symbol: NATIVE_CURRENCY.symbol,
        decimals: NATIVE_CURRENCY.decimals,
        adapter: "bxs",
        role: "DESTINATION",
        enabled: true
    },

    ethereum: {
        id: "ethereum-mainnet",
        name: "Ethereum",
        type: "EVM",
        chainId: 1,
        symbol: "ETH",
        adapter: "ethereum",
        role: "SOURCE",
        enabled: false,
        rpcUrl: envString(
            "BXS_BRIDGE_ETHEREUM_RPC",
            ""
        ),
        finality: {
            mode: "CONFIRMATIONS",
            confirmations: 64
        },
        proof: {
            type: "EVM_RECEIPT",
            required: true
        }
    },

    bnb: {
        id: "bnb-smart-chain",
        name: "BNB Smart Chain",
        type: "EVM",
        chainId: 56,
        symbol: "BNB",
        adapter: "bnb",
        role: "SOURCE",
        enabled: false,
        rpcUrl: envString(
            "BXS_BRIDGE_BNB_RPC",
            ""
        ),
        finality: {
            mode: "CONFIRMATIONS",
            confirmations: 15
        },
        proof: {
            type: "EVM_RECEIPT",
            required: true
        }
    },

    arbitrum: {
        id: "arbitrum-one",
        name: "Arbitrum One",
        type: "EVM",
        chainId: 42161,
        symbol: "ETH",
        adapter: "arbitrum",
        role: "SOURCE",
        enabled: false,
        rpcUrl: envString(
            "BXS_BRIDGE_ARBITRUM_RPC",
            ""
        ),
        finality: {
            mode: "ADAPTER_VERIFIED",
            confirmations: 0
        },
        proof: {
            type: "EVM_RECEIPT",
            required: true
        }
    },

    avalanche: {
        id: "avalanche-c",
        name: "Avalanche C-Chain",
        type: "EVM",
        chainId: 43114,
        symbol: "AVAX",
        adapter: "avalanche",
        role: "SOURCE",
        enabled: false,
        rpcUrl: envString(
            "BXS_BRIDGE_AVALANCHE_RPC",
            ""
        ),
        finality: {
            mode: "ADAPTER_VERIFIED",
            confirmations: 0
        },
        proof: {
            type: "EVM_RECEIPT",
            required: true
        }
    },

    bitcoin: {
        id: "bitcoin-mainnet",
        name: "Bitcoin",
        type: "UTXO",
        chainId: null,
        symbol: "BTC",
        adapter: "bitcoin",
        role: "SOURCE",
        enabled: false,
        rpcUrl: envString(
            "BXS_BRIDGE_BITCOIN_RPC",
            ""
        ),
        finality: {
            mode: "CONFIRMATIONS",
            confirmations: 6
        },
        proof: {
            type: "BITCOIN_SPV",
            required: true
        }
    },

    aptos: {
        id: "aptos-mainnet",
        name: "Aptos",
        type: "MOVE",
        chainId: null,
        symbol: "APT",
        adapter: "aptos",
        role: "SOURCE",
        enabled: false,
        rpcUrl: envString(
            "BXS_BRIDGE_APTOS_RPC",
            ""
        ),
        finality: {
            mode: "ADAPTER_VERIFIED",
            confirmations: 0
        },
        proof: {
            type: "APTOS_PROOF",
            required: true
        }
    },

    cosmos: {
        id: "cosmos-hub",
        name: "Cosmos Hub",
        type: "COSMOS",
        chainId: "cosmoshub-4",
        symbol: "ATOM",
        adapter: "cosmos",
        role: "SOURCE",
        enabled: false,
        rpcUrl: envString(
            "BXS_BRIDGE_COSMOS_RPC",
            ""
        ),
        finality: {
            mode: "LIGHT_CLIENT",
            confirmations: 1
        },
        proof: {
            type: "COSMOS_LIGHT_CLIENT",
            required: true
        }
    }

};

/*
========================================================
BRIDGE CONFIGURATION
========================================================
*/

const config = {

    /*
    --------------------------------------------
    APPLICATION
    --------------------------------------------
    */

    name: "BXS Cross-Chain Bridge",

    version: VERSION,

    environment: envString(
        "NODE_ENV",
        "development"
    ),

    enabled: envBoolean(
        "BXS_BRIDGE_ENABLED",
        false
    ),

    /*
    --------------------------------------------
    NETWORK IDENTITY
    --------------------------------------------
    */

    nativeCurrency: {
        ...NATIVE_CURRENCY
    },

    destination: {
        networkId: "bxs-mainnet",
        chainId: 7777,
        symbol: "BX",
        decimals: 12
    },

    networks,

    /*
    --------------------------------------------
    ADAPTER MANAGEMENT
    --------------------------------------------
    */

    adapters: {

        directory: "./adapters",

        strictMode: true,

        requireRegisteredAdapter: true,

        requireProofVerification: true,

        requireFinalityVerification: true,

        connectionTimeout: 15000,

        requestTimeout: 30000,

        healthCheckInterval: 30000,

        maxConnectionRetries: 3

    },

    /*
    --------------------------------------------
    SOURCE VERIFICATION
    --------------------------------------------
    */

    verification: {

        enabled: true,

        requireTransactionExistence: true,

        requireSuccessfulExecution: true,

        requireReceipt: true,

        requireBlockHash: true,

        requireCanonicalBlock: true,

        requireSourceFinality: true,

        rejectRevertedTransactions: true,

        rejectUnknownNetworks: true,

        rejectUnverifiedProofs: true,

        allowedProofTypes: [
            ...SUPPORTED_PROOF_TYPES
        ]

    },

    /*
    --------------------------------------------
    FINALITY POLICY
    --------------------------------------------
    */

    finality: {

        enabled: true,

        requireAdapterConfirmation: true,

        rejectOrphanedBlocks: true,

        rejectReorganizedTransactions: true,

        timeout: 1800000,

        pollingInterval: 5000,

        allowUnconfirmedSettlement: false

    },

    /*
    --------------------------------------------
    VALIDATOR POLICY
    --------------------------------------------
    */

    validators: {

        enabled: true,

        minimumValidators: envNumber(
            "BXS_BRIDGE_MIN_VALIDATORS",
            3
        ),

        approvalThreshold: 0.67,

        requireUniqueValidators: true,

        requireActiveStatus: true,

        requireValidSignatures: true,

        requireProofReference: true,

        allowSelfApproval: false,

        approvalTimeout: 300000,

        rejectSuspendedValidators: true,

        rejectSlashedValidators: true

    },

    /*
    --------------------------------------------
    MESSAGE ENGINE
    --------------------------------------------
    */

    messages: {

        enabled: true,

        statuses: [
            ...MESSAGE_STATUSES
        ],

        idempotency: {

            enabled: true,

            keyFields: [
                "sourceNetwork",
                "sourceTransaction",
                "sourceEventIndex"
            ],

            persistent: true,

            rejectDuplicates: true

        },

        replayProtection: {

            enabled: true,

            persistent: true,

            checkSourceTransaction: true,

            checkMessageId: true,

            checkNonce: true

        },

        expiration: {

            enabled: true,

            ttl: 86400000

        },

        maxPayloadSize: 65536,

        requireMessageSignature: true,

        requireUniqueMessageId: true

    },

    /*
    --------------------------------------------
    SETTLEMENT
    --------------------------------------------
    */

    settlement: {

        enabled: true,

        destination: "bxs",

        requireVerifiedProof: true,

        requireFinality: true,

        requireValidatorApproval: true,

        preventDoubleSettlement: true,

        atomicExecution: true,

        confirmExecution: true,

        allowPartialSettlement: false,

        requireSettlementReceipt: true

    },

    /*
    --------------------------------------------
    SECURITY
    --------------------------------------------
    */

    security: {

        enabled: true,

        pauseOnCriticalFailure: true,

        rejectUnknownSource: true,

        rejectUnknownDestination: true,

        preventReplayAttacks: true,

        preventDoubleSpend: true,

        validateAddress: true,

        validateTransactionHash: true,

        validateSignatures: true,

        protectAgainstReentrancy: true,

        requireAuthenticatedRequests: true,

        maxClockDrift: 30000,

        emergencyPause: envBoolean(
            "BXS_BRIDGE_EMERGENCY_PAUSE",
            false
        ),

        trustedOrigins: envList(
            "BXS_BRIDGE_TRUSTED_ORIGINS",
            []
        )

    },

    /*
    --------------------------------------------
    RATE LIMITS
    --------------------------------------------
    */

    limits: {

        maxPendingMessages: 10000,

        maxMessagesPerMinute: 120,

        maxMessagesPerSource: 30,

        maxConcurrentVerifications: 20,

        maxConcurrentSettlements: 10,

        maxPayloadSize: 65536

    },

    /*
    --------------------------------------------
    RETRY POLICY
    --------------------------------------------
    */

    retry: {

        enabled: true,

        maxAttempts: 5,

        initialDelay: 1000,

        maxDelay: 60000,

        backoffMultiplier: 2,

        jitter: true,

        retryableErrors: [
            "NETWORK_TIMEOUT",
            "RPC_UNAVAILABLE",
            "TEMPORARY_PROVIDER_ERROR",
            "RATE_LIMITED"
        ],

        nonRetryableErrors: [
            "INVALID_PROOF",
            "INVALID_SIGNATURE",
            "REPLAY_DETECTED",
            "DOUBLE_SPEND",
            "SOURCE_TRANSACTION_REVERTED",
            "UNKNOWN_NETWORK"
        ]

    },

    /*
    --------------------------------------------
    CIRCUIT BREAKER
    --------------------------------------------
    */

    circuitBreaker: {

        enabled: true,

        failureThreshold: 5,

        resetTimeout: 60000,

        halfOpenRequests: 2,

        monitorWindow: 60000

    },

    /*
    --------------------------------------------
    OBSERVABILITY
    --------------------------------------------
    */

    monitoring: {

        enabled: true,

        metrics: true,

        healthCheck: true,

        auditLog: true,

        eventLogging: true,

        traceMessages: true

    },

    /*
    --------------------------------------------
    STORAGE
    --------------------------------------------
    */

    storage: {

        persistent: true,

        messages: "bridge.messages",

        validators: "bridge.validators",

        processed: "bridge.processed",

        nonces: "bridge.nonces",

        settlements: "bridge.settlements",

        audit: "bridge.audit"

    },

    /*
    --------------------------------------------
    EVENTS
    --------------------------------------------
    */

    events: {

        messageReceived: "bridge.message.received",

        sourceVerified: "bridge.source.verified",

        sourceFinalized: "bridge.source.finalized",

        proofVerified: "bridge.proof.verified",

        validatorApproved: "bridge.validator.approved",

        settlementStarted: "bridge.settlement.started",

        settlementCompleted: "bridge.settlement.completed",

        messageRejected: "bridge.message.rejected",

        messageFailed: "bridge.message.failed",

        emergencyPaused: "bridge.emergency.paused"

    }

};

/*
========================================================
CONFIGURATION VALIDATION
========================================================
*/

function validateConfig(value = config) {

    const errors = [];

    const validEnvironments = [
        "development",
        "test",
        "production"
    ];

    if (
        !validEnvironments.includes(
            value.environment
        )
    ) {
        errors.push("INVALID_ENVIRONMENT");
    }

    if (
        !Number.isSafeInteger(
            value.destination.chainId
        ) ||
        value.destination.chainId < 1
    ) {
        errors.push("INVALID_DESTINATION_CHAIN_ID");
    }

    if (
        value.destination.symbol !==
        NATIVE_CURRENCY.symbol
    ) {
        errors.push("INVALID_DESTINATION_SYMBOL");
    }

    if (
        value.destination.decimals !==
        NATIVE_CURRENCY.decimals
    ) {
        errors.push("INVALID_DESTINATION_DECIMALS");
    }

    if (
        value.validators.minimumValidators < 1
    ) {
        errors.push("INVALID_MINIMUM_VALIDATORS");
    }

    if (
        value.validators.approvalThreshold <= 0 ||
        value.validators.approvalThreshold > 1
    ) {
        errors.push("INVALID_APPROVAL_THRESHOLD");
    }

    if (
        value.validators.approvalThreshold <= 0.5
    ) {
        errors.push("INSUFFICIENT_APPROVAL_THRESHOLD");
    }

    if (
        value.messages.maxPayloadSize < 1 ||
        value.limits.maxPayloadSize < 1
    ) {
        errors.push("INVALID_PAYLOAD_LIMIT");
    }

    if (
        value.retry.maxAttempts < 0 ||
        value.retry.initialDelay < 0 ||
        value.retry.maxDelay < value.retry.initialDelay
    ) {
        errors.push("INVALID_RETRY_POLICY");
    }

    if (
        value.finality.timeout <= 0 ||
        value.finality.pollingInterval <= 0
    ) {
        errors.push("INVALID_FINALITY_POLICY");
    }

    if (
        value.security.maxClockDrift < 0
    ) {
        errors.push("INVALID_CLOCK_DRIFT");
    }

    if (
        value.limits.maxPendingMessages < 1 ||
        value.limits.maxMessagesPerMinute < 1 ||
        value.limits.maxConcurrentVerifications < 1 ||
        value.limits.maxConcurrentSettlements < 1
    ) {
        errors.push("INVALID_RESOURCE_LIMITS");
    }

    const networkIds = new Set();
    const adapterIds = new Set();

    for (
        const [key, network] of
        Object.entries(value.networks)
    ) {

        if (
            !network.id ||
            !network.name ||
            !network.adapter
        ) {
            errors.push(
                `INVALID_NETWORK_CONFIG: ${key}`
            );
            continue;
        }

        if (networkIds.has(network.id)) {
            errors.push(
                `DUPLICATE_NETWORK_ID: ${network.id}`
            );
        }

        networkIds.add(network.id);

        if (network.enabled) {

            if (key !== "bxs") {

                if (!network.rpcUrl) {
                    errors.push(
                        `MISSING_RPC_URL: ${key}`
                    );
                }

                if (
                    !network.finality ||
                    !network.finality.mode
                ) {
                    errors.push(
                        `MISSING_FINALITY_POLICY: ${key}`
                    );
                }

                if (
                    !network.proof ||
                    !SUPPORTED_PROOF_TYPES.includes(
                        network.proof.type
                    )
                ) {
                    errors.push(
                        `INVALID_PROOF_TYPE: ${key}`
                    );
                }

                if (adapterIds.has(network.adapter)) {
                    errors.push(
                        `DUPLICATE_ADAPTER: ${network.adapter}`
                    );
                }

                adapterIds.add(network.adapter);
            }

        }

    }

    if (
        value.enabled &&
        value.security.emergencyPause
    ) {
        errors.push(
            "BRIDGE_ENABLED_DURING_EMERGENCY_PAUSE"
        );
    }

    if (
        errors.length > 0
    ) {

        const error = new Error(
            "BXS_BRIDGE_CONFIGURATION_INVALID"
        );

        error.code =
            "BXS_BRIDGE_CONFIG_ERROR";

        error.details = errors;

        throw error;

    }

    return true;

}

/*
========================================================
RUNTIME HELPERS
========================================================
*/

function isNetworkEnabled(networkId) {

    const network = Object.values(
        config.networks
    ).find(
        item => item.id === networkId
    );

    return Boolean(
        network && network.enabled
    );

}

function getNetwork(networkId) {

    return Object.values(
        config.networks
    ).find(
        item => item.id === networkId
    ) || null;

}

function getEnabledNetworks() {

    return Object.values(
        config.networks
    ).filter(
        network => network.enabled
    );

}

function isBridgeOperational() {

    return (
        config.enabled === true &&
        config.security.emergencyPause === false
    );

}

/*
========================================================
FREEZE CONFIGURATION
========================================================
*/

function deepFreeze(object) {

    if (
        object === null ||
        typeof object !== "object" ||
        Object.isFrozen(object)
    ) {
        return object;
    }

    Object.freeze(object);

    for (
        const value of Object.values(object)
    ) {
        deepFreeze(value);
    }

    return object;

}

/*
========================================================
INITIALIZATION
========================================================
*/

validateConfig(config);

deepFreeze(config);

/*
========================================================
EXPORTS
========================================================
*/

module.exports = Object.assign(
    config,
    {
        validateConfig,
        isNetworkEnabled,
        getNetwork,
        getEnabledNetworks,
        isBridgeOperational,
        MESSAGE_STATUSES,
        SUPPORTED_PROOF_TYPES
    }
);
