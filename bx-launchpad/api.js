
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD API
Version: 4.2.0
====================================================
*/

class LaunchpadAPI {

    constructor(options = {}) {

        this.endpoint =
            options.endpoint || "/api/launchpad";

        this.timeout =
            options.timeout ?? 30000;

        if (
            typeof this.endpoint !== "string" ||
            this.endpoint.trim() === ""
        ) {
            throw new TypeError(
                "Launchpad API endpoint must be a non-empty string."
            );
        }

        if (
            !Number.isFinite(this.timeout) ||
            this.timeout <= 0
        ) {
            throw new RangeError(
                "Launchpad API timeout must be a positive number."
            );
        }

        this.endpoint = this.endpoint.replace(/\/+$/, "");
    }

    /*
    ==========================================
    BUILD URL
    ==========================================
    */

    buildURL(path = "") {

        if (typeof path !== "string") {
            throw new TypeError(
                "API path must be a string."
            );
        }

        if (
            path &&
            !path.startsWith("/")
        ) {
            path = `/${path}`;
        }

        return `${this.endpoint}${path}`;
    }

    /*
    ==========================================
    REQUEST
    ==========================================
    */

    async request(method, path = "", body) {

        if (
            typeof method !== "string" ||
            method.trim() === ""
        ) {
            throw new TypeError(
                "HTTP method must be a non-empty string."
            );
        }

        const httpMethod = method.toUpperCase();
        const url = this.buildURL(path);

        if (typeof fetch !== "function") {
            throw new Error(
                "Fetch API is not available in this environment."
            );
        }

        const controller =
            typeof AbortController !== "undefined"
                ? new AbortController()
                : null;

        let timeoutId;

        if (controller) {
            timeoutId = setTimeout(
                () => controller.abort(),
                this.timeout
            );
        }

        const headers = {
            Accept: "application/json"
        };

        const requestOptions = {
            method: httpMethod,
            headers
        };

        if (controller) {
            requestOptions.signal = controller.signal;
        }

        if (body !== undefined) {

            headers["Content-Type"] = "application/json";

            try {

                requestOptions.body = JSON.stringify(body);

                if (requestOptions.body === undefined) {
                    throw new TypeError(
                        "Request body cannot be serialized to JSON."
                    );
                }

            } catch (error) {

                if (timeoutId) {
                    clearTimeout(timeoutId);
                }

                throw new TypeError(
                    `API request serialization failed: ${error.message}`
                );
            }
        }

        try {

            const response = await fetch(
                url,
                requestOptions
            );

            // Empty responses, such as HTTP 204.
            if (
                response.status === 204 ||
                response.status === 205
            ) {

                if (!response.ok) {
                    throw new Error(
                        `API request failed with HTTP ${response.status}.`
                    );
                }

                return null;
            }

            const responseText = await response.text();

            let data = null;

            if (responseText.trim() !== "") {

                try {

                    data = JSON.parse(responseText);

                } catch {

                    if (response.ok) {
                        throw new Error(
                            "API returned an invalid JSON response."
                        );
                    }

                    data = responseText;
                }
            }

            if (!response.ok) {

                const serverMessage =
                    data &&
                    typeof data === "object"
                        ? data.message || data.error
                        : null;

                const error = new Error(
                    serverMessage ||
                    `API request failed with HTTP ${response.status}.`
                );

                error.status = response.status;
                error.statusText = response.statusText;
                error.data = data;
                error.url = url;
                error.method = httpMethod;

                throw error;
            }

            return data;

        } catch (error) {

            if (error.name === "AbortError") {

                const timeoutError = new Error(
                    `API request timed out after ${this.timeout} ms.`
                );

                timeoutError.name = "TimeoutError";
                timeoutError.url = url;
                timeoutError.method = httpMethod;

                throw timeoutError;
            }

            if (error.status !== undefined) {
                throw error;
            }

            if (
                error.name === "TimeoutError" ||
                error.message === "API returned an invalid JSON response."
            ) {
                throw error;
            }

            const networkError = new Error(
                `API network request failed: ${error.message}`
            );

            networkError.cause = error;
            networkError.url = url;
            networkError.method = httpMethod;

            throw networkError;

        } finally {

            if (timeoutId) {
                clearTimeout(timeoutId);
            }
        }
    }

    /*
    ==========================================
    PROJECTS
    ==========================================
    */

    projects() {

        return this.request(
            "GET",
            "/projects"
        );
    }

    /*
    ==========================================
    PROJECT
    ==========================================
    */

    project(id) {

        if (id === undefined || id === null || id === "") {
            throw new TypeError(
                "Project ID is required."
            );
        }

        return this.request(
            "GET",
            `/projects/${encodeURIComponent(String(id))}`
        );
    }

    /*
    ==========================================
    CREATE PROJECT
    ==========================================
    */

    create(data) {

        if (
            data === null ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new TypeError(
                "Project data must be an object."
            );
        }

        return this.request(
            "POST",
            "/projects",
            data
        );
    }

    /*
    ==========================================
    INVEST
    ==========================================
    */

    invest(data) {

        if (
            data === null ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new TypeError(
                "Investment data must be an object."
            );
        }

        return this.request(
            "POST",
            "/invest",
            data
        );
    }

    /*
    ==========================================
    PORTFOLIO
    ==========================================
    */

    portfolio() {

        return this.request(
            "GET",
            "/portfolio"
        );
    }

    /*
    ==========================================
    LAUNCHES
    ==========================================
    */

    launches() {

        return this.request(
            "GET",
            "/launches"
        );
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return this.request(
            "GET",
            "/statistics"
        );
    }

    /*
    ==========================================
    ACTIVITY
    ==========================================
    */

    activity() {

        return this.request(
            "GET",
            "/activity"
        );
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return this.request(
            "GET",
            "/health"
        );
    }

}

/*
====================================================
EXPORTS
====================================================
*/

const launchpadAPI = new LaunchpadAPI();

if (typeof window !== "undefined") {
    window.LaunchpadAPI = launchpadAPI;
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = launchpadAPI;
}
