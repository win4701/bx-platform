"use strict";

/* ==========================================
BXS NETWORK AUTH SYSTEM
Authentication & Authorization

Features:
- Register
- Login
- Logout
- JWT
- Refresh Tokens
- Wallet Login
- Roles
========================================== */

const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");

/* ==========================================
CONFIG
========================================== */

const JWT_SECRET =
process.env.JWT_SECRET ||
"BXS_SECRET_KEY";

const JWT_EXPIRES =
process.env.JWT_EXPIRES ||
"7d";

const REFRESH_EXPIRES =
process.env.REFRESH_EXPIRES ||
"30d";

/* ==========================================
MEMORY STORE
Replace Later With Database
========================================== */

const users = [];

const refreshTokens =
new Map();

/* ==========================================
HELPERS
========================================== */

async function hashPassword(
password
){

return bcrypt.hash(
password,
10
);

}

async function comparePassword(
password,
hash
){

return bcrypt.compare(
password,
hash
);

}

function createToken(user){

return jwt.sign({

id:user.id,

email:user.email,

role:user.role,

wallet:user.wallet

},

JWT_SECRET,

{

expiresIn:
JWT_EXPIRES

}

);

}

function createRefreshToken(){

return crypto
.randomBytes(64)
.toString("hex");

}

function verifyToken(token){

try{

return jwt.verify(
token,
JWT_SECRET
);

}catch{

return null;

}

}

/* ==========================================
REGISTER
========================================== */

async function register({

username,

email,

password,

wallet

}){

const exists =
users.find(

user =>
user.email === email

);

if(exists){

return {

success:false,

message:
"Email Already Exists"

};

}

const user={

id:
crypto.randomUUID(),

username,

email,

wallet:
wallet || null,

role:"user",

password:
await hashPassword(
password
),

createdAt:
Date.now()

};

users.push(user);

return {

success:true,

user:{

id:user.id,

username,

email

}

};

}

/* ==========================================
LOGIN
========================================== */

async function login({

email,

password

}){

const user=
users.find(

item =>
item.email===email

);

if(!user){

return {

success:false,

message:
"User Not Found"

};

}

const valid=
await comparePassword(

password,

user.password

);

if(!valid){

return {

success:false,

message:
"Invalid Password"

};

}

const token=
createToken(user);

const refresh=
createRefreshToken();

refreshTokens.set(

refresh,

user.id

);

return {

success:true,

token,

refresh,

user:{

id:user.id,

username:
user.username,

email:
user.email,

role:
user.role,

wallet:
user.wallet

}

};

}

/* ==========================================
WALLET LOGIN
========================================== */

async function walletLogin(
wallet
){

const user=
users.find(

item =>
item.wallet===wallet

);

if(!user){

return {

success:false,

message:
"Wallet Not Registered"

};

}

const token=
createToken(user);

return {

success:true,

token,

user

};

}

/* ==========================================
REFRESH
========================================== */

function refresh(refreshToken){

const userId=

refreshTokens.get(
refreshToken
);

if(!userId){

return {

success:false,

message:
"Invalid Refresh Token"

};

}

const user=
users.find(

u=>u.id===userId

);

if(!user){

return {

success:false

};

}

return {

success:true,

token:
createToken(user)

};

}

/* ==========================================
LOGOUT
========================================== */

function logout(
refreshToken
){

refreshTokens.delete(
refreshToken
);

return {

success:true

};

}

/* ==========================================
AUTH MIDDLEWARE
========================================== */

function authenticate(

req,
res,
next

){

const header=

req.headers.authorization;

if(!header){

return res.status(401)
.json({

success:false,

message:
"Unauthorized"

});

}

const token=

header.replace(
"Bearer ",
""
);

const payload=
verifyToken(token);

if(!payload){

return res.status(401)
.json({

success:false,

message:
"Invalid Token"

});

}

req.user=
payload;

next();

}

/* ==========================================
ROLES
========================================== */

function authorize(
...roles
){

return (

req,
res,
next

)=>{

if(

!roles.includes(
req.user.role
)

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

}

/* ==========================================
VALIDATORS
========================================== */

function validatorOnly(

req,
res,
next

){

return authorize(
"validator",
"admin"
)(
req,
res,
next
);

}

/* ==========================================
ADMINS
========================================== */

function adminOnly(

req,
res,
next

){

return authorize(
"admin"
)(
req,
res,
next
);

}

/* ==========================================
PROFILE
========================================== */

function profile(userId){

return users.find(

user =>
user.id===userId

);

}

/* ==========================================
EXPORTS
========================================== */

module.exports={

register,

login,

walletLogin,

refresh,

logout,

profile,

authenticate,

authorize,

validatorOnly,

adminOnly,

createToken,

verifyToken

};
