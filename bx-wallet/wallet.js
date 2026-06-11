"use strict";

window.BXWallet=(function(){

const State={

wallet:{
address:"bx8f4d7a9c2b5e1f6a3d8c7b4e2f1a9d6c3b8e7f",
balance:125000,
available:100000,
staked:25000,
rewards:1250
},

staking:{
apy:12,
status:"ACTIVE",
rewards:1250
},

security:{
seed:"Secured",
twoFA:"Enabled",
device:"Trusted"
},

assets:[],
history:[],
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

function log(message){

State.logs.unshift({

time:new Date()
.toLocaleTimeString(),

message

});

renderLogs();

}

function updateWallet(){

set(
"walletAddress",
State.wallet.address
);

set(
"receiveAddress",
State.wallet.address
);

set(
"totalBalance",
`${format(
State.wallet.balance
)} BX`
);

set(
"availableBalance",
`${format(
State.wallet.available
)} BX`
);

set(
"stakedBalance",
`${format(
State.wallet.staked
)} BX`
);

set(
"walletRewards",
`${format(
State.wallet.rewards
)} BX`
);

set(
"assetCount",
State.assets.length
);

set(
"transactionCount",
State.history.length
);

set(
"stakingAmount",
`${format(
State.wallet.staked
)} BX`
);

set(
"stakingAPY",
`${State.staking.apy}%`
);

set(
"stakingRewards",
`${format(
State.staking.rewards
)} BX`
);

set(
"stakingStatus",
State.staking.status
);

set(
"seedStatus",
State.security.seed
);

set(
"twoFactorStatus",
State.security.twoFA
);

set(
"deviceStatus",
State.security.device
);

}

function renderAssets(){

const tbody=
$("#assetTable");

if(!tbody)return;

tbody.innerHTML="";

State.assets.forEach(asset=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${asset.name}</td>
<td>${asset.symbol}</td>
<td>${asset.balance}</td>
<td>${asset.value}</td>
</tr>
`
);

});

}

function renderHistory(){

const tbody=
$("#historyTable");

if(!tbody)return;

tbody.innerHTML="";

State.history.forEach(tx=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${tx.hash}</td>
<td>${tx.type}</td>
<td>${tx.amount}</td>
<td>${tx.status}</td>
<td>${tx.date}</td>
</tr>
`
);

});

}

function renderLogs(){

const box=
$("#walletLogs");

if(!box)return;

box.innerHTML="";

State.logs
.slice(0,50)
.forEach(item=>{

box.insertAdjacentHTML(
"beforeend",
`
<div class="log-item">
[${item.time}]
${item.message}
</div>
`
);

});

}

function createDemoData(){

State.assets.push({
name:"Bloxio",
symbol:"BX",
balance:"125,000",
value:"125,000 BX"
});

State.assets.push({
name:"USD Coin",
symbol:"USDC",
balance:"2,500",
value:"2,500 USDC"
});

State.assets.push({
name:"Dogecoin",
symbol:"DOGE",
balance:"10,000",
value:"10,000 DOGE"
});

for(let i=1;i<=15;i++){

State.history.push({

hash:
`TX${Math.random()
.toString(36)
.substring(2,12)}`,

type:
i%2===0
?"SEND"
:"RECEIVE",

amount:
`${100*i} BX`,

status:"CONFIRMED",

date:
new Date()
.toLocaleDateString()

});

}

log("Wallet Initialized");
log("BX Chain Connected");
log("Portfolio Loaded");

}

function copyAddress(){

navigator.clipboard
.writeText(
State.wallet.address
);

log(
"Wallet address copied"
);

}

function handleSend(){

const form=
$("#sendForm");

if(!form)return;

form.addEventListener(
"submit",
e=>{

e.preventDefault();

const address=
$("#sendAddress").value;

const amount=
Number(
$("#sendAmount").value
);

if(
!address||
!amount||
amount<=0
){
return;
}

State.wallet.available-=
amount;

State.wallet.balance-=
amount;

State.history.unshift({

hash:
`TX${Date.now()}`,

type:"SEND",

amount:
`${amount} BX`,

status:"PENDING",

date:
new Date()
.toLocaleDateString()

});

updateWallet();

renderHistory();

log(
`Sent ${amount} BX`
);

form.reset();

}
);

}

function handleStake(){

const form=
$("#stakeForm");

if(!form)return;

form.addEventListener(
"submit",
e=>{

e.preventDefault();

const amount=
Number(
$("#stakeAmountInput")
.value
);

if(
amount<=0||
amount>
State.wallet.available
){
return;
}

State.wallet.available-=
amount;

State.wallet.staked+=
amount;

State.staking.status=
"ACTIVE";

updateWallet();

log(
`${amount} BX Staked`
);

form.reset();

}
);

}

function bindEvents(){

$("#copyAddressBtn")
?.addEventListener(
"click",
copyAddress
);

$("#copyReceiveBtn")
?.addEventListener(
"click",
copyAddress
);

$("#refreshWalletBtn")
?.addEventListener(
"click",
()=>{

updateWallet();

renderAssets();

renderHistory();

log(
"Wallet refreshed"
);

}
);

$("#lockWalletBtn")
?.addEventListener(
"click",
()=>{

log(
"Wallet locked"
);

}
);

handleSend();

handleStake();

}

function connectSocket(){

if(!window.io)return;

const socket=io();

socket.on(
"wallet:update",
data=>{

Object.assign(
State.wallet,
data
);

updateWallet();

}
);

socket.on(
"wallet:transaction",
tx=>{

State.history.unshift(
tx
);

renderHistory();

updateWallet();

}
);

socket.on(
"wallet:log",
message=>{

log(message);

}
);

}

function startRealtime(){

setInterval(()=>{

if(
State.wallet.staked>0
){

State.wallet.rewards+=1;

State.staking.rewards+=1;

updateWallet();

}

},10000);

}

function init(){

createDemoData();

updateWallet();

renderAssets();

renderHistory();

renderLogs();

bindEvents();

connectSocket();

startRealtime();

console.log(
"BX Wallet Ready"
);

}

return{

init,
state:State

};

})();

document.addEventListener(
"DOMContentLoaded",
()=>BXWallet.init()
);
