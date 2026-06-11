"use strict";

window.BXValidator=(function(){

const State={

validator:{
name:"BX Validator",
address:"bxv0000000000000000000000000000000000000",
status:"ONLINE",
version:"1.0.0",
rank:1,
uptime:99.98,
commission:5
},

staking:{
selfStake:500000,
delegatedStake:2500000,
totalStake:3000000
},

rewards:{
daily:125,
weekly:875,
monthly:3750,
claimable:420
},

monitoring:{
cpu:22,
memory:37,
disk:18,
latency:14,
peers:48,
sync:100
},

network:{
blocksProduced:12548
},

delegators:[],
blocks:[],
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

function updateOverview(){

set(
"validatorStatus",
State.validator.status
);

set(
"validatorRank",
`#${State.validator.rank}`
);

set(
"blocksProduced",
format(
State.network.blocksProduced
)
);

set(
"totalStake",
`${format(
State.staking.totalStake
)} BX`
);

set(
"delegatorCount",
State.delegators.length
);

set(
"validatorRewards",
`${format(
State.rewards.claimable
)} BX`
);

set(
"validatorUptime",
`${State.validator.uptime}%`
);

set(
"validatorCommission",
`${State.validator.commission}%`
);

set(
"validatorName",
State.validator.name
);

set(
"validatorAddress",
State.validator.address
);

set(
"validatorVersion",
State.validator.version
);

set(
"validatorNetworkStatus",
State.validator.status
);

set(
"selfStake",
`${format(
State.staking.selfStake
)} BX`
);

set(
"delegatedStake",
`${format(
State.staking.delegatedStake
)} BX`
);

set(
"stakeAmount",
`${format(
State.staking.totalStake
)} BX`
);

set(
"dailyRewards",
`${format(
State.rewards.daily
)} BX`
);

set(
"weeklyRewards",
`${format(
State.rewards.weekly
)} BX`
);

set(
"monthlyRewards",
`${format(
State.rewards.monthly
)} BX`
);

set(
"claimableRewards",
`${format(
State.rewards.claimable
)} BX`
);

set(
"cpuUsage",
`${State.monitoring.cpu}%`
);

set(
"memoryUsage",
`${State.monitoring.memory}%`
);

set(
"diskUsage",
`${State.monitoring.disk}%`
);

set(
"validatorLatency",
`${State.monitoring.latency}ms`
);

set(
"peerCount",
State.monitoring.peers
);

set(
"syncProgress",
`${State.monitoring.sync}%`
);

}

function renderBlocks(){

const tbody=
$("#validatorBlocks");

if(!tbody)return;

tbody.innerHTML="";

State.blocks.forEach(block=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${block.height}</td>
<td>${block.hash}</td>
<td>${block.transactions}</td>
<td>${block.reward} BX</td>
<td>${block.time}</td>
</tr>
`
);

});

}

function renderDelegators(){

const tbody=
$("#delegatorsTable");

if(!tbody)return;

tbody.innerHTML="";

State.delegators.forEach(user=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${user.wallet}</td>
<td>${user.stake} BX</td>
<td>${user.rewards} BX</td>
<td>${user.status}</td>
</tr>
`
);

});

}

function renderLogs(){

const container=
$("#validatorLogs");

if(!container)return;

container.innerHTML="";

State.logs
.slice(0,100)
.forEach(log=>{

container.insertAdjacentHTML(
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

function addLog(message){

State.logs.unshift({

time:
new Date()
.toLocaleTimeString(),

message

});

renderLogs();

}

function createDemoData(){

for(let i=1;i<=15;i++){

State.blocks.push({

height:
10000+i,

hash:
`BXB${Math.random()
.toString(36)
.slice(2,12)}`,

transactions:
Math.floor(
Math.random()*120
),

reward:
(
Math.random()*4
).toFixed(2),

time:
new Date()
.toLocaleTimeString()

});

}

for(let i=1;i<=20;i++){

State.delegators.push({

wallet:
`bx${i}A9K${i}P2X`,

stake:
format(
1000*i
),

rewards:
format(
50*i
),

status:"ACTIVE"

});

}

addLog(
"Validator initialized"
);

addLog(
"Connected to BX Network"
);

addLog(
"Synchronization completed"
);

}

function startValidator(){

State.validator.status=
"ONLINE";

updateOverview();

addLog(
"Validator started"
);

}

function stopValidator(){

State.validator.status=
"OFFLINE";

updateOverview();

addLog(
"Validator stopped"
);

}

function restartValidator(){

addLog(
"Validator restarting..."
);

setTimeout(()=>{

State.validator.status=
"ONLINE";

updateOverview();

addLog(
"Validator restarted"
);

},1000);

}

function claimRewards(){

addLog(
`Claimed ${State.rewards.claimable} BX`
);

State.rewards.claimable=0;

updateOverview();

}

function bindEvents(){

$("#startValidatorBtn")
?.addEventListener(
"click",
startValidator
);

$("#stopValidatorBtn")
?.addEventListener(
"click",
stopValidator
);

$("#restartValidatorBtn")
?.addEventListener(
"click",
restartValidator
);

$("#claimRewardsBtn")
?.addEventListener(
"click",
claimRewards
);

$("#stakeBtn")
?.addEventListener(
"click",
()=>{

addLog(
"Opening staking module"
);

}
);

}

function connectSocket(){

if(!window.io)return;

const socket=io();

socket.on(
"validator:update",
data=>{

Object.assign(
State.validator,
data
);

updateOverview();

}
);

socket.on(
"validator:block",
block=>{

State.blocks.unshift(
block
);

State.network.blocksProduced++;

renderBlocks();

updateOverview();

}
);

socket.on(
"validator:delegator",
delegator=>{

State.delegators.unshift(
delegator
);

renderDelegators();

updateOverview();

}
);

socket.on(
"validator:log",
message=>{

addLog(
message
);

}
);

}

function startMonitoring(){

setInterval(()=>{

if(
State.validator.status!=="ONLINE"
)return;

State.monitoring.cpu=
20+
Math.floor(
Math.random()*20
);

State.monitoring.memory=
30+
Math.floor(
Math.random()*25
);

State.monitoring.latency=
10+
Math.floor(
Math.random()*20
);

updateOverview();

},5000);

}

function init(){

createDemoData();

updateOverview();

renderBlocks();

renderDelegators();

renderLogs();

bindEvents();

connectSocket();

startMonitoring();

console.log(
"BX Validator Ready"
);

}

return{

init,
state:State

};

})();

document.addEventListener(
"DOMContentLoaded",
()=>BXValidator.init()
);
