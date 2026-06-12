"use strict";

/* ==========================================
BXS NETWORK SDK
Bridge SDK

Version: 1.0.0

Features:
- Cross Chain Transfers
- Supported Networks
- Bridge Routes
- Fee Estimation
- Transfer Tracking
- Claims
- History
- WebSocket Events
========================================== */

class BXBridgeSDK {

constructor(config = {}){

this.apiUrl =
config.apiUrl ||
"http://localhost:3000/api/v1";

this.wsUrl =
config.wsUrl ||
"http://localhost:3000";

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
data = null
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
NETWORKS
========================================== */

async networks(){

return this.request(
"GET",
"/bridge/networks"
);

}

async routes(){

return this.request(
"GET",
"/bridge/routes"
);

}

async assets(){

return this.request(
"GET",
"/bridge/assets"
);

}

/* ==========================================
TRANSFERS
========================================== */

async transfer({

fromNetwork,

toNetwork,

asset,

amount,

sender,

receiver

}){

return this.request(

"POST",

"/bridge/transfer",

{

fromNetwork,

toNetwork,

asset,

amount,

sender,

receiver

}

);

}

async transferStatus(
transferId
){

return this.request(

"GET",

`/bridge/status/${transferId}`

);

}

async history(address){

return this.request(

"GET",

`/bridge/history/${address}`

);

}

/* ==========================================
CLAIMS
========================================== */

async claim({

transferId,

receiver

}){

return this.request(

"POST",

"/bridge/claim",

{

transferId,

receiver

}

);

}

async claimStatus(
claimId
){

return this.request(

"GET",

`/bridge/claim/${claimId}`

);

}

/* ==========================================
FEES
========================================== */

async estimateFee({

fromNetwork,

toNetwork,

asset,

amount

}){

return this.request(

"POST",

"/bridge/estimate",

{

fromNetwork,

toNetwork,

asset,

amount

}

);

}

/* ==========================================
LIQUIDITY
========================================== */

async liquidity(){

return this.request(
"GET",
"/bridge/liquidity"
);

}

async pools(){

return this.request(
"GET",
"/bridge/pools"
);

}

/* ==========================================
MONITORING
========================================== */

async stats(){

return this.request(
"GET",
"/bridge/stats"
);

}

async health(){

return this.request(
"GET",
"/bridge/health"
);

}

/* ==========================================
SEARCH
========================================== */

async search(txId){

return this.request(

"GET",

`/bridge/search/${txId}`

);

}

/* ==========================================
VALIDATION
========================================== */

isValidAddress(address){

return /^bx[a-zA-Z0-9]{40}$/
.test(address);

}

isSupportedNetwork(network){

const supported = [

"BX",

"ETH",

"BSC",

"POLYGON",

"AVALANCHE",

"ARBITRUM"

];

return supported.includes(
network.toUpperCase()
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

subscribeTransfers(callback){

this.on(
"bridge:transfer",
callback
);

}

subscribeClaims(callback){

this.on(
"bridge:claim",
callback
);

}

subscribeLiquidity(callback){

this.on(
"bridge:liquidity",
callback
);

}

/* ==========================================
CACHE
========================================== */

cache(key,data){

localStorage.setItem(

`bx-bridge-${key}`,

JSON.stringify(data)

);

}

cached(key){

const value =
localStorage.getItem(
`bx-bridge-${key}`
);

if(!value){

return null;

}

return JSON.parse(value);

}

/* ==========================================
EXPLORER
========================================== */

transferUrl(id){

return `#/bridge/${id}`;

}

claimUrl(id){

return `#/bridge/claim/${id}`;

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
!!this.socket,

sdk:
"1.0.0"

};

}

}

/* ==========================================
INSTANCE
========================================== */

const BXBridge =
new BXBridgeSDK({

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

window.BXBridge =
BXBridge;

window.BXBridgeSDK =
BXBridgeSDK;

/* ==========================================
READY
========================================== */

console.log(
"BX Bridge SDK Ready"
);
