"use strict";

/* ==========================================
BXS NETWORK API
Explorer API Client

Version: 1.0.0

Features:
- Global Search
- Blocks
- Transactions
- Wallets
- Validators
- Tokens
- Contracts
- DAO
- Bridge
========================================== */

class BXExplorerAPI {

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
HTTP CLIENT
========================================== */

async request(
method,
endpoint,
data = null
){

const controller =
new AbortController();

const timer =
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

clearTimeout(timer);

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

clearTimeout(timer);

return {

success:false,

error:error.message

};

}

}

/* ==========================================
GLOBAL SEARCH
========================================== */

async search(query){

return this.request(
"GET",
`/explorer/search/${encodeURIComponent(query)}`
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

async pendingTransactions(){

return this.request(
"GET",
"/explorer/pending"
);

}

/* ==========================================
WALLETS
========================================== */

async wallet(address){

return this.request(
"GET",
`/wallet/${address}`
);

}

async walletHistory(address){

return this.request(
"GET",
`/wallet/${address}/history`
);

}

async walletTokens(address){

return this.request(
"GET",
`/wallet/${address}/tokens`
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

async validatorPerformance(id){

return this.request(
"GET",
`/validators/performance/${id}`
);

}

/* ==========================================
TOKENS
========================================== */

async tokens(){

return this.request(
"GET",
"/token/list"
);

}

async token(address){

return this.request(
"GET",
`/token/${address}`
);

}

async tokenHolders(address){

return this.request(
"GET",
`/token/${address}/holders`
);

}

/* ==========================================
CONTRACTS
========================================== */

async contract(address){

return this.request(
"GET",
`/explorer/contract/${address}`
);

}

async verifyContract(data){

return this.request(
"POST",
"/deploy/verify",
data
);

}

/* ==========================================
DAO
========================================== */

async proposals(){

return this.request(
"GET",
"/dao/proposals"
);

}

async proposal(id){

return this.request(
"GET",
`/dao/proposals/${id}`
);

}

/* ==========================================
BRIDGE
========================================== */

async bridgeTransfers(){

return this.request(
"GET",
"/bridge/transfers"
);

}

async bridgeTransfer(id){

return this.request(
"GET",
`/bridge/status/${id}`
);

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

async metrics(){

return this.request(
"GET",
"/monitoring"
);

}

/* ==========================================
CACHE
========================================== */

cache(key,data){

localStorage.setItem(
`bx-explorer-api-${key}`,
JSON.stringify(data)
);

}

cached(key){

const item =
localStorage.getItem(
`bx-explorer-api-${key}`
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
"bx-explorer-api-"
)
){

localStorage.removeItem(key);

}

});

}

/* ==========================================
FORMATTERS
========================================== */

shortHash(hash){

if(!hash) return "";

return (
hash.substring(0,10) +
"..." +
hash.substring(hash.length-8)
);

}

shortAddress(address){

if(!address) return "";

return (
address.substring(0,8) +
"..." +
address.substring(address.length-8)
);

}

formatAmount(amount){

return Number(amount)
.toLocaleString();

}

formatBX(amount){

return `${this.formatAmount(amount)} BX`;

}

formatTimestamp(timestamp){

return new Date(timestamp)
.toLocaleString();

}

/* ==========================================
VALIDATION
========================================== */

isValidAddress(address){

return /^bx[a-zA-Z0-9]{40}$/
.test(address);

}

isValidHash(hash){

return /^[a-fA-F0-9]{64}$/
.test(hash);

}

/* ==========================================
EXPLORER URLS
========================================== */

blockUrl(height){

return `#/explorer/block/${height}`;

}

transactionUrl(hash){

return `#/explorer/tx/${hash}`;

}

walletUrl(address){

return `#/explorer/address/${address}`;

}

validatorUrl(id){

return `#/validator/${id}`;

}

tokenUrl(address){

return `#/token/${address}`;

}

/* ==========================================
INFO
========================================== */

info(){

return {

name:
"BX Explorer API",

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

const BXExplorerAPIClient =
new BXExplorerAPI();

/* ==========================================
EXPORTS
========================================== */

window.BXExplorerAPI =
BXExplorerAPIClient;

window.BXExplorerAPIClass =
BXExplorerAPI;

/* ==========================================
READY
========================================== */

console.log(
"BX Explorer API Ready"
);
