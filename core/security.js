"use strict";

/* ==========================================
BXS NETWORK SECURITY ENGINE
BX Chain Security Layer

Features:
- XSS Protection
- Input Sanitization
- CSRF Helpers
- Wallet Validation
- Contract Validation
- Password Validation
- Session Security
- Rate Limiting
- Encryption Helpers
========================================== */

class BXSecurity {

constructor(){

this.version="4.2.0";

this.rateLimits=new Map();

this.blacklist=[];

this.init();

}

/* ==========================================
INIT
========================================== */

init(){

this.detectDevTools();

this.detectIframe();

this.sessionMonitor();

console.log(
"BX Security Ready"
);

}

/* ==========================================
SANITIZE
========================================== */

sanitize(value){

if(
typeof value !== "string"
){

return value;

}

return value
.replace(/</g,"&lt;")
.replace(/>/g,"&gt;")
.replace(/"/g,"&quot;")
.replace(/'/g,"&#39;")
.replace(/`/g,"");

}

sanitizeObject(obj={}){

const clean={};

Object.keys(obj)
.forEach(key=>{

clean[key]=
this.sanitize(
obj[key]
);

});

return clean;

}

/* ==========================================
XSS
========================================== */

escapeHTML(text){

const div=
document.createElement(
"div"
);

div.innerText=text;

return div.innerHTML;

}

/* ==========================================
ADDRESS VALIDATION
========================================== */

isWallet(address){

return /^bx[a-zA-Z0-9]{40}$/
.test(address);

}

isContract(address){

return /^xb[a-zA-Z0-9]{40}$/
.test(address);

}

/* ==========================================
HASH VALIDATION
========================================== */

isHash(hash){

return /^[a-fA-F0-9]{64}$/
.test(hash);

}

/* ==========================================
EMAIL
========================================== */

isEmail(email){

return /^[^\s@]+@[^\s@]+\.[^\s@]+$/
.test(email);

}

/* ==========================================
PASSWORD
========================================== */

passwordStrength(password){

let score=0;

if(password.length>=8)
score++;

if(/[A-Z]/.test(password))
score++;

if(/[a-z]/.test(password))
score++;

if(/[0-9]/.test(password))
score++;

if(/[^A-Za-z0-9]/.test(password))
score++;

return{

score,

strong:
score>=4

};

}

/* ==========================================
TOKEN GENERATOR
========================================== */

randomToken(length=64){

const chars=
"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

let token="";

for(
let i=0;
i<length;
i++
){

token+=
chars.charAt(
Math.floor(
Math.random()*
chars.length
)
);

}

return token;

}

/* ==========================================
SESSION
========================================== */

createSession(){

const session={

id:
this.randomToken(32),

createdAt:
Date.now()

};

localStorage.setItem(
"bx-session",
JSON.stringify(
session
)
);

return session;

}

session(){

const raw=

localStorage.getItem(
"bx-session"
);

if(!raw)
return null;

return JSON.parse(raw);

}

destroySession(){

localStorage.removeItem(
"bx-session"
);

}

/* ==========================================
RATE LIMIT
========================================== */

limit(
key,
max=10,
windowMs=60000
){

const now=
Date.now();

if(
!this.rateLimits.has(key)
){

this.rateLimits.set(
key,
[]
);

}

const requests=
this.rateLimits.get(key)
.filter(
time=>
now-time<windowMs
);

requests.push(now);

this.rateLimits.set(
key,
requests
);

return requests.length<=max;

}

/* ==========================================
CSRF
========================================== */

csrf(){

let token=

sessionStorage.getItem(
"bx-csrf"
);

if(!token){

token=
this.randomToken(32);

sessionStorage.setItem(
"bx-csrf",
token
);

}

return token;

}

/* ==========================================
ENCRYPTION
========================================== */

async sha256(text){

const data=
new TextEncoder()
.encode(text);

const hash=
await crypto.subtle.digest(
"SHA-256",
data
);

return Array.from(
new Uint8Array(hash)
)
.map(b=>
b.toString(16)
.padStart(2,"0")
)
.join("");

}

/* ==========================================
BASE64
========================================== */

encode(text){

return btoa(
unescape(
encodeURIComponent(text)
)
);

}

decode(text){

return decodeURIComponent(
escape(
atob(text)
)
);

}

/* ==========================================
BLACKLIST
========================================== */

ban(value){

this.blacklist.push(
value
);

}

banned(value){

return this.blacklist
.includes(value);

}

/* ==========================================
FILE VALIDATION
========================================== */

validateFile(file){

const allowed=[

"image/png",
"image/jpeg",
"image/webp",
"application/pdf"

];

return{

valid:
allowed.includes(
file.type
),

size:
file.size

};

}

/* ==========================================
ANTI IFRAME
========================================== */

detectIframe(){

if(
window.top !==
window.self
){

console.warn(
"Iframe Detected"
);

}

}

/* ==========================================
DEVTOOLS DETECTION
========================================== */

detectDevTools(){

setInterval(()=>{

const width=

window.outerWidth -
window.innerWidth;

const height=

window.outerHeight -
window.innerHeight;

if(
width>200 ||
height>200
){

BX?.emit(
"security:devtools"
);

}

},3000);

}

/* ==========================================
SESSION MONITOR
========================================== */

sessionMonitor(){

setInterval(()=>{

const session=
this.session();

if(!session)
return;

const age=

Date.now()-
session.createdAt;

if(
age >
86400000
){

this.destroySession();

location.reload();

}

},60000);

}

/* ==========================================
AUDIT LOG
========================================== */

log(
action,
details={}
){

const logs=

JSON.parse(
localStorage.getItem(
"bx-security-log"
) || "[]"
);

logs.unshift({

action,

details,

time:
new Date()
.toISOString()

});

localStorage.setItem(
"bx-security-log",
JSON.stringify(
logs.slice(0,500)
)
);

}

/* ==========================================
EXPORT
========================================== */

report(){

return{

version:
this.version,

session:
this.session(),

blacklist:
this.blacklist.length,

rateLimits:
this.rateLimits.size

};

}

}

/* ==========================================
GLOBAL INSTANCE
========================================== */

window.BXSecurity=
new BXSecurity();

/* ==========================================
HELPERS
========================================== */

window.$security=
window.BXSecurity;

/* ==========================================
READY
========================================== */

console.log(
"BX Security Engine Loaded"
);
