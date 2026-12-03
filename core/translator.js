"use strict";

/* ==========================================
BXS NETWORK TRANSLATOR ENGINE
Advanced Translation Manager
Works With:
- language.js
- rtl.js
- locales/*.json
========================================== */

class BXTranslator {

constructor(){

this.language=null;

this.cache=new Map();

this.variables={};

this.loaded=false;

this.stats={

translated:0,

missing:0,

cacheHits:0

};

this.init();

}

/* ==========================================
INIT
========================================== */

init(){

this.language=
window.BXLanguage || null;

document.addEventListener(
"DOMContentLoaded",
()=>{

this.translateDocument();

this.bindObservers();

this.loaded=true;

}
);

}

/* ==========================================
TRANSLATE KEY
========================================== */

translate(
key,
params={}
){

if(
!this.language
){

return key;

}

const cacheKey=
`${key}:${JSON.stringify(params)}`;

if(
this.cache.has(cacheKey)
){

this.stats.cacheHits++;

return this.cache.get(
cacheKey
);

}

let value=
this.language.t(key);

if(
value===key
){

this.stats.missing++;

}

value=
this.replaceVariables(
value,
params
);

this.cache.set(
cacheKey,
value
);

this.stats.translated++;

return value;

}

/* ==========================================
VARIABLES
========================================== */

replaceVariables(
text,
params={}
){

const variables={

...this.variables,

...params

};

let output=text;

Object.keys(
variables
).forEach(key=>{

const regex=
new RegExp(
`\\{${key}\\}`,
"g"
);

output=
output.replace(
regex,
variables[key]
);

});

return output;

}

setVariable(
name,
value
){

this.variables[name]=
value;

}

setVariables(data={}){

Object.assign(
this.variables,
data
);

}

/* ==========================================
ELEMENT
========================================== */

translateElement(
element
){

if(!element)return;

const key=
element.dataset.i18n;

if(!key)return;

const value=
this.translate(key);

if(
element.dataset.i18nHtml
){

element.innerHTML=
value;

}else{

element.textContent=
value;

}

}

/* ==========================================
ATTRIBUTES
========================================== */

translateAttributes(
element
){

if(
element.dataset
.i18nPlaceholder
){

element.placeholder=
this.translate(

element.dataset
.i18nPlaceholder

);

}

if(
element.dataset
.i18nTitle
){

element.title=
this.translate(

element.dataset
.i18nTitle

);

}

if(
element.dataset
.i18nValue
){

element.value=
this.translate(

element.dataset
.i18nValue

);

}

if(
element.dataset
.i18nAlt
){

element.alt=
this.translate(

element.dataset
.i18nAlt

);

}

}

/* ==========================================
DOCUMENT
========================================== */

translateDocument(){

document
.querySelectorAll(
"[data-i18n]"
)
.forEach(element=>{

this.translateElement(
element
);

});

document
.querySelectorAll(
"[data-i18n-placeholder],\
[data-i18n-title],\
[data-i18n-value],\
[data-i18n-alt]"
)
.forEach(element=>{

this.translateAttributes(
element
);

});

}

/* ==========================================
DYNAMIC CONTENT
========================================== */

translateNode(node){

if(
node.nodeType!==1
)return;

if(
node.hasAttribute(
"data-i18n"
)
){

this.translateElement(
node
);

}

this.translateAttributes(
node
);

node
.querySelectorAll(
"[data-i18n]"
)
.forEach(element=>{

this.translateElement(
element
);

});

}

/* ==========================================
DOM OBSERVER
========================================== */

bindObservers(){

const observer=

new MutationObserver(
mutations=>{

mutations.forEach(
mutation=>{

mutation
.addedNodes
.forEach(node=>{

this.translateNode(
node
);

});

}
);

}
);

observer.observe(
document.body,
{

childList:true,

subtree:true

}
);

}

/* ==========================================
LANGUAGE SWITCH
========================================== */

async switchLanguage(
language
){

if(
!this.language
)return;

await this.language
.setLanguage(
language
);

this.cache.clear();

this.translateDocument();

this.updateDirection();

BX?.emit(
"translator:change",
language
);

}

/* ==========================================
RTL UPDATE
========================================== */

updateDirection(){

if(
window.BXRTL
){

BXRTL.update(
this.language
.direction()
);

}

}

/* ==========================================
HTML TRANSLATE
========================================== */

html(
key,
params={}
){

return this.translate(
key,
params
);

}

/* ==========================================
TEXT TRANSLATE
========================================== */

text(
key,
params={}
){

return this.translate(
key,
params
);

}

/* ==========================================
MISSING KEYS
========================================== */

check(keys=[]){

const missing=[];

keys.forEach(key=>{

if(
this.language.t(key)
===key
){

missing.push(key);

}

});

return missing;

}

/* ==========================================
PRELOAD
========================================== */

async preload(
languages=[]
){

for(
const lang of languages
){

if(
!this.language
.translations[lang]
){

await this.language
.loadLanguage(
lang
);

}

}

}

/* ==========================================
CACHE
========================================== */

clearCache(){

this.cache.clear();

}

/* ==========================================
STATS
========================================== */

info(){

return{

language:
this.language
?.current(),

translated:
this.stats.translated,

missing:
this.stats.missing,

cacheHits:
this.stats.cacheHits,

cacheSize:
this.cache.size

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

/* ==========================================
EXPORT
========================================== */

export(){

return JSON.stringify(
this.info(),
null,
2
);

}

}

/* ==========================================
GLOBAL INSTANCE
========================================== */

window.BXTranslator=
new BXTranslator();

/* ==========================================
SHORTCUTS
========================================== */

window.$translate=
(key,params={})=>
BXTranslator.text(
key,
params
);

window.tr=
(key,params={})=>
BXTranslator.text(
key,
params
);

/* ==========================================
AUTO EVENTS
========================================== */

document.addEventListener(
"language:changed",
()=>{

BXTranslator
.translateDocument();

}
);

/* ==========================================
EXAMPLES

<div
data-i18n="wallet.title">
</div>

<input
data-i18n-placeholder=
"wallet.search">

tr(
"welcome",
{
name:"Ahmed"
}
)

locales:
{
"welcome":
"Welcome {name}"
}

========================================== */

console.log(
"BX Translator Ready"
);
