"use strict";

/* ==========================================
BXS NETWORK RTL ENGINE
Arabic RTL / Global LTR Manager

Supports:
- Dynamic RTL Switching
- Auto Layout Mirroring
- CSS Classes
- Direction Events
- Components Alignment
========================================== */

class BXRTL {

constructor(){

this.direction="ltr";

this.rtlLanguages=[
"ar",
"fa",
"ur",
"he"
];

this.init();

}

/* ==========================================
INIT
========================================== */

init(){

this.detectLanguage();

this.applyDirection();

this.bindEvents();

console.log(
"BX RTL Engine Ready"
);

}

/* ==========================================
LANGUAGE DETECTION
========================================== */

detectLanguage(){

const language=

localStorage.getItem(
"bx-language"
) || "en";

this.direction=

this.rtlLanguages.includes(
language
)
?
"rtl"
:
"ltr";

}

/* ==========================================
SET DIRECTION
========================================== */

set(direction){

if(
direction !== "rtl" &&
direction !== "ltr"
){

return false;

}

this.direction=
direction;

this.applyDirection();

BX?.emit(
"rtl:change",
direction
);

return true;

}

/* ==========================================
UPDATE FROM LANGUAGE
========================================== */

update(direction){

this.set(direction);

}

/* ==========================================
TOGGLE
========================================== */

toggle(){

const next=

this.direction === "rtl"
?
"ltr"
:
"rtl";

this.set(next);

}

/* ==========================================
APPLY TO DOCUMENT
========================================== */

applyDirection(){

document.documentElement
.setAttribute(
"dir",
this.direction
);

document.body
.setAttribute(
"dir",
this.direction
);

document.body
.classList.remove(
"bx-rtl",
"bx-ltr"
);

document.body
.classList.add(

this.direction === "rtl"
?
"bx-rtl"
:
"bx-ltr"

);

this.updateComponents();

}

/* ==========================================
COMPONENTS
========================================== */

updateComponents(){

document
.querySelectorAll(
".bx-card,.panel,.hero-card,.stat-card"
)
.forEach(element=>{

element.style.textAlign=

this.direction === "rtl"
?
"right"
:
"left";

});

document
.querySelectorAll(
"table"
)
.forEach(table=>{

table.dir=
this.direction;

});

document
.querySelectorAll(
"input,textarea,select"
)
.forEach(field=>{

field.dir=
this.direction;

field.style.textAlign=

this.direction === "rtl"
?
"right"
:
"left";

});

}

/* ==========================================
EVENTS
========================================== */

bindEvents(){

document.addEventListener(
"language:changed",
event=>{

const language=
event.detail;

const direction=

this.rtlLanguages.includes(
language
)
?
"rtl"
:
"ltr";

this.set(direction);

}
);

}

/* ==========================================
HELPERS
========================================== */

isRTL(){

return (
this.direction === "rtl"
);

}

isLTR(){

return (
this.direction === "ltr"
);

}

current(){

return this.direction;

}

/* ==========================================
ALIGNMENT
========================================== */

start(){

return this.isRTL()
?
"right"
:
"left";

}

end(){

return this.isRTL()
?
"left"
:
"right";

}

/* ==========================================
FLEX HELPERS
========================================== */

flexDirection(){

return this.isRTL()
?
"row-reverse"
:
"row";

}

marginStart(){

return this.isRTL()
?
"marginRight"
:
"marginLeft";

}

marginEnd(){

return this.isRTL()
?
"marginLeft"
:
"marginRight";

}

/* ==========================================
DOM HELPERS
========================================== */

applyTo(element){

if(!element)return;

element.dir=
this.direction;

element.classList.remove(
"bx-rtl",
"bx-ltr"
);

element.classList.add(

this.isRTL()
?
"bx-rtl"
:
"bx-ltr"

);

}

/* ==========================================
STATS
========================================== */

info(){

return{

direction:
this.direction,

rtl:
this.isRTL(),

language:
localStorage.getItem(
"bx-language"
)

};

}

/* ==========================================
DEBUG
========================================== */

debug(){

console.table(
this.info()
);

}

}

/* ==========================================
GLOBAL INSTANCE
========================================== */

window.BXRTL=
new BXRTL();

/* ==========================================
HELPERS
========================================== */

window.$rtl=
window.BXRTL;

window.isRTL=
()=>BXRTL.isRTL();

window.isLTR=
()=>BXRTL.isLTR();

/* ==========================================
AUTO START
========================================== */

document.addEventListener(
"DOMContentLoaded",
()=>{

BXRTL.applyDirection();

}
);

/* ==========================================
GLOBAL CSS INJECTION
========================================== */

const rtlStyle=
document.createElement(
"style"
);

rtlStyle.innerHTML=`

.bx-rtl{
direction:rtl;
text-align:right;
}

.bx-ltr{
direction:ltr;
text-align:left;
}

.bx-rtl .monitoring-header,
.bx-rtl .docs-header,
.bx-rtl .identity-header,
.bx-rtl .wallet-header,
.bx-rtl .explorer-header,
.bx-rtl .bridge-header,
.bx-rtl .governance-header,
.bx-rtl .launchpad-header,
.bx-rtl .studio-header,
.bx-rtl .chain-header{
flex-direction:row-reverse;
}

.bx-rtl .hero-cards,
.bx-rtl .info-grid,
.bx-rtl .stats-grid{
direction:rtl;
}

.bx-rtl table{
direction:rtl;
}

.bx-rtl th,
.bx-rtl td{
text-align:right;
}

`;

document.head.appendChild(
rtlStyle
);

console.log(
"BX RTL Loaded"
);
