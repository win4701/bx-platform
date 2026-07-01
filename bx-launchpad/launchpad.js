"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD
Version: 3.0.0
====================================================
*/

class BXLaunchpad {

    constructor() {

        this.ready =
            false;

        this.projects =
            [];

        this.statistics =
            {};

        this.initialize();

    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {

        this.bind();

        await this.refresh();

        this.ready =
            true;

    }

    /*
    ==========================================
    EVENTS
    ==========================================
    */

    bind() {

        document

            .getElementById(

                "refreshLaunchpadBtn"

            )

            ?.addEventListener(

                "click",

                () =>

                    this.refresh()

            );

        document

            .getElementById(

                "investForm"

            )

            ?.addEventListener(

                "submit",

                event =>

                    this.invest(

                        event

                    )

            );

    }

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    async refresh() {

        await Promise.all([

            this.loadProjects(),

            this.loadStatistics(),

            this.loadLaunches(),

            this.loadPortfolio(),

            this.loadActivity()

        ]);

    }

    /*
    ==========================================
    PROJECTS
    ==========================================
    */

    async loadProjects() {

        return [];

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async loadStatistics() {

        return {};

    }

    /*
    ==========================================
    LAUNCHES
    ==========================================
    */

    async loadLaunches() {

        return [];

    }

    /*
    ==========================================
    PORTFOLIO
    ==========================================
    */

    async loadPortfolio() {

        return [];

    }

    /*
    ==========================================
    ACTIVITY
    ==========================================
    */

    async loadActivity() {

        return [];

    }

    /*
    ==========================================
    INVEST
    ==========================================
    */

    async invest(event) {

        event.preventDefault();

        return true;

    }

    /*
    ==========================================
    PROJECT
    ==========================================
    */

    async project(id) {

        return id;

    }

    /*
    ==========================================
    INVESTORS
    ==========================================
    */

    async investors(id) {

        return [];

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            ready:

                this.ready,

            projects:

                this.projects.length

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "launchpad",

            status:

                "online",

            ready:

                this.ready

        };

    }

}

window.Launchpad = new BXLaunchpad();
