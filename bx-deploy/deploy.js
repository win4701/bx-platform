"use strict";

window.BXDeploy=(function(){

const State={

stats:{
deployments:12,
projects:12,
tokens:12,
contracts:12,
daos:12,
status:"READY"
},

deployments:[],

project:{
name:"",
symbol:"",
category:"Ecosystem",
description:"",
website:"",
telegram:"",
twitter:"",
youtube:"",
logo:null
},

logs:[]
};

const $=selector=>document.querySelector(selector);

function set(id,value){

const el=document.getElementById(id);

if(el){
el.textContent=value;
}

}

function generateAddress(prefix){

const chars=
"abcdefghijklmnopqrstuvwxyz0123456789";

let address=prefix;

for(let i=0;i<40;i++){

address+=
chars[
Math.floor(
Math.random()*chars.length
)
];

}

return address;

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
"deployCount",
State.stats.deployments
);

set(
"projectCount",
State.stats.projects
);

set(
"tokenCount",
State.stats.tokens
);

set(
"daoCount",
State.stats.daos
);

set(
"contractCount",
State.stats.contracts
);

set(
"deployStatus",
State.stats.status
);

const contract=
$("#contractAddress");

if(contract){

contract.textContent=
generateAddress("xb");

}

}

function renderDeployments(){

const tbody=
$("#deploymentsTable");

if(!tbody)return;

tbody.innerHTML="";

State.deployments.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.id}</td>
<td>${item.project}</td>
<td>${item.category}</td>
<td>${item.status}</td>
<td>${item.date}</td>
</tr>
`
);

});

}

function renderLogs(){

const box=
$("#deployLogs");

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

function collectProjectData(){

State.project.name=
$("#projectName")?.value||"";

State.project.symbol=
$("#projectSymbol")?.value||"";

State.project.category=
$("#projectCategory")?.value||"";

State.project.description=
$("#projectDescription")?.value||"";

State.project.website=
$("#website")?.value||"";

State.project.telegram=
$("#telegram")?.value||"";

State.project.twitter=
$("#twitter")?.value||"";

State.project.youtube=
$("#youtube")?.value||"";

}

function validateDeployment(){

if(
!State.project.name||
!State.project.symbol
){

alert(
"Project Name & Symbol Required"
);

return false;

}

return true;

}

function createDeployment(){

collectProjectData();

if(
!validateDeployment()
)return;

const deployment={

id:
`DEP-${Date.now()}`,

project:
State.project.name,

category:
State.project.category,

status:"DEPLOYED",

date:
new Date()
.toLocaleDateString(),

token:
generateAddress("bx"),

contract:
generateAddress("xb"),

dao:
generateAddress("bxd"),

treasury:
generateAddress("bxt")

};

State.deployments.unshift(
deployment
);

State.stats.deployments++;
State.stats.projects++;
State.stats.tokens++;
State.stats.contracts++;
State.stats.daos++;

renderDeployments();
updateDashboard();

addLog(
`${deployment.project} deployed`
);

alert(
`Deployment Complete

Token:
${deployment.token}

Contract:
${deployment.contract}

DAO:
${deployment.dao}

Treasury:
${deployment.treasury}`
);

}

function createDemoData(){

for(let i=1;i<=10;i++){

State.deployments.push({

id:`DEP-${i}`,

project:
`Project ${i}`,

category:
[
"Ecosystem",
"Game",
"AI",
"DeFi"
][i%4],

status:"DEPLOYED",

date:
new Date()
.toLocaleDateString()

});

}

addLog(
"BX Deploy Ready"
);

addLog(
"BX12 Registry Loaded"
);

addLog(
"Deploy Services Online"
);

}

function bindEvents(){

$("#deployButton")
?.addEventListener(
"click",
createDeployment
);

$("#refreshDeployBtn")
?.addEventListener(
"click",
()=>{

updateDashboard();

renderDeployments();

addLog(
"Dashboard Refreshed"
);

}
);

$("#projectLogo")
?.addEventListener(
"change",
event=>{

const file=
event.target.files[0];

if(file){

State.project.logo=file;

addLog(
`Logo Uploaded: ${file.name}`
);

}

}
);

}

function connectSocket(){

if(!window.io)return;

const socket=io();

socket.on(
"deploy:new",
deployment=>{

State.deployments.unshift(
deployment
);

renderDeployments();

addLog(
"New deployment detected"
);

}
);

socket.on(
"deploy:status",
status=>{

State.stats.status=
status;

updateDashboard();

}
);

socket.on(
"deploy:log",
message=>{

addLog(message);

}
);

}

function startRealtime(){

setInterval(()=>{

set(
"deployStatus",
State.stats.status
);

},5000);

}

function init(){

createDemoData();

updateDashboard();

renderDeployments();

renderLogs();

bindEvents();

connectSocket();

startRealtime();

console.log(
"BX Deploy Ready"
);

}

return{

init,
state:State

};

})();

document.addEventListener(
"DOMContentLoaded",
()=>BXDeploy.init()
);
