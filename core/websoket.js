"use strict";

/* ==========================================
BXS NETWORK WEBSOCKET ENGINE
Realtime Layer For Entire Ecosystem
BX Chain • Wallet • Explorer • DAO
Bridge • Identity • Monitoring
========================================== */

class BXWebSocket {

constructor(config={}){

this.url=
config.url ||
"ws://localhost:3001";

this.protocols=
config.protocols || [];

this.reconnect=true;

this.reconnectDelay=3000;

this.maxReconnectAttempts=999999;

this.reconnectAttempts=0;

this.connected=false;

this.socket=null;

this.channels={};

this.listeners={};

this.queue=[];

this.stats={

connectedAt:null,

messagesSent:0,

messagesReceived:0,

reconnects:0,

latency:0

};

this.connect();

}

/* ==========================================
CONNECT
========================================== */

connect(){

try{

if(
typeof WebSocket ===
"undefined"
){

console.warn(
"WebSocket Unsupported"
);

return;

}

this.socket=
new WebSocket(
this.url,
this.protocols
);

this.bind();

}catch(error){

console.error(
error
);

}

}

bind(){

this.socket.onopen=
event=>{

this.connected=true;

this.reconnectAttempts=0;

this.stats.connectedAt=
Date.now();

this.flushQueue();

this.emit(
"open",
event
);

this.log(
"Connected"
);

};

this.socket.onmessage=
event=>{

this.stats.messagesReceived++;

this.handleMessage(
event.data
);

};

this.socket.onerror=
event=>{

this.emit(
"error",
event
);

};

this.socket.onclose=
event=>{

this.connected=false;

this.emit(
"close",
event
);

this.log(
"Disconnected"
);

if(
this.reconnect
){

this.reconnectSocket();

}

};

}

/* ==========================================
RECONNECT
========================================== */

reconnectSocket(){

if(

this.reconnectAttempts >=
this.maxReconnectAttempts

){

return;

}

this.reconnectAttempts++;

this.stats.reconnects++;

setTimeout(()=>{

this.connect();

},this.reconnectDelay);

}

/* ==========================================
SEND
========================================== */

send(
type,
payload={}
){

const message={

id:this.uuid(),

type,

payload,

timestamp:
Date.now()

};

if(
!this.connected
){

this.queue.push(
message
);

return false;

}

this.socket.send(
JSON.stringify(
message
)
);

this.stats.messagesSent++;

return true;

}

flushQueue(){

while(
this.queue.length
){

const item=
this.queue.shift();

this.send(
item.type,
item.payload
);

}

}

/* ==========================================
MESSAGE HANDLER
========================================== */

handleMessage(raw){

try{

const data=
JSON.parse(raw);

if(
data.channel
){

this.emit(
data.channel,
data
);

}

if(
data.type
){

this.emit(
data.type,
data
);

}

this.emit(
"message",
data
);

}catch(error){

console.error(
error
);

}

}

/* ==========================================
EVENT BUS
========================================== */

on(
event,
callback
){

if(
!this.listeners[event]
){

this.listeners[event]=[];

}

this.listeners[event]
.push(callback);

}

off(
event,
callback
){

if(
!this.listeners[event]
)return;

this.listeners[event]=

this.listeners[event]
.filter(
fn=>fn!==callback
);

}

emit(
event,
data
){

if(
!this.listeners[event]
)return;

this.listeners[event]
.forEach(fn=>{

try{

fn(data);

}catch(error){

console.error(
error
);

}

});

}

/* ==========================================
CHANNELS
========================================== */

subscribe(channel){

this.channels[channel]=true;

return this.send(
"subscribe",
{
channel
}
);

}

unsubscribe(channel){

delete this.channels[channel];

return this.send(
"unsubscribe",
{
channel
}
);

}

/* ==========================================
NETWORK CHANNELS
========================================== */

subscribeChain(){

return this.subscribe(
"chain"
);

}

subscribeWallet(){

return this.subscribe(
"wallet"
);

}

subscribeExplorer(){

return this.subscribe(
"explorer"
);

}

subscribeBridge(){

return this.subscribe(
"bridge"
);

}

subscribeDAO(){

return this.subscribe(
"dao"
);

}

subscribeIdentity(){

return this.subscribe(
"identity"
);

}

subscribeMonitoring(){

return this.subscribe(
"monitoring"
);

}

subscribeLaunchpad(){

return this.subscribe(
"launchpad"
);

}

/* ==========================================
HEARTBEAT
========================================== */

heartbeat(){

return this.send(
"ping",
{
time:Date.now()
}
);

}

startHeartbeat(){

setInterval(()=>{

if(
this.connected
){

this.heartbeat();

}

},15000);

}

/* ==========================================
LATENCY
========================================== */

measureLatency(){

const start=
Date.now();

this.send(
"latency",
{
start
}
);

this.on(
"latency",
data=>{

this.stats.latency=

Date.now()-
data.payload.start;

});

}

/* ==========================================
AUTH
========================================== */

authenticate(token){

return this.send(
"auth",
{
token
}
);

}

/* ==========================================
STATE SYNC
========================================== */

syncState(){

if(
window.BXState
){

this.send(
"state:sync",
BXState.get()
);

}

}

/* ==========================================
UTILS
========================================== */

uuid(){

return(

Date.now()
.toString(36)+

Math.random()
.toString(36)
.substring(2)

);

}

status(){

return{

connected:
this.connected,

attempts:
this.reconnectAttempts,

stats:
this.stats,

channels:
Object.keys(
this.channels
)

};

}

disconnect(){

this.reconnect=false;

if(
this.socket
){

this.socket.close();

}

}

log(message){

console.log(
"[BX-WS]",
message
);

}

}

/* ==========================================
GLOBAL INSTANCE
========================================== */

window.BXWS=
new BXWebSocket({

url:
window.BX_WS_URL ||
"ws://localhost:3001"

});

/* ==========================================
AUTO CHANNELS
========================================== */

BXWS.on(
"open",
()=>{

BXWS.subscribeChain();
BXWS.subscribeWallet();
BXWS.subscribeExplorer();
BXWS.subscribeBridge();
BXWS.subscribeDAO();
BXWS.subscribeIdentity();
BXWS.subscribeMonitoring();
BXWS.subscribeLaunchpad();

BXWS.startHeartbeat();

});

/* ==========================================
STATE INTEGRATION
========================================== */

BXWS.on(
"chain:update",
data=>{

if(
window.BXState
){

BXState.update(
"chain",
data.payload
);

}

});

BXWS.on(
"wallet:update",
data=>{

if(
window.BXState
){

BXState.update(
"wallet",
data.payload
);

}

});

BXWS.on(
"bridge:update",
data=>{

if(
window.BXState
){

BXState.update(
"bridge",
data.payload
);

}

});

BXWS.on(
"monitoring:update",
data=>{

if(
window.BXState
){

BXState.update(
"monitoring",
data.payload
);

}

});

/* ==========================================
HELPERS
========================================== */

window.$ws=
window.BXWS;

/* ==========================================
READY
========================================== */

console.log(
"BX WebSocket Engine Ready"
);
