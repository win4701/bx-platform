"use strict";

/* =========================================================
   BLOXIO CENTRALIZED ERROR HANDLER
========================================================= */

const config = require("../config");

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const statusCode =
    Number.isInteger(err?.statusCode) && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : Number.isInteger(err?.status) && err.status >= 400 && err.status < 600
      ? err.status
      : 500;

  const isProduction = config?.app?.env === "production";
  const errorCode =
    typeof err?.code === "string" && err.code.trim()
      ? err.code.trim()
      : statusCode === 403 && err?.message === "Not allowed by CORS"
      ? "CORS_NOT_ALLOWED"
      : statusCode >= 500
      ? "INTERNAL_SERVER_ERROR"
      : "REQUEST_ERROR";

  const message =
    statusCode >= 500 && isProduction
      ? "Internal server error"
      : err?.message || "Unexpected error";

  if (statusCode >= 500) {
    console.error("[ErrorHandler]", {
      method: req.method,
      url: req.originalUrl,
      statusCode,
      error: err?.message,
      stack: isProduction ? undefined : err?.stack
    });
  }

  return res.status(statusCode).json({
    success: false,
    error: errorCode,
    message,
    ...(req.requestId ? { requestId: req.requestId } : {})
  });
}

module.exports = errorHandler;
