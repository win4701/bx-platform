"use strict";

/*
==================================================
BXS NETWORK
VALIDATOR MANAGEMENT ENGINE
Version: 3.0.0
==================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class BXValidators extends EventEmitter {

    constructor(dependencies = {}) {

        super();

        this.db = dependencies.db;
        this.audit = dependencies.audit;
        this.treasury = dependencies.treasury;

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(payload) {

        const validator = {

            id: crypto.randomUUID(),

            name: payload.name,

            address: payload.address,

            publicKey: payload.publicKey,

            stake: Number(
                payload.stake || 0
            ),

            status: "PENDING",

            uptime: 0,

            reputation: 100,

            blocksProposed: 0,

            votesCast: 0,

            rewardsEarned: 0,

            slashes: 0,

            createdAt: Date.now()

        };

        await this.db.validators
            .insert(validator);

        await this.auditLog(
            "VALIDATOR_REGISTERED",
            validator
        );

        return validator;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return this.db.validators
            .findOne({ id });

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    async list() {

        return this.db.validators
            .findMany();

    }

    /*
    ==========================================
    ACTIVATE
    ==========================================
    */

    async activate(id) {

        await this.db.validators
            .update(

                { id },

                {
                    status:
                        "ACTIVE"
                }

            );

        await this.auditLog(
            "VALIDATOR_ACTIVATED",
            { id }
        );

        return true;

    }

    /*
    ==========================================
    DEACTIVATE
    ==========================================
    */

    async deactivate(id) {

        await this.db.validators
            .update(

                { id },

                {
                    status:
                        "INACTIVE"
                }

            );

        await this.auditLog(
            "VALIDATOR_DEACTIVATED",
            { id }
        );

        return true;

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(id) {

        await this.db.validators
            .delete({ id });

        await this.auditLog(
            "VALIDATOR_REMOVED",
            { id }
        );

        return true;

    }

    /*
    ==========================================
    STAKING
    ==========================================
    */

    async stake(id, amount) {

        const validator =
            await this.get(id);

        const stake =

            Number(
                validator.stake
            ) +

            Number(amount);

        await this.db.validators
            .update(

                { id },

                { stake }

            );

        await this.auditLog(
            "VALIDATOR_STAKE",
            { id, amount }
        );

        return stake;

    }

    async unstake(id, amount) {

        const validator =
            await this.get(id);

        const stake =

            Number(
                validator.stake
            ) -

            Number(amount);

        if (stake < 0) {

            throw new Error(
                "Invalid unstake"
            );

        }

        await this.db.validators
            .update(

                { id },

                { stake }

            );

        await this.auditLog(
            "VALIDATOR_UNSTAKE",
            { id, amount }
        );

        return stake;

    }

    /*
    ==========================================
    REWARDS
    ==========================================
    */

    async reward(id, amount) {

        const validator =
            await this.get(id);

        await this.db.validators
            .update(

                { id },

                {

                    rewardsEarned:

                        Number(
                            validator
                                .rewardsEarned
                        ) +

                        Number(amount)

                }

            );

        await this.auditLog(
            "VALIDATOR_REWARD",
            { id, amount }
        );

        return true;

    }

    /*
    ==========================================
    SLASHING
    ==========================================
    */

    async slash(id, amount, reason) {

        const validator =
            await this.get(id);

        const newStake =

            Math.max(

                0,

                validator.stake -
                amount

            );

        await this.db.validators
            .update(

                { id },

                {

                    stake:
                        newStake,

                    slashes:

                        validator.slashes + 1,

                    lastSlashReason:
                        reason

                }

            );

        await this.auditLog(
            "VALIDATOR_SLASH",
            {
                id,
                amount,
                reason
            }
        );

        return true;

    }

    /*
    ==========================================
    PERFORMANCE
    ==========================================
    */

    async updatePerformance(
        id,
        metrics
    ) {

        await this.db.validators
            .update(

                { id },

                {

                    uptime:
                        metrics.uptime,

                    blocksProposed:
                        metrics.blocksProposed,

                    votesCast:
                        metrics.votesCast

                }

            );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        const validators =
            await this.list();

        return {

            totalValidators:
                validators.length,

            activeValidators:

                validators.filter(

                    v =>
                        v.status ===
                        "ACTIVE"

                ).length,

            pendingValidators:

                validators.filter(

                    v =>
                        v.status ===
                        "PENDING"

                ).length,

            totalStake:

                validators.reduce(

                    (sum, v) =>

                        sum +
                        Number(v.stake),

                    0

                )

        };

    }

    /*
    ==========================================
    TOP VALIDATORS
    ==========================================
    */

    async top(limit = 25) {

        const validators =
            await this.list();

        return validators

            .sort(

                (a, b) =>

                    b.stake -
                    a.stake

            )

            .slice(0, limit);

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        const stats =
            await this.statistics();

        return {

            online: true,

            activeValidators:
                stats.activeValidators,

            totalStake:
                stats.totalStake

        };

    }

    /*
    ==========================================
    AUDIT
    ==========================================
    */

    async auditLog(
        action,
        metadata
    ) {

        if (!this.audit) {

            return;
        }

        await this.audit.log({

            category:
                "VALIDATOR",

            action,

            severity:
                "HIGH",

            metadata

        });

    }

}

module.exports =
    BXValidators;
