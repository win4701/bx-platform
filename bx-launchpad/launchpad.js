"use strict";

window.BXLaunchpad=(function(){

const State={

stats:{
projects:148,
investors:28472,
launches:62,
raised:125000000,
successRate:94,
status:"ONLINE",
completed:57,
volume:425000000
},

projects:[],
launches:[],
upcoming:[],
portfolio:[],
logs:[]
};

const $=s=>document.querySelector(s);

function set(id,value){

const el=document.getElementById(id);

if(el){
el.textContent=value;
}

}

function format(v){

return Number(v||0)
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

function updateDashboard(){

set(
"projectCount",
format(State.stats.projects)
);

set(
"investorCount",
format(State.stats.investors)
);

set(
"launchCount",
format(State.stats.launches)
);

set(
"raisedAmount",
`${format(
State.stats.raised
)} BX`
);

set(
"successRate",
`${State.stats.successRate}%`
);

set(
"launchpadStatus",
State.stats.status
);

set(
"totalRaised",
`${format(
State.stats.raised
)} BX`
);

set(
"activeLaunches",
State.launches.length
);

set(
"completedLaunches",
State.stats.completed
);

set(
"totalInvestors",
format(
State.stats.investors
)
);

set(
"totalProjects",
format(
State.stats.projects
)
);

set(
"totalVolume",
`${format(
State.stats.volume
)} BX`
);

}

function renderProjects(){

const grid=
$("#projectGrid");

if(!grid)return;

grid.innerHTML="";

State.projects.forEach(project=>{

grid.insertAdjacentHTML(
"beforeend",
`
<div class="project-card">

<div class="project-header">

<h3>${project.name}</h3>

<span>
${project.category}
</span>

</div>

<p>
${project.description}
</p>

<div class="project-footer">

<strong>
${project.raised}
 BX
</strong>

</div>

</div>
`
);

});

}

function renderLaunches(){

const tbody=
$("#launchesTable");

if(!tbody)return;

tbody.innerHTML="";

State.launches.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.project}</td>
<td>${item.category}</td>
<td>${item.raised}</td>
<td>${item.target}</td>
<td>${item.progress}%</td>
<td>${item.status}</td>
</tr>
`
);

});

}

function renderUpcoming(){

const tbody=
$("#upcomingTable");

if(!tbody)return;

tbody.innerHTML="";

State.upcoming.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.project}</td>
<td>${item.date}</td>
<td>${item.category}</td>
<td>${item.target}</td>
</tr>
`
);

});

}

function renderPortfolio(){

const tbody=
$("#portfolioTable");

if(!tbody)return;

tbody.innerHTML="";

State.portfolio.forEach(item=>{

tbody.insertAdjacentHTML(
"beforeend",
`
<tr>
<td>${item.project}</td>
<td>${item.invested}</td>
<td>${item.allocation}</td>
<td>${item.status}</td>
</tr>
`
);

});

}

function renderLogs(){

const box=
$("#launchpadLogs");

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

function populateProjectSelect(){

const select=
$("#projectSelect");

if(!select)return;

State.projects.forEach(project=>{

select.insertAdjacentHTML(
"beforeend",
`
<option value="${project.name}">
${project.name}
</option>
`
);

});

}

function handleInvestment(){

const form=
$("#investForm");

if(!form)return;

form.addEventListener(
"submit",
e=>{

e.preventDefault();

const project=
$("#projectSelect").value;

const amount=
Number(
$("#investAmount").value
);

if(
!project||
amount<=0
){
return;
}

State.portfolio.unshift({

project,

invested:
`${amount} BX`,

allocation:
`${(
Math.random()*5
).toFixed(2)}%`,

status:"ACTIVE"

});

renderPortfolio();

addLog(
`Invested ${amount} BX in ${project}`
);

form.reset();

}
);

}

function createDemoData(){

for(let i=1;i<=8;i++){

State.projects.push({

name:
`Project ${i}`,

category:
[
"Ecosystem",
"AI",
"Game",
"DeFi"
][i%4],

description:
"BX Chain ecosystem project with launchpad support and treasury governance.",

raised:
format(
100000*i
)

});

}

for(let i=1;i<=12;i++){

State.launches.push({

project:
`Launch ${i}`,

category:
[
"AI",
"Game",
"Meme",
"DeFi"
][i%4],

raised:
`${format(
50000*i
)} BX`,

target:
`${format(
100000*i
)} BX`,

progress:
Math.min(
100,
i*8
),

status:
i<8
?"LIVE"
:"ENDING"

});

}

for(let i=1;i<=6;i++){

State.upcoming.push({

project:
`Upcoming ${i}`,

date:
new Date(
Date.now()+i*86400000
)
.toLocaleDateString(),

category:
[
"Ecosystem",
"AI",
"NFT"
][i%3],

target:
`${format(
200000*i
)} BX`

});

}

for(let i=1;i<=5;i++){

State.portfolio.push({

project:
`Project ${i}`,

invested:
`${format(
1000*i
)} BX`,

allocation:
`${i*2}%`,

status:"ACTIVE"

});

}

addLog(
"BX Launchpad Ready"
);

addLog(
"Funding Engine Loaded"
);

addLog(
"Projects Synced"
);

}

function connectSocket(){

if(!window.io)return;

const socket=io();

socket.on(
"launchpad:project",
project=>{

State.projects.unshift(
project
);

renderProjects();

}
);

socket.on(
"launchpad:launch",
launch=>{

State.launches.unshift(
launch
);

renderLaunches();

}
);

socket.on(
"launchpad:log",
message=>{

addLog(message);

}
);

}

function bindEvents(){

$("#refreshLaunchpadBtn")
?.addEventListener(
"click",
()=>{

updateDashboard();

renderProjects();
renderLaunches();
renderUpcoming();
renderPortfolio();

addLog(
"Launchpad Refreshed"
);

}
);

handleInvestment();

}

function startRealtime(){

setInterval(()=>{

State.stats.investors+=
Math.floor(
Math.random()*3
);

updateDashboard();

},15000);

}

function init(){

createDemoData();

updateDashboard();

renderProjects();

renderLaunches();

renderUpcoming();

renderPortfolio();

renderLogs();

populateProjectSelect();

bindEvents();

connectSocket();

startRealtime();

console.log(
"BX Launchpad Ready"
);

}

return{

init,
state:State

};

})();

document.addEventListener(
"DOMContentLoaded",
()=>BXLaunchpad.init()
);
