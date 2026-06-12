"use strict";

window.BXStudio=(function(){

const State={

stats:{
projects:48,
contracts:126,
tokens:92,
daos:18,
deployments:74,
builds:410,
successRate:98,
status:"ONLINE"
},

projects:[],
contracts:[],
daos:[],
logs:[]
};

const $=s=>document.querySelector(s);

function set(id,value){

const el=document.getElementById(id);

if(el){
el.textContent=value;
}

}

function addLog(message){

State.logs.unshift({

time:new Date()
.toLocaleTimeString(),

message

});

renderLogs();

}

function format(value){

return Number(value||0)
.toLocaleString();

}

function updateDashboard(){

set(
"projectCount",
format(State.stats.projects)
);

set(
"contractCount",
format(State.stats.contracts)
);

set(
"tokenCount",
format(State.stats.tokens)
);

set(
"daoCount",
format(State.stats.daos)
);

set(
"deploymentCount",
format(State.stats.deployments)
);

set(
"studioStatus",
State.stats.status
);

set(
"heroProjects",
format(State.stats.projects)
);

set(
"heroDeployments",
format(State.stats.deployments)
);

set(
"totalBuilds",
format(State.stats.builds)
);

set(
"totalDeploys",
format(State.stats.deployments)
);

set(
"successRate",
`${State.stats.successRate}%`
);

}

function renderProjects(){

const tbody=
$("#projectsTable");

if(!tbody)return;

tbody.innerHTML="";

State.projects.forEach(project=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${project.id}</td>
<td>${project.name}</td>
<td>${project.category}</td>
<td>${project.status}</td>
<td>${project.date}</td>
</tr>
`
);

});

}

function renderContracts(){

const tbody=
$("#contractsTable");

if(!tbody)return;

tbody.innerHTML="";

State.contracts.forEach(contract=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${contract.address}</td>
<td>${contract.name}</td>
<td>${contract.type}</td>
<td>${contract.status}</td>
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

State.daos.forEach(dao=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${dao.id}</td>
<td>${dao.name}</td>
<td>${dao.members}</td>
<td>${dao.status}</td>
</tr>
`
);

});

}

function renderLogs(){

const container=
$("#studioLogs");

if(!container)return;

container.innerHTML="";

State.logs
.slice(0,60)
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

function saveWorkspace(){

const code=
$("#studioEditor")
?.value
?.trim();

localStorage.setItem(
"bx-studio-workspace",
code||""
);

addLog(
"Workspace Saved"
);

}

function compileWorkspace(){

const code=
$("#studioEditor")
?.value
?.trim();

if(!code){

addLog(
"Compile Failed"
);

return;
}

State.stats.builds++;

updateDashboard();

addLog(
"Compilation Successful"
);

}

function deployWorkspace(){

const code=
$("#studioEditor")
?.value
?.trim();

if(!code){

addLog(
"Deploy Failed"
);

return;
}

State.stats.deployments++;

updateDashboard();

addLog(
"Deployment Successful"
);

}

function createProject(){

const project={

id:
`P-${Date.now()}`,

name:
`Project ${State.projects.length+1}`,

category:"Ecosystem",

status:"ACTIVE",

date:
new Date()
.toLocaleDateString()

};

State.projects.unshift(
project
);

State.stats.projects++;

updateDashboard();

renderProjects();

addLog(
`${project.name} Created`
);

}

function createDemoData(){

for(let i=1;i<=12;i++){

State.projects.push({

id:`P-${i}`,

name:`Project ${i}`,

category:
[
"Ecosystem",
"AI",
"Game",
"DeFi"
][i%4],

status:"ACTIVE",

date:
new Date()
.toLocaleDateString()

});

}

for(let i=1;i<=15;i++){

State.contracts.push({

address:
`xb${Math.random()
.toString(36)
.substring(2,14)}`,

name:
`Contract ${i}`,

type:"BX12",

status:"DEPLOYED"

});

}

for(let i=1;i<=8;i++){

State.daos.push({

id:`DAO-${i}`,

name:`DAO ${i}`,

members:
100*i,

status:"ACTIVE"

});

}

addLog(
"BX Studio Ready"
);

addLog(
"Developer Environment Loaded"
);

addLog(
"BX Toolchain Connected"
);

}

function loadWorkspace(){

const data=
localStorage.getItem(
"bx-studio-workspace"
);

if(
data &&
$("#studioEditor")
){

$("#studioEditor").value=
data;

}

}

function connectSocket(){

if(!window.io)return;

const socket=io();

socket.on(
"studio:project",
project=>{

State.projects.unshift(
project
);

renderProjects();

}
);

socket.on(
"studio:contract",
contract=>{

State.contracts.unshift(
contract
);

renderContracts();

}
);

socket.on(
"studio:log",
message=>{

addLog(message);

}
);

}

function bindEvents(){

$("#newProjectBtn")
?.addEventListener(
"click",
createProject
);

$("#refreshStudioBtn")
?.addEventListener(
"click",
()=>{

updateDashboard();

renderProjects();

renderContracts();

renderDaos();

addLog(
"Studio Refreshed"
);

}
);

$("#saveWorkspaceBtn")
?.addEventListener(
"click",
saveWorkspace
);

$("#compileBtn")
?.addEventListener(
"click",
compileWorkspace
);

$("#deployBtn")
?.addEventListener(
"click",
deployWorkspace
);

}

function startRealtime(){

setInterval(()=>{

State.stats.builds+=
Math.floor(
Math.random()*2
);

updateDashboard();

},20000);

}

function init(){

createDemoData();

loadWorkspace();

updateDashboard();

renderProjects();

renderContracts();

renderDaos();

renderLogs();

bindEvents();

connectSocket();

startRealtime();

console.log(
"BX Studio Ready"
);

}

return{

init,
state:State

};

})();

document.addEventListener(
"DOMContentLoaded",
()=>BXStudio.init()
);
