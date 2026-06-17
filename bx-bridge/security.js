"use strict";

/*
==================================================
BXS NETWORK
BRIDGE SECURITY
Version: 5.0.0
==================================================
*/

class BXBridgeSecurity {

    constructor(options = {}) {

        this.config =
            options.config || {};

        this.blacklist =
            new Set();

        this.whitelist =
            new Set();

        this.transferCache =
            new Map();

        this.maxAmount =
            options.maxAmount ||
            1000000;

    }

    /*
    ==========================================
    MAIN VALIDATION
    ==========================================
    */

    validateTransfer(
        payload
    ) {

        this.validateAddress(
            payload.sender
        );

        this.validateAddress(
            payload.recipient
        );

        this.validateAmount(
            payload.amount
        );

        this.validateAsset(
            payload.asset
        );

        this.validateBlacklist(
            payload.sender
        );

        this.validateBlacklist(
            payload.recipient
        );

        return true;

    }

    /*
    ==========================================
    ADDRESS
    ==========================================
    */

    validateAddress(
        address
    ) {

        if (

            !address ||

            typeof address !==
            "string"

        ) {

            throw new Error(
                "Invalid address"
            );

        }

        if (

            address.length < 20

        ) {

            throw new Error(
                "Address too short"
            );

        }

        return true;

    }

    /*
    ==========================================
    AMOUNT
    ==========================================
    */

    validateAmount(
        amount
    ) {

        if (

            typeof amount !==
            "number"

        ) {

            throw new Error(
                "Amount must be numeric"
            );

        }

        if (amount <= 0) {

            throw new Error(
                "Invalid amount"
            );

        }

        if (

            amount >
            this.maxAmount

        ) {

            throw new Error(
                "Amount exceeds limit"
            );

        }

        return true;

    }

    /*
    ==========================================
    ASSET
    ==========================================
    */

    validateAsset(
        asset
    ) {

        const assets =

            this.config.assets || [];

        if (

            assets.length &&
            !assets.includes(
                asset
            )

        ) {

            throw new Error(
                "Unsupported asset"
            );

        }

        return true;

    }

    /*
    ==========================================
    BLACKLIST
    ==========================================
    */

    addBlacklist(
        address
    ) {

        this.blacklist.add(
            address
        );

        return true;

    }

    removeBlacklist(
        address
    ) {

        this.blacklist.delete(
            address
        );

        return true;

    }

    validateBlacklist(
        address
    ) {

        if (

            this.blacklist.has(
                address
            )

        ) {

            throw new Error(
                "Blacklisted address"
            );

        }

        return true;

    }

    /*
    ==========================================
    WHITELIST
    ==========================================
    */

    addWhitelist(
        address
    ) {

        this.whitelist.add(
            address
        );

        return true;

    }

    removeWhitelist(
        address
    ) {

        this.whitelist.delete(
            address
        );

        return true;

    }

    isWhitelisted(
        address
    ) {

        return this.whitelist.has(
            address
        );

    }

    /*
    ==========================================
    DUPLICATES
    ==========================================
    */

    preventDuplicate(
        transferId
    ) {

        if (

            this.transferCache.has(
                transferId
            )

        ) {

            throw new Error(
                "Duplicate transfer"
            );

        }

        this.transferCache.set(

            transferId,

            Date.now()

        );

        return true;

    }

    /*
    ==========================================
    RISK SCORE
    ==========================================
    */

    riskScore(
        payload
    ) {

        let score = 0;

        if (

            payload.amount >
            10000

        ) {

            score += 20;

        }

        if (

            payload.amount >
            50000

        ) {

            score += 30;

        }

        if (

            this.blacklist.has(
                payload.sender
            )

        ) {

            score += 100;

        }

        return score;

    }

    /*
    ==========================================
    CLEAN CACHE
    ==========================================
    */

    cleanup(
        olderThan = 3600000
    ) {

        const now =
            Date.now();

        for (

            const [id, time]

            of

            this.transferCache

        ) {

            if (

                now - time >
                olderThan

            ) {

                this.transferCache
                    .delete(id);

            }

        }

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            blacklist:
                this.blacklist.size,

            whitelist:
                this.whitelist.size,

            cache:
                this.transferCache.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports =
    BXBridgeSecurity;
