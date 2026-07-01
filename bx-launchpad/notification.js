"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD NOTIFICATION
Version: 3.0.0
====================================================
*/

class LaunchpadNotification {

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

            await LaunchpadAPI.request(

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

        return LaunchpadAPI.request(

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

        return LaunchpadAPI.request(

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

        return LaunchpadAPI.request(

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

        return LaunchpadAPI.request(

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

        return LaunchpadAPI.request(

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

        return LaunchpadAPI.request(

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

window.LaunchpadNotification = new LaunchpadNotification();
