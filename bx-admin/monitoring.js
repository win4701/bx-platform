"use strict";

/* =====================================================
   BXS NETWORK
   MONITORING ADMIN MANAGER
   Version: 1.0.0
===================================================== */

class BXMonitoringManager {

    constructor() {

        this.dashboard = {};
        this.alerts = [];
        this.health = {};

    }

    /* =====================================================
       NETWORK STATUS
    ===================================================== */

    async networkStatus() {

        const response =
        await fetch(
            "/api/admin/monitoring/network"
        );

        return await response.json();

    }

    async networkHealth() {

        const response =
        await fetch(
            "/api/admin/monitoring/health"
        );

        return await response.json();

    }

    async networkMetrics() {

        const response =
        await fetch(
            "/api/admin/monitoring/metrics"
        );

        return await response.json();

    }

    /* =====================================================
       BLOCKCHAIN
    ===================================================== */

    async latestBlocks(limit = 20) {

        const response =
        await fetch(

            `/api/admin/monitoring/blocks?limit=${limit}`

        );

        return await response.json();

    }

    async block(blockHeight) {

        const response =
        await fetch(

            `/api/admin/monitoring/block/${blockHeight}`

        );

        return await response.json();

    }

    async transaction(txHash) {

        const response =
        await fetch(

            `/api/admin/monitoring/transaction/${txHash}`

        );

        return await response.json();

    }

    /* =====================================================
       NODES
    ===================================================== */

    async nodes() {

        const response =
        await fetch(
            "/api/admin/monitoring/nodes"
        );

        return await response.json();

    }

    async node(nodeId) {

        const response =
        await fetch(

            `/api/admin/monitoring/nodes/${nodeId}`

        );

        return await response.json();

    }

    async restartNode(nodeId) {

        return this.request(

            "/api/admin/monitoring/nodes/restart",

            {
                nodeId
            }

        );

    }

    /* =====================================================
       VALIDATORS
    ===================================================== */

    async validators() {

        const response =
        await fetch(
            "/api/admin/monitoring/validators"
        );

        return await response.json();

    }

    async validator(validatorId) {

        const response =
        await fetch(

            `/api/admin/monitoring/validators/${validatorId}`

        );

        return await response.json();

    }

    async validatorMetrics() {

        const response =
        await fetch(

            "/api/admin/monitoring/validators/metrics"

        );

        return await response.json();

    }

    /* =====================================================
       TREASURY
    ===================================================== */

    async treasuryStatus() {

        const response =
        await fetch(

            "/api/admin/monitoring/treasury"

        );

        return await response.json();

    }

    async treasuryMovements() {

        const response =
        await fetch(

            "/api/admin/monitoring/treasury/movements"

        );

        return await response.json();

    }

    /* =====================================================
       ASSETS
    ===================================================== */

    async assets() {

        const response =
        await fetch(

            "/api/admin/monitoring/assets"

        );

        return await response.json();

    }

    async asset(symbol) {

        const response =
        await fetch(

            `/api/admin/monitoring/assets/${symbol}`

        );

        return await response.json();

    }

    /* =====================================================
       BRIDGE
    ===================================================== */

    async bridgeStatus() {

        const response =
        await fetch(

            "/api/admin/monitoring/bridge"

        );

        return await response.json();

    }

    async bridgeTransfers() {

        const response =
        await fetch(

            "/api/admin/monitoring/bridge/transfers"

        );

        return await response.json();

    }

    /* =====================================================
       WALLETS
    ===================================================== */

    async walletMetrics() {

        const response =
        await fetch(

            "/api/admin/monitoring/wallets"

        );

        return await response.json();

    }

    async activeWallets() {

        const response =
        await fetch(

            "/api/admin/monitoring/wallets/active"

        );

        return await response.json();

    }

    /* =====================================================
       SECURITY
    ===================================================== */

    async securityStatus() {

        const response =
        await fetch(

            "/api/admin/monitoring/security"

        );

        return await response.json();

    }

    async suspiciousActivity() {

        const response =
        await fetch(

            "/api/admin/monitoring/security/suspicious"

        );

        return await response.json();

    }

    async attackReports() {

        const response =
        await fetch(

            "/api/admin/monitoring/security/attacks"

        );

        return await response.json();

    }

    /* =====================================================
       ALERTS
    ===================================================== */

    async alerts(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/monitoring/alerts?${query}`

        );

        return await response.json();

    }

    async acknowledgeAlert(alertId) {

        return this.request(

            "/api/admin/monitoring/alerts/ack",

            {
                alertId
            }

        );

    }

    async resolveAlert(alertId) {

        return this.request(

            "/api/admin/monitoring/alerts/resolve",

            {
                alertId
            }

        );

    }

    /* =====================================================
       PERFORMANCE
    ===================================================== */

    async performance() {

        const response =
        await fetch(

            "/api/admin/monitoring/performance"

        );

        return await response.json();

    }

    async resources() {

        const response =
        await fetch(

            "/api/admin/monitoring/resources"

        );

        return await response.json();

    }

    /* =====================================================
       AUDIT
    ===================================================== */

    async audit(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/monitoring/audit?${query}`

        );

        return await response.json();

    }

    /* =====================================================
       REPORTS
    ===================================================== */

    async exportReport(filters = {}) {

        return this.request(

            "/api/admin/monitoring/report",

            filters

        );

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    async search(keyword) {

        const response =
        await fetch(

            `/api/admin/monitoring/search?q=${encodeURIComponent(keyword)}`

        );

        return await response.json();

    }

    /* =====================================================
       CORE REQUEST
    ===================================================== */

    async request(url, payload = {}) {

        const response =
        await fetch(url, {

            method: "POST",

            headers: {
                "Content-Type":
                "application/json"
            },

            body:
            JSON.stringify(payload)

        });

        return await response.json();

    }

}

/* =====================================================
   GLOBAL INSTANCE
===================================================== */

window.BXMonitoringManager =
new BXMonitoringManager();

console.log(
    "BXS Monitoring Manager Ready"
);
