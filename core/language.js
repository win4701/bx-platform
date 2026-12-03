"use strict";

/* ==========================================
BXS NETWORK LANGUAGE ENGINE
Multi Language System
Arabic • English • French • Spanish
German • Russian • Turkish • Chinese • Japanese
========================================== */

class BXLanguage {

constructor(){

this.defaultLanguage="en";

this.currentLanguage="en";

this.supportedLanguages={

en:{
name:"English",
flag:"🇺🇸",
dir:"ltr"
},

ar:{
name:"العربية",
flag:"🇸🇦",
dir:"rtl"
},

fr:{
name:"Français",
flag:"🇫🇷",
dir:"ltr"
},

es:{
name:"Español",
flag:"🇪🇸",
dir:"ltr"
},

de:{
name:"Deutsch",
flag:"🇩🇪",
dir:"ltr"
},

ru:{
name:"Русский",
flag:"🇷🇺",
dir:"ltr"
},

tr:{
name:"Türkçe",
flag:"🇹🇷",
dir:"ltr"
},

zh:{
name:"中文",
flag:"🇨🇳",
dir:"ltr"
},

ja:{
name:"日本語",
flag:"🇯🇵",
dir:"ltr"
}

};

this.translations={};

this.loaded=[];

this.init();

}

/* ==========================================
INIT
========================================== */

async init(){

await this.loadSavedLanguage();

await this.loadLanguage(
this.currentLanguage
);

this.buildLanguageSelector();

this.translatePage();

this.observeDom();

console.log(
"BX Language Ready"
);

}

/* ==========================================
LOAD LANGUAGE
========================================== */

async loadLanguage(code){

try{

const response=
await fetch(
`../locales/${code}.json`
);

const data=
await response.json();

this.translations[code]=
data;

this.currentLanguage=
code;

this.loaded.push(code);

localStorage.setItem(
"bx-language",
code
);

document.documentElement
.lang=code;

this.updateDirection();

this.translatePage();

BXState?.set(
"settings.language",
code
);

return true;

}catch(error){

console.error(
"Language Error:",
error
);

return false;

}

}

/* ==========================================
TRANSLATION
========================================== */

translate(key){

const dictionary=

this.translations[
this.currentLanguage
] || {};

return (
dictionary[key] ||
key
);

}

t(key){

return this.translate(key);

}

translatePage(){

document
.querySelectorAll(
"[data-i18n]"
)
.forEach(element=>{

const key=
element.dataset.i18n;

element.textContent=
this.translate(key);

});

document
.querySelectorAll(
"[data-i18n-placeholder]"
)
.forEach(element=>{

const key=

element.dataset
.i18nPlaceholder;

element.placeholder=
this.translate(key);

});

document
.querySelectorAll(
"[data-i18n-title]"
)
.forEach(element=>{

const key=
element.dataset.i18nTitle;

element.title=
this.translate(key);

});

}

/* ==========================================
SWITCH LANGUAGE
========================================== */

async setLanguage(code){

if(
!this.supportedLanguages[code]
){

return false;

}

if(
!this.translations[code]
){

await this.loadLanguage(code);

}else{

this.currentLanguage=
code;

localStorage.setItem(
"bx-language",
code
);

this.translatePage();

this.updateDirection();

}

BX?.emit(
"language:change",
code
);

return true;

}

async loadSavedLanguage(){

const saved=

localStorage.getItem(
"bx-language"
);

if(saved){

this.currentLanguage=
saved;

}else{

const browser=

navigator.language
.substring(0,2);

if(
this.supportedLanguages[
browser
]
){

this.currentLanguage=
browser;

}

}

}

/* ==========================================
RTL SUPPORT
========================================== */

updateDirection(){

const lang=

this.supportedLanguages[
this.currentLanguage
];

const dir=
lang?.dir || "ltr";

document.documentElement
.dir=dir;

document.body
.setAttribute(
"dir",
dir
);

if(
window.BXRTL
){

BXRTL.update(dir);

}

}

/* ==========================================
LANGUAGE SELECTOR
========================================== */

buildLanguageSelector(){

const containers=

document.querySelectorAll(
".bx-language-selector"
);

containers.forEach(container=>{

container.innerHTML="";

const select=
document.createElement(
"select"
);

select.className=
"bx-language-select";

Object.entries(
this.supportedLanguages
)
.forEach(
([code,info])=>{

const option=
document.createElement(
"option"
);

option.value=code;

option.textContent=
`${info.flag} ${info.name}`;

if(
code===
this.currentLanguage
){

option.selected=true;

}

select.appendChild(
option
);

}
);

select.addEventListener(
"change",
event=>{

this.setLanguage(
event.target.value
);

}
);

container.appendChild(
select);

});

}

/* ==========================================
DYNAMIC DOM OBSERVER
========================================== */

observeDom(){

const observer=

new MutationObserver(
()=>{

this.translatePage();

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
UTILS
========================================== */

current(){

return this.currentLanguage;

}

direction(){

return this.supportedLanguages[
this.currentLanguage
]?.dir || "ltr";

}

isRTL(){

return (
this.direction() ===
"rtl"
);

}

languages(){

return this.supportedLanguages;

}

reload(){

this.translatePage();

}

info(){

return {

current:
this.currentLanguage,

supported:
Object.keys(
this.supportedLanguages
),

loaded:
this.loaded

};

}

/* ==========================================
ADD LANGUAGE
========================================== */

register(
code,
config
){

this.supportedLanguages[
code
]=config;

}

/* ==========================================
ADD TRANSLATIONS
========================================== */

merge(
language,
dictionary
){

if(
!this.translations[
language
]
){

this.translations[
language
]={};

}

Object.assign(

this.translations[
language
],

dictionary

);

}

/* ==========================================
EXPORT
========================================== */

export(){

return JSON.stringify(

this.translations,

null,

2

);

}

}

/* ==========================================
GLOBAL INSTANCE
========================================== */

window.BXLanguage=
new BXLanguage();

/* ==========================================
SHORTCUTS
========================================== */

window.$lang=
window.BXLanguage;

window.__=
key=>
BXLanguage.t(key);

/* ==========================================
AUTO EVENTS
========================================== */

document.addEventListener(
"DOMContentLoaded",
()=>{

BXLanguage.translatePage();

}
);

/* ==========================================
EXAMPLE
========================================== */

/*

<h1 data-i18n="welcome"></h1>

<input
data-i18n-placeholder="search"
>

<span>
{{ __('welcome') }}
</span>

BXLanguage.setLanguage("ar");

*/

console.log(
"BX Multi Language Engine Loaded"
);
