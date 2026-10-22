
"use strict";

class ChainValidation {
  static rules = new Map();
  static listeners = new Set();

  static DEFAULTS = Object.freeze({
    maxBlockSize: 2 * 1024 * 1024,
    maxTransactionsPerBlock: 10000,
    maxTransactionSize: 256 * 1024,
    maxAddressLength: 256,
    maxHashLength: 256,
    maxIntegerDigits: 100
  });

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  static emit(event) {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        console.error("[ChainValidation] Listener error:", error);
      }
    }
  }

  static result(valid, errors = [], details = {}) {
    return {
      valid,
      errors,
      details,
      timestamp: new Date().toISOString()
    };
  }

  static isObject(value) {
    return (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value)
    );
  }

  static isNonEmptyString(value) {
    return typeof value === "string" && value.trim().length > 0;
  }

  static isSafeInteger(value, minimum = 0) {
    return Number.isSafeInteger(value) && value >= minimum;
  }

  static isNumericString(value) {
    return (
      typeof value === "string" &&
      value.length > 0 &&
      value.length <= this.DEFAULTS.maxIntegerDigits &&
      /^(0|[1-9]\d*)$/.test(value)
    );
  }

  static validateIdentifier(value, field = "identifier") {
    const errors = [];

    if (
      typeof value !== "string" ||
      value.trim().length === 0 ||
      value.length > this.DEFAULTS.maxHashLength
    ) {
      errors.push(`${field} must be a non-empty string of valid length`);
    }

    return this.result(errors.length === 0, errors);
  }

  static validateAddress(address) {
    const errors = [];

    if (typeof address !== "string") {
      errors.push("Address must be a string");
    } else {
      const value = address.trim();

      if (!value) {
        errors.push("Address is required");
      } else if (value.length > this.DEFAULTS.maxAddressLength) {
        errors.push("Address exceeds the maximum allowed length");
      } else if (/[\s\u0000-\u001f\u007f]/.test(value)) {
        errors.push("Address contains whitespace or control characters");
      }
    }

    return this.result(errors.length === 0, errors);
  }

  static validateHash(hash) {
    const errors = [];

    if (typeof hash !== "string" || hash.trim() === "") {
      errors.push("Hash must be a non-empty string");
    } else if (hash.length > this.DEFAULTS.maxHashLength) {
      errors.push("Hash exceeds the maximum allowed length");
    } else if (!/^[a-zA-Z0-9:_-]+$/.test(hash)) {
      errors.push("Hash contains unsupported characters");
    }

    return this.result(errors.length === 0, errors);
  }

  static validateAmount(amount) {
    const errors = [];

    if (typeof amount === "bigint") {
      if (amount < 0n) {
        errors.push("Amount cannot be negative");
      }
    } else if (typeof amount === "number") {
      if (!Number.isFinite(amount) || amount < 0) {
        errors.push("Amount must be a finite non-negative number");
      }
    } else if (typeof amount === "string") {
      if (!this.isNumericString(amount)) {
        errors.push("Amount must be a non-negative integer string");
      }
    } else {
      errors.push("Amount must be a number, bigint, or integer string");
    }

    return this.result(errors.length === 0, errors);
  }

  static validateNonce(nonce) {
    const errors = [];

    if (!this.isSafeInteger(nonce)) {
      errors.push("Nonce must be a non-negative safe integer");
    }

    return this.result(errors.length === 0, errors);
  }

  static validateTimestamp(timestamp) {
    const errors = [];

    const valid =
      (typeof timestamp === "number" && Number.isFinite(timestamp)) ||
      (typeof timestamp === "string" &&
        timestamp.trim() !== "" &&
        Number.isFinite(Date.parse(timestamp)));

    if (!valid) {
      errors.push("Timestamp must be a valid date or finite numeric value");
    }

    return this.result(errors.length === 0, errors);
  }

  static validateTransaction(transaction) {
    const errors = [];

    if (!this.isObject(transaction)) {
      return this.result(false, ["Transaction must be an object"]);
    }

    const sender = transaction.from ?? transaction.sender;
    const recipient = transaction.to ?? transaction.recipient;
    const hash =
      transaction.hash ??
      transaction.transactionHash ??
      transaction.txHash;

    if (sender !== undefined && sender !== null) {
      errors.push(
        ...this.validateAddress(sender).errors.map(
          (error) => `Sender: ${error}`
        )
      );
    }

    if (recipient !== undefined && recipient !== null) {
      errors.push(
        ...this.validateAddress(recipient).errors.map(
          (error) => `Recipient: ${error}`
        )
      );
    }

    if (hash !== undefined && hash !== null) {
      errors.push(
        ...this.validateHash(hash).errors.map(
          (error) => `Transaction hash: ${error}`
        )
      );
    }

    if (transaction.value !== undefined) {
      errors.push(
        ...this.validateAmount(transaction.value).errors.map(
          (error) => `Value: ${error}`
        )
      );
    } else if (transaction.amount !== undefined) {
      errors.push(
        ...this.validateAmount(transaction.amount).errors.map(
          (error) => `Amount: ${error}`
        )
      );
    }

    if (transaction.nonce !== undefined && transaction.nonce !== null) {
      errors.push(
        ...this.validateNonce(transaction.nonce).errors.map(
          (error) => `Nonce: ${error}`
        )
      );
    }

    if (
      transaction.timestamp !== undefined &&
      transaction.timestamp !== null
    ) {
      errors.push(
        ...this.validateTimestamp(transaction.timestamp).errors.map(
          (error) => `Timestamp: ${error}`
        )
      );
    }

    try {
      const serialized = JSON.stringify(transaction);

      if (
        serialized !== undefined &&
        new TextEncoder().encode(serialized).length >
          this.DEFAULTS.maxTransactionSize
      ) {
        errors.push("Transaction exceeds the maximum allowed size");
      }
    } catch {
      errors.push("Transaction cannot be serialized as JSON");
    }

    return this.result(errors.length === 0, errors);
  }

  static validateBlock(block) {
    const errors = [];

    if (!this.isObject(block)) {
      return this.result(false, ["Block must be an object"]);
    }

    const height = block.height ?? block.blockHeight ?? block.number;
    const hash = block.hash ?? block.blockHash;
    const previousHash = block.previousHash ?? block.parentHash;
    const transactions = block.transactions;

    if (height !== undefined && height !== null) {
      if (!this.isSafeInteger(height)) {
        errors.push("Block height must be a non-negative safe integer");
      }
    }

    if (hash !== undefined && hash !== null) {
      errors.push(...this.validateHash(hash).errors);
    }

    if (previousHash !== undefined && previousHash !== null) {
      errors.push(
        ...this.validateHash(previousHash).errors.map(
          (error) => `Previous hash: ${error}`
        )
      );
    }

    if (transactions !== undefined) {
      if (!Array.isArray(transactions)) {
        errors.push("Block transactions must be an array");
      } else {
        if (
          transactions.length >
          this.DEFAULTS.maxTransactionsPerBlock
        ) {
          errors.push("Block contains too many transactions");
        }

        transactions.forEach((transaction, index) => {
          const validation = this.validateTransaction(transaction);

          for (const error of validation.errors) {
            errors.push(`Transaction ${index}: ${error}`);
          }
        });
      }
    }

    try {
      const serialized = JSON.stringify(block);

      if (
        serialized !== undefined &&
        new TextEncoder().encode(serialized).length >
          this.DEFAULTS.maxBlockSize
      ) {
        errors.push("Block exceeds the maximum allowed size");
      }
    } catch {
      errors.push("Block cannot be serialized as JSON");
    }

    return this.result(errors.length === 0, errors);
  }

  static validateValidator(validator) {
    const errors = [];

    if (!this.isObject(validator)) {
      return this.result(false, ["Validator must be an object"]);
    }

    const address = validator.address ?? validator.validatorAddress;

    if (address !== undefined && address !== null) {
      errors.push(
        ...this.validateAddress(address).errors.map(
          (error) => `Validator address: ${error}`
        )
      );
    }

    if (validator.stake !== undefined) {
      errors.push(
        ...this.validateAmount(validator.stake).errors.map(
          (error) => `Stake: ${error}`
        )
      );
    }

    if (
      validator.commission !== undefined &&
      validator.commission !== null
    ) {
      const commission = validator.commission;

      if (
        typeof commission !== "number" ||
        !Number.isFinite(commission) ||
        commission < 0 ||
        commission > 100
      ) {
        errors.push("Commission must be a number between 0 and 100");
      }
    }

    return this.result(errors.length === 0, errors);
  }

  static validateCheckpoint(checkpoint) {
    const errors = [];

    if (!this.isObject(checkpoint)) {
      return this.result(false, ["Checkpoint must be an object"]);
    }

    const height = checkpoint.height ?? checkpoint.blockHeight;
    const hash = checkpoint.hash ?? checkpoint.blockHash;

    if (height !== undefined && height !== null) {
      if (!this.isSafeInteger(height)) {
        errors.push("Checkpoint height must be a non-negative safe integer");
      }
    }

    if (hash !== undefined && hash !== null) {
      errors.push(
        ...this.validateHash(hash).errors.map(
          (error) => `Checkpoint hash: ${error}`
        )
      );
    }

    return this.result(errors.length === 0, errors);
  }

  static validateSchema(value, schema) {
    const errors = [];

    if (!this.isObject(schema)) {
      return this.result(false, ["Schema must be an object"]);
    }

    if (!this.isObject(value)) {
      return this.result(false, ["Value must be an object"]);
    }

    const required = Array.isArray(schema.required)
      ? schema.required
      : [];

    for (const field of required) {
      if (
        typeof field !== "string" ||
        !Object.prototype.hasOwnProperty.call(value, field) ||
        value[field] === undefined ||
        value[field] === null
      ) {
        errors.push(`Required field missing: ${String(field)}`);
      }
    }

    const properties = this.isObject(schema.properties)
      ? schema.properties
      : {};

    for (const [field, rules] of Object.entries(properties)) {
      if (!Object.prototype.hasOwnProperty.call(value, field)) {
        continue;
      }

      const fieldValue = value[field];

      if (!this.isObject(rules)) {
        continue;
      }

      if (rules.type && !this.matchesType(fieldValue, rules.type)) {
        errors.push(`Field "${field}" must be of type ${rules.type}`);
        continue;
      }

      if (
        typeof fieldValue === "string" &&
        typeof rules.minLength === "number" &&
        fieldValue.length < rules.minLength
      ) {
        errors.push(`Field "${field}" is shorter than allowed`);
      }

      if (
        typeof fieldValue === "string" &&
        typeof rules.maxLength === "number" &&
        fieldValue.length > rules.maxLength
      ) {
        errors.push(`Field "${field}" exceeds the allowed length`);
      }

      if (
        typeof fieldValue === "number" &&
        !Number.isFinite(fieldValue)
      ) {
        errors.push(`Field "${field}" must be finite`);
      } else if (
        typeof fieldValue === "number" &&
        typeof rules.minimum === "number" &&
        fieldValue < rules.minimum
      ) {
        errors.push(`Field "${field}" is below the minimum`);
      } else if (
        typeof fieldValue === "number" &&
        typeof rules.maximum === "number" &&
        fieldValue > rules.maximum
      ) {
        errors.push(`Field "${field}" exceeds the maximum`);
      }

      if (
        Array.isArray(rules.enum) &&
        !rules.enum.some((item) => Object.is(item, fieldValue))
      ) {
        errors.push(`Field "${field}" has an unsupported value`);
      }
    }

    if (schema.additionalProperties === false) {
      for (const field of Object.keys(value)) {
        if (!Object.prototype.hasOwnProperty.call(properties, field)) {
          errors.push(`Unexpected field: ${field}`);
        }
      }
    }

    return this.result(errors.length === 0, errors);
  }

  static matchesType(value, type) {
    switch (type) {
      case "object":
        return this.isObject(value);
      case "array":
        return Array.isArray(value);
      case "string":
        return typeof value === "string";
      case "number":
        return typeof value === "number" && Number.isFinite(value);
      case "integer":
        return Number.isSafeInteger(value);
      case "boolean":
        return typeof value === "boolean";
      case "null":
        return value === null;
      default:
        return false;
    }
  }

  static registerRule(name, validator) {
    if (typeof name !== "string" || !name.trim()) {
      throw new TypeError("Rule name is required");
    }

    if (typeof validator !== "function") {
      throw new TypeError("Rule validator must be a function");
    }

    this.rules.set(name, validator);
    this.emit({ type: "rule:registered", name });

    return () => this.rules.delete(name);
  }

  static validateCustom(name, value, context = {}) {
    const validator = this.rules.get(name);

    if (!validator) {
      return this.result(false, [`Unknown validation rule: ${name}`]);
    }

    try {
      const outcome = validator(value, context);

      if (outcome && typeof outcome.then === "function") {
        return outcome.then((result) => this.normalizeCustomResult(result));
      }

      return this.normalizeCustomResult(outcome);
    } catch (error) {
      return this.result(false, [
        error instanceof Error ? error.message : "Custom validation failed"
      ]);
    }
  }

  static normalizeCustomResult(outcome) {
    if (typeof outcome === "boolean") {
      return this.result(outcome, outcome ? [] : ["Validation failed"]);
    }

    if (outcome && typeof outcome === "object") {
      const errors = Array.isArray(outcome.errors)
        ? outcome.errors.map(String)
        : [];

      const valid =
        typeof outcome.valid === "boolean"
          ? outcome.valid
          : errors.length === 0;

      return this.result(valid, errors, outcome.details ?? {});
    }

    return this.result(false, ["Custom validator returned an invalid result"]);
  }

  static assert(result) {
    if (!result || result.valid !== true) {
      const errors = result?.errors ?? ["Validation failed"];
      const error = new Error(errors.join("; "));
      error.name = "ChainValidationError";
      error.validation = result;
      throw error;
    }

    return true;
  }
}

if (typeof window !== "undefined") {
  window.ChainValidation = ChainValidation;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainValidation;
}
