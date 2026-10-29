
'use strict';

/**
 * BXS Network — Treasury Module Entry Point
 * File: bx-treasury/index.js
 * Version: 3.0.0
 *
 * Exposes the treasury components through one unified interface.
 *
 * IMPORTANT:
 * This module does not claim production custody readiness.
 * Existing stateful components may use in-memory storage.
 */

const { config, loadConfig, validateConfig } = require('./config');

const {
  ERROR_CODES,
  HTTP_STATUS,
  TreasuryError,
  TreasuryValidationError,
  TreasuryNotFoundError,
  TreasuryConflictError,
  TreasurySecurityError,
  TreasuryStorageError,
  TreasuryAuditError,
  createError,
  isTreasuryError,
  serializeError
} = require('./errors');

const Audit = require('./audit');
const State = require('./state');
const Vault = require('./vault');
const Reserve = require('./reserve');
const Multisig = require('./multisig');
const Withdrawals = require('./withdrawals');
const Treasury = require('./treasury');

const VERSION = '3.0.0';

function resolveConstructor(moduleExport, name) {
  if (typeof moduleExport === 'function') {
    return moduleExport;
  }

  if (
    moduleExport &&
    typeof moduleExport.default === 'function'
  ) {
    return moduleExport.default;
  }

  if (
    moduleExport &&
    typeof moduleExport[name] === 'function'
  ) {
    return moduleExport[name];
  }

  throw new TypeError(
    `Invalid ${name} module export. Expected a constructor.`
  );
}

const AuditClass = resolveConstructor(Audit, 'Audit');
const StateClass = resolveConstructor(State, 'State');
const VaultClass = resolveConstructor(Vault, 'Vault');
const ReserveClass = resolveConstructor(Reserve, 'Reserve');
const MultisigClass = resolveConstructor(Multisig, 'Multisig');
const WithdrawalsClass = resolveConstructor(
  Withdrawals,
  'Withdrawals'
);
const TreasuryClass = resolveConstructor(Treasury, 'Treasury');

function createTreasury(options = {}) {
  const treasuryConfig = options.config || config;

  validateConfig(treasuryConfig);

  const audit = options.audit || new AuditClass(
    options.auditOptions || {}
  );

  const state = options.state || new StateClass(
    options.stateOptions || {}
  );

  const vault = options.vault || new VaultClass(
    options.vaultOptions || {}
  );

  const reserve = options.reserve || new ReserveClass(
    options.reserveOptions || {}
  );

  const multisig = options.multisig || new MultisigClass({
    ...(options.multisigOptions || {}),
    threshold: treasuryConfig.multisig.threshold,
    signers: treasuryConfig.multisig.signers
  });

  const withdrawals = options.withdrawals || new WithdrawalsClass(
    options.withdrawalOptions || {}
  );

  const treasury = new TreasuryClass({
    state,
    vault,
    reserve,
    multisig,
    withdrawals,
    audit
  });

  return Object.freeze({
    treasury,
    audit,
    state,
    vault,
    reserve,
    multisig,
    withdrawals,
    config: treasuryConfig
  });
}

module.exports = {
  VERSION,

  config,
  loadConfig,
  validateConfig,

  createTreasury,

  Treasury: TreasuryClass,
  Audit: AuditClass,
  State: StateClass,
  Vault: VaultClass,
  Reserve: ReserveClass,
  Multisig: MultisigClass,
  Withdrawals: WithdrawalsClass,

  errors: {
    ERROR_CODES,
    HTTP_STATUS,
    TreasuryError,
    TreasuryValidationError,
    TreasuryNotFoundError,
    TreasuryConflictError,
    TreasurySecurityError,
    TreasuryStorageError,
    TreasuryAuditError,
    createError,
    isTreasuryError,
    serializeError
  }
};
