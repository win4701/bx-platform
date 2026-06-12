"use strict";

/* ==========================================
BXS NETWORK LOGGER
Enterprise Logging System

Version: 1.0.0

Log Types:
- info
- success
- warning
- error
- debug
- audit
- chain
- validator
- api
- security
========================================== */

const fs = require("fs");
const path = require("path");

/* ==========================================
CONFIG
========================================== */

const LOG_DIR = path.join(
process.cwd(),
"logs"
);

const MAX_HISTORY = 5000;

/* ==========================================
CREATE LOG DIRECTORY
========================================== */

if(
!fs.existsSync(LOG_DIR)
){

fs.mkdirSync(
LOG_DIR,
{
recursive:true
}
);

}

/* ==========================================
LOGGER
========================================== */

class BXLogger {

constructor(){

this.history=[];

this.levels={

INFO:"INFO",

SUCCESS:"SUCCESS",

WARNING:"WARNING",

ERROR:"ERROR",

DEBUG:"DEBUG",

AUDIT:"AUDIT",

CHAIN:"CHAIN",

VALIDATOR:"VALIDATOR",

API:"API",

SECURITY:"SECURITY"

};

}

/* ==========================================
TIMESTAMP
========================================== */

timestamp(){

return new Date()
.toISOString();

}

/* ==========================================
FORMAT
========================================== */

format(
level,
message,
meta={}
){

return {

id:
Date.now()+"-"+Math.random(),

timestamp:
this.timestamp(),

level,

message,

meta

};

}

/* ==========================================
WRITE
========================================== */

write(
level,
message,
meta={}
){

const log =
this.format(
level,
message,
meta
);

this.history.unshift(
log
);

if(
this.history.length >
MAX_HISTORY
){

this.history.pop();

}

console.log(

`[${log.timestamp}]`,
`[${level}]`,
message

);

this.save(log);

return log;

}

/* ==========================================
SAVE FILE
========================================== */

save(log){

const file =

path.join(
LOG_DIR,
`${this.today()}.log`
);

const line =

JSON.stringify(log)
+"\n";

fs.appendFile(
file,
line,
()=>{}
);

}

/* ==========================================
DATE FILE
========================================== */

today(){

const date=
new Date();

return (

date.getFullYear()+
"-"+
String(
date.getMonth()+1
).padStart(2,"0")+
"-"+
String(
date.getDate()
).padStart(2,"0")

);

}

/* ==========================================
LEVELS
========================================== */

info(
message,
meta={}
){

return this.write(
this.levels.INFO,
message,
meta
);

}

success(
message,
meta={}
){

return this.write(
this.levels.SUCCESS,
message,
meta
);

}

warning(
message,
meta={}
){

return this.write(
this.levels.WARNING,
message,
meta
);

}

error(
message,
meta={}
){

return this.write(
this.levels.ERROR,
message,
meta
);

}

debug(
message,
meta={}
){

return this.write(
this.levels.DEBUG,
message,
meta
);

}

/* ==========================================
AUDIT
========================================== */

audit(
action,
user,
meta={}
){

return this.write(

this.levels.AUDIT,

action,

{

user,

...meta

}

);

}

/* ==========================================
API
========================================== */

api(
req,
status=200
){

return this.write(

this.levels.API,

`${req.method} ${req.originalUrl}`,

{

status,

ip:req.ip,

agent:
req.headers[
"user-agent"
]

}

);

}

/* ==========================================
BLOCKCHAIN
========================================== */

block(block){

return this.write(

this.levels.CHAIN,

"New Block",

block

);

}

transaction(tx){

return this.write(

this.levels.CHAIN,

"Transaction",

tx

);

}

/* ==========================================
VALIDATORS
========================================== */

validator(
event,
data={}
){

return this.write(

this.levels.VALIDATOR,

event,

data

);

}

/* ==========================================
SECURITY
========================================== */

security(
event,
data={}
){

return this.write(

this.levels.SECURITY,

event,

data

);

}

/* ==========================================
SEARCH
========================================== */

search(keyword){

return this.history.filter(
log=>

JSON.stringify(log)
.toLowerCase()
.includes(
keyword.toLowerCase()
)

);

}

/* ==========================================
FILTER
========================================== */

filter(level){

return this.history.filter(
log=>
log.level===level
);

}

/* ==========================================
STATS
========================================== */

stats(){

const stats={};

Object.values(
this.levels
).forEach(level=>{

stats[level]=

this.history.filter(
item=>
item.level===level
).length;

});

return {

total:
this.history.length,

levels:
stats

};

}

/* ==========================================
EXPORT
========================================== */

export(){

return JSON.stringify(
this.history,
null,
2
);

}

/* ==========================================
CLEAR
========================================== */

clear(){

this.history=[];

}

/* ==========================================
MIDDLEWARE
========================================== */

middleware(){

return (

req,
res,
next

)=>{

const start=
Date.now();

res.on(
"finish",
()=>{

this.api(
req,
res.statusCode
);

this.debug(
"Request Time",
{

url:
req.originalUrl,

duration:
Date.now()-start

}

);

}
);

next();

};

}

}

/* ==========================================
INSTANCE
========================================== */

const logger =
new BXLogger();

/* ==========================================
EXPORTS
========================================== */

module.exports = {

BXLogger,

logger

};
