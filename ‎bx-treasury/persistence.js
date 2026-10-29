
'use strict';

/**
 * BXS Network — Treasury Persistence Layer
 * File: bx-treasury/persistence.js
 * Version: 3.0.0
 *
 * MongoDB / Mongoose persistence adapter.
 *
 * Features:
 * - Persistent treasury records
 * - Vault and reserve storage
 * - Withdrawal and multisig records
 * - Idempotency keys
 * - Audit event storage
 * - MongoDB transaction support
 *
 * Requires an existing Mongoose connection.
 */

const mongoose = require('mongoose');
const crypto = require('crypto');

const VERSION = '3.0.0';

const COLLECTIONS = Object.freeze({
  ACCOUNTS: 'treasury_accounts',
  VAULTS: 'treasury_vaults',
  RESERVES: 'treasury_reserves',
  WITHDRAWALS: 'treasury_withdrawals',
  MULTISIG: 'treasury_multisig',
  OPERATIONS: 'treasury_operations',
  AUDIT: 'treasury_audit'
});

const schemas = {};

function createSchemas() {
  if (schemas.Account) return schemas;

  const { Schema } = mongoose;

  const baseOptions = {
    timestamps: true,
    versionKey: false,
    strict: true
  };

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
      default: '0'
    },
    currency: {
      type: String,
      required: true,
      default: 'BXS'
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
      default: '0'
    },
    currency: {
      type: String,
      required: true,
      default: 'BXS'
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
      default: '0'
    },
    locked: {
      type: Boolean,
      default: true
    },
    currency: {
      type: String,
      required: true,
      default: 'BXS'
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {}
    }
  }, baseOptions);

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
    amount: {
      type: String,
      required: true
    },
    destination: {
      type: String,
      required: true
    },
    currency: {
      type: String,
      required: true,
      default: 'BXS'
    },
    status: {
      type: String,
      enum: [
        'PENDING',
        'APPROVED',
        'REJECTED',
        'EXECUTING',
        'EXECUTED',
        'CANCELLED',
        'FAILED'
      ],
      default: 'PENDING',
      index: true
    },
    multisigId: {
      type: String,
      default: null,
      index: true
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {}
    }
  }, baseOptions);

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
        'PENDING',
        'APPROVED',
        'REJECTED',
        'EXECUTED',
        'CANCELLED'
      ],
      default: 'PENDING',
      index: true
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {}
    }
  }, baseOptions);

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
        'PENDING',
        'COMPLETED',
        'FAILED',
        'CANCELLED'
      ],
      default: 'PENDING',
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

  schemas.Audit = new Schema({
    eventId: {
      type: String,
      required: true,
      unique: true,
      index: true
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
      default: 'SYSTEM'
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

  return schemas;
}

function getModels() {
  const definitions = createSchemas();

  const definitionsMap = {
    Account: [COLLECTIONS.ACCOUNTS, definitions.Account],
    Vault: [COLLECTIONS.VAULTS, definitions.Vault],
    Reserve: [COLLECTIONS.RESERVES, definitions.Reserve],
    Withdrawal: [COLLECTIONS.WITHDRAWALS, definitions.Withdrawal],
    Multisig: [COLLECTIONS.MULTISIG, definitions.Multisig],
    Operation: [COLLECTIONS.OPERATIONS, definitions.Operation],
    Audit: [COLLECTIONS.AUDIT, definitions.Audit]
  };

  const models = {};

  for (const [name, [collection, schema]] of Object.entries(definitionsMap)) {
    models[name] = mongoose.models[`BXS_${name}`] ||
      mongoose.model(`BXS_${name}`, schema, collection);
  }

  return models;
}

function normalizeAmount(value, field = 'amount') {
  let amount;

  try {
    amount = BigInt(value);
  } catch {
    throw new TypeError(`${field} must be a valid integer amount.`);
  }

  if (amount < 0n) {
    throw new RangeError(`${field} cannot be negative.`);
  }

  return amount.toString();
}

function createId(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

function hashAuditEvent(payload) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex');
}

class TreasuryPersistence {
  constructor(options = {}) {
    this.models = options.models || getModels();
    this.connection = options.connection || mongoose.connection;
    this.initialized = false;
  }

  async initialize() {
    if (this.connection.readyState !== 1) {
      throw new Error('MongoDB connection is not ready.');
    }

    await Promise.all(
      Object.values(this.models).map(model =>
        model.createCollection().catch(error => {
          if (error.codeName !== 'NamespaceExists') {
            throw error;
          }
        })
      )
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
    if (!this.initialized || this.connection.readyState !== 1) {
      throw new Error('Treasury persistence is not initialized.');
    }
  }

  async transaction(callback) {
    this._assertReady();

    const session = await this.connection.startSession();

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

  async getAccount(accountId, options = {}) {
    this._assertReady();

    return this.models.Account.findOne({ accountId })
      .session(options.session || null)
      .lean()
      .exec();
  }

  async saveAccount(data, options = {}) {
    this._assertReady();

    if (!data?.accountId) {
      throw new TypeError('accountId is required.');
    }

    const update = {
      balance: normalizeAmount(data.balance ?? '0'),
      currency: data.currency || 'BXS',
      frozen: Boolean(data.frozen),
      metadata: data.metadata || {}
    };

    return this.models.Account.findOneAndUpdate(
      { accountId: data.accountId },
      { $set: update },
      {
        upsert: true,
        new: true,
        runValidators: true,
        session: options.session
      }
    ).lean().exec();
  }

  async getVault(vaultId, options = {}) {
    this._assertReady();

    return this.models.Vault.findOne({ vaultId })
      .session(options.session || null)
      .lean()
      .exec();
  }

  async saveVault(data, options = {}) {
    this._assertReady();

    if (!data?.vaultId) {
      throw new TypeError('vaultId is required.');
    }

    return this.models.Vault.findOneAndUpdate(
      { vaultId: data.vaultId },
      {
        $set: {
          balance: normalizeAmount(data.balance ?? '0'),
          currency: data.currency || 'BXS',
          frozen: Boolean(data.frozen),
          metadata: data.metadata || {}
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

  async getReserve(reserveId, options = {}) {
    this._assertReady();

    return this.models.Reserve.findOne({ reserveId })
      .session(options.session || null)
      .lean()
      .exec();
  }

  async saveReserve(data, options = {}) {
    this._assertReady();

    if (!data?.reserveId) {
      throw new TypeError('reserveId is required.');
    }

    return this.models.Reserve.findOneAndUpdate(
      { reserveId: data.reserveId },
      {
        $set: {
          balance: normalizeAmount(data.balance ?? '0'),
          locked: Boolean(data.locked),
          currency: data.currency || 'BXS',
          metadata: data.metadata || {}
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

  async createWithdrawal(data, options = {}) {
    this._assertReady();

    if (!data?.withdrawalId || !data?.operationId || !data?.destination) {
      throw new TypeError(
        'withdrawalId, operationId and destination are required.'
      );
    }

    return this.models.Withdrawal.create([{
      withdrawalId: data.withdrawalId,
      operationId: data.operationId,
      amount: normalizeAmount(data.amount),
      destination: data.destination,
      currency: data.currency || 'BXS',
      status: data.status || 'PENDING',
      multisigId: data.multisigId || null,
      metadata: data.metadata || {}
    }], {
      session: options.session
    }).then(result => result[0].toObject());
  }

  async getWithdrawal(withdrawalId, options = {}) {
    this._assertReady();

    return this.models.Withdrawal.findOne({ withdrawalId })
      .session(options.session || null)
      .lean()
      .exec();
  }

  async updateWithdrawal(withdrawalId, changes, options = {}) {
    this._assertReady();

    const allowed = [
      'status',
      'multisigId',
      'metadata'
    ];

    const update = {};

    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(changes, key)) {
        update[key] = changes[key];
      }
    }

    if (Object.keys(update).length === 0) {
      throw new TypeError('No valid withdrawal fields supplied.');
    }

    return this.models.Withdrawal.findOneAndUpdate(
      {
        withdrawalId,
        ...(options.expectedStatus
          ? { status: options.expectedStatus }
          : {})
      },
      { $set: update },
      {
        new: true,
        runValidators: true,
        session: options.session
      }
    ).lean().exec();
  }

  async createMultisigProposal(data, options = {}) {
    this._assertReady();

    if (!data?.proposalId || !data?.operationId) {
      throw new TypeError('proposalId and operationId are required.');
    }

    return this.models.Multisig.create([{
      proposalId: data.proposalId,
      operationId: data.operationId,
      amount: normalizeAmount(data.amount),
      threshold: data.threshold,
      signers: data.signers || [],
      approvals: [],
      rejections: [],
      status: 'PENDING',
      metadata: data.metadata || {}
    }], {
      session: options.session
    }).then(result => result[0].toObject());
  }

  async getMultisigProposal(proposalId, options = {}) {
    this._assertReady();

    return this.models.Multisig.findOne({ proposalId })
      .session(options.session || null)
      .lean()
      .exec();
  }

  async createOperation(data, options = {}) {
    this._assertReady();

    const idempotencyKey = data?.idempotencyKey;

    if (!idempotencyKey) {
      throw new TypeError('idempotencyKey is required.');
    }

    return this.models.Operation.create([{
      operationId: data.operationId || createId('op'),
      idempotencyKey,
      type: data.type,
      status: data.status || 'PENDING',
      amount: data.amount === undefined
        ? null
        : normalizeAmount(data.amount),
      metadata: data.metadata || {}
    }], {
      session: options.session
    }).then(result => result[0].toObject());
  }

  async getOperationByKey(idempotencyKey, options = {}) {
    this._assertReady();

    return this.models.Operation.findOne({ idempotencyKey })
      .session(options.session || null)
      .lean()
      .exec();
  }

  async appendAudit(data, options = {}) {
    this._assertReady();

    if (!data?.action) {
      throw new TypeError('Audit action is required.');
    }

    const session = options.session || null;

    const previous = await this.models.Audit.findOne({})
      .sort({ sequence: -1 })
      .session(session)
      .lean()
      .exec();

    const payload = {
      eventId: data.eventId || createId('audit'),
      sequence: (previous?.sequence || 0) + 1,
      action: data.action,
      actor: data.actor || 'SYSTEM',
      entityId: data.entityId || null,
      details: data.details || {},
      previousHash: previous?.hash || null
    };

    const hash = hashAuditEvent(payload);

    const record = {
      ...payload,
      hash
    };

    const created = await this.models.Audit.create(
      [record],
      { session }
    );

    return created[0].toObject();
  }

  async listAudit(options = {}) {
    this._assertReady();

    const limit = Math.min(
      Math.max(Number(options.limit) || 100, 1),
      1000
    );

    const query = {};

    if (options.action) {
      query.action = options.action;
    }

    if (options.entityId) {
      query.entityId = options.entityId;
    }

    return this.models.Audit.find(query)
      .sort({ sequence: -1 })
      .limit(limit)
      .lean()
      .exec();
  }

  async verifyAuditChain(options = {}) {
    this._assertReady();

    const records = await this.models.Audit.find({})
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
          sequence: record.sequence
        };
      }

      previousHash = record.hash;
      expectedSequence += 1;
    }

    return {
      valid: true,
      count: records.length
    };
  }

  async health() {
    return {
      version: VERSION,
      initialized: this.initialized,
      connected: this.connection.readyState === 1,
      storageMode: 'mongodb',
      durable: this.initialized &&
        this.connection.readyState === 1
    };
  }
}

module.exports = {
  VERSION,
  COLLECTIONS,
  TreasuryPersistence,
  createSchemas,
  getModels,
  normalizeAmount
};
