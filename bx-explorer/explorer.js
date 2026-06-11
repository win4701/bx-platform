"use strict";

window.BXExplorer=(function(){

const State={

network:{
status:"ONLINE",
tps:1250,
latestBlock:0,
totalTransactions:0,
wallets:0,
contracts:0,
projects:0,
validators:0
},

treasury:{
address:"bxt0000000000000000000000000000000000000",
balance:2500000,
actions:15
},

blocks:[],
transactions:[],
wallets:[],
contracts:[],
projects:[],
assets:[],
daos:[],
validators:[],
logs:[]
};

const $=selector=>document.querySelector(selector);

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

function updateOverview(){

set(
"latestBlock",
State.network.latestBlock
);

set(
"totalTransactions",
format(
State.network.totalTransactions
)
);

set(
"walletCount",
format(
State.network.wallets
)
);

set(
"contractCount",
format(
State.network.contracts
)
);

set(
"projectCount",
format(
State.network.projects
)
);

set(
"validatorCount",
format(
State.network.validators
)
);

set(
"networkStatus",
State.network.status
);

set(
"networkTPS",
State.network.tps
);

set(
"treasuryAddress",
State.treasury.address
);

set(
"treasuryBalance",
`${format(
State.treasury.balance
)} BX`
);

set(
"treasuryActions",
State.treasury.actions
);

}

function renderBlocks(){

const tbody=
$("#blocksTable");

if(!tbody)return;

tbody.innerHTML="";

State.blocks.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.height}</td>
<td>${item.hash}</td>
<td>${item.validator}</td>
<td>${item.transactions}</td>
<td>${item.time}</td>
</tr>
`
);

});

}

function renderTransactions(){

const tbody=
$("#transactionsTable");

if(!tbody)return;

tbody.innerHTML="";

State.transactions.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.hash}</td>
<td>${item.from}</td>
<td>${item.to}</td>
<td>${item.amount}</td>
<td>${item.fee}</td>
</tr>
`
);

});

}

function renderWallets(){

const tbody=
$("#walletTable");

if(!tbody)return;

tbody.innerHTML="";

State.wallets.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.address}</td>
<td>${item.balance}</td>
<td>${item.transactions}</td>
<td>${item.status}</td>
</tr>
`
);

});

}

function renderContracts(){

const tbody=
$("#contractTable");

if(!tbody)return;

tbody.innerHTML="";

State.contracts.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.address}</td>
<td>${item.name}</td>
<td>${item.type}</td>
<td>${item.status}</td>
</tr>
`
);

});

}

function renderProjects(){

const tbody=
$("#projectTable");

if(!tbody)return;

tbody.innerHTML="";

State.projects.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.id}</td>
<td>${item.name}</td>
<td>${item.category}</td>
<td>${item.status}</td>
</tr>
`
);

});

}

function renderAssets(){

const tbody=
$("#assetTable");

if(!tbody)return;

tbody.innerHTML="";

State.assets.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.id}</td>
<td>${item.symbol}</td>
<td>${item.supply}</td>
<td>${item.owner}</td>
</tr>
`
);

});

}

function renderDaos(){

const tbody=
$("#daoTable");

if(!tbody)return;

tbody.innerHTML="";

State.daos.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.id}</td>
<td>${item.name}</td>
<td>${item.members}</td>
<td>${item.status}</td>
</tr>
`
);

});

}

function renderValidators(){

const tbody=
$("#validatorTable");

if(!tbody)return;

tbody.innerHTML="";

State.validators.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.name}</td>
<td>${item.stake}</td>
<td>${item.blocks}</td>
<td>${item.uptime}%</td>
</tr>
`
);

});

}

function renderLogs(){

const box=
$("#explorerLogs");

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

function search(){

const value=
$("#globalSearch")
?.value
?.trim()
?.toLowerCase();

if(!value)return;

addLog(
`Search: ${value}`
);

alert(
`Explorer Search: ${value}`
);

}

function bindEvents(){

$("#searchBtn")
?.addEventListener(
"click",
search
);

$("#refreshBtn")
?.addEventListener(
"click",
()=>{

location.reload();

}
);

$("#globalSearch")
?.addEventListener(
"keypress",
event=>{

if(event.key==="Enter"){

search();

}

}
);

}

function connectSocket(){

if(!window.io)return;

const socket=io();

socket.on(
"explorer:block",
block=>{

State.blocks.unshift(block);

State.network.latestBlock=
block.height;

renderBlocks();

updateOverview();

}
);

socket.on(
"explorer:transaction",
tx=>{

State.transactions.unshift(tx);

State.network.totalTransactions++;

renderTransactions();

updateOverview();

}
);

socket.on(
"explorer:log",
message=>{

addLog(message);

}
);

}

function createDemoData(){

for(let i=1;i<=15;i++){

State.blocks.push({

height:15000+i,

hash:
`BXB${Math.random()
.toString(36)
.slice(2,12)}`,

validator:
`bxv${i}`,

transactions:
Math.floor(
Math.random()*150
),

time:
new Date()
.toLocaleTimeString()

});

}

for(let i=1;i<=20;i++){

State.transactions.push({

hash:
`TX${Math.random()
.toString(36)
.slice(2,12)}`,

from:
`bx${i}A`,

to:
`bx${i}B`,

amount:
`${100*i} BX`,

fee:"0.001 BX"

});

}

for(let i=1;i<=20;i++){

State.wallets.push({

address:
`bx${Math.random()
.toString(36)
.slice(2,14)}`,

balance:
`${1000*i} BX`,

transactions:
i*5,

status:"ACTIVE"

});

}

for(let i=1;i<=10;i++){

State.contracts.push({

address:
`xb${Math.random()
.toString(36)
.slice(2,14)}`,

name:`Contract ${i}`,

type:"BX12",

status:"ACTIVE"

});

}

for(let i=1;i<=10;i++){

State.projects.push({

id:`P${i}`,

name:`Project ${i}`,

category:"Ecosystem",

status:"ACTIVE"

});

}

for(let i=1;i<=10;i++){

State.assets.push({

id:`A${i}`,

symbol:`TOK${i}`,

supply:
format(1000000*i),

owner:`bxOwner${i}`

});

}

for(let i=1;i<=5;i++){

State.daos.push({

id:`D${i}`,

name:`DAO ${i}`,

members:100*i,

status:"ACTIVE"

});

}

for(let i=1;i<=10;i++){

State.validators.push({

name:`Validator ${i}`,

stake:
format(500000*i),

blocks:
1000*i,

uptime:99.9

});

}

State.network.latestBlock=15015;
State.network.totalTransactions=250000;
State.network.wallets=50000;
State.network.contracts=1200;
State.network.projects=400;
State.network.validators=100;

addLog("BX Explorer Started");
addLog("Connected To BX Chain");
addLog("Registry Loaded");

}

function init(){

createDemoData();

updateOverview();

renderBlocks();
renderTransactions();
renderWallets();
renderContracts();
renderProjects();
renderAssets();
renderDaos();
renderValidators();
renderLogs();

bindEvents();

connectSocket();

console.log(
"BX Explorer Ready"
);

}

return{

init,
state:State

};

})();

document.addEventListener(
"DOMContentLoaded",
()=>BXExplorer.init()
);
