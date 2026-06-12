"use strict";

class BXIdentity {

constructor(){

this.state={

stats:{
users:125842,
organizations:8421,
projects:15294,
domains:42188,
credentials:218742,
verified:98542,
active:118000,
status:"ONLINE"
},

identities:[],
verifications:[],
credentials:[],
domains:[],
logs:[]

};

this.socket=null;

this.init();

}

init(){

this.generateData();

this.bindEvents();

this.render();

this.connectSocket();

this.startRealtime();

this.log(
"BX Identity Initialized"
);

}

bindEvents(){

document
.getElementById(
"identityForm"
)
?.addEventListener(
"submit",
e=>this.createIdentity(e)
);

document
.getElementById(
"domainForm"
)
?.addEventListener(
"submit",
e=>this.registerDomain(e)
);

document
.getElementById(
"createIdentityBtn"
)
?.addEventListener(
"click",
()=>{

document
.getElementById(
"identity"
)
.scrollIntoView({
behavior:"smooth"
});

}
);

document
.getElementById(
"refreshIdentityBtn"
)
?.addEventListener(
"click",
()=>{

this.render();

this.log(
"Identity Dashboard Refreshed"
);

}
);

}

generateData(){

for(let i=1;i<=15;i++){

this.state.verifications.push({

identity:
`user${i}.bx`,

type:
[
"User",
"Project",
"Organization",
"DAO"
][i%4],

verification:
"Verified",

status:
"ACTIVE"

});

}

for(let i=1;i<=20;i++){

this.state.credentials.push({

credential:
`Credential-${i}`,

owner:
`bx${i}...wallet`,

issued:
new Date()
.toLocaleDateString(),

status:
"VALID"

});

}

for(let i=1;i<=20;i++){

this.state.domains.push({

domain:
`project${i}.bx`,

owner:
`bx${i}wallet`,

expires:
"2030-12-31",

status:
"ACTIVE"

});

}

}

render(){

this.renderStats();

this.renderVerification();

this.renderCredentials();

this.renderDomains();

this.renderLogs();

}

renderStats(){

this.set(
"userCount",
this.number(
this.state.stats.users
)
);

this.set(
"organizationCount",
this.number(
this.state.stats.organizations
)
);

this.set(
"projectCount",
this.number(
this.state.stats.projects
)
);

this.set(
"domainCount",
this.number(
this.state.stats.domains
)
);

this.set(
"credentialCount",
this.number(
this.state.stats.credentials
)
);

this.set(
"identityStatus",
this.state.stats.status
);

this.set(
"totalIdentities",
this.number(
this.state.stats.users+
this.state.stats.organizations+
this.state.stats.projects
)
);

this.set(
"verifiedIdentities",
this.number(
this.state.stats.verified
)
);

this.set(
"registeredDomains",
this.number(
this.state.stats.domains
)
);

this.set(
"activeIdentities",
this.number(
this.state.stats.active
)
);

this.set(
"verifiedProfiles",
this.number(
this.state.stats.verified
)
);

this.set(
"analyticsDomains",
this.number(
this.state.stats.domains
)
);

}

renderVerification(){

const tbody=
document.getElementById(
"verificationTable"
);

if(!tbody)return;

tbody.innerHTML=
this.state.verifications.map(
v=>`
<tr>
<td>${v.identity}</td>
<td>${v.type}</td>
<td>${v.verification}</td>
<td>${v.status}</td>
</tr>
`
).join("");

}

renderCredentials(){

const tbody=
document.getElementById(
"credentialTable"
);

if(!tbody)return;

tbody.innerHTML=
this.state.credentials.map(
c=>`
<tr>
<td>${c.credential}</td>
<td>${c.owner}</td>
<td>${c.issued}</td>
<td>${c.status}</td>
</tr>
`
).join("");

}

renderDomains(){

const tbody=
document.getElementById(
"domainTable"
);

if(!tbody)return;

tbody.innerHTML=
this.state.domains.map(
d=>`
<tr>
<td>${d.domain}</td>
<td>${d.owner}</td>
<td>${d.expires}</td>
<td>${d.status}</td>
</tr>
`
).join("");

}

renderLogs(){

const container=
document.getElementById(
"identityLogs"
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

createIdentity(event){

event.preventDefault();

const name=
document.getElementById(
"identityName"
).value;

const username=
document.getElementById(
"identityUsername"
).value;

const type=
document.getElementById(
"identityType"
).value;

if(
!name||
!username
)return;

this.state.verifications.unshift({

identity:
`${username}.bx`,

type,

verification:
"Pending",

status:
"PROCESSING"

});

this.renderVerification();

this.log(
`Identity Created: ${username}.bx`
);

event.target.reset();

}

registerDomain(event){

event.preventDefault();

const domain=
document.getElementById(
"domainName"
).value;

if(!domain)return;

this.state.domains.unshift({

domain,

owner:
"Current Wallet",

expires:
"2030-12-31",

status:
"ACTIVE"

});

this.state.stats.domains++;

this.renderDomains();

this.renderStats();

this.log(
`Domain Registered: ${domain}`
);

event.target.reset();

}

connectSocket(){

if(
typeof io==="undefined"
)return;

this.socket=io();

this.socket.on(
"identity:update",
data=>{

Object.assign(
this.state.stats,
data
);

this.renderStats();

}
);

this.socket.on(
"identity:verification",
data=>{

this.state.verifications.unshift(
data
);

this.renderVerification();

}
);

this.socket.on(
"identity:domain",
data=>{

this.state.domains.unshift(
data
);

this.renderDomains();

}
);

this.socket.on(
"identity:log",
message=>{

this.log(message);

}
);

}

startRealtime(){

setInterval(()=>{

this.state.stats.users+=
Math.floor(
Math.random()*3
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

number(value){

return Number(value)
.toLocaleString();

}

}

window.addEventListener(
"DOMContentLoaded",
()=>{

window.identity=
new BXIdentity();

}
);
