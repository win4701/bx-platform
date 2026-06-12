"use strict";

/* ==========================================
BXS NETWORK CACHE SYSTEM
Version: 1.0.0

Features:
- Memory Cache
- TTL Support
- Auto Cleanup
- Tags
- Statistics
- API Cache
- Blockchain Cache
========================================== */

class BXCache {

constructor(){

this.store = new Map();

this.stats = {

hits:0,

misses:0,

sets:0,

deletes:0

};

this.startCleanup();

}

/* ==========================================
SET
========================================== */

set(
key,
value,
ttl = 300
){

const expiresAt =

Date.now() +
(ttl * 1000);

this.store.set(
key,
{
value,
expiresAt
}
);

this.stats.sets++;

return value;

}

/* ==========================================
GET
========================================== */

get(key){

const item =
this.store.get(key);

if(!item){

this.stats.misses++;

return null;

}

if(
Date.now() >
item.expiresAt
){

this.store.delete(key);

this.stats.misses++;

return null;

}

this.stats.hits++;

return item.value;

}

/* ==========================================
HAS
========================================== */

has(key){

return (
this.get(key) !== null
);

}

/* ==========================================
DELETE
========================================== */

delete(key){

this.stats.deletes++;

return this.store.delete(
key
);

}

/* ==========================================
CLEAR
========================================== */

clear(){

this.store.clear();

}

/* ==========================================
REMEMBER
========================================== */

async remember(
key,
ttl,
callback
){

const cached =
this.get(key);

if(cached){

return cached;

}

const result =
await callback();

this.set(
key,
result,
ttl
);

return result;

}

/* ==========================================
INCREMENT
========================================== */

increment(
key,
value = 1
){

const current =
this.get(key) || 0;

const next =
current + value;

this.set(
key,
next
);

return next;

}

/* ==========================================
DECREMENT
========================================== */

decrement(
key,
value = 1
){

const current =
this.get(key) || 0;

const next =
current - value;

this.set(
key,
next
);

return next;

}

/* ==========================================
KEYS
========================================== */

keys(){

return [
...this.store.keys()
];

}

/* ==========================================
SIZE
========================================== */

size(){

return this.store.size;

}

/* ==========================================
CLEANUP
========================================== */

cleanup(){

const now =
Date.now();

for(

const [key,item]

of this.store

){

if(
now >
item.expiresAt
){

this.store.delete(
key
);

}

}

}

/* ==========================================
AUTO CLEANUP
========================================== */

startCleanup(){

setInterval(()=>{

this.cleanup();

},60000);

}

/* ==========================================
STATS
========================================== */

info(){

return {

items:
this.store.size,

hits:
this.stats.hits,

misses:
this.stats.misses,

sets:
this.stats.sets,

deletes:
this.stats.deletes,

hitRate:

this.stats.hits +
this.stats.misses

?

(

this.stats.hits /

(

this.stats.hits +
this.stats.misses

)

*100

).toFixed(2)

:

0

};

}

/* ==========================================
API CACHE
========================================== */

apiKey(
method,
url
){

return `api:${method}:${url}`;

}

/* ==========================================
BLOCK CACHE
========================================== */

block(
height,
data
){

return this.set(

`block:${height}`,

data,

600

);

}

getBlock(height){

return this.get(

`block:${height}`

);

}

/* ==========================================
TRANSACTION CACHE
========================================== */

transaction(
hash,
data
){

return this.set(

`tx:${hash}`,

data,

600

);

}

getTransaction(hash){

return this.get(

`tx:${hash}`

);

}

/* ==========================================
WALLET CACHE
========================================== */

wallet(
address,
data
){

return this.set(

`wallet:${address}`,

data,

300

);

}

getWallet(address){

return this.get(

`wallet:${address}`

);

}

/* ==========================================
VALIDATOR CACHE
========================================== */

validator(
id,
data
){

return this.set(

`validator:${id}`,

data,

300

);

}

getValidator(id){

return this.get(

`validator:${id}`

);

}

/* ==========================================
PROJECT CACHE
========================================== */

project(
id,
data
){

return this.set(

`project:${id}`,

data,

300

);

}

getProject(id){

return this.get(

`project:${id}`

);

}

/* ==========================================
DAO CACHE
========================================== */

dao(
id,
data
){

return this.set(

`dao:${id}`,

data,

300

);

}

getDAO(id){

return this.get(

`dao:${id}`

);

}

/* ==========================================
MARKET CACHE
========================================== */

market(
pair,
data
){

return this.set(

`market:${pair}`,

data,

60

);

}

getMarket(pair){

return this.get(

`market:${pair}`

);

}

/* ==========================================
NETWORK STATS
========================================== */

network(data){

return this.set(

"network:stats",

data,

30

);

}

networkStats(){

return this.get(
"network:stats"
);

}

}

/* ==========================================
INSTANCE
========================================== */

const cache =
new BXCache();

/* ==========================================
MIDDLEWARE
========================================== */

function cacheMiddleware(
ttl = 60
){

return (

req,
res,
next

)=>{

const key =

`${req.method}:${req.originalUrl}`;

const cached =
cache.get(key);

if(cached){

return res.json(
cached
);

}

const original =
res.json;

res.json = function(data){

cache.set(
key,
data,
ttl
);

return original.call(
this,
data
);

};

next();

};

}

/* ==========================================
EXPORTS
========================================== */

module.exports = {

BXCache,

cache,

cacheMiddleware

};
