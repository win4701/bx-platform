"use strict";

/* ==========================================
BXS NETWORK API
Monitoring API Client

Version: 1.0.0

Features:
- Network Monitoring
- Node Monitoring
- Validator Monitoring
- Performance Metrics
- Logs
- Alerts
- Health Checks
========================================== */

class BXMonitoringAPI {

constructor(config = {}){

this.baseURL =
config.baseURL ||
window.BX_API_URL ||
"http://localhost:3000/api/v1";

this.timeout =
config.timeout ||
15000;

}

/* ==========================================
HTTP CLIENT
========================================== */

async request(
method,
endpoint,
data = null
){

const controller =
new AbortController();

const timer =
setTimeout(
()=>controller.abort(),
this.timeout
);

try{

const options = {

method,

signal:
controller.signal,

headers:{
"Content-Type":
"application/json"
}

};

if(data){

options.body =
JSON.stringify(data);

}

const response =
await fetch(
`${this.baseURL}${endpoint}`,
options
);

clearTimeout(timer);

const result =
await response.json();

return {

success:
response.ok,

status:
response.status,

data:
result

};

}catch(error){

clearTimeout(timer);

return {

success:false,

error:
error.message

};

}

}

/* ==========================================
NETWORK
========================================== */

async network(){

return this.request(
"GET",
"/monitoring"
);

}

async health(){

return this.request(
"GET",
"/health"
);

}

async status(){

return this.request(
"GET",
"/chain/status"
);

}

/* ==========================================
NODES
========================================== */

async nodes(){

return this.request(
"GET",
"/monitoring/nodes"
);

}

async node(id){

return this.request(
"GET",
`/monitoring/nodes/${id}`
);

}

async nodeHealth(id){

return this.request(
"GET",
`/monitoring/nodes/${id}/health`
);

}

async nodeMetrics(id){

return this.request(
"GET",
`/monitoring/nodes/${id}/metrics`
);

}

/* ==========================================
VALIDATORS
========================================== */

async validators(){

return this.request(
"GET",
"/validators"
);

}

async validator(id){

return this.request(
"GET",
`/validators/${id}`
);

}

async validatorPerformance(id){

return this.request(
"GET",
`/validators/performance/${id}`
);

}

async validatorHealth(id){

return this.request(
"GET",
`/validators/health/${id}`
);

}

/* ==========================================
BLOCKCHAIN
========================================== */

async blocks(){

return this.request(
"GET",
"/chain/blocks"
);

}

async latestBlock(){

return this.request(
"GET",
"/chain/latest-block"
);

}

async transactions(){

return this.request(
"GET",
"/chain/transactions"
);

}

async tps(){

return this.request(
"GET",
"/monitoring/tps"
);

}

/* ==========================================
DATABASE
========================================== */

async database(){

return this.request(
"GET",
"/monitoring/database"
);

}

async databaseStats(){

return this.request(
"GET",
"/monitoring/database/stats"
);

}

/* ==========================================
CACHE
========================================== */

async cache(){

return this.request(
"GET",
"/monitoring/cache"
);

}

async cacheStats(){

return this.request(
"GET",
"/monitoring/cache/stats"
);

}

/* ==========================================
SCHEDULER
========================================== */

async scheduler(){

return this.request(
"GET",
"/monitoring/scheduler"
);

}

async jobs(){

return this.request(
"GET",
"/monitoring/scheduler/jobs"
);

}

/* ==========================================
LOGS
========================================== */

async logs(){

return this.request(
"GET",
"/monitoring/logs"
);

}

async logsByLevel(level){

return this.request(
"GET",
`/monitoring/logs/${level}`
);

}

/* ==========================================
ALERTS
========================================== */

async alerts(){

return this.request(
"GET",
"/monitoring/alerts"
);

}

async alert(id){

return this.request(
"GET",
`/monitoring/alerts/${id}`
);

}

async acknowledgeAlert(id){

return this.request(
"POST",
`/monitoring/alerts/${id}/ack`
);

}

/* ==========================================
PERFORMANCE
========================================== */

async cpu(){

return this.request(
"GET",
"/monitoring/cpu"
);

}

async memory(){

return this.request(
"GET",
"/monitoring/memory"
);

}

async disk(){

return this.request(
"GET",
"/monitoring/disk"
);

}

async uptime(){

return this.request(
"GET",
"/monitoring/uptime"
);

}

/* ==========================================
SEARCH
========================================== */

async search(query){

return this.request(
"GET",
`/monitoring/search/${encodeURIComponent(query)}`
);

}

/* ==========================================
CACHE LAYER
========================================== */

cacheData(key,data){

localStorage.setItem(
`bx-monitoring-api-${key}`,
JSON.stringify(data)
);

}

cached(key){

const value =
localStorage.getItem(
`bx-monitoring-api-${key}`
);

if(!value){

return null;

}

return JSON.parse(value);

}

clearCache(){

Object.keys(localStorage)
.forEach(key=>{

if(
key.startsWith(
"bx-monitoring-api-"
)
){

localStorage.removeItem(key);

}

});

}

/* ==========================================
FORMATTERS
========================================== */

formatBytes(bytes){

if(!bytes)
return "0 B";

const units =

["B","KB","MB","GB","TB"];

let index = 0;

let size = bytes;

while(
size >= 1024 &&
index < units.length - 1
){

size /= 1024;

index++;

}

return `${size.toFixed(2)} ${units[index]}`;

}

formatPercentage(value){

return `${Number(value)
.toFixed(2)}%`;

}

formatUptime(seconds){

const days =
Math.floor(seconds / 86400);

const hours =
Math.floor(
(seconds % 86400) / 3600
);

const minutes =
Math.floor(
(seconds % 3600) / 60
);

return `${days}d ${hours}h ${minutes}m`;

}

/* ==========================================
INFO
========================================== */

info(){

return {

name:
"BX Monitoring API",

version:
"1.0.0",

baseURL:
this.baseURL,

timeout:
this.timeout

};

}

}

/* ==========================================
INSTANCE
========================================== */

const BXMonitoringAPIClient =
new BXMonitoringAPI();

/* ==========================================
EXPORTS
========================================== */

window.BXMonitoringAPI =
BXMonitoringAPIClient;

window.BXMonitoringAPIClass =
BXMonitoringAPI;

/* ==========================================
READY
========================================== */

console.log(
"BX Monitoring API Ready"
);
