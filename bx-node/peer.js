
"use strict";

/*
====================================================
BXS NETWORK
NODE PEER
Version: 4.2.0
====================================================
*/

class NodePeer {

    constructor() {

        this.peers = [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        const result = await NodeAPI.peers();

        if (Array.isArray(result)) {

            this.peers = result;

        } else if (
            result &&
            Array.isArray(result.peers)
        ) {

            this.peers = result.peers;

        } else {

            throw new TypeError(
                "Invalid peers response from Node API."
            );

        }

        return this.peers;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        if (id === undefined || id === null || id === "") {
            throw new TypeError("Peer ID is required.");
        }

        return NodeAPI.request(
            "GET",
            `/peers/${encodeURIComponent(String(id))}`
        );

    }

    /*
    ==========================================
    CONNECT
    ==========================================
    */

    async connect(data = {}) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new TypeError("Peer data must be an object.");
        }

        return NodeAPI.request(
            "POST",
            "/peers",
            data
        );

    }

    /*
    ==========================================
    DISCONNECT
    ==========================================
    */

    async disconnect(id) {

        if (id === undefined || id === null || id === "") {
            throw new TypeError("Peer ID is required.");
        }

        return NodeAPI.request(
            "DELETE",
            `/peers/${encodeURIComponent(String(id))}`
        );

    }

    /*
    ==========================================
    BAN
    ==========================================
    */

    async ban(id) {

        if (id === undefined || id === null || id === "") {
            throw new TypeError("Peer ID is required.");
        }

        return NodeAPI.request(
            "POST",
            `/peers/${encodeURIComponent(String(id))}/ban`
        );

    }

    /*
    ==========================================
    UNBAN
    ==========================================
    */

    async unban(id) {

        if (id === undefined || id === null || id === "") {
            throw new TypeError("Peer ID is required.");
        }

        return NodeAPI.request(
            "POST",
            `/peers/${encodeURIComponent(String(id))}/unban`
        );

    }

    /*
    ==========================================
    PING
    ==========================================
    */

    async ping(id) {

        if (id === undefined || id === null || id === "") {
            throw new TypeError("Peer ID is required.");
        }

        return NodeAPI.request(
            "GET",
            `/peers/${encodeURIComponent(String(id))}/ping`
        );

    }

    /*
    ==========================================
    LATENCY
    ==========================================
    */

    async latency(id) {

        if (id === undefined || id === null || id === "") {
            throw new TypeError("Peer ID is required.");
        }

        return NodeAPI.request(
            "GET",
            `/peers/${encodeURIComponent(String(id))}/latency`
        );

    }

    /*
    ==========================================
    SYNCHRONIZE
    ==========================================
    */

    async synchronize(id) {

        if (id === undefined || id === null || id === "") {
            throw new TypeError("Peer ID is required.");
        }

        return NodeAPI.request(
            "POST",
            `/peers/${encodeURIComponent(String(id))}/sync`
        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.peers.length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "peer",

            status: "ready",

            peers: this.count(),

            version: "4.2.0"

        };

    }

}

/*
==========================================
GLOBAL EXPORT
==========================================
*/

window.NodePeer = new NodePeer();
