"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD CONSTANTS
Version: 3.0.0
====================================================
*/

const LaunchpadConstants = Object.freeze({

    VERSION:
        "3.0.0",

    MODULE:
        "launchpad",

    API:
        "/api/launchpad",

    NETWORK:
        "BX Mainnet",

    TOKEN:
        "BX",

    CURRENCY:
        "USDC",

    STATUS: Object.freeze({

        DRAFT:
            "draft",

        PENDING:
            "pending",

        UPCOMING:
            "upcoming",

        ACTIVE:
            "active",

        PAUSED:
            "paused",

        COMPLETED:
            "completed",

        CANCELLED:
            "cancelled",

        FAILED:
            "failed"

    }),

    PROJECT: Object.freeze({

        ECOSYSTEM:
            "ecosystem",

        AI:
            "ai",

        DEFI:
            "defi",

        GAME:
            "game",

        INFRASTRUCTURE:
            "infrastructure",

        MEME:
            "meme",

        NFT:
            "nft",

        SOCIAL:
            "social"

    }),

    INVESTMENT: Object.freeze({

        MIN:
            1,

        MAX:
            1000000000

    }),

    VESTING: Object.freeze({

        NONE:
            "none",

        LINEAR:
            "linear",

        CLIFF:
            "cliff",

        MONTHLY:
            "monthly"

    }),

    ALLOCATION: Object.freeze({

        PUBLIC:
            "public",

        PRIVATE:
            "private",

        TEAM:
            "team",

        ADVISORS:
            "advisors",

        TREASURY:
            "treasury",

        ECOSYSTEM:
            "ecosystem"

    }),

    WALLET: Object.freeze({

        CONNECTED:
            "connected",

        DISCONNECTED:
            "disconnected"

    }),

    GOVERNANCE: Object.freeze({

        OPEN:
            "open",

        CLOSED:
            "closed"

    }),

    EVENTS: Object.freeze({

        READY:
            "ready",

        LOAD:
            "load",

        REFRESH:
            "refresh",

        CREATE:
            "create",

        UPDATE:
            "update",

        DELETE:
            "delete"

    })

});

window.LaunchpadConstants = LaunchpadConstants;
