"use strict";

/*
====================================================
BXS NETWORK
VALIDATION ENGINE
Version: 3.0.0
====================================================
*/

const Hashing = require("./hashing");
const MerkleTree = require("./merkle");

class Validator {

    /*
    ==========================================
    BLOCK
    ==========================================
    */

    static validateBlock(
        block,
        previous = null
    ) {

        const errors = [];

        if (!block) {

            errors.push(
                "BLOCK_NOT_FOUND"
            );

            return {

                valid: false,

                errors

            };

        }

        if (

            previous &&

            block.height !==

            previous.height + 1

        ) {

            errors.push(
                "INVALID_HEIGHT"
            );

        }

        if (

            previous &&

            block.previousHash !==

            previous.hash

        ) {

            errors.push(
                "INVALID_PREVIOUS_HASH"
            );

        }

        if (

            !Validator.verifyBlockHash(
                block
            )

        ) {

            errors.push(
                "INVALID_BLOCK_HASH"
            );

        }

        if (

            !Validator.verifyMerkleRoot(
                block
            )

        ) {

            errors.push(
                "INVALID_MERKLE_ROOT"
            );

        }

        if (

            !Validator.validateTimestamp(
                block.timestamp
            )

        ) {

            errors.push(
                "INVALID_TIMESTAMP"
            );

        }

        if (

            !Validator.validateTransactions(
                block.transactions
            )

        ) {

            errors.push(
                "INVALID_TRANSACTIONS"
            );

        }

        return {

            valid:

                errors.length === 0,

            errors

        };

    }

    /*
    ==========================================
    TRANSACTION
    ==========================================
    */

    static validateTransaction(
        tx
    ) {

        const errors = [];

        if (!tx) {

            errors.push(
                "TRANSACTION_NOT_FOUND"
            );

            return {

                valid: false,

                errors

            };

        }

        if (!tx.hash) {

            errors.push(
                "MISSING_HASH"
            );

        }

        if (!tx.from) {

            errors.push(
                "MISSING_FROM"
            );

        }

        if (!tx.to) {

            errors.push(
                "MISSING_TO"
            );

        }

        if (

            BigInt(
                tx.amount || 0
            ) <= 0n

        ) {

            errors.push(
                "INVALID_AMOUNT"
            );

        }

        if (

            BigInt(
                tx.fee || 0
            ) < 0n

        ) {

            errors.push(
                "INVALID_FEE"
            );

        }

        if (

            tx.nonce ===
            undefined

        ) {

            errors.push(
                "INVALID_NONCE"
            );

        }

        if (

            !Validator.verifyTransactionHash(
                tx
            )

        ) {

            errors.push(
                "INVALID_HASH"
            );

        }

        return {

            valid:

                errors.length === 0,

            errors

        };

    }

    /*
    ==========================================
    BLOCK HASH
    ==========================================
    */

    static verifyBlockHash(
        block
    ) {

        const copy = {

            ...block

        };

        delete copy.hash;

        const hash =

            Hashing.object(copy);

        return hash === block.hash;

    }

    /*
    ==========================================
    TRANSACTION HASH
    ==========================================
    */

    static verifyTransactionHash(
        tx
    ) {

        const copy = {

            ...tx

        };

        delete copy.hash;

        const hash =

            Hashing.object(copy);

        return hash === tx.hash;

    }

    /*
    ==========================================
    MERKLE ROOT
    ==========================================
    */

    static verifyMerkleRoot(
        block
    ) {

        if (

            !block.transactions

        ) {

            return true;

        }

        const tree =
            new MerkleTree(

                block.transactions.map(

                    tx =>

                        tx.hash

                )

            );

        return (

            tree.root() ===

            block.merkleRoot

        );

    }

    /*
    ==========================================
    TIMESTAMP
    ==========================================
    */

    static validateTimestamp(
        timestamp
    ) {

        const now =
            Date.now();

        return (

            timestamp <=

            now + 60000

        );

    }

    /*
    ==========================================
    TRANSACTIONS
    ==========================================
    */

    static validateTransactions(
        transactions = []
    ) {

        for (

            const tx

            of

            transactions

        ) {

            const result =

                Validator.validateTransaction(
                    tx
                );

            if (

                !result.valid

            ) {

                return false;

            }

        }

        return true;

    }

    /*
    ==========================================
    ADDRESS
    ==========================================
    */

    static validateAddress(
        address
    ) {

        return (

            typeof address ===
            "string"

            &&

            /^BXS[a-zA-Z0-9]{32,64}$/

            .test(address)

        );

    }

    /*
    ==========================================
    PUBLIC KEY
    ==========================================
    */

    static validatePublicKey(
        key
    ) {

        return (

            typeof key ===
            "string"

            &&

            key.length >= 64

        );

    }

    /*
    ==========================================
    SIGNATURE
    ==========================================
    */

    static validateSignature(
        signature
    ) {

        return (

            typeof signature ===
            "string"

            &&

            signature.length >= 64

        );

    }

    /*
    ==========================================
    NONCE
    ==========================================
    */

    static validateNonce(
        nonce
    ) {

        return (

            Number.isInteger(
                nonce
            )

            &&

            nonce >= 0

        );

    }

    /*
    ==========================================
    BLOCK REWARD
    ==========================================
    */

    static validateReward(
        reward,
        expected
    ) {

        return (

            BigInt(reward) ===

            BigInt(expected)

        );

    }

    /*
    ==========================================
    CHAIN
    ==========================================
    */

    static validateChain(
        chain = []
    ) {

        for (

            let i = 1;

            i < chain.length;

            i++

        ) {

            const result =

                Validator.validateBlock(

                    chain[i],

                    chain[i - 1]

                );

            if (

                !result.valid

            ) {

                return {

                    valid: false,

                    height:
                        chain[i].height,

                    errors:
                        result.errors

                };

            }

        }

        return {

            valid: true

        };

    }

}

module.exports = Validator;
