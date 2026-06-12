"use strict";

/* ==========================================
BXS NETWORK SERVER
Main Backend Gateway

Node.js + Express.js
========================================== */

const express=require("express");
const http=require("http");
const cors=require("cors");
const helmet=require("helmet");
const compression=require("compression");
const morgan=require("morgan");
const dotenv=require("dotenv");
const path=require("path");
const {Server}=require("socket.io");

dotenv.config();

/* ==========================================
APP
========================================== */

const app=express();

const server=
http.createServer(app);

const io=
new Server(server,{
cors:{
origin:"*",
methods:["GET","POST"]
}
});

/* ==========================================
CONFIG
========================================== */

const PORT=
process.env.PORT || 3000;

const APP_NAME=
"BXS Network";

/* ==========================================
MIDDLEWARE
========================================== */

app.use(cors());

app.use(helmet());

app.use(compression());

app.use(express.json({
limit:"50mb"
}));

app.use(express.urlencoded({
extended:true
}));

app.use(morgan("dev"));

/* ==========================================
STATIC
========================================== */

app.use(
"/",
express.static(
path.join(
__dirname,
"../public"
)
)
);

/* ==========================================
HEALTH
========================================== */

app.get(
"/health",
(req,res)=>{

res.json({

success:true,

name:APP_NAME,

status:"ONLINE",

timestamp:
Date.now()

});

}
);

/* ==========================================
CHAIN API
========================================== */

app.get(
"/api/v1/chain/status",
(req,res)=>{

res.json({

network:"Bloxio",

symbol:"BX",

chainId:"BX-1",

status:"ONLINE",

blockHeight:
12489542,

validators:
64,

tps:
4200

});

}
);

/* ==========================================
WALLET API
========================================== */

app.get(
"/api/v1/wallet/:address",
(req,res)=>{

res.json({

success:true,

address:
req.params.address,

balance:
15000,

symbol:"BX"

});

}
);

/* ==========================================
TOKEN API
========================================== */

app.post(
"/api/v1/deploy/token",
(req,res)=>{

const token={

id:
"bxt-"+Date.now(),

name:
req.body.name,

symbol:
req.body.symbol,

supply:
req.body.supply

};

res.json({

success:true,

token

});

}
);

/* ==========================================
DAO API
========================================== */

app.get(
"/api/v1/dao",
(req,res)=>{

res.json({

success:true,

count:24

});

}
);

/* ==========================================
BRIDGE API
========================================== */

app.get(
"/api/v1/bridge/routes",
(req,res)=>{

res.json({

success:true,

routes:[

"BX ↔ ETH",
"BX ↔ BSC",
"BX ↔ POLYGON"

]

});

}
);

/* ==========================================
IDENTITY API
========================================== */

app.get(
"/api/v1/identity",
(req,res)=>{

res.json({

success:true,

identities:
152842

});

}
);

/* ==========================================
MONITORING API
========================================== */

app.get(
"/api/v1/monitoring",
(req,res)=>{

res.json({

success:true,

nodes:128,

validators:64,

health:100

});

}
);

/* ==========================================
WEBSOCKET
========================================== */

io.on(
"connection",
socket=>{

console.log(
"Client Connected:",
socket.id
);

socket.emit(
"welcome",
{

network:
"BXS Network",

status:
"ONLINE"

}
);

socket.on(
"ping",
data=>{

socket.emit(
"pong",
data
);

}
);

socket.on(
"disconnect",
()=>{

console.log(
"Disconnected:",
socket.id
);

}
);

}
);

/* ==========================================
REALTIME EVENTS
========================================== */

setInterval(()=>{

io.emit(
"chain:update",
{

height:
12489542+
Math.floor(
Math.random()*100
),

tps:
4000+
Math.floor(
Math.random()*500
)

}
);

},5000);

/* ==========================================
404
========================================== */

app.use(
(req,res)=>{

res.status(404)
.json({

success:false,

message:
"Route Not Found"

});

}
);

/* ==========================================
ERROR HANDLER
========================================== */

app.use(
(error,req,res,next)=>{

console.error(
error
);

res.status(500)
.json({

success:false,

message:
"Internal Server Error"

});

}
);

/* ==========================================
START
========================================== */

server.listen(
PORT,
()=>{

console.log(`
==================================
BXS NETWORK SERVER
==================================
Status : ONLINE
Port   : ${PORT}
Network: Bloxio BX
API    : /api/v1
==================================
`);

}
);

module.exports={
app,
server,
io
};
