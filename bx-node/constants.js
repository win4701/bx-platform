
"use strict";

/*
====================================================
BXS NETWORK
NODE CONSTANTS
Version: 4.2.0
====================================================
*/

const NodeConstants = Object.freeze({

    VERSION:
        "4.2.0",

    MODULE:
        "node",

    API:
        "/api/node",

    NETWORK:
        "BX Mainnet",

    CHAIN:
        "BXS",

    TOKEN:
        "BX",

    STATUS: Object.freeze({

        OFFLINE:
            "offline",

        STARTING:
            "starting",

        ONLINE:
            "online",

        SYNCING:
            "syncing",

        STOPPING:
            "stopping",

        ERROR:
            "error"

    }),

    PEER: Object.freeze({

        CONNECTED:
            "connected",

        DISCONNECTED:
            "disconnected",

        BANNED:
            "banned"

    }),

    BLOCK: Object.freeze({

        PENDING:
            "pending",

        VERIFIED:
            "verified",

        FINALIZED:
            "finalized"

    }),

    TRANSACTION: Object.freeze({

        PENDING:
            "pending",

        CONFIRMED:
            "confirmed",

        FAILED:
            "failed"

    }),

    VALIDATOR: Object.freeze({

        ACTIVE:
            "active",

        INACTIVE:
            "inactive",

        JAILED:
            "jailed"

    }),

    CONSENSUS: Object.freeze({

        POS:
            "ProofOfStake",

        ROUND:
            "round"

    }),

    EVENTS: Object.freeze({

        READY:
            "ready",

        LOAD:
            "load",

        REFRESH:
            "refresh",

        START:
            "start",

        STOP:
            "stop",

        RESTART:
            "restart",

        SYNC:
            "sync"

    })

});

window.NodeConstants = NodeConstants;
