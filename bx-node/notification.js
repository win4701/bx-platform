
"use strict";

/*
====================================================
BXS NETWORK
NODE NOTIFICATION
Version: 4.2.0
====================================================
*/

class NodeNotification {

    constructor() {

        this.notifications = [];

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
                "Notification ID is required."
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

        const result = await NodeAPI.request(
            "GET",
            "/notifications"
        );

        const notifications = Array.isArray(result)
            ? result
            : result?.notifications;

        if (!Array.isArray(notifications)) {
            throw new TypeError(
                "Invalid notifications response from Node API."
            );
        }

        this.notifications = notifications;

        this.lastUpdated = Date.now();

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

        return [...this.notifications];

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        const notificationId = this.validateId(id);

        return NodeAPI.request(
            "GET",
            `/notifications/${notificationId}`
        );

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(data = {}) {

        if (
            data === null ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new TypeError(
                "Notification data must be an object."
            );
        }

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

        const notificationId = this.validateId(id);

        return NodeAPI.request(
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

        const result = await NodeAPI.request(
            "POST",
            "/notifications/read-all"
        );

        this.notifications = this.notifications.map(
            notification => ({
                ...notification,
                read: true
            })
        );

        return result;

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        const notificationId = this.validateId(id);

        const result = await NodeAPI.request(
            "DELETE",
            `/notifications/${notificationId}`
        );

        this.notifications = this.notifications.filter(
            notification =>
                String(notification.id) !== String(id)
        );

        return result;

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    async clear() {

        const result = await NodeAPI.request(
            "DELETE",
            "/notifications"
        );

        this.notifications = [];

        this.lastUpdated = Date.now();

        return result;

    }

    /*
    ==========================================
    UNREAD
    ==========================================
    */

    unread() {

        return this.notifications.filter(
            notification => !notification.read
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

            module: "notification",

            status: "ready",

            notifications: this.count(),

            unread: this.unread().length,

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

window.NodeNotification = new NodeNotification();
