"use strict";

/* ==========================================
BXS NETWORK DATABASE LAYER
Version: 1.0.0

Supported:
- PostgreSQL
- SQLite (Development)
- Generic Repository Pattern

Collections:
- users
- wallets
- projects
- tokens
- contracts
- daos
- validators
- treasury
- transactions
- blocks
- launchpads
- identities
========================================== */

const { Pool } = require("pg");

/* ==========================================
CONFIG
========================================== */

const DATABASE_URL =
process.env.DATABASE_URL ||
"postgresql://postgres:postgres@localhost:5432/bxs";

const pool =
new Pool({
connectionString: DATABASE_URL
});

/* ==========================================
CORE
========================================== */

class BXDatabase {

constructor(){

this.connected=false;

}

/* ==========================================
CONNECT
========================================== */

async connect(){

try{

await pool.query(
"SELECT NOW()"
);

this.connected=true;

console.log(
"BX Database Connected"
);

return true;

}catch(error){

console.error(
"Database Error:",
error.message
);

return false;

}

}

/* ==========================================
QUERY
========================================== */

async query(
sql,
params=[]
){

try{

const result =
await pool.query(
sql,
params
);

return result.rows;

}catch(error){

console.error(
error
);

throw error;

}

}

/* ==========================================
FIND ONE
========================================== */

async findOne(
table,
field,
value
){

const rows =
await this.query(

`SELECT * FROM ${table}
WHERE ${field}=$1
LIMIT 1`,

[value]

);

return rows[0] || null;

}

/* ==========================================
FIND MANY
========================================== */

async find(
table,
limit=100
){

return this.query(

`SELECT * FROM ${table}
LIMIT $1`,

[limit]

);

}

/* ==========================================
INSERT
========================================== */

async insert(
table,
data
){

const keys =
Object.keys(data);

const values =
Object.values(data);

const placeholders =
keys.map(
(_,i)=>`$${i+1}`
);

const sql=`

INSERT INTO ${table}
(${keys.join(",")})
VALUES
(${placeholders.join(",")})
RETURNING *

`;

const rows=
await this.query(
sql,
values
);

return rows[0];

}

/* ==========================================
UPDATE
========================================== */

async update(
table,
id,
data
){

const keys =
Object.keys(data);

const values =
Object.values(data);

const fields =
keys.map(
(key,index)=>

`${key}=$${index+1}`

);

const sql=`

UPDATE ${table}
SET ${fields.join(",")}
WHERE id=$${keys.length+1}
RETURNING *

`;

const rows=
await this.query(
sql,
[
...values,
id
]
);

return rows[0];

}

/* ==========================================
DELETE
========================================== */

async delete(
table,
id
){

await this.query(

`DELETE FROM ${table}
WHERE id=$1`,

[id]

);

return true;

}

/* ==========================================
COUNT
========================================== */

async count(table){

const rows=
await this.query(

`SELECT COUNT(*) AS total
FROM ${table}`

);

return Number(
rows[0].total
);

}

/* ==========================================
TRANSACTION
========================================== */

async transaction(callback){

const client=
await pool.connect();

try{

await client.query(
"BEGIN"
);

const result=
await callback(client);

await client.query(
"COMMIT"
);

return result;

}catch(error){

await client.query(
"ROLLBACK"
);

throw error;

}finally{

client.release();

}

}

/* ==========================================
HEALTH
========================================== */

async health(){

try{

await this.query(
"SELECT NOW()"
);

return {

success:true,

connected:true

};

}catch{

return {

success:false,

connected:false

};

}

}

/* ==========================================
NETWORK STATS
========================================== */

async stats(){

return {

users:
await this.count(
"users"
),

wallets:
await this.count(
"wallets"
),

projects:
await this.count(
"projects"
),

tokens:
await this.count(
"tokens"
),

contracts:
await this.count(
"contracts"
),

daos:
await this.count(
"daos"
),

validators:
await this.count(
"validators"
),

blocks:
await this.count(
"blocks"
),

transactions:
await this.count(
"transactions"
)

};

}

}

/* ==========================================
TABLES
========================================== */

const TABLES = {

USERS:
"users",

WALLETS:
"wallets",

PROJECTS:
"projects",

TOKENS:
"tokens",

CONTRACTS:
"contracts",

DAOS:
"daos",

VALIDATORS:
"validators",

TREASURY:
"treasury",

TRANSACTIONS:
"transactions",

BLOCKS:
"blocks",

LAUNCHPADS:
"launchpads",

IDENTITIES:
"identities"

};

/* ==========================================
INSTANCE
========================================== */

const database =
new BXDatabase();

/* ==========================================
EXPORTS
========================================== */

module.exports = {

database,

TABLES,

pool

};
