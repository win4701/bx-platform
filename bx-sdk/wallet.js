"use strict";

/* ==========================================
BXS NETWORK SDK
Wallet SDK

Version: 1.0.0

Features:
- Create Wallet
- Import Wallet
- Export Wallet
- Get Balance
- Transfer
- Sign Message
- Verify Message
- Transaction History
========================================== */

class BXWalletSDK {

constructor(config = {}){

this.apiUrl =
config.apiUrl ||
"http://localhost:3000/api/v1";

this.network =
config.network ||
"BX-1";

}

/* ==========================================
HTTP
========================================== */

async request(
method,
endpoint,
data = null
){

const options = {
method,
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
`${this.apiUrl}${endpoint}`,
options
);

return response.json();

}

/* ==========================================
WALLET GENERATION
========================================== */

generateAddress(){

const chars =
"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

let address = "bx";

for(
let i=0;
i<40;
i++
){

address += chars.charAt(
Math.floor(
Math.random() *
chars.length
)
);

}

return address;

}

generatePrivateKey(){

const chars =
"abcdef0123456789";

let key = "";

for(
let i=0;
i<64;
i++
){

key += chars.charAt(
Math.floor(
Math.random() *
chars.length
)
);

}

return key;

}

createWallet(){

const wallet = {

address:
this.generateAddress(),

privateKey:
this.generatePrivateKey(),

createdAt:
Date.now()

};

return wallet;

}

/* ==========================================
IMPORT
========================================== */

importPrivateKey(
privateKey
){

if(
!privateKey ||
privateKey.length !== 64
){

throw new Error(
"Invalid Private Key"
);

}

return {

address:
this.generateAddress(),

privateKey

};

}

/* ==========================================
EXPORT
========================================== */

exportWallet(wallet){

return JSON.stringify(
wallet,
null,
2
);

}

/* ==========================================
BALANCE
========================================== */

async getBalance(
address
){

return this.request(

"GET",

`/wallet/${address}/balance`

);

}

/* ==========================================
WALLET INFO
========================================== */

async getWallet(
address
){

return this.request(

"GET",

`/wallet/${address}`

);

}

/* ==========================================
TRANSACTIONS
========================================== */

async getHistory(
address
){

return this.request(

"GET",

`/wallet/${address}/history`

);

}

/* ==========================================
TRANSFER
========================================== */

async transfer({

from,

to,

amount,

privateKey

}){

return this.request(

"POST",

"/wallet/send",

{

from,

to,

amount,

privateKey

}

);

}

/* ==========================================
SIGN MESSAGE
========================================== */

async signMessage(

message,
privateKey

){

const data =
`${message}:${privateKey}`;

const encoded =
btoa(data);

return {

message,

signature:
encoded

};

}

/* ==========================================
VERIFY
========================================== */

async verifyMessage({

message,

signature,

privateKey

}){

const expected =
btoa(
`${message}:${privateKey}`
);

return expected ===
signature;

}

/* ==========================================
QR CODE
========================================== */

createQR(
element,
address
){

if(
typeof QRCode ===
"undefined"
){

throw new Error(
"QRCode Library Missing"
);

}

return new QRCode(
element,
{
text:address,
width:220,
height:220
}
);

}

/* ==========================================
VALIDATION
========================================== */

isValidAddress(
address
){

return /^bx[a-zA-Z0-9]{40}$/
.test(address);

}

isValidPrivateKey(
key
){

return /^[a-f0-9]{64}$/
.test(key);

}

/* ==========================================
LOCAL STORAGE
========================================== */

save(wallet){

localStorage.setItem(

"bx-wallet",

JSON.stringify(
wallet
)

);

return true;

}

load(){

const data =
localStorage.getItem(
"bx-wallet"
);

if(!data){

return null;

}

return JSON.parse(data);

}

remove(){

localStorage.removeItem(
"bx-wallet"
);

}

/* ==========================================
NETWORK
========================================== */

networkInfo(){

return {

network:
this.network,

api:
this.apiUrl,

sdk:
"1.0.0"

};

}

/* ==========================================
EXPLORER
========================================== */

explorerUrl(
address
){

return `#/explorer/${address}`;

}

/* ==========================================
UTILS
========================================== */

shortAddress(
address
){

return (

address.substring(0,8)+
"..." +
address.substring(
address.length-8
)

);

}

/* ==========================================
HEALTH
========================================== */

async health(){

return this.request(
"GET",
"/health"
);

}

}

/* ==========================================
INSTANCE
========================================== */

const BXWallet =
new BXWalletSDK({

apiUrl:
window.BX_API_URL ||
"http://localhost:3000/api/v1"

});

/* ==========================================
EXPORTS
========================================== */

window.BXWallet =
BXWallet;

window.BXWalletSDK =
BXWalletSDK;

/* ==========================================
READY
========================================== */

console.log(
"BX Wallet SDK Ready"
);
