"use strict";

/* ==========================================
BXS NETWORK
MAIN SERVER BOOTSTRAP

Modules:
- Express
- Routes
- Middleware
- Auth
- Database
- Cache
- Logger
- Scheduler
- WebSocket

Version: 1.0.0
========================================== */

require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const path = require("path");

/* ==========================================
CORE MODULES
========================================== */

const routes =
require("./routes");

const middleware =
require("./middleware");

const {
database
} = require("./database");

const {
logger
} = require("./logger");

const {
scheduler
} = require("./scheduler");

const {
createWebSocket
} = require("./websocket");

/* ==========================================
APP
========================================== */

const app = express();

const server =
http.createServer(app);

/* ==========================================
CONFIG
========================================== */

const PORT =
process.env.PORT || 3000;

const HOST =
process.env.HOST || "0.0.0.0";

const APP_NAME =
"BXS Network";

const VERSION =
"1.0.0";

/* ==========================================
SECURITY
========================================== */

app.use(
helmet({
crossOriginResourcePolicy:false
})
);

app.use(cors({
origin:"*",
credentials:true
}));

/* ==========================================
COMPRESSION
========================================== */

app.use(
compression()
);

/* ==========================================
BODY PARSER
========================================== */

app.use(
express.json({
limit:"50mb"
})
);

app.use(
express.urlencoded({
extended:true,
limit:"50mb"
})
);

/* ==========================================
MIDDLEWARE
========================================== */

app.use(
middleware.requestId
);

app.use(
middleware.logger
);

app.use(
middleware.sanitize
);

app.use(
middleware.bodyGuard
);

app.use(
middleware.rateLimit(
500,
60000
)
);

/* ==========================================
LOGGER
========================================== */

app.use(
logger.middleware()
);

/* ==========================================
STATIC FILES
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
SYSTEM ROUTES
========================================== */

app.get(
"/health",
async(req,res)=>{

const db =
await database.health();

res.json({

success:true,

name:APP_NAME,

version:VERSION,

status:"ONLINE",

database:
db.connected,

uptime:
process.uptime(),

memory:
process.memoryUsage(),

timestamp:
Date.now()

});

}
);

/* ==========================================
API ROUTES
========================================== */

app.use(
"/api/v1",
routes
);

/* ==========================================
404
========================================== */

app.use(
middleware.notFound
);

/* ==========================================
ERROR HANDLER
========================================== */

app.use(
middleware.errorHandler
);

/* ==========================================
DATABASE
========================================== */

async function initializeDatabase(){

try{

await database.connect();

logger.success(
"Database Connected"
);

}
catch(error){

logger.error(
"Database Connection Failed",
{
message:error.message
}
);

}

}

/* ==========================================
WEBSOCKET
========================================== */

function initializeWebSocket(){

const ws =
createWebSocket(
server
);

logger.success(
"WebSocket Initialized"
);

return ws;

}

/* ==========================================
SCHEDULER
========================================== */

function initializeScheduler(){

scheduler.start();

logger.success(
"Scheduler Started"
);

}

/* ==========================================
BOOTSTRAP
========================================== */

async function bootstrap(){

logger.info(
"Starting BXS Network..."
);

await initializeDatabase();

initializeScheduler();

initializeWebSocket();

server.listen(
PORT,
HOST,
()=>{

logger.success(
"BXS Network Started",
{
host:HOST,
port:PORT
}
);

console.log(`
=========================================
BXS NETWORK
=========================================

Status     : ONLINE
Version    : ${VERSION}

Host       : ${HOST}
Port       : ${PORT}

API        : /api/v1
Health     : /health

WebSocket  : ENABLED
Scheduler  : ENABLED
Database   : ENABLED

=========================================
`);

}
);

}

/* ==========================================
SHUTDOWN
========================================== */

process.on(
"SIGINT",
shutdown
);

process.on(
"SIGTERM",
shutdown
);

async function shutdown(){

logger.warning(
"Graceful Shutdown..."
);

try{

scheduler.stop();

logger.info(
"Scheduler Stopped"
);

server.close(()=>{

logger.info(
"HTTP Server Closed"
);

process.exit(0);

});

}
catch(error){

logger.error(
"Shutdown Error",
{
message:error.message
}
);

process.exit(1);

}

}

/* ==========================================
START
========================================== */

bootstrap();

/* ==========================================
EXPORTS
========================================== */

module.exports = {

app,
server

};
