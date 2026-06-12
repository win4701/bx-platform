"use strict";

/* ==========================================
BXS NETWORK WEBSOCKET SERVER
Realtime Gateway

Modules:
- Chain
- Wallet
- Explorer
- Deploy
- DAO
- Bridge
- Identity
- Monitoring
- Launchpad
========================================== */

const { Server } =
require("socket.io");

/* ==========================================
CLASS
========================================== */

class BXWebSocketServer {

constructor(server){

this.server = server;

this.io = null;

this.clients =
new Map();

this.channels =
new Map();

this.stats = {

connections:0,

messages:0,

subscriptions:0

};

}

/* ==========================================
INIT
========================================== */

initialize(){

this.io =
new Server(
this.server,
{
cors:{
origin:"*",
methods:[
"GET",
"POST"
]
}
}
);

this.listen();

console.log(
"BX WebSocket Started"
);

return this.io;

}

/* ==========================================
LISTEN
========================================== */

listen(){

this.io.on(
"connection",
socket=>{

this.connect(socket);

}
);

}

/* ==========================================
CONNECT
========================================== */

connect(socket){

this.stats.connections++;

this.clients.set(
socket.id,
{
id:socket.id,
connectedAt:Date.now(),
channels:[]
}
);

console.log(
"WS Connected:",
socket.id
);

socket.emit(
"welcome",
{
network:"BXS Network",
status:"ONLINE"
}
);

this.registerEvents(
socket
);

}

/* ==========================================
EVENTS
========================================== */

registerEvents(socket){

socket.on(
"subscribe",
data=>{

this.subscribe(
socket,
data.channel
);

}
);

socket.on(
"unsubscribe",
data=>{

this.unsubscribe(
socket,
data.channel
);

}
);

socket.on(
"ping",
data=>{

socket.emit(
"pong",
{
time:Date.now(),
client:data
}
);

}
);

socket.on(
"auth",
data=>{

socket.authenticated=true;

socket.emit(
"auth:success",
{
success:true
}
);

}
);

socket.on(
"disconnect",
()=>{

this.disconnect(
socket
);

}
);

socket.onAny(
(event,data)=>{

this.stats.messages++;

console.log(
"[WS]",
event
);

}
);

}

/* ==========================================
SUBSCRIBE
========================================== */

subscribe(
socket,
channel
){

if(!channel)
return;

socket.join(channel);

const client=
this.clients.get(
socket.id
);

if(client){

client.channels.push(
channel
);

}

this.stats.subscriptions++;

socket.emit(
"subscribed",
{
channel
}
);

}

/* ==========================================
UNSUBSCRIBE
========================================== */

unsubscribe(
socket,
channel
){

socket.leave(channel);

socket.emit(
"unsubscribed",
{
channel
}
);

}

/* ==========================================
DISCONNECT
========================================== */

disconnect(socket){

this.clients.delete(
socket.id
);

console.log(
"WS Disconnected:",
socket.id
);

}

/* ==========================================
BROADCAST
========================================== */

broadcast(
event,
payload={}
){

this.io.emit(
event,
payload
);

}

/* ==========================================
CHANNEL EMIT
========================================== */

channel(
name,
event,
payload={}
){

this.io.to(name)
.emit(
event,
payload
);

}

/* ==========================================
CHAIN
========================================== */

block(block){

this.channel(

"chain",

"chain:block",

block

);

}

transaction(tx){

this.channel(

"chain",

"chain:transaction",

tx

);

}

/* ==========================================
WALLET
========================================== */

walletUpdate(data){

this.channel(

"wallet",

"wallet:update",

data

);

}

/* ==========================================
EXPLORER
========================================== */

explorerUpdate(data){

this.channel(

"explorer",

"explorer:update",

data

);

}

/* ==========================================
DAO
========================================== */

proposal(data){

this.channel(

"dao",

"dao:proposal",

data

);

}

vote(data){

this.channel(

"dao",

"dao:vote",

data

);

}

/* ==========================================
BRIDGE
========================================== */

bridgeTransfer(data){

this.channel(

"bridge",

"bridge:transfer",

data

);

}

/* ==========================================
IDENTITY
========================================== */

identity(data){

this.channel(

"identity",

"identity:update",

data

);

}

/* ==========================================
LAUNCHPAD
========================================== */

launchpad(data){

this.channel(

"launchpad",

"launchpad:update",

data

);

}

/* ==========================================
MONITORING
========================================== */

monitoring(data){

this.channel(

"monitoring",

"monitoring:update",

data

);

}

/* ==========================================
NOTIFICATION
========================================== */

notify(message){

this.broadcast(

"notification",

{

message,

time:Date.now()

}

);

}

/* ==========================================
HEARTBEAT
========================================== */

heartbeat(){

setInterval(()=>{

this.broadcast(
"heartbeat",
{
time:Date.now()
}
);

},15000);

}

/* ==========================================
REALTIME DEMO
========================================== */

simulate(){

setInterval(()=>{

this.channel(
"chain",
"chain:update",
{

height:
Math.floor(
Math.random()*1000000
),

tps:
Math.floor(
Math.random()*5000
)

}
);

},5000);

}

/* ==========================================
STATS
========================================== */

info(){

return {

clients:
this.clients.size,

connections:
this.stats.connections,

messages:
this.stats.messages,

subscriptions:
this.stats.subscriptions

};

}

}

/* ==========================================
FACTORY
========================================== */

function createWebSocket(
server
){

const ws =
new BXWebSocketServer(
server
);

ws.initialize();

ws.heartbeat();

ws.simulate();

return ws;

}

/* ==========================================
EXPORT
========================================== */

module.exports = {

BXWebSocketServer,

createWebSocket

};
