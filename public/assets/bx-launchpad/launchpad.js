
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD
Version: 4.2.0
====================================================
*/

class BXLaunchpad {

    constructor() {

        this.version = "4.2.0";

        this.ready = false;

        this.initializing = false;

        this.projects = [];

        this.statistics = Object.create(null);

        this.launches = [];

        this.portfolio = [];

        this.activity = [];

        this.lastError = null;

        this.bound = false;

        this.initialize();

    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    validateAPI() {

        if (
            typeof LaunchpadAPI === "undefined" ||
            !LaunchpadAPI ||
            typeof LaunchpadAPI.request !== "function"
        ) {

            throw new Error(
                "LaunchpadAPI is not available"
            );

        }

        return true;

    }

    validateArray(data, name) {

        if (!Array.isArray(data)) {

            throw new TypeError(
                `${name} response must be an array`
            );

        }

        return data;

    }

    validateObject(data, name) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {

            throw new TypeError(
                `${name} response must be an object`
            );

        }

        return data;

    }

    validateId(id) {

        if (
            id === undefined ||
            id === null ||
            !String(id).trim()
        ) {

            throw new TypeError(
                "Project ID is required"
            );

        }

        return String(id);

    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {

        if (this.initializing) {

            return false;

        }

        this.initializing = true;

        try {

            this.bind();

            await this.refresh();

            this.ready = true;

            this.lastError = null;

            return true;

        } catch (error) {

            this.ready = false;

            this.lastError = error;

            console.error(
                "[BXLaunchpad] Initialization failed:",
                error
            );

            return false;

        } finally {

            this.initializing = false;

        }

    }

    /*
    ==========================================
    EVENTS
    ==========================================
    */

    bind() {

        if (
            this.bound ||
            typeof document === "undefined"
        ) {

            return false;

        }

        const refreshButton =
            document.getElementById(
                "refreshLaunchpadBtn"
            );

        const investForm =
            document.getElementById(
                "investForm"
            );

        if (refreshButton) {

            refreshButton.addEventListener(
                "click",
                () => {

                    this.refresh().catch(error => {

                        this.lastError = error;

                        console.error(
                            "[BXLaunchpad] Refresh failed:",
                            error
                        );

                    });

                }
            );

        }

        if (investForm) {

            investForm.addEventListener(
                "submit",
                event => {

                    this.invest(event).catch(error => {

                        this.lastError = error;

                        console.error(
                            "[BXLaunchpad] Investment failed:",
                            error
                        );

                    });

                }
            );

        }

        this.bound = true;

        return true;

    }

    /*
    ==========================================
    REFRESH
    ==========================================
    */

    async refresh() {

        const results = await Promise.allSettled([

            this.loadProjects(),

            this.loadStatistics(),

            this.loadLaunches(),

            this.loadPortfolio(),

            this.loadActivity()

        ]);

        const errors = results
            .filter(result => result.status === "rejected")
            .map(result => result.reason);

        if (errors.length > 0) {

            this.lastError = errors[0];

            throw new AggregateError(
                errors,
                "Some Launchpad data could not be refreshed"
            );

        }

        this.lastError = null;

        return this.status();

    }

    /*
    ==========================================
    PROJECTS
    ==========================================
    */

    async loadProjects() {

        this.validateAPI();

        const data = await LaunchpadAPI.projects();

        this.validateArray(
            data,
            "Projects"
        );

        this.projects = data.slice();

        return this.projects;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async loadStatistics() {

        this.validateAPI();

        const data = await LaunchpadAPI.statistics();

        this.validateObject(
            data,
            "Statistics"
        );

        this.statistics = Object.assign(
            Object.create(null),
            data
        );

        return this.statistics;

    }

    /*
    ==========================================
    LAUNCHES
    ==========================================
    */

    async loadLaunches() {

        this.validateAPI();

        const data = await LaunchpadAPI.launches();

        this.validateArray(
            data,
            "Launches"
        );

        this.launches = data.slice();

        return this.launches;

    }

    /*
    ==========================================
    PORTFOLIO
    ==========================================
    */

    async loadPortfolio() {

        this.validateAPI();

        const data = await LaunchpadAPI.portfolio();

        this.validateArray(
            data,
            "Portfolio"
        );

        this.portfolio = data.slice();

        return this.portfolio;

    }

    /*
    ==========================================
    ACTIVITY
    ==========================================
    */

    async loadActivity() {

        this.validateAPI();

        const data = await LaunchpadAPI.activity();

        this.validateArray(
            data,
            "Activity"
        );

        this.activity = data.slice();

        return this.activity;

    }

    /*
    ==========================================
    INVEST
    ==========================================
    */

    async invest(event) {

        if (
            !event ||
            typeof event.preventDefault !== "function"
        ) {

            throw new TypeError(
                "A valid form submit event is required"
            );

        }

        event.preventDefault();

        this.validateAPI();

        const form = event.currentTarget;

        if (
            !form ||
            typeof FormData === "undefined"
        ) {

            throw new Error(
                "Investment form is not available"
            );

        }

        const formData = new FormData(form);

        const data = Object.create(null);

        for (const [key, value] of formData.entries()) {

            if (
                Object.prototype.hasOwnProperty.call(
                    data,
                    key
                )
            ) {

                if (!Array.isArray(data[key])) {

                    data[key] = [data[key]];

                }

                data[key].push(value);

            } else {

                data[key] = value;

            }

        }

        if (Object.keys(data).length === 0) {

            throw new Error(
                "Investment form contains no data"
            );

        }

        const result = await LaunchpadAPI.invest(data);

        if (typeof form.reset === "function") {

            form.reset();

        }

        return result;

    }

    /*
    ==========================================
    PROJECT
    ==========================================
    */

    async project(id) {

        this.validateAPI();

        const projectId = this.validateId(id);

        return LaunchpadAPI.project(projectId);

    }

    /*
    ==========================================
    INVESTORS
    ==========================================
    */

    async investors(id) {

        this.validateAPI();

        /*
         * The original file does not define the
         * expected meaning of this parameter or
         * the project-investor API response.
         *
         * Do not invent an endpoint or response
         * filtering rule here.
         */

        if (
            id !== undefined &&
            id !== null
        ) {

            this.validateId(id);

        }

        if (
            typeof LaunchpadInvestor !== "undefined" &&
            LaunchpadInvestor &&
            typeof LaunchpadInvestor.load === "function"
        ) {

            return LaunchpadInvestor.load();

        }

        throw new Error(
            "LaunchpadInvestor module is not available"
        );

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            ready: this.ready,

            initializing: this.initializing,

            projects: this.projects.length,

            launches: this.launches.length,

            portfolio: this.portfolio.length,

            activity: this.activity.length

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        let apiAvailable = false;

        try {

            apiAvailable = (
                typeof LaunchpadAPI !== "undefined" &&
                !!LaunchpadAPI &&
                typeof LaunchpadAPI.request === "function"
            );

        } catch (error) {

            apiAvailable = false;

        }

        return {

            module: "launchpad",

            version: this.version,

            status: this.ready
                ? "online"
                : "not-ready",

            ready: this.ready,

            initializing: this.initializing,

            apiAvailable,

            lastError: this.lastError
                ? this.lastError.message
                : null

        };

    }

}

/*
====================================================
GLOBAL INSTANCE
====================================================
*/

const bxLaunchpadInstance =
    new BXLaunchpad();

if (typeof window !== "undefined") {

    window.Launchpad = bxLaunchpadInstance;

}

/*
====================================================
COMMONJS EXPORT
====================================================
*/

if (typeof module !== "undefined" && module.exports) {

    module.exports = bxLaunchpadInstance;

}
