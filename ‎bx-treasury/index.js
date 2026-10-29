
'use strict';

/**
 * BXS Network — Treasury Module Entry Point
 * File: bx-treasury/index.js
 * Version: 3.3.0
 *
 * Creates and exposes the treasury components through one
 * unified interface.
 *
 * IMPORTANT:
 * - Persistence is injected, not automatically initialized.
 * - Components may still use in-memory storage.
 * - This module does not claim production custody readiness.
 */

const {
  config,
  loadConfig,
  validateConfig
} = require('./config');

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

const VERSION = '3.3.0';

/**
 * Resolve supported CommonJS and named/default exports.
 */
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

/**
 * Validate an injected component instance.
 */
function assertInstance(instance, name) {
  if (
    !instance ||
    (typeof instance !== 'object' &&
      typeof instance !== 'function')
  ) {
    throw new TypeError(
      `${name} must be a valid component instance.`
    );
  }

  return instance;
}

/**
 * Validate multisig initialization settings.
 */
function resolveMultisigOptions(treasuryConfig, options = {}) {
  const configured = treasuryConfig.multisig || {};
  const supplied = options.multisigOptions || {};

  const signers = supplied.signers !== undefined
    ? supplied.signers
    : configured.signers;

  const threshold = supplied.threshold !== undefined
    ? supplied.threshold
    : configured.threshold;

  if (!Array.isArray(signers)) {
    throw new TypeError(
      'Multisig signers must be an array.'
    );
  }

  if (signers.length === 0) {
    throw new Error(
      'Cannot initialize the default multisig without signers. ' +
      'Configure multisig.signers or inject options.multisig.'
    );
  }

  if (
    !Number.isInteger(threshold) ||
    threshold < 1 ||
    threshold > signers.length
  ) {
    throw new Error(
      'Multisig threshold must be between 1 and the signer count.'
    );
  }

  return {
    ...supplied,
    signers,
    threshold
  };
}

/**
 * Resolve component constructors once.
 */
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

/**
 * Create a treasury system.
 *
 * Supported options:
 *
 * {
 *   config,
 *   audit,
 *   state,
 *   vault,
 *   reserve,
 *   multisig,
 *   withdrawals,
 *   persistence,
 *   validators,
 *   auditOptions,
 *   stateOptions,
 *   vaultOptions,
 *   reserveOptions,
 *   multisigOptions,
 *   withdrawalOptions
 * }
 *
 * Injected component instances take precedence over
 * automatically constructed instances.
 */
function createTreasury(options = {}) {
  if (
    !options ||
    typeof options !== 'object' ||
    Array.isArray(options)
  ) {
    throw new TypeError(
      'createTreasury options must be an object.'
    );
  }

  const treasuryConfig = options.config || config;

  if (
    !treasuryConfig ||
    typeof treasuryConfig !== 'object'
  ) {
    throw new TypeError(
      'A valid treasury configuration is required.'
    );
  }

  validateConfig(treasuryConfig);

  // Persistence is intentionally injected.
  // This module does not connect to the database automatically.
  const persistence = options.persistence || null;

  if (
    persistence !== null &&
    (typeof persistence !== 'object' ||
      typeof persistence !== 'function')
  ) {
    throw new TypeError(
      'persistence must be an initialized persistence instance.'
    );
  }

  const validators = options.validators || null;

  // Audit component.
  const audit = assertInstance(
    options.audit ||
      new AuditClass({
        ...(options.auditOptions || {}),
        persistence
      }),
    'audit'
  );

  // Treasury state.
  const state = assertInstance(
    options.state ||
      new StateClass({
        ...(options.stateOptions || {})
      }),
    'state'
  );

  // Vault component.
  const vault = assertInstance(
    options.vault ||
      new VaultClass({
        ...(options.vaultOptions || {})
      }),
    'vault'
  );

  // Reserve component.
  const reserve = assertInstance(
    options.reserve ||
      new ReserveClass({
        ...(options.reserveOptions || {})
      }),
    'reserve'
  );

  // Multisig component.
  let multisig = options.multisig;

  if (!multisig) {
    const multisigOptions = resolveMultisigOptions(
      treasuryConfig,
      options
    );

    multisig = new MultisigClass(multisigOptions);
  }

  assertInstance(multisig, 'multisig');

  // Withdrawals receives its required dependencies explicitly.
  const withdrawals = assertInstance(
    options.withdrawals ||
      new WithdrawalsClass({
        ...(options.withdrawalOptions || {}),
        vault,
        multisig,
        audit,
        persistence,
        validators,
        config: treasuryConfig
      }),
    'withdrawals'
  );

  // Main treasury facade.
  const treasury = assertInstance(
    new TreasuryClass({
      state,
      vault,
      reserve,
      multisig,
      withdrawals,
      audit
    }),
    'treasury'
  );

  return Object.freeze({
    treasury,
    audit,
    state,
    vault,
    reserve,
    multisig,
    withdrawals,
    persistence,
    validators,
    config: treasuryConfig
  });
}

module.exports = {
  VERSION,

  // Configuration
  config,
  loadConfig,
  validateConfig,

  // Factory
  createTreasury,

  // Component constructors
  Treasury: TreasuryClass,
  Audit: AuditClass,
  State: StateClass,
  Vault: VaultClass,
  Reserve: ReserveClass,
  Multisig: MultisigClass,
  Withdrawals: WithdrawalsClass,

  // Error handling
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
