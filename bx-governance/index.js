"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE INDEX
Version: 3.0.0
====================================================
*/

require("./config");
require("./constants");

require("./helpers");
require("./validation");
require("./storage");
require("./state");
require("./events");
require("./router");

require("./api");

require("./proposal");
require("./voting");
require("./delegate");
require("./member");

require("./treasury");
require("./treasury.transaction");
require("./treasury.asset");

require("./execution");
require("./quorum");

require("./analytics");
require("./statistics");

require("./notification");

require("./governance");

module.exports = {

    Config:
        window.GovernanceConfig,

    Constants:
        window.GovernanceConstants,

    API:
        window.GovernanceAPI,

    Governance:
        window.Governance,

    Proposal:
        window.GovernanceProposal,

    Voting:
        window.GovernanceVoting,

    Delegate:
        window.GovernanceDelegate,

    Member:
        window.GovernanceMember,

    Treasury:
        window.GovernanceTreasury,

    TreasuryTransaction:
        window.GovernanceTreasuryTransaction,

    TreasuryAsset:
        window.GovernanceTreasuryAsset,

    Execution:
        window.GovernanceExecution,

    Quorum:
        window.GovernanceQuorum,

    Analytics:
        window.GovernanceAnalytics,

    Statistics:
        window.GovernanceStatistics,

    Notification:
        window.GovernanceNotification,

    Validation:
        window.GovernanceValidation,

    Helpers:
        window.GovernanceHelpers,

    Events:
        window.GovernanceEvents,

    Router:
        window.GovernanceRouter,

    Storage:
        window.GovernanceStorage,

    State:
        window.GovernanceState

};
