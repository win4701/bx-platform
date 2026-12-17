"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

function createRes() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

describe("Auth & RBAC Middleware", () => {
  it("rejects missing user in requireRole with 401", () => {
    const authModulePath = path.resolve(__dirname, "../modules/auth.js");
    require.cache[authModulePath] = {
      id: authModulePath,
      filename: authModulePath,
      loaded: true,
      exports: {
        authMiddleware(_req, res) {
          return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
        }
      }
    };

    delete require.cache[path.resolve(__dirname, "../Middleware/auth.js")];
    const { requireRole } = require("../Middleware/auth");
    const guard = requireRole("admin");

    const req = { headers: {} };
    const res = createRes();
    let nextCalled = false;

    guard(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body?.error, "AUTHENTICATION_REQUIRED");
  });

  it("rejects unauthorized role with 403 and allows matching role", () => {
    const authModulePath = path.resolve(__dirname, "../modules/auth.js");
    require.cache[authModulePath] = {
      id: authModulePath,
      filename: authModulePath,
      loaded: true,
      exports: {
        authMiddleware(_req, _res, next) {
          next();
        }
      }
    };

    delete require.cache[path.resolve(__dirname, "../Middleware/auth.js")];
    const { requireRole } = require("../Middleware/auth");
    const guard = requireRole("admin");

    const reqUser = { user: { id: 1, role: "user" } };
    const resUser = createRes();
    guard(reqUser, resUser, () => {});
    assert.equal(resUser.statusCode, 403);
    assert.equal(resUser.body?.error, "INSUFFICIENT_PERMISSIONS");

    const reqAdmin = { user: { id: 2, role: "admin" } };
    const resAdmin = createRes();
    let adminNext = false;
    guard(reqAdmin, resAdmin, () => {
      adminNext = true;
    });
    assert.equal(adminNext, true);
  });
});
