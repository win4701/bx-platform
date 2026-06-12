"use strict";

/* ==========================================
BXS NETWORK SDK
Chain SDK

Version: 1.0.0

Features:
- Network Status
- Blocks
- Transactions
- Validators
- Supply
- Statistics
- Explorer Integration
- WebSocket Integration
========================================== */

class BXChainSDK {

constructor(config = {}){

this.apiUrl =
config.apiUrl ||
"http://localhost:3000/api/v1";

this.wsUrl =
config.wsUrl ||
"ws://localhost:3000";

this.network =
config.network ||
"BX-1";

this.socket = null;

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

networkInfo(){

return {

network:
this.network,

api:
this.apiUrl,

ws:
this.wsUrl,

sdk:
"1.0.0"

};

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

async blocks(limit=50){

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

async transactions(limit=100){

return this.request(
"GET",
`/chain/transactions?limit=${limit}`
);

}

async sendTransaction(tx){

return this.request(
"POST",
"/chain/send",
tx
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

/* ==========================================
SUPPLY
========================================== */

async supply(){

return this.request(
"GET",
"/chain/supply"
);

}

async treasury(){

return this.request(
"GET",
"/treasury"
);

}

/* ==========================================
METRICS
========================================== */

async metrics(){

return this.request(
"GET",
"/monitoring"
);

}

async market(){

return this.request(
"GET",
"/market"
);

}

/* ==========================================
SEARCH
========================================== */

async search(query){

return this.request(
"GET",
`/explorer/search/${query}`
);

}

/* ==========================================
ADDRESS
========================================== */

async address(address){

return this.request(
"GET",
`/wallet/${address}`
);

}

isValidAddress(address){

return /^bx[a-zA-Z0-9]{40}$/
.test(address);

}

isValidHash(hash){

return /^[a-fA-F0-9]{64}$/
.test(hash);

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

if(
this.socket
){

this.socket.on(
event,
callback
);

}

}

subscribeBlocks(callback){

this.on(
"chain:block",
callback
);

}

subscribeTransactions(callback){

this.on(
"chain:transaction",
callback
);

}

subscribeNetwork(callback){

this.on(
"chain:update",
callback
);

}

/* ==========================================
EXPLORER LINKS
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

/* ==========================================
FORMATTERS
========================================== */

formatBX(amount){

return `${Number(amount)
.toLocaleString()} BX`;

}

formatHeight(height){

return Number(height)
.toLocaleString();

}

/* ==========================================
CACHE
========================================== */

cache(key,data){

localStorage.setItem(

`bx-chain-${key}`,

JSON.stringify(data)

);

}

cached(key){

const value =

localStorage.getItem(
`bx-chain-${key}`
);

if(!value){

return null;

}

return JSON.parse(value);

}

/* ==========================================
INFO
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

const BXChain =
new BXChainSDK({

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

window.BXChain =
BXChain;

window.BXChainSDK =
BXChainSDK;

/* ==========================================
READY
========================================== */

console.log(
"BX Chain SDK Ready"
);
