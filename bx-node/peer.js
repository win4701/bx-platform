"use strict";

/*
====================================================
BXS NETWORK
NODE PEER
Version: 3.0.0
====================================================
*/

class NodePeer {

    constructor() {

        this.peers =
            [];

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    async load() {

        this.peers =

            await NodeAPI.peers();

        return this.peers;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async get(id) {

        return NodeAPI.request(

            "GET",

            `/peers/${id}`

        );

    }

    /*
    ==========================================
    CONNECT
    ==========================================
    */

    async connect(data = {}) {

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

        return NodeAPI.request(

            "DELETE",

            `/peers/${id}`

        );

    }

    /*
    ==========================================
    BAN
    ==========================================
    */

    async ban(id) {

        return NodeAPI.request(

            "POST",

            `/peers/${id}/ban`

        );

    }

    /*
    ==========================================
    UNBAN
    ==========================================
    */

    async unban(id) {

        return NodeAPI.request(

            "POST",

            `/peers/${id}/unban`

        );

    }

    /*
    ==========================================
    PING
    ==========================================
    */

    async ping(id) {

        return NodeAPI.request(

            "GET",

            `/peers/${id}/ping`

        );

    }

    /*
    ==========================================
    LATENCY
    ==========================================
    */

    async latency(id) {

        return NodeAPI.request(

            "GET",

            `/peers/${id}/latency`

        );

    }

    /*
    ==========================================
    SYNCHRONIZE
    ==========================================
    */

    async synchronize(id) {

        return NodeAPI.request(

            "POST",

            `/peers/${id}/sync`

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

            module:

                "peer",

            peers:

                this.count()

        };

    }

}

window.NodePeer = new NodePeer();
