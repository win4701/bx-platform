"use strict";

class BXMonitoring {

constructor(){

this.state={

stats:{
nodes:128,
validators:64,
blocks:24891542,
transactions:845219541,
bridges:24,
requests:148952154,
tps:4200,
uptime:"99.99%",
health:100,
alerts:2
},

nodes:[],
validators:[],
services:[],
security:[],
logs:[]
};

this.socket=null;

this.init();

}

/* ==========================
INIT
========================== */

init(){

this.generateData();

this.bindEvents();

this.render();

this.connectSocket();

this.startRealtime();

this.log(
"BX Monitoring Started"
);

}

/* ==========================
EVENTS
========================== */

bindEvents(){

document
.getElementById(
"refreshMonitoringBtn"
)
?.addEventListener(
"click",
()=>{

this.render();

this.log(
"Dashboard Refreshed"
);

}
);

document
.getElementById(
"exportReportBtn"
)
?.addEventListener(
"click",
()=>{

this.exportReport();

}
);

}

/* ==========================
DEMO DATA
========================== */

generateData(){

for(let i=1;i<=20;i++){

this.state.nodes.push({

name:
`Node-${i}`,

region:[
"USA",
"Germany",
"France",
"Japan",
"Singapore",
"Brazil"
][i%6],

latency:
`${10+i} ms`,

blocks:
this.number(
100000+i*5000
),

status:"ONLINE"

});

}

for(let i=1;i<=15;i++){

this.state.validators.push({

name:
`Validator-${i}`,

stake:
`${this.number(
i*5000000
)} BX`,

uptime:"99.99%",

performance:
`${97+i%3}%`,

status:"ACTIVE"

});

}

const services=[

"API Gateway",
"Explorer",
"Bridge",
"Wallet",
"Launchpad",
"DAO",
"Identity",
"Monitoring",
"RPC",
"WebSocket"

];

services.forEach(service=>{

this.state.services.push({

name:service,

uptime:"99.99%",

latency:
`${5+Math.floor(
Math.random()*15
)} ms`,

status:"ONLINE"

});

});

const security=[

"Firewall",
"DDoS Protection",
"Validator Shield",
"API Security",
"Bridge Security",
"Identity Protection"

];

security.forEach(item=>{

this.state.security.push({

service:item,

status:"ACTIVE",

threats:0,

updated:
new Date()
.toLocaleTimeString()

});

});

}

/* ==========================
RENDER
========================== */

render(){

this.renderStats();

this.renderNodes();

this.renderValidators();

this.renderSecurity();

this.renderServices();

this.renderLogs();

}

renderStats(){

this.set(
"networkHealth",
`${this.state.stats.health}%`
);

this.set(
"activeNodes",
this.state.stats.nodes
);

this.set(
"networkTPS",
this.number(
this.state.stats.tps
)
);

this.set(
"nodeCount",
this.state.stats.nodes
);

this.set(
"validatorCount",
this.state.stats.validators
);

this.set(
"blockCount",
this.number(
this.state.stats.blocks
)
);

this.set(
"transactionCount",
this.number(
this.state.stats.transactions
)
);

this.set(
"bridgeCount",
this.state.stats.bridges
);

this.set(
"monitoringStatus",
"ONLINE"
);

this.set(
"requestCount",
this.number(
this.state.stats.requests
)
);

this.set(
"averageTPS",
this.number(
this.state.stats.tps
)
);

this.set(
"uptimeValue",
this.state.stats.uptime
);

this.set(
"alertCount",
this.state.stats.alerts
);

this.set(
"healthyServices",
this.state.services.length
);

this.set(
"finalityTime",
"1.2s"
);

this.set(
"blockTime",
"0.8s"
);

this.set(
"memoryUsage",
"42%"
);

this.set(
"cpuUsage",
"27%"
);

}

renderNodes(){

const tbody=
document.getElementById(
"nodesTable"
);

if(!tbody)return;

tbody.innerHTML=
this.state.nodes.map(
node=>`
<tr>
<td>${node.name}</td>
<td>${node.region}</td>
<td>${node.latency}</td>
<td>${node.blocks}</td>
<td>${node.status}</td>
</tr>
`
).join("");

}

renderValidators(){

const tbody=
document.getElementById(
"validatorsTable"
);

if(!tbody)return;

tbody.innerHTML=
this.state.validators.map(
validator=>`
<tr>
<td>${validator.name}</td>
<td>${validator.stake}</td>
<td>${validator.uptime}</td>
<td>${validator.performance}</td>
<td>${validator.status}</td>
</tr>
`
).join("");

}

renderSecurity(){

const tbody=
document.getElementById(
"securityTable"
);

if(!tbody)return;

tbody.innerHTML=
this.state.security.map(
item=>`
<tr>
<td>${item.service}</td>
<td>${item.status}</td>
<td>${item.threats}</td>
<td>${item.updated}</td>
</tr>
`
).join("");

}

renderServices(){

const tbody=
document.getElementById(
"servicesTable"
);

if(!tbody)return;

tbody.innerHTML=
this.state.services.map(
service=>`
<tr>
<td>${service.name}</td>
<td>${service.uptime}</td>
<td>${service.latency}</td>
<td>${service.status}</td>
</tr>
`
).join("");

}

renderLogs(){

const container=
document.getElementById(
"monitoringLogs"
);

if(!container)return;

container.innerHTML=
this.state.logs
.slice(0,50)
.map(
log=>`
<div class="log-item">
[${log.time}]
${log.message}
</div>
`
).join("");

}

/* ==========================
REALTIME
========================== */

startRealtime(){

setInterval(()=>{

this.state.stats.blocks+=
Math.floor(
Math.random()*20
);

this.state.stats.transactions+=
Math.floor(
Math.random()*500
);

this.state.stats.requests+=
Math.floor(
Math.random()*1000
);

this.state.stats.tps=
4000+
Math.floor(
Math.random()*500
);

this.renderStats();

},5000);

}

/* ==========================
SOCKET
========================== */

connectSocket(){

if(
typeof io==="undefined"
)return;

this.socket=io();

this.socket.on(
"monitor:update",
data=>{

Object.assign(
this.state.stats,
data
);

this.renderStats();

}
);

this.socket.on(
"monitor:log",
message=>{

this.log(message);

}
);

}

/* ==========================
UTILS
========================== */

exportReport(){

const report={

date:
new Date()
.toISOString(),

stats:
this.state.stats

};

console.log(report);

this.log(
"Monitoring Report Exported"
);

}

log(message){

this.state.logs.unshift({

time:
new Date()
.toLocaleTimeString(),

message

});

this.renderLogs();

}

set(id,value){

const el=
document.getElementById(id);

if(el){

el.textContent=value;

}

}

number(value){

return Number(value)
.toLocaleString();

}

}

/* ==========================
BOOT
========================== */

window.addEventListener(
"DOMContentLoaded",
()=>{

window.monitoring=
new BXMonitoring();

}
);
