"use strict";

/* ==================================
BXS NETWORK ROUTER
Single Page Application Router
================================== */

class BXRouter {

constructor(){

this.routes={};

this.currentRoute="/";

this.notFound=null;

this.beforeHooks=[];

this.afterHooks=[];

this.init();

}

/* ==================================
INIT
================================== */

init(){

window.addEventListener(
"hashchange",
()=>this.resolve()
);

window.addEventListener(
"load",
()=>this.resolve()
);

document.addEventListener(
"click",
event=>{

const link=
event.target.closest(
"[data-route]"
);

if(!link)return;

event.preventDefault();

this.navigate(
link.dataset.route
);

}
);

}

/* ==================================
REGISTER ROUTES
================================== */

register(
path,
config
){

this.routes[path]={

title:
config.title || "",

view:
config.view || null,

controller:
config.controller || null,

auth:
config.auth || false

};

return this;

}

notFoundRoute(callback){

this.notFound=
callback;

return this;

}

/* ==================================
NAVIGATION
================================== */

navigate(path){

window.location.hash=
`#${path}`;

}

back(){

window.history.back();

}

forward(){

window.history.forward();

}

/* ==================================
ROUTE RESOLVE
================================== */

async resolve(){

const path=

window.location.hash
.replace("#","")

|| "/";

this.currentRoute=
path;

await this.executeBeforeHooks(
path
);

const route=
this.routes[path];

if(!route){

return this.handle404(
path
);

}

if(
route.auth &&
!this.isAuthenticated()
){

this.navigate(
"/wallet"
);

return;
}

this.updateTitle(
route.title
);

await this.loadView(
route
);

await this.executeAfterHooks(
path
);

BX.emit(
"router:change",
path
);

}

/* ==================================
VIEW LOADER
================================== */

async loadView(route){

const app=
document.getElementById(
"app"
);

if(!app)return;

if(route.view){

try{

const response=
await fetch(
route.view
);

const html=
await response.text();

app.innerHTML=
html;

}catch(error){

console.error(error);

}

}

if(

typeof route.controller ===
"function"

){

route.controller();

}

}

/* ==================================
HOOKS
================================== */

beforeEach(callback){

this.beforeHooks.push(
callback
);

}

afterEach(callback){

this.afterHooks.push(
callback
);

}

async executeBeforeHooks(path){

for(

const hook of
this.beforeHooks

){

await hook(path);

}

}

async executeAfterHooks(path){

for(

const hook of
this.afterHooks

){

await hook(path);

}

}

/* ==================================
AUTH
================================== */

isAuthenticated(){

const wallet=

localStorage.getItem(
"bx-wallet-address"
);

return !!wallet;

}

/* ==================================
404
================================== */

handle404(path){

const app=
document.getElementById(
"app"
);

if(this.notFound){

this.notFound(path);

return;

}

if(app){

app.innerHTML=
`
<div class="bx-404">

<h1>
404
</h1>

<p>
Route Not Found
</p>

<p>
${path}
</p>

</div>
`;

}

}

/* ==================================
TITLE
================================== */

updateTitle(title){

if(!title)return;

document.title=
`${title} | BXS Network`;

}

/* ==================================
UTILS
================================== */

current(){

return this.currentRoute;

}

exists(path){

return !!this.routes[path];

}

list(){

return Object.keys(
this.routes
);

}

reload(){

this.resolve();

}

/* ==================================
MENU ACTIVE
================================== */

highlightMenu(){

const current=
this.current();

document
.querySelectorAll(
"[data-route]"
)
.forEach(item=>{

item.classList.remove(
"active"
);

if(

item.dataset.route===
current

){

item.classList.add(
"active"
);

}

});

}

/* ==================================
PRELOAD
================================== */

preload(path){

const route=
this.routes[path];

if(
!route ||
!route.view
)return;

fetch(route.view);

}

/* ==================================
SEARCH
================================== */

search(query){

return Object.keys(
this.routes
).filter(route=>

route
.toLowerCase()
.includes(
query.toLowerCase()
)

);

}

}

/* ==================================
CREATE ROUTER
================================== */

window.Router=
new BXRouter();

/* ==================================
DEFAULT ROUTES
================================== */

Router

.register("/",{

title:"Dashboard",

view:"pages/dashboard.html"

})

.register("/chain",{

title:"BX Chain",

view:
"../bx-chain/chain.html"

})

.register("/wallet",{

title:"BX Wallet",

view:
"../bx-wallet/wallet.html"

})

.register("/explorer",{

title:"BX Explorer",

view:
"../bx-explorer/explorer.html"

})

.register("/deploy",{

title:"BX Deploy",

view:
"../bx-deploy/deploy.html"

})

.register("/launchpad",{

title:"BX Launchpad",

view:
"../bx-launchpad/launchpad.html"

})

.register("/governance",{

title:"BX Governance",

view:
"../bx-governance/governance.html"

})

.register("/bridge",{

title:"BX Bridge",

view:
"../bx-bridge/bridge.html"

})

.register("/identity",{

title:"BX Identity",

view:
"../bx-identity/identity.html"

})

.register("/monitoring",{

title:"BX Monitoring",

view:
"../bx-monitoring/monitoring.html"

})

.register("/docs",{

title:"BX Docs",

view:
"../bx-docs/docs.html"

})

.register("/studio",{

title:"BX Studio",

view:
"../bx-studio/studio.html"

});

/* ==================================
HOOKS
================================== */

Router.beforeEach(
async route=>{

console.log(
"Loading:",
route
);

}
);

Router.afterEach(
async route=>{

Router.highlightMenu();

console.log(
"Loaded:",
route
);

}
);

/* ==================================
404 PAGE
================================== */

Router.notFoundRoute(
path=>{

const app=
document.getElementById(
"app"
);

if(!app)return;

app.innerHTML=
`
<section
style="
padding:80px;
text-align:center;
"
>

<h1>
404
</h1>

<h2>
Page Not Found
</h2>

<p>
${path}
</p>

</section>
`;

}
);

/* ==================================
GLOBAL HELPERS
================================== */

window.go=
path=>
Router.navigate(path);

window.route=
()=>Router.current();

/* ==================================
READY
================================== */

console.log(
"BX Router Ready"
);
