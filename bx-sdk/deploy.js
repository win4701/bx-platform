"use strict";

/* ==========================================
BXS NETWORK SDK
Deploy SDK

Version: 1.0.0

Features:
- Token Deployment
- NFT Deployment
- Contract Deployment
- DAO Deployment
- Launchpad Deployment
- Project Deployment
- Verification
- Monitoring
========================================== */

class BXDeploySDK {

constructor(config={}){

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
HTTP CLIENT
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
TOKEN DEPLOYMENT
========================================== */

async deployToken(data){

return this.request(
"POST",
"/deploy/token",
data
);

}

async token(id){

return this.request(
"GET",
`/token/${id}`
);

}

async tokens(){

return this.request(
"GET",
"/token/list"
);

}

/* ==========================================
NFT DEPLOYMENT
========================================== */

async deployNFT(data){

return this.request(
"POST",
"/deploy/nft",
data
);

}

async nft(id){

return this.request(
"GET",
`/deploy/nft/${id}`
);

}

/* ==========================================
SMART CONTRACTS
========================================== */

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
PROJECTS
========================================== */

async deployProject(data){

return this.request(
"POST",
"/deploy/project",
data
);

}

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

/* ==========================================
DAO
========================================== */

async deployDAO(data){

return this.request(
"POST",
"/deploy/dao",
data
);

}

async dao(id){

return this.request(
"GET",
`/dao/${id}`
);

}

/* ==========================================
LAUNCHPAD
========================================== */

async deployLaunchpad(data){

return this.request(
"POST",
"/deploy/launchpad",
data
);

}

async launchpad(id){

return this.request(
"GET",
`/launchpad/${id}`
);

}

/* ==========================================
TEMPLATES
========================================== */

async templates(){

return this.request(
"GET",
"/deploy/templates"
);

}

async template(id){

return this.request(
"GET",
`/deploy/templates/${id}`
);

}

/* ==========================================
MONITORING
========================================== */

async deployments(){

return this.request(
"GET",
"/deploy/history"
);

}

async deployment(id){

return this.request(
"GET",
`/deploy/history/${id}`
);

}

async status(id){

return this.request(
"GET",
`/deploy/status/${id}`
);

}

/* ==========================================
ESTIMATIONS
========================================== */

async estimate(data){

return this.request(
"POST",
"/deploy/estimate",
data
);

}

/* ==========================================
VALIDATION
========================================== */

isValidAddress(address){

return /^bx[a-zA-Z0-9]{40}$/
.test(address);

}

isValidSymbol(symbol){

return /^[A-Z0-9]{2,12}$/
.test(symbol);

}

isValidSupply(supply){

return Number(supply) > 0;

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

subscribeDeployments(callback){

this.on(
"deploy:update",
callback
);

}

subscribeTokens(callback){

this.on(
"deploy:token",
callback
);

}

subscribeContracts(callback){

this.on(
"deploy:contract",
callback
);

}

subscribeProjects(callback){

this.on(
"deploy:project",
callback
);

}

/* ==========================================
CACHE
========================================== */

cache(key,data){

localStorage.setItem(
`bx-deploy-${key}`,
JSON.stringify(data)
);

}

cached(key){

const value =
localStorage.getItem(
`bx-deploy-${key}`
);

if(!value){

return null;

}

return JSON.parse(value);

}

clearCache(){

Object.keys(localStorage)
.forEach(key=>{

if(
key.startsWith(
"bx-deploy-"
)
){

localStorage.removeItem(
key
);

}

});

}

/* ==========================================
URLS
========================================== */

tokenUrl(id){

return `#/deploy/token/${id}`;

}

contractUrl(address){

return `#/explorer/contract/${address}`;

}

projectUrl(id){

return `#/projects/${id}`;

}

launchpadUrl(id){

return `#/launchpad/${id}`;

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

const BXDeploy =
new BXDeploySDK({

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

window.BXDeploy =
BXDeploy;

window.BXDeploySDK =
BXDeploySDK;

/* ==========================================
READY
========================================== */

console.log(
"BX Deploy SDK Ready"
);
