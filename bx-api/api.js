"use strict";

class BXApi {

constructor(){

this.baseURL=
window.BX_API_URL ||
"http://localhost:3000/api";

this.version="v1";

this.timeout=15000;

this.headers={

"Content-Type":
"application/json",

"Accept":
"application/json"

};

}

/* ==========================
CORE REQUEST
========================== */

async request(
method,
endpoint,
data=null
){

const controller=
new AbortController();

const timeout=
setTimeout(
()=>controller.abort(),
this.timeout
);

try{

const config={

method,

headers:this.headers,

signal:
controller.signal

};

if(data){

config.body=
JSON.stringify(data);

}

const response=
await fetch(
`${this.baseURL}/${this.version}${endpoint}`,
config
);

clearTimeout(
timeout
);

if(!response.ok){

throw new Error(
`API ${response.status}`
);

}

return await response.json();

}catch(error){

console.error(
"BX API Error:",
error
);

return {

success:false,

message:error.message

};

}

}

/* ==========================
AUTH
========================== */

login(data){

return this.request(
"POST",
"/auth/login",
data
);

}

register(data){

return this.request(
"POST",
"/auth/register",
data
);

}

logout(){

return this.request(
"POST",
"/auth/logout"
);

}

profile(){

return this.request(
"GET",
"/auth/profile"
);

}

/* ==========================
WALLET
========================== */

wallet(address){

return this.request(
"GET",
`/wallet/${address}`
);

}

walletBalance(address){

return this.request(
"GET",
`/wallet/${address}/balance`
);

}

walletHistory(address){

return this.request(
"GET",
`/wallet/${address}/history`
);

}

sendTransaction(data){

return this.request(
"POST",
"/wallet/send",
data
);

}

/* ==========================
CHAIN
========================== */

chainStatus(){

return this.request(
"GET",
"/chain/status"
);

}

latestBlock(){

return this.request(
"GET",
"/chain/latest-block"
);

}

blocks(limit=20){

return this.request(
"GET",
`/chain/blocks?limit=${limit}`
);

}

transactions(limit=20){

return this.request(
"GET",
`/chain/transactions?limit=${limit}`
);

}

/* ==========================
EXPLORER
========================== */

search(query){

return this.request(
"GET",
`/explorer/search/${query}`
);

}

block(height){

return this.request(
"GET",
`/explorer/block/${height}`
);

}

transaction(hash){

return this.request(
"GET",
`/explorer/tx/${hash}`
);

}

contract(address){

return this.request(
"GET",
`/explorer/contract/${address}`
);

}

/* ==========================
TOKEN
========================== */

deployToken(data){

return this.request(
"POST",
"/deploy/token",
data
);

}

token(address){

return this.request(
"GET",
`/token/${address}`
);

}

tokens(){

return this.request(
"GET",
"/token/list"
);

}

/* ==========================
PROJECTS
========================== */

projects(){

return this.request(
"GET",
"/projects"
);

}

project(id){

return this.request(
"GET",
`/projects/${id}`
);

}

createProject(data){

return this.request(
"POST",
"/projects",
data
);

}

/* ==========================
DAO
========================== */

daos(){

return this.request(
"GET",
"/dao"
);

}

createDAO(data){

return this.request(
"POST",
"/dao",
data
);

}

vote(data){

return this.request(
"POST",
"/dao/vote",
data
);

}

proposals(){

return this.request(
"GET",
"/dao/proposals"
);

}

/* ==========================
VALIDATORS
========================== */

validators(){

return this.request(
"GET",
"/validators"
);

}

validator(id){

return this.request(
"GET",
`/validators/${id}`
);

}

stake(data){

return this.request(
"POST",
"/validators/stake",
data
);

}

/* ==========================
BRIDGE
========================== */

bridgeAssets(){

return this.request(
"GET",
"/bridge/assets"
);

}

bridgeRoutes(){

return this.request(
"GET",
"/bridge/routes"
);

}

bridgeTransfer(data){

return this.request(
"POST",
"/bridge/transfer",
data
);

}

/* ==========================
IDENTITY
========================== */

identities(){

return this.request(
"GET",
"/identity"
);

}

createIdentity(data){

return this.request(
"POST",
"/identity",
data
);

}

domains(){

return this.request(
"GET",
"/identity/domains"
);

}

registerDomain(data){

return this.request(
"POST",
"/identity/domain",
data
);

}

/* ==========================
LAUNCHPAD
========================== */

launchpads(){

return this.request(
"GET",
"/launchpad"
);

}

launchpad(id){

return this.request(
"GET",
`/launchpad/${id}`
);

}

createLaunchpad(data){

return this.request(
"POST",
"/launchpad",
data
);

}

/* ==========================
MONITORING
========================== */

networkStats(){

return this.request(
"GET",
"/monitoring/network"
);

}

nodes(){

return this.request(
"GET",
"/monitoring/nodes"
);

}

services(){

return this.request(
"GET",
"/monitoring/services"
);

}

/* ==========================
TREASURY
========================== */

treasury(){

return this.request(
"GET",
"/treasury"
);

}

treasuryHistory(){

return this.request(
"GET",
"/treasury/history"
);

}

/* ==========================
MARKET
========================== */

market(){

return this.request(
"GET",
"/market"
);

}

pairs(){

return this.request(
"GET",
"/market/pairs"
);

}

/* ==========================
UTILS
========================== */

health(){

return this.request(
"GET",
"/health"
);

}

ping(){

return this.request(
"GET",
"/ping"
);

}

}

/* ==========================
GLOBAL INSTANCE
========================== */

window.BXAPI=
new BXApi();

/* ==========================
HELPERS
========================== */

window.$api=
window.BXAPI;

console.log(
"BX API Ready"
);
