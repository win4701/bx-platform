"use strict";

/* ==========================================
BXS NETWORK API
Governance API Client

Version: 1.0.0
========================================== */

class BXGovernanceAPI {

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

error:
error.message

};

}

}

/* ==========================================
DAO
========================================== */

async daos(){

return this.request(
"GET",
"/dao"
);

}

async dao(id){

return this.request(
"GET",
`/dao/${id}`
);

}

async createDAO(data){

return this.request(
"POST",
"/dao",
data
);

}

async updateDAO(
id,
data
){

return this.request(
"PUT",
`/dao/${id}`,
data
);

}

async deleteDAO(id){

return this.request(
"DELETE",
`/dao/${id}`
);

}

/* ==========================================
PROPOSALS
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

async createProposal(data){

return this.request(
"POST",
"/dao/proposals",
data
);

}

async updateProposal(
id,
data
){

return this.request(
"PUT",
`/dao/proposals/${id}`,
data
);

}

async executeProposal(id){

return this.request(
"POST",
`/dao/proposals/${id}/execute`
);

}

async cancelProposal(id){

return this.request(
"POST",
`/dao/proposals/${id}/cancel`
);

}

/* ==========================================
VOTING
========================================== */

async vote(data){

return this.request(
"POST",
"/dao/vote",
data
);

}

async votes(proposalId){

return this.request(
"GET",
`/dao/votes/${proposalId}`
);

}

async votingPower(address){

return this.request(
"GET",
`/dao/power/${address}`
);

}

async quorum(proposalId){

return this.request(
"GET",
`/dao/quorum/${proposalId}`
);

}

/* ==========================================
DELEGATION
========================================== */

async delegate(data){

return this.request(
"POST",
"/dao/delegate",
data
);

}

async undelegate(data){

return this.request(
"POST",
"/dao/undelegate",
data
);

}

async delegates(address){

return this.request(
"GET",
`/dao/delegates/${address}`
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

async treasuryTransfer(data){

return this.request(
"POST",
"/treasury/transfer",
data
);

}

/* ==========================================
ACTIVITY
========================================== */

async activity(){

return this.request(
"GET",
"/dao/activity"
);

}

async stats(){

return this.request(
"GET",
"/dao/stats"
);

}

async leaderboard(){

return this.request(
"GET",
"/dao/leaderboard"
);

}

/* ==========================================
SEARCH
========================================== */

async search(query){

return this.request(
"GET",
`/dao/search/${encodeURIComponent(query)}`
);

}

/* ==========================================
VALIDATION
========================================== */

isValidAddress(address){

return /^bx[a-zA-Z0-9]{40}$/
.test(address);

}

isValidVote(choice){

return [

"yes",
"no",
"abstain",
"veto"

].includes(
String(choice)
.toLowerCase()
);

}

/* ==========================================
CACHE
========================================== */

cache(key,data){

localStorage.setItem(
`bx-governance-api-${key}`,
JSON.stringify(data)
);

}

cached(key){

const value =
localStorage.getItem(
`bx-governance-api-${key}`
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
"bx-governance-api-"
)
){

localStorage.removeItem(key);

}

});

}

/* ==========================================
URLS
========================================== */

daoUrl(id){

return `#/governance/${id}`;

}

proposalUrl(id){

return `#/governance/proposal/${id}`;

}

voteUrl(id){

return `#/governance/vote/${id}`;

}

/* ==========================================
FORMATTERS
========================================== */

formatVotePower(power){

return Number(power)
.toLocaleString();

}

formatTreasury(amount){

return `${Number(amount)
.toLocaleString()} BX`;

}

formatPercentage(value){

return `${Number(value)
.toFixed(2)}%`;

}

/* ==========================================
INFO
========================================== */

info(){

return {

name:
"BX Governance API",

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

const BXGovernanceAPIClient =
new BXGovernanceAPI();

/* ==========================================
EXPORTS
========================================== */

window.BXGovernanceAPI =
BXGovernanceAPIClient;

window.BXGovernanceAPIClass =
BXGovernanceAPI;

/* ==========================================
READY
========================================== */

console.log(
"BX Governance API Ready"
);
