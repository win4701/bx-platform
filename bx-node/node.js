"use strict";

window.BXNode=(function(){

const State={

node:{
status:"OFFLINE",
version:"1.0.0",
network:"BX Chain",
chainId:"BX-MAINNET",
protocol:"BXP2P",
consensus:"BX-POS",
blockHeight:0,
tps:0,
latency:0,
sync:0,
uptime:"0h"
},

rpc:{
endpoint:"http://localhost:8545",
ws:"ws://localhost:8546",
requests:0,
errors:0
},

mempool:{
pending:0,
queued:0,
rejected:0,
size:"0 MB"
},

system:{
cpu:0,
memory:0,
disk:0
},

peers:[],
validators:[],
blocks:[],
logs:[]
};

const $=s=>document.querySelector(s);

function set(id,value){

const el=document.getElementById(id);

if(el)el.textContent=value;

}

function log(message){

State.logs.unshift({

time:new Date().toLocaleTimeString(),
message

});

renderLogs();

}

function updateOverview(){

set(
"nodeStatus",
State.node.status
);

set(
"nodeVersion",
State.node.version
);

set(
"nodeBlockHeight",
State.node.blockHeight
);

set(
"peerCount",
State.peers.length
);

set(
"syncProgress",
`${State.node.sync}%`
);

set(
"nodeTPS",
State.node.tps
);

set(
"networkLatency",
`${State.node.latency}ms`
);

set(
"pendingTransactions",
State.mempool.pending
);

set(
"networkStatus",
State.node.status
);

set(
"rpcAddress",
State.rpc.endpoint
);

set(
"wsAddress",
State.rpc.ws
);

set(
"rpcRequests",
State.rpc.requests
);

set(
"rpcErrors",
State.rpc.errors
);

set(
"pendingTx",
State.mempool.pending
);

set(
"queuedTx",
State.mempool.queued
);

set(
"rejectedTx",
State.mempool.rejected
);

set(
"mempoolSize",
State.mempool.size
);

set(
"cpuUsage",
`${State.system.cpu}%`
);

set(
"memoryUsage",
`${State.system.memory}%`
);

set(
"diskUsage",
`${State.system.disk}%`
);

set(
"uptime",
State.node.uptime
);

const bar=$("#syncBar");

if(bar){

bar.style.width=
`${State.node.sync}%`;

}

const label=$("#syncLabel");

if(label){

label.textContent=
`Synchronization ${State.node.sync}%`;

}

const counter=$("#peerCounter");

if(counter){

counter.textContent=
`${State.peers.length} Peers`;

}

}

function renderPeers(){

const tbody=
$("#peerTable");

if(!tbody)return;

tbody.innerHTML="";

State.peers.forEach(peer=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${peer.id}</td>
<td>${peer.address}</td>
<td>${peer.region}</td>
<td>${peer.latency}ms</td>
<td>${peer.status}</td>
</tr>
`
);

});

}

function renderBlocks(){

const tbody=
$("#blockTable");

if(!tbody)return;

tbody.innerHTML="";

State.blocks.forEach(block=>{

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

function renderValidators(){

const grid=
$("#validatorGrid");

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
${v.stake} BX
</span>

</div>
`
);

});

}

function renderLogs(){

const box=
$("#nodeLogs");

if(!box)return;

box.innerHTML="";

State.logs
.slice(0,50)
.forEach(logItem=>{

box.insertAdjacentHTML(
"beforeend",
`
<div class="log-item">

[${logItem.time}]

${logItem.message}

</div>
`
);

});

}

function createDemoData(){

for(let i=1;i<=10;i++){

State.peers.push({

id:i,

address:
`bx-peer-${i}`,

region:
[
"US",
"EU",
"ASIA"
][i%3],

latency:
20+i,

status:"ONLINE"

});

}

for(let i=1;i<=10;i++){

State.validators.push({

name:
`Validator ${i}`,

address:
`bxv${i}`,

stake:
100000*i

});

}

for(let i=1;i<=15;i++){

State.blocks.push({

height:i,

hash:
`BXB${Math.random()
.toString(36)
.substring(2,12)}`,

validator:
`bxv${i%5}`,

txs:
Math.floor(
Math.random()*150
),

time:
new Date()
.toLocaleTimeString()

});

}

State.node.status="ONLINE";
State.node.blockHeight=15420;
State.node.tps=1200;
State.node.latency=23;
State.node.sync=100;
State.node.uptime="7d 12h";

State.rpc.requests=1420;
State.rpc.errors=2;

State.mempool.pending=8;
State.mempool.queued=4;
State.mempool.rejected=1;
State.mempool.size="2.4 MB";

State.system.cpu=35;
State.system.memory=42;
State.system.disk=28;

log("BX Node Started");
log("Connected To BX Network");
log("Synchronization Completed");

}

function startNode(){

State.node.status="ONLINE";

updateOverview();

log("Node Started");

}

function stopNode(){

State.node.status="OFFLINE";

updateOverview();

log("Node Stopped");

}

function restartNode(){

log("Restarting Node");

setTimeout(()=>{

State.node.status="ONLINE";

updateOverview();

log("Node Restarted");

},1000);

}

function bindButtons(){

$("#startNodeBtn")
?.addEventListener(
"click",
startNode
);

$("#stopNodeBtn")
?.addEventListener(
"click",
stopNode
);

$("#restartNodeBtn")
?.addEventListener(
"click",
restartNode
);

$("#connectNodeBtn")
?.addEventListener(
"click",
()=>{

State.node.status="ONLINE";

updateOverview();

log("Network Connected");

}
);

$("#openExplorerBtn")
?.addEventListener(
"click",
()=>{

window.location.href=
"../bx-explorer/explorer.html";

}
);

}

function connectSocket(){

if(!window.io)return;

const socket=io();

socket.on(
"node:update",
data=>{

Object.assign(
State.node,
data
);

updateOverview();

}
);

socket.on(
"node:block",
block=>{

State.blocks.unshift(
block
);

State.node.blockHeight++;

renderBlocks();

updateOverview();

}
);

socket.on(
"node:peer",
peer=>{

State.peers.unshift(
peer
);

renderPeers();

updateOverview();

}
);

socket.on(
"node:log",
message=>{

log(message);

}
);

}

function startMonitoring(){

setInterval(()=>{

if(
State.node.status!=="ONLINE"
)return;

State.rpc.requests+=
Math.floor(
Math.random()*5
);

State.node.tps=
1000+
Math.floor(
Math.random()*500
);

updateOverview();

},5000);

}

function init(){

createDemoData();

updateOverview();

renderPeers();

renderBlocks();

renderValidators();

renderLogs();

bindButtons();

connectSocket();

startMonitoring();

console.log(
"BX Node Ready"
);

}

return{

init,
state:State

};

})();

document.addEventListener(
"DOMContentLoaded",
()=>BXNode.init()
);
