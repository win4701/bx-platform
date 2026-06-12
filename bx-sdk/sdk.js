"use strict";

(function(global){

class BXSDK {

constructor(config={}){

this.network=
config.network ||
"mainnet";

this.api=
config.api ||
"https://api.bxchain.org/v1";

this.timeout=
config.timeout ||
15000;

this.version=
"1.0.0";

}

/* =========================
CORE
========================= */

async request(
method,
endpoint,
body=null
){

const options={

method,

headers:{
"Content-Type":
"application/json"
}

};

if(body){

options.body=
JSON.stringify(body);

}

try{

const response=
await fetch(
`${this.api}${endpoint}`,
options
);

return await response.json();

}catch(error){

return {

success:false,

message:error.message

};

}

}

/* =========================
NETWORK
========================= */

async health(){

return this.request(
"GET",
"/health"
);

}

async status(){

return this.request(
"GET",
"/chain/status"
);

}

async block(height){

return this.request(
"GET",
`/chain/block/${height}`
);

}

async latestBlock(){

return this.request(
"GET",
"/chain/latest"
);

}

async transaction(hash){

return this.request(
"GET",
`/tx/${hash}`
);

}

/* =========================
WALLET
========================= */

async wallet(address){

return this.request(
"GET",
`/wallet/${address}`
);

}

async balance(address){

return this.request(
"GET",
`/wallet/${address}/balance`
);

}

async history(address){

return this.request(
"GET",
`/wallet/${address}/history`
);

}

async send(data){

return this.request(
"POST",
"/wallet/send",
data
);

}

/* =========================
TOKEN
========================= */

async deployToken(data){

return this.request(
"POST",
"/deploy/token",
data
);

}

async token(address){

return this.request(
"GET",
`/token/${address}`
);

}

async tokens(){

return this.request(
"GET",
"/tokens"
);

}

/* =========================
CONTRACT
========================= */

async deployContract(data){

return this.request(
"POST",
"/deploy/contract",
data
);

}

async contract(address){

return this.request(
"GET",
`/contract/${address}`
);

}

async execute(data){

return this.request(
"POST",
"/contract/execute",
data
);

}

/* =========================
DAO
========================= */

async daos(){

return this.request(
"GET",
"/dao"
);

}

async createDAO(data){

return this.request(
"POST",
"/dao",
data
);

}

async proposals(){

return this.request(
"GET",
"/dao/proposals"
);

}

async vote(data){

return this.request(
"POST",
"/dao/vote",
data
);

}

/* =========================
DEPLOY
========================= */

async deployProject(data){

return this.request(
"POST",
"/deploy/project",
data
);

}

async deployLaunchpad(data){

return this.request(
"POST",
"/deploy/launchpad",
data
);

}

async deployTreasury(data){

return this.request(
"POST",
"/deploy/treasury",
data
);

}

/* =========================
BRIDGE
========================= */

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

async bridge(data){

return this.request(
"POST",
"/bridge/transfer",
data
);

}

/* =========================
IDENTITY
========================= */

async identities(){

return this.request(
"GET",
"/identity"
);

}

async createIdentity(data){

return this.request(
"POST",
"/identity",
data
);

}

async registerDomain(data){

return this.request(
"POST",
"/identity/domain",
data
);

}

/* =========================
VALIDATOR
========================= */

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

async stake(data){

return this.request(
"POST",
"/validators/stake",
data
);

}

/* =========================
LAUNCHPAD
========================= */

async launchpads(){

return this.request(
"GET",
"/launchpad"
);

}

async invest(data){

return this.request(
"POST",
"/launchpad/invest",
data
);

}

/* =========================
PROJECTS
========================= */

async projects(){

return this.request(
"GET",
"/projects"
);

}

async project(id){

return this.request(
"GET",
`/projects/${id}`
);

}

/* =========================
MONITORING
========================= */

async monitoring(){

return this.request(
"GET",
"/monitoring"
);

}

async nodes(){

return this.request(
"GET",
"/monitoring/nodes"
);

}

async services(){

return this.request(
"GET",
"/monitoring/services"
);

}

/* =========================
BX ADDRESS
========================= */

generateWallet(){

const chars=
"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

let address="bx";

for(let i=0;i<40;i++){

address+=
chars.charAt(
Math.floor(
Math.random()*chars.length
)
);

}

return {

address,

network:
this.network

};

}

generateContract(){

const chars=
"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

let address="xb";

for(let i=0;i<40;i++){

address+=
chars.charAt(
Math.floor(
Math.random()*chars.length
)
);

}

return {

address,

network:
this.network

};

}

/* =========================
UTILS
========================= */

randomId(prefix="BX"){

return (
prefix+
Date.now()+
Math.floor(
Math.random()*10000
)
);

}

toBX(amount){

return Number(amount)
.toFixed(12);

}

fromBX(amount){

return Number(amount);

}

versionInfo(){

return {

sdk:this.version,

network:this.network,

api:this.api

};

}

}

/* =========================
EXPORT
========================= */

global.BXSDK=
BXSDK;

if(
typeof module!=="undefined"
){

module.exports=
BXSDK;

}

})(window);

/* =========================
AUTO INSTANCE
========================= */

window.bx=
new BXSDK({

network:"mainnet",

api:
"https://api.bxchain.org/v1"

});

console.log(
"BX SDK Ready"
);
