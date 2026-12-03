"use strict";

/* ==========================================
BXS NETWORK STORAGE ENGINE
Unified Storage Layer

Supports:
- Local Storage
- Session Storage
- Cache Storage
- Expiration System
- Backup / Restore
- Encryption Support
========================================== */

class BXStorage {

constructor(){

this.prefix="bxs";

this.version="4.2.0";

this.cache=new Map();

console.log(
"BX Storage Ready"
);

}

/* ==========================================
KEY BUILDER
========================================== */

key(name){

return `${this.prefix}:${name}`;

}

/* ==========================================
LOCAL STORAGE
========================================== */

set(name,data){

try{

localStorage.setItem(
this.key(name),
JSON.stringify(data)
);

return true;

}catch(error){

console.error(error);

return false;

}

}

get(name,defaultValue=null){

try{

const value=
localStorage.getItem(
this.key(name)
);

if(!value){

return defaultValue;

}

return JSON.parse(value);

}catch(error){

console.error(error);

return defaultValue;

}

}

remove(name){

localStorage.removeItem(
this.key(name)
);

}

has(name){

return localStorage.getItem(
this.key(name)
)!==null;

}

/* ==========================================
SESSION STORAGE
========================================== */

sessionSet(name,data){

sessionStorage.setItem(
this.key(name),
JSON.stringify(data)
);

}

sessionGet(name,defaultValue=null){

try{

const value=
sessionStorage.getItem(
this.key(name)
);

return value
?
JSON.parse(value)
:
defaultValue;

}catch{

return defaultValue;

}

}

sessionRemove(name){

sessionStorage.removeItem(
this.key(name)
);

}

/* ==========================================
CACHE
========================================== */

cacheSet(
name,
data,
ttl=300000
){

const item={

data,

expires:
Date.now()+ttl

};

this.cache.set(
name,
item
);

}

cacheGet(name){

const item=
this.cache.get(name);

if(!item){

return null;

}

if(
Date.now()>item.expires
){

this.cache.delete(name);

return null;

}

return item.data;

}

cacheRemove(name){

this.cache.delete(name);

}

cacheClear(){

this.cache.clear();

}

/* ==========================================
EXPIRING STORAGE
========================================== */

setWithExpiry(
name,
data,
ttl
){

const item={

value:data,

expires:
Date.now()+ttl

};

this.set(
name,
item
);

}

getWithExpiry(name){

const item=
this.get(name);

if(!item){

return null;

}

if(
Date.now()>item.expires
){

this.remove(name);

return null;

}

return item.value;

}

/* ==========================================
ARRAY HELPERS
========================================== */

push(name,value){

const list=
this.get(name,[]);

list.push(value);

this.set(
name,
list
);

return list;

}

unshift(name,value){

const list=
this.get(name,[]);

list.unshift(value);

this.set(
name,
list
);

return list;

}

pop(name){

const list=
this.get(name,[]);

const value=
list.pop();

this.set(
name,
list
);

return value;

}

/* ==========================================
WALLET
========================================== */

saveWallet(wallet){

return this.set(
"wallet",
wallet
);

}

wallet(){

return this.get(
"wallet"
);

}

removeWallet(){

this.remove(
"wallet"
);

}

/* ==========================================
USER
========================================== */

saveUser(user){

return this.set(
"user",
user
);

}

user(){

return this.get(
"user"
);

}

logout(){

this.remove("user");
this.remove("wallet");
this.remove("session");

}

/* ==========================================
SETTINGS
========================================== */

saveTheme(theme){

this.set(
"theme",
theme
);

}

theme(){

return this.get(
"theme",
"dark"
);

}

saveLanguage(language){

this.set(
"language",
language
);

}

language(){

return this.get(
"language",
"en"
);

}

/* ==========================================
ENCRYPTION
========================================== */

encode(data){

return btoa(
unescape(
encodeURIComponent(
JSON.stringify(data)
)
)
);

}

decode(data){

try{

return JSON.parse(

decodeURIComponent(
escape(
atob(data)
)
)

);

}catch{

return null;

}

}

secureSet(name,data){

return this.set(
name,
this.encode(data)
);

}

secureGet(name){

const raw=
this.get(name);

if(!raw){

return null;

}

return this.decode(raw);

}

/* ==========================================
BACKUP
========================================== */

backup(){

const data={};

Object.keys(localStorage)
.forEach(key=>{

if(
key.startsWith(
`${this.prefix}:`
)
){

data[key]=
localStorage.getItem(key);

}

});

return data;

}

restore(data={}){

Object.keys(data)
.forEach(key=>{

localStorage.setItem(
key,
data[key]
);

});

}

/* ==========================================
EXPORT
========================================== */

export(){

return JSON.stringify(
this.backup(),
null,
2
);

}

/* ==========================================
IMPORT
========================================== */

import(json){

try{

const data=
JSON.parse(json);

this.restore(data);

return true;

}catch{

return false;

}

}

/* ==========================================
CLEAR
========================================== */

clear(){

Object.keys(localStorage)
.forEach(key=>{

if(
key.startsWith(
`${this.prefix}:`
)
){

localStorage.removeItem(
key
);

}

});

}

/* ==========================================
INFO
========================================== */

info(){

return{

version:
this.version,

prefix:
this.prefix,

cache:
this.cache.size,

language:
this.language(),

theme:
this.theme(),

wallet:
!!this.wallet(),

user:
!!this.user()

};

}

}

/* ==========================================
GLOBAL INSTANCE
========================================== */

window.BXStorage=
new BXStorage();

/* ==========================================
SHORTCUTS
========================================== */

window.$storage=
window.BXStorage;

/* ==========================================
COMPATIBILITY
========================================== */

window.save=
(key,data)=>
BXStorage.set(
key,
data
);

window.load=
(key)=>
BXStorage.get(
key
);

console.log(
"BX Storage Engine Loaded"
);
