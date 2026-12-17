"use strict";

/* =========================================================
   BLOXIO REQUEST VALIDATION MIDDLEWARE
========================================================= */

function validate(schema, source = "body") {
  if (!schema || typeof schema.validate !== "function") {
    throw new TypeError("BLOXIO_VALIDATE: Schema with .validate() is required");
  }

  return function validationMiddleware(req, res, next) {
    const target = req[source] ?? {};
    const result = schema.validate(target, {
      abortEarly: false,
      stripUnknown: true
    });

    if (result.error) {
      const details = Array.isArray(result.error.details)
        ? result.error.details.map((d) => ({
            field: Array.isArray(d.path) ? d.path.join(".") : String(d.path || ""),
            message: d.message
          }))
        : [{ field: "", message: result.error.message || "Validation failed" }];

      return res.status(400).json({
        success: false,
        error: "VALIDATION_ERROR",
        details
      });
    }

    req[source] = result.value;
    return next();
  };
}

module.exports = validate;
