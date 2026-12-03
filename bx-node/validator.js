
"use strict";

/*
====================================================
BXS NETWORK
NODE VALIDATOR
Version: 4.2.0
====================================================
*/

class NodeValidator {

    constructor() {

        this.validators = [];

        this.lastUpdated = null;

    }

    /*
    ==========================================
    VALIDATE ID
    ==========================================
    */

    validateId(id) {

        if (
            id === undefined ||
            id === null ||
            String(id).trim() === ""
        ) {
            throw new TypeError(
                "Validator ID is required."
            );
        }

        return encodeURIComponent(String(id));

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        const result = await NodeAPI.validator();

        const validators = Array.isArray(result)
            ? result
            : result?.validators;

        if (!Array.isArray(validators)) {
            throw new TypeError(
                "Invalid validators response from Node API."
            );
        }

        this.validators = validators;

        this.lastUpdated = Date.now();

        return this.validators;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        const validatorId = this.validateId(id);

        return NodeAPI.request(
            "GET",
            `/validators/${validatorId}`
        );

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(data = {}) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new TypeError(
                "Validator data must be an object."
            );
        }

        return NodeAPI.request(
            "POST",
            "/validators",
            data
        );

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, data = {}) {

        const validatorId = this.validateId(id);

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new TypeError(
                "Validator update data must be an object."
            );
        }

        return NodeAPI.request(
            "PUT",
            `/validators/${validatorId}`,
            data
        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(id) {

        const validatorId = this.validateId(id);

        return NodeAPI.request(
            "DELETE",
            `/validators/${validatorId}`
        );

    }

    /*
    ==========================================
    ENABLE
    ==========================================
    */

    async enable(id) {

        const validatorId = this.validateId(id);

        return NodeAPI.request(
            "POST",
            `/validators/${validatorId}/enable`
        );

    }

    /*
    ==========================================
    DISABLE
    ==========================================
    */

    async disable(id) {

        const validatorId = this.validateId(id);

        return NodeAPI.request(
            "POST",
            `/validators/${validatorId}/disable`
        );

    }

    /*
    ==========================================
    REWARD
    ==========================================
    */

    async reward(id) {

        const validatorId = this.validateId(id);

        return NodeAPI.request(
            "GET",
            `/validators/${validatorId}/reward`
        );

    }

    /*
    ==========================================
    SLASH
    ==========================================
    */

    async slash(id) {

        const validatorId = this.validateId(id);

        return NodeAPI.request(
            "POST",
            `/validators/${validatorId}/slash`
        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return NodeAPI.request(
            "GET",
            "/validators/statistics"
        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.validators.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "validator",

            status: "ready",

            validators: this.count(),

            lastUpdated: this.lastUpdated,

            version: "4.2.0"

        };

    }

}

/*
==========================================
GLOBAL EXPORT
==========================================
*/

window.NodeValidator = new NodeValidator();
