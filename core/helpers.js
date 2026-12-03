"use strict";

/* ==========================================
BXS NETWORK HELPERS
Global Utility Library

Used By:
- BX Chain
- BX Wallet
- BX Explorer
- BX Deploy
- BX Launchpad
- BX Governance
- BX Bridge
- BX Identity
- BX Monitoring
- BX Studio
========================================== */

class BXHelpers {

constructor(){

this.version="4.2.0";

}

/* ==========================================
STRINGS
========================================== */

capitalize(text=""){

return text.charAt(0)
.toUpperCase() +
text.slice(1);

}

slug(text=""){

return text
.toLowerCase()
.trim()
.replace(/\s+/g,"-")
.replace(/[^\w\-]+/g,"");

}

truncate(
text="",
length=50
){

if(text.length<=length)
return text;

return text.substring(
0,
length
)+"...";

}

short(
value="",
size=8
){

if(!value)
return "";

return (

value.substring(0,size)+
"..." +
value.substring(
value.length-size
)

);

}

/* ==========================================
NUMBERS
========================================== */

formatNumber(value=0){

return Number(value)
.toLocaleString();

}

formatCurrency(
value=0,
symbol="BX"
){

return `${this.formatNumber(value)} ${symbol}`;

}

random(
min=1,
max=100
){

return Math.floor(

Math.random()*
(max-min+1)

)+min;

}

percent(
part,
total
){

if(total===0)
return 0;

return (

(part/total)*100

).toFixed(2);

}

/* ==========================================
DATES
========================================== */

now(){

return Date.now();

}

timestamp(){

return Math.floor(
Date.now()/1000
);

}

date(
value=Date.now()
){

return new Date(value)
.toLocaleDateString();

}

time(
value=Date.now()
){

return new Date(value)
.toLocaleTimeString();

}

datetime(
value=Date.now()
){

return new Date(value)
.toLocaleString();

}

timeAgo(timestamp){

const seconds=
Math.floor(

(Date.now()-timestamp)
/1000

);

if(seconds<60)
return `${seconds}s ago`;

if(seconds<3600)
return `${Math.floor(
seconds/60
)}m ago`;

if(seconds<86400)
return `${Math.floor(
seconds/3600
)}h ago`;

return `${Math.floor(
seconds/86400
)}d ago`;

}

/* ==========================================
ID GENERATORS
========================================== */

uuid(){

return (

Date.now()
.toString(36)+

Math.random()
.toString(36)
.substring(2)

);

}

wallet(){

const chars=

"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

let output="bx";

for(
let i=0;
i<40;
i++
){

output+=
chars.charAt(

Math.floor(
Math.random()*
chars.length
)

);

}

return output;

}

contract(){

const chars=

"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

let output="xb";

for(
let i=0;
i<40;
i++
){

output+=
chars.charAt(

Math.floor(
Math.random()*
chars.length
)

);

}

return output;

}

tokenId(){

return (

"BXT-"+

Date.now()+

"-"+

this.random(
1000,
9999
)

);

}

/* ==========================================
ARRAYS
========================================== */

unique(array=[]){

return [...new Set(array)];

}

shuffle(array=[]){

return [...array]
.sort(
()=>Math.random()-0.5
);

}

last(array=[]){

return array[
array.length-1
];

}

chunk(
array=[],
size=10
){

const result=[];

for(
let i=0;
i<array.length;
i+=size
){

result.push(

array.slice(
i,
i+size
)

);

}

return result;

}

/* ==========================================
OBJECTS
========================================== */

clone(data){

return JSON.parse(
JSON.stringify(data)
);

}

merge(
a={},
b={}
){

return {

...a,
...b

};

}

isEmpty(object={}){

return Object.keys(
object
).length===0;

}

/* ==========================================
VALIDATION
========================================== */

isEmail(email){

return /^[^\s@]+@[^\s@]+\.[^\s@]+$/
.test(email);

}

isWallet(address){

return /^bx[a-zA-Z0-9]{40}$/
.test(address);

}

isContract(address){

return /^xb[a-zA-Z0-9]{40}$/
.test(address);

}

isUrl(url){

try{

new URL(url);

return true;

}catch{

return false;

}

}

/* ==========================================
COPY
========================================== */

async copy(text){

try{

await navigator.clipboard
.writeText(text);

BX?.notify?.(
"Copied",
"success"
);

return true;

}catch{

return false;

}

}

/* ==========================================
DOWNLOAD
========================================== */

download(
filename,
content
){

const blob=
new Blob(
[content]
);

const url=
URL.createObjectURL(
blob
);

const link=
document.createElement(
"a"
);

link.href=url;
link.download=filename;

document.body
.appendChild(link);

link.click();

link.remove();

}

/* ==========================================
JSON
========================================== */

json(data){

return JSON.stringify(
data,
null,
2
);

}

parse(json){

try{

return JSON.parse(
json
);

}catch{

return null;

}

}

/* ==========================================
QUERY
========================================== */

query(name){

const params=
new URLSearchParams(
window.location.search
);

return params.get(name);

}

/* ==========================================
DEVICE
========================================== */

mobile(){

return window.innerWidth<768;

}

tablet(){

return (
window.innerWidth>=768 &&
window.innerWidth<1200
);

}

desktop(){

return window.innerWidth>=1200;

}

/* ==========================================
NETWORK
========================================== */

online(){

return navigator.onLine;

}

/* ==========================================
FILE
========================================== */

fileSize(bytes){

if(bytes<1024)
return bytes+" B";

if(bytes<1048576)
return (
bytes/1024
).toFixed(2)+" KB";

if(bytes<1073741824)
return (
bytes/1048576
).toFixed(2)+" MB";

return (
bytes/1073741824
).toFixed(2)+" GB";

}

/* ==========================================
DEBUG
========================================== */

info(){

return {

version:
this.version,

online:
this.online(),

mobile:
this.mobile(),

language:
navigator.language

};

}

}

/* ==========================================
GLOBAL INSTANCE
========================================== */

window.BXHelpers=
new BXHelpers();

/* ==========================================
SHORTCUTS
========================================== */

window.$helpers=
window.BXHelpers;

window.$h=
window.BXHelpers;

console.log(
"BX Helpers Ready"
);
