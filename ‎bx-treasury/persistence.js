
"use strict";

/**
 * ====================================================
 * BXS NETWORK
 * TREASURY PERSISTENCE LAYER
 * Version: 3.2.0
 * ====================================================
 *
 * MongoDB / Mongoose persistence adapter.
 *
 * Features:
 * - Account, vault and reserve persistence.
 * - Withdrawal and multisig persistence.
 * - Idempotency operations.
 * - Audit event storage and hash-chain verification.
 * - Reconciliation report persistence.
 * - MongoDB transaction support.
 * - Pagination and date filtering.
 *
 * Requires an existing Mongoose connection.
 *
 * IMPORTANT:
 * MongoDB transactions require a replica set or
 * a compatible sharded cluster.
 * ====================================================
 */

const mongoose = require("mongoose");
const crypto = require("crypto");

const VERSION = "3.2.0";

const COLLECTIONS = Object.freeze({
    ACCOUNTS: "treasury_accounts",
    VAULTS: "treasury_vaults",
    RESERVES: "treasury_reserves",
    WITHDRAWALS: "treasury_withdrawals",
    MULTISIG: "treasury_multisig",
    OPERATIONS: "treasury_operations",
    AUDIT: "treasury_audit",
    RECONCILIATIONS: "treasury_reconciliations",
    COUNTERS: "treasury_counters"
});

const schemas = {};

/*
====================================================
HELPERS
====================================================
*/

function normalizeAmount(value, field = "amount") {
    let amount;

    try {
        if (
            typeof value !== "string" &&
            typeof value !== "bigint" &&
            typeof value !== "number"
        ) {
            throw new Error("Invalid type");
        }

        if (
            typeof value === "number" &&
            !Number.isSafeInteger(value)
        ) {
            throw new Error("Unsafe number");
        }

        amount = BigInt(value);
    } catch {
        throw new TypeError(
            `${field} must be a valid integer amount.`
        );
    }

    if (amount < 0n) {
        throw new RangeError(
            `${field} cannot be negative.`
        );
    }

    return amount.toString();
}

function createId(prefix) {
    return `${prefix}_${crypto.randomUUID()}`;
}

function isPlainObject(value) {
    if (
        value === null ||
        typeof value !== "object" ||
        Array.isArray(value)
    ) {
        return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype ||
        prototype === null
    );
}

function normalizeObject(value, field = "metadata") {
    if (value === undefined || value === null) {
        return {};
    }

    if (!isPlainObject(value)) {
        throw new TypeError(
            `${field} must be a plain object.`
        );
    }

    try {
        const serialized = JSON.stringify(value);

        if (serialized === undefined) {
            throw new Error("Invalid object");
        }

        return JSON.parse(serialized);
    } catch {
        throw new TypeError(
            `${field} must be JSON serializable.`
        );
    }
}

/*
 * Deterministic object serialization for audit hashing.
 * This sorts object keys recursively.
 */
function stableStringify(value) {
    if (value === null || typeof value !== "object") {
        return JSON.stringify(value);
    }

    if (Array.isArray(value)) {
        return `[${value.map(stableStringify).join(",")}]`;
    }

    const keys = Object.keys(value).sort();

    return `{${keys.map(key =>
        `${JSON.stringify(key)}:${stableStringify(value[key])}`
    ).join(",")}}`;
}

function hashAuditEvent(payload) {
    return crypto
        .createHash("sha256")
        .update(stableStringify(payload))
        .digest("hex");
}

function isDuplicateCollectionError(error) {
    return (
        error?.codeName === "NamespaceExists" ||
        error?.code === 48
    );
}

function normalizeDate(value, field) {
    if (value === undefined || value === null) {
        return undefined;
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        throw new TypeError(
            `${field} must be a valid date.`
        );
    }

    return date;
}

/*
====================================================
SCHEMAS
====================================================
*/

function createSchemas() {
    if (schemas.Account) {
        return schemas;
    }

    const { Schema } = mongoose;

    const baseOptions = {
        timestamps: true,
        versionKey: false,
        strict: true
    };

    /*
    ------------------------------------------
    ACCOUNT
    ------------------------------------------
    */

    schemas.Account = new Schema({
        accountId: {
            type: String,
            required: true,
            unique: true,
            index: true
        },

        balance: {
            type: String,
            required: true,
            default: "0"
        },

        currency: {
            type: String,
            required: true,
            default: "BXS"
        },

        frozen: {
            type: Boolean,
            default: false
        },

        metadata: {
            type: Schema.Types.Mixed,
            default: {}
        }
    }, baseOptions);

    /*
    ------------------------------------------
    VAULT
    ------------------------------------------
    */

    schemas.Vault = new Schema({
        vaultId: {
            type: String,
            required: true,
            unique: true,
            index: true
        },

        balance: {
            type: String,
            required: true,
            default: "0"
        },

        currency: {
            type: String,
            required: true,
            default: "BXS"
        },

        frozen: {
            type: Boolean,
            default: false
        },

        metadata: {
            type: Schema.Types.Mixed,
            default: {}
        }
    }, baseOptions);

    /*
    ------------------------------------------
    RESERVE
    ------------------------------------------
    */

    schemas.Reserve = new Schema({
        reserveId: {
            type: String,
            required: true,
            unique: true,
            index: true
        },

        balance: {
            type: String,
            required: true,
            default: "0"
        },

        locked: {
            type: Boolean,
            default: true
        },

        currency: {
            type: String,
            required: true,
            default: "BXS"
        },

        metadata: {
            type: Schema.Types.Mixed,
            default: {}
        }
    }, baseOptions);

    /*
    ------------------------------------------
    WITHDRAWAL
    ------------------------------------------
    Compatible with withdrawals.js V3.2.0.
    ------------------------------------------
    */

    schemas.Withdrawal = new Schema({
        withdrawalId: {
            type: String,
            required: true,
            unique: true,
            index: true
        },

        operationId: {
            type: String,
            required: true,
            index: true
        },

        vaultId: {
            type: String,
            required: true,
            index: true
        },

        amount: {
            type: String,
            required: true
        },

        recipient: {
            type: String,
            required: true
        },

        // Legacy-compatible destination field.
        destination: {
            type: String,
            required: true
        },

        reason: {
            type: String,
            default: ""
        },

        priority: {
            type: String,
            enum: ["NORMAL", "HIGH"],
            default: "NORMAL"
        },

        currency: {
            type: String,
            required: true,
            default: "BXS"
        },

        riskScore: {
            type: Number,
            default: 0
        },

        executionAt: {
            type: Number,
            default: null
        },

        status: {
            type: String,
            enum: [
                "PENDING",
                "APPROVED",
                "REJECTED",
                "EXECUTING",
                "EXECUTED",
                "CANCELLED",
                "FAILED"
            ],
            default: "PENDING",
            index: true
        },

        multisigId: {
            type: String,
            default: null,
            index: true
        },

        executedAt: {
            type: Number,
            default: null
        },

        cancelledAt: {
            type: Number,
            default: null
        },

        cancelReason: {
            type: String,
            default: null
        },

        failureReason: {
            type: String,
            default: null
        },

        metadata: {
            type: Schema.Types.Mixed,
            default: {}
        }
    }, baseOptions);

    schemas.Withdrawal.index({
        status: 1,
        createdAt: -1
    });

    schemas.Withdrawal.index({
        vaultId: 1,
        status: 1
    });

    /*
    ------------------------------------------
    MULTISIG
    ------------------------------------------
    */

    schemas.Multisig = new Schema({
        proposalId: {
            type: String,
            required: true,
            unique: true,
            index: true
        },

        operationId: {
            type: String,
            required: true,
            index: true
        },

        amount: {
            type: String,
            required: true
        },

        threshold: {
            type: Number,
            required: true,
            min: 1
        },

        signers: {
            type: [String],
            default: []
        },

        approvals: {
            type: [String],
            default: []
        },

        rejections: {
            type: [String],
            default: []
        },

        status: {
            type: String,
            enum: [
                "PENDING",
                "APPROVED",
                "REJECTED",
                "EXECUTED",
                "CANCELLED"
            ],
            default: "PENDING",
            index: true
        },

        metadata: {
            type: Schema.Types.Mixed,
            default: {}
        }
    }, baseOptions);

    /*
    ------------------------------------------
    OPERATIONS
    ------------------------------------------
    */

    schemas.Operation = new Schema({
        operationId: {
            type: String,
            required: true,
            unique: true,
            index: true
        },

        idempotencyKey: {
            type: String,
            required: true,
            unique: true
        },

        type: {
            type: String,
            required: true
        },

        status: {
            type: String,
            enum: [
                "PENDING",
                "COMPLETED",
                "FAILED",
                "CANCELLED"
            ],
            default: "PENDING",
            index: true
        },

        amount: {
            type: String,
            default: null
        },

        result: {
            type: Schema.Types.Mixed,
            default: null
        },

        metadata: {
            type: Schema.Types.Mixed,
            default: {}
        }
    }, baseOptions);

    /*
    ------------------------------------------
    AUDIT
    ------------------------------------------
    */

    schemas.Audit = new Schema({
        eventId: {
            type: String,
            required: true,
            unique: true
        },

        sequence: {
            type: Number,
            required: true,
            unique: true
        },

        action: {
            type: String,
            required: true,
            index: true
        },

        actor: {
            type: String,
            default: "SYSTEM"
        },

        entityId: {
            type: String,
            default: null,
            index: true
        },

        details: {
            type: Schema.Types.Mixed,
            default: {}
        },

        previousHash: {
            type: String,
            default: null
        },

        hash: {
            type: String,
            required: true
        }
    }, baseOptions);

    /*
    ------------------------------------------
    AUDIT COUNTER
    ------------------------------------------
    */

    schemas.Counter = new Schema({
        _id: {
            type: String,
            required: true
        },

        sequence: {
            type: Number,
            required: true,
            default: 0
        }
    }, {
        versionKey: false,
        strict: true
    });

    /*
    ------------------------------------------
    RECONCILIATION
    ------------------------------------------
    */

    schemas.Reconciliation = new Schema({
        reconciliationId: {
            type: String,
            required: true,
            unique: true,
            index: true
        },

        status: {
            type: String,
            required: true,
            index: true
        },

        internalCount: {
            type: Number,
            default: 0
        },

        externalCount: {
            type: Number,
            default: 0
        },

        matchedCount: {
            type: Number,
            default: 0
        },

        discrepancyCount: {
            type: Number,
            default: 0
        },

        discrepancies: {
            type: [Schema.Types.Mixed],
            default: []
        },

        internalHash: {
            type: String,
            default: null
        },

        externalHash: {
            type: String,
            default: null
        },

        reportHash: {
            type: String,
            default: null
        },

        startedAt: {
            type: Date,
            default: null
        },

        completedAt: {
            type: Date,
            default: null
        },

        metadata: {
            type: Schema.Types.Mixed,
            default: {}
        }
    }, baseOptions);

    return schemas;
}

/*
====================================================
MODELS
====================================================
*/

function getModels(connection = mongoose) {
    const definitions = createSchemas();

    const definitionsMap = {
        Account: [
            COLLECTIONS.ACCOUNTS,
            definitions.Account
        ],

        Vault: [
            COLLECTIONS.VAULTS,
            definitions.Vault
        ],

        Reserve: [
            COLLECTIONS.RESERVES,
            definitions.Reserve
        ],

        Withdrawal: [
            COLLECTIONS.WITHDRAWALS,
            definitions.Withdrawal
        ],

        Multisig: [
            COLLECTIONS.MULTISIG,
            definitions.Multisig
        ],

        Operation: [
            COLLECTIONS.OPERATIONS,
            definitions.Operation
        ],

        Audit: [
            COLLECTIONS.AUDIT,
            definitions.Audit
        ],

        Counter: [
            COLLECTIONS.COUNTERS,
            definitions.Counter
        ],

        Reconciliation: [
            COLLECTIONS.RECONCILIATIONS,
            definitions.Reconciliation
        ]
    };

    const models = {};

    for (const [name, [collection, schema]] of Object.entries(definitionsMap)) {
        const modelName = `BXS_${name}`;

        models[name] =
            connection.models?.[modelName] ||
            connection.model(
                modelName,
                schema,
                collection
            );
    }

    return models;
}

/*
====================================================
TREASURY PERSISTENCE
====================================================
*/

class TreasuryPersistence {
    constructor(options = {}) {
        this.connection =
            options.connection || mongoose.connection;

        this.models =
            options.models || getModels(
                options.connection || mongoose
            );

        this.initialized = false;
    }

    /*
    ------------------------------------------
    INITIALIZE
    ------------------------------------------
    */

    async initialize() {
        if (this.connection.readyState !== 1) {
            throw new Error(
                "MongoDB connection is not ready."
            );
        }

        await Promise.all(
            Object.values(this.models).map(async model => {
                try {
                    await model.createCollection();
                } catch (error) {
                    if (!isDuplicateCollectionError(error)) {
                        throw error;
                    }
                }
            })
        );

        await Promise.all(
            Object.values(this.models).map(model =>
                model.createIndexes()
            )
        );

        this.initialized = true;

        return this.health();
    }

    _assertReady() {
        if (
            !this.initialized ||
            this.connection.readyState !== 1
        ) {
            throw new Error(
                "Treasury persistence is not initialized."
            );
        }
    }

    /*
    ------------------------------------------
    TRANSACTIONS
    ------------------------------------------
    */

    async transaction(callback) {
        this._assertReady();

        if (typeof callback !== "function") {
            throw new TypeError(
                "Transaction callback is required."
            );
        }

        const session =
            await this.connection.startSession();

        try {
            let result;

            await session.withTransaction(async () => {
                result = await callback(session);
            });

            return result;
        } finally {
            await session.endSession();
        }
    }

    /*
    ------------------------------------------
    ACCOUNTS
    ------------------------------------------
    */

    async getAccount(accountId, options = {}) {
        this._assertReady();

        return this.models.Account
            .findOne({ accountId })
            .session(options.session || null)
            .lean()
            .exec();
    }

    async saveAccount(data, options = {}) {
        this._assertReady();

        if (!data?.accountId) {
            throw new TypeError(
                "accountId is required."
            );
        }

        return this.models.Account.findOneAndUpdate(
            { accountId: data.accountId },
            {
                $set: {
                    balance: normalizeAmount(
                        data.balance ?? "0"
                    ),

                    currency: data.currency || "BXS",
                    frozen: Boolean(data.frozen),

                    metadata: normalizeObject(
                        data.metadata
                    )
                }
            },
            {
                upsert: true,
                new: true,
                runValidators: true,
                session: options.session
            }
        ).lean().exec();
    }

    /*
    ------------------------------------------
    VAULTS
    ------------------------------------------
    */

    async getVault(vaultId, options = {}) {
        this._assertReady();

        return this.models.Vault
            .findOne({ vaultId })
            .session(options.session || null)
            .lean()
            .exec();
    }

    async saveVault(data, options = {}) {
        this._assertReady();

        if (!data?.vaultId) {
            throw new TypeError(
                "vaultId is required."
            );
        }

        return this.models.Vault.findOneAndUpdate(
            { vaultId: data.vaultId },
            {
                $set: {
                    balance: normalizeAmount(
                        data.balance ?? "0"
                    ),

                    currency: data.currency || "BXS",
                    frozen: Boolean(data.frozen),

                    metadata: normalizeObject(
                        data.metadata
                    )
                }
            },
            {
                upsert: true,
                new: true,
                runValidators: true,
                session: options.session
            }
        ).lean().exec();
    }

    /*
    ------------------------------------------
    RESERVES
    ------------------------------------------
    */

    async getReserve(reserveId, options = {}) {
        this._assertReady();

        return this.models.Reserve
            .findOne({ reserveId })
            .session(options.session || null)
            .lean()
            .exec();
    }

    async saveReserve(data, options = {}) {
        this._assertReady();

        if (!data?.reserveId) {
            throw new TypeError(
                "reserveId is required."
            );
        }

        return this.models.Reserve.findOneAndUpdate(
            { reserveId: data.reserveId },
            {
                $set: {
                    balance: normalizeAmount(
                        data.balance ?? "0"
                    ),

                    locked: Boolean(data.locked),
                    currency: data.currency || "BXS",

                    metadata: normalizeObject(
                        data.metadata
                    )
                }
            },
            {
                upsert: true,
                new: true,
                runValidators: true,
                session: options.session
            }
        ).lean().exec();
    }

    /*
    ------------------------------------------
    WITHDRAWALS
    ------------------------------------------
    Compatible with withdrawals.js V3.2.0.
    ------------------------------------------
    */

    async createWithdrawal(data, options = {}) {
        this._assertReady();

        const withdrawalId =
            data?.withdrawalId || data?.id;

        const recipient =
            data?.recipient || data?.destination;

        const destination =
            data?.destination || data?.recipient;

        if (!withdrawalId) {
            throw new TypeError(
                "withdrawalId or id is required."
            );
        }

        if (!data?.vaultId) {
            throw new TypeError(
                "vaultId is required."
            );
        }

        if (!recipient || !destination) {
            throw new TypeError(
                "recipient or destination is required."
            );
        }

        const record = {
            withdrawalId,

            // Defaults to withdrawalId for compatibility
            // with the current withdrawals engine.
            operationId:
                data.operationId || withdrawalId,

            vaultId: data.vaultId,

            amount: normalizeAmount(data.amount),

            recipient,
            destination,

            reason: data.reason || "",

            priority: data.priority || "NORMAL",

            currency: data.currency || "BXS",

            riskScore: Number(data.riskScore || 0),

            executionAt: data.executionAt ?? null,

            status: data.status || "PENDING",

            multisigId:
                data.multisigId || withdrawalId,

            executedAt: data.executedAt ?? null,

            cancelledAt: data.cancelledAt ?? null,

            cancelReason: data.cancelReason ?? null,

            failureReason: data.failureReason ?? null,

            metadata: normalizeObject(data.metadata)
        };

        const created = await this.models.Withdrawal.create(
            [record],
            {
                session: options.session
            }
        );

        return created[0].toObject();
    }

    async getWithdrawal(withdrawalId, options = {}) {
        this._assertReady();

        return this.models.Withdrawal
            .findOne({ withdrawalId })
            .session(options.session || null)
            .lean()
            .exec();
    }

    async updateWithdrawal(
        withdrawalId,
        changes = {},
        options = {}
    ) {
        this._assertReady();

        const allowed = [
            "status",
            "multisigId",
            "metadata",
            "executedAt",
            "cancelledAt",
            "cancelReason",
            "failureReason",
            "executionAt",
            "riskScore",
            "priority",
            "reason"
        ];

        const update = {};

        for (const key of allowed) {
            if (
                Object.prototype.hasOwnProperty.call(
                    changes,
                    key
                )
            ) {
                update[key] = changes[key];
            }
        }

        if (Object.keys(update).length === 0) {
            throw new TypeError(
                "No valid withdrawal fields supplied."
            );
        }

        if (
            Object.prototype.hasOwnProperty.call(
                update,
                "metadata"
            )
        ) {
            update.metadata = normalizeObject(
                update.metadata
            );
        }

        const filter = { withdrawalId };

        if (options.expectedStatus) {
            filter.status = options.expectedStatus;
        }

        if (options.allowedStatuses) {
            filter.status = {
                $in: options.allowedStatuses
            };
        }

        return this.models.Withdrawal
            .findOneAndUpdate(
                filter,
                { $set: update },
                {
                    new: true,
                    runValidators: true,
                    session: options.session
                }
            )
            .lean()
            .exec();
    }

    async listWithdrawals(options = {}) {
        this._assertReady();

        const query = {};

        if (options.status) {
            query.status = options.status;
        }

        if (options.vaultId) {
            query.vaultId = options.vaultId;
        }

        if (options.withdrawalId) {
            query.withdrawalId = options.withdrawalId;
        }

        if (options.from || options.to) {
            query.createdAt = {};

            const from = normalizeDate(
                options.from,
                "from"
            );

            const to = normalizeDate(
                options.to,
                "to"
            );

            if (from) {
                query.createdAt.$gte = from;
            }

            if (to) {
                query.createdAt.$lte = to;
            }
        }

        const limit = Math.min(
            Math.max(Number(options.limit) || 100, 1),
            1000
        );

        const offset = Math.max(
            Number(options.offset) || 0,
            0
        );

        return this.models.Withdrawal
            .find(query)
            .sort({ createdAt: -1 })
            .skip(offset)
            .limit(limit)
            .lean()
            .exec();
    }

    /*
    ------------------------------------------
    MULTISIG
    ------------------------------------------
    */

    async createMultisigProposal(data, options = {}) {
        this._assertReady();

        if (!data?.proposalId || !data?.operationId) {
            throw new TypeError(
                "proposalId and operationId are required."
            );
        }

        const created = await this.models.Multisig.create(
            [{
                proposalId: data.proposalId,
                operationId: data.operationId,

                amount: normalizeAmount(data.amount),

                threshold: data.threshold,

                signers: data.signers || [],
                approvals: [],
                rejections: [],

                status: "PENDING",

                metadata: normalizeObject(data.metadata)
            }],
            {
                session: options.session
            }
        );

        return created[0].toObject();
    }

    async getMultisigProposal(proposalId, options = {}) {
        this._assertReady();

        return this.models.Multisig
            .findOne({ proposalId })
            .session(options.session || null)
            .lean()
            .exec();
    }

    async updateMultisigProposal(
        proposalId,
        changes = {},
        options = {}
    ) {
        this._assertReady();

        const allowed = [
            "approvals",
            "rejections",
            "status",
            "metadata"
        ];

        const update = {};

        for (const key of allowed) {
            if (
                Object.prototype.hasOwnProperty.call(
                    changes,
                    key
                )
            ) {
                update[key] = changes[key];
            }
        }

        if (Object.keys(update).length === 0) {
            throw new TypeError(
                "No valid Multisig fields supplied."
            );
        }

        return this.models.Multisig
            .findOneAndUpdate(
                { proposalId },
                { $set: update },
                {
                    new: true,
                    runValidators: true,
                    session: options.session
                }
            )
            .lean()
            .exec();
    }

    /*
    ------------------------------------------
    OPERATIONS / IDEMPOTENCY
    ------------------------------------------
    */

    async createOperation(data, options = {}) {
        this._assertReady();

        if (!data?.idempotencyKey) {
            throw new TypeError(
                "idempotencyKey is required."
            );
        }

        if (!data?.type) {
            throw new TypeError(
                "Operation type is required."
            );
        }

        const created = await this.models.Operation.create(
            [{
                operationId:
                    data.operationId || createId("op"),

                idempotencyKey: data.idempotencyKey,

                type: data.type,

                status: data.status || "PENDING",

                amount: data.amount === undefined ||
                    data.amount === null
                    ? null
                    : normalizeAmount(data.amount),

                result: data.result ?? null,

                metadata: normalizeObject(data.metadata)
            }],
            {
                session: options.session
            }
        );

        return created[0].toObject();
    }

    async getOperationByKey(idempotencyKey, options = {}) {
        this._assertReady();

        return this.models.Operation
            .findOne({ idempotencyKey })
            .session(options.session || null)
            .lean()
            .exec();
    }

    async updateOperation(operationId, changes = {}, options = {}) {
        this._assertReady();

        const allowed = [
            "status",
            "result",
            "metadata"
        ];

        const update = {};

        for (const key of allowed) {
            if (
                Object.prototype.hasOwnProperty.call(
                    changes,
                    key
                )
            ) {
                update[key] = changes[key];
            }
        }

        if (Object.keys(update).length === 0) {
            throw new TypeError(
                "No valid operation fields supplied."
            );
        }

        if (
            Object.prototype.hasOwnProperty.call(
                update,
                "metadata"
            )
        ) {
            update.metadata = normalizeObject(
                update.metadata
            );
        }

        return this.models.Operation
            .findOneAndUpdate(
                { operationId },
                { $set: update },
                {
                    new: true,
                    runValidators: true,
                    session: options.session
                }
            )
            .lean()
            .exec();
    }

    /*
    ------------------------------------------
    AUDIT
    ------------------------------------------
    */

    async appendAudit(data, options = {}) {
        this._assertReady();

        if (
            !data ||
            typeof data.action !== "string" ||
            !data.action.trim()
        ) {
            throw new TypeError(
                "Audit action is required."
            );
        }

        const session = options.session || null;

        /*
         * Atomic sequence allocation.
         * For concurrent audit writes, use this method
         * inside a transaction on a replica set.
         */

        const counter = await this.models.Counter
            .findOneAndUpdate(
                { _id: "audit_sequence" },
                { $inc: { sequence: 1 } },
                {
                    upsert: true,
                    new: true,
                    session
                }
            )
            .lean()
            .exec();

        const previous = await this.models.Audit
            .findOne({})
            .sort({ sequence: -1 })
            .session(session)
            .lean()
            .exec();

        const payload = {
            eventId: data.eventId || createId("audit"),

            sequence: counter.sequence,

            action: data.action,

            actor: data.actor || "SYSTEM",

            entityId: data.entityId || null,

            details: normalizeObject(data.details),

            previousHash: previous?.hash || null
        };

        const record = {
            ...payload,
            hash: hashAuditEvent(payload)
        };

        const created = await this.models.Audit.create(
            [record],
            { session }
        );

        return created[0].toObject();
    }

    async listAudit(options = {}) {
        this._assertReady();

        const query = {};

        if (options.action) {
            query.action = options.action;
        }

        if (options.entityId) {
            query.entityId = options.entityId;
        }

        if (options.from || options.to) {
            query.createdAt = {};

            const from = normalizeDate(
                options.from,
                "from"
            );

            const to = normalizeDate(
                options.to,
                "to"
            );

            if (from) {
                query.createdAt.$gte = from;
            }

            if (to) {
                query.createdAt.$lte = to;
            }
        }

        const limit = Math.min(
            Math.max(Number(options.limit) || 100, 1),
            1000
        );

        const offset = Math.max(
            Number(options.offset) || 0,
            0
        );

        return this.models.Audit
            .find(query)
            .sort({ sequence: -1 })
            .skip(offset)
            .limit(limit)
            .lean()
            .exec();
    }

    async verifyAuditChain() {
        this._assertReady();

        const records = await this.models.Audit
            .find({})
            .sort({ sequence: 1 })
            .lean()
            .exec();

        let previousHash = null;
        let expectedSequence = 1;

        for (const record of records) {
            const payload = {
                eventId: record.eventId,
                sequence: record.sequence,
                action: record.action,
                actor: record.actor,
                entityId: record.entityId,
                details: record.details,
                previousHash: record.previousHash
            };

            const expectedHash = hashAuditEvent(payload);

            if (
                record.sequence !== expectedSequence ||
                record.previousHash !== previousHash ||
                record.hash !== expectedHash
            ) {
                return {
                    valid: false,
                    sequence: record.sequence,
                    expectedSequence
                };
            }

            previousHash = record.hash;
            expectedSequence += 1;
        }

        return {
            valid: true,
            count: records.length,
            lastHash: previousHash
        };
    }

    /*
    ------------------------------------------
    RECONCILIATION
    ------------------------------------------
    */

    async saveReconciliation(report, options = {}) {
        this._assertReady();

        if (!report || typeof report !== "object") {
            throw new TypeError(
                "Reconciliation report is required."
            );
        }

        const reconciliationId =
            report.reconciliationId ||
            report.id ||
            createId("reconciliation");

        const record = {
            reconciliationId,

            status: report.status || "COMPLETED",

            internalCount: Number(
                report.internalCount || 0
            ),

            externalCount: Number(
                report.externalCount || 0
            ),

            matchedCount: Number(
                report.matchedCount || 0
            ),

            discrepancyCount: Number(
                report.discrepancyCount || 0
            ),

            discrepancies: Array.isArray(report.discrepancies)
                ? report.discrepancies
                : [],

            internalHash: report.internalHash || null,

            externalHash: report.externalHash || null,

            reportHash: report.hash || report.reportHash || null,

            startedAt: normalizeDate(
                report.startedAt,
                "startedAt"
            ),

            completedAt: normalizeDate(
                report.completedAt,
                "completedAt"
            ),

            metadata: normalizeObject(report.metadata)
        };

        return this.models.Reconciliation
            .findOneAndUpdate(
                { reconciliationId },
                { $set: record },
                {
                    upsert: true,
                    new: true,
                    runValidators: true,
                    session: options.session
                }
            )
            .lean()
            .exec();
    }

    async getReconciliation(reconciliationId, options = {}) {
        this._assertReady();

        return this.models.Reconciliation
            .findOne({ reconciliationId })
            .session(options.session || null)
            .lean()
            .exec();
    }

    async listReconciliations(options = {}) {
        this._assertReady();

        const query = {};

        if (options.status) {
            query.status = options.status;
        }

        const limit = Math.min(
            Math.max(Number(options.limit) || 100, 1),
            1000
        );

        const offset = Math.max(
            Number(options.offset) || 0,
            0
        );

        return this.models.Reconciliation
            .find(query)
            .sort({ createdAt: -1 })
            .skip(offset)
            .limit(limit)
            .lean()
            .exec();
    }

    /*
    ------------------------------------------
    HEALTH
    ------------------------------------------
    */

    async health() {
        const connected =
            this.connection.readyState === 1;

        return {
            version: VERSION,

            initialized: this.initialized,

            connected,

            storageMode: "mongodb",

            durable: false,

            transactionSupport:
                connected
                    ? "REQUIRES_REPLICA_SET_OR_SHARDED_CLUSTER"
                    : "UNAVAILABLE",

            timestamp: Date.now()
        };
    }
}

/*
====================================================
EXPORTS
====================================================
*/

module.exports = {
    VERSION,
    COLLECTIONS,
    TreasuryPersistence,
    createSchemas,
    getModels,
    normalizeAmount,
    hashAuditEvent
};
