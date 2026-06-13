"use strict";

/* =====================================================
   BXS NETWORK
   ROOT ADMIN CONTROLLER
   Version: 1.0.0
===================================================== */

class BXAdmin {

    constructor() {

        this.state = {
            admin: null,
            permissions: [],
            network: null
        };

        this.init();

    }

    /* =====================================================
       INIT
    ===================================================== */

    async init() {

        console.log(
            "BXS Admin Panel Initializing..."
        );

        this.bindEvents();

        await this.loadAdmin();

        await this.loadDashboard();

        await this.loadNetworkStatus();

    }

    /* =====================================================
       EVENTS
    ===================================================== */

    bindEvents() {

        document
        .querySelectorAll(
            "[data-page]"
        )
        .forEach(item => {

            item.addEventListener(
                "click",
                () => {

                    this.openPage(
                        item.dataset.page
                    );

                }
            );

        });

        const logoutBtn =
        document.getElementById(
            "logout-btn"
        );

        if(logoutBtn){

            logoutBtn.addEventListener(
                "click",
                () => this.logout()
            );

        }

    }

    /* =====================================================
       ROUTER
    ===================================================== */

    openPage(page){

        document
        .querySelectorAll(
            "main section"
        )
        .forEach(section => {

            section.style.display =
            "none";

        });

        const target =
        document.getElementById(
            `${page}-page`
        );

        if(target){

            target.style.display =
            "block";

        }

    }

    /* =====================================================
       ADMIN
    ===================================================== */

    async loadAdmin(){

        try{

            const response =
            await fetch(
                "/api/admin/profile"
            );

            const data =
            await response.json();

            this.state.admin =
            data;

            const adminName =
            document.getElementById(
                "admin-name"
            );

            if(adminName){

                adminName.textContent =
                data.username ||
                "ROOT_ADMIN";

            }

        }catch(error){

            console.error(error);

        }

    }

    logout(){

        localStorage.clear();

        location.href =
        "/login";

    }

    /* =====================================================
       DASHBOARD
    ===================================================== */

    async loadDashboard(){

        try{

            const response =
            await fetch(
                "/api/admin/dashboard"
            );

            const data =
            await response.json();

            this.updateElement(
                "wallet-count",
                data.wallets || 0
            );

            this.updateElement(
                "validator-count",
                data.validators || 0
            );

            this.updateElement(
                "supply-count",
                data.supply || 0
            );

            this.updateElement(
                "treasury-balance",
                `${data.treasury || 0} BX`
            );

        }catch(error){

            console.error(error);

        }

    }

    /* =====================================================
       NETWORK STATUS
    ===================================================== */

    async loadNetworkStatus(){

        try{

            const response =
            await fetch(
                "/api/admin/network"
            );

            const data =
            await response.json();

            const status =
            document.getElementById(
                "network-status"
            );

            if(status){

                status.textContent =
                data.status ||
                "ONLINE";

            }

        }catch(error){

            console.error(error);

        }

    }

    /* =====================================================
       WALLETS
    ===================================================== */

    async freezeWallet(address){

        return this.post(
            "/api/admin/wallet/freeze",
            { address }
        );

    }

    async unfreezeWallet(address){

        return this.post(
            "/api/admin/wallet/unfreeze",
            { address }
        );

    }

    async blacklistWallet(address){

        return this.post(
            "/api/admin/wallet/blacklist",
            { address }
        );

    }

    async whitelistWallet(address){

        return this.post(
            "/api/admin/wallet/whitelist",
            { address }
        );

    }

    /* =====================================================
       TRANSFERS
    ===================================================== */

    async transfer(data){

        return this.post(
            "/api/admin/transfer",
            data
        );

    }

    async reverseTransfer(id){

        return this.post(
            "/api/admin/transfer/reverse",
            { id }
        );

    }

    /* =====================================================
       WITHDRAWALS
    ===================================================== */

    async approveWithdrawal(id){

        return this.post(
            "/api/admin/withdraw/approve",
            { id }
        );

    }

    async rejectWithdrawal(id){

        return this.post(
            "/api/admin/withdraw/reject",
            { id }
        );

    }

    /* =====================================================
       ASSETS
    ===================================================== */

    async mintAsset(data){

        return this.post(
            "/api/admin/assets/mint",
            data
        );

    }

    async burnAsset(data){

        return this.post(
            "/api/admin/assets/burn",
            data
        );

    }

    async freezeAsset(symbol){

        return this.post(
            "/api/admin/assets/freeze",
            { symbol }
        );

    }

    /* =====================================================
       TREASURY
    ===================================================== */

    async treasuryTransfer(data){

        return this.post(
            "/api/admin/treasury/transfer",
            data
        );

    }

    async distributeRewards(){

        return this.post(
            "/api/admin/treasury/rewards"
        );

    }

    /* =====================================================
       VALIDATORS
    ===================================================== */

    async addValidator(data){

        return this.post(
            "/api/admin/validator/add",
            data
        );

    }

    async suspendValidator(id){

        return this.post(
            "/api/admin/validator/suspend",
            { id }
        );

    }

    async slashValidator(id){

        return this.post(
            "/api/admin/validator/slash",
            { id }
        );

    }

    /* =====================================================
       BRIDGE
    ===================================================== */

    async pauseBridge(){

        return this.post(
            "/api/admin/bridge/pause"
        );

    }

    async resumeBridge(){

        return this.post(
            "/api/admin/bridge/resume"
        );

    }

    /* =====================================================
       GOVERNANCE
    ===================================================== */

    async executeProposal(id){

        return this.post(
            "/api/admin/governance/execute",
            { id }
        );

    }

    async cancelProposal(id){

        return this.post(
            "/api/admin/governance/cancel",
            { id }
        );

    }

    /* =====================================================
       EMERGENCY
    ===================================================== */

    async pauseNetwork(){

        return this.post(
            "/api/admin/network/pause"
        );

    }

    async resumeNetwork(){

        return this.post(
            "/api/admin/network/resume"
        );

    }

    async emergencyLockdown(){

        return this.post(
            "/api/admin/emergency"
        );

    }

    /* =====================================================
       HELPERS
    ===================================================== */

    async post(url,data={}){

        const response =
        await fetch(url,{

            method:"POST",

            headers:{
                "Content-Type":
                "application/json"
            },

            body:
            JSON.stringify(data)

        });

        return response.json();

    }

    updateElement(id,value){

        const element =
        document.getElementById(id);

        if(element){

            element.textContent =
            value;

        }

    }

}

/* =====================================================
   INSTANCE
===================================================== */

window.BXAdmin =
new BXAdmin();

/* =====================================================
   READY
===================================================== */

console.log(
    "BXS ROOT ADMIN READY"
);
