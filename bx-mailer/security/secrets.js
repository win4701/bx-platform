'use strict';

// Read secrets at runtime; never persist them in this package.
function readSecret(name, env = process.env) {
  const value = env[name];
  return typeof value === 'string' && value.length ? value : null;
}
module.exports = { readSecret };
