"use strict";

/* =====================================================
   BXS NETWORK
   AUDIT ADMIN MANAGER
   Version: 1.0.0
===================================================== */

class BXAuditManager {

    constructor() {

        this.logs = [];
        this.events = [];
        this.reports = [];

    }

    /* =====================================================
       OVERVIEW
    ===================================================== */

    async overview() {

        const response =
        await fetch(
            "/api/admin/audit"
        );

        return await response.json();

    }

    /* =====================================================
       LOGS
    ===================================================== */

    async getLogs(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/audit/logs?${query}`

        );

        return await response.json();

    }

    async getLog(logId) {

        const response =
        await fetch(

            `/api/admin/audit/logs/${logId}`

        );

        return await response.json();

    }

    /* =====================================================
       EVENTS
    ===================================================== */

    async getEvents(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/audit/events?${query}`

        );

        return await response.json();

    }

    async getEvent(eventId) {

        const response =
        await fetch(

            `/api/admin/audit/events/${eventId}`

        );

        return await response.json();

    }

    /* =====================================================
       ADMIN ACTIONS
    ===================================================== */

    async adminActions(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/audit/admin-actions?${query}`

        );

        return await response.json();

    }

    async actionDetails(actionId) {

        const response =
        await fetch(

            `/api/admin/audit/admin-actions/${actionId}`

        );

        return await response.json();

    }

    /* =====================================================
       TREASURY AUDIT
    ===================================================== */

    async treasuryAudit(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/audit/treasury?${query}`

        );

        return await response.json();

    }

    /* =====================================================
       BRIDGE AUDIT
    ===================================================== */

    async bridgeAudit(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/audit/bridge?${query}`

        );

        return await response.json();

    }

    /* =====================================================
       VALIDATOR AUDIT
    ===================================================== */

    async validatorAudit(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/audit/validators?${query}`

        );

        return await response.json();

    }

    /* =====================================================
       WALLET AUDIT
    ===================================================== */

    async walletAudit(wallet) {

        const response =
        await fetch(

            `/api/admin/audit/wallet/${wallet}`

        );

        return await response.json();

    }

    /* =====================================================
       ASSET AUDIT
    ===================================================== */

    async assetAudit(symbol) {

        const response =
        await fetch(

            `/api/admin/audit/assets/${symbol}`

        );

        return await response.json();

    }

    /* =====================================================
       SECURITY AUDIT
    ===================================================== */

    async securityAudit(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/audit/security?${query}`

        );

        return await response.json();

    }

    /* =====================================================
       EMERGENCY AUDIT
    ===================================================== */

    async emergencyAudit(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/audit/emergency?${query}`

        );

        return await response.json();

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    async search(keyword) {

        const response =
        await fetch(

            `/api/admin/audit/search?q=${encodeURIComponent(keyword)}`

        );

        return await response.json();

    }

    /* =====================================================
       EXPORT
    ===================================================== */

    async exportReport({

        startDate,
        endDate,
        category

    }) {

        return this.request(

            "/api/admin/audit/export",

            {
                startDate,
                endDate,
                category
            }

        );

    }

    async exportCSV(filters = {}) {

        return this.request(

            "/api/admin/audit/export/csv",

            filters

        );

    }

    async exportJSON(filters = {}) {

        return this.request(

            "/api/admin/audit/export/json",

            filters

        );

    }

    /* =====================================================
       FORENSICS
    ===================================================== */

    async forensicInvestigation({

        target,
        type

    }) {

        return this.request(

            "/api/admin/audit/forensics",

            {
                target,
                type
            }

        );

    }

    /* =====================================================
       COMPLIANCE
    ===================================================== */

    async complianceReport() {

        const response =
        await fetch(

            "/api/admin/audit/compliance"

        );

        return await response.json();

    }

    /* =====================================================
       ANALYTICS
    ===================================================== */

    async statistics() {

        const response =
        await fetch(

            "/api/admin/audit/statistics"

        );

        return await response.json();

    }

    async activityHeatmap() {

        const response =
        await fetch(

            "/api/admin/audit/heatmap"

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

window.BXAuditManager =
new BXAuditManager();

console.log(
    "BXS Audit Manager Ready"
);
