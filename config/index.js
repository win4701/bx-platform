'use strict';

// Central access point for the existing configuration modules.
// Individual files remain directly importable for backwards compatibility.
module.exports = Object.freeze({
  VERSION: '4.2.0',
  network: require('./network'),
  server: require('./server'),
  security: require('./security'),
  database: require('./database'),
  storage: require('./storage')
});
