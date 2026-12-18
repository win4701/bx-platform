'use strict';
function createLogger(logger = console) {
  return {
    info(event, metadata = {}) { logger.info('[bx-mailer]', event, metadata); },
    warn(event, metadata = {}) { logger.warn('[bx-mailer]', event, metadata); },
    error(event, metadata = {}) { logger.error('[bx-mailer]', event, metadata); }
  };
}
module.exports = { createLogger };
