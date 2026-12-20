"use strict";

/*
====================================================
BXS NETWORK
DOCS NOTIFICATION
Version: 3.0.0
====================================================
*/

class DocsNotification {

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

            await DocsAPI.request(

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

        return DocsAPI.request(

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

        return DocsAPI.request(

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

        return DocsAPI.request(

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

        return DocsAPI.request(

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

        return DocsAPI.request(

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

        return DocsAPI.request(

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

window.DocsNotification = new DocsNotification();
