"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD INDEX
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

require("./project");
require("./investor");
require("./investment");
require("./sale");
require("./vesting");
require("./allocation");
require("./whitelist");

require("./statistics");
require("./analytics");

require("./wallet");
require("./treasury");
require("./governance");
require("./notification");

require("./launchpad");

module.exports = {

    Config:
        window.LaunchpadConfig,

    Constants:
        window.LaunchpadConstants,

    API:
        window.LaunchpadAPI,

    Launchpad:
        window.Launchpad,

    Project:
        window.LaunchpadProject,

    Investor:
        window.LaunchpadInvestor,

    Investment:
        window.LaunchpadInvestment,

    Sale:
        window.LaunchpadSale,

    Vesting:
        window.LaunchpadVesting,

    Allocation:
        window.LaunchpadAllocation,

    Whitelist:
        window.LaunchpadWhitelist,

    Statistics:
        window.LaunchpadStatistics,

    Analytics:
        window.LaunchpadAnalytics,

    Wallet:
        window.LaunchpadWallet,

    Treasury:
        window.LaunchpadTreasury,

    Governance:
        window.LaunchpadGovernance,

    Notification:
        window.LaunchpadNotification,

    Validation:
        window.LaunchpadValidation,

    Helpers:
        window.LaunchpadHelpers,

    Events:
        window.LaunchpadEvents,

    Router:
        window.LaunchpadRouter,

    Storage:
        window.LaunchpadStorage,

    State:
        window.LaunchpadState

};
