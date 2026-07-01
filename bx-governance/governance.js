"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE
Version: 3.0.0
====================================================
*/

class BXGovernance {

    constructor() {

        this.ready =
            false;

        this.proposals =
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

                "refreshGovernanceBtn"

            )

            ?.addEventListener(

                "click",

                () =>

                    this.refresh()

            );

        document

            .getElementById(

                "proposalForm"

            )

            ?.addEventListener(

                "submit",

                event =>

                    this.createProposal(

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

            this.loadProposals(),

            this.loadVoting(),

            this.loadTreasury(),

            this.loadDelegates(),

            this.loadStatistics(),

            this.loadActivity()

        ]);

    }

    /*
    ==========================================
    PROPOSALS
    ==========================================
    */

    async loadProposals() {

        return [];

    }

    /*
    ==========================================
    VOTING
    ==========================================
    */

    async loadVoting() {

        return [];

    }

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    async loadTreasury() {

        return {};

    }

    /*
    ==========================================
    DELEGATES
    ==========================================
    */

    async loadDelegates() {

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
    ACTIVITY
    ==========================================
    */

    async loadActivity() {

        return [];

    }

    /*
    ==========================================
    CREATE PROPOSAL
    ==========================================
    */

    async createProposal(event) {

        event.preventDefault();

        return true;

    }

    /*
    ==========================================
    VOTE
    ==========================================
    */

    async vote(id) {

        return id;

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

            proposals:

                this.proposals.length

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

                "governance",

            status:

                "online",

            ready:

                this.ready

        };

    }

}

window.Governance = new BXGovernance();
