"use strict";

/*
=====================================================
BXS NETWORK
ANTI SPAM ENGINE
Version: 2.0.0
=====================================================
*/

class BXSpamProtection {

    constructor(config = {}) {

        this.wallets = new Map();
        this.ips = new Map();

        this.blacklist = new Set();

        this.config = {

            maxTxPerMinute:
                config.maxTxPerMinute || 60,

            maxTxPerHour:
                config.maxTxPerHour || 1000,

            maxBurst:
                config.maxBurst || 20,

            banDuration:
                config.banDuration || 3600000,

            cleanupInterval:
                config.cleanupInterval || 300000

        };

    }

    /* =====================================================
       REGISTER TRANSACTION
    ===================================================== */

    register(wallet, ip) {

        const now = Date.now();

        this.trackWallet(wallet, now);

        if (ip) {

            this.trackIP(ip, now);

        }

    }

    /* =====================================================
       WALLET TRACKING
    ===================================================== */

    trackWallet(wallet, now) {

        if (!this.wallets.has(wallet)) {

            this.wallets.set(wallet, {

                timestamps: [],
                bannedUntil: 0

            });

        }

        const data =
            this.wallets.get(wallet);

        data.timestamps.push(now);

    }

    /* =====================================================
       IP TRACKING
    ===================================================== */

    trackIP(ip, now) {

        if (!this.ips.has(ip)) {

            this.ips.set(ip, {

                timestamps: [],
                bannedUntil: 0

            });

        }

        const data =
            this.ips.get(ip);

        data.timestamps.push(now);

    }

    /* =====================================================
       CHECK WALLET
    ===================================================== */

    checkWallet(wallet) {

        const data =
            this.wallets.get(wallet);

        if (!data) {

            return {
                valid: true
            };

        }

        const now =
            Date.now();

        if (

            data.bannedUntil >
            now

        ) {

            return {

                valid: false,

                code:
                    "WALLET_BANNED"

            };

        }

        const minute =
            now - 60000;

        const hour =
            now - 3600000;

        const minuteCount =
            data.timestamps.filter(

                ts => ts > minute

            ).length;

        const hourCount =
            data.timestamps.filter(

                ts => ts > hour

            ).length;

        if (

            minuteCount >
            this.config.maxTxPerMinute

        ) {

            this.banWallet(wallet);

            return {

                valid: false,

                code:
                    "RATE_LIMIT"

            };

        }

        if (

            hourCount >
            this.config.maxTxPerHour

        ) {

            this.banWallet(wallet);

            return {

                valid: false,

                code:
                    "SPAM_DETECTED"

            };

        }

        return {

            valid: true

        };

    }

    /* =====================================================
       CHECK IP
    ===================================================== */

    checkIP(ip) {

        const data =
            this.ips.get(ip);

        if (!data) {

            return {
                valid: true
            };

        }

        const now =
            Date.now();

        if (

            data.bannedUntil >
            now

        ) {

            return {

                valid: false,

                code:
                    "IP_BANNED"

            };

        }

        const minute =
            now - 60000;

        const count =
            data.timestamps.filter(

                ts => ts > minute

            ).length;

        if (

            count >
            this.config.maxTxPerMinute * 5

        ) {

            this.banIP(ip);

            return {

                valid: false,

                code:
                    "IP_FLOOD"

            };

        }

        return {

            valid: true

        };

    }

    /* =====================================================
       BURST DETECTION
    ===================================================== */

    detectBurst(wallet) {

        const data =
            this.wallets.get(wallet);

        if (!data)
            return false;

        const now =
            Date.now();

        const lastFiveSeconds =
            now - 5000;

        const count =
            data.timestamps.filter(

                ts =>
                    ts >
                    lastFiveSeconds

            ).length;

        return (

            count >
            this.config.maxBurst

        );

    }

    /* =====================================================
       LOW FEE SPAM
    ===================================================== */

    detectLowFeeSpam(tx) {

        const fee =
            Number(tx.fee || 0);

        return fee < 0.00001;

    }

    /* =====================================================
       BLACKLIST
    ===================================================== */

    isBlacklisted(wallet) {

        return this.blacklist.has(
            wallet
        );

    }

    addBlacklist(wallet) {

        this.blacklist.add(
            wallet
        );

    }

    removeBlacklist(wallet) {

        this.blacklist.delete(
            wallet
        );

    }

    /* =====================================================
       BANS
    ===================================================== */

    banWallet(wallet) {

        const data =
            this.wallets.get(wallet);

        if (!data)
            return;

        data.bannedUntil =

            Date.now() +

            this.config.banDuration;

    }

    banIP(ip) {

        const data =
            this.ips.get(ip);

        if (!data)
            return;

        data.bannedUntil =

            Date.now() +

            this.config.banDuration;

    }

    /* =====================================================
       CLEANUP
    ===================================================== */

    cleanup() {

        const hourAgo =
            Date.now() - 3600000;

        for (

            const data

            of this.wallets.values()

        ) {

            data.timestamps =

                data.timestamps.filter(

                    ts =>
                        ts > hourAgo

                );

        }

        for (

            const data

            of this.ips.values()

        ) {

            data.timestamps =

                data.timestamps.filter(

                    ts =>
                        ts > hourAgo

                );

        }

    }

    /* =====================================================
       STATS
    ===================================================== */

    getStats() {

        return {

            trackedWallets:
                this.wallets.size,

            trackedIPs:
                this.ips.size,

            blacklist:
                this.blacklist.size

        };

    }

    /* =====================================================
       FULL CHECK
    ===================================================== */

    validate(tx, meta = {}) {

        const wallet =
            tx.from;

        const ip =
            meta.ip;

        if (

            this.isBlacklisted(
                wallet
            )

        ) {

            return {

                valid: false,

                code:
                    "BLACKLISTED"

            };

        }

        const walletCheck =
            this.checkWallet(
                wallet
            );

        if (!walletCheck.valid) {

            return walletCheck;

        }

        if (ip) {

            const ipCheck =
                this.checkIP(ip);

            if (!ipCheck.valid) {

                return ipCheck;

            }

        }

        if (

            this.detectBurst(
                wallet
            )

        ) {

            return {

                valid: false,

                code:
                    "BURST_DETECTED"

            };

        }

        if (

            this.detectLowFeeSpam(
                tx
            )

        ) {

            return {

                valid: false,

                code:
                    "LOW_FEE_SPAM"

            };

        }

        return {

            valid: true,

            code: "OK"

        };

    }

}

module.exports =
    new BXSpamProtection();
