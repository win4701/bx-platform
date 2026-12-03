
'use strict';

const {
  requireValidMnemonic,
} = require('./mnemonic');

const { WalletError } = require('./utils/errors');

/**
 * Restores an HD wallet from a recovery phrase.
 *
 * Required options:
 * - engine: a verified network-compatible HD derivation engine.
 *
 * Optional options:
 * - network: target network identifier.
 * - wordlist: BIP-39 wordlist.
 * - passphrase: optional BIP-39 passphrase, if supported by the wallet.
 *
 * IMPORTANT:
 * BIP-39 compatibility and the derivation scheme must be confirmed
 * against the target network before recovering wallets holding funds.
 */
class WalletRecovery {
  constructor({ engine, network = 'bxs', wordlist } = {}) {
    if (
      !engine ||
      typeof engine.fromMnemonic !== 'function' ||
      typeof engine.derive !== 'function'
    ) {
      throw new WalletError(
        'RECOVERY_ENGINE_REQUIRED',
        'A compatible recovery engine is required.',
        { status: 500, expose: false }
      );
    }

    if (typeof network !== 'string' || network.trim().length === 0) {
      throw new WalletError(
        'INVALID_INPUT',
        'Network must be a non-empty string.'
      );
    }

    this.engine = engine;
    this.network = network;
    this.wordlist = wordlist;
  }

  /**
   * Validates a recovery phrase and initializes the recovery engine.
   *
   * The engine must implement the correct mnemonic-to-seed procedure
   * and the network's official key derivation rules.
   *
   * @param {{
   *   mnemonic: string,
   *   passphrase?: string
   * }} options
   * @returns {Promise<{ network: string, restored: boolean }>}
   */
  async restore({ mnemonic, passphrase = '' } = {}) {
    if (typeof passphrase !== 'string') {
      throw new WalletError(
        'INVALID_PASSPHRASE',
        'Recovery passphrase must be a string.'
      );
    }

    // Validate and normalize the phrase before passing it to the engine.
    const phrase = requireValidMnemonic(mnemonic, {
      ...(this.wordlist ? { wordlist: this.wordlist } : {}),
    });

    let rootHandle;

    try {
      rootHandle = await this.engine.fromMnemonic(phrase, {
        passphrase,
        network: this.network,
      });
    } catch (error) {
      throw new WalletError(
        'RECOVERY_FAILED',
        'Unable to restore the wallet. Verify the recovery details and network.',
        {
          status: 400,
          cause: error instanceof Error ? error : undefined,
          expose: false,
        }
      );
    }

    if (rootHandle === undefined || rootHandle === null) {
      throw new WalletError(
        'RECOVERY_FAILED',
        'The recovery engine returned an invalid wallet handle.',
        { status: 500, expose: false }
      );
    }

    return Object.freeze({
      network: this.network,
      restored: true,
      // Keep secret root material inside the engine, not in the response.
    });
  }

  /**
   * Derives public account information from the active recovery session.
   *
   * @param {string} path
   * @returns {Promise<{ address: string, publicKey?: string, path: string }>}
   */
  async deriveAccount(path) {
    if (typeof path !== 'string' || path.length === 0) {
      throw new WalletError(
        'INVALID_DERIVATION_PATH',
        'A derivation path is required.'
      );
    }

    if (typeof this.engine.getActiveRoot !== 'function') {
      throw new WalletError(
        'RECOVERY_ENGINE_UNSUPPORTED',
        'The recovery engine does not expose an active recovery session.',
        { status: 500, expose: false }
      );
    }

    let rootHandle;

    try {
      rootHandle = await this.engine.getActiveRoot({
        network: this.network,
      });

      if (rootHandle === undefined || rootHandle === null) {
        throw new Error('No active recovery session.');
      }

      const result = await this.engine.derive(rootHandle, path);

      if (
        !result ||
        typeof result.address !== 'string' ||
        result.address.trim().length === 0
      ) {
        throw new Error('Invalid derived account result.');
      }

      return Object.freeze({
        address: result.address,
        ...(typeof result.publicKey === 'string'
          ? { publicKey: result.publicKey }
          : {}),
        path,
      });
    } catch (error) {
      throw new WalletError(
        'ACCOUNT_RECOVERY_FAILED',
        'Unable to derive the requested account.',
        {
          status: 500,
          cause: error instanceof Error ? error : undefined,
          expose: false,
        }
      );
    }
  }

  /**
   * Clears recovery state held by the engine.
   */
  async clear() {
    if (typeof this.engine.clearRecovery !== 'function') {
      throw new WalletError(
        'RECOVERY_ENGINE_UNSUPPORTED',
        'The recovery engine does not support clearing recovery state.',
        { status: 500, expose: false }
      );
    }

    try {
      await this.engine.clearRecovery({
        network: this.network,
      });
    } catch (error) {
      throw new WalletError(
        'RECOVERY_CLEAR_FAILED',
        'Unable to clear recovery state.',
        {
          status: 500,
          cause: error instanceof Error ? error : undefined,
          expose: false,
        }
      );
    }
  }
}

module.exports = {
  WalletRecovery,
};
