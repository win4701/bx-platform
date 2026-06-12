"use strict";

/* ==========================================
BXS NETWORK API
Wallet API Client

Version: 1.0.0

Features:
- Wallet Info
- Balance
- Transactions
- Transfer
- Assets
- Tokens
- NFTs
- History
- Contacts
========================================== */

class BXWalletAPI {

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

const timeout =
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

clearTimeout(timeout);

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

clearTimeout(timeout);

return {

success:false,

error:
error.message

};

}

}

/* ==========================================
WALLET
========================================== */

async getWallet(address){

return this.request(
"GET",
`/wallet/${address}`
);

}

async getBalance(address){

return this.request(
"GET",
`/wallet/${address}/balance`
);

}

async getHistory(
address,
limit = 100
){

return this.request(
"GET",
`/wallet/${address}/history?limit=${limit}`
);

}

/* ==========================================
TRANSFERS
========================================== */

async send(data){

return this.request(
"POST",
"/wallet/send",
data
);

}

async estimateFee(data){

return this.request(
"POST",
"/wallet/estimate",
data
);

}

async transaction(hash){

return this.request(
"GET",
`/explorer/tx/${hash}`
);

}

/* ==========================================
TOKENS
========================================== */

async tokens(address){

return this.request(
"GET",
`/wallet/${address}/tokens`
);

}

async token(
address,
token
){

return this.request(
"GET",
`/wallet/${address}/tokens/${token}`
);

}

/* ==========================================
NFT
========================================== */

async nfts(address){

return this.request(
"GET",
`/wallet/${address}/nfts`
);

}

async nft(
address,
id
){

return this.request(
"GET",
`/wallet/${address}/nfts/${id}`
);

}

/* ==========================================
CONTACTS
========================================== */

contacts(){

const contacts =
localStorage.getItem(
"bx-wallet-contacts"
);

return contacts
? JSON.parse(contacts)
: [];

}

addContact(contact){

const contacts =
this.contacts();

contacts.push(contact);

localStorage.setItem(
"bx-wallet-contacts",
JSON.stringify(
contacts
)
);

return contacts;

}

removeContact(address){

const contacts =
this.contacts()
.filter(
item =>
item.address !== address
);

localStorage.setItem(
"bx-wallet-contacts",
JSON.stringify(
contacts
)
);

return contacts;

}

/* ==========================================
FAVORITES
========================================== */

favorites(){

const favorites =
localStorage.getItem(
"bx-wallet-favorites"
);

return favorites
? JSON.parse(favorites)
: [];

}

addFavorite(address){

const list =
this.favorites();

if(
!list.includes(address)
){

list.push(address);

}

localStorage.setItem(
"bx-wallet-favorites",
JSON.stringify(list)
);

return list;

}

/* ==========================================
ADDRESS VALIDATION
========================================== */

isValidAddress(address){

return /^bx[a-zA-Z0-9]{40}$/
.test(address);

}

/* ==========================================
CACHE
========================================== */

cache(key,data){

localStorage.setItem(
`bx-wallet-api-${key}`,
JSON.stringify(data)
);

}

cached(key){

const item =
localStorage.getItem(
`bx-wallet-api-${key}`
);

if(!item){

return null;

}

return JSON.parse(item);

}

clearCache(){

Object.keys(localStorage)
.forEach(key=>{

if(
key.startsWith(
"bx-wallet-api-"
)
){

localStorage.removeItem(key);

}

});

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
IMPORT
========================================== */

importWallet(data){

try{

return JSON.parse(data);

}catch{

return null;

}

}

/* ==========================================
UTILS
========================================== */

shortAddress(address){

if(!address)
return "";

return (
address.substring(0,8)+
"..." +
address.substring(
address.length-8
)
);

}

formatBalance(amount){

return `${Number(amount)
.toLocaleString()} BX`;

}

/* ==========================================
INFO
========================================== */

info(){

return {

name:
"BX Wallet API",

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

const BXWalletAPIClient =
new BXWalletAPI();

/* ==========================================
EXPORTS
========================================== */

window.BXWalletAPI =
BXWalletAPIClient;

window.BXWalletAPIClass =
BXWalletAPI;

/* ==========================================
READY
========================================== */

console.log(
"BX Wallet API Ready"
);
