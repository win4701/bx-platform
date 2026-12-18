'use strict';
class Router {
  constructor(networkManager) { this.networkManager = networkManager; }
  select(provider) { return this.networkManager.get(provider); }
}
module.exports = { Router };
