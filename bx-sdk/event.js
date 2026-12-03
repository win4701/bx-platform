"use strict";

/*
====================================================
BXS NETWORK
SDK EVENT
Version: 4.2.0
====================================================
*/

class Event {

    constructor(sdk) {

        this.sdk =
            sdk;

    }

    /*
    ==========================================
    SUBSCRIBE
    ==========================================
    */

    async subscribe(data = {}) {

        return this.sdk.client.post(

            "/events/subscribe",

            data

        );

    }

    /*
    ==========================================
    UNSUBSCRIBE
    ==========================================
    */

    async unsubscribe(id) {

        return this.sdk.client.delete(

            `/events/${encodeURIComponent(String(id))}`

        );

    }

    /*
    ==========================================
    PUBLISH
    ==========================================
    */

    async publish(data = {}) {

        return this.sdk.client.post(

            "/events/publish",

            data

        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    async list() {

        return this.sdk.client.get(

            "/events"

        );

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return this.sdk.client.get(

            `/events/${encodeURIComponent(String(id))}`

        );

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    async history() {

        return this.sdk.client.get(

            "/events/history"

        );

    }

    /*
    ==========================================
    STREAM
    ==========================================
    */

    async stream() {

        return this.sdk.client.get(

            "/events/stream"

        );

    }

    /*
    ==========================================
    TYPES
    ==========================================
    */

    async types() {

        return this.sdk.client.get(

            "/events/types"

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return this.sdk.client.get(

            "/events/statistics"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return this.sdk.client.get(

            "/events/health"

        );

    }

}

module.exports = Event;
