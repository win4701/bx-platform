'use strict';
class SecurityManager {
  constructor({authorize}={}) { this.authorize=authorize||(()=>false); }
  assertAllowed(action, actor) { if(!this.authorize({action,actor})) throw new Error(`Access denied: ${action}`); return true; }
}
module.exports={SecurityManager};
