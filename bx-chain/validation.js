
"use strict";

class ChainValidation {
  static version = "4.2.0";

  static rules = new Map();
  static listeners = new Set();

  static DEFAULTS = Object.freeze({
    maxBlockSize: 2 * 1024 * 1024,
    maxTransactionsPerBlock: 10000,
    maxTransactionSize: 256 * 1024,
    maxAddressLength: 256,
    maxHashLength: 256,
    maxIntegerDigits: 100,
    maxSchemaDepth: 20
  });

  static config = { ...this.DEFAULTS };

  // --------------------------------------------------
  // Configuration
  // --------------------------------------------------

  static configure(options = {}) {
    if (!this.isPlainObject(options)) {
      throw new TypeError("Validation options must be an object");
    }

    const next = { ...this.config };

    for (const [key, value] of Object.entries(options)) {
      if (!Object.prototype.hasOwnProperty.call(this.DEFAULTS, key)) {
        throw new TypeError(`Unknown validation option: ${key}`);
      }

      if (
        !Number.isSafeInteger(value) ||
        value <= 0
      ) {
        throw new TypeError(
          `Validation option "${key}" must be a positive safe integer`
        );
      }

      next[key] = value;
    }

    this.config = next;

    this.emit({
      type: "configuration:changed",
      config: this.getConfig()
    });

    return this.getConfig();
  }

  static getConfig() {
    return { ...this.config };
  }

  static resetConfig() {
    this.config = { ...this.DEFAULTS };

    this.emit({
      type: "configuration:reset",
      config: this.getConfig()
    });

    return this.getConfig();
  }

  // --------------------------------------------------
  // Events
  // --------------------------------------------------

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  }

  static emit(event) {
    for (const listener of [...this.listeners]) {
      try {
        listener(event);
      } catch {
        // Listener errors must not interrupt validation.
      }
    }
  }

  // --------------------------------------------------
  // Common helpers
  // --------------------------------------------------

  static result(valid, errors = [], details = {}) {
    return {
      valid: valid === true,
      errors: errors.map(String),
      details,
      version: this.version,
      timestamp: new Date().toISOString()
    };
  }

  static isPlainObject(value) {
    if (value === null || typeof value !== "object") {
      return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
      prototype === Object.prototype ||
      prototype === null
    );
  }

  static isObject(value) {
    return this.isPlainObject(value);
  }

  static isNonEmptyString(value) {
    return (
      typeof value === "string" &&
      value.trim().length > 0
    );
  }

  static isSafeInteger(value, minimum = 0) {
    return (
      Number.isSafeInteger(value) &&
      value >= minimum
    );
  }

  static isNumericString(value) {
    return (
      typeof value === "string" &&
      value.length > 0 &&
      value.length <= this.config.maxIntegerDigits &&
      /^(0|[1-9]\d*)$/.test(value)
    );
  }

  static getByteLength(value) {
    if (typeof value !== "string") {
      throw new TypeError("Expected a string");
    }

    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(value).length;
    }

    if (typeof Buffer !== "undefined") {
      return Buffer.byteLength(value, "utf8");
    }

    // UTF-8 fallback for environments without TextEncoder/Buffer.
    return unescape(encodeURIComponent(value)).length;
  }

  static safeSerialize(value) {
    return JSON.stringify(value, (key, item) => {
      if (typeof item === "bigint") {
        return item.toString();
      }

      return item;
    });
  }

  static validateSerializedSize(value, maximum, label) {
    try {
      const serialized = this.safeSerialize(value);

      if (serialized === undefined) {
        return [`${label} cannot be serialized as JSON`];
      }

      if (this.getByteLength(serialized) > maximum) {
        return [`${label} exceeds the maximum allowed size`];
      }

      return [];
    } catch {
      return [`${label} cannot be serialized as JSON`];
    }
  }

  static addPrefixedErrors(errors, validation, prefix) {
    for (const error of validation.errors) {
      errors.push(`${prefix}: ${error}`);
    }
  }

  // --------------------------------------------------
  // Identifiers
  // --------------------------------------------------

  static validateIdentifier(value, field = "identifier") {
    const errors = [];

    if (
      typeof value !== "string" ||
      value.trim().length === 0 ||
      value.length > this.config.maxHashLength
    ) {
      errors.push(
        `${field} must be a non-empty string of valid length`
      );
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
      } else if (value.length > this.config.maxAddressLength) {
        errors.push("Address exceeds the maximum allowed length");
      } else if (/[\s\u0000-\u001f\u007f]/.test(value)) {
        errors.push(
          "Address contains whitespace or control characters"
        );
      }
    }

    return this.result(errors.length === 0, errors);
  }

  static validateHash(hash) {
    const errors = [];

    if (typeof hash !== "string" || hash.trim() === "") {
      errors.push("Hash must be a non-empty string");
    } else if (hash.length > this.config.maxHashLength) {
      errors.push("Hash exceeds the maximum allowed length");
    } else if (!/^[a-zA-Z0-9:_-]+$/.test(hash)) {
      errors.push("Hash contains unsupported characters");
    }

    return this.result(errors.length === 0, errors);
  }

  // --------------------------------------------------
  // Numeric values
  // --------------------------------------------------

  static validateAmount(amount, options = {}) {
    const errors = [];

    const allowZero = options.allowZero !== false;
    const allowNumber = options.allowNumber === true;

    if (typeof amount === "bigint") {
      if (amount < 0n) {
        errors.push("Amount cannot be negative");
      } else if (!allowZero && amount === 0n) {
        errors.push("Amount must be greater than zero");
      }
    } else if (typeof amount === "string") {
      if (!this.isNumericString(amount)) {
        errors.push(
          "Amount must be a non-negative integer string"
        );
      } else if (!allowZero && /^0+$/.test(amount)) {
        errors.push("Amount must be greater than zero");
      }
    } else if (typeof amount === "number") {
      if (!allowNumber) {
        errors.push(
          "Number amounts are disabled; use an integer string or bigint"
        );
      } else if (
        !Number.isSafeInteger(amount) ||
        amount < 0
      ) {
        errors.push(
          "Amount must be a non-negative safe integer"
        );
      } else if (!allowZero && amount === 0) {
        errors.push("Amount must be greater than zero");
      }
    } else {
      errors.push(
        "Amount must be a bigint or non-negative integer string"
      );
    }

    return this.result(errors.length === 0, errors);
  }

  static validateNonce(nonce) {
    const errors = [];

    if (!this.isSafeInteger(nonce)) {
      errors.push(
        "Nonce must be a non-negative safe integer"
      );
    }

    return this.result(errors.length === 0, errors);
  }

  static validateHeight(height, field = "Height") {
    const errors = [];

    if (!this.isSafeInteger(height)) {
      errors.push(
        `${field} must be a non-negative safe integer`
      );
    }

    return this.result(errors.length === 0, errors);
  }

  static validateTimestamp(timestamp) {
    const errors = [];

    const valid =
      (
        typeof timestamp === "number" &&
        Number.isFinite(timestamp)
      ) ||
      (
        typeof timestamp === "string" &&
        timestamp.trim() !== "" &&
        Number.isFinite(Date.parse(timestamp))
      );

    if (!valid) {
      errors.push(
        "Timestamp must be a valid date or finite numeric value"
      );
    }

    return this.result(errors.length === 0, errors);
  }

  // --------------------------------------------------
  // Transaction validation
  // --------------------------------------------------

  static validateTransaction(transaction, options = {}) {
    const errors = [];

    if (!this.isObject(transaction)) {
      return this.result(
        false,
        ["Transaction must be a plain object"]
      );
    }

    const requireFields = options.requireFields !== false;

    const sender = transaction.from ?? transaction.sender;
    const recipient = transaction.to ?? transaction.recipient;

    const hash =
      transaction.hash ??
      transaction.transactionHash ??
      transaction.txHash;

    const amount =
      transaction.value !== undefined
        ? transaction.value
        : transaction.amount;

    if (requireFields && sender == null) {
      errors.push("Transaction sender is required");
    }

    if (requireFields && recipient == null) {
      errors.push("Transaction recipient is required");
    }

    if (requireFields && amount === undefined) {
      errors.push("Transaction amount is required");
    }

    if (sender !== undefined && sender !== null) {
      this.addPrefixedErrors(
        errors,
        this.validateAddress(sender),
        "Sender"
      );
    }

    if (recipient !== undefined && recipient !== null) {
      this.addPrefixedErrors(
        errors,
        this.validateAddress(recipient),
        "Recipient"
      );
    }

    if (hash !== undefined && hash !== null) {
      this.addPrefixedErrors(
        errors,
        this.validateHash(hash),
        "Transaction hash"
      );
    }

    if (amount !== undefined) {
      this.addPrefixedErrors(
        errors,
        this.validateAmount(amount, {
          allowNumber: options.allowNumberAmounts === true,
          allowZero: options.allowZeroAmount !== false
        }),
        "Amount"
      );
    }

    if (
      transaction.fee !== undefined &&
      transaction.fee !== null
    ) {
      this.addPrefixedErrors(
        errors,
        this.validateAmount(transaction.fee, {
          allowNumber: options.allowNumberAmounts === true
        }),
        "Fee"
      );
    }

    if (
      transaction.nonce !== undefined &&
      transaction.nonce !== null
    ) {
      this.addPrefixedErrors(
        errors,
        this.validateNonce(transaction.nonce),
        "Nonce"
      );
    }

    if (
      transaction.timestamp !== undefined &&
      transaction.timestamp !== null
    ) {
      this.addPrefixedErrors(
        errors,
        this.validateTimestamp(transaction.timestamp),
        "Timestamp"
      );
    }

    errors.push(
      ...this.validateSerializedSize(
        transaction,
        this.config.maxTransactionSize,
        "Transaction"
      )
    );

    return this.result(errors.length === 0, errors);
  }

  // --------------------------------------------------
  // Block validation
  // --------------------------------------------------

  static validateBlock(block, options = {}) {
    const errors = [];

    if (!this.isObject(block)) {
      return this.result(
        false,
        ["Block must be a plain object"]
      );
    }

    const requireFields = options.requireFields !== false;

    const height =
      block.height ??
      block.blockHeight ??
      block.number;

    const hash =
      block.hash ??
      block.blockHash;

    const previousHash =
      block.previousHash ??
      block.parentHash;

    const transactions = block.transactions;

    if (requireFields && height == null) {
      errors.push("Block height is required");
    }

    if (requireFields && hash == null) {
      errors.push("Block hash is required");
    }

    if (requireFields && !Array.isArray(transactions)) {
      errors.push("Block transactions are required");
    }

    if (height !== undefined && height !== null) {
      this.addPrefixedErrors(
        errors,
        this.validateHeight(height, "Block height"),
        "Block"
      );
    }

    if (hash !== undefined && hash !== null) {
      this.addPrefixedErrors(
        errors,
        this.validateHash(hash),
        "Block hash"
      );
    }

    if (previousHash !== undefined && previousHash !== null) {
      this.addPrefixedErrors(
        errors,
        this.validateHash(previousHash),
        "Previous hash"
      );
    }

    if (transactions !== undefined) {
      if (!Array.isArray(transactions)) {
        errors.push("Block transactions must be an array");
      } else {
        if (
          transactions.length >
          this.config.maxTransactionsPerBlock
        ) {
          errors.push(
            "Block contains too many transactions"
          );
        }

        transactions.forEach((transaction, index) => {
          const validation = this.validateTransaction(
            transaction,
            {
              requireFields: options.requireTransactionFields !== false,
              allowNumberAmounts: options.allowNumberAmounts === true
            }
          );

          for (const error of validation.errors) {
            errors.push(`Transaction ${index}: ${error}`);
          }
        });
      }
    }

    errors.push(
      ...this.validateSerializedSize(
        block,
        this.config.maxBlockSize,
        "Block"
      )
    );

    return this.result(errors.length === 0, errors);
  }

  // --------------------------------------------------
  // Validator validation
  // --------------------------------------------------

  static validateValidator(validator) {
    const errors = [];

    if (!this.isObject(validator)) {
      return this.result(
        false,
        ["Validator must be a plain object"]
      );
    }

    const address =
      validator.address ??
      validator.validatorAddress;

    if (address === undefined || address === null) {
      errors.push("Validator address is required");
    } else {
      this.addPrefixedErrors(
        errors,
        this.validateAddress(address),
        "Validator address"
      );
    }

    if (validator.stake !== undefined) {
      this.addPrefixedErrors(
        errors,
        this.validateAmount(validator.stake),
        "Stake"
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
        errors.push(
          "Commission must be a number between 0 and 100"
        );
      }
    }

    return this.result(errors.length === 0, errors);
  }

  // --------------------------------------------------
  // Checkpoint validation
  // --------------------------------------------------

  static validateCheckpoint(checkpoint) {
    const errors = [];

    if (!this.isObject(checkpoint)) {
      return this.result(
        false,
        ["Checkpoint must be a plain object"]
      );
    }

    const height =
      checkpoint.height ??
      checkpoint.blockHeight;

    const hash =
      checkpoint.hash ??
      checkpoint.blockHash;

    if (height === undefined || height === null) {
      errors.push("Checkpoint height is required");
    } else {
      this.addPrefixedErrors(
        errors,
        this.validateHeight(height, "Checkpoint height"),
        "Checkpoint"
      );
    }

    if (hash === undefined || hash === null) {
      errors.push("Checkpoint hash is required");
    } else {
      this.addPrefixedErrors(
        errors,
        this.validateHash(hash),
        "Checkpoint hash"
      );
    }

    return this.result(errors.length === 0, errors);
  }

  // --------------------------------------------------
  // Schema validation
  // --------------------------------------------------

  static validateSchema(value, schema, depth = 0) {
    const errors = [];

    if (depth > this.config.maxSchemaDepth) {
      return this.result(
        false,
        ["Schema nesting exceeds the maximum depth"]
      );
    }

    if (!this.isObject(schema)) {
      return this.result(
        false,
        ["Schema must be a plain object"]
      );
    }

    if (!this.isObject(value)) {
      return this.result(
        false,
        ["Value must be a plain object"]
      );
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
        errors.push(
          `Required field missing: ${String(field)}`
        );
      }
    }

    const properties = this.isObject(schema.properties)
      ? schema.properties
      : {};

    for (const [field, rules] of Object.entries(properties)) {
      if (!Object.prototype.hasOwnProperty.call(value, field)) {
        continue;
      }

      if (!this.isObject(rules)) {
        errors.push(`Invalid schema rules for "${field}"`);
        continue;
      }

      const fieldValue = value[field];

      if (
        rules.type &&
        !this.matchesType(fieldValue, rules.type)
      ) {
        errors.push(
          `Field "${field}" must be of type ${rules.type}`
        );
        continue;
      }

      if (
        typeof fieldValue === "string" &&
        typeof rules.minLength === "number" &&
        fieldValue.length < rules.minLength
      ) {
        errors.push(
          `Field "${field}" is shorter than allowed`
        );
      }

      if (
        typeof fieldValue === "string" &&
        typeof rules.maxLength === "number" &&
        fieldValue.length > rules.maxLength
      ) {
        errors.push(
          `Field "${field}" exceeds the allowed length`
        );
      }

      if (typeof fieldValue === "number") {
        if (!Number.isFinite(fieldValue)) {
          errors.push(`Field "${field}" must be finite`);
        } else {
          if (
            typeof rules.minimum === "number" &&
            fieldValue < rules.minimum
          ) {
            errors.push(
              `Field "${field}" is below the minimum`
            );
          }

          if (
            typeof rules.maximum === "number" &&
            fieldValue > rules.maximum
          ) {
            errors.push(
              `Field "${field}" exceeds the maximum`
            );
          }
        }
      }

      if (
        Array.isArray(rules.enum) &&
        !rules.enum.some(item => Object.is(item, fieldValue))
      ) {
        errors.push(
          `Field "${field}" has an unsupported value`
        );
      }

      if (
        rules.properties &&
        this.isObject(fieldValue)
      ) {
        const nested = this.validateSchema(
          fieldValue,
          rules,
          depth + 1
        );

        for (const error of nested.errors) {
          errors.push(`${field}: ${error}`);
        }
      }
    }

    if (schema.additionalProperties === false) {
      for (const field of Object.keys(value)) {
        if (
          !Object.prototype.hasOwnProperty.call(
            properties,
            field
          )
        ) {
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
        return (
          typeof value === "number" &&
          Number.isFinite(value)
        );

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

  // --------------------------------------------------
  // Custom validation rules
  // --------------------------------------------------

  static registerRule(name, validator) {
    if (
      typeof name !== "string" ||
      !name.trim()
    ) {
      throw new TypeError("Rule name is required");
    }

    if (typeof validator !== "function") {
      throw new TypeError(
        "Rule validator must be a function"
      );
    }

    this.rules.set(name, validator);

    this.emit({
      type: "rule:registered",
      name
    });

    return () => this.unregisterRule(name);
  }

  static unregisterRule(name) {
    const removed = this.rules.delete(name);

    if (removed) {
      this.emit({
        type: "rule:unregistered",
        name
      });
    }

    return removed;
  }

  static validateCustom(name, value, context = {}) {
    const validator = this.rules.get(name);

    if (!validator) {
      return this.result(
        false,
        [`Unknown validation rule: ${name}`]
      );
    }

    try {
      const outcome = validator(value, context);

      if (
        outcome &&
        typeof outcome.then === "function"
      ) {
        return outcome
          .then(result => this.normalizeCustomResult(result))
          .catch(error =>
            this.result(false, [
              error instanceof Error
                ? error.message
                : "Custom validation failed"
            ])
          );
      }

      return this.normalizeCustomResult(outcome);
    } catch (error) {
      return this.result(false, [
        error instanceof Error
          ? error.message
          : "Custom validation failed"
      ]);
    }
  }

  static normalizeCustomResult(outcome) {
    if (typeof outcome === "boolean") {
      return this.result(
        outcome,
        outcome ? [] : ["Validation failed"]
      );
    }

    if (
      outcome &&
      typeof outcome === "object"
    ) {
      const errors = Array.isArray(outcome.errors)
        ? outcome.errors.map(String)
        : [];

      const valid =
        typeof outcome.valid === "boolean"
          ? outcome.valid
          : errors.length === 0;

      return this.result(
        valid,
        errors,
        outcome.details ?? {}
      );
    }

    return this.result(
      false,
      ["Custom validator returned an invalid result"]
    );
  }

  // --------------------------------------------------
  // Assertion helper
  // --------------------------------------------------

  static assert(validation) {
    if (!validation || validation.valid !== true) {
      const errors = validation?.errors ?? [
        "Validation failed"
      ];

      const error = new Error(errors.join("; "));

      error.name = "ChainValidationError";
      error.code = "CHAIN_VALIDATION_FAILED";
      error.validation = validation ?? null;

      throw error;
    }

    return true;
  }
}

// --------------------------------------------------
// Browser and Node.js exports
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainValidation = ChainValidation;
}

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainValidation;
}
