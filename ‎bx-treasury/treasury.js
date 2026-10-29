
'use strict';

/**
 * BXS Network — Treasury Engine
 * File: bx-treasury/treasury.js
 * Version: 3.3.0
 *
 * Treasury orchestration engine.
 *
 * Security principles:
 * - Fail-closed operation.
 * - Dependency validation.
 * - Audit before and after sensitive operations.
 * - In-process operation locking.
 * - Emergency lock.
 * - Withdrawal approval verification.
 * - No automatic retry after uncertain settlement.
 *
 * IMPORTANT:
 * This engine does not provide:
 * - Distributed locking.
 * - Blockchain settlement finality.
 * - Cryptographic signer verification.
 * - Independent audit anchoring.
 * - Guaranteed atomicity across external systems.
 */

const EventEmitter = require('events');

const VERSION = '3.3.0';

class TreasuryEngine extends EventEmitter {
  constructor(options = {}) {
    super();

    if (!options || typeof options !== 'object') {
      throw new TypeError('Treasury options must be an object.');
    }

    const required = [
      'state',
      'vault',
      'reserve',
      'multisig',
      'withdrawals',
      'audit'
    ];

    for (const name of required) {
      if (!options[name]) {
        throw new TypeError(
          `Treasury dependency required: ${name}`
        );
      }
    }

    this.state = options.state;
    this.vault = options.vault;
    this.reserve = options.reserve;
    this.multisig = options.multisig;
    this.withdrawals = options.withdrawals;
    this.audit = options.audit;

    this.config = options.config || {};

    this.running = false;
    this.starting = false;
    this.stopping = false;
    this.emergencyLocked = false;

    this.storageMode = 'UNVERIFIED';
    this.custodyReady = false;

    this.operations = new Set();
    this.createdAt = Date.now();

    this._validateDependencies();
  }

  /*
   * DEPENDENCY VALIDATION
   */

  _validateDependencies() {
    const methods = {
      state: [
        'totalBalance',
        'allocate',
        'statistics'
      ],

      vault: [
        'balance',
        'createVault',
        'freeze',
        'unfreeze',
        'list',
        'statistics'
      ],

      reserve: [
        'allocate',
        'release',
        'balance',
        'statistics'
      ],

      multisig: [
        'approve',
        'ready',
        'statistics'
      ],

      withdrawals: [
        'request',
        'execute',
        'statistics'
      ],

      audit: [
        'record',
        'search'
      ]
    };

    for (const [dependency, names] of Object.entries(methods)) {
      for (const name of names) {
        if (typeof this[dependency][name] !== 'function') {
          throw new TypeError(
            `Invalid dependency: ${dependency}.${name}()`
          );
        }
      }
    }
  }

  /*
   * SECURITY GUARDS
   */

  _assertRunning() {
    if (!this.running) {
      throw new Error('Treasury is not running.');
    }
  }

  _assertOperational() {
    this._assertRunning();

    if (this.emergencyLocked) {
      throw new Error('Treasury is emergency locked.');
    }
  }

  _assertUnlocked() {
    if (this.emergencyLocked) {
      throw new Error('Treasury is emergency locked.');
    }
  }

  /*
   * OPERATION LOCK
   *
   * This lock protects only this Node.js process.
   */

  async _exclusive(key, operation) {
    if (this.operations.has(key)) {
      throw new Error(
        `Conflicting Treasury operation: ${key}`
      );
    }

    this.operations.add(key);

    try {
      return await operation();
    } finally {
      this.operations.delete(key);
    }
  }

  /*
   * AUDIT
   */

  async _audit(event) {
    try {
      return await this.audit.record({
        actor: 'SYSTEM',
        ...event,
        timestamp: Date.now()
      });
    } catch (error) {
      this.emergencyLocked = true;

      this.emit('treasury.audit.failure', {
        message: error.message,
        timestamp: Date.now()
      });

      throw new Error(
        'Treasury audit failure: operations locked.'
      );
    }
  }

  /*
   * LIFECYCLE
   */

  async start() {
    if (this.running) {
      return true;
    }

    if (this.starting) {
      throw new Error('Treasury is already starting.');
    }

    if (this.emergencyLocked) {
      throw new Error(
        'Treasury cannot start while emergency locked.'
      );
    }

    this.starting = true;

    try {
      await this._audit({
        type: 'TREASURY_STARTING',
        metadata: {
          version: VERSION
        }
      });

      // Start the withdrawal engine when supported.
      if (typeof this.withdrawals.start === 'function') {
        await this.withdrawals.start();
      }

      await this._audit({
        type: 'TREASURY_STARTED',
        metadata: {
          version: VERSION
        }
      });

      this.running = true;

      this.emit('treasury.started', {
        version: VERSION,
        timestamp: Date.now()
      });

      return true;
    } catch (error) {
      this.running = false;

      this.emit('treasury.start.failure', {
        message: error.message
      });

      throw error;
    } finally {
      this.starting = false;
    }
  }

  async stop() {
    if (!this.running) {
      return true;
    }

    if (this.stopping) {
      throw new Error('Treasury is already stopping.');
    }

    this.stopping = true;

    try {
      if (this.operations.size > 0) {
        throw new Error(
          'Cannot stop Treasury while operations are active.'
        );
      }

      await this._audit({
        type: 'TREASURY_STOPPING'
      });

      if (typeof this.withdrawals.stop === 'function') {
        await this.withdrawals.stop();
      }

      await this._audit({
        type: 'TREASURY_STOPPED'
      });

      this.running = false;

      this.emit('treasury.stopped', {
        timestamp: Date.now()
      });

      return true;
    } finally {
      this.stopping = false;
    }
  }

  /*
   * BALANCES
   */

  async totalBalance() {
    this._assertRunning();

    return this.state.totalBalance();
  }

  async vaultBalance(vaultId) {
    this._assertRunning();

    return this.vault.balance(vaultId);
  }

  /*
   * ALLOCATIONS
   */

  async allocate(allocation, amount, metadata = {}) {
    this._assertOperational();

    if (
      typeof allocation !== 'string' ||
      !allocation.trim()
    ) {
      throw new TypeError('Invalid allocation identifier.');
    }

    return this._exclusive(
      `allocation:${allocation}`,
      async () => {
        await this._audit({
          type: 'TREASURY_ALLOCATION_REQUESTED',
          allocation,
          amount: String(amount),
          metadata
        });

        const result = await this.state.allocate(
          allocation,
          amount,
          metadata
        );

        await this._audit({
          type: 'TREASURY_ALLOCATION_COMPLETED',
          allocation,
          amount: String(amount)
        });

        this.emit('treasury.allocation', {
          allocation,
          amount: String(amount)
        });

        return result;
      }
    );
  }

  /*
   * RESERVES
   */

  async createReserve(name, amount) {
    this._assertOperational();

    if (typeof name !== 'string' || !name.trim()) {
      throw new TypeError('Invalid reserve name.');
    }

    return this._exclusive(
      `reserve:${name}`,
      async () => {
        await this._audit({
          type: 'RESERVE_ALLOCATION_REQUESTED',
          name,
          amount: String(amount)
        });

        const result = await this.reserve.allocate(
          name,
          amount
        );

        await this._audit({
          type: 'RESERVE_ALLOCATION_COMPLETED',
          name,
          amount: String(amount)
        });

        return result;
      }
    );
  }

  async releaseReserve(name, amount) {
    this._assertOperational();

    if (typeof name !== 'string' || !name.trim()) {
      throw new TypeError('Invalid reserve name.');
    }

    return this._exclusive(
      `reserve:${name}`,
      async () => {
        await this._audit({
          type: 'RESERVE_RELEASE_REQUESTED',
          name,
          amount: String(amount)
        });

        const result = await this.reserve.release(
          name,
          amount
        );

        await this._audit({
          type: 'RESERVE_RELEASE_COMPLETED',
          name,
          amount: String(amount)
        });

        return result;
      }
    );
  }

  async reserveBalance(name) {
    this._assertRunning();

    return this.reserve.balance(name);
  }

  /*
   * WITHDRAWAL REQUEST
   */

  async requestWithdrawal(payload) {
    this._assertOperational();

    if (
      !payload ||
      typeof payload !== 'object' ||
      Array.isArray(payload)
    ) {
      throw new TypeError('Invalid withdrawal payload.');
    }

    const vaultId = payload.vaultId;

    if (
      typeof vaultId !== 'string' ||
      !vaultId.trim()
    ) {
      throw new TypeError('Withdrawal vaultId is required.');
    }

    return this._exclusive(
      `withdrawal:${vaultId}`,
      async () => {
        await this._audit({
          type: 'WITHDRAWAL_REQUESTED',
          vaultId,
          amount: String(payload.amount)
        });

        const request = await this.withdrawals.request(payload);

        if (!request || !request.id) {
          this.emergencyLocked = true;

          throw new Error(
            'Withdrawal engine returned an invalid request.'
          );
        }

        await this._audit({
          type: 'WITHDRAWAL_CREATED',
          requestId: request.id,
          vaultId,
          amount: String(request.amount)
        });

        this.emit('treasury.withdrawal.requested', request);

        return request;
      }
    );
  }

  /*
   * MULTISIG APPROVAL
   */

  async approveWithdrawal(requestId, signer) {
    this._assertOperational();

    if (
      typeof requestId !== 'string' ||
      !requestId.trim()
    ) {
      throw new TypeError('Invalid withdrawal request ID.');
    }

    if (
      typeof signer !== 'string' ||
      !signer.trim()
    ) {
      throw new TypeError('Invalid signer.');
    }

    return this._exclusive(
      `approval:${requestId}:${signer}`,
      async () => {
        await this._audit({
          type: 'WITHDRAWAL_APPROVAL_REQUESTED',
          requestId,
          actor: signer
        });

        const result = await this.multisig.approve(
          requestId,
          signer
        );

        await this._audit({
          type: 'WITHDRAWAL_APPROVED',
          requestId,
          actor: signer
        });

        this.emit('treasury.withdrawal.approved', {
          requestId,
          signer
        });

        return result;
      }
    );
  }

  /*
   * WITHDRAWAL EXECUTION
   */

  async executeWithdrawal(requestId) {
    this._assertOperational();

    if (
      typeof requestId !== 'string' ||
      !requestId.trim()
    ) {
      throw new TypeError('Invalid withdrawal request ID.');
    }

    return this._exclusive(
      `execution:${requestId}`,
      async () => {
        const ready = await this.multisig.ready(requestId);

        if (!ready) {
          throw new Error(
            'Multisig threshold not reached.'
          );
        }

        await this._audit({
          type: 'WITHDRAWAL_EXECUTION_REQUESTED',
          requestId
        });

        let result;

        try {
          result = await this.withdrawals.execute(requestId);
        } catch (error) {
          // The withdrawal engine may have partially progressed.
          // Do not retry automatically.
          try {
            await this._audit({
              type: 'WITHDRAWAL_EXECUTION_FAILED',
              requestId,
              metadata: {
                message: error.message
              }
            });
          } catch (_) {
            // _audit already locks the Treasury.
          }

          throw error;
        }

        await this._audit({
          type: 'WITHDRAWAL_EXECUTED',
          requestId
        });

        this.emit('treasury.withdrawal.executed', {
          requestId,
          result
        });

        return result;
      }
    );
  }

  /*
   * VAULTS
   */

  async createVault(vault) {
    this._assertOperational();

    const result = await this.vault.createVault(vault);

    await this._audit({
      type: 'TREASURY_VAULT_CREATED',
      vaultId: result && result.id
    });

    return result;
  }

  async freezeVault(vaultId) {
    this._assertRunning();

    const result = await this.vault.freeze(vaultId);

    if (!result) {
      throw new Error('Vault not found.');
    }

    await this._audit({
      type: 'TREASURY_VAULT_FROZEN',
      vaultId
    });

    return result;
  }

  async unfreezeVault(vaultId) {
    this._assertOperational();

    const result = await this.vault.unfreeze(vaultId);

    if (!result) {
      throw new Error('Vault not found.');
    }

    await this._audit({
      type: 'TREASURY_VAULT_UNFROZEN',
      vaultId
    });

    return result;
  }

  /*
   * EMERGENCY LOCK
   */

  async emergencyLock(reason = 'Emergency lock') {
    this._assertRunning();

    // Lock immediately before any asynchronous work.
    this.emergencyLocked = true;

    const failures = [];

    let vaults;

    try {
      vaults = await this.vault.list();
    } catch (error) {
      vaults = [];
      failures.push({
        component: 'vault.list',
        message: error.message
      });
    }

    for (const vault of vaults || []) {
      try {
        await this.vault.freeze(vault.id);
      } catch (error) {
        failures.push({
          vaultId: vault.id,
          message: error.message
        });
      }
    }

    // Use the centralized audit path.
    await this._audit({
      type: 'TREASURY_EMERGENCY_LOCK',
      actor: 'SYSTEM',
      metadata: {
        reason,
        failures
      }
    });

    this.emit('treasury.locked', {
      reason,
      failures
    });

    if (failures.length > 0) {
      throw new Error(
        'Emergency lock partially failed. Manual review required.'
      );
    }

    return true;
  }

  /*
   * AUDIT TRAIL
   */

  async auditTrail(filters = {}) {
    this._assertRunning();

    return this.audit.search(filters);
  }

  /*
   * HEALTH
   */

  async health() {
    const result = {
      version: VERSION,
      online: this.running,
      starting: this.starting,
      stopping: this.stopping,
      emergencyLocked: this.emergencyLocked,
      storageMode: this.storageMode,
      custodyReady: false,
      activeOperations: this.operations.size,
      timestamp: Date.now()
    };

    if (!this.running) {
      result.message = 'Treasury is not running.';
      return result;
    }

    try {
      result.balance = await this.state.totalBalance();
    } catch (error) {
      result.balanceError = error.message;
    }

    try {
      result.reserves = await this.reserve.statistics();
    } catch (error) {
      result.reserveError = error.message;
    }

    try {
      result.vaults = await this.vault.statistics();
    } catch (error) {
      result.vaultError = error.message;
    }

    try {
      result.withdrawals = await this.withdrawals.statistics();
    } catch (error) {
      result.withdrawalError = error.message;
    }

    return result;
  }

  /*
   * STATISTICS
   */

  async statistics() {
    const result = {
      version: VERSION,
      status: {
        running: this.running,
        starting: this.starting,
        stopping: this.stopping,
        emergencyLocked: this.emergencyLocked,
        custodyReady: false
      },
      activeOperations: this.operations.size,
      createdAt: this.createdAt,
      timestamp: Date.now()
    };

    const components = [
      ['treasury', this.state],
      ['reserves', this.reserve],
      ['vaults', this.vault],
      ['withdrawals', this.withdrawals],
      ['multisig', this.multisig],
      ['audit', this.audit]
    ];

    for (const [name, component] of components) {
      if (typeof component.statistics !== 'function') {
        result[name] = null;
        continue;
      }

      try {
        result[name] = await component.statistics();
      } catch (error) {
        result[name] = {
          error: error.message
        };
      }
    }

    return result;
  }
}

module.exports = TreasuryEngine;
