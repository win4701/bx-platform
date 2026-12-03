"use strict";

/* ==========================================
BXS NETWORK CONSTANTS
Global Configuration & Constants
========================================== */

const BX_CONSTANTS = {

/* ==========================================
PROJECT
========================================== */

APP_NAME:
"BXS Network",

APP_VERSION:
"4.2.0",

NETWORK_NAME:
"Bloxio",

NETWORK_SYMBOL:
"BX",

NETWORK_TYPE:
"MAINNET",

CHAIN_ID:
"BX-1",

CONSENSUS:
"BX-POS",

BLOCK_TIME:
1000,

FINALITY:
2,

DECIMALS:
12,

MAX_SUPPLY:
1000000000,

TREASURY_FEE:
2,

BURN_FEE:
0.5,

VALIDATOR_REWARD:
5,

/* ==========================================
ADDRESS FORMAT
========================================== */

ADDRESS:{

WALLET_PREFIX:
"bx",

CONTRACT_PREFIX:
"xb",

TOKEN_PREFIX:
"bxt",

DAO_PREFIX:
"bxd",

PROJECT_PREFIX:
"bxp",

LAUNCHPAD_PREFIX:
"bxl",

IDENTITY_PREFIX:
"bxi",

DOMAIN_SUFFIX:
".bx",

LENGTH:
42

},

/* ==========================================
API
========================================== */

API:{

BASE_URL:
"https://api.bxchain.org",

VERSION:
"v1",

TIMEOUT:
15000,

RATE_LIMIT:
100

},

/* ==========================================
WEBSOCKET
========================================== */

WS:{

URL:
"wss://ws.bxchain.org",

RECONNECT:
true,

HEARTBEAT:
15000

},

/* ==========================================
EXPLORER
========================================== */

EXPLORER:{

URL:
"https://explorer.bxchain.org",

BLOCKS_LIMIT:
50,

TX_LIMIT:
100

},

/* ==========================================
WALLET
========================================== */

WALLET:{

NAME:
"BX Wallet",

DEFAULT_TOKEN:
"BX",

MIN_TRANSFER:
0.000001,

MAX_CONTACTS:
1000

},

/* ==========================================
TOKEN STANDARD
========================================== */

TOKEN:{

STANDARD:
"BX-12",

MIN_DECIMALS:
0,

MAX_DECIMALS:
18,

MAX_NAME:
64,

MAX_SYMBOL:
16,

MAX_DESCRIPTION:
600

},

/* ==========================================
DAO
========================================== */

DAO:{

MIN_PROPOSAL_STAKE:
100,

VOTING_PERIOD:
604800,

QUORUM:
20,

EXECUTION_DELAY:
86400

},

/* ==========================================
VALIDATORS
========================================== */

VALIDATOR:{

MIN_STAKE:
10000,

MAX_VALIDATORS:
100,

SLASH_PERCENT:
5,

REWARD_INTERVAL:
86400

},

/* ==========================================
BRIDGE
========================================== */

BRIDGE:{

MIN_AMOUNT:
1,

MAX_AMOUNT:
1000000,

CONFIRMATIONS:
12

},

/* ==========================================
IDENTITY
========================================== */

IDENTITY:{

MAX_BIO:
600,

MAX_WEBSITE:
255,

MAX_SOCIALS:
20

},

/* ==========================================
LAUNCHPAD
========================================== */

LAUNCHPAD:{

MIN_RAISE:
1000,

MAX_RAISE:
100000000,

MAX_PROJECTS:
10000

},

/* ==========================================
MONITORING
========================================== */

MONITORING:{

MAX_LOGS:
500,

REFRESH:
5000,

HEALTH_LIMIT:
90

},

/* ==========================================
FILES
========================================== */

FILES:{

MAX_IMAGE:
5242880,

MAX_DOCUMENT:
10485760,

ALLOWED_IMAGES:[
"image/png",
"image/jpeg",
"image/webp",
"image/svg+xml"
],

ALLOWED_DOCS:[
"application/pdf"
]

},

/* ==========================================
LOCALES
========================================== */

LANGUAGES:[

"en",
"ar",
"fr",
"es",
"de",
"ru",
"tr",
"zh",
"ja"

],

RTL:[
"ar"
],

DEFAULT_LANGUAGE:
"en",

/* ==========================================
THEMES
========================================== */

THEMES:[

"dark",
"light"

],

DEFAULT_THEME:
"dark",

/* ==========================================
STATUS
========================================== */

STATUS:{

ONLINE:
"ONLINE",

OFFLINE:
"OFFLINE",

ACTIVE:
"ACTIVE",

INACTIVE:
"INACTIVE",

PENDING:
"PENDING",

FAILED:
"FAILED",

SUCCESS:
"SUCCESS"

},

/* ==========================================
SOCIAL
========================================== */

SOCIALS:[

"website",
"telegram",
"x",
"discord",
"github",
"youtube",
"facebook",
"instagram"

],

/* ==========================================
MODULES
========================================== */

MODULES:[

"chain",
"node",
"validator",
"explorer",
"wallet",
"deploy",
"launchpad",
"studio",
"governance",
"bridge",
"identity",
"monitoring",
"docs"

]

};

/* ==========================================
FREEZE
========================================== */

Object.freeze(
BX_CONSTANTS
);

/* ==========================================
GLOBAL EXPORT
========================================== */

window.BX_CONSTANTS =
BX_CONSTANTS;

/* ==========================================
SHORTCUT
========================================== */

window.$constants =
BX_CONSTANTS;

/* ==========================================
INFO
========================================== */

console.log(
`${BX_CONSTANTS.APP_NAME} Constants Loaded`
);
