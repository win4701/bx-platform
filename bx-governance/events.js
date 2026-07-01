"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE EVENTS
Version: 3.0.0
====================================================
*/

class GovernanceEvents {

    constructor() {

        this.events =
            new Map();

    }

    /*
    ==========================================
    ON
    ==========================================
    */

    on(name, listener) {

        if (

            !this.events.has(

                name

            )

        ) {

            this.events.set(

                name,

                []

            );

        }

        this.events

            .get(name)

            .push(

                listener

            );

        return this;

    }

    /*
    ==========================================
    ONCE
    ==========================================
    */

    once(name, listener) {

        const wrapper =

            (...args) => {

                this.off(

                    name,

                    wrapper

                );

                listener(

                    ...args

                );

            };

        return this.on(

            name,

            wrapper

        );

    }

    /*
    ==========================================
    OFF
    ==========================================
    */

    off(name, listener) {

        if (

            !this.events.has(

                name

            )

        ) {

            return this;

        }

        this.events.set(

            name,

            this.events

                .get(name)

                .filter(

                    event =>

                        event !==

                        listener

                )

        );

        return this;

    }

    /*
    ==========================================
    EMIT
    ==========================================
    */

    emit(name, ...args) {

        if (

            !this.events.has(

                name

            )

        ) {

            return false;

        }

        for (

            const listener

            of this.events.get(

                name

            )

        ) {

            listener(

                ...args

            );

        }

        return true;

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear(name) {

        if (

            name

        ) {

            this.events.delete(

                name

            );

        }

        else {

            this.events.clear();

        }

        return this;

    }

    /*
    ==========================================
    HAS
    ==========================================
    */

    has(name) {

        return this.events.has(

            name

        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return [

            ...this.events.keys()

        ];

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.events.size;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module:

                "events",

            events:

                this.count()

        };

    }

}

window.GovernanceEvents = new GovernanceEvents();
