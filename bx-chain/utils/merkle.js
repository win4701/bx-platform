"use strict";

/*
====================================================
BXS NETWORK
MERKLE TREE ENGINE
Version: 3.0.0
====================================================
*/

const Hashing = require("./hashing");

class MerkleTree {

    constructor(leaves = []) {

        this.leaves =

            leaves.map(

                leaf =>

                    Hashing.leaf(leaf)

            );

        this.layers = [];

        if (

            this.leaves.length

        ) {

            this.build();

        }

    }

    /*
    ==========================================
    BUILD TREE
    ==========================================
    */

    build() {

        this.layers = [

            this.leaves

        ];

        while (

            this.layers[
                this.layers.length - 1
            ].length > 1

        ) {

            const previous =

                this.layers[
                    this.layers.length - 1
                ];

            const next = [];

            for (

                let i = 0;

                i < previous.length;

                i += 2

            ) {

                const left =
                    previous[i];

                const right =

                    previous[i + 1] ||

                    left;

                next.push(

                    Hashing.node(

                        left,

                        right

                    )

                );

            }

            this.layers.push(
                next
            );

        }

        return this.root();

    }

    /*
    ==========================================
    ROOT
    ==========================================
    */

    root() {

        if (

            !this.layers.length

        ) {

            return null;

        }

        return this.layers[
            this.layers.length - 1
        ][0];

    }

    /*
    ==========================================
    HEIGHT
    ==========================================
    */

    height() {

        return this.layers.length;

    }

    /*
    ==========================================
    LEAF COUNT
    ==========================================
    */

    count() {

        return this.leaves.length;

    }

    /*
    ==========================================
    GET LEAF
    ==========================================
    */

    leaf(index) {

        return this.leaves[index] || null;

    }

    /*
    ==========================================
    GET PROOF
    ==========================================
    */

    proof(index) {

        if (

            index < 0 ||

            index >= this.leaves.length

        ) {

            return [];

        }

        const proof = [];

        let current =
            index;

        for (

            let level = 0;

            level <

            this.layers.length - 1;

            level++

        ) {

            const layer =
                this.layers[level];

            const isRight =

                current % 2;

            const pair =

                isRight

                    ? current - 1

                    : current + 1;

            if (

                pair < layer.length

            ) {

                proof.push({

                    position:

                        isRight

                            ? "LEFT"

                            : "RIGHT",

                    hash:
                        layer[pair]

                });

            }

            current =

                Math.floor(

                    current / 2

                );

        }

        return proof;

    }

    /*
    ==========================================
    VERIFY PROOF
    ==========================================
    */

    static verify(

        leaf,

        proof,

        root

    ) {

        let hash =

            Hashing.leaf(
                leaf
            );

        for (

            const step

            of proof

        ) {

            if (

                step.position ===
                "LEFT"

            ) {

                hash =

                    Hashing.node(

                        step.hash,

                        hash

                    );

            }

            else {

                hash =

                    Hashing.node(

                        hash,

                        step.hash

                    );

            }

        }

        return hash === root;

    }

    /*
    ==========================================
    APPEND
    ==========================================
    */

    append(data) {

        this.leaves.push(

            Hashing.leaf(data)

        );

        this.build();

        return this.root();

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        this.leaves = [];

        this.layers = [];

        return true;

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    export() {

        return {

            root:
                this.root(),

            height:
                this.height(),

            leaves:
                this.count(),

            layers:
                this.layers

        };

    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    import(data) {

        this.leaves =

            data.layers[0] || [];

        this.layers =

            data.layers || [];

        return true;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            root:
                this.root(),

            height:
                this.height(),

            leaves:
                this.count(),

            layers:
                this.layers.length

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            root:
                this.root(),

            leaves:
                this.count(),

            height:
                this.height(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = MerkleTree;
