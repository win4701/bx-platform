'use strict';

/**
 * BX Admin V3
 * Application Router
 *
 * Responsibilities:
 * - Route registration and lookup
 * - Permission-based route access
 * - Hash-based navigation
 * - Default route resolution
 * - Route lifecycle events
 * - Safe start / stop / destroy
 */

(function (window) {
    const BXAdmin = window.BXAdmin = window.BXAdmin || {};

    const ROUTES = Object.freeze({
        dashboard: {
            path: '/dashboard',
            title: 'Dashboard',
            permission: 'dashboard.view'
        },
        users: {
            path: '/users',
            title: 'Users',
            permission: 'users.view'
        },
        wallets: {
            path: '/wallets',
            title: 'Wallets',
            permission: 'wallets.view'
        },
        assets: {
            path: '/assets',
            title: 'Assets',
            permission: 'assets.view'
        },
        deposits: {
            path: '/deposits',
            title: 'Deposits',
            permission: 'deposits.view'
        },
        withdrawals: {
            path: '/withdrawals',
            title: 'Withdrawals',
            permission: 'withdrawals.view'
        },
        transfers: {
            path: '/transfers',
            title: 'Transfers',
            permission: 'transfers.view'
        },
        treasury: {
            path: '/treasury',
            title: 'Treasury',
            permission: 'treasury.view'
        },
        validators: {
            path: '/validators',
            title: 'Validators',
            permission: 'validators.view'
        },
        bridge: {
            path: '/bridge',
            title: 'Bridge',
            permission: 'bridge.view'
        },
        governance: {
            path: '/governance',
            title: 'Governance',
            permission: 'governance.view'
        },
        monitoring: {
            path: '/monitoring',
            title: 'Monitoring',
            permission: 'monitoring.view'
        },
        audit: {
            path: '/audit',
            title: 'Audit',
            permission: 'audit.view'
        },
        emergency: {
            path: '/emergency',
            title: 'Emergency',
            permission: 'emergency.view'
        }
    });

    const EVENTS = Object.freeze({
        INITIALIZED: 'initialized',
        CHANGED: 'changed',
        ACCESS_DENIED: 'accessDenied',
        NOT_FOUND: 'notFound',
        ERROR: 'error'
    });

    let currentRoute = null;
    let isStarted = false;
    let isDestroyed = false;

    const listeners = new Map();

    /**
     * Normalize route names and paths.
     */
    function normalizePath(value) {
        if (typeof value !== 'string') {
            return '/';
        }

        let path = value.trim();

        if (!path) {
            return '/';
        }

        // Remove query string and hash fragments.
        path = path.split('?')[0].split('#')[0];

        // Ensure leading slash.
        if (!path.startsWith('/')) {
            path = `/${path}`;
        }

        // Remove trailing slashes.
        path = path.replace(/\/+$/, '');

        return path || '/';
    }

    /**
     * Convert a route name or path into a route name.
     */
    function resolveRouteName(value) {
        if (typeof value !== 'string') {
            return null;
        }

        const input = value.trim();

        if (!input) {
            return null;
        }

        if (Object.prototype.hasOwnProperty.call(ROUTES, input)) {
            return input;
        }

        const normalizedPath = normalizePath(input);

        for (const [name, route] of Object.entries(ROUTES)) {
            if (normalizePath(route.path) === normalizedPath) {
                return name;
            }
        }

        return null;
    }

    /**
     * Get route metadata.
     */
    function getRoute(routeName) {
        const name = resolveRouteName(routeName);

        if (!name) {
            return null;
        }

        return {
            name,
            ...ROUTES[name]
        };
    }

    /**
     * Return all registered routes.
     */
    function getRoutes() {
        return Object.entries(ROUTES).map(([name, route]) => ({
            name,
            ...route
        }));
    }

    /**
     * Check whether the permission manager is available.
     */
    function isPermissionManagerReady() {
        return Boolean(
            BXAdmin.permissions &&
            typeof BXAdmin.permissions.hasPermission === 'function'
        );
    }

    /**
     * Check access to a route.
     *
     * Access is denied when the permission manager is unavailable.
     */
    function canAccess(routeName) {
        const route = getRoute(routeName);

        if (!route) {
            return false;
        }

        if (!route.permission) {
            return true;
        }

        if (!isPermissionManagerReady()) {
            return false;
        }

        try {
            return BXAdmin.permissions.hasPermission(route.permission) === true;
        } catch (error) {
            console.error('[BXAdmin Router] Permission check failed:', error);
            return false;
        }
    }

    /**
     * Find the first accessible route.
     */
    function getDefaultRoute() {
        if (
            isPermissionManagerReady() &&
            typeof BXAdmin.permissions.canAccessModule === 'function'
        ) {
            try {
                if (BXAdmin.permissions.canAccessModule('dashboard')) {
                    return 'dashboard';
                }
            } catch (error) {
                console.warn(
                    '[BXAdmin Router] Default module permission check failed:',
                    error
                );
            }
        }

        for (const [name, route] of Object.entries(ROUTES)) {
            if (canAccess(name)) {
                return name;
            }
        }

        return null;
    }

    /**
     * Subscribe to router events.
     */
    function subscribe(eventName, callback) {
        if (typeof callback !== 'function') {
            throw new TypeError('Router callback must be a function.');
        }

        if (!listeners.has(eventName)) {
            listeners.set(eventName, new Set());
        }

        const eventListeners = listeners.get(eventName);

        eventListeners.add(callback);

        // Return an unsubscribe function.
        return function unsubscribe() {
            eventListeners.delete(callback);

            if (eventListeners.size === 0) {
                listeners.delete(eventName);
            }
        };
    }

    /**
     * Emit router events.
     */
    function emit(eventName, payload = {}) {
        const eventListeners = listeners.get(eventName);

        if (!eventListeners) {
            return;
        }

        for (const callback of [...eventListeners]) {
            try {
                callback(payload);
            } catch (error) {
                console.error(
                    `[BXAdmin Router] Listener error (${eventName}):`,
                    error
                );
            }
        }
    }

    /**
     * Read the current route from the URL hash.
     */
    function getRouteFromHash() {
        const hash = window.location.hash || '';

        if (!hash || hash === '#') {
            return null;
        }

        const routeValue = hash.replace(/^#/, '');

        return resolveRouteName(routeValue);
    }

    /**
     * Update the URL hash.
     */
    function updateHash(routeName, replace = false) {
        const route = getRoute(routeName);

        if (!route) {
            return;
        }

        const newHash = `#${route.path}`;

        if (window.location.hash === newHash) {
            return;
        }

        if (replace && window.history && window.history.replaceState) {
            window.history.replaceState(
                null,
                '',
                `${window.location.pathname}${window.location.search}${newHash}`
            );

            return;
        }

        window.location.hash = newHash;
    }

    /**
     * Notify the application that a route was activated.
     */
    function activateRoute(routeName, options = {}) {
        const route = getRoute(routeName);

        if (!route) {
            emit(EVENTS.NOT_FOUND, {
                route: routeName
            });

            return false;
        }

        if (!canAccess(routeName)) {
            emit(EVENTS.ACCESS_DENIED, {
                route: routeName,
                permission: route.permission
            });

            return false;
        }

        if (!BXAdmin.app || typeof BXAdmin.app.renderPage !== 'function') {
            const error = new Error(
                'BXAdmin.app.renderPage is not available.'
            );

            emit(EVENTS.ERROR, {
                route: routeName,
                error
            });

            console.error('[BXAdmin Router]', error);

            return false;
        }

        const previousRoute = currentRoute;

        currentRoute = routeName;

        try {
            BXAdmin.app.renderPage(routeName);

            emit(EVENTS.CHANGED, {
                route: routeName,
                previousRoute,
                metadata: route,
                options
            });

            return true;
        } catch (error) {
            currentRoute = previousRoute;

            emit(EVENTS.ERROR, {
                route: routeName,
                error
            });

            console.error(
                `[BXAdmin Router] Failed to activate "${routeName}":`,
                error
            );

            return false;
        }
    }

    /**
     * Navigate to a route.
     *
     * Accepts either a route name or a route path.
     */
    function navigate(routeValue, options = {}) {
        if (isDestroyed) {
            return false;
        }

        const routeName = resolveRouteName(routeValue);

        if (!routeName) {
            emit(EVENTS.NOT_FOUND, {
                route: routeValue
            });

            return false;
        }

        if (!canAccess(routeName)) {
            emit(EVENTS.ACCESS_DENIED, {
                route: routeName,
                permission: ROUTES[routeName].permission
            });

            return false;
        }

        const route = getRoute(routeName);

        if (options.updateHash !== false) {
            updateHash(routeName, options.replace === true);
        }

        // If the hash already points to this route, hashchange
        // will not fire, so activate it directly.
        if (
            currentRoute === routeName ||
            options.force === true ||
            window.location.hash === `#${route.path}`
        ) {
            return activateRoute(routeName, options);
        }

        // When updateHash is false, activate immediately.
        if (options.updateHash === false) {
            return activateRoute(routeName, options);
        }

        // The hashchange event handles the normal activation.
        return true;
    }

    /**
     * Handle browser back / forward and manual hash changes.
     */
    function handleHashChange() {
        if (!isStarted || isDestroyed) {
            return;
        }

        const routeName = getRouteFromHash();

        if (!routeName) {
            const defaultRoute = getDefaultRoute();

            if (defaultRoute) {
                navigate(defaultRoute, {
                    replace: true
                });
            } else {
                emit(EVENTS.ACCESS_DENIED, {
                    route: null,
                    reason: 'no-accessible-route'
                });
            }

            return;
        }

        if (!canAccess(routeName)) {
            emit(EVENTS.ACCESS_DENIED, {
                route: routeName,
                permission: ROUTES[routeName].permission
            });

            const fallbackRoute = getDefaultRoute();

            if (fallbackRoute && fallbackRoute !== routeName) {
                navigate(fallbackRoute, {
                    replace: true
                });
            }

            return;
        }

        if (currentRoute !== routeName) {
            activateRoute(routeName);
        }
    }

    /**
     * Start the router.
     *
     * Call this only after authentication and permissions
     * have been initialized.
     */
    function start() {
        if (isDestroyed) {
            console.warn(
                '[BXAdmin Router] Cannot start a destroyed router.'
            );

            return false;
        }

        if (isStarted) {
            return true;
        }

        if (!isPermissionManagerReady()) {
            const error = new Error(
                'Permission manager is not initialized. ' +
                'Initialize authentication and permissions before starting the router.'
            );

            emit(EVENTS.ERROR, {
                error,
                reason: 'permissions-not-ready'
            });

            console.error('[BXAdmin Router]', error);

            return false;
        }

        if (!BXAdmin.app || typeof BXAdmin.app.renderPage !== 'function') {
            const error = new Error(
                'BXAdmin.app.renderPage must be available before starting the router.'
            );

            emit(EVENTS.ERROR, {
                error,
                reason: 'app-not-ready'
            });

            console.error('[BXAdmin Router]', error);

            return false;
        }

        isStarted = true;

        window.addEventListener('hashchange', handleHashChange);

        const requestedRoute = getRouteFromHash();
        const initialRoute = (
            requestedRoute && canAccess(requestedRoute)
        )
            ? requestedRoute
            : getDefaultRoute();

        if (!initialRoute) {
            isStarted = false;
            window.removeEventListener('hashchange', handleHashChange);

            emit(EVENTS.ACCESS_DENIED, {
                route: null,
                reason: 'no-accessible-route'
            });

            return false;
        }

        const route = getRoute(initialRoute);

        updateHash(
            initialRoute,
            !requestedRoute || requestedRoute !== initialRoute
        );

        activateRoute(initialRoute, {
            initial: true
        });

        emit(EVENTS.INITIALIZED, {
            route: initialRoute,
            metadata: route
        });

        return true;
    }

    /**
     * Stop listening to browser navigation events.
     */
    function stop() {
        if (!isStarted) {
            return;
        }

        window.removeEventListener('hashchange', handleHashChange);

        isStarted = false;
    }

    /**
     * Reset the router completely.
     */
    function destroy() {
        stop();

        listeners.clear();

        currentRoute = null;
        isDestroyed = true;
    }

    /**
     * Router public API.
     */
    BXAdmin.router = {
        routes: ROUTES,
        events: EVENTS,

        start,
        stop,
        destroy,

        navigate,
        canAccess,

        getRoute,
        getRoutes,
        getDefaultRoute,

        getCurrentRoute: function () {
            return currentRoute;
        },

        getRouteFromHash,

        subscribe,

        isStarted: function () {
            return isStarted;
        }
    };

})(window);
