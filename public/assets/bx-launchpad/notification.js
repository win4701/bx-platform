
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD NOTIFICATION
Version: 4.2.0
====================================================
*/

class LaunchpadNotification {

    constructor() {

        this.version = "4.2.0";

        this.notifications = [];

    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    validateAPI() {

        if (
            typeof LaunchpadAPI === "undefined" ||
            !LaunchpadAPI ||
            typeof LaunchpadAPI.request !== "function"
        ) {

            throw new Error(
                "LaunchpadAPI is not available"
            );

        }

        return true;

    }

    validateList(data) {

        if (!Array.isArray(data)) {

            throw new TypeError(
                "Notifications response must be an array"
            );

        }

        return true;

    }

    validateData(data) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {

            throw new TypeError(
                "Notification data must be an object"
            );

        }

        return true;

    }

    validateId(id) {

        if (
            id === undefined ||
            id === null ||
            !String(id).trim()
        ) {

            throw new TypeError(
                "Notification ID is required"
            );

        }

        return encodeURIComponent(
            String(id)
        );

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.validateAPI();

        const data = await LaunchpadAPI.request(
            "GET",
            "/notifications"
        );

        this.validateList(data);

        this.notifications = data.slice();

        return this.list();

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

        return this.notifications.slice();

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        const notificationId = String(id);

        return this.notifications.find(
            notification =>
                notification &&
                String(notification.id) === notificationId
        ) || null;

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(notifications) {

        this.validateList(notifications);

        this.notifications = notifications.slice();

        return this.list();

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        this.validateAPI();

        this.validateData(data);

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

        this.validateAPI();

        const notificationId = this.validateId(id);

        return LaunchpadAPI.request(
            "POST",
            `/notifications/${notificationId}/read`
        );

    }

    /*
    ==========================================
    READ ALL
    ==========================================
    */

    async readAll() {

        this.validateAPI();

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

        this.validateAPI();

        const notificationId = this.validateId(id);

        return LaunchpadAPI.request(
            "DELETE",
            `/notifications/${notificationId}`
        );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    async clear() {

        this.validateAPI();

        const result = await LaunchpadAPI.request(
            "DELETE",
            "/notifications"
        );

        this.notifications = [];

        return result;

    }

    /*
    ==========================================
    UNREAD
    ==========================================
    */

    unread() {

        return this.notifications.filter(
            notification =>
                notification &&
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
    RESET
    ==========================================
    */

    reset() {

        this.notifications = [];

        return true;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        let apiAvailable = false;

        try {

            apiAvailable = (
                typeof LaunchpadAPI !== "undefined" &&
                !!LaunchpadAPI &&
                typeof LaunchpadAPI.request === "function"
            );

        } catch (error) {

            apiAvailable = false;

        }

        return {

            module: "notification",

            version: this.version,

            notifications: this.count(),

            unread: this.unread().length,

            apiAvailable

        };

    }

}

/*
====================================================
GLOBAL INSTANCE
====================================================
*/

const launchpadNotification =
    new LaunchpadNotification();

if (typeof window !== "undefined") {

    window.LaunchpadNotification =
        launchpadNotification;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports = launchpadNotification;

}
