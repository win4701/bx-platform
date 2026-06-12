"use strict";

/* ==========================================
BXS NETWORK MIDDLEWARE
Global Middleware Collection

Modules:
- Logger
- Authentication
- Authorization
- Rate Limit
- Validation
- Security
========================================== */

const crypto = require("crypto");

/* ==========================================
LOGGER
========================================== */

const logger = (

req,
res,
next

)=>{

const start =
Date.now();

res.on(
"finish",
()=>{

console.log(
`[${new Date().toISOString()}]`,
req.method,
req.originalUrl,
res.statusCode,
`${Date.now()-start}ms`
);

}
);

next();

};

/* ==========================================
REQUEST ID
========================================== */

const requestId = (

req,
res,
next

)=>{

req.requestId =
crypto.randomUUID();

res.setHeader(
"x-request-id",
req.requestId
);

next();

};

/* ==========================================
AUTH
========================================== */

const authenticate = (

req,
res,
next

)=>{

const token =

req.headers.authorization
?.replace(
"Bearer ",
""
);

if(!token){

return res.status(401)
.json({

success:false,

message:
"Unauthorized"

});

}

req.user={

id:"user-id",

role:"user"

};

next();

};

/* ==========================================
ADMIN
========================================== */

const adminOnly = (

req,
res,
next

)=>{

if(
req.user?.role !==
"admin"
){

return res.status(403)
.json({

success:false,

message:
"Forbidden"

});

}

next();

};

/* ==========================================
RATE LIMIT
========================================== */

const requests =
new Map();

const rateLimit = (

limit = 100,
windowMs = 60000

)=>{

return (

req,
res,
next

)=>{

const ip =
req.ip;

const now =
Date.now();

if(
!requests.has(ip)
){

requests.set(
ip,
[]
);

}

const hits =
requests
.get(ip)
.filter(
time =>
now-time<windowMs
);

hits.push(now);

requests.set(
ip,
hits
);

if(
hits.length > limit
){

return res.status(429)
.json({

success:false,

message:
"Too Many Requests"

});

}

next();

};

};

/* ==========================================
API KEY
========================================== */

const apiKey = (

req,
res,
next

)=>{

const key =

req.headers[
"x-api-key"
];

if(!key){

return res.status(401)
.json({

success:false,

message:
"API Key Required"

});

}

next();

};

/* ==========================================
VALIDATION
========================================== */

const validateWallet = (

req,
res,
next

)=>{

const address =

req.params.address ||
req.body.address;

if(
!address
){

return next();

}

const valid =

/^bx[a-zA-Z0-9]{40}$/
.test(address);

if(!valid){

return res.status(400)
.json({

success:false,

message:
"Invalid Wallet Address"

});

}

next();

};

const validateContract=(

req,
res,
next

)=>{

const address =

req.params.address ||
req.body.address;

if(
!address
){

return next();

}

const valid =

/^xb[a-zA-Z0-9]{40}$/
.test(address);

if(!valid){

return res.status(400)
.json({

success:false,

message:
"Invalid Contract Address"

});

}

next();

};

/* ==========================================
BODY LIMIT
========================================== */

const bodyGuard = (

req,
res,
next

)=>{

const size =

JSON.stringify(
req.body || {}
).length;

if(
size >
1024*1024
){

return res.status(413)
.json({

success:false,

message:
"Payload Too Large"

});

}

next();

};

/* ==========================================
SANITIZE
========================================== */

const sanitize = (

req,
res,
next

)=>{

const clean=(obj)=>{

if(
typeof obj==="string"
){

return obj
.replace(
/</g,
"&lt;"
)
.replace(
/>/g,
"&gt;"
);

}

if(
typeof obj==="object" &&
obj!==null
){

Object.keys(obj)
.forEach(key=>{

obj[key]=
clean(obj[key]);

});

}

return obj;

};

req.body=
clean(
req.body
);

next();

};

/* ==========================================
NETWORK STATUS
========================================== */

const networkOnline = (

req,
res,
next

)=>{

const online=true;

if(!online){

return res.status(503)
.json({

success:false,

message:
"Network Offline"

});

}

next();

};

/* ==========================================
AUDIT
========================================== */

const audit = (

req,
res,
next

)=>{

console.log({

requestId:
req.requestId,

ip:req.ip,

method:
req.method,

url:
req.originalUrl

});

next();

};

/* ==========================================
ERROR HANDLER
========================================== */

const errorHandler=(

error,
req,
res,
next

)=>{

console.error(
error
);

res.status(500)
.json({

success:false,

message:
"Internal Server Error",

requestId:
req.requestId

});

};

/* ==========================================
NOT FOUND
========================================== */

const notFound=(

req,
res

)=>{

res.status(404)
.json({

success:false,

message:
"Route Not Found"

});

};

/* ==========================================
EXPORTS
========================================== */

module.exports={

logger,

requestId,

authenticate,

adminOnly,

rateLimit,

apiKey,

validateWallet,

validateContract,

bodyGuard,

sanitize,

networkOnline,

audit,

errorHandler,

notFound

};
