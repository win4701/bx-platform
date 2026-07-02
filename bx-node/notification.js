"use strict";

/*
====================================================
BXS NETWORK
NODE NOTIFICATION
Version: 3.0.0
====================================================
*/

class NodeNotification {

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

            await NodeAPI.request(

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

        return NodeAPI.request(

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

        return NodeAPI.request(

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

        return NodeAPI.request(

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

        return NodeAPI.request(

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

        return NodeAPI.request(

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

        return NodeAPI.request(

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

window.NodeNotification = new NodeNotification();
