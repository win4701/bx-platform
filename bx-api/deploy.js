"use strict";

/* ==========================================
BXS NETWORK API
Deploy API Client

Version: 1.0.0
========================================== */

class BXDeployAPI {

constructor(config = {}){

this.baseURL =
config.baseURL ||
window.BX_API_URL ||
"http://localhost:3000/api/v1";

this.timeout =
config.timeout ||
30000;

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

error:
error.message

};

}

}

/* ==========================================
TOKENS
========================================== */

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
"/token/list"
);

}

/* ==========================================
NFT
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

async nftCollection(id){

return this.request(
"GET",
`/deploy/nft/collection/${id}`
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

async contractSource(address){

return this.request(
"GET",
`/deploy/source/${address}`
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
PROJECTS
========================================== */

async deployProject(data){

return this.request(
"POST",
"/deploy/project",
data
);

}

async project(id){

return this.request(
"GET",
`/projects/${id}`
);

}

async projects(){

return this.request(
"GET",
"/projects"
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
ESTIMATION
========================================== */

async estimate(data){

return this.request(
"POST",
"/deploy/estimate",
data
);

}

/* ==========================================
DEPLOYMENT HISTORY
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
MONITORING
========================================== */

async metrics(){

return this.request(
"GET",
"/deploy/metrics"
);

}

async health(){

return this.request(
"GET",
"/deploy/health"
);

}

/* ==========================================
SEARCH
========================================== */

async search(query){

return this.request(
"GET",
`/deploy/search/${encodeURIComponent(query)}`
);

}

/* ==========================================
CACHE
========================================== */

cache(key,data){

localStorage.setItem(
`bx-deploy-api-${key}`,
JSON.stringify(data)
);

}

cached(key){

const item =
localStorage.getItem(
`bx-deploy-api-${key}`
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
"bx-deploy-api-"
)
){

localStorage.removeItem(key);

}

});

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

isValidName(name){

return (
typeof name === "string" &&
name.length >= 2 &&
name.length <= 64
);

}

/* ==========================================
URLS
========================================== */

tokenUrl(address){

return `#/token/${address}`;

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

daoUrl(id){

return `#/governance/${id}`;

}

/* ==========================================
INFO
========================================== */

info(){

return {

name:
"BX Deploy API",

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

const BXDeployAPIClient =
new BXDeployAPI();

/* ==========================================
EXPORTS
========================================== */

window.BXDeployAPI =
BXDeployAPIClient;

window.BXDeployAPIClass =
BXDeployAPI;

/* ==========================================
READY
========================================== */

console.log(
"BX Deploy API Ready"
);
