"use strict";

/* ==================================
BXS NETWORK CORE APPLICATION
BX CHAIN MAIN APP ENGINE
================================== */

class BXApp {

constructor(){

this.name="BXS Network";

this.version="4.2.0";

this.network="mainnet";

this.startedAt=
Date.now();

this.modules={};

this.services={};

this.state={

online:true,

theme:"dark",

language:"en",

user:null,

wallet:null,

notifications:[],

network:{
status:"ONLINE",
block:0,
tps:0
}

};

this.events={};

this.init();

}

/* ==================================
BOOT
================================== */

init(){

this.loadStorage();

this.loadTheme();

this.loadLanguage();

this.registerCore();

this.registerEvents();

this.startHeartbeat();

this.detectNetwork();

this.detectWallet();

this.log(
"BX App Initialized"
);

}

/* ==================================
CORE MODULES
================================== */

registerCore(){

this.modules.core=true;

this.modules.wallet=true;

this.modules.chain=true;

this.modules.explorer=true;

this.modules.deploy=true;

this.modules.launchpad=true;

this.modules.dao=true;

this.modules.bridge=true;

this.modules.identity=true;

this.modules.monitoring=true;

}

/* ==================================
EVENT BUS
================================== */

on(event,callback){

if(!this.events[event]){

this.events[event]=[];

}

this.events[event]
.push(callback);

}

emit(event,data=null){

if(!this.events[event])
return;

this.events[event]
.forEach(callback=>{

try{

callback(data);

}catch(error){

console.error(error);

}

});

}

/* ==================================
DOM
================================== */

$(selector){

return document.querySelector(
selector
);

}

$all(selector){

return document.querySelectorAll(
selector
);

}

create(
tag,
className=""
){

const el=
document.createElement(tag);

if(className){

el.className=
className;

}

return el;

}

/* ==================================
THEME
================================== */

setTheme(theme){

this.state.theme=
theme;

document.documentElement
.setAttribute(
"data-theme",
theme
);

localStorage.setItem(
"bx-theme",
theme
);

}

toggleTheme(){

const next=

this.state.theme==="dark"
?
"light"
:
"dark";

this.setTheme(next);

}

loadTheme(){

const theme=

localStorage.getItem(
"bx-theme"
) || "dark";

this.setTheme(theme);

}

/* ==================================
LANGUAGE
================================== */

setLanguage(language){

this.state.language=
language;

localStorage.setItem(
"bx-language",
language
);

this.emit(
"language:change",
language
);

}

loadLanguage(){

this.state.language=

localStorage.getItem(
"bx-language"
) || "en";

}

/* ==================================
STORAGE
================================== */

save(key,value){

localStorage.setItem(
key,
JSON.stringify(value)
);

}

get(key){

try{

return JSON.parse(

localStorage.getItem(key)

);

}catch{

return null;

}

}

remove(key){

localStorage.removeItem(
key
);

}

loadStorage(){

const wallet=

this.get(
"bx-wallet"
);

if(wallet){

this.state.wallet=
wallet;

}

}

/* ==================================
NOTIFICATIONS
================================== */

notify(
message,
type="info"
){

const item={

id:
Date.now(),

message,

type,

time:
new Date()
.toISOString()

};

this.state.notifications
.unshift(item);

this.emit(
"notification",
item
);

console.log(
`[${type}]`,
message
);

}

/* ==================================
NETWORK
================================== */

detectNetwork(){

setInterval(()=>{

this.state.network.status=
navigator.onLine
?
"ONLINE"
:
"OFFLINE";

},5000);

}

async ping(){

try{

const start=
Date.now();

await fetch("/");

return {

success:true,

latency:
Date.now()-start

};

}catch{

return {

success:false

};

}

}

/* ==================================
WALLET
================================== */

detectWallet(){

const wallet=

localStorage.getItem(
"bx-wallet-address"
);

if(wallet){

this.state.wallet=
wallet;

}

}

connectWallet(address){

this.state.wallet=
address;

localStorage.setItem(
"bx-wallet-address",
address
);

this.emit(
"wallet:connect",
address
);

this.notify(
"Wallet Connected",
"success"
);

}

disconnectWallet(){

localStorage.removeItem(
"bx-wallet-address"
);

this.state.wallet=
null;

this.emit(
"wallet:disconnect"
);

}

/* ==================================
API
================================== */

async api(

endpoint,
options={}

){

try{

const response=
await fetch(
endpoint,
options
);

return await response.json();

}catch(error){

return {

success:false,

message:error.message

};

}

}

/* ==================================
UTILS
================================== */

uuid(){

return(

Date.now().toString(36)+

Math.random()
.toString(36)
.substring(2)

);

}

random(length=12){

const chars=

"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

let output="";

for(
let i=0;
i<length;
i++
){

output+=
chars.charAt(

Math.floor(
Math.random()*
chars.length
)

);

}

return output;

}

format(number){

return Number(number)
.toLocaleString();

}

short(value,size=8){

if(!value)
return "";

return (

value.substring(
0,
size
)+
"..."+
value.substring(
value.length-size
)

);

}

copy(text){

navigator.clipboard
.writeText(text);

this.notify(
"Copied",
"success"
);

}

/* ==================================
TIME
================================== */

uptime(){

const diff=

Date.now()-
this.startedAt;

return Math.floor(
diff/1000
);

}

startHeartbeat(){

setInterval(()=>{

this.emit(
"heartbeat",
{

uptime:
this.uptime(),

time:
Date.now()

}

);

},1000);

}

/* ==================================
LOGGING
================================== */

log(message){

console.log(

`[BX APP]`,
message

);

}

/* ==================================
USER
================================== */

setUser(user){

this.state.user=user;

this.save(
"bx-user",
user
);

}

getUser(){

return this.state.user;

}

/* ==================================
READY
================================== */

ready(callback){

if(

document.readyState===
"loading"

){

document
.addEventListener(
"DOMContentLoaded",
callback
);

}else{

callback();

}

}

}

/* ==================================
GLOBAL INSTANCE
================================== */

window.BX=
new BXApp();

/* ==================================
SHORTCUTS
================================== */

window.$=
selector=>
document.querySelector(
selector
);

window.$$=
selector=>
document.querySelectorAll(
selector
);

/* ==================================
START
================================== */

BX.ready(()=>{

BX.log(
"BXS Network Ready"
);

});
