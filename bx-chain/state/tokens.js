"use strict";

/*
====================================================
BXS NETWORK
TOKEN STATE ENGINE
Version: 1.0.0
====================================================
*/

class TokensState {

    constructor() {

        this.tokens =
            new Map();

    }

    /*
    ==========================================
    CREATE TOKEN
    ==========================================
    */

    create(
        token = {}
    ) {

        const symbol =
            token.symbol;

        if (!symbol) {

            throw new Error(
                "Token symbol required"
            );

        }

        if (

            this.tokens.has(
                symbol
            )

        ) {

            throw new Error(
                "Token already exists"
            );

        }

        const record = {

            name:
                token.name,

            symbol,

            decimals:
                token.decimals ?? 12,

            owner:
                token.owner,

            totalSupply:

                String(
                    token.totalSupply || 0
                ),

            circulatingSupply:

                String(
                    token.totalSupply || 0
                ),

            mintable:
                token.mintable !== false,

            burnable:
                token.burnable !== false,

            paused:
                false,

            frozen:
                false,

            metadata:
                token.metadata || {},

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.tokens.set(
            symbol,
            record
        );

        return record;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(
        symbol
    ) {

        return this.tokens.has(
            symbol
        );

    }

    /*
    ==========================================
    GET TOKEN
    ==========================================
    */

    get(
        symbol
    ) {

        return (

            this.tokens.get(
                symbol
            ) ||

            null

        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.tokens.values()

        );

    }

    /*
    ==========================================
    MINT
    ==========================================
    */

    mint(
        symbol,
        amount
    ) {

        const token =
            this.get(
                symbol
            );

        if (!token) {

            throw new Error(
                "Token not found"
            );

        }

        if (
            !token.mintable
        ) {

            throw new Error(
                "Mint disabled"
            );

        }

        token.totalSupply = (

            BigInt(
                token.totalSupply
            ) +

            BigInt(amount)

        ).toString();

        token.circulatingSupply =
            token.totalSupply;

        token.updatedAt =
            Date.now();

        return token;
    }

    /*
    ==========================================
    BURN
    ==========================================
    */

    burn(
        symbol,
        amount
    ) {

        const token =
            this.get(
                symbol
            );

        if (!token) {

            throw new Error(
                "Token not found"
            );

        }

        if (
            !token.burnable
        ) {

            throw new Error(
                "Burn disabled"
            );

        }

        const current =

            BigInt(
                token.totalSupply
            );

        const burnAmount =

            BigInt(
                amount
            );

        if (
            burnAmount > current
        ) {

            throw new Error(
                "Invalid burn amount"
            );

        }

        token.totalSupply = (

            current -
            burnAmount

        ).toString();

        token.circulatingSupply =
            token.totalSupply;

        token.updatedAt =
            Date.now();

        return token;

    }

    /*
    ==========================================
    OWNER
    ==========================================
    */

    transferOwnership(
        symbol,
        newOwner
    ) {

        const token =
            this.get(
                symbol
            );

        if (!token) {

            return null;

        }

        token.owner =
            newOwner;

        token.updatedAt =
            Date.now();

        return token;

    }

    /*
    ==========================================
    PAUSE
    ==========================================
    */

    pause(
        symbol
    ) {

        const token =
            this.get(
                symbol
            );

        if (!token) {

            return false;

        }

        token.paused = true;

        token.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    UNPAUSE
    ==========================================
    */

    unpause(
        symbol
    ) {

        const token =
            this.get(
                symbol
            );

        if (!token) {

            return false;

        }

        token.paused = false;

        token.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    FREEZE
    ==========================================
    */

    freeze(
        symbol
    ) {

        const token =
            this.get(
                symbol
            );

        if (!token) {

            return false;

        }

        token.frozen = true;

        token.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    UNFREEZE
    ==========================================
    */

    unfreeze(
        symbol
    ) {

        const token =
            this.get(
                symbol
            );

        if (!token) {

            return false;

        }

        token.frozen = false;

        token.updatedAt =
            Date.now();

        return true;

    }

    /*
    ==========================================
    UPDATE METADATA
    ==========================================
    */

    updateMetadata(
        symbol,
        metadata
    ) {

        const token =
            this.get(
                symbol
            );

        if (!token) {

            return null;

        }

        token.metadata = {

            ...token.metadata,

            ...metadata

        };

        token.updatedAt =
            Date.now();

        return token;

    }

    /*
    ==========================================
    TOTAL SUPPLY
    ==========================================
    */

    totalSupply(
        symbol
    ) {

        const token =
            this.get(
                symbol
            );

        return token
            ? token.totalSupply
            : "0";

    }

    /*
    ==========================================
    SNAPSHOT
    ==========================================
    */

    snapshot() {

        return Array.from(
            this.tokens.entries()
        );

    }

    restore(
        snapshot
    ) {

        this.tokens =
            new Map(snapshot);

        return true;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            tokens:
                this.tokens.size,

            active:

                this.list()

                    .filter(
                        token =>
                            !token.paused
                    )

                    .length

        };

    }

}

module.exports =
    TokensState;
