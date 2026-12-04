
'use strict';

const crypto = require('node:crypto');
const { WalletError } = require('../utils/errors');

const DEFAULT_SESSION_TIMEOUT = 5 * 60 * 1000;
const MAX_SESSION_TIMEOUT = 60 * 60 * 1000;
const CLEANUP_INTERVAL = 30 * 1000;

class SessionManager {
  constructor({
    sessionTimeout = DEFAULT_SESSION_TIMEOUT,
    maxSessions = 1,
    onExpire = null
  } = {}) {
    this._validateTimeout(sessionTimeout);

    if (
      !Number.isSafeInteger(maxSessions) ||
      maxSessions < 1 ||
      maxSessions > 100
    ) {
      throw new WalletError(
        'INVALID_MAX_SESSIONS',
        'maxSessions must be between 1 and 100.'
      );
    }

    if (onExpire !== null && typeof onExpire !== 'function') {
      throw new WalletError(
        'INVALID_EXPIRE_CALLBACK',
        'onExpire must be a function.'
      );
    }

    this.sessionTimeout = sessionTimeout;
    this.maxSessions = maxSessions;
    this.onExpire = onExpire;

    this.sessions = new Map();
    this.cleanupTimer = null;
    this.destroyed = false;
  }

  /**
   * Create a new wallet session.
   */
  createSession({ accountId = null, metadata = {} } = {}) {
    this._assertAvailable();

    this._cleanupExpiredSessions();

    if (
      accountId !== null &&
      (typeof accountId !== 'string' || !accountId.trim())
    ) {
      throw new WalletError(
        'INVALID_ACCOUNT_ID',
        'Account ID must be a non-empty string.'
      );
    }

    if (
      !metadata ||
      typeof metadata !== 'object' ||
      Array.isArray(metadata)
    ) {
      throw new WalletError(
        'INVALID_SESSION_METADATA',
        'Session metadata must be an object.'
      );
    }

    if (this.sessions.size >= this.maxSessions) {
      throw new WalletError(
        'MAX_SESSIONS_REACHED',
        'Maximum number of active sessions reached.'
      );
    }

    const safeMetadata = this._cloneMetadata(metadata);
    const now = Date.now();
    const sessionId = crypto.randomBytes(32).toString('hex');

    const session = {
      id: sessionId,
      accountId,
      createdAt: now,
      lastActivityAt: now,
      expiresAt: now + this.sessionTimeout,
      metadata: safeMetadata
    };

    this.sessions.set(sessionId, session);

    this._startCleanupTimer();

    return this._publicSession(session);
  }

  /**
   * Validate a session and refresh its activity time.
   */
  validateSession(sessionId) {
    this._assertAvailable();

    const session = this._getSession(sessionId);

    if (!session) {
      return false;
    }

    if (this._isExpired(session)) {
      this._expireSession(sessionId);
      return false;
    }

    const now = Date.now();

    session.lastActivityAt = now;
    session.expiresAt = now + this.sessionTimeout;

    return true;
  }

  /**
   * Get session information.
   */
  getSession(sessionId) {
    this._assertAvailable();

    const session = this._getSession(sessionId);

    if (!session) {
      return null;
    }

    if (this._isExpired(session)) {
      this._expireSession(sessionId);
      return null;
    }

    return this._publicSession(session);
  }

  /**
   * Return all valid sessions.
   */
  listSessions() {
    this._assertAvailable();

    this._cleanupExpiredSessions();

    return Array.from(this.sessions.values()).map(
      session => this._publicSession(session)
    );
  }

  /**
   * Update the account associated with a session.
   */
  setAccount(sessionId, accountId) {
    this._assertAvailable();

    if (typeof accountId !== 'string' || !accountId.trim()) {
      throw new WalletError(
        'INVALID_ACCOUNT_ID',
        'A valid account ID is required.'
      );
    }

    const session = this._requireValidSession(sessionId);

    session.accountId = accountId;
    this._refresh(session);

    return this._publicSession(session);
  }

  /**
   * Update session metadata.
   */
  updateMetadata(sessionId, metadata) {
    this._assertAvailable();

    if (
      !metadata ||
      typeof metadata !== 'object' ||
      Array.isArray(metadata)
    ) {
      throw new WalletError(
        'INVALID_SESSION_METADATA',
        'Session metadata must be an object.'
      );
    }

    const session = this._requireValidSession(sessionId);

    session.metadata = this._cloneMetadata(metadata);
    this._refresh(session);

    return this._publicSession(session);
  }

  /**
   * Extend the session expiration time.
   */
  refreshSession(sessionId) {
    this._assertAvailable();

    const session = this._requireValidSession(sessionId);

    this._refresh(session);

    return this._publicSession(session);
  }

  /**
   * Revoke a specific session.
   */
  destroySession(sessionId) {
    this._assertAvailable();

    if (typeof sessionId !== 'string' || !sessionId) {
      throw new WalletError(
        'INVALID_SESSION_ID',
        'A valid session ID is required.'
      );
    }

    const existed = this.sessions.delete(sessionId);

    this._stopCleanupTimerIfIdle();

    return existed;
  }

  /**
   * Revoke every active session.
   */
  destroyAllSessions() {
    this._assertAvailable();

    const count = this.sessions.size;

    this.sessions.clear();
    this._stopCleanupTimerIfIdle();

    return count;
  }

  /**
   * Change the session timeout.
   */
  setSessionTimeout(timeout) {
    this._assertAvailable();

    this._validateTimeout(timeout);

    this.sessionTimeout = timeout;

    const now = Date.now();

    for (const session of this.sessions.values()) {
      session.expiresAt = now + timeout;
    }

    return this.sessionTimeout;
  }

  /**
   * Check whether a session exists and is valid.
   */
  hasActiveSession(sessionId) {
    return this.validateSession(sessionId);
  }

  /**
   * Get session count.
   */
  getActiveSessionCount() {
    this._assertAvailable();

    this._cleanupExpiredSessions();

    return this.sessions.size;
  }

  /**
   * Require a valid session or throw.
   */
  _requireValidSession(sessionId) {
    if (typeof sessionId !== 'string' || !sessionId) {
      throw new WalletError(
        'INVALID_SESSION_ID',
        'A valid session ID is required.'
      );
    }

    const session = this._getSession(sessionId);

    if (!session || this._isExpired(session)) {
      if (session) {
        this._expireSession(sessionId);
      }

      throw new WalletError(
        'SESSION_EXPIRED',
        'The wallet session is invalid or expired.'
      );
    }

    return session;
  }

  /**
   * Get an existing session without exposing it.
   */
  _getSession(sessionId) {
    if (typeof sessionId !== 'string' || !/^[a-f0-9]{64}$/.test(sessionId)) {
      return null;
    }

    return this.sessions.get(sessionId) || null;
  }

  /**
   * Check expiration.
   */
  _isExpired(session) {
    return Date.now() >= session.expiresAt;
  }

  /**
   * Refresh session timestamps.
   */
  _refresh(session) {
    const now = Date.now();

    session.lastActivityAt = now;
    session.expiresAt = now + this.sessionTimeout;
  }

  /**
   * Remove an expired session and notify the callback.
   */
  _expireSession(sessionId) {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return;
    }

    this.sessions.delete(sessionId);
    this._stopCleanupTimerIfIdle();

    if (this.onExpire) {
      try {
        const result = this.onExpire(
          this._publicSession(session)
        );

        // Avoid unhandled promise rejections from async callbacks.
        if (result && typeof result.catch === 'function') {
          result.catch(() => {});
        }
      } catch {
        // Expiration must not fail because a callback failed.
      }
    }
  }

  /**
   * Remove every expired session.
   */
  _cleanupExpiredSessions() {
    const now = Date.now();

    for (const [sessionId, session] of this.sessions.entries()) {
      if (now >= session.expiresAt) {
        this._expireSession(sessionId);
      }
    }
  }

  /**
   * Start automatic expiration checks.
   */
  _startCleanupTimer() {
    if (this.cleanupTimer || this.destroyed) {
      return;
    }

    this.cleanupTimer = setInterval(() => {
      this._cleanupExpiredSessions();
    }, CLEANUP_INTERVAL);

    this.cleanupTimer.unref?.();
  }

  /**
   * Stop cleanup timer when no sessions remain.
   */
  _stopCleanupTimerIfIdle() {
    if (this.sessions.size === 0 && this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  /**
   * Remove sensitive or internal fields from returned data.
   */
  _cloneMetadata(metadata) {
    try {
      const clone = structuredClone(metadata);
      const serialized = JSON.stringify(clone);
      if (typeof serialized !== 'string' || Buffer.byteLength(serialized, 'utf8') > 16 * 1024) {
        throw new Error('Metadata is too large');
      }
      return clone;
    } catch (error) {
      throw new WalletError(
        'INVALID_SESSION_METADATA',
        'Session metadata must be cloneable JSON data no larger than 16 KB.',
        { cause: error }
      );
    }
  }

  _publicSession(session) {
    return {
      id: session.id,
      accountId: session.accountId,
      createdAt: new Date(session.createdAt).toISOString(),
      lastActivityAt: new Date(session.lastActivityAt).toISOString(),
      expiresAt: new Date(session.expiresAt).toISOString(),
      metadata: this._cloneMetadata(session.metadata)
    };
  }

  _validateTimeout(timeout) {
    if (
      !Number.isSafeInteger(timeout) ||
      timeout < 1000 ||
      timeout > MAX_SESSION_TIMEOUT
    ) {
      throw new WalletError(
        'INVALID_SESSION_TIMEOUT',
        'Session timeout must be between 1 second and 1 hour.'
      );
    }
  }

  _assertAvailable() {
    if (this.destroyed) {
      throw new WalletError(
        'SESSION_MANAGER_DESTROYED',
        'Session manager has already been destroyed.'
      );
    }
  }

  /**
   * Permanently dispose the session manager.
   */
  dispose() {
    if (this.destroyed) {
      return;
    }

    this.sessions.clear();

    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }

    this.destroyed = true;
  }
}

module.exports = {
  SessionManager,
  DEFAULT_SESSION_TIMEOUT,
  MAX_SESSION_TIMEOUT,
  CLEANUP_INTERVAL
};
