"use strict";

/* ==========================================
BXS NETWORK API
Chain API Client

Version: 1.0.0

Features:
- Network
- Blocks
- Transactions
- Validators
- Supply
- Statistics
- Search
========================================== */

class BXChainAPI {

constructor(config = {}){

this.baseURL =
config.baseURL ||
window.BX_API_URL ||
"http://localhost:3000/api/v1";

this.timeout =
config.timeout ||
15000;

}

/* ==========================================
HTTP
========================================== */

async request(
method,
endpoint,
data = null
){

const controller =
new AbortController();

const timeout =
setTimeout(
()=>controller.abort(),
this.timeout
);

try{

const options = {

method,

signal:
controller.signal,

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
`${this.baseURL}${endpoint}`,
options
);

clearTimeout(timeout);

const result =
await response.json();

return {

success:
response.ok,

status:
response.status,

data:
result

};

}catch(error){

clearTimeout(timeout);

return {

success:false,

error:
error.message

};

}

}

/* ==========================================
NETWORK
========================================== */

async status(){

return this.request(
"GET",
"/chain/status"
);

}

async health(){

return this.request(
"GET",
"/health"
);

}

async supply(){

return this.request(
"GET",
"/chain/supply"
);

}

async metrics(){

return this.request(
"GET",
"/monitoring"
);

}

/* ==========================================
BLOCKS
========================================== */

async latestBlock(){

return this.request(
"GET",
"/chain/latest-block"
);

}

async block(height){

return this.request(
"GET",
`/explorer/block/${height}`
);

}

async blocks(limit = 50){

return this.request(
"GET",
`/chain/blocks?limit=${limit}`
);

}

/* ==========================================
TRANSACTIONS
========================================== */

async transaction(hash){

return this.request(
"GET",
`/explorer/tx/${hash}`
);

}

async transactions(limit = 100){

return this.request(
"GET",
`/chain/transactions?limit=${limit}`
);

}

async sendTransaction(data){

return this.request(
"POST",
"/chain/send",
data
);

}

/* ==========================================
VALIDATORS
========================================== */

async validators(){

return this.request(
"GET",
"/validators"
);

}

async validator(id){

return this.request(
"GET",
`/validators/${id}`
);

}

async validatorStats(){

return this.request(
"GET",
"/validators/stats"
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

async treasuryHistory(){

return this.request(
"GET",
"/treasury/history"
);

}

/* ==========================================
MARKET
========================================== */

async market(){

return this.request(
"GET",
"/market"
);

}

async marketPairs(){

return this.request(
"GET",
"/market/pairs"
);

}

/* ==========================================
SEARCH
========================================== */

async search(query){

return this.request(
"GET",
`/explorer/search/${encodeURIComponent(query)}`
);

}

/* ==========================================
CACHE
========================================== */

cache(key,data){

localStorage.setItem(
`bx-chain-api-${key}`,
JSON.stringify(data)
);

}

cached(key){

const item =
localStorage.getItem(
`bx-chain-api-${key}`
);

if(!item){

return null;

}

return JSON.parse(item);

}

clearCache(){

Object.keys(localStorage)
.forEach(key=>{

if(
key.startsWith(
"bx-chain-api-"
)
){

localStorage.removeItem(key);

}

});

}

/* ==========================================
INFO
========================================== */

info(){

return {

name:
"BX Chain API",

version:
"1.0.0",

baseURL:
this.baseURL,

timeout:
this.timeout

};

}

}

/* ==========================================
INSTANCE
========================================== */

const BXChainAPIClient =
new BXChainAPI();

/* ==========================================
EXPORTS
========================================== */

window.BXChainAPI =
BXChainAPIClient;

window.BXChainAPIClass =
BXChainAPI;

/* ==========================================
READY
========================================== */

console.log(
"BX Chain API Ready"
);
