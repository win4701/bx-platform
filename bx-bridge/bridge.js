"use strict";

class BXBridge {

constructor(){

this.state={

network:"mainnet",

stats:{
tvl:350000000,
volume24h:25000000,
transfers:1250000,
chains:8,
assets:48,
validators:64,
successRate:99.98,
fee:0.15
},

chains:[
"BX Chain",
"Ethereum",
"BNB Chain",
"Polygon",
"Arbitrum",
"Optimism",
"Avalanche",
"Solana"
],

routes:[],
validators:[],
assets:[],
liquidity:[],
history:[],
logs:[]

};

this.socket=null;

this.init();

}

init(){

this.cacheDom();

this.generateData();

this.bindEvents();

this.render();

this.startRealtime();

this.connectSocket();

this.log(
"BX Bridge Initialized"
);

}

cacheDom(){

this.dom={

form:
document.getElementById(
"bridgeForm"
),

amount:
document.getElementById(
"bridgeAmount"
),

source:
document.getElementById(
"sourceChain"
),

destination:
document.getElementById(
"destinationChain"
)

};

}

bindEvents(){

this.dom.form?.addEventListener(
"submit",
e=>this.bridgeTransfer(e)
);

this.dom.amount?.addEventListener(
"input",
()=>this.calculateEstimate()
);

document
.getElementById(
"refreshBridgeBtn"
)
?.addEventListener(
"click",
()=>this.render()
);

document
.getElementById(
"connectWalletBtn"
)
?.addEventListener(
"click",
()=>{

this.log(
"Wallet Connected"
);

}
);

}

generateData(){

for(let i=1;i<=12;i++){

this.state.routes.push({

route:
`BX ↔ Chain ${i}`,

asset:"BX",

fee:"0.15 BX",

time:"30s",

status:"ACTIVE"

});

}

for(let i=1;i<=20;i++){

this.state.validators.push({

name:
`Validator-${i}`,

stake:
this.number(
i*1000000
),

uptime:"99.99%",

status:"ONLINE"

});

}

for(let i=1;i<=20;i++){

this.state.assets.push({

symbol:
`TOKEN${i}`,

chain:
this.state.chains[
i%
this.state.chains.length
],

liquidity:
this.number(
i*500000
),

status:"ACTIVE"

});

}

for(let i=1;i<=10;i++){

this.state.liquidity.push({

pool:
`BX Pool ${i}`,

liquidity:
this.number(
i*10000000
),

apr:
`${8+i}%`,

status:"ACTIVE"

});

}

for(let i=1;i<=25;i++){

this.state.history.push({

hash:
this.hash(),

route:
"BX → ETH",

amount:
`${i*100} BX`,

fee:"0.15 BX",

status:"COMPLETED",

time:
new Date()
.toLocaleString()

});

}

}

render(){

this.renderStats();

this.renderRoutes();

this.renderValidators();

this.renderAssets();

this.renderLiquidity();

this.renderHistory();

this.renderLogs();

}

renderStats(){

this.set(
"bridgeTVL",
`${this.number(
this.state.stats.tvl
)} BX`
);

this.set(
"dailyVolume",
`${this.number(
this.state.stats.volume24h
)} BX`
);

this.set(
"transferCount",
this.number(
this.state.stats.transfers
)
);

this.set(
"supportedChains",
this.state.stats.chains
);

this.set(
"assetCount",
this.state.stats.assets
);

this.set(
"validatorCount",
this.state.stats.validators
);

this.set(
"successRate",
`${this.state.stats.successRate}%`
);

this.set(
"averageFee",
`${this.state.stats.fee} BX`
);

this.set(
"bridgeStatus",
"ONLINE"
);

this.set(
"analyticsTVL",
`${this.number(
this.state.stats.tvl
)} BX`
);

this.set(
"analyticsVolume",
`${this.number(
this.state.stats.volume24h
)} BX`
);

this.set(
"completedTransfers",
this.number(
this.state.history.length
)
);

this.set(
"pendingTransfers",
12
);

this.set(
"failedTransfers",
3
);

}

renderRoutes(){

const tbody=
document.getElementById(
"routesTable"
);

if(!tbody)return;

tbody.innerHTML=
this.state.routes.map(
r=>`
<tr>
<td>${r.route}</td>
<td>${r.asset}</td>
<td>${r.fee}</td>
<td>${r.time}</td>
<td>${r.status}</td>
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
v=>`
<tr>
<td>${v.name}</td>
<td>${v.stake}</td>
<td>${v.uptime}</td>
<td>${v.status}</td>
</tr>
`
).join("");

}

renderAssets(){

const tbody=
document.getElementById(
"assetsTable"
);

if(!tbody)return;

tbody.innerHTML=
this.state.assets.map(
a=>`
<tr>
<td>${a.symbol}</td>
<td>${a.chain}</td>
<td>${a.liquidity}</td>
<td>${a.status}</td>
</tr>
`
).join("");

}

renderLiquidity(){

const tbody=
document.getElementById(
"liquidityTable"
);

if(!tbody)return;

tbody.innerHTML=
this.state.liquidity.map(
p=>`
<tr>
<td>${p.pool}</td>
<td>${p.liquidity}</td>
<td>${p.apr}</td>
<td>${p.status}</td>
</tr>
`
).join("");

}

renderHistory(){

const tbody=
document.getElementById(
"historyTable"
);

if(!tbody)return;

tbody.innerHTML=
this.state.history.slice(0,50).map(
h=>`
<tr>
<td>${h.hash}</td>
<td>${h.route}</td>
<td>${h.amount}</td>
<td>${h.fee}</td>
<td>${h.status}</td>
<td>${h.time}</td>
</tr>
`
).join("");

}

renderLogs(){

const box=
document.getElementById(
"bridgeLogs"
);

if(!box)return;

box.innerHTML=
this.state.logs.slice(0,50).map(
l=>`
<div class="log-item">
[${l.time}] ${l.message}
</div>
`
).join("");

}

bridgeTransfer(event){

event.preventDefault();

const source=
document.getElementById(
"sourceChain"
).value;

const destination=
document.getElementById(
"destinationChain"
).value;

const asset=
document.getElementById(
"assetSelect"
).value;

const amount=
Number(
document.getElementById(
"bridgeAmount"
).value
);

if(
!amount||
amount<=0
)return;

const tx={

hash:this.hash(),

route:
`${source} → ${destination}`,

amount:
`${amount} ${asset}`,

fee:
`${(
amount*0.0015
).toFixed(4)} ${asset}`,

status:"PENDING",

time:
new Date()
.toLocaleString()

};

this.state.history.unshift(
tx
);

this.state.stats.transfers++;

this.renderHistory();

this.renderStats();

this.log(
`${asset} Bridged`
);

event.target.reset();

}

calculateEstimate(){

const amount=
Number(
document.getElementById(
"bridgeAmount"
)?.value||0
);

const fee=
amount*0.0015;

const received=
amount-fee;

this.set(
"estimatedFee",
`${fee.toFixed(4)} BX`
);

this.set(
"estimatedReceive",
`${received.toFixed(4)} BX`
);

}

connectSocket(){

if(
typeof io==="undefined"
)return;

this.socket=io();

this.socket.on(
"bridge:update",
data=>{

Object.assign(
this.state.stats,
data
);

this.renderStats();

}
);

this.socket.on(
"bridge:transfer",
tx=>{

this.state.history.unshift(
tx
);

this.renderHistory();

}
);

}

startRealtime(){

setInterval(()=>{

this.state.stats.volume24h+=
Math.floor(
Math.random()*10000
);

this.renderStats();

},10000);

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

hash(){

return "BRX"+
Math.random()
.toString(36)
.substring(2,14)
.toUpperCase();

}

number(value){

return Number(value)
.toLocaleString();

}

}

window.addEventListener(
"DOMContentLoaded",
()=>{

window.bridge=
new BXBridge();

}
);
