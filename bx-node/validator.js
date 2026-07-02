"use strict";

/*
====================================================
BXS NETWORK
NODE VALIDATOR
Version: 3.0.0
====================================================
*/

class NodeValidator {

    constructor() {

        this.validators =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.validators =

            await NodeAPI.validator();

        return this.validators;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return NodeAPI.request(

            "GET",

            `/validators/${id}`

        );

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(data = {}) {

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

        return NodeAPI.request(

            "PUT",

            `/validators/${id}`,

            data

        );

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(id) {

        return NodeAPI.request(

            "DELETE",

            `/validators/${id}`

        );

    }

    /*
    ==========================================
    ENABLE
    ==========================================
    */

    async enable(id) {

        return NodeAPI.request(

            "POST",

            `/validators/${id}/enable`

        );

    }

    /*
    ==========================================
    DISABLE
    ==========================================
    */

    async disable(id) {

        return NodeAPI.request(

            "POST",

            `/validators/${id}/disable`

        );

    }

    /*
    ==========================================
    REWARD
    ==========================================
    */

    async reward(id) {

        return NodeAPI.request(

            "GET",

            `/validators/${id}/reward`

        );

    }

    /*
    ==========================================
    SLASH
    ==========================================
    */

    async slash(id) {

        return NodeAPI.request(

            "POST",

            `/validators/${id}/slash`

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

            module:

                "validator",

            validators:

                this.count()

        };

    }

}

window.NodeValidator = new NodeValidator();
