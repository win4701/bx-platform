"use strict";

/*
====================================================
BXS NETWORK
NODE INDEX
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

require("./peer");
require("./network");
require("./blockchain");
require("./sync");
require("./mempool");
require("./block");
require("./transaction");
require("./validator");
require("./consensus");
require("./wallet");

require("./statistics");
require("./monitoring");
require("./health");
require("./notification");

require("./node");

module.exports = {

    Config:
        window.NodeConfig,

    Constants:
        window.NodeConstants,

    API:
        window.NodeAPI,

    Node:
        window.Node,

    Peer:
        window.NodePeer,

    Network:
        window.NodeNetwork,

    Blockchain:
        window.NodeBlockchain,

    Sync:
        window.NodeSync,

    Mempool:
        window.NodeMempool,

    Block:
        window.NodeBlock,

    Transaction:
        window.NodeTransaction,

    Validator:
        window.NodeValidator,

    Consensus:
        window.NodeConsensus,

    Wallet:
        window.NodeWallet,

    Statistics:
        window.NodeStatistics,

    Monitoring:
        window.NodeMonitoring,

    Health:
        window.NodeHealth,

    Notification:
        window.NodeNotification,

    Validation:
        window.NodeValidation,

    Helpers:
        window.NodeHelpers,

    Events:
        window.NodeEvents,

    Router:
        window.NodeRouter,

    Storage:
        window.NodeStorage,

    State:
        window.NodeState

};
