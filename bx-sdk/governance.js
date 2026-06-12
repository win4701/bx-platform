"use strict";

/* ==========================================
BXS NETWORK SDK
Governance SDK

Version: 1.0.0

Features:
- DAO Management
- Proposals
- Voting
- Delegation
- Treasury
- Execution
- Governance Statistics
- WebSocket Events
========================================== */

class BXGovernanceSDK {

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
HTTP CLIENT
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

/* ==========================================
VOTING
========================================== */

async vote({

proposalId,

wallet,

choice,

power

}){

return this.request(

"POST",

"/dao/vote",

{

proposalId,

wallet,

choice,

power

}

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

/* ==========================================
DELEGATION
========================================== */

async delegate({

from,

to

}){

return this.request(

"POST",

"/dao/delegate",

{

from,

to

}

);

}

async undelegate(address){

return this.request(

"POST",

"/dao/undelegate",

{

address

}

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
GOVERNANCE STATS
========================================== */

async stats(){

return this.request(
"GET",
"/dao/stats"
);

}

async activity(){

return this.request(
"GET",
"/dao/activity"
);

}

/* ==========================================
SEARCH
========================================== */

async search(query){

return this.request(

"GET",

`/dao/search/${query}`

);

}

/* ==========================================
VALIDATION
========================================== */

isValidProposal(id){

return !!id &&
id.length > 3;

}

isValidVote(choice){

const options = [

"yes",
"no",
"abstain",
"veto"

];

return options.includes(
choice.toLowerCase()
);

}

isValidAddress(address){

return /^bx[a-zA-Z0-9]{40}$/
.test(address);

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

subscribeProposals(callback){

this.on(
"dao:proposal",
callback
);

}

subscribeVotes(callback){

this.on(
"dao:vote",
callback
);

}

subscribeExecution(callback){

this.on(
"dao:execution",
callback
);

}

subscribeTreasury(callback){

this.on(
"dao:treasury",
callback
);

}

/* ==========================================
CACHE
========================================== */

cache(key,data){

localStorage.setItem(

`bx-governance-${key}`,

JSON.stringify(data)

);

}

cached(key){

const value =

localStorage.getItem(
`bx-governance-${key}`
);

if(!value){

return null;

}

return JSON.parse(value);

}

clearCache(){

Object.keys(
localStorage
).forEach(key=>{

if(
key.startsWith(
"bx-governance-"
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

proposalUrl(id){

return `#/governance/proposal/${id}`;

}

daoUrl(id){

return `#/governance/${id}`;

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

const BXGovernance =
new BXGovernanceSDK({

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

window.BXGovernance =
BXGovernance;

window.BXGovernanceSDK =
BXGovernanceSDK;

/* ==========================================
READY
========================================== */

console.log(
"BX Governance SDK Ready"
);
