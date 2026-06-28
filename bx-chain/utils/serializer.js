"use strict";

/*
====================================================
BXS NETWORK
SERIALIZER ENGINE
Version: 3.0.0
====================================================
*/

const zlib = require("zlib");

class Serializer {

    /*
    ==========================================
    JSON
    ==========================================
    */

    static encode(data) {

        return JSON.stringify(

            Serializer.normalize(data)

        );

    }

    static decode(data) {

        if (

            data === null ||

            data === undefined

        ) {

            return null;

        }

        return JSON.parse(

            data.toString()

        );

    }

    /*
    ==========================================
    BUFFER
    ==========================================
    */

    static toBuffer(data) {

        return Buffer.from(

            Serializer.encode(data),

            "utf8"

        );

    }

    static fromBuffer(buffer) {

        return Serializer.decode(

            buffer.toString("utf8")

        );

    }

    /*
    ==========================================
    BASE64
    ==========================================
    */

    static toBase64(data) {

        return Serializer

            .toBuffer(data)

            .toString("base64");

    }

    static fromBase64(data) {

        return Serializer.fromBuffer(

            Buffer.from(

                data,

                "base64"

            )

        );

    }

    /*
    ==========================================
    HEX
    ==========================================
    */

    static toHex(data) {

        return Serializer

            .toBuffer(data)

            .toString("hex");

    }

    static fromHex(data) {

        return Serializer.fromBuffer(

            Buffer.from(

                data,

                "hex"

            )

        );

    }

    /*
    ==========================================
    COMPRESS
    ==========================================
    */

    static compress(data) {

        return zlib.gzipSync(

            Serializer.toBuffer(data)

        );

    }

    static decompress(buffer) {

        return Serializer.fromBuffer(

            zlib.gunzipSync(buffer)

        );

    }

    /*
    ==========================================
    CLONE
    ==========================================
    */

    static clone(data) {

        return Serializer.decode(

            Serializer.encode(data)

        );

    }

    /*
    ==========================================
    SIZE
    ==========================================
    */

    static size(data) {

        return Buffer.byteLength(

            Serializer.encode(data),

            "utf8"

        );

    }

    /*
    ==========================================
    PRETTY
    ==========================================
    */

    static pretty(data) {

        return JSON.stringify(

            Serializer.normalize(data),

            null,

            4

        );

    }

    /*
    ==========================================
    STABLE
    ==========================================
    */

    static stable(data) {

        return JSON.stringify(

            Serializer.normalize(data)

        );

    }

    /*
    ==========================================
    NORMALIZE
    ==========================================
    */

    static normalize(value) {

        if (

            typeof value ===
            "bigint"

        ) {

            return value.toString();

        }

        if (

            Buffer.isBuffer(value)

        ) {

            return value.toString("hex");

        }

        if (

            Array.isArray(value)

        ) {

            return value.map(

                item =>

                    Serializer.normalize(item)

            );

        }

        if (

            value instanceof Date

        ) {

            return value.toISOString();

        }

        if (

            value instanceof Map

        ) {

            return Serializer.normalize(

                Object.fromEntries(value)

            );

        }

        if (

            value instanceof Set

        ) {

            return Serializer.normalize(

                Array.from(value)

            );

        }

        if (

            value &&

            typeof value ===
            "object"

        ) {

            return Object.keys(value)

                .sort()

                .reduce(

                    (

                        result,

                        key

                    ) => {

                        result[key] =

                            Serializer.normalize(

                                value[key]

                            );

                        return result;

                    },

                    {}

                );

        }

        return value;

    }

    /*
    ==========================================
    IS JSON
    ==========================================
    */

    static isJSON(data) {

        try {

            JSON.parse(data);

            return true;

        }

        catch {

            return false;

        }

    }

    /*
    ==========================================
    HASH STRING
    ==========================================
    */

    static canonical(data) {

        return Serializer.stable(

            Serializer.normalize(data)

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    static statistics(data) {

        return {

            bytes:

                Serializer.size(data),

            base64Bytes:

                Serializer

                    .toBase64(data)

                    .length,

            hexBytes:

                Serializer

                    .toHex(data)

                    .length

        };

    }

}

module.exports = Serializer;
