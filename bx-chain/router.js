
"use strict";

class ChainRouter {
  static VERSION = "4.2.0";

  static routes = new Map();
  static middleware = [];
  static listeners = new Set();

  static currentRoute = null;
  static started = false;

  static basePath = "/api/chain";
  static maxBodySize = 2 * 1024 * 1024;
  static maxUrlLength = 8192;
  static maxQueryLength = 4096;
  static requireStarted = false;

  static METHODS = Object.freeze([
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
    "HEAD"
  ]);

  static RESERVED_KEYS = new Set([
    "__proto__",
    "prototype",
    "constructor"
  ]);

  // --------------------------------------------------
  // Basic utilities
  // --------------------------------------------------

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

  static createSafeObject() {
    return Object.create(null);
  }

  static getByteLength(value) {
    if (typeof value === "string") {
      if (typeof TextEncoder !== "undefined") {
        return new TextEncoder().encode(value).length;
      }

      if (typeof Buffer !== "undefined") {
        return Buffer.byteLength(value, "utf8");
      }

      return value.length;
    }

    const serialized = JSON.stringify(value);

    if (typeof serialized !== "string") {
      throw new TypeError("Body is not JSON serializable");
    }

    return this.getByteLength(serialized);
  }

  static normalizePath(path) {
    if (typeof path !== "string" || !path.trim()) {
      throw new TypeError(
        "Route path must be a non-empty string"
      );
    }

    const input = path.trim();

    if (
      /[?#\u0000-\u001f\u007f\\]/.test(input)
    ) {
      throw new TypeError(
        "Route path contains invalid characters"
      );
    }

    const normalized = input.replace(/\/+/g, "/");

    const leadingSlash = normalized.startsWith("/")
      ? normalized
      : `/${normalized}`;

    const result =
      leadingSlash.length > 1
        ? leadingSlash.replace(/\/+$/, "")
        : "/";

    const segments = result.split("/");

    if (
      segments.some(
        (segment) =>
          segment === "." ||
          segment === ".."
      )
    ) {
      throw new TypeError(
        "Route path cannot contain dot segments"
      );
    }

    return result;
  }

  static normalizeMethod(method) {
    if (typeof method !== "string") {
      throw new TypeError(
        "HTTP method must be a string"
      );
    }

    const normalized = method.trim().toUpperCase();

    if (!this.METHODS.includes(normalized)) {
      throw new TypeError(
        `Unsupported HTTP method: ${normalized}`
      );
    }

    return normalized;
  }

  static compilePath(path) {
    const normalized = this.normalizePath(path);
    const keys = [];
    const wildcardKeys = new Set();

    const segments = normalized.split("/").map(
      (segment) => {
        if (segment.startsWith(":")) {
          const key = segment.slice(1);

          if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
            throw new TypeError(
              `Invalid route parameter: ${segment}`
            );
          }

          if (this.RESERVED_KEYS.has(key)) {
            throw new TypeError(
              `Reserved route parameter: ${key}`
            );
          }

          if (keys.includes(key)) {
            throw new TypeError(
              `Duplicate route parameter: ${key}`
            );
          }

          keys.push(key);

          return "([^/]+)";
        }

        if (segment === "*") {
          if (keys.includes("wildcard")) {
            throw new TypeError(
              "Only one wildcard is allowed per route"
            );
          }

          keys.push("wildcard");
          wildcardKeys.add("wildcard");

          return "(.*)";
        }

        return segment.replace(
          /[.*+?^${}()|[\]\\]/g,
          "\\$&"
        );
      }
    );

    return {
      path: normalized,
      keys,
      wildcardKeys,
      regex: new RegExp(
        `^${segments.join("/")}/?$`
      )
    };
  }

  static getRouteKey(method, path) {
    return `${method} ${path}`;
  }

  // --------------------------------------------------
  // Route registration
  // --------------------------------------------------

  static register(
    method,
    path,
    handler,
    options = {}
  ) {
    const normalizedMethod =
      this.normalizeMethod(method);

    const compiled = this.compilePath(path);

    if (typeof handler !== "function") {
      throw new TypeError(
        "Route handler must be a function"
      );
    }

    if (!this.isPlainObject(options)) {
      throw new TypeError(
        "Route options must be a plain object"
      );
    }

    const key = this.getRouteKey(
      normalizedMethod,
      compiled.path
    );

    if (
      this.routes.has(key) &&
      options.replace !== true
    ) {
      throw new Error(
        `Route already registered: ${key}`
      );
    }

    const routeMiddleware =
      options.middleware === undefined
        ? []
        : options.middleware;

    if (!Array.isArray(routeMiddleware)) {
      throw new TypeError(
        "Route middleware must be an array"
      );
    }

    if (
      routeMiddleware.some(
        (item) => typeof item !== "function"
      )
    ) {
      throw new TypeError(
        "Route middleware must contain functions only"
      );
    }

    const route = {
      method: normalizedMethod,
      path: compiled.path,
      keys: compiled.keys,
      wildcardKeys: compiled.wildcardKeys,
      regex: compiled.regex,
      handler,
      middleware: [...routeMiddleware],
      metadata: options.metadata ?? null,
      registeredAt: Date.now()
    };

    this.routes.set(key, route);

    this.emit("route:registered", {
      method: normalizedMethod,
      path: compiled.path
    });

    return () =>
      this.unregister(
        normalizedMethod,
        compiled.path
      );
  }

  static get(path, handler, options) {
    return this.register("GET", path, handler, options);
  }

  static post(path, handler, options) {
    return this.register("POST", path, handler, options);
  }

  static put(path, handler, options) {
    return this.register("PUT", path, handler, options);
  }

  static patch(path, handler, options) {
    return this.register("PATCH", path, handler, options);
  }

  static delete(path, handler, options) {
    return this.register("DELETE", path, handler, options);
  }

  static options(path, handler, options) {
    return this.register("OPTIONS", path, handler, options);
  }

  static head(path, handler, options) {
    return this.register("HEAD", path, handler, options);
  }

  static unregister(method, path) {
    const normalizedMethod =
      this.normalizeMethod(method);

    const normalizedPath =
      this.normalizePath(path);

    const key = this.getRouteKey(
      normalizedMethod,
      normalizedPath
    );

    const removed = this.routes.delete(key);

    if (removed) {
      this.emit("route:removed", { key });
    }

    return removed;
  }

  // --------------------------------------------------
  // Global middleware
  // --------------------------------------------------

  static use(middleware) {
    if (typeof middleware !== "function") {
      throw new TypeError(
        "Middleware must be a function"
      );
    }

    this.middleware.push(middleware);

    let active = true;

    return () => {
      if (!active) return false;

      active = false;

      const index =
        this.middleware.indexOf(middleware);

      if (index === -1) return false;

      this.middleware.splice(index, 1);

      return true;
    };
  }

  // --------------------------------------------------
  // Route matching
  // --------------------------------------------------

  static match(method, pathname) {
    const normalizedMethod =
      this.normalizeMethod(method);

    const normalizedPath =
      this.normalizePath(pathname);

    const methodsToTry =
      normalizedMethod === "HEAD"
        ? ["HEAD", "GET"]
        : [normalizedMethod];

    for (const currentMethod of methodsToTry) {
      for (const route of this.routes.values()) {
        if (route.method !== currentMethod) {
          continue;
        }

        const result =
          route.regex.exec(normalizedPath);

        if (!result) continue;

        const params = this.createSafeObject();

        try {
          route.keys.forEach((key, index) => {
            const rawValue = result[index + 1];

            let value = decodeURIComponent(rawValue);

            if (
              !route.wildcardKeys.has(key) &&
              /[\/\\\u0000-\u001f\u007f]/.test(value)
            ) {
              throw new URIError(
                "Invalid route parameter"
              );
            }

            params[key] = value;
          });
        } catch {
          return {
            error: {
              status: 400,
              code: "INVALID_PATH_ENCODING",
              message:
                "Invalid URL parameter encoding"
            }
          };
        }

        return {
          route,
          params
        };
      }
    }

    return null;
  }

  // --------------------------------------------------
  // Query parsing
  // --------------------------------------------------

  static parseQuery(searchParams) {
    const query = this.createSafeObject();

    for (const [key, value] of searchParams.entries()) {
      if (this.RESERVED_KEYS.has(key)) {
        continue;
      }

      if (Object.prototype.hasOwnProperty.call(query, key)) {
        const existing = query[key];

        if (Array.isArray(existing)) {
          existing.push(value);
        } else {
          query[key] = [existing, value];
        }
      } else {
        query[key] = value;
      }
    }

    return query;
  }

  // --------------------------------------------------
  // Request body validation
  // --------------------------------------------------

  static validateBody(body) {
    if (body === undefined || body === null) {
      return null;
    }

    let size;

    try {
      size = this.getByteLength(body);
    } catch {
      return {
        status: 400,
        code: "INVALID_BODY",
        message:
          "Request body is not serializable"
      };
    }

    if (size > this.maxBodySize) {
      return {
        status: 413,
        code: "BODY_TOO_LARGE",
        message: "Request body is too large"
      };
    }

    return null;
  }

  // --------------------------------------------------
  // Response helpers
  // --------------------------------------------------

  static normalizeHeaders(headers = {}) {
    if (
      !this.isPlainObject(headers) &&
      !(headers instanceof Map)
    ) {
      throw new TypeError(
        "Response headers must be an object or Map"
      );
    }

    const result = this.createSafeObject();

    const entries =
      headers instanceof Map
        ? headers.entries()
        : Object.entries(headers);

    for (const [rawName, rawValue] of entries) {
      const name = String(rawName).toLowerCase();

      if (
        !/^[!#$%&'*+\-.^_`|~0-9a-z]+$/.test(name)
      ) {
        throw new TypeError(
          "Invalid response header name"
        );
      }

      if (rawValue === undefined || rawValue === null) {
        continue;
      }

      const value = String(rawValue);

      if (/[\r\n\u0000]/.test(value)) {
        throw new TypeError(
          "Invalid response header value"
        );
      }

      result[name] = value;
    }

    if (!result["content-type"]) {
      result["content-type"] =
        "application/json; charset=utf-8";
    }

    return result;
  }

  static response(
    status,
    body,
    headers = {},
    headOnly = false
  ) {
    if (
      !Number.isInteger(status) ||
      status < 100 ||
      status > 599
    ) {
      throw new TypeError(
        "Invalid HTTP response status"
      );
    }

    return {
      __chainRouterResponse: true,
      status,
      headers: this.normalizeHeaders(headers),
      body: headOnly ? null : body
    };
  }

  static normalizeHandlerResponse(
    result,
    context,
    headOnly
  ) {
    if (
      result &&
      result.__chainRouterResponse === true
    ) {
      return this.response(
        result.status,
        result.body,
        {
          ...result.headers,
          ...context.responseHeaders
        },
        headOnly
      );
    }

    return this.response(
      context.status,
      result === undefined ? null : result,
      context.responseHeaders,
      headOnly
    );
  }

  // --------------------------------------------------
  // Middleware pipeline
  // --------------------------------------------------

  static async runMiddleware(
    middleware,
    context,
    finalHandler
  ) {
    let index = -1;

    const execute = async (position) => {
      if (position <= index) {
        throw new Error(
          "Middleware next() called more than once"
        );
      }

      index = position;

      if (position >= middleware.length) {
        return finalHandler();
      }

      const current = middleware[position];

      let nextCalled = false;
      let nextPromise = null;

      const next = () => {
        if (nextCalled) {
          return Promise.reject(
            new Error(
              "Middleware next() called more than once"
            )
          );
        }

        nextCalled = true;

        nextPromise = execute(position + 1);

        return nextPromise;
      };

      const result = await current(context, next);

      if (nextPromise) {
        const nextResult = await nextPromise;

        return result === undefined
          ? nextResult
          : result;
      }

      return result;
    };

    return execute(0);
  }

  // --------------------------------------------------
  // Request dispatch
  // --------------------------------------------------

  static async dispatch(request = {}) {
    if (!this.isPlainObject(request)) {
      return this.response(400, {
        error: "Invalid request object",
        code: "INVALID_REQUEST"
      });
    }

    if (
      this.requireStarted &&
      !this.started
    ) {
      return this.response(503, {
        error: "Router is not running",
        code: "ROUTER_NOT_STARTED"
      });
    }

    let method;

    try {
      method = this.normalizeMethod(
        request.method ?? "GET"
      );
    } catch {
      return this.response(405, {
        error: "Unsupported HTTP method",
        code: "METHOD_NOT_ALLOWED"
      });
    }

    const rawUrl =
      request.url ?? request.path ?? "/";

    if (
      typeof rawUrl !== "string" ||
      rawUrl.length > this.maxUrlLength
    ) {
      return this.response(414, {
        error: "Request URL is too long or invalid",
        code: "URL_TOO_LONG"
      });
    }

    let url;

    try {
      url = new URL(rawUrl, "http://localhost");
    } catch {
      return this.response(400, {
        error: "Invalid request URL",
        code: "INVALID_URL"
      });
    }

    if (url.search.length > this.maxQueryLength) {
      return this.response(414, {
        error: "Request query is too long",
        code: "QUERY_TOO_LONG"
      });
    }

    const pathname = url.pathname;

    if (
      !pathname.startsWith(this.basePath) ||
      (
        pathname.length > this.basePath.length &&
        pathname[this.basePath.length] !== "/"
      )
    ) {
      return this.response(404, {
        error: "Route not found",
        code: "ROUTE_NOT_FOUND"
      });
    }

    const routePath =
      pathname.slice(this.basePath.length) || "/";

    let match;

    try {
      match = this.match(method, routePath);
    } catch {
      return this.response(400, {
        error: "Invalid route",
        code: "INVALID_ROUTE"
      });
    }

    if (match?.error) {
      return this.response(
        match.error.status,
        {
          error: match.error.message,
          code: match.error.code
        },
        {},
        method === "HEAD"
      );
    }

    if (!match?.route) {
      return this.response(
        404,
        {
          error: "Route not found",
          code: "ROUTE_NOT_FOUND"
        },
        {},
        method === "HEAD"
      );
    }

    const bodyError =
      this.validateBody(request.body);

    if (bodyError) {
      return this.response(
        bodyError.status,
        {
          error: bodyError.message,
          code: bodyError.code
        },
        {},
        method === "HEAD"
      );
    }

    const context = {
      request,
      method,
      path: routePath,

      query: this.parseQuery(url.searchParams),
      params: match.params,

      body: request.body,
      headers: request.headers ?? {},
      state: request.state ?? this.createSafeObject(),

      route: {
        method: match.route.method,
        path: match.route.path,
        metadata: match.route.metadata
      },

      status: 200,
      responseHeaders: this.createSafeObject(),

      setStatus(status) {
        if (
          !Number.isInteger(status) ||
          status < 100 ||
          status > 599
        ) {
          throw new TypeError(
            "Invalid HTTP status"
          );
        }

        this.status = status;
      },

      setHeader(name, value) {
        const normalizedName =
          String(name).toLowerCase();

        if (
          !/^[!#$%&'*+\-.^_`|~0-9a-z]+$/.test(
            normalizedName
          )
        ) {
          throw new TypeError(
            "Invalid response header name"
          );
        }

        if (
          value === undefined ||
          value === null
        ) {
          throw new TypeError(
            "Response header value is required"
          );
        }

        const normalizedValue = String(value);

        if (/[\r\n\u0000]/.test(normalizedValue)) {
          throw new TypeError(
            "Invalid response header value"
          );
        }

        this.responseHeaders[normalizedName] =
          normalizedValue;
      }
    };

    const pipeline = [
      ...this.middleware,
      ...match.route.middleware
    ];

    const previousRoute = this.currentRoute;

    this.currentRoute = {
      method,
      path: routePath,
      startedAt: Date.now()
    };

    try {
      const result = await this.runMiddleware(
        pipeline,
        context,
        async () => match.route.handler(context)
      );

      return this.normalizeHandlerResponse(
        result,
        context,
        method === "HEAD"
      );
    } catch (error) {
      this.emit("route:error", {
        method,
        path: routePath,
        message:
          error instanceof Error
            ? error.message
            : String(error)
      });

      const status =
        Number.isInteger(error?.status) &&
        error.status >= 400 &&
        error.status <= 599
          ? error.status
          : 500;

      const code =
        typeof error?.code === "string"
          ? error.code
          : "INTERNAL_ERROR";

      return this.response(
        status,
        {
          error:
            status === 500
              ? "Internal server error"
              : String(error.message || "Request failed"),
          code
        },
        {},
        method === "HEAD"
      );
    } finally {
      this.currentRoute = previousRoute;
    }
  }

  // --------------------------------------------------
  // Events
  // --------------------------------------------------

  static on(eventName, callback) {
    if (
      typeof eventName !== "string" ||
      !eventName.trim()
    ) {
      throw new TypeError(
        "Event name is required"
      );
    }

    if (typeof callback !== "function") {
      throw new TypeError(
        "Event callback must be a function"
      );
    }

    const entry = {
      eventName: eventName.trim(),
      callback
    };

    this.listeners.add(entry);

    let active = true;

    return () => {
      if (!active) return false;

      active = false;

      return this.listeners.delete(entry);
    };
  }

  static emit(eventName, payload) {
    for (const listener of [...this.listeners]) {
      if (listener.eventName !== eventName) {
        continue;
      }

      try {
        const result = listener.callback(payload);

        if (
          result &&
          typeof result.then === "function"
        ) {
          result.catch((error) => {
            this.reportListenerError(
              eventName,
              error
            );
          });
        }
      } catch (error) {
        this.reportListenerError(
          eventName,
          error
        );
      }
    }
  }

  static reportListenerError(eventName, error) {
    if (eventName === "listener:error") {
      return;
    }

    const message =
      error instanceof Error
        ? error.message
        : String(error);

    if (typeof console !== "undefined") {
      console.error(
        "[ChainRouter] Listener error:",
        message
      );
    }

    for (const listener of [...this.listeners]) {
      if (listener.eventName !== "listener:error") {
        continue;
      }

      try {
        const result = listener.callback({
          sourceEvent: eventName,
          message
        });

        if (
          result &&
          typeof result.then === "function"
        ) {
          result.catch(() => {});
        }
      } catch {
        // Listener errors must not break the router.
      }
    }
  }

  // --------------------------------------------------
  // Route information
  // --------------------------------------------------

  static listRoutes() {
    return Array.from(this.routes.values()).map(
      (route) => ({
        method: route.method,
        path: route.path,
        metadata: route.metadata,
        middlewareCount: route.middleware.length,
        registeredAt: route.registeredAt
      })
    );
  }

  static hasRoute(method, path) {
    const key = this.getRouteKey(
      this.normalizeMethod(method),
      this.normalizePath(path)
    );

    return this.routes.has(key);
  }

  static clearRoutes() {
    const count = this.routes.size;

    this.routes.clear();

    this.emit("routes:cleared", { count });

    return count;
  }

  // --------------------------------------------------
  // Configuration
  // --------------------------------------------------

  static configure(options = {}) {
    if (!this.isPlainObject(options)) {
      throw new TypeError(
        "Router configuration must be a plain object"
      );
    }

    // Validate everything before changing state.
    const next = {
      basePath: this.basePath,
      maxBodySize: this.maxBodySize,
      maxUrlLength: this.maxUrlLength,
      maxQueryLength: this.maxQueryLength,
      requireStarted: this.requireStarted
    };

    if (options.basePath !== undefined) {
      next.basePath =
        this.normalizePath(options.basePath);
    }

    const numericOptions = [
      "maxBodySize",
      "maxUrlLength",
      "maxQueryLength"
    ];

    for (const key of numericOptions) {
      if (options[key] === undefined) continue;

      if (
        !Number.isSafeInteger(options[key]) ||
        options[key] < 1
      ) {
        throw new TypeError(
          `${key} must be a positive safe integer`
        );
      }

      next[key] = options[key];
    }

    if (options.requireStarted !== undefined) {
      if (typeof options.requireStarted !== "boolean") {
        throw new TypeError(
          "requireStarted must be a boolean"
        );
      }

      next.requireStarted = options.requireStarted;
    }

    this.basePath = next.basePath;
    this.maxBodySize = next.maxBodySize;
    this.maxUrlLength = next.maxUrlLength;
    this.maxQueryLength = next.maxQueryLength;
    this.requireStarted = next.requireStarted;

    const result = {
      ...next
    };

    this.emit("router:configured", result);

    return result;
  }

  // --------------------------------------------------
  // Lifecycle
  // --------------------------------------------------

  static start() {
    if (this.started) {
      return this;
    }

    this.started = true;

    this.emit("router:started", {
      basePath: this.basePath,
      version: this.VERSION
    });

    return this;
  }

  static stop() {
    if (!this.started) {
      return this;
    }

    this.started = false;

    this.emit("router:stopped", {
      basePath: this.basePath
    });

    return this;
  }

  static isStarted() {
    return this.started;
  }

  static getInfo() {
    return {
      version: this.VERSION,
      started: this.started,
      basePath: this.basePath,
      routeCount: this.routes.size,
      middlewareCount: this.middleware.length,
      listenerCount: this.listeners.size,
      maxBodySize: this.maxBodySize,
      maxUrlLength: this.maxUrlLength,
      maxQueryLength: this.maxQueryLength,
      requireStarted: this.requireStarted
    };
  }

  // --------------------------------------------------
  // Reset
  // --------------------------------------------------

  static reset() {
    this.routes.clear();
    this.middleware = [];
    this.listeners.clear();

    this.currentRoute = null;
    this.started = false;

    this.basePath = "/api/chain";

    this.maxBodySize = 2 * 1024 * 1024;
    this.maxUrlLength = 8192;
    this.maxQueryLength = 4096;

    this.requireStarted = false;

    return true;
  }
}

// --------------------------------------------------
// Environment exports
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainRouter = ChainRouter;
}

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainRouter;
}
