"use strict";

/*
====================================================
BXS NETWORK
BRIDGE VALIDATORS ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class BridgeValidators {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.consensus =
            options.consensus;

        this.config =
            options.config || {};

        this.validators =
            new Map();

        this.metrics = {

            registered: 0,

            active: 0,

            suspended: 0,

            approvals: 0,

            rejected: 0,

            slashed: 0

        };

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(data) {

        const validator = {

            id:
                crypto.randomUUID(),

            address:
                data.address,

            publicKey:
                data.publicKey,

            name:
                data.name ||

                "Unnamed Validator",

            stake:
                data.stake ||

                "0",

            votingPower:
                data.votingPower ||

                0,

            status:
                "ACTIVE",

            approvals: 0,

            rejected: 0,

            slashed: 0,

            joinedAt:
                Date.now()

        };

        this.validators.set(

            validator.address,

            validator

        );

        this.metrics.registered++;

        this.metrics.active++;

        await this.persist();

        return validator;

    }

    /*
    ==========================================
    APPROVE
    ==========================================
    */

    async approve(

        address,

        proposalId

    ) {

        const validator =
            this.get(address);

        if (!validator) {

            return false;

        }

        validator.approvals++;

        validator.lastApproval = {

            proposalId,

            timestamp:
                Date.now()

        };

        this.metrics.approvals++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    REJECT
    ==========================================
    */

    async reject(

        address,

        proposalId

    ) {

        const validator =
            this.get(address);

        if (!validator) {

            return false;

        }

        validator.rejected++;

        validator.lastRejected = {

            proposalId,

            timestamp:
                Date.now()

        };

        this.metrics.rejected++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    SLASH
    ==========================================
    */

    async slash(

        address,

        reason

    ) {

        const validator =
            this.get(address);

        if (!validator) {

            return false;

        }

        validator.status =
            "SLASHED";

        validator.slashed++;

        validator.reason =
            reason;

        validator.slashedAt =
            Date.now();

        this.metrics.slashed++;

        this.metrics.active--;

        await this.persist();

        return validator;

    }

    /*
    ==========================================
    SUSPEND
    ==========================================
    */

    async suspend(address) {

        const validator =
            this.get(address);

        if (!validator) {

            return false;

        }

        validator.status =
            "SUSPENDED";

        validator.suspendedAt =
            Date.now();

        this.metrics.suspended++;

        this.metrics.active--;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    ACTIVATE
    ==========================================
    */

    async activate(address) {

        const validator =
            this.get(address);

        if (!validator) {

            return false;

        }

        if (

            validator.status !==
            "ACTIVE"

        ) {

            validator.status =
                "ACTIVE";

            validator.activatedAt =
                Date.now();

            this.metrics.active++;

        }

        await this.persist();

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(address) {

        return this.validators.get(
            address
        ) || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(address) {

        return this.validators.has(
            address
        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.validators.values()

        );

    }

    /*
    ==========================================
    ACTIVE
    ==========================================
    */

    active() {

        return this.list()

            .filter(

                validator =>

                    validator.status ===
                    "ACTIVE"

            );

    }

    /*
    ==========================================
    SUSPENDED
    ==========================================
    */

    suspended() {

        return this.list()

            .filter(

                validator =>

                    validator.status ===
                    "SUSPENDED"

            );

    }

    /*
    ==========================================
    SLASHED
    ==========================================
    */

    slashed() {

        return this.list()

            .filter(

                validator =>

                    validator.status ===
                    "SLASHED"

            );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =
            String(keyword)
                .toLowerCase();

        return this.list()

            .filter(

                validator =>

                    validator.address
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    validator.name
                        .toLowerCase()
                        .includes(keyword)

            );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist() {

        if (!this.storage) {

            return;

        }

        await this.storage.set(

            "bridge.validators",

            this.list()

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (!this.cache) {

            return;

        }

        await this.cache.set(

            "bridge.validators",

            this.list()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            total:
                this.validators.size,

            active:
                this.active().length,

            suspended:
                this.suspended().length,

            slashed:
                this.slashed().length,

            approvals:
                this.metrics.approvals,

            rejected:
                this.metrics.rejected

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
                "bridge-validators",

            validators:
                this.validators.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = BridgeValidators;
