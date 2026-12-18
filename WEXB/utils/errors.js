'use strict';
class WEXBError extends Error { constructor(message,code='WEXB_ERROR',options={}) { super(message,options); this.name='WEXBError'; this.code=code; } }
module.exports={WEXBError};
