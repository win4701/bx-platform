
"use strict";

/*
=====================================================
BXS NETWORK
ANTI SPAM ENGINE
Version: 4.2.0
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
- Safe registration
- Statistics and health reporting
=====================================================
*/

class BXSpamProtection {

    constructor(config = {}) {

        if (
            !config ||
            typeof config !== "object" ||
            Array.isArray(config)
        ) {
            throw new Error("INVALID_CONFIG");
        }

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

            const value = this.config[key];

            if (
                typeof value !== "number" ||
                !Number.isFinite(value) ||
                value < 0
            ) {
                throw new Error(
                    `INVALID_CONFIG_${key.toUpperCase()}`
                );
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

            if (
                !Number.isSafeInteger(
                    this.config[key]
                )
            ) {
                throw new Error(
                    `INVALID_CONFIG_${key.toUpperCase()}`
                );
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

        return true;

    }

    getConfig() {

        return {
            ...this.config
        };

    }

    /* =====================================================
       SAFE HELPERS
    ===================================================== */

    incrementStat(name, amount = 1) {

        if (
            !Object.prototype.hasOwnProperty.call(
                this.stats,
                name
            )
        ) {
            return false;
        }

        if (
            !Number.isSafeInteger(amount) ||
            amount < 0
        ) {
            return false;
        }

        const next = this.stats[name] + amount;

        if (!Number.isSafeInteger(next)) {
            return false;
        }

        this.stats[name] = next;

        return true;

    }

    isValidTimestamp(timestamp) {

        return (
            typeof timestamp === "number" &&
            Number.isSafeInteger(timestamp) &&
            timestamp >= 0
        );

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

        if (
            ip !== undefined &&
            ip !== null &&
            !this.isValidIP(ip)
        ) {
            return false;
        }

        const now = Date.now();

        // Validate everything before modifying state.
        this.trackWallet(wallet, now);

        if (ip !== undefined && ip !== null) {
            this.trackIP(ip, now);
        }

        this.incrementStat("registered");

        return true;

    }

    /* =====================================================
       WALLET TRACKING
    ===================================================== */

    trackWallet(wallet, now = Date.now()) {

        if (!this.isValidWallet(wallet)) {
            return false;
        }

        if (!this.isValidTimestamp(now)) {
            return false;
        }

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

        if (!this.isValidIP(ip)) {
            return false;
        }

        if (!this.isValidTimestamp(now)) {
            return false;
        }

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

    countRecent(
        timestamps,
        windowMs,
        now = Date.now()
    ) {

        if (
            !Array.isArray(timestamps) ||
            !Number.isFinite(windowMs) ||
            windowMs < 0 ||
            !this.isValidTimestamp(now)
        ) {
            return 0;
        }

        const cutoff = now - windowMs;

        return timestamps.filter(timestamp => {

            return (
                this.isValidTimestamp(timestamp) &&
                timestamp > cutoff &&
                timestamp <= now
            );

        }).length;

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

        if (
            minuteCount >=
            this.config.maxTxPerMinute
        ) {

            this.banWallet(wallet);

            return {
                valid: false,
                code: "RATE_LIMIT"
            };

        }

        if (
            hourCount >=
            this.config.maxTxPerHour
        ) {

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

        const ipLimit =
            this.config.maxTxPerMinute * 5;

        if (count >= ipLimit) {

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

        if (
            !tx ||
            typeof tx !== "object" ||
            Array.isArray(tx)
        ) {
            return true;
        }

        if (
            typeof tx.fee !== "number" &&
            typeof tx.fee !== "string"
        ) {
            return true;
        }

        if (
            typeof tx.fee === "string" &&
            !tx.fee.trim()
        ) {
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

        const now = Date.now();

        if (data.bannedUntil <= now) {
            this.incrementStat("walletBans");
        }

        const bannedUntil =
            now + this.config.banDuration;

        if (!Number.isSafeInteger(bannedUntil)) {
            return false;
        }

        data.bannedUntil = bannedUntil;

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

        const now = Date.now();

        if (data.bannedUntil <= now) {
            this.incrementStat("ipBans");
        }

        const bannedUntil =
            now + this.config.banDuration;

        if (!Number.isSafeInteger(bannedUntil)) {
            return false;
        }

        data.bannedUntil = bannedUntil;

        return true;

    }

    /* =====================================================
       UNBAN
    ===================================================== */

    unbanWallet(wallet) {

        if (!this.isValidWallet(wallet)) {
            return false;
        }

        const data = this.wallets.get(wallet);

        if (!data) {
            return false;
        }

        data.bannedUntil = 0;

        return true;

    }

    unbanIP(ip) {

        if (!this.isValidIP(ip)) {
            return false;
        }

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

            this.incrementStat("rejected");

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

            this.incrementStat("rejected");

            return {
                valid: false,
                code: "INVALID_METADATA"
            };

        }

        const wallet = tx.from;
        const ip = meta.ip;

        if (!this.isValidWallet(wallet)) {

            this.incrementStat("rejected");

            return {
                valid: false,
                code: "INVALID_WALLET"
            };

        }

        if (this.isBlacklisted(wallet)) {

            this.incrementStat("blacklistRejected");
            this.incrementStat("rejected");

            return {
                valid: false,
                code: "BLACKLISTED"
            };

        }

        // Validate IP before performing any registration.
        if (
            ip !== undefined &&
            ip !== null &&
            !this.isValidIP(ip)
        ) {

            this.incrementStat("rejected");

            return {
                valid: false,
                code: "INVALID_IP"
            };

        }

        const walletCheck = this.checkWallet(wallet);

        if (!walletCheck.valid) {

            this.incrementStat("rejected");

            return walletCheck;

        }

        if (ip !== undefined && ip !== null) {

            const ipCheck = this.checkIP(ip);

            if (!ipCheck.valid) {

                this.incrementStat("rejected");

                return ipCheck;

            }

        }

        if (this.detectBurst(wallet)) {

            this.incrementStat("burstDetected");
            this.incrementStat("rejected");

            return {
                valid: false,
                code: "BURST_DETECTED"
            };

        }

        if (this.detectLowFeeSpam(tx)) {

            this.incrementStat("lowFeeRejected");
            this.incrementStat("rejected");

            return {
                valid: false,
                code: "LOW_FEE_SPAM"
            };

        }

        // Register only after every validation succeeds.
        if (!this.register(wallet, ip)) {

            this.incrementStat("rejected");

            return {
                valid: false,
                code: "REGISTRATION_FAILED"
            };

        }

        this.incrementStat("accepted");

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
                timestamp =>
                    this.isValidTimestamp(timestamp) &&
                    timestamp > hourAgo &&
                    timestamp <= now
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
                timestamp =>
                    this.isValidTimestamp(timestamp) &&
                    timestamp > hourAgo &&
                    timestamp <= now
            );

            if (
                data.timestamps.length === 0 &&
                data.bannedUntil <= now
            ) {
                this.ips.delete(ip);
            }

        }

        this.incrementStat("cleanupRuns");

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

        if (
            typeof this.cleanupTimer.unref === "function"
        ) {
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

            activeWalletBans: Array.from(
                this.wallets.values()
            ).filter(
                item => item.bannedUntil > Date.now()
            ).length,

            activeIPBans: Array.from(
                this.ips.values()
            ).filter(
                item => item.bannedUntil > Date.now()
            ).length,

            ...this.stats

        };

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        const stats = this.getStats();

        return {

            status: "healthy",

            cleanupRunning:
                this.cleanupTimer !== null,

            trackedWallets:
                stats.trackedWallets,

            trackedIPs:
                stats.trackedIPs,

            blacklistSize:
                stats.blacklist,

            activeWalletBans:
                stats.activeWalletBans,

            activeIPBans:
                stats.activeIPBans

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
