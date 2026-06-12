"use strict";

class BXDocs {

constructor(){

this.state={

stats:{
documents:84,
guides:42,
apis:128,
sdkVersion:"1.0.0",
status:"ONLINE"
},

guides:[],
apis:[],
contracts:[],
resources:[],
logs:[]

};

this.init();

}

/* =========================
INIT
========================= */

init(){

this.generateData();

this.bindEvents();

this.render();

this.startRealtime();

this.log(
"BX Docs Initialized"
);

}

/* =========================
DATA
========================= */

generateData(){

this.state.guides=[

{
name:"Getting Started",
category:"Developer",
version:"1.0"
},

{
name:"Wallet Integration",
category:"Wallet",
version:"1.0"
},

{
name:"Deploy Token",
category:"Deploy",
version:"1.0"
},

{
name:"DAO Creation",
category:"Governance",
version:"1.0"
},

{
name:"Bridge Assets",
category:"Bridge",
version:"1.0"
}

];

this.state.apis=[

{
endpoint:"/wallet",
method:"GET"
},

{
endpoint:"/token",
method:"GET"
},

{
endpoint:"/deploy/token",
method:"POST"
},

{
endpoint:"/dao",
method:"POST"
},

{
endpoint:"/bridge",
method:"POST"
}

];

this.state.contracts=[

{
name:"BX-12",
description:"Token Standard"
},

{
name:"BX-NFT",
description:"NFT Standard"
},

{
name:"BX-DAO",
description:"DAO Standard"
},

{
name:"BX-ID",
description:"Identity Standard"
}

];

this.state.resources=[

"Whitepaper",
"Explorer",
"SDK",
"Launchpad",
"Bridge",
"Governance"

];

}

/* =========================
EVENTS
========================= */

bindEvents(){

document
.getElementById(
"searchDocsBtn"
)
?.addEventListener(
"click",
()=>{

this.search();

}
);

document
.getElementById(
"refreshDocsBtn"
)
?.addEventListener(
"click",
()=>{

this.render();

this.log(
"Documentation Refreshed"
);

}
);

}

/* =========================
RENDER
========================= */

render(){

this.renderStats();

this.renderLogs();

}

renderStats(){

this.set(
"documentCount",
this.state.stats.documents
);

this.set(
"guideCount",
this.state.stats.guides
);

this.set(
"apiCount",
this.state.stats.apis
);

this.set(
"docsStatus",
this.state.stats.status
);

}

renderLogs(){

const box=
document.getElementById(
"docsLogs"
);

if(!box)return;

box.innerHTML=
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

/* =========================
SEARCH
========================= */

search(){

const keyword=
prompt(
"Search Documentation"
);

if(!keyword)return;

this.log(
`Search: ${keyword}`
);

}

/* =========================
REALTIME
========================= */

startRealtime(){

setInterval(()=>{

this.state.stats.documents++;

this.renderStats();

},60000);

}

/* =========================
UTILS
========================= */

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

const element=
document.getElementById(id);

if(element){

element.textContent=
value;

}

}

}

/* =========================
BOOT
========================= */

window.addEventListener(
"DOMContentLoaded",
()=>{

window.docs=
new BXDocs();

console.log(
"BX Docs Ready"
);

}
);
