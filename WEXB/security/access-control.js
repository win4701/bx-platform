'use strict';
function hasPermission(permissions, required) { return Array.isArray(permissions)&&permissions.includes(required); }
module.exports={hasPermission};
