"use strict";

/* ==========================================
BXS NETWORK GLOBAL STATE MANAGER
BX CHAIN • WALLET • DAO • BRIDGE
========================================== */

class BXState {

constructor(){

this.version="4.2.0";

this.subscribers={};

this.state={

app:{
name:"BXS Network",
version:"4.2.0",
network:"mainnet",
status:"ONLINE",
startedAt:Date.now()
},

user:{
id:null,
username:null,
email:null,
role:"guest",
verified:false
},

wallet:{
connected:false,
address:null,
balance:0,
tokens:[],
nfts:[]
},

chain:{
height:0,
tps:0,
validators:0,
blockTime:0,
status:"ONLINE"
},

bridge:{
tvl:0,
volume24h:0,
routes:[]
},

dao:{
proposals:0,
votes:0,
treasury:0
},

launchpad:{
projects:0,
raised:0
},

identity:{
domains:0,
verified:0
},

monitoring:{
nodes:0,
alerts:0,
health:100
},

settings:{
theme:"dark",
language:"en",
currency:"BX"
},

notifications:[],

cache:{}

};

this.load();

}

/* ==========================
GETTERS
========================== */

get(key){

if(!key){
return this.state;
}

const keys=key.split(".");

let value=this.state;

for(const item of keys){

if(value[item]===undefined){

return null;

}

value=value[item];

}

return value;

}

/* ==========================
SETTERS
========================== */

set(path,value){

const keys=path.split(".");

let current=this.state;

while(keys.length>1){

const key=keys.shift();

if(!current[key]){

current[key]={};

}

current=current[key];

}

current[keys[0]]=value;

this.save();

this.emit(path,value);

return value;

}

/* ==========================
UPDATE OBJECT
========================== */

update(path,data){

const current=
this.get(path);

if(
typeof current==="object" &&
current!==null
){

Object.assign(
current,
data
);

this.save();

this.emit(
path,
current
);

}

}

/* ==========================
SUBSCRIBE
========================== */

subscribe(path,callback){

if(
!this.subscribers[path]
){

this.subscribers[path]=[];

}

this.subscribers[path]
.push(callback);

}

/* ==========================
UNSUBSCRIBE
========================== */

unsubscribe(path,callback){

if(
!this.subscribers[path]
)return;

this.subscribers[path]=
this.subscribers[path]
.filter(
fn=>fn!==callback
);

}

/* ==========================
EMIT
========================== */

emit(path,data){

if(
!this.subscribers[path]
)return;

this.subscribers[path]
.forEach(callback=>{

try{

callback(data);

}catch(error){

console.error(error);

}

});

}

/* ==========================
NOTIFICATIONS
========================== */

notify(
message,
type="info"
){

const item={

id:Date.now(),

message,

type,

createdAt:
new Date()
.toISOString()

};

this.state.notifications
.unshift(item);

this.emit(
"notifications",
item
);

this.save();

}

removeNotification(id){

this.state.notifications=

this.state.notifications
.filter(
n=>n.id!==id
);

this.save();

}

/* ==========================
CACHE
========================== */

cache(key,data){

this.state.cache[key]={

data,

timestamp:
Date.now()

};

this.save();

}

cached(key){

return this.state.cache[key]
|| null;

}

clearCache(){

this.state.cache={};

this.save();

}

/* ==========================
WALLET
========================== */

connectWallet(address){

this.set(
"wallet.connected",
true
);

this.set(
"wallet.address",
address
);

}

disconnectWallet(){

this.set(
"wallet.connected",
false
);

this.set(
"wallet.address",
null
);

}

setBalance(balance){

this.set(
"wallet.balance",
balance
);

}

/* ==========================
CHAIN
========================== */

updateChain(data){

this.update(
"chain",
data
);

}

/* ==========================
DAO
========================== */

updateDAO(data){

this.update(
"dao",
data
);

}

/* ==========================
BRIDGE
========================== */

updateBridge(data){

this.update(
"bridge",
data
);

}

/* ==========================
MONITORING
========================== */

updateMonitoring(data){

this.update(
"monitoring",
data
);

}

/* ==========================
SETTINGS
========================== */

setTheme(theme){

this.set(
"settings.theme",
theme
);

document.documentElement
.setAttribute(
"data-theme",
theme
);

}

setLanguage(language){

this.set(
"settings.language",
language
);

}

/* ==========================
LOCAL STORAGE
========================== */

save(){

try{

localStorage.setItem(

"bx-state",

JSON.stringify(
this.state
)

);

}catch(error){

console.error(
"State Save Error",
error
);

}

}

load(){

try{

const data=

localStorage.getItem(
"bx-state"
);

if(data){

this.state=

JSON.parse(data);

}

}catch(error){

console.error(
"State Load Error",
error
);

}

}

/* ==========================
RESET
========================== */

reset(){

localStorage.removeItem(
"bx-state"
);

location.reload();

}

/* ==========================
EXPORT
========================== */

export(){

return JSON.stringify(
this.state,
null,
2
);

}

/* ==========================
IMPORT
========================== */

import(data){

try{

this.state=
JSON.parse(data);

this.save();

return true;

}catch{

return false;

}

}

/* ==========================
UPTIME
========================== */

uptime(){

return Math.floor(

(
Date.now()-
this.state.app.startedAt
)/1000

);

}

/* ==========================
DEBUG
========================== */

debug(){

console.table(
this.state
);

return this.state;

}

}

/* ==========================================
GLOBAL INSTANCE
========================================== */

window.BXState=
new BXState();

/* ==========================================
SHORTCUTS
========================================== */

window.$state=
window.BXState;

window.state=
path=>
BXState.get(path);

/* ==========================================
AUTO WATCHERS
========================================== */

BXState.subscribe(
"settings.theme",
theme=>{

document.documentElement
.setAttribute(
"data-theme",
theme
);

}
);

BXState.subscribe(
"wallet.address",
address=>{

console.log(
"Wallet:",
address
);

}
);

console.log(
"BX State Manager Ready"
);
