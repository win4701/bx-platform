"use strict";

/*
====================================================
BXS NETWORK
EXPLORER - SEARCH ENGINE
Version: 3.0.0
====================================================
*/

class SearchEngine {

    constructor(options = {}) {

        this.indexer =
            options.indexer;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    async search(query) {

        if (!query) {

            return null;

        }

        const keyword =
            String(query).trim();

        if (this.cache) {

            const cached =
                await this.cache.get(

                    `search:${keyword}`

                );

            if (cached) {

                return cached;

            }

        }

        const result = {

            block:
                await this.block(keyword),

            transaction:
                await this.transaction(keyword),

            wallet:
                await this.wallet(keyword),

            validator:
                await this.validator(keyword),

            token:
                await this.token(keyword),

            proposal:
                await this.proposal(keyword)

        };

        if (this.cache) {

            await this.cache.set(

                `search:${keyword}`,

                result

            );

        }

        return result;

    }

    /*
    ==========================================
    BLOCK
    ==========================================
    */

    async block(query) {

        return await this.indexer
            ?.searchBlock(query)

            || null;

    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    async transaction(query) {

        return await this.indexer
            ?.searchTransaction(query)

            || null;

    }

    /*
    ==========================================
    WALLET
    ==========================================
    */

    async wallet(query) {

        return await this.indexer
            ?.searchWallet(query)

            || null;

    }

    /*
    ==========================================
    VALIDATOR
    ==========================================
    */

    async validator(query) {

        return await this.indexer
            ?.searchValidator(query)

            || null;

    }

    /*
    ==========================================
    TOKEN
    ==========================================
    */

    async token(query) {

        return await this.indexer
            ?.searchToken(query)

            || null;

    }

    /*
    ==========================================
    GOVERNANCE
    ==========================================
    */

    async proposal(query) {

        return await this.indexer
            ?.searchProposal(query)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    async exists(query) {

        const result =
            await this.search(query);

        return Boolean(

            result?.block ||

            result?.transaction ||

            result?.wallet ||

            result?.validator ||

            result?.token ||

            result?.proposal

        );

    }

    /*
    ==========================================
    TYPE
    ==========================================
    */

    async type(query) {

        const result =
            await this.search(query);

        if (result.block)

            return "BLOCK";

        if (result.transaction)

            return "TRANSACTION";

        if (result.wallet)

            return "WALLET";

        if (result.validator)

            return "VALIDATOR";

        if (result.token)

            return "TOKEN";

        if (result.proposal)

            return "PROPOSAL";

        return "UNKNOWN";

    }

    /*
    ==========================================
    SUGGESTIONS
    ==========================================
    */

    async suggestions(query) {

        return await this.indexer
            ?.searchSuggestions(query)

            || [];

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return {

            searchable: [

                "Blocks",

                "Transactions",

                "Wallets",

                "Validators",

                "Tokens",

                "Governance"

            ],

            cache:

                Boolean(this.cache)

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            service:
                "search-engine",

            timestamp:
                Date.now()

        };

    }

}

module.exports = SearchEngine;
