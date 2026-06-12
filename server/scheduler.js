"use strict";

/* ==========================================
BXS NETWORK SCHEDULER
Cron & Background Jobs Engine

Version: 1.0.0

Modules:
- Blockchain
- Validators
- Treasury
- DAO
- Monitoring
- Cache
- Backup
========================================== */

const EventEmitter =
require("events");

/* ==========================================
SCHEDULER
========================================== */

class BXScheduler extends EventEmitter {

constructor(){

super();

this.jobs =
new Map();

this.history = [];

this.running = false;

}

/* ==========================================
REGISTER JOB
========================================== */

register(
name,
interval,
handler
){

this.jobs.set(
name,
{
name,
interval,
handler,
timer:null,
runs:0,
lastRun:null,
enabled:true
}
);

return this;

}

/* ==========================================
START JOB
========================================== */

startJob(name){

const job =
this.jobs.get(name);

if(!job) return false;

if(job.timer)
clearInterval(job.timer);

job.timer =
setInterval(
async()=>{

try{

job.runs++;
job.lastRun=
Date.now();

await job.handler();

this.history.unshift({

job:name,

success:true,

time:Date.now()

});

this.emit(
"job:success",
name
);

}catch(error){

console.error(
`Job Error [${name}]`,
error
);

this.history.unshift({

job:name,

success:false,

error:error.message,

time:Date.now()

});

this.emit(
"job:error",
{
name,
error
}
);

}

},
job.interval
);

return true;

}

/* ==========================================
START ALL
========================================== */

start(){

if(this.running)
return;

this.running=true;

for(
const [name]
of this.jobs
){

this.startJob(name);

}

console.log(
"BX Scheduler Started"
);

}

/* ==========================================
STOP
========================================== */

stop(){

for(
const [,job]
of this.jobs
){

if(job.timer){

clearInterval(
job.timer
);

}

}

this.running=false;

}

/* ==========================================
STOP JOB
========================================== */

stopJob(name){

const job=
this.jobs.get(name);

if(
job &&
job.timer
){

clearInterval(
job.timer
);

}

}

/* ==========================================
RUN NOW
========================================== */

async run(name){

const job=
this.jobs.get(name);

if(!job)
return false;

await job.handler();

return true;

}

/* ==========================================
INFO
========================================== */

info(){

return {

running:
this.running,

jobs:
this.jobs.size,

history:
this.history.length

};

}

/* ==========================================
LIST
========================================== */

list(){

return Array.from(

this.jobs.values()

).map(job=>({

name:
job.name,

interval:
job.interval,

runs:
job.runs,

lastRun:
job.lastRun

}));

}

}

/* ==========================================
INSTANCE
========================================== */

const scheduler =
new BXScheduler();

/* ==========================================
BLOCKCHAIN JOBS
========================================== */

scheduler.register(

"block-generator",

10000,

async()=>{

console.log(
"[CHAIN] New Block"
);

/* generate block */

}

);

scheduler.register(

"validator-rewards",

60000,

async()=>{

console.log(
"[VALIDATOR] Rewards"
);

/* distribute rewards */

}

);

/* ==========================================
DAO
========================================== */

scheduler.register(

"dao-execution",

30000,

async()=>{

console.log(
"[DAO] Execute Proposals"
);

}

);

/* ==========================================
TREASURY
========================================== */

scheduler.register(

"treasury-update",

60000,

async()=>{

console.log(
"[TREASURY] Sync"
);

}

);

/* ==========================================
CACHE
========================================== */

scheduler.register(

"cache-cleanup",

300000,

async()=>{

try{

const { cache } =
require("./cache");

cache.cleanup();

console.log(
"[CACHE] Cleaned"
);

}catch(error){

console.error(error);

}

}

);

/* ==========================================
MONITORING
========================================== */

scheduler.register(

"node-monitor",

15000,

async()=>{

console.log(
"[MONITORING] Node Health"
);

}

);

/* ==========================================
MARKET
========================================== */

scheduler.register(

"market-update",

20000,

async()=>{

console.log(
"[MARKET] Update Prices"
);

}

);

/* ==========================================
BACKUP
========================================== */

scheduler.register(

"database-backup",

3600000,

async()=>{

console.log(
"[BACKUP] Database Backup"
);

}

);

/* ==========================================
LOG CLEANUP
========================================== */

scheduler.register(

"log-cleanup",

86400000,

async()=>{

console.log(
"[LOGS] Cleanup"
);

}

);

/* ==========================================
EXPORTS
========================================== */

module.exports = {

BXScheduler,

scheduler

};
