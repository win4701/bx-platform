
'use strict';

const { randomUUID } = require('node:crypto');
const { WalletError } = require('../utils/errors');

const DEFAULTS = Object.freeze({
  timeout: 15000,
  maxResponseSize: 2 * 1024 * 1024,
  maxRequestSize: 1024 * 1024,
  maxRetries: 0,
  retryDelay: 500,
  jsonRpcVersion: '2.0',
  headers: {},
});

class RPCClient {
  constructor({
    url,
    config = {},
    fetchImpl = globalThis.fetch,
  } = {}) {
    if (typeof url !== 'string' || !url.trim()) {
      throw new WalletError(
        'INVALID_RPC_URL',
        'A valid RPC URL is required.'
      );
    }

    let parsedUrl;

    try {
      parsedUrl = new URL(url);
    } catch {
      throw new WalletError(
        'INVALID_RPC_URL',
        'RPC URL must be a valid URL.'
      );
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      throw new WalletError(
        'INVALID_RPC_PROTOCOL',
        'RPC URL must use HTTP or HTTPS.'
      );
    }

    if (typeof fetchImpl !== 'function') {
      throw new WalletError(
        'FETCH_UNAVAILABLE',
        'A compatible fetch implementation is required.'
      );
    }

    this.url = parsedUrl.toString();
    this.fetch = fetchImpl;

    this.config = Object.freeze({
      ...DEFAULTS,
      ...config,
      headers: {
        ...DEFAULTS.headers,
        ...(config.headers || {}),
      },
    });

    this._validateConfig();

    this._requestId = 0;
  }

  /**
   * Send a JSON-RPC 2.0 request.
   *
   * @param {string} method
   * @param {Array|Object} params
   * @returns {Promise<*>}
   */
  async request(method, params = []) {
    this._validateMethod(method);
    this._validateParams(params);

    const requestBody = {
      jsonrpc: this.config.jsonRpcVersion,
      id: this._nextRequestId(),
      method,
      params,
    };

    const serializedBody = JSON.stringify(requestBody);

    if (
      Buffer.byteLength(serializedBody, 'utf8') >
      this.config.maxRequestSize
    ) {
      throw new WalletError(
        'RPC_REQUEST_TOO_LARGE',
        'RPC request exceeds the configured size limit.'
      );
    }

    let lastError;

    for (
      let attempt = 0;
      attempt <= this.config.maxRetries;
      attempt += 1
    ) {
      try {
        return await this._sendRequest(serializedBody, requestBody.id);
      } catch (error) {
        lastError = error;

        if (
          !this._isRetryable(error) ||
          attempt === this.config.maxRetries
        ) {
          throw error;
        }

        await this._delay(
          this.config.retryDelay * (attempt + 1)
        );
      }
    }

    throw lastError;
  }

  /**
   * Send the HTTP request and validate the JSON-RPC response.
   */
  async _sendRequest(serializedBody, requestId) {
    const controller = new AbortController();

    const timeout = setTimeout(
      () => controller.abort(),
      this.config.timeout
    );

    try {
      const response = await this.fetch(this.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...this.config.headers,
        },
        body: serializedBody,
        signal: controller.signal,
      });

      const responseText = await this._readResponse(response);

      if (!response.ok) {
        throw new WalletError(
          'RPC_HTTP_ERROR',
          `RPC server returned HTTP ${response.status}.`,
          { status: response.status }
        );
      }

      let payload;

      try {
        payload = JSON.parse(responseText);
      } catch (error) {
        throw new WalletError(
          'RPC_INVALID_JSON',
          'RPC server returned invalid JSON.',
          { cause: error }
        );
      }

      return this._parseResponse(payload, requestId);
    } catch (error) {
      if (error instanceof WalletError) {
        throw error;
      }

      if (error && error.name === 'AbortError') {
        throw new WalletError(
          'RPC_TIMEOUT',
          'RPC request timed out.'
        );
      }

      throw new WalletError(
        'RPC_CONNECTION_ERROR',
        'Unable to connect to the RPC server.',
        { cause: error }
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Read response with a maximum size limit.
   */
  async _readResponse(response) {
    const contentLength = response.headers.get('content-length');

    if (contentLength !== null) {
      const size = Number(contentLength);

      if (
        Number.isFinite(size) &&
        size > this.config.maxResponseSize
      ) {
        throw new WalletError(
          'RPC_RESPONSE_TOO_LARGE',
          'RPC response exceeds the configured size limit.'
        );
      }
    }

    if (!response.body || typeof response.body.getReader !== 'function') {
      const text = await response.text();

      if (
        Buffer.byteLength(text, 'utf8') >
        this.config.maxResponseSize
      ) {
        throw new WalletError(
          'RPC_RESPONSE_TOO_LARGE',
          'RPC response exceeds the configured size limit.'
        );
      }

      return text;
    }

    const reader = response.body.getReader();
    const chunks = [];
    let totalSize = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        totalSize += value.byteLength;

        if (totalSize > this.config.maxResponseSize) {
          await reader.cancel();

          throw new WalletError(
            'RPC_RESPONSE_TOO_LARGE',
            'RPC response exceeds the configured size limit.'
          );
        }

        chunks.push(Buffer.from(value));
      }
    } finally {
      reader.releaseLock();
    }

    return Buffer.concat(chunks).toString('utf8');
  }

  /**
   * Validate the JSON-RPC response structure.
   */
  _parseResponse(payload, expectedId) {
    if (
      !payload ||
      typeof payload !== 'object' ||
      Array.isArray(payload)
    ) {
      throw new WalletError(
        'RPC_INVALID_RESPONSE',
        'RPC response must be a JSON object.'
      );
    }

    if (payload.jsonrpc !== this.config.jsonRpcVersion) {
      throw new WalletError(
        'RPC_VERSION_MISMATCH',
        'RPC response uses an unsupported JSON-RPC version.'
      );
    }

    if (payload.id !== expectedId) {
      throw new WalletError(
        'RPC_ID_MISMATCH',
        'RPC response ID does not match the request.'
      );
    }

    const hasResult = Object.prototype.hasOwnProperty.call(
      payload,
      'result'
    );

    const hasError = Object.prototype.hasOwnProperty.call(
      payload,
      'error'
    );

    if (hasResult === hasError) {
      throw new WalletError(
        'RPC_INVALID_RESPONSE',
        'RPC response must contain exactly one of result or error.'
      );
    }

    if (hasError) {
      const rpcError = payload.error;

      if (
        !rpcError ||
        typeof rpcError !== 'object' ||
        !Number.isInteger(rpcError.code) ||
        typeof rpcError.message !== 'string'
      ) {
        throw new WalletError(
          'RPC_INVALID_ERROR',
          'RPC server returned an invalid error object.'
        );
      }

      throw new WalletError(
        'RPC_REMOTE_ERROR',
        rpcError.message,
        {
          status: 502,
        }
      );
    }

    return payload.result;
  }

  _validateMethod(method) {
    if (
      typeof method !== 'string' ||
      !/^[a-zA-Z0-9_.]+$/.test(method) ||
      method.length > 128
    ) {
      throw new WalletError(
        'INVALID_RPC_METHOD',
        'RPC method name is invalid.'
      );
    }
  }

  _validateParams(params) {
    if (
      params === null ||
      typeof params !== 'object'
    ) {
      throw new WalletError(
        'INVALID_RPC_PARAMS',
        'RPC params must be an array or object.'
      );
    }
  }

  _nextRequestId() {
    this._requestId += 1;

    if (this._requestId >= Number.MAX_SAFE_INTEGER) {
      this._requestId = 1;
    }

    return this._requestId;
  }

  _isRetryable(error) {
    return [
      'RPC_TIMEOUT',
      'RPC_CONNECTION_ERROR',
      'RPC_HTTP_ERROR',
    ].includes(error.code);
  }

  _delay(milliseconds) {
    return new Promise((resolve) => {
      setTimeout(resolve, milliseconds);
    });
  }

  _validateConfig() {
    const positiveSettings = [
      'timeout',
      'maxResponseSize',
      'maxRequestSize',
    ];

    for (const key of positiveSettings) {
      if (
        !Number.isSafeInteger(this.config[key]) ||
        this.config[key] <= 0
      ) {
        throw new WalletError(
          'INVALID_RPC_CONFIG',
          `${key} must be a positive safe integer.`
        );
      }
    }

    if (
      !Number.isSafeInteger(this.config.maxRetries) ||
      this.config.maxRetries < 0 ||
      this.config.maxRetries > 5
    ) {
      throw new WalletError(
        'INVALID_RPC_CONFIG',
        'maxRetries must be between 0 and 5.'
      );
    }

    if (
      !Number.isSafeInteger(this.config.retryDelay) ||
      this.config.retryDelay < 0
    ) {
      throw new WalletError(
        'INVALID_RPC_CONFIG',
        'retryDelay must be a non-negative safe integer.'
      );
    }

    if (this.config.jsonRpcVersion !== '2.0') {
      throw new WalletError(
        'INVALID_RPC_CONFIG',
        'Only JSON-RPC 2.0 is currently supported.'
      );
    }
  }
}

module.exports = {
  RPCClient,
  DEFAULTS,
};
