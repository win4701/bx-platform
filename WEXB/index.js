'use strict';
const { WEXB } = require('./core/wexb');
function createSystem(options = {}) { return new WEXB(options); }
module.exports = { VERSION: '4.2.0', WEXB, createSystem };
