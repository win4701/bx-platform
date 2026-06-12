"use strict";

window.BXGovernance=(function(){

const State={

stats:{
proposals:42,
votes:18472,
delegates:128,
treasury:125000000,
participation:87,
members:25482,
executed:31,
rejected:7,
successRate:82,
status:"ONLINE"
},

proposals:[],
voting:[],
delegates:[],
logs:[]
};

const $=s=>document.querySelector(s);

function set(id,value){

const el=document.getElementById(id);

if(el){
el.textContent=value;
}

}

function format(value){

return Number(value||0)
.toLocaleString();
}

function addLog(message){

State.logs.unshift({

time:new Date()
.toLocaleTimeString(),

message

});

renderLogs();

}

function updateDashboard(){

set(
"proposalCount",
format(
State.stats.proposals
)
);

set(
"voteCount",
format(
State.stats.votes
)
);

set(
"delegateCount",
format(
State.stats.delegates
)
);

set(
"treasuryBalance",
`${format(
State.stats.treasury
)} BX`
);

set(
"participationRate",
`${State.stats.participation}%`
);

set(
"governanceStatus",
State.stats.status
);

set(
"activeVotes",
State.proposals.filter(
p=>p.status==="ACTIVE"
).length
);

set(
"daoMembers",
format(
State.stats.members
)
);

set(
"daoTreasuryBalance",
`${format(
State.stats.treasury
)} BX`
);

set(
"daoRevenue",
`${format(
9500000
)} BX`
);

set(
"daoExpenses",
`${format(
2500000
)} BX`
);

set(
"totalMembers",
format(
State.stats.members
)
);

set(
"executedProposals",
State.stats.executed
);

set(
"rejectedProposals",
State.stats.rejected
);

set(
"successRate",
`${State.stats.successRate}%`
);

}

function renderProposals(){

const tbody=
$("#proposalTable");

if(!tbody)return;

tbody.innerHTML="";

State.proposals.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.id}</td>
<td>${item.title}</td>
<td>${item.type}</td>
<td>${item.votes}</td>
<td>${item.status}</td>
</tr>
`
);

});

}

function renderVoting(){

const tbody=
$("#votingTable");

if(!tbody)return;

tbody.innerHTML="";

State.voting.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.title}</td>
<td>${item.forVotes}</td>
<td>${item.againstVotes}</td>
<td>${item.result}</td>
</tr>
`
);

});

}

function renderDelegates(){

const tbody=
$("#delegateTable");

if(!tbody)return;

tbody.innerHTML="";

State.delegates.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.name}</td>
<td>${item.power}</td>
<td>${item.votes}</td>
<td>${item.status}</td>
</tr>
`
);

});

}

function renderLogs(){

const box=
$("#governanceLogs");

if(!box)return;

box.innerHTML="";

State.logs
.slice(0,50)
.forEach(log=>{

box.insertAdjacentHTML(
"beforeend",
`
<div class="log-item">
[${log.time}]
${log.message}
</div>
`
);

});

}

function createProposal(event){

event.preventDefault();

const title=
$("#proposalTitle")
?.value
?.trim();

const type=
$("#proposalType")
?.value;

const description=
$("#proposalDescription")
?.value
?.trim();

if(!title)return;

const proposal={

id:
`PROP-${Date.now()}`,

title,

type,

description,

votes:0,

status:"ACTIVE"

};

State.proposals.unshift(
proposal
);

State.voting.unshift({

title,

forVotes:0,

againstVotes:0,

result:"PENDING"

});

State.stats.proposals++;

renderProposals();
renderVoting();
updateDashboard();

addLog(
`Proposal Created: ${title}`
);

$("#proposalForm")
.reset();

}

function createDemoData(){

for(let i=1;i<=12;i++){

State.proposals.push({

id:`PROP-${i}`,

title:
`Governance Proposal ${i}`,

type:
[
"Treasury",
"Protocol",
"Validator",
"Governance"
][i%4],

votes:
100*i,

status:
i<6
?"ACTIVE"
:"EXECUTED"

});

}

for(let i=1;i<=12;i++){

State.voting.push({

title:
`Proposal ${i}`,

forVotes:
1000*i,

againstVotes:
100*i,

result:
i<5
?"LIVE"
:"PASSED"

});

}

for(let i=1;i<=20;i++){

State.delegates.push({

name:
`Delegate ${i}`,

power:
`${format(
5000*i
)} BX`,

votes:
100*i,

status:"ACTIVE"

});

}

addLog(
"BX Governance Ready"
);

addLog(
"DAO Registry Loaded"
);

addLog(
"Voting Engine Connected"
);

}

function bindEvents(){

$("#proposalForm")
?.addEventListener(
"submit",
createProposal
);

$("#newProposalBtn")
?.addEventListener(
"click",
()=>{

document
.getElementById(
"proposals"
)
.scrollIntoView({
behavior:"smooth"
});

}
);

$("#refreshGovernanceBtn")
?.addEventListener(
"click",
()=>{

updateDashboard();

renderProposals();

renderVoting();

renderDelegates();

addLog(
"Governance Refreshed"
);

}
);

}

function connectSocket(){

if(!window.io)return;

const socket=io();

socket.on(
"governance:proposal",
proposal=>{

State.proposals.unshift(
proposal
);

renderProposals();

updateDashboard();

}
);

socket.on(
"governance:vote",
vote=>{

State.stats.votes++;

addLog(
`Vote Recorded: ${vote.id}`
);

updateDashboard();

}
);

socket.on(
"governance:log",
message=>{

addLog(message);

}
);

}

function startRealtime(){

setInterval(()=>{

State.stats.votes+=
Math.floor(
Math.random()*8
);

updateDashboard();

},15000);

}

function init(){

createDemoData();

updateDashboard();

renderProposals();

renderVoting();

renderDelegates();

renderLogs();

bindEvents();

connectSocket();

startRealtime();

console.log(
"BX Governance Ready"
);

}

return{

init,
state:State

};

})();

document.addEventListener(
"DOMContentLoaded",
()=>BXGovernance.init()
);
