'use strict';

const { WalletError } = require('../utils/errors');
const DEFAULTS = Object.freeze({
  timeout: 15000, maxResponseSize: 2 * 1024 * 1024,
  maxRequestSize: 1024 * 1024, maxRetries: 0, retryDelay: 500,
  jsonRpcVersion: '2.0', headers: {},
});
class RPCClient {
  constructor({ url, config = {}, fetchImpl = globalThis.fetch } = {}) {
    if (typeof url !== 'string' || !url.trim()) throw new WalletError('INVALID_RPC_URL', 'A valid RPC URL is required.');
    let parsed;
    try { parsed = new URL(url); } catch { throw new WalletError('INVALID_RPC_URL', 'RPC URL must be a valid URL.'); }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new WalletError('INVALID_RPC_PROTOCOL', 'RPC URL must use HTTP or HTTPS and contain no embedded credentials.');
    if (typeof fetchImpl !== 'function') throw new WalletError('FETCH_UNAVAILABLE', 'A compatible fetch implementation is required.');
    this.url = parsed.toString();
    this.fetch = fetchImpl;
    this.config = Object.freeze({ ...DEFAULTS, ...config, headers: Object.freeze({ ...DEFAULTS.headers, ...(config.headers || {}) }) });
    this._validateConfig();
    this._requestId = 0;
  }
  async request(method, params = []) {
    this._validateMethod(method); this._validateParams(params);
    const requestBody = { jsonrpc: '2.0', id: this._nextRequestId(), method, params };
    const serialized = JSON.stringify(requestBody);
    if (Buffer.byteLength(serialized, 'utf8') > this.config.maxRequestSize) throw new WalletError('RPC_REQUEST_TOO_LARGE', 'RPC request exceeds the configured size limit.');
    let lastError;
    for (let attempt = 0; attempt <= this.config.maxRetries; attempt += 1) {
      try { return await this._sendRequest(serialized, requestBody.id); }
      catch (error) {
        lastError = error;
        if (!this._isRetryable(error) || attempt === this.config.maxRetries) throw error;
        await this._delay(this.config.retryDelay * (attempt + 1));
      }
    }
    throw lastError;
  }
  async _sendRequest(body, requestId) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeout);
    try {
      const response = await this.fetch(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...this.config.headers },
        body, signal: controller.signal,
      });
      if (!response || typeof response.ok !== 'boolean' || !response.headers) throw new WalletError('RPC_INVALID_HTTP_RESPONSE', 'RPC returned an invalid HTTP response.');
      const responseText = await this._readResponse(response);
      if (!response.ok) throw new WalletError('RPC_HTTP_ERROR', `RPC server returned HTTP ${response.status}.`, { status: response.status, details: { retryable: response.status === 408 || response.status === 429 || response.status >= 500 } });
      let payload;
      try { payload = JSON.parse(responseText); } catch (cause) { throw new WalletError('RPC_INVALID_JSON', 'RPC server returned invalid JSON.', { cause }); }
      return this._parseResponse(payload, requestId);
    } catch (error) {
      if (error instanceof WalletError) throw error;
      if (error?.name === 'AbortError') throw new WalletError('RPC_TIMEOUT', 'RPC request timed out.');
      throw new WalletError('RPC_CONNECTION_ERROR', 'Unable to connect to the RPC server.', { cause: error });
    } finally { clearTimeout(timeout); }
  }
  async _readResponse(response) {
    const header = response.headers.get?.('content-length');
    if (header !== null && header !== undefined) {
      const size = Number(header);
      if (Number.isFinite(size) && size > this.config.maxResponseSize) throw new WalletError('RPC_RESPONSE_TOO_LARGE', 'RPC response exceeds the configured size limit.');
    }
    if (!response.body || typeof response.body.getReader !== 'function') {
      const text = await response.text();
      if (Buffer.byteLength(text, 'utf8') > this.config.maxResponseSize) throw new WalletError('RPC_RESPONSE_TOO_LARGE', 'RPC response exceeds the configured size limit.');
      return text;
    }
    const reader = response.body.getReader(); const chunks = []; let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        total += value.byteLength;
        if (total > this.config.maxResponseSize) { await reader.cancel(); throw new WalletError('RPC_RESPONSE_TOO_LARGE', 'RPC response exceeds the configured size limit.'); }
        chunks.push(Buffer.from(value));
      }
    } finally { reader.releaseLock?.(); }
    return Buffer.concat(chunks).toString('utf8');
  }
  _parseResponse(payload, expectedId) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new WalletError('RPC_INVALID_RESPONSE', 'RPC response must be a JSON object.');
    if (payload.jsonrpc !== '2.0') throw new WalletError('RPC_VERSION_MISMATCH', 'RPC response uses an unsupported JSON-RPC version.');
    if (payload.id !== expectedId) throw new WalletError('RPC_ID_MISMATCH', 'RPC response ID does not match the request.');
    const hasResult = Object.prototype.hasOwnProperty.call(payload, 'result');
    const hasError = Object.prototype.hasOwnProperty.call(payload, 'error');
    if (hasResult === hasError) throw new WalletError('RPC_INVALID_RESPONSE', 'RPC response must contain exactly one of result or error.');
    if (hasError) {
      const e = payload.error;
      if (!e || typeof e !== 'object' || !Number.isInteger(e.code) || typeof e.message !== 'string') throw new WalletError('RPC_INVALID_ERROR', 'RPC server returned an invalid error object.');
      throw new WalletError('RPC_REMOTE_ERROR', 'RPC server reported an error.', { status: 502, details: { rpcCode: e.code } });
    }
    return payload.result;
  }
  _validateMethod(method) {
    if (typeof method !== 'string' || !/^[a-zA-Z0-9_.]+$/.test(method) || method.length > 128) throw new WalletError('INVALID_RPC_METHOD', 'RPC method name is invalid.');
  }
  _validateParams(params) {
    if (params === null || typeof params !== 'object') throw new WalletError('INVALID_RPC_PARAMS', 'RPC params must be an array or object.');
  }
  _nextRequestId() { this._requestId = this._requestId >= Number.MAX_SAFE_INTEGER ? 1 : this._requestId + 1; return this._requestId; }
  _isRetryable(error) {
    if (error.code === 'RPC_HTTP_ERROR') return error.details?.retryable === true;
    return ['RPC_TIMEOUT', 'RPC_CONNECTION_ERROR'].includes(error.code);
  }
  _delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
  _validateConfig() {
    for (const key of ['timeout', 'maxResponseSize', 'maxRequestSize']) {
      if (!Number.isSafeInteger(this.config[key]) || this.config[key] <= 0) throw new WalletError('INVALID_RPC_CONFIG', `${key} must be a positive safe integer.`);
    }
    if (!Number.isSafeInteger(this.config.maxRetries) || this.config.maxRetries < 0 || this.config.maxRetries > 5) throw new WalletError('INVALID_RPC_CONFIG', 'maxRetries must be between 0 and 5.');
    if (!Number.isSafeInteger(this.config.retryDelay) || this.config.retryDelay < 0) throw new WalletError('INVALID_RPC_CONFIG', 'retryDelay must be a non-negative safe integer.');
    if (this.config.jsonRpcVersion !== '2.0') throw new WalletError('INVALID_RPC_CONFIG', 'Only JSON-RPC 2.0 is currently supported.');
  }
}
module.exports = { RPCClient, DEFAULTS };
