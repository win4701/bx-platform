
'use strict';

/**
 * ============================================================
 * BLOXIO AUTH V10
 * Secure Authentication & Session Management
 * Node.js 18+ | Express | PostgreSQL | JWT | bcrypt
 * ============================================================
 */

const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const db = require('../database');
const config = require('../config');
const emailService = require('../services/email');

const router = express.Router();

// ============================================================
// CONFIGURATION
// ============================================================

const JWT_SECRET = config.security.jwtSecret;
const BCRYPT_ROUNDS = Number(config.security.bcryptRounds || 12);

const ACCESS_TTL = '15m';
const REFRESH_TTL = '30d';
const VERIFY_TTL_MINUTES = 30;

const JWT_ISSUER = 'bloxio';
const JWT_AUDIENCE = 'bloxio-api';

const APP_URL = String(
  config.app.url || process.env.APP_URL || ''
).replace(/\/+$/, '');

if (!JWT_SECRET || JWT_SECRET.length < 10) {
  throw new Error('BLOXIO AUTH: Invalid JWT_SECRET');
}

if (
  !Number.isInteger(BCRYPT_ROUNDS) ||
  BCRYPT_ROUNDS < 10 ||
  BCRYPT_ROUNDS > 15
) {
  throw new Error('BLOXIO AUTH: Invalid bcrypt configuration');
}

// ============================================================
// CONSTANTS & HELPERS
// ============================================================

const normalizeEmail = value =>
  typeof value === 'string'
    ? value.trim().toLowerCase()
    : '';

const normalizeUsername = value =>
  typeof value === 'string'
    ? value.trim().toLowerCase()
    : '';

const validateEmail = email =>
  typeof email === 'string' &&
  email.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const validateUsername = username =>
  typeof username === 'string' &&
  /^[a-z0-9_]{3,30}$/.test(username);

const validatePassword = password =>
  typeof password === 'string' &&
  password.length >= 10 &&
  password.length <= 128;

const hashToken = token =>
  crypto
    .createHash('sha256')
    .update(token)
    .digest('hex');

const generateRandomToken = () =>
  crypto.randomBytes(32).toString('hex');

const sendError = (res, status, error) =>
  res.status(status).json({
    success: false,
    error
  });

const isBlocked = user =>
  Boolean(user.banned);

const getClientInfo = req => ({
  ip: req.ip || null,
  userAgent: String(req.headers['user-agent'] || '').slice(0, 500)
});

function parseBearer(req) {
  const header = req.headers.authorization || '';

  const match = header.match(/^Bearer\s+(\S+)$/i);

  return match ? match[1] : null;
}

// ============================================================
// JWT MANAGEMENT
// ============================================================

function createAccessToken(user) {
  return jwt.sign(
    {
      id: String(user.id),
      tokenType: 'access'
    },
    JWT_SECRET,
    {
      expiresIn: ACCESS_TTL,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      subject: String(user.id),
      jwtid: crypto.randomUUID()
    }
  );
}

function createRefreshToken(user) {
  return jwt.sign(
    {
      id: String(user.id),
      tokenType: 'refresh'
    },
    JWT_SECRET,
    {
      expiresIn: REFRESH_TTL,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      subject: String(user.id),
      jwtid: crypto.randomUUID()
    }
  );
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET, {
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    algorithms: ['HS256']
  });
}

// ============================================================
// USER DATABASE
// Compatible with database/schema.sql
// ============================================================

async function loadUser(id) {
  const result = await db.query(
    `SELECT
       id,
       uuid,
       username,
       email,
       role,
       banned,
       email_verified,
       kyc_status,
       twofa_enabled,
       created_at,
       last_login_at
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [id]
  );

  return result.rows[0] || null;
}

// ============================================================
// AUDIT LOG
// ============================================================

async function auditLog(client, userId, action, req, meta = {}) {
  const info = getClientInfo(req);

  await client.query(
    `INSERT INTO audit_logs
      (user_id, action, ip_address, user_agent, meta)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [
      userId,
      action,
      info.ip,
      info.userAgent,
      JSON.stringify(meta)
    ]
  );
}

// ============================================================
// ACCESS AUTHENTICATION MIDDLEWARE
// ============================================================

async function authMiddleware(req, res, next) {
  const token = parseBearer(req);

  if (!token) {
    return sendError(res, 401, 'NO_TOKEN');
  }

  let decoded;

  try {
    decoded = verifyToken(token);
  } catch (error) {
    return sendError(
      res,
      401,
      error.name === 'TokenExpiredError'
        ? 'TOKEN_EXPIRED'
        : 'INVALID_TOKEN'
    );
  }

  if (
    decoded.tokenType !== 'access' ||
    !decoded.id ||
    decoded.subject !== undefined &&
    decoded.subject !== decoded.sub
  ) {
    return sendError(res, 401, 'INVALID_ACCESS_TOKEN');
  }

  try {
    const user = await loadUser(decoded.id);

    if (!user) {
      return sendError(res, 401, 'USER_NOT_FOUND');
    }

    if (isBlocked(user)) {
      return sendError(res, 403, 'ACCOUNT_BLOCKED');
    }

    req.user = {
      id: user.id,
      uuid: user.uuid,
      username: user.username,
      email: user.email,
      role: user.role,
      emailVerified: Boolean(user.email_verified),
      kycStatus: user.kyc_status || 'none',
      twofaEnabled: Boolean(user.twofa_enabled)
    };

    req.auth = {
      tokenId: decoded.jti || null,
      tokenType: decoded.tokenType
    };

    return next();

  } catch (error) {
    console.error('[BLOXIO AUTH MIDDLEWARE]', error.message);

    return sendError(res, 503, 'AUTH_SERVICE_UNAVAILABLE');
  }
}

// ============================================================
// AUTHORIZATION MIDDLEWARE
// ============================================================

function requireVerifiedEmail(req, res, next) {
  if (!req.user?.emailVerified) {
    return sendError(res, 403, 'EMAIL_VERIFICATION_REQUIRED');
  }

  return next();
}

function requireApprovedKyc(req, res, next) {
  if (req.user?.kycStatus !== 'approved') {
    return sendError(res, 403, 'KYC_APPROVAL_REQUIRED');
  }

  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return sendError(res, 403, 'INSUFFICIENT_PERMISSIONS');
    }

    return next();
  };
}

// ============================================================
// EMAIL VERIFICATION
// ============================================================

function createVerificationToken() {
  const raw = generateRandomToken();

  return {
    raw,
    hash: hashToken(raw)
  };
}

async function sendVerificationEmail(email, token) {
  if (!APP_URL) {
    throw new Error('APP_URL_NOT_CONFIGURED');
  }

  const verificationUrl =
    `${APP_URL}/verify-email?token=${encodeURIComponent(token)}`;

  await emailService.send(
    'verification',
    email,
    { verificationUrl }
  );
}

// ============================================================
// REGISTER
// POST /register
// ============================================================

router.post('/register', async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);

    const password = req.body?.password;

    let username = normalizeUsername(req.body?.username);

    if (!email || !password) {
      return sendError(res, 400, 'MISSING_FIELDS');
    }

    if (!validateEmail(email)) {
      return sendError(res, 400, 'INVALID_EMAIL');
    }

    if (!validatePassword(password)) {
      return sendError(res, 400, 'WEAK_PASSWORD');
    }

    if (username && !validateUsername(username)) {
      return sendError(res, 400, 'INVALID_USERNAME');
    }

    if (!username) {
      const prefix = email
        .split('@')[0]
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 20) || 'user';

      username =
        `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
    }

    const passwordHash = await bcrypt.hash(
      password,
      BCRYPT_ROUNDS
    );

    const verification = createVerificationToken();

    const user = await db.transaction(async client => {

      const inserted = await client.query(
        `INSERT INTO users (
           username,
           email,
           password_hash,
           role,
           email_verified,
           kyc_status,
           created_at,
           updated_at
         )
         VALUES ($1, $2, $3, 'user', false, 'none', NOW(), NOW())
         RETURNING id, uuid, username, email, role`,
        [
          username,
          email,
          passwordHash
        ]
      );

      const newUser = inserted.rows[0];

      // Initial wallet balances.
      await client.query(
        `INSERT INTO wallet_balances
          (user_id, asset, balance, locked)
         VALUES
          ($1, 'BX', 0, 0),
          ($1, 'USDC', 0, 0),
          ($1, 'BTC', 0, 0),
          ($1, 'ETH', 0, 0)
         ON CONFLICT (user_id, asset) DO NOTHING`,
        [newUser.id]
      );

      // Verification token is stored hashed.
      await client.query(
        `INSERT INTO email_verification_tokens
          (user_id, token_hash, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
        [
          newUser.id,
          verification.hash
        ]
      );

      await auditLog(
        client,
        newUser.id,
        'register',
        req
      );

      return newUser;
    });

    // Email delivery is outside the DB transaction.
    try {
      await sendVerificationEmail(
        email,
        verification.raw
      );
    } catch (mailError) {
      console.error(
        '[BLOXIO REGISTER EMAIL]',
        mailError.message
      );
    }

    return res.status(201).json({
      success: true,
      emailVerificationRequired: true,
      message: 'ACCOUNT_CREATED',
      user: {
        id: user.id,
        uuid: user.uuid,
        username: user.username,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    if (error.code === '23505') {
      return sendError(
        res,
        409,
        error.constraint?.includes('username')
          ? 'USERNAME_EXISTS'
          : 'EMAIL_EXISTS'
      );
    }

    console.error('[BLOXIO REGISTER]', error.message);

    return sendError(res, 500, 'REGISTRATION_FAILED');
  }
});

// ============================================================
// VERIFY EMAIL
// POST /verify-email
// ============================================================

router.post('/verify-email', async (req, res) => {
  const token = req.body?.token;

  if (
    typeof token !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(token)
  ) {
    return sendError(res, 400, 'INVALID_OR_EXPIRED_TOKEN');
  }

  try {
    const result = await db.transaction(async client => {

      const verification = await client.query(
        `SELECT id, user_id
         FROM email_verification_tokens
         WHERE token_hash = $1
           AND expires_at > NOW()
         FOR UPDATE`,
        [hashToken(token)]
      );

      if (!verification.rows.length) {
        return null;
      }

      const record = verification.rows[0];

      await client.query(
        `UPDATE users
         SET email_verified = true,
             updated_at = NOW()
         WHERE id = $1`,
        [record.user_id]
      );

      await client.query(
        `DELETE FROM email_verification_tokens
         WHERE id = $1`,
        [record.id]
      );

      await auditLog(
        client,
        record.user_id,
        'email_verified',
        req
      );

      return record.user_id;
    });

    if (!result) {
      return sendError(res, 400, 'INVALID_OR_EXPIRED_TOKEN');
    }

    return res.json({
      success: true,
      emailVerified: true
    });

  } catch (error) {
    console.error('[BLOXIO VERIFY EMAIL]', error.message);

    return sendError(res, 500, 'EMAIL_VERIFICATION_FAILED');
  }
});

// ============================================================
// RESEND VERIFICATION
// POST /resend-verification
// ============================================================

router.post(
  '/resend-verification',
  authMiddleware,
  async (req, res) => {

    try {
      const user = await loadUser(req.user.id);

      if (!user) {
        return sendError(res, 404, 'USER_NOT_FOUND');
      }

      if (user.email_verified) {
        return res.json({
          success: true,
          emailVerified: true
        });
      }

      const verification = createVerificationToken();

      await db.transaction(async client => {

        await client.query(
          `DELETE FROM email_verification_tokens
           WHERE user_id = $1`,
          [user.id]
        );

        await client.query(
          `INSERT INTO email_verification_tokens
            (user_id, token_hash, expires_at)
           VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
          [
            user.id,
            verification.hash
          ]
        );

      });

      await sendVerificationEmail(
        user.email,
        verification.raw
      );

      return res.json({
        success: true,
        message: 'VERIFICATION_EMAIL_SENT'
      });

    } catch (error) {
      console.error('[BLOXIO RESEND EMAIL]', error.message);

      return sendError(
        res,
        503,
        'VERIFICATION_EMAIL_UNAVAILABLE'
      );
    }
  }
);

// ============================================================
// LOGIN
// POST /login
// ============================================================

router.post('/login', async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);

    const password = req.body?.password;

    if (
      !email ||
      typeof password !== 'string' ||
      password.length > 128
    ) {
      return sendError(res, 400, 'MISSING_FIELDS');
    }

    if (!validateEmail(email)) {
      return sendError(res, 400, 'INVALID_EMAIL');
    }

    const result = await db.query(
      `SELECT
         id,
         uuid,
         username,
         email,
         password_hash,
         role,
         banned,
         email_verified,
         kyc_status,
         twofa_enabled
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [email]
    );

    if (!result.rows.length) {
      return sendError(res, 401, 'INVALID_CREDENTIALS');
    }

    const user = result.rows[0];

    const passwordValid = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordValid) {
      return sendError(res, 401, 'INVALID_CREDENTIALS');
    }

    if (isBlocked(user)) {
      return sendError(res, 403, 'ACCOUNT_BLOCKED');
    }

    const accessToken = createAccessToken(user);
    const refreshToken = createRefreshToken(user);

    const info = getClientInfo(req);

    await db.transaction(async client => {

      await client.query(
        `UPDATE users
         SET last_login_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [user.id]
      );

      await client.query(
        `INSERT INTO user_sessions (
           user_id,
           token_hash,
           ip_address,
           user_agent,
           device_id,
           expires_at
         )
         VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '30 days')`,
        [
          user.id,
          hashToken(refreshToken),
          info.ip,
          info.userAgent,
          String(req.body?.deviceId || '').slice(0, 255) || null
        ]
      );

      await auditLog(
        client,
        user.id,
        'login',
        req
      );
    });

    return res.json({
      success: true,

      accessToken,
      refreshToken,

      // Compatibility with existing clients.
      token: accessToken,

      tokenType: 'Bearer',
      expiresIn: 900,

      emailVerificationRequired: !user.email_verified,

      user: {
        id: user.id,
        uuid: user.uuid,
        username: user.username,
        email: user.email,
        role: user.role,
        emailVerified: Boolean(user.email_verified),
        kycStatus: user.kyc_status || 'none',
        twofaEnabled: Boolean(user.twofa_enabled)
      }
    });

  } catch (error) {
    console.error('[BLOXIO LOGIN]', error.message);

    return sendError(res, 500, 'LOGIN_FAILED');
  }
});

// ============================================================
// REFRESH TOKEN
// POST /refresh
// Refresh token rotation + database validation.
// ============================================================

router.post('/refresh', async (req, res) => {
  const token = req.body?.refreshToken;

  if (typeof token !== 'string' || !token) {
    return sendError(res, 401, 'MISSING_REFRESH_TOKEN');
  }

  let decoded;

  try {
    decoded = verifyToken(token);
  } catch (error) {
    return sendError(res, 401, 'INVALID_REFRESH_TOKEN');
  }

  if (
    decoded.tokenType !== 'refresh' ||
    !decoded.id ||
    !decoded.jti
  ) {
    return sendError(res, 401, 'INVALID_REFRESH_TOKEN');
  }

  try {
    const newRefreshToken = crypto.randomUUID();

    const user = await db.transaction(async client => {

      const session = await client.query(
        `SELECT id
         FROM user_sessions
         WHERE user_id = $1
           AND token_hash = $2
           AND expires_at > NOW()
         FOR UPDATE`,
        [
          decoded.id,
          hashToken(token)
        ]
      );

      if (!session.rows.length) {
        return null;
      }

      const account = await client.query(
        `SELECT id, banned
         FROM users
         WHERE id = $1
         LIMIT 1`,
        [decoded.id]
      );

      if (
        !account.rows.length ||
        isBlocked(account.rows[0])
      ) {
        await client.query(
          `DELETE FROM user_sessions
           WHERE id = $1`,
          [session.rows[0].id]
        );

        return null;
      }

      const loadedUser = account.rows[0];

      const rotatedRefreshToken = createRefreshToken(loadedUser);
      const accessToken = createAccessToken(loadedUser);

      await client.query(
        `UPDATE user_sessions
         SET token_hash = $1,
             expires_at = NOW() + INTERVAL '30 days'
         WHERE id = $2`,
        [
          hashToken(rotatedRefreshToken),
          session.rows[0].id
        ]
      );

      return {
        accessToken,
        refreshToken: rotatedRefreshToken
      };
    });

    if (!user) {
      return sendError(res, 401, 'SESSION_EXPIRED_OR_REVOKED');
    }

    return res.json({
      success: true,
      accessToken: user.accessToken,
      refreshToken: user.refreshToken,
      token: user.accessToken,
      tokenType: 'Bearer',
      expiresIn: 900
    });

  } catch (error) {
    console.error('[BLOXIO REFRESH]', error.message);

    return sendError(res, 503, 'REFRESH_SERVICE_UNAVAILABLE');
  }
});

// ============================================================
// CURRENT USER
// GET /me
// ============================================================

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await loadUser(req.user.id);

    if (!user) {
      return sendError(res, 404, 'USER_NOT_FOUND');
    }

    return res.json({
      success: true,

      user: {
        id: user.id,
        uuid: user.uuid,
        username: user.username,
        email: user.email,
        role: user.role,

        banned: Boolean(user.banned),

        emailVerified: Boolean(user.email_verified),
        emailVerifiedAt: user.email_verified
          ? null
          : null,

        kycStatus: user.kyc_status || 'none',
        twofaEnabled: Boolean(user.twofa_enabled),

        createdAt: user.created_at,
        lastLoginAt: user.last_login_at
      }
    });

  } catch (error) {
    console.error('[BLOXIO AUTH ME]', error.message);

    return sendError(res, 500, 'USER_LOAD_FAILED');
  }
});

// ============================================================
// LOGOUT
// POST /logout
// Revokes the supplied refresh session.
// ============================================================

router.post('/logout', async (req, res) => {
  const token = req.body?.refreshToken;

  if (typeof token !== 'string' || !token) {
    return res.json({
      success: true,
      message: 'LOGGED_OUT'
    });
  }

  try {
    let decoded;

    try {
      decoded = verifyToken(token);
    } catch (_) {
      return res.json({
        success: true,
        message: 'LOGGED_OUT'
      });
    }

    if (decoded.tokenType !== 'refresh' || !decoded.id) {
      return res.json({
        success: true,
        message: 'LOGGED_OUT'
      });
    }

    await db.query(
      `DELETE FROM user_sessions
       WHERE user_id = $1
         AND token_hash = $2`,
      [
        decoded.id,
        hashToken(token)
      ]
    );

    return res.json({
      success: true,
      message: 'LOGGED_OUT'
    });

  } catch (error) {
    console.error('[BLOXIO LOGOUT]', error.message);

    return sendError(res, 500, 'LOGOUT_FAILED');
  }
});

// ============================================================
// LOGOUT ALL SESSIONS
// POST /logout-all
// ============================================================

router.post('/logout-all', authMiddleware, async (req, res) => {
  try {
    await db.query(
      `DELETE FROM user_sessions
       WHERE user_id = $1`,
      [req.user.id]
    );

    return res.json({
      success: true,
      message: 'ALL_SESSIONS_REVOKED'
    });

  } catch (error) {
    console.error('[BLOXIO LOGOUT ALL]', error.message);

    return sendError(res, 500, 'SESSION_REVOCATION_FAILED');
  }
});

// ============================================================
// EXPORTS
// ============================================================

module.exports = router;

module.exports.authMiddleware = authMiddleware;
module.exports.requireVerifiedEmail = requireVerifiedEmail;
module.exports.requireApprovedKyc = requireApprovedKyc;
module.exports.requireRole = requireRole;
module.exports.loadUser = loadUser;
module.exports.verifyToken = verifyToken;
module.exports.createAccessToken = createAccessToken;
module.exports.createRefreshToken = createRefreshToken;
