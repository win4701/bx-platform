"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE NOTIFICATION
Version: 3.0.0
====================================================
*/

class GovernanceNotification {

    constructor() {

        this.notifications =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.notifications =

            await GovernanceAPI.request(

                "GET",

                "/notifications"

            );

        return this.notifications;

    }

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    async refresh() {

        return this.load();

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return this.notifications;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return GovernanceAPI.request(

            "GET",

            `/notifications/${id}`

        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        return GovernanceAPI.request(

            "POST",

            "/notifications",

            data

        );

    }

    /*
    ==========================================
    READ
    ==========================================
    */

    async read(id) {

        return GovernanceAPI.request(

            "POST",

            `/notifications/${id}/read`

        );

    }

    /*
    ==========================================
    READ ALL
    ==========================================
    */

    async readAll() {

        return GovernanceAPI.request(

            "POST",

            "/notifications/read-all"

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        return GovernanceAPI.request(

            "DELETE",

            `/notifications/${id}`

        );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    async clear() {

        return GovernanceAPI.request(

            "DELETE",

            "/notifications"

        );

    }

    /*
    ==========================================
    UNREAD
    ==========================================
    */

    unread() {

        return this.notifications.filter(

            notification =>

                !notification.read

        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.notifications.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "notification",

            notifications:

                this.count(),

            unread:

                this.unread().length

        };

    }

}

window.GovernanceNotification = new GovernanceNotification();
