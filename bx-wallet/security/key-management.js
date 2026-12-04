
'use strict';

const { WalletError } = require('../utils/errors');

const DEFAULT_SESSION_TIMEOUT = 5 * 60 * 1000;
const MAX_SESSION_TIMEOUT = 60 * 60 * 1000;

/**
 * Key Management
 *
 * Responsibilities:
 * - Manage access to private key handles.
 * - Control key sessions.
 * - Lock and unlock key access.
 * - Delegate signing to a trusted signing provider.
 *
 * This module does not:
 * - Generate private keys.
 * - Derive HD wallet keys.
 * - Export private keys.
 * - Implement BXS cryptographic algorithms.
 *
 * Required provider contract:
 *
 * {
 *   unlock(password): Promise<void>,
 *   lock(): Promise<void>,
 *   getKeyHandle(accountId): Promise<string>,
 *   sign(keyHandle, message): Promise<Buffer>
 * }
 *
 * The provider must keep private key material protected.
 */
class KeyManagement {
  constructor({
    provider,
    sessionTimeout = DEFAULT_SESSION_TIMEOUT
  } = {}) {
    if (!provider || typeof provider !== 'object') {
      throw new WalletError(
        'INVALID_KEY_PROVIDER',
        'A key provider is required.'
      );
    }

    const requiredMethods = [
      'unlock',
      'lock',
      'getKeyHandle',
      'sign'
    ];

    for (const method of requiredMethods) {
      if (typeof provider[method] !== 'function') {
        throw new WalletError(
          'INVALID_KEY_PROVIDER',
          `Key provider must implement ${method}().`
        );
      }
    }

    if (
      !Number.isSafeInteger(sessionTimeout) ||
      sessionTimeout < 1000 ||
      sessionTimeout > MAX_SESSION_TIMEOUT
    ) {
      throw new WalletError(
        'INVALID_SESSION_TIMEOUT',
        'Session timeout must be between 1 second and 1 hour.'
      );
    }

    this.provider = provider;
    this.sessionTimeout = sessionTimeout;

    this.unlocked = false;
    this.unlockedAt = null;
    this.lastActivityAt = null;

    this.sessionTimer = null;
    this.operationQueue = Promise.resolve();
  }

  /**
   * Unlock protected key access.
   */
  async unlock(password) {
    return this._runExclusive(async () => {
      if (
        typeof password !== 'string' ||
        password.length === 0 ||
        Buffer.byteLength(password, 'utf8') > 1024
      ) {
        throw new WalletError(
          'INVALID_PASSWORD',
          'A valid password is required.'
        );
      }

      if (this.unlocked && !this._isSessionExpired()) {
        this._refreshSession();
        return true;
      }

      this._clearSessionTimer();

      try {
        await this.provider.unlock(password);

        this.unlocked = true;
        this.unlockedAt = Date.now();

        this._refreshSession();

        return true;
      } catch (error) {
        this._resetSession();

        throw new WalletError(
          'KEY_UNLOCK_FAILED',
          'Could not unlock key access. Check your password or key store.',
          { cause: error }
        );
      }
    });
  }

  /**
   * Lock protected key access.
   */
  async lock() {
    return this._runExclusive(async () => {
      this._clearSessionTimer();

      try {
        await this.provider.lock();
      } catch (error) {
        this._resetSession();

        throw new WalletError(
          'KEY_LOCK_FAILED',
          'Could not lock the key provider.',
          { cause: error }
        );
      }

      this._resetSession();

      return true;
    });
  }

  /**
   * Check whether key access is currently available.
   */
  isUnlocked() {
    if (!this.unlocked) {
      return false;
    }

    if (this._isSessionExpired()) {
      this.lock().catch(() => {});
      return false;
    }

    return true;
  }

  /**
   * Get a protected key handle for an account.
   *
   * The private key itself must never be returned.
   */
  async getKeyHandle(accountId) {
    this._assertUnlocked();

    if (typeof accountId !== 'string' || !accountId.trim() || Buffer.byteLength(accountId, 'utf8') > 256) {
      throw new WalletError(
        'INVALID_ACCOUNT_ID',
        'A valid account ID is required.'
      );
    }

    this._refreshSession();

    try {
      const keyHandle = await this.provider.getKeyHandle(accountId);

      if (
        typeof keyHandle !== 'string' ||
        keyHandle.trim().length === 0
      ) {
        throw new Error('Provider returned an invalid key handle.');
      }

      this._assertUnlocked();
      this._refreshSession();

      return keyHandle;
    } catch (error) {
      if (error instanceof WalletError) {
        throw error;
      }

      throw new WalletError(
        'KEY_HANDLE_FAILED',
        'Could not access the requested account key.',
        { cause: error }
      );
    }
  }

  /**
   * Sign data using a protected key handle.
   *
   * Signing algorithm and message format are delegated to the provider.
   */
  async sign(accountId, message) {
    this._assertUnlocked();

    if (!Buffer.isBuffer(message)) {
      throw new WalletError(
        'INVALID_SIGNING_DATA',
        'Signing data must be a Buffer.'
      );
    }

    if (message.length === 0 || message.length > 1024 * 1024) {
      throw new WalletError(
        'INVALID_SIGNING_DATA',
        'Signing data must contain between 1 byte and 1 MB.'
      );
    }

    this._refreshSession();

    const keyHandle = await this.getKeyHandle(accountId);

    this._assertUnlocked();

    try {
      const signingInput = Buffer.from(message);
      let signature;
      try {
        signature = await this.provider.sign(keyHandle, signingInput);
      } finally {
        signingInput.fill(0);
      }

      if (!Buffer.isBuffer(signature) || signature.length === 0) {
        throw new Error('Provider returned an invalid signature.');
      }

      this._assertUnlocked();
      this._refreshSession();

      return Buffer.from(signature);
    } catch (error) {
      if (error instanceof WalletError) {
        throw error;
      }

      throw new WalletError(
        'SIGNING_FAILED',
        'Could not sign data with the requested account.',
        { cause: error }
      );
    }
  }

  /**
   * Return session information without exposing secrets.
   */
  getSessionInfo() {
    return {
      unlocked: this.isUnlocked(),
      unlockedAt: this.unlockedAt
        ? new Date(this.unlockedAt).toISOString()
        : null,
      lastActivityAt: this.lastActivityAt
        ? new Date(this.lastActivityAt).toISOString()
        : null,
      sessionTimeout: this.sessionTimeout
    };
  }

  /**
   * Ensure that key access is currently available.
   */
  _assertUnlocked() {
    if (!this.unlocked) {
      throw new WalletError(
        'WALLET_LOCKED',
        'Unlock the wallet before accessing account keys.'
      );
    }

    if (this._isSessionExpired()) {
      this.lock().catch(() => {});

      throw new WalletError(
        'SESSION_EXPIRED',
        'The wallet session has expired. Unlock it again.'
      );
    }
  }

  /**
   * Check session expiration.
   */
  _isSessionExpired() {
    if (!this.unlocked || !this.lastActivityAt) {
      return true;
    }

    return Date.now() - this.lastActivityAt >= this.sessionTimeout;
  }

  /**
   * Refresh activity timestamp and auto-lock timer.
   */
  _refreshSession() {
    if (!this.unlocked) {
      return;
    }

    this.lastActivityAt = Date.now();

    this._clearSessionTimer();

    this.sessionTimer = setTimeout(() => {
      this.lock().catch(() => {});
    }, this.sessionTimeout);

    this.sessionTimer.unref?.();
  }

  /**
   * Clear automatic lock timer.
   */
  _clearSessionTimer() {
    if (this.sessionTimer) {
      clearTimeout(this.sessionTimer);
      this.sessionTimer = null;
    }
  }

  /**
   * Reset local session state.
   */
  _resetSession() {
    this.unlocked = false;
    this.unlockedAt = null;
    this.lastActivityAt = null;

    this._clearSessionTimer();
  }

  /**
   * Serialize sensitive operations.
   */
  _runExclusive(operation) {
    const result = this.operationQueue.then(operation);

    this.operationQueue = result.catch(() => {});

    return result;
  }

  /**
   * Dispose the manager and lock the provider.
   */
  async dispose() {
    await this.lock();
  }
}

module.exports = {
  KeyManagement,
  DEFAULT_SESSION_TIMEOUT,
  MAX_SESSION_TIMEOUT
};
