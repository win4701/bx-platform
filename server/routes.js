import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

/**
 * BXS Network — API Routes
 * Version 4.2.0
 *
 * Central route registry.
 * Business logic remains in the existing server modules
 * and core BXS modules.
 */

import express from "express";
const router = express.Router();

const ROUTE_PREFIX = "/v1";

// ---------------------------------------------------------
// Helpers
// ---------------------------------------------------------

function loadModule(modulePath, name) {
  try {
    return require(modulePath);
  } catch (error) {
    // Do not hide errors originating inside an existing module.
    if (error.code === "MODULE_NOT_FOUND" &&
        error.message.includes(modulePath)) {
      console.warn(`[BXS Routes] Optional module unavailable: ${name}`);
      return null;
    }

    throw error;
  }
}

function resolveRouter(moduleValue, name) {
  if (!moduleValue) return null;

  const candidates = [
    moduleValue,
    moduleValue.router,
    moduleValue.routes,
    moduleValue.default,
  ];

  for (const candidate of candidates) {
    if (
      typeof candidate === "function" &&
      typeof candidate.use === "function" &&
      typeof candidate.handle === "function"
    ) {
      return candidate;
    }
  }

  console.warn(
    `[BXS Routes] ${name} does not export an Express Router; not mounted.`
  );

  return null;
}

function mountModule(routePath, modulePath, name) {
  const loaded = loadModule(modulePath, name);
  const moduleRouter = resolveRouter(loaded, name);

  if (moduleRouter) {
    router.use(routePath, moduleRouter);
    return true;
  }

  return false;
}

// ---------------------------------------------------------
// API metadata and health
// ---------------------------------------------------------

router.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    name: "BXS Network API",
    version: "4.2.0",
    apiPrefix: ROUTE_PREFIX,
    timestamp: new Date().toISOString(),
  });
});

router.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    status: "healthy",
    service: "bxs-api",
    timestamp: new Date().toISOString(),
  });
});

// ---------------------------------------------------------
// Existing server modules
//
// Each module is mounted only if it exports an Express Router.
// Adjust mount paths to match the existing API contract.
// ---------------------------------------------------------

const modules = [
  ["/admin", "./admin", "admin"],
  ["/users", "./users", "users"],
  ["/assets", "./assets", "assets"],
  ["/wallets", "./wallets", "wallets"],
  ["/transfers", "./transfers", "transfers"],
  ["/deposits", "./deposits", "deposits"],
  ["/withdrawals", "./withdrawals", "withdrawals"],
  ["/governance", "./governance", "governance"],
  ["/validators", "./validators", "validators"],
  ["/bridge", "./bridge", "bridge"],
  ["/treasury", "./treasury", "treasury"],
  ["/emergency", "./emergency", "emergency"],
];

const mountedModules = [];

for (const [routePath, modulePath, name] of modules) {
  if (mountModule(routePath, modulePath, name)) {
    mountedModules.push(name);
  }
}

// ---------------------------------------------------------
// API diagnostics
// ---------------------------------------------------------

router.get("/_status", (req, res) => {
  // Expose only non-sensitive routing metadata.
  res.status(200).json({
    success: true,
    version: "4.2.0",
    modules: mountedModules,
    count: mountedModules.length,
  });
});

// ---------------------------------------------------------
// Route-level not found
// app.js may also provide a global 404 handler.
// ---------------------------------------------------------

router.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "API_ROUTE_NOT_FOUND",
      message: "API route not found.",
    },
    path: req.originalUrl,
  });
});


export const router = router;

Object.assign(router, {
  router: router
});
export default router;
