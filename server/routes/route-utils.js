 "use strict";

function assertFunction(value, name) {
  if (typeof value !== "function") {
    throw new TypeError(`${name} must be a function`);
  }
}

function assertController(controller, name) {
  if (!controller || typeof controller !== "object" || Array.isArray(controller)) {
    throw new TypeError(`${name} must be a controller object`);
  }

  const seen = new Set();

  function visit(value, path) {
    if (typeof value === "function") return;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new TypeError(`${path} must be a function or controller object`);
    }
    if (seen.has(value)) return;
    seen.add(value);

    for (const [key, child] of Object.entries(value)) {
      visit(child, `${path}.${key}`);
    }
  }

  visit(controller, name);
}

function assertRouteDependencies(options, controllerName, needsPermissions = true) {
  if (!options || typeof options !== "object") {
    throw new TypeError("Route factory options must be an object");
  }

  assertController(options[controllerName], controllerName);
  assertFunction(options.authMiddleware, "authMiddleware");
  assertFunction(options.rateLimiter, "rateLimiter");

  if (needsPermissions) {
    assertFunction(options.permissionMiddleware, "permissionMiddleware");
  }
}

module.exports = {
  assertFunction,
  assertController,
  assertRouteDependencies,
};
