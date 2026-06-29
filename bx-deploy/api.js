"use strict";

/*
====================================================
BXS NETWORK
DEPLOY REST API
Version: 3.0.0
====================================================
*/

const express = require("express");

class DeployAPI {

    constructor(options = {}) {

        this.deploy =
            options.deploy;

        this.builder =
            options.builder;

        this.registry =
            options.registry;

        this.targets =
            options.targets;

        this.nodes =
            options.nodes;

        this.services =
            options.services;

        this.contracts =
            options.contracts;

        this.health =
            options.health;

        this.backup =
            options.backup;

        this.restore =
            options.restore;

        this.router =
            express.Router();

        this.routes();

    }

    /*
    ==========================================
    ROUTES
    ==========================================
    */

    routes() {

        /*
        --------------------------
        HEALTH
        --------------------------
        */

        this.router.get(

            "/health",

            (req, res) =>

                res.json(

                    this.deploy

                        ?.healthStatus()

                )

        );

        /*
        --------------------------
        DASHBOARD
        --------------------------
        */

        this.router.get(

            "/dashboard",

            async (req, res) => {

                res.json(

                    await this.deploy
                        .dashboard()

                );

            }

        );

        /*
        --------------------------
        BUILD
        --------------------------
        */

        this.router.post(

            "/build",

            async (req, res) => {

                const result =

                    await this.builder
                        .build(

                            req.body

                        );

                res.json(result);

            }

        );

        /*
        --------------------------
        DEPLOY
        --------------------------
        */

        this.router.post(

            "/deploy",

            async (req, res) => {

                const result =

                    await this.deploy
                        .deploy(

                            req.body

                        );

                res.json(result);

            }

        );

        /*
        --------------------------
        VERIFY
        --------------------------
        */

        this.router.post(

            "/verify",

            async (req, res) => {

                const result =

                    await this.deploy
                        .verify(

                            req.body

                        );

                res.json(result);

            }

        );

        /*
        --------------------------
        TARGETS
        --------------------------
        */

        this.router.get(

            "/targets",

            (req, res) =>

                res.json(

                    this.targets
                        .list()

                )

        );

        this.router.post(

            "/targets",

            async (req, res) => {

                res.json(

                    await this.targets
                        .register(

                            req.body

                        )

                );

            }

        );

        /*
        --------------------------
        NODES
        --------------------------
        */

        this.router.get(

            "/nodes",

            (req, res) =>

                res.json(

                    this.nodes
                        .list()

                )

        );

        this.router.post(

            "/nodes",

            async (req, res) => {

                res.json(

                    await this.nodes
                        .deploy(

                            req.body

                        )

                );

            }

        );

        /*
        --------------------------
        SERVICES
        --------------------------
        */

        this.router.get(

            "/services",

            (req, res) =>

                res.json(

                    this.services
                        .list()

                )

        );

        this.router.post(

            "/services",

            async (req, res) => {

                res.json(

                    await this.services
                        .deploy(

                            req.body

                        )

                );

            }

        );

        /*
        --------------------------
        CONTRACTS
        --------------------------
        */

        this.router.get(

            "/contracts",

            (req, res) =>

                res.json(

                    this.contracts
                        .list()

                )

        );

        this.router.post(

            "/contracts",

            async (req, res) => {

                res.json(

                    await this.contracts
                        .deploy(

                            req.body

                        )

                );

            }

        );

        /*
        --------------------------
        REGISTRY
        --------------------------
        */

        this.router.get(

            "/registry",

            (req, res) =>

                res.json(

                    this.registry
                        .list()

                )

        );

        /*
        --------------------------
        BACKUP
        --------------------------
        */

        this.router.post(

            "/backup",

            async (req, res) => {

                res.json(

                    await this.backup
                        .create(

                            req.body

                        )

                );

            }

        );

        /*
        --------------------------
        RESTORE
        --------------------------
        */

        this.router.post(

            "/restore",

            async (req, res) => {

                res.json(

                    await this.restore
                        .restore(

                            req.body

                        )

                );

            }

        );

        /*
        --------------------------
        HEALTH CHECK
        --------------------------
        */

        this.router.post(

            "/check",

            async (req, res) => {

                res.json(

                    await this.health
                        .check(

                            req.body

                        )

                );

            }

        );

        /*
        --------------------------
        STATISTICS
        --------------------------
        */

        this.router.get(

            "/statistics",

            (req, res) =>

                res.json({

                    deploy:
                        this.deploy
                            .statistics(),

                    builder:
                        this.builder
                            .statistics(),

                    registry:
                        this.registry
                            .statistics(),

                    targets:
                        this.targets
                            .statistics(),

                    nodes:
                        this.nodes
                            .statistics(),

                    services:
                        this.services
                            .statistics(),

                    contracts:
                        this.contracts
                            .statistics(),

                    health:
                        this.health
                            .statistics()

                })

        );

    }

    /*
    ==========================================
    ROUTER
    ==========================================
    */

    getRouter() {

        return this.router;

    }

}

module.exports = DeployAPI;
