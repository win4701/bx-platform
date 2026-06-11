"use strict";

window.BXChain=(function(){

const State={

network:{
name:"BX Chain",
symbol:"BX",
decimals:12,
supply:1000000000,
status:"ONLINE",
version:"1.0.0",
tps:0,
block:0
},

validators:[],
blocks:[],
transactions:[],
projects:[],
governance:{
proposals:0,
votes:0,
treasuryActions:0
},

treasury:{
address:"bxt0000000000000000000000000000000000000",
balance:0
}

};

const $=s=>document.querySelector(s);

const $$=s=>document.querySelectorAll(s);

function format(n){
return Number(n||0).toLocaleString();
}

function set(id,val){
const el=document.getElementById(id);
if(el)el.textContent=val;
}

function updateStats(){

set(
"latestBlock",
State.network.block
);

set(
"networkTPS",
State.network.tps
);

set(
"validatorCount",
State.validators.length
);

set(
"projectCount",
State.projects.length
);

set(
"daoCount",
State.projects.length
);

set(
"totalTransactions",
State.transactions.length
);

set(
"networkStatus",
State.network.status
);

set(
"proposalCount",
State.governance.proposals
);

set(
"voteCount",
State.governance.votes
);

set(
"treasuryActions",
State.governance.treasuryActions
);

set(
"treasuryBalance",
`${format(State.treasury.balance)} BX`
);

}

function renderBlocks(){

const tbody=$("#blocksTable");

if(!tbody)return;

tbody.innerHTML="";

State.blocks
.slice(0,20)
.forEach(block=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${block.height}</td>
<td>${block.hash}</td>
<td>${block.validator}</td>
<td>${block.txs}</td>
<td>${block.time}</td>
</tr>
`
);

});

}

function renderTransactions(){

const tbody=$("#transactionsTable");

if(!tbody)return;

tbody.innerHTML="";

State.transactions
.slice(0,20)
.forEach(tx=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${tx.hash}</td>
<td>${tx.from}</td>
<td>${tx.to}</td>
<td>${tx.amount}</td>
<td>${tx.fee}</td>
</tr>
`
);

});

}

function renderValidators(){

const grid=$("#validatorsGrid");

if(!grid)return;

grid.innerHTML="";

State.validators.forEach(v=>{

grid.insertAdjacentHTML(
"beforeend",
`
<div class="validator-card">

<h4>${v.name}</h4>

<p>${v.address}</p>

<span>
Stake:
${format(v.stake)} BX
</span>

</div>
`
);

});

}

function renderProjects(){

const tbody=$("#projectRegistry");

if(!tbody)return;

tbody.innerHTML="";

State.projects.forEach(project=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${project.id}</td>
<td>${project.asset}</td>
<td>${project.category}</td>
<td>${project.status}</td>
</tr>
`
);

});

}

function createDemoData(){

for(let i=1;i<=15;i++){

State.blocks.push({

height:i,

hash:
`BXB${Math.random()
.toString(36)
.substring(2,12)}`,

validator:
`bxv${i}`,

txs:
Math.floor(
Math.random()*100
),

time:
new Date()
.toLocaleTimeString()

});

}

for(let i=1;i<=20;i++){

State.transactions.push({

hash:
`TXT${Math.random()
.toString(36)
.substring(2,12)}`,

from:
`bx${i}A`,

to:
`bx${i}B`,

amount:
Math.floor(
Math.random()*1000
),

fee:
"0.001 BX"

});

}

for(let i=1;i<=5;i++){

State.validators.push({

name:
`Validator ${i}`,

address:
`bxv${i}`,

stake:
500000*i

});

}

State.projects.push({

id:"P000001",

asset:"A000001",

category:"Ecosystem",

status:"Active"

});

State.projects.push({

id:"P000002",

asset:"A000002",

category:"Game",

status:"Active"

});

State.network.block=
State.blocks.length;

State.network.tps=1500;

State.treasury.balance=
2500000;

State.governance.proposals=12;

State.governance.votes=327;

State.governance.treasuryActions=4;

}

function handleDeploy(){

const form=$("#deployForm");

if(!form)return;

form.addEventListener(
"submit",
e=>{

e.preventDefault();

const name=
$("#projectName")?.value;

const symbol=
$("#projectSymbol")?.value;

const category=
$("#projectCategory")?.value;

if(
!name||
!symbol
){
return;
}

const next=
State.projects.length+1;

State.projects.push({

id:
`P${String(next)
.padStart(6,"0")}`,

asset:
`A${String(next)
.padStart(6,"0")}`,

category,

status:"Pending"

});

renderProjects();

updateStats();

form.reset();

alert(
`Project ${name} deployed successfully`
);

}
);

}

function bindButtons(){

$("#deployBtn")
?.addEventListener(
"click",
()=>{

document
.getElementById("deployForm")
?.scrollIntoView({
behavior:"smooth"
});

}
);

$("#explorerBtn")
?.addEventListener(
"click",
()=>{

location.href=
"../bx-explorer/explorer.html";

}
);

}

function connectSocket(){

if(
!window.io
)return;

const socket=
io();

socket.on(
"chain:stats",
data=>{

Object.assign(
State.network,
data
);

updateStats();

}
);

socket.on(
"chain:block",
block=>{

State.blocks.unshift(
block
);

State.network.block++;

renderBlocks();

updateStats();

}
);

socket.on(
"chain:transaction",
tx=>{

State.transactions.unshift(
tx
);

renderTransactions();

updateStats();

}
);

}

function init(){

createDemoData();

updateStats();

renderBlocks();

renderTransactions();

renderValidators();

renderProjects();

handleDeploy();

bindButtons();

connectSocket();

console.log(
"BX Chain Ready"
);

}

return{

init,

state:State,

renderBlocks,

renderTransactions,

renderValidators,

renderProjects

};

})();

document.addEventListener(
"DOMContentLoaded",
()=>BXChain.init()
);
