"use strict";

/*
==================================================
BXS NETWORK
BRIDGE VALIDATION ENGINE
Version: 4.0.0
==================================================
*/

class BXBridgeValidator {

    constructor(options = {}) {

        this.assets =
            options.assets;

        this.liquidity =
            options.liquidity;

        this.security =
            options.security;

        this.networks =
            options.networks || [

                "BXS",
                "BTC",
                "ETH",
                "BNB",
                "DOGE",
                "TRON"

            ];

        this.assetsList =
            options.assetsList || [

                "BX",
                "BXC",
                "USDC",
                "WBTC",
                "WETH"

            ];

    }

    /*
    ==========================================
    MAIN VALIDATOR
    ==========================================
    */

    async validateTransfer(
        payload
    ) {

        this.validateNetwork(
            payload.sourceChain
        );

        this.validateNetwork(
            payload.destinationChain
        );

        this.validateAsset(
            payload.asset
        );

        this.validateAmount(
            payload.amount
        );

        this.validateAddress(
            payload.sender
        );

        this.validateAddress(
            payload.recipient
        );

        await this.validateLiquidity(
            payload
        );

        await this.validateRisk(
            payload
        );

        return true;

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    validateNetwork(
        network
    ) {

        if (

            !this.networks.includes(
                network
            )

        ) {

            throw new Error(
                `Unsupported network: ${network}`
            );

        }

        return true;

    }

    /*
    ==========================================
    ASSET
    ==========================================
    */

    validateAsset(
        asset
    ) {

        if (

            !this.assetsList.includes(
                asset
            )

        ) {

            throw new Error(
                `Unsupported asset: ${asset}`
            );

        }

        return true;

    }

    /*
    ==========================================
    AMOUNT
    ==========================================
    */

    validateAmount(
        amount
    ) {

        if (

            typeof amount !==
            "number"

        ) {

            throw new Error(
                "Amount must be numeric"
            );

        }

        if (amount <= 0) {

            throw new Error(
                "Invalid amount"
            );

        }

        return true;

    }

    /*
    ==========================================
    ADDRESS
    ==========================================
    */

    validateAddress(
        address
    ) {

        if (

            !address ||

            typeof address !==
            "string"

        ) {

            throw new Error(
                "Invalid address"
            );

        }

        if (

            address.length < 20

        ) {

            throw new Error(
                "Address too short"
            );

        }

        return true;

    }

    /*
    ==========================================
    LIQUIDITY
    ==========================================
    */

    async validateLiquidity(
        payload
    ) {

        if (
            !this.liquidity
        ) {

            return true;
        }

        return this.liquidity
            .verifyLiquidity(

                payload.asset,

                payload.amount

            );

    }

    /*
    ==========================================
    SECURITY
    ==========================================
    */

    async validateRisk(
        payload
    ) {

        if (
            !this.security
        ) {

            return true;
        }

        return this.security
            .validateTransfer(
                payload
            );

    }

    /*
    ==========================================
    DUPLICATES
    ==========================================
    */

    async validateDuplicate(
        transferId,
        repository
    ) {

        const exists =

            await repository.findOne({

                id:
                    transferId

            });

        if (exists) {

            throw new Error(
                "Duplicate transfer"
            );

        }

        return true;

    }

    /*
    ==========================================
    CONFIRMATIONS
    ==========================================
    */

    validateConfirmations(
        current,
        required
    ) {

        return current >= required;

    }

    /*
    ==========================================
    ROUTE
    ==========================================
    */

    validateRoute(
        source,
        destination
    ) {

        if (
            source === destination
        ) {

            throw new Error(
                "Invalid route"
            );

        }

        return true;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            supportedNetworks:
                this.networks.length,

            supportedAssets:
                this.assetsList.length

        };

    }

}

module.exports =
    BXBridgeValidator;
