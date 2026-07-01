"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE CONSTANTS
Version: 3.0.0
====================================================
*/

const GovernanceConstants = Object.freeze({

    VERSION:
        "3.0.0",

    MODULE:
        "governance",

    API:
        "/api/governance",

    NETWORK:
        "BX Mainnet",

    TOKEN:
        "BX",

    CURRENCY:
        "USDC",

    PROPOSAL: Object.freeze({

        DRAFT:
            "draft",

        PENDING:
            "pending",

        ACTIVE:
            "active",

        VOTING:
            "voting",

        APPROVED:
            "approved",

        REJECTED:
            "rejected",

        EXECUTED:
            "executed",

        CANCELLED:
            "cancelled",

        EXPIRED:
            "expired"

    }),

    VOTE: Object.freeze({

        YES:
            "yes",

        NO:
            "no",

        ABSTAIN:
            "abstain"

    }),

    MEMBER: Object.freeze({

        ACTIVE:
            "active",

        INACTIVE:
            "inactive",

        SUSPENDED:
            "suspended"

    }),

    DELEGATE: Object.freeze({

        ACTIVE:
            "active",

        REVOKED:
            "revoked"

    }),

    EXECUTION: Object.freeze({

        PENDING:
            "pending",

        RUNNING:
            "running",

        SUCCESS:
            "success",

        FAILED:
            "failed"

    }),

    TREASURY: Object.freeze({

        DEPOSIT:
            "deposit",

        WITHDRAW:
            "withdraw",

        TRANSFER:
            "transfer"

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
            "delete",

        VOTE:
            "vote",

        EXECUTE:
            "execute"

    })

});

window.GovernanceConstants = GovernanceConstants;
