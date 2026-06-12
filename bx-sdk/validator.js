"use strict";

/* ==========================================
BXS NETWORK SDK
Validator SDK

Version: 1.0.0

Features:
- Validator Registry
- Staking
- Delegation
- Rewards
- Monitoring
- Statistics
- Node Health
- Validator Ranking
========================================== */

class BXValidatorSDK {

constructor(config={}){

this.apiUrl =
config.apiUrl ||
"http://localhost:3000/api/v1";

this.wsUrl =
config.wsUrl ||
"http://localhost:3000";

this.socket = null;

this.network =
config.network ||
"BX-1";

}

/* ==========================================
HTTP
========================================== */

async request(
method,
endpoint,
data=null
){

const options = {

method,

headers:{
"Content-Type":
"application/json"
}

};

if(data){

options.body =
JSON.stringify(data);

}

const response =
await fetch(
`${this.apiUrl}${endpoint}`,
options
);

return response.json();

}

/* ==========================================
VALIDATORS
========================================== */

async list(){

return this.request(
"GET",
"/validators"
);

}

async get(id){

return this.request(
"GET",
`/validators/${id}`
);

}

async stats(){

return this.request(
"GET",
"/validators/stats"
);

}

async ranking(){

return this.request(
"GET",
"/validators/ranking"
);

}

/* ==========================================
STAKING
========================================== */

async stake({

validator,

amount,

wallet

}){

return this.request(

"POST",

"/validators/stake",

{

validator,

amount,

wallet

}

);

}

async unstake({

validator,

amount,

wallet

}){

return this.request(

"POST",

"/validators/unstake",

{

validator,

amount,

wallet

}

);

}

async delegated(address){

return this.request(

"GET",

`/validators/delegated/${address}`

);

}

/* ==========================================
REWARDS
========================================== */

async rewards(address){

return this.request(

"GET",

`/validators/rewards/${address}`

);

}

async claimRewards(address){

return this.request(

"POST",

"/validators/rewards/claim",

{

address

}

);

}

/* ==========================================
VALIDATOR OPERATIONS
========================================== */

async register(data){

return this.request(

"POST",

"/validators/register",

data

);

}

async update(id,data){

return this.request(

"PUT",

`/validators/${id}`,

data

);

}

async remove(id){

return this.request(

"DELETE",

`/validators/${id}`

);

}

/* ==========================================
NODE STATUS
========================================== */

async nodeStatus(id){

return this.request(

"GET",

`/validators/node/${id}`

);

}

async nodeHealth(id){

return this.request(

"GET",

`/validators/health/${id}`

);

}

async nodeLogs(id){

return this.request(

"GET",

`/validators/logs/${id}`

);

}

/* ==========================================
BLOCKS
========================================== */

async producedBlocks(id){

return this.request(

"GET",

`/validators/blocks/${id}`

);

}

async missedBlocks(id){

return this.request(

"GET",

`/validators/missed/${id}`

);

}

/* ==========================================
PERFORMANCE
========================================== */

async performance(id){

return this.request(

"GET",

`/validators/performance/${id}`

);

}

async uptime(id){

return this.request(

"GET",

`/validators/uptime/${id}`

);

}

/* ==========================================
SLASHING
========================================== */

async slashing(id){

return this.request(

"GET",

`/validators/slashing/${id}`

);

}

/* ==========================================
TREASURY
========================================== */

async treasury(){

return this.request(
"GET",
"/treasury"
);

}

/* ==========================================
MONITORING
========================================== */

async monitoring(){

return this.request(
"GET",
"/monitoring"
);

}

/* ==========================================
WEBSOCKET
========================================== */

connect(){

if(
typeof io ===
"undefined"
){

console.warn(
"Socket.IO Missing"
);

return false;

}

this.socket =
io(this.wsUrl);

return true;

}

disconnect(){

if(this.socket){

this.socket.disconnect();

}

}

on(
event,
callback
){

if(this.socket){

this.socket.on(
event,
callback
);

}

}

subscribeValidators(callback){

this.on(
"validator:update",
callback
);

}

subscribeRewards(callback){

this.on(
"validator:reward",
callback
);

}

subscribeBlocks(callback){

this.on(
"validator:block",
callback
);

}

subscribeHealth(callback){

this.on(
"validator:health",
callback
);

}

/* ==========================================
UTILS
========================================== */

isValidator(address){

return /^bx[a-zA-Z0-9]{40}$/
.test(address);

}

formatStake(amount){

return `${Number(amount)
.toLocaleString()} BX`;

}

validatorUrl(id){

return `#/validator/${id}`;

}

/* ==========================================
CACHE
========================================== */

cache(key,data){

localStorage.setItem(

`bx-validator-${key}`,

JSON.stringify(data)

);

}

cached(key){

const value =
localStorage.getItem(
`bx-validator-${key}`
);

if(!value){

return null;

}

return JSON.parse(value);

}

/* ==========================================
NETWORK INFO
========================================== */

info(){

return {

network:
this.network,

api:
this.apiUrl,

ws:
this.wsUrl,

connected:
!!this.socket

};

}

}

/* ==========================================
INSTANCE
========================================== */

const BXValidator =
new BXValidatorSDK({

apiUrl:
window.BX_API_URL ||
"http://localhost:3000/api/v1",

wsUrl:
window.BX_WS_URL ||
"http://localhost:3000"

});

/* ==========================================
EXPORTS
========================================== */

window.BXValidator =
BXValidator;

window.BXValidatorSDK =
BXValidatorSDK;

/* ==========================================
READY
========================================== */

console.log(
"BX Validator SDK Ready"
);
