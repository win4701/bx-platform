
"use strict";

class ChainRouter {
  static routes = new Map();
  static middleware = [];
  static listeners = new Set();
  static currentRoute = null;
  static started = false;
  static basePath = "/api/chain";
  static maxBodySize = 2 * 1024 * 1024;

  static METHODS = Object.freeze([
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
    "HEAD"
  ]);

  static normalizePath(path) {
    if (typeof path !== "string" || !path.trim()) {
      throw new TypeError("Route path must be a non-empty string");
    }

    const normalized = path.trim().replace(/\/+/g, "/");

    if (/[?#\u0000-\u001f\u007f]/.test(normalized)) {
      throw new TypeError("Route path contains invalid characters");
    }

    const leadingSlash = normalized.startsWith("/")
      ? normalized
      : `/${normalized}`;

    return leadingSlash.length > 1
      ? leadingSlash.replace(/\/+$/, "")
      : "/";
  }

  static normalizeMethod(method) {
    if (typeof method !== "string") {
      throw new TypeError("HTTP method must be a string");
    }

    const normalized = method.trim().toUpperCase();

    if (!this.METHODS.includes(normalized)) {
      throw new TypeError(`Unsupported HTTP method: ${normalized}`);
    }

    return normalized;
  }

  static compilePath(path) {
    const normalized = this.normalizePath(path);
    const keys = [];

    const segments = normalized.split("/").map((segment) => {
      if (segment.startsWith(":")) {
        const key = segment.slice(1);

        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
          throw new TypeError(`Invalid route parameter: ${segment}`);
        }

        if (keys.includes(key)) {
          throw new TypeError(`Duplicate route parameter: ${key}`);
        }

        keys.push(key);
        return "([^/]+)";
      }

      if (segment === "*") {
        keys.push("wildcard");
        return "(.*)";
      }

      return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    });

    return {
      path: normalized,
      keys,
      regex: new RegExp(`^${segments.join("/")}/?$`)
    };
  }

  static register(method, path, handler, options = {}) {
    const normalizedMethod = this.normalizeMethod(method);
    const compiled = this.compilePath(path);

    if (typeof handler !== "function") {
      throw new TypeError("Route handler must be a function");
    }

    const key = `${normalizedMethod} ${compiled.path}`;

    if (this.routes.has(key) && options.replace !== true) {
      throw new Error(`Route already registered: ${key}`);
    }

    const route = {
      method: normalizedMethod,
      path: compiled.path,
      keys: compiled.keys,
      regex: compiled.regex,
      handler,
      middleware: Array.isArray(options.middleware)
        ? [...options.middleware]
        : [],
      metadata: options.metadata ?? null
    };

    for (const middleware of route.middleware) {
      if (typeof middleware !== "function") {
        throw new TypeError("Route middleware must be functions");
      }
    }

    this.routes.set(key, route);
    this.emit("route:registered", {
      method: normalizedMethod,
      path: compiled.path
    });

    return () => this.unregister(normalizedMethod, compiled.path);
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
    const key = `${this.normalizeMethod(method)} ${this.normalizePath(path)}`;
    const removed = this.routes.delete(key);

    if (removed) {
      this.emit("route:removed", { key });
    }

    return removed;
  }

  static use(middleware) {
    if (typeof middleware !== "function") {
      throw new TypeError("Middleware must be a function");
    }

    this.middleware.push(middleware);

    return () => {
      const index = this.middleware.indexOf(middleware);

      if (index === -1) return false;

      this.middleware.splice(index, 1);
      return true;
    };
  }

  static match(method, pathname) {
    const normalizedMethod = this.normalizeMethod(method);
    const normalizedPath = this.normalizePath(pathname);

    let pathMatch = null;

    for (const route of this.routes.values()) {
      if (route.method !== normalizedMethod) continue;

      const match = route.regex.exec(normalizedPath);

      if (!match) continue;

      const params = {};

      try {
        route.keys.forEach((key, index) => {
          params[key] = decodeURIComponent(match[index + 1]);
        });
      } catch {
        return {
          error: {
            status: 400,
            code: "INVALID_PATH_ENCODING",
            message: "Invalid URL parameter encoding"
          }
        };
      }

      return { route, params };
    }

    if (normalizedMethod === "HEAD") {
      pathMatch = this.match("GET", normalizedPath);

      if (pathMatch?.route) {
        return pathMatch;
      }
    }

    return null;
  }

  static async dispatch(request = {}) {
    const method = this.normalizeMethod(request.method ?? "GET");
    const rawUrl = request.url ?? request.path ?? "/";

    let url;

    try {
      url = new URL(rawUrl, "http://localhost");
    } catch {
      return this.response(400, {
        error: "Invalid request URL",
        code: "INVALID_URL"
      });
    }

    const pathname = url.pathname;

    if (
      !pathname.startsWith(this.basePath) ||
      (pathname.length > this.basePath.length &&
        pathname[this.basePath.length] !== "/")
    ) {
      return this.response(404, {
        error: "Route not found",
        code: "ROUTE_NOT_FOUND"
      });
    }

    const routePath = pathname.slice(this.basePath.length) || "/";

    let match;

    try {
      match = this.match(method, routePath);
    } catch (error) {
      return this.response(400, {
        error: error.message,
        code: "INVALID_ROUTE"
      });
    }

    if (match?.error) {
      return this.response(match.error.status, {
        error: match.error.message,
        code: match.error.code
      });
    }

    if (!match?.route) {
      return this.response(404, {
        error: "Route not found",
        code: "ROUTE_NOT_FOUND"
      });
    }

    const body = request.body;

    if (body !== undefined && body !== null) {
      let bodySize;

      try {
        bodySize =
          typeof body === "string"
            ? new TextEncoder().encode(body).length
            : new TextEncoder().encode(JSON.stringify(body)).length;
      } catch {
        return this.response(400, {
          error: "Request body is not serializable",
          code: "INVALID_BODY"
        });
      }

      if (bodySize > this.maxBodySize) {
        return this.response(413, {
          error: "Request body is too large",
          code: "BODY_TOO_LARGE"
        });
      }
    }

    const context = {
      request,
      method,
      path: routePath,
      query: Object.fromEntries(url.searchParams.entries()),
      params: match.params,
      body,
      headers: request.headers ?? {},
      state: request.state ?? {},
      status: 200,
      responseHeaders: {},
      setStatus(status) {
        if (!Number.isInteger(status) || status < 100 || status > 599) {
          throw new TypeError("Invalid HTTP status");
        }

        this.status = status;
      },
      setHeader(name, value) {
        this.responseHeaders[String(name).toLowerCase()] = String(value);
      }
    };

    const pipeline = [...this.middleware, ...match.route.middleware];

    try {
      const result = await this.runMiddleware(
        pipeline,
        context,
        async () => match.route.handler(context)
      );

      if (result && result.__chainRouterResponse === true) {
        return result;
      }

      const status = context.status;

      return this.response(
        status,
        result === undefined ? null : result,
        context.responseHeaders,
        method === "HEAD"
      );
    } catch (error) {
      this.emit("route:error", {
        method,
        path: routePath,
        message: error instanceof Error ? error.message : String(error)
      });

      const status =
        Number.isInteger(error?.status) &&
        error.status >= 400 &&
        error.status <= 599
          ? error.status
          : 500;

      return this.response(status, {
        error: status === 500 ? "Internal server error" : error.message,
        code: error?.code ?? "INTERNAL_ERROR"
      });
    }
  }

  static async runMiddleware(middleware, context, finalHandler) {
    let index = -1;

    const next = async () => {
      index++;

      if (index >= middleware.length) {
        return finalHandler();
      }

      const current = middleware[index];

      return current(context, next);
    };

    return next();
  }

  static response(status, body, headers = {}, headOnly = false) {
    return {
      __chainRouterResponse: true,
      status,
      headers: {
        "content-type": "application/json; charset=utf-8",
        ...headers
      },
      body: headOnly ? null : body
    };
  }

  static on(eventName, callback) {
    if (typeof eventName !== "string" || !eventName.trim()) {
      throw new TypeError("Event name is required");
    }

    if (typeof callback !== "function") {
      throw new TypeError("Event callback must be a function");
    }

    const entry = { eventName, callback };
    this.listeners.add(entry);

    return () => this.listeners.delete(entry);
  }

  static emit(eventName, payload) {
    for (const listener of this.listeners) {
      if (listener.eventName !== eventName) continue;

      try {
        listener.callback(payload);
      } catch (error) {
        console.error("[ChainRouter] Listener error:", error);
      }
    }
  }

  static listRoutes() {
    return Array.from(this.routes.values()).map((route) => ({
      method: route.method,
      path: route.path,
      metadata: route.metadata
    }));
  }

  static clearRoutes() {
    const count = this.routes.size;
    this.routes.clear();
    this.emit("routes:cleared", { count });
    return count;
  }

  static configure(options = {}) {
    if (options.basePath !== undefined) {
      this.basePath = this.normalizePath(options.basePath);
    }

    if (options.maxBodySize !== undefined) {
      if (
        !Number.isSafeInteger(options.maxBodySize) ||
        options.maxBodySize < 1
      ) {
        throw new TypeError("maxBodySize must be a positive integer");
      }

      this.maxBodySize = options.maxBodySize;
    }

    return {
      basePath: this.basePath,
      maxBodySize: this.maxBodySize
    };
  }

  static start() {
    this.started = true;
    this.emit("router:started", { basePath: this.basePath });
    return this;
  }

  static stop() {
    this.started = false;
    this.emit("router:stopped", { basePath: this.basePath });
    return this;
  }

  static isStarted() {
    return this.started;
  }

  static reset() {
    this.routes.clear();
    this.middleware = [];
    this.listeners.clear();
    this.currentRoute = null;
    this.started = false;
    this.basePath = "/api/chain";
    this.maxBodySize = 2 * 1024 * 1024;
  }
}

if (typeof window !== "undefined") {
  window.ChainRouter = ChainRouter;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainRouter;
}
