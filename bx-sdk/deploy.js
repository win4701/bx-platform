"use strict";

/*
====================================================
BXS NETWORK
SDK DEPLOY
Version: 4.2.0
====================================================
*/

class Deploy {

    constructor(sdk) {

        this.sdk =
            sdk;

    }

    /*
    ==========================================
    BUILD
    ==========================================
    */

    async build(data = {}) {

        return this.sdk.client.post(

            "/deploy/build",

            data

        );

    }

    /*
    ==========================================
    DEPLOY
    ==========================================
    */

    async deploy(data = {}) {

        return this.sdk.client.post(

            "/deploy",

            data

        );

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(id) {

        return this.sdk.client.post(

            `/deploy/${encodeURIComponent(String(id))}/verify`

        );

    }

    /*
    ==========================================
    RELEASE
    ==========================================
    */

    async release(data = {}) {

        return this.sdk.client.post(

            "/deploy/release",

            data

        );

    }

    /*
    ==========================================
    ROLLBACK
    ==========================================
    */

    async rollback(id) {

        return this.sdk.client.post(

            `/deploy/${encodeURIComponent(String(id))}/rollback`

        );

    }

    /*
    ==========================================
    BACKUP
    ==========================================
    */

    async backup(data = {}) {

        return this.sdk.client.post(

            "/deploy/backup",

            data

        );

    }

    /*
    ==========================================
    RESTORE
    ==========================================
    */

    async restore(data = {}) {

        return this.sdk.client.post(

            "/deploy/restore",

            data

        );

    }

    /*
    ==========================================
    REGISTRY
    ==========================================
    */

    async registry() {

        return this.sdk.client.get(

            "/deploy/registry"

        );

    }

    /*
    ==========================================
    TARGETS
    ==========================================
    */

    async targets() {

        return this.sdk.client.get(

            "/deploy/targets"

        );

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return this.sdk.client.get(

            "/deploy/health"

        );

    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    async dashboard() {

        return this.sdk.client.get(

            "/deploy/dashboard"

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return this.sdk.client.get(

            "/deploy/statistics"

        );

    }

}

module.exports = Deploy;
