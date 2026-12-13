
/* =========================================================
   BLOXIO PUBLIC SERVER
   FILE: public/server/app.js
   Runtime: Node.js >= 18
   Stack: Express 4 + Socket.IO 4
   Role: Public HTTP / Static / Realtime Gateway

   IMPORTANT:
   - Backend remains the authority for financial data.
   - No in-memory wallet ledger.
   - No fabricated market, casino, mining or airdrop data.
========================================================= */

"use strict";

/* =========================================================
   DEPENDENCIES
========================================================= */

require("dotenv").config();

const path = require("path");
const http = require("http");
const crypto = require("crypto");

const express = require("express");
const compression = require("compression");
const helmet = require("helmet");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const { Server } = require("socket.io");

/* =========================================================
   CONFIGURATION
========================================================= */

const NODE_ENV = process.env.NODE_ENV || "development";
const IS_PRODUCTION = NODE_ENV === "production";

const PORT = Number.parseInt(process.env.PUBLIC_PORT || "3000", 10);
const HOST = process.env.PUBLIC_HOST || "0.0.0.0";

const JWT_SECRET = process.env.JWT_SECRET || "";

const JWT_CLOCK_TOLERANCE = 5;

const JSON_LIMIT = process.env.JSON_LIMIT || "1mb";
const URLENCODED_LIMIT = process.env.URLENCODED_LIMIT || "1mb";

const TRUST_PROXY = process.env.TRUST_PROXY === "true";

const PUBLIC_ROOT = path.resolve(__dirname, "..");
const INDEX_FILE = path.join(PUBLIC_ROOT, "index.html");

const REQUEST_TIMEOUT = 30_000;

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error("Invalid PUBLIC_PORT configuration");
}

if (IS_PRODUCTION && JWT_SECRET.length < 32) {
    throw new Error(
        "JWT_SECRET must contain at least 32 characters in production"
    );
}

/* =========================================================
   CORS CONFIGURATION
========================================================= */

function parseOrigins(value) {
    if (!value) {
        return IS_PRODUCTION
            ? []
            : ["http://localhost:3000", "http://127.0.0.1:3000"];
    }

    return value
        .split(",")
        .map(origin => origin.trim())
        .filter(Boolean);
}

const ALLOWED_ORIGINS = parseOrigins(
    process.env.CLIENT_ORIGIN
);

function isAllowedOrigin(origin) {
    // Same-origin requests and non-browser clients may omit Origin.
    if (!origin) return true;

    if (!IS_PRODUCTION && ALLOWED_ORIGINS.includes("*")) {
        return true;
    }

    return ALLOWED_ORIGINS.includes(origin);
}

const corsOptions = {
    origin(origin, callback) {
        if (isAllowedOrigin(origin)) {
            return callback(null, true);
        }

        return callback(new Error("Origin not allowed"));
    },

    credentials: true,

    methods: [
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OPTIONS"
    ],

    allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-Request-ID",
        "Idempotency-Key"
    ],

    exposedHeaders: [
        "X-Request-ID",
        "RateLimit-Limit",
        "RateLimit-Remaining",
        "RateLimit-Reset"
    ],

    maxAge: 600
};

/* =========================================================
   APP + HTTP SERVER
========================================================= */

const app = express();

const server = http.createServer(app);

if (TRUST_PROXY) {
    app.set("trust proxy", 1);
}

app.disable("x-powered-by");
app.disable("etag");

/* =========================================================
   SOCKET.IO
========================================================= */

const io = new Server(server, {
    cors: {
        origin(origin, callback) {
            if (isAllowedOrigin(origin)) {
                return callback(null, true);
            }

            return callback(new Error("Origin not allowed"));
        },

        credentials: true,

        methods: ["GET", "POST"]
    },

    transports: [
        "websocket",
        "polling"
    ],

    pingInterval: 25_000,
    pingTimeout: 20_000,

    connectTimeout: 20_000,

    maxHttpBufferSize: 1e6,

    serveClient: true,

    allowEIO3: false
});

/* =========================================================
   RUNTIME STATE
========================================================= */

const STATE = {
    startedAt: Date.now(),

    online: 0,

    authenticated: 0,

    shuttingDown: false,

    connections: new Map(),

    services: {
        backend: "external",
        wallet: "backend-managed",
        market: "provider-managed",
        casino: "backend-managed",
        mining: "backend-managed",
        airdrop: "backend-managed"
    }
};

/* =========================================================
   RESPONSE HELPERS
========================================================= */

function apiError(res, status, message, code = "REQUEST_ERROR") {
    return res.status(status).json({
        success: false,

        error: message,

        code,

        requestId: res.locals.requestId || null,

        timestamp: Date.now()
    });
}

function apiSuccess(res, data, status = 200) {
    return res.status(status).json({
        success: true,
        data,
        requestId: res.locals.requestId || null,
        timestamp: Date.now()
    });
}

/* =========================================================
   SECURITY MIDDLEWARE
========================================================= */

app.use(helmet({
    crossOriginEmbedderPolicy: false,

    contentSecurityPolicy: IS_PRODUCTION
        ? undefined
        : false,

    referrerPolicy: {
        policy: "strict-origin-when-cross-origin"
    }
}));

app.use(compression());

app.use(cors(corsOptions));

app.use(express.json({
    limit: JSON_LIMIT,

    strict: true,

    type: [
        "application/json",
        "application/*+json"
    ]
}));

app.use(express.urlencoded({
    extended: false,

    limit: URLENCODED_LIMIT,

    parameterLimit: 100
}));

/* =========================================================
   REQUEST CONTEXT
========================================================= */

app.use((req, res, next) => {
    const requestId = crypto.randomUUID();

    req.requestId = requestId;

    res.locals.requestId = requestId;

    res.setHeader("X-Request-ID", requestId);

    res.setHeader("X-Content-Type-Options", "nosniff");

    res.setHeader("X-Frame-Options", "SAMEORIGIN");

    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

    next();
});

/* =========================================================
   REQUEST TIMEOUT
========================================================= */

app.use((req, res, next) => {
    res.setTimeout(REQUEST_TIMEOUT, () => {
        if (!res.headersSent) {
            apiError(
                res,
                408,
                "Request timeout",
                "REQUEST_TIMEOUT"
            );
        }
    });

    next();
});

/* =========================================================
   RATE LIMITING
========================================================= */

const generalLimiter = rateLimit({
    windowMs: 60 * 1000,

    limit: 120,

    standardHeaders: "draft-7",

    legacyHeaders: false,

    message: {
        success: false,
        error: "Too many requests",
        code: "RATE_LIMITED"
    },

    skip: req => req.path === "/health"
});

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,

    limit: 20,

    standardHeaders: "draft-7",

    legacyHeaders: false,

    message: {
        success: false,
        error: "Too many authentication requests",
        code: "AUTH_RATE_LIMITED"
    }
});

app.use("/api", generalLimiter);

app.use("/api/auth", authLimiter);

/* =========================================================
   JWT HELPERS
========================================================= */

function safeEqual(a, b) {
    if (typeof a !== "string" || typeof b !== "string") {
        return false;
    }

    const first = Buffer.from(a);
    const second = Buffer.from(b);

    if (first.length !== second.length) {
        return false;
    }

    return crypto.timingSafeEqual(first, second);
}

function decodeBase64UrlJSON(value) {
    if (
        typeof value !== "string" ||
        !/^[A-Za-z0-9_-]+$/.test(value)
    ) {
        throw new Error("Invalid token encoding");
    }

    const decoded = Buffer
        .from(value, "base64url")
        .toString("utf8");

    return JSON.parse(decoded);
}

function verifyJWT(token) {
    if (!JWT_SECRET) {
        throw new Error("JWT_SECRET is not configured");
    }

    if (
        typeof token !== "string" ||
        token.length > 8192
    ) {
        throw new Error("Invalid token");
    }

    const parts = token.split(".");

    if (parts.length !== 3) {
        throw new Error("Invalid token structure");
    }

    const [encodedHeader, encodedPayload, signature] = parts;

    const header = decodeBase64UrlJSON(encodedHeader);

    const payload = decodeBase64UrlJSON(encodedPayload);

    if (!header || header.alg !== "HS256") {
        throw new Error("Unsupported token algorithm");
    }

    if (
        header.typ &&
        header.typ !== "JWT"
    ) {
        throw new Error("Invalid token type");
    }

    const expectedSignature = crypto
        .createHmac("sha256", JWT_SECRET)
        .update(`${encodedHeader}.${encodedPayload}`)
        .digest("base64url");

    if (!safeEqual(signature, expectedSignature)) {
        throw new Error("Invalid token signature");
    }

    if (
        !payload ||
        typeof payload !== "object" ||
        Array.isArray(payload)
    ) {
        throw new Error("Invalid token payload");
    }

    if (
        typeof payload.sub !== "string" ||
        payload.sub.length === 0 ||
        payload.sub.length > 256
    ) {
        throw new Error("Invalid token subject");
    }

    const now = Math.floor(Date.now() / 1000);

    if (
        !Number.isFinite(payload.exp) ||
        payload.exp <= 0 ||
        now >= payload.exp + JWT_CLOCK_TOLERANCE
    ) {
        throw new Error("Token expired");
    }

    if (
        payload.nbf !== undefined &&
        (
            !Number.isFinite(payload.nbf) ||
            now + JWT_CLOCK_TOLERANCE < payload.nbf
        )
    ) {
        throw new Error("Token not active");
    }

    if (
        payload.iat !== undefined &&
        (
            !Number.isFinite(payload.iat) ||
            payload.iat > now + JWT_CLOCK_TOLERANCE
        )
    ) {
        throw new Error("Invalid token issue time");
    }

    return payload;
}

/* =========================================================
   HTTP AUTHENTICATION
========================================================= */

function extractBearerToken(req) {
    const authorization = req.headers.authorization || "";

    const match = authorization.match(/^Bearer\s+([^\s]+)$/i);

    return match ? match[1] : null;
}

function requireAuth(req, res, next) {
    const token = extractBearerToken(req);

    if (!token) {
        return apiError(
            res,
            401,
            "Authentication required",
            "AUTH_REQUIRED"
        );
    }

    try {
        const payload = verifyJWT(token);

        req.user = {
            id: payload.sub,
            email: typeof payload.email === "string"
                ? payload.email
                : null,

            role: typeof payload.role === "string"
                ? payload.role
                : "user"
        };

        return next();

    } catch (error) {
        return apiError(
            res,
            401,
            "Invalid or expired session",
            "INVALID_SESSION"
        );
    }
}

/* =========================================================
   SOCKET AUTHENTICATION
========================================================= */

io.use((socket, next) => {
    const token =
        socket.handshake.auth?.token ||
        extractSocketBearer(socket);

    if (!token) {
        socket.user = null;
        return next();
    }

    try {
        const payload = verifyJWT(token);

        socket.user = {
            id: payload.sub,
            email: payload.email || null,
            role: payload.role || "user"
        };

        return next();

    } catch (error) {
        return next(new Error("Unauthorized"));
    }
});

function extractSocketBearer(socket) {
    const authorization =
        socket.handshake.headers?.authorization || "";

    const match = authorization.match(/^Bearer\s+([^\s]+)$/i);

    return match ? match[1] : null;
}

/* =========================================================
   SOCKET VALIDATION
========================================================= */

function normalizePair(value) {
    if (typeof value !== "string") {
        return null;
    }

    const pair = value.trim().toUpperCase();

    if (!/^[A-Z0-9]{2,20}\/[A-Z0-9]{2,20}$/.test(pair)) {
        return null;
    }

    return pair;
}

function safeRoomPart(value) {
    return typeof value === "string" &&
        /^[a-zA-Z0-9_-]{1,40}$/.test(value);
}

/* =========================================================
   SOCKET CONNECTION MANAGEMENT
========================================================= */

io.on("connection", socket => {
    if (STATE.shuttingDown) {
        socket.disconnect(true);
        return;
    }

    STATE.online++;

    if (socket.user) {
        STATE.authenticated++;
    }

    STATE.connections.set(socket.id, {
        id: socket.id,

        userId: socket.user?.id || null,

        connectedAt: Date.now()
    });

    socket.emit("connected", {
        success: true,

        socketId: socket.id,

        authenticated: Boolean(socket.user),

        serverTime: Date.now()
    });

    io.emit("system:online", {
        count: STATE.online,
        timestamp: Date.now()
    });

    /* MARKET SUBSCRIPTION */

    socket.on("market:subscribe", pair => {
        const normalized = normalizePair(pair);

        if (!normalized) {
            socket.emit("market:error", {
                error: "Invalid market pair"
            });

            return;
        }

        socket.join(`market:${normalized}`);

        socket.emit("market:subscribed", {
            pair: normalized
        });
    });

    socket.on("market:unsubscribe", pair => {
        const normalized = normalizePair(pair);

        if (!normalized) return;

        socket.leave(`market:${normalized}`);
    });

    /* CASINO SUBSCRIPTION */

    socket.on("casino:subscribe", game => {
        if (
            game !== undefined &&
            !safeRoomPart(game)
        ) {
            return;
        }

        socket.join(
            game
                ? `casino:${game.toLowerCase()}`
                : "casino"
        );

        socket.emit("casino:subscribed", {
            game: game || "all"
        });
    });

    socket.on("casino:unsubscribe", game => {
        if (game && !safeRoomPart(game)) return;

        socket.leave(
            game
                ? `casino:${game.toLowerCase()}`
                : "casino"
        );
    });

    /* MINING SUBSCRIPTION */

    socket.on("mining:subscribe", coin => {
        if (
            coin !== undefined &&
            !safeRoomPart(coin)
        ) {
            return;
        }

        socket.join(
            coin
                ? `mining:${coin.toUpperCase()}`
                : "mining"
        );

        socket.emit("mining:subscribed", {
            coin: coin || "all"
        });
    });

    /* AIRDROP SUBSCRIPTION */

    socket.on("airdrop:subscribe", () => {
        socket.join("airdrop");

        socket.emit("airdrop:subscribed", {
            success: true
        });
    });

    /* WALLET SUBSCRIPTION */

    socket.on("wallet:subscribe", () => {
        if (!socket.user?.id) {
            socket.emit("wallet:error", {
                error: "Authentication required",
                code: "AUTH_REQUIRED"
            });

            return;
        }

        const room = `wallet:${socket.user.id}`;

        socket.join(room);

        socket.emit("wallet:subscribed", {
            success: true
        });

        /*
         * Wallet balances are NOT stored here.
         * The authenticated Backend is the source of truth.
         */
    });

    socket.on("wallet:unsubscribe", () => {
        if (!socket.user?.id) return;

        socket.leave(`wallet:${socket.user.id}`);
    });

    /* MINING LEGACY EVENT */

    socket.on("mining:init", () => {
        socket.emit("mining:status", {
            success: false,
            status: "backend-managed",
            message: "Mining status is provided by the Backend API"
        });
    });

    /* DISCONNECT */

    socket.on("disconnect", () => {
        STATE.online = Math.max(0, STATE.online - 1);

        if (socket.user) {
            STATE.authenticated = Math.max(
                0,
                STATE.authenticated - 1
            );
        }

        STATE.connections.delete(socket.id);

        io.emit("system:online", {
            count: STATE.online,
            timestamp: Date.now()
        });
    });
});

/* =========================================================
   SOCKET EMITTERS
========================================================= */

function emitWalletUpdate(userId, payload) {
    if (
        typeof userId !== "string" ||
        !userId ||
        !payload ||
        typeof payload !== "object"
    ) {
        return false;
    }

    io.to(`wallet:${userId}`).emit(
        "wallet:update",
        payload
    );

    return true;
}

function emitMarketUpdate(pair, payload) {
    const normalized = normalizePair(pair);

    if (!normalized || !payload || typeof payload !== "object") {
        return false;
    }

    io.to(`market:${normalized}`).emit(
        "market:update",
        payload
    );

    return true;
}

/* =========================================================
   HEALTH API
========================================================= */

app.get("/api/health", (req, res) => {
    return apiSuccess(res, {
        name: "BLOXIO PUBLIC SERVER",

        status: STATE.shuttingDown
            ? "shutting-down"
            : "online",

        environment: NODE_ENV,

        uptime: Math.floor(
            (Date.now() - STATE.startedAt) / 1000
        ),

        realtime: {
            online: STATE.online,
            authenticated: STATE.authenticated
        },

        services: STATE.services,

        timestamp: Date.now()
    });
});

app.get("/health", (req, res) => {
    return res.redirect(307, "/api/health");
});

/* =========================================================
   PUBLIC SERVICE STATUS
========================================================= */

app.get("/api/status", (req, res) => {
    return apiSuccess(res, {
        server: "online",

        realtime: "online",

        market: "backend-managed",

        casino: "backend-managed",

        mining: "backend-managed",

        airdrop: "backend-managed",

        wallet: "backend-managed",

        timestamp: Date.now()
    });
});

/* =========================================================
   MARKET API
========================================================= */

app.get("/api/market", (req, res) => {
    return apiError(
        res,
        503,
        "Market data provider is not connected to the Public Server",
        "MARKET_PROVIDER_UNAVAILABLE"
    );
});

/* =========================================================
   CASINO API
========================================================= */

app.get("/api/casino", (req, res) => {
    return apiError(
        res,
        503,
        "Casino data is managed by the Backend service",
        "CASINO_BACKEND_REQUIRED"
    );
});

/* =========================================================
   MINING API
========================================================= */

app.get("/api/mining", (req, res) => {
    return apiError(
        res,
        503,
        "Mining data is managed by the Backend service",
        "MINING_BACKEND_REQUIRED"
    );
});

/* =========================================================
   AIRDROP API
========================================================= */

app.get("/api/airdrop", (req, res) => {
    return apiError(
        res,
        503,
        "Airdrop data is managed by the Backend service",
        "AIRDROP_BACKEND_REQUIRED"
    );
});

/* =========================================================
   WALLET API
========================================================= */

app.get("/api/wallet", requireAuth, (req, res) => {
    return apiError(
        res,
        503,
        "Wallet balances are provided by the authenticated Backend service",
        "WALLET_BACKEND_REQUIRED"
    );
});

/* =========================================================
   FINANCIAL OPERATIONS
========================================================= */

/*
 * Public Server must not execute financial operations.
 * Deposit, withdrawal and internal transfers are handled
 * by the Backend financial modules.
 */

function financialBackendRequired(req, res) {
    return apiError(
        res,
        503,
        "Financial operation must be handled by the Backend service",
        "FINANCIAL_BACKEND_REQUIRED"
    );
}

app.post(
    "/api/payments/create",
    requireAuth,
    financialBackendRequired
);

app.post(
    "/api/payments/withdraw",
    requireAuth,
    financialBackendRequired
);

app.post(
    "/api/finance/transfer",
    requireAuth,
    financialBackendRequired
);

/* =========================================================
   API NOT FOUND
========================================================= */

app.use("/api", (req, res) => {
    return apiError(
        res,
        404,
        "API endpoint not found",
        "API_NOT_FOUND"
    );
});

/* =========================================================
   STATIC FILES
========================================================= */

app.use(express.static(PUBLIC_ROOT, {
    index: false,

    dotfiles: "ignore",

    fallthrough: true,

    immutable: IS_PRODUCTION,

    maxAge: IS_PRODUCTION ? "1d" : 0,

    setHeaders(res, filePath) {
        if (filePath.endsWith(".html")) {
            res.setHeader(
                "Cache-Control",
                "no-cache"
            );
        }
    }
}));

/* =========================================================
   FRONTEND ROUTING
========================================================= */

app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
        return next();
    }

    if (
        req.path.startsWith("/api/") ||
        req.path.startsWith("/socket.io/")
    ) {
        return next();
    }

    // Do not return index.html for missing asset requests.
    if (path.extname(req.path)) {
        return next();
    }

    return res.sendFile(INDEX_FILE, error => {
        if (error && !res.headersSent) {
            next(error);
        }
    });
});

/* =========================================================
   NOT FOUND
========================================================= */

app.use((req, res) => {
    return apiError(
        res,
        404,
        "Resource not found",
        "RESOURCE_NOT_FOUND"
    );
});

/* =========================================================
   GLOBAL ERROR HANDLER
========================================================= */

app.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    const status = Number.isInteger(error.status)
        ? error.status
        : error.type === "entity.too.large"
            ? 413
            : error.type === "entity.parse.failed"
                ? 400
                : error.message === "Origin not allowed"
                    ? 403
                    : 500;

    const code = status === 413
        ? "PAYLOAD_TOO_LARGE"
        : status === 400
            ? "INVALID_REQUEST_BODY"
            : status === 403
                ? "ORIGIN_FORBIDDEN"
                : "INTERNAL_SERVER_ERROR";

    if (!IS_PRODUCTION || status >= 500) {
        console.error("[PUBLIC SERVER ERROR]", {
            requestId: req.requestId,
            method: req.method,
            path: req.path,
            status,
            message: error.message
        });
    }

    return apiError(
        res,
        status,
        IS_PRODUCTION && status >= 500
            ? "Internal server error"
            : error.message || "Request failed",
        code
    );
});

/* =========================================================
   SERVER START
========================================================= */

let startPromise = null;

function start() {
    if (server.listening) {
        return Promise.resolve(server);
    }

    if (startPromise) {
        return startPromise;
    }

    startPromise = new Promise((resolve, reject) => {
        const onError = error => {
            server.off("listening", onListening);
            startPromise = null;
            reject(error);
        };

        const onListening = () => {
            server.off("error", onError);

            console.log("==================================");
            console.log("BLOXIO PUBLIC SERVER");
            console.log(`HOST: ${HOST}`);
            console.log(`PORT: ${PORT}`);
            console.log(`ENV: ${NODE_ENV}`);
            console.log(`STATIC: ${PUBLIC_ROOT}`);
            console.log("EXPRESS: READY");
            console.log("SOCKET.IO: READY");
            console.log("WALLET: BACKEND-MANAGED");
            console.log("FINANCE: BACKEND-MANAGED");
            console.log("==================================");

            resolve(server);
        };

        server.once("error", onError);
        server.once("listening", onListening);

        server.listen(PORT, HOST);
    });

    return startPromise;
}

/* =========================================================
   GRACEFUL SHUTDOWN
========================================================= */

let shutdownPromise = null;

function shutdown(signal = "SHUTDOWN") {
    if (shutdownPromise) {
        return shutdownPromise;
    }

    STATE.shuttingDown = true;

    console.log(`[PUBLIC SERVER] ${signal} received`);

    shutdownPromise = new Promise(resolve => {
        const forceTimer = setTimeout(() => {
            console.error("[PUBLIC SERVER] Forced shutdown");
            process.exit(1);
        }, 10_000);

        forceTimer.unref();

        io.close(() => {
            if (!server.listening) {
                clearTimeout(forceTimer);
                return resolve();
            }

            server.close(() => {
                clearTimeout(forceTimer);
                resolve();
            });
        });
    });

    return shutdownPromise;
}

/* =========================================================
   PROCESS SIGNALS
========================================================= */

if (require.main === module) {
    start().catch(error => {
        console.error(
            "[PUBLIC SERVER] Startup failed:",
            error.message
        );

        process.exitCode = 1;
    });

    process.once("SIGTERM", () => {
        shutdown("SIGTERM").catch(error => {
            console.error(error);
            process.exitCode = 1;
        });
    });

    process.once("SIGINT", () => {
        shutdown("SIGINT").catch(error => {
            console.error(error);
            process.exitCode = 1;
        });
    });
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    app,

    server,

    io,

    STATE,

    start,

    shutdown,

    requireAuth,

    verifyJWT,

    emitWalletUpdate,

    emitMarketUpdate
};
