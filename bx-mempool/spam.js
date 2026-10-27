"use strict";

/*
=====================================================
BXS NETWORK
ANTI SPAM ENGINE
Version: 3.0.0
=====================================================

Features:
- Wallet rate limiting
- IP rate limiting
- Burst detection
- Low fee spam detection
- Wallet blacklist
- Temporary wallet bans
- Temporary IP bans
- Automatic cleanup scheduling
- Statistics and health reporting
=====================================================
*/

class BXSpamProtection {

    constructor(config = {}) {

        this.wallets = new Map();
        this.ips = new Map();

        this.blacklist = new Set();

        this.config = {
            maxTxPerMinute: 60,
            maxTxPerHour: 1000,
            maxBurst: 20,
            banDuration: 3600000,
            cleanupInterval: 300000,
            lowFeeThreshold: 0.00001,
            ...config
        };

        this.validateConfig();

        this.stats = {
            registered: 0,
            accepted: 0,
            rejected: 0,
            walletBans: 0,
            ipBans: 0,
            burstDetected: 0,
            lowFeeRejected: 0,
            blacklistRejected: 0,
            cleanupRuns: 0
        };

        this.cleanupTimer = null;

        this.startCleanup();

    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        const numericSettings = [
            "maxTxPerMinute",
            "maxTxPerHour",
            "maxBurst",
            "banDuration",
            "cleanupInterval",
            "lowFeeThreshold"
        ];

        for (const key of numericSettings) {

            if (
                !Number.isFinite(this.config[key]) ||
                this.config[key] < 0
            ) {
                throw new Error(`INVALID_CONFIG_${key.toUpperCase()}`);
            }

        }

        const integerSettings = [
            "maxTxPerMinute",
            "maxTxPerHour",
            "maxBurst",
            "banDuration",
            "cleanupInterval"
        ];

        for (const key of integerSettings) {

            if (!Number.isSafeInteger(this.config[key])) {
                throw new Error(`INVALID_CONFIG_${key.toUpperCase()}`);
            }

        }

        if (
            this.config.maxTxPerMinute < 1 ||
            this.config.maxTxPerHour < 1 ||
            this.config.maxBurst < 1 ||
            this.config.banDuration < 1 ||
            this.config.cleanupInterval < 1
        ) {
            throw new Error("INVALID_SPAM_CONFIG");
        }

    }

    /* =====================================================
       INPUT VALIDATION
    ===================================================== */

    isValidWallet(wallet) {

        return (
            typeof wallet === "string" &&
            wallet.trim().length > 0
        );

    }

    isValidIP(ip) {

        return (
            typeof ip === "string" &&
            ip.trim().length > 0
        );

    }

    /* =====================================================
       REGISTER TRANSACTION
    ===================================================== */

    register(wallet, ip) {

        if (!this.isValidWallet(wallet)) {
            return false;
        }

        const now = Date.now();

        this.trackWallet(wallet, now);

        if (ip !== undefined && ip !== null) {

            if (!this.isValidIP(ip)) {
                return false;
            }

            this.trackIP(ip, now);

        }

        this.stats.registered++;

        return true;

    }

    /* =====================================================
       WALLET TRACKING
    ===================================================== */

    trackWallet(wallet, now = Date.now()) {

        if (!this.wallets.has(wallet)) {

            this.wallets.set(wallet, {
                timestamps: [],
                bannedUntil: 0
            });

        }

        const data = this.wallets.get(wallet);

        data.timestamps.push(now);

        return true;

    }

    /* =====================================================
       IP TRACKING
    ===================================================== */

    trackIP(ip, now = Date.now()) {

        if (!this.ips.has(ip)) {

            this.ips.set(ip, {
                timestamps: [],
                bannedUntil: 0
            });

        }

        const data = this.ips.get(ip);

        data.timestamps.push(now);

        return true;

    }

    /* =====================================================
       WINDOW COUNTS
    ===================================================== */

    countRecent(timestamps, windowMs, now = Date.now()) {

        const cutoff = now - windowMs;

        return timestamps.filter(
            timestamp => timestamp > cutoff
        ).length;

    }

    /* =====================================================
       CHECK WALLET
    ===================================================== */

    checkWallet(wallet) {

        if (!this.isValidWallet(wallet)) {

            return {
                valid: false,
                code: "INVALID_WALLET"
            };

        }

        const data = this.wallets.get(wallet);

        if (!data) {

            return {
                valid: true,
                code: "OK"
            };

        }

        const now = Date.now();

        if (data.bannedUntil > now) {

            return {
                valid: false,
                code: "WALLET_BANNED",
                bannedUntil: data.bannedUntil
            };

        }

        const minuteCount = this.countRecent(
            data.timestamps,
            60000,
            now
        );

        const hourCount = this.countRecent(
            data.timestamps,
            3600000,
            now
        );

        if (minuteCount >= this.config.maxTxPerMinute) {

            this.banWallet(wallet);

            return {
                valid: false,
                code: "RATE_LIMIT"
            };

        }

        if (hourCount >= this.config.maxTxPerHour) {

            this.banWallet(wallet);

            return {
                valid: false,
                code: "SPAM_DETECTED"
            };

        }

        return {
            valid: true,
            code: "OK"
        };

    }

    /* =====================================================
       CHECK IP
    ===================================================== */

    checkIP(ip) {

        if (!this.isValidIP(ip)) {

            return {
                valid: false,
                code: "INVALID_IP"
            };

        }

        const data = this.ips.get(ip);

        if (!data) {

            return {
                valid: true,
                code: "OK"
            };

        }

        const now = Date.now();

        if (data.bannedUntil > now) {

            return {
                valid: false,
                code: "IP_BANNED",
                bannedUntil: data.bannedUntil
            };

        }

        const count = this.countRecent(
            data.timestamps,
            60000,
            now
        );

        if (count >= this.config.maxTxPerMinute * 5) {

            this.banIP(ip);

            return {
                valid: false,
                code: "IP_FLOOD"
            };

        }

        return {
            valid: true,
            code: "OK"
        };

    }

    /* =====================================================
       BURST DETECTION
    ===================================================== */

    detectBurst(wallet) {

        if (!this.isValidWallet(wallet)) {
            return false;
        }

        const data = this.wallets.get(wallet);

        if (!data) {
            return false;
        }

        const count = this.countRecent(
            data.timestamps,
            5000
        );

        return count >= this.config.maxBurst;

    }

    /* =====================================================
       LOW FEE SPAM
    ===================================================== */

    detectLowFeeSpam(tx) {

        if (!tx || typeof tx !== "object") {
            return true;
        }

        const fee = Number(tx.fee);

        if (
            !Number.isFinite(fee) ||
            fee < 0
        ) {
            return true;
        }

        return fee < this.config.lowFeeThreshold;

    }

    /* =====================================================
       BLACKLIST
    ===================================================== */

    isBlacklisted(wallet) {

        if (!this.isValidWallet(wallet)) {
            return false;
        }

        return this.blacklist.has(wallet);

    }

    addBlacklist(wallet) {

        if (!this.isValidWallet(wallet)) {
            return false;
        }

        this.blacklist.add(wallet);

        return true;

    }

    removeBlacklist(wallet) {

        if (!this.isValidWallet(wallet)) {
            return false;
        }

        return this.blacklist.delete(wallet);

    }

    /* =====================================================
       BANS
    ===================================================== */

    banWallet(wallet) {

        if (!this.isValidWallet(wallet)) {
            return false;
        }

        const data = this.wallets.get(wallet);

        if (!data) {
            return false;
        }

        if (data.bannedUntil <= Date.now()) {
            this.stats.walletBans++;
        }

        data.bannedUntil =
            Date.now() + this.config.banDuration;

        return true;

    }

    banIP(ip) {

        if (!this.isValidIP(ip)) {
            return false;
        }

        const data = this.ips.get(ip);

        if (!data) {
            return false;
        }

        if (data.bannedUntil <= Date.now()) {
            this.stats.ipBans++;
        }

        data.bannedUntil =
            Date.now() + this.config.banDuration;

        return true;

    }

    /* =====================================================
       UNBAN
    ===================================================== */

    unbanWallet(wallet) {

        const data = this.wallets.get(wallet);

        if (!data) {
            return false;
        }

        data.bannedUntil = 0;

        return true;

    }

    unbanIP(ip) {

        const data = this.ips.get(ip);

        if (!data) {
            return false;
        }

        data.bannedUntil = 0;

        return true;

    }

    /* =====================================================
       FULL VALIDATION
    ===================================================== */

    validate(tx, meta = {}) {

        if (
            !tx ||
            typeof tx !== "object" ||
            Array.isArray(tx)
        ) {

            this.stats.rejected++;

            return {
                valid: false,
                code: "INVALID_TRANSACTION"
            };

        }

        if (
            !meta ||
            typeof meta !== "object" ||
            Array.isArray(meta)
        ) {

            this.stats.rejected++;

            return {
                valid: false,
                code: "INVALID_METADATA"
            };

        }

        const wallet = tx.from;
        const ip = meta.ip;

        if (!this.isValidWallet(wallet)) {

            this.stats.rejected++;

            return {
                valid: false,
                code: "INVALID_WALLET"
            };

        }

        if (this.isBlacklisted(wallet)) {

            this.stats.blacklistRejected++;
            this.stats.rejected++;

            return {
                valid: false,
                code: "BLACKLISTED"
            };

        }

        const walletCheck = this.checkWallet(wallet);

        if (!walletCheck.valid) {

            this.stats.rejected++;

            return walletCheck;

        }

        if (ip !== undefined && ip !== null) {

            if (!this.isValidIP(ip)) {

                this.stats.rejected++;

                return {
                    valid: false,
                    code: "INVALID_IP"
                };

            }

            const ipCheck = this.checkIP(ip);

            if (!ipCheck.valid) {

                this.stats.rejected++;

                return ipCheck;

            }

        }

        if (this.detectBurst(wallet)) {

            this.stats.burstDetected++;
            this.stats.rejected++;

            return {
                valid: false,
                code: "BURST_DETECTED"
            };

        }

        if (this.detectLowFeeSpam(tx)) {

            this.stats.lowFeeRejected++;
            this.stats.rejected++;

            return {
                valid: false,
                code: "LOW_FEE_SPAM"
            };

        }

        // Register only after all checks pass.
        if (!this.register(wallet, ip)) {

            this.stats.rejected++;

            return {
                valid: false,
                code: "REGISTRATION_FAILED"
            };

        }

        this.stats.accepted++;

        return {
            valid: true,
            code: "OK"
        };

    }

    /* =====================================================
       CLEANUP
    ===================================================== */

    cleanup() {

        const now = Date.now();
        const hourAgo = now - 3600000;

        for (const [wallet, data] of this.wallets) {

            data.timestamps = data.timestamps.filter(
                timestamp => timestamp > hourAgo
            );

            if (
                data.timestamps.length === 0 &&
                data.bannedUntil <= now
            ) {
                this.wallets.delete(wallet);
            }

        }

        for (const [ip, data] of this.ips) {

            data.timestamps = data.timestamps.filter(
                timestamp => timestamp > hourAgo
            );

            if (
                data.timestamps.length === 0 &&
                data.bannedUntil <= now
            ) {
                this.ips.delete(ip);
            }

        }

        this.stats.cleanupRuns++;

        return true;

    }

    /* =====================================================
       AUTOMATIC CLEANUP
    ===================================================== */

    startCleanup() {

        if (this.cleanupTimer) {
            return false;
        }

        this.cleanupTimer = setInterval(
            () => {
                try {
                    this.cleanup();
                } catch (error) {
                    // Cleanup failure must not crash the process.
                }
            },
            this.config.cleanupInterval
        );

        if (typeof this.cleanupTimer.unref === "function") {
            this.cleanupTimer.unref();
        }

        return true;

    }

    stopCleanup() {

        if (!this.cleanupTimer) {
            return false;
        }

        clearInterval(this.cleanupTimer);

        this.cleanupTimer = null;

        return true;

    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    getStats() {

        return {
            trackedWallets: this.wallets.size,
            trackedIPs: this.ips.size,
            blacklist: this.blacklist.size,
            ...this.stats
        };

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        return {
            status: "healthy",
            cleanupRunning: this.cleanupTimer !== null,
            trackedWallets: this.wallets.size,
            trackedIPs: this.ips.size,
            blacklistSize: this.blacklist.size
        };

    }

    /* =====================================================
       CONFIG
    ===================================================== */

    getConfig() {

        return {
            ...this.config
        };

    }

    /* =====================================================
       RESET
    ===================================================== */

    reset() {

        this.wallets.clear();
        this.ips.clear();
        this.blacklist.clear();

        for (const key of Object.keys(this.stats)) {
            this.stats[key] = 0;
        }

        return true;

    }

    /* =====================================================
       SHUTDOWN
    ===================================================== */

    shutdown() {

        this.stopCleanup();

        return true;

    }

}

/* =====================================================
   SINGLETON
===================================================== */

const spamProtection = new BXSpamProtection();

/* =====================================================
   EXPORTS
===================================================== */

module.exports = spamProtection;
module.exports.BXSpamProtection = BXSpamProtection;
