'use strict';

/**
 * BX Admin V3
 * Main application controller.
 *
 * Responsibilities:
 * - Application initialization
 * - Authentication initialization
 * - Router integration
 * - Page rendering
 * - Sidebar interactions
 * - Page metadata
 * - Network status display
 * - Global error handling
 *
 * Navigation and permission checks are handled
 * exclusively by core/router.js.
 *
 * Backend authorization is mandatory.
 */

(function () {
  const BXAdmin = window.BXAdmin || (window.BXAdmin = {});

  const MODULES = {
    dashboard: {
      title: 'Dashboard',
      description: 'Network overview and system health.'
    },

    users: {
      title: 'Users',
      description: 'Manage network users and account access.'
    },

    wallets: {
      title: 'Wallets',
      description: 'Review wallet accounts and balances.'
    },

    assets: {
      title: 'Assets',
      description: 'Manage network assets and token information.'
    },

    deposits: {
      title: 'Deposits',
      description: 'Monitor incoming deposits.'
    },

    withdrawals: {
      title: 'Withdrawals',
      description: 'Review and manage withdrawal requests.'
    },

    transfers: {
      title: 'Transfers',
      description: 'Monitor network transfers.'
    },

    treasury: {
      title: 'Treasury',
      description: 'Review treasury activity and balances.'
    },

    validators: {
      title: 'Validators',
      description: 'Monitor validators and network participation.'
    },

    bridge: {
      title: 'Bridge',
      description: 'Monitor cross-network bridge activity.'
    },

    governance: {
      title: 'Governance',
      description: 'Review governance proposals and decisions.'
    },

    monitoring: {
      title: 'Monitoring',
      description: 'Monitor network services and system metrics.'
    },

    audit: {
      title: 'Audit',
      description: 'Review administrative and security audit records.'
    },

    emergency: {
      title: 'Emergency',
      description: 'Review critical network incidents and controls.'
    }
  };

  const state = {
    currentPage: 'dashboard',
    initialized: false,
    isNavigating: false,
    networkStatus: 'unknown',
    renderId: 0
  };

  const elements = {};

  let routerUnsubscribe = null;

  // =====================================
  // DOM HELPERS
  // =====================================

  function getElement(id) {
    return document.getElementById(id);
  }

  function cacheElements() {
    const ids = [
      'admin-sidebar',
      'sidebar-toggle',
      'sidebar-close',
      'page-title',
      'page-heading',
      'page-description',
      'page-actions',
      'module-content',
      'initial-loading',
      'page-error',
      'network-status-indicator',
      'network-status-text',
      'footer-network',
      'environment-badge',
      'admin-name',
      'admin-role',
      'server-time',
      'notification-container',
      'dashboard-overview'
    ];

    ids.forEach(function (id) {
      elements[id] = getElement(id);
    });
  }

  function setText(element, value) {
    if (!element) {
      return;
    }

    element.textContent = String(value ?? '');
  }

  function showElement(element) {
    if (element) {
      element.hidden = false;
    }
  }

  function hideElement(element) {
    if (element) {
      element.hidden = true;
    }
  }

  // =====================================
  // PAGE METADATA
  // =====================================

  function setPageMetadata(pageName) {
    const module = MODULES[pageName] || MODULES.dashboard;

    setText(
      elements['page-title'],
      module.title + ' | BX Admin'
    );

    setText(
      elements['page-heading'],
      module.title
    );

    setText(
      elements['page-description'],
      module.description
    );

    document.title = module.title + ' | BX Admin';
  }

  function setActiveNavigation(pageName) {
    const links = document.querySelectorAll(
      '#admin-sidebar [data-route]'
    );

    links.forEach(function (link) {
      const isActive = link.dataset.route === pageName;

      link.classList.toggle('active', isActive);

      if (isActive) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  // =====================================
  // SIDEBAR
  // =====================================

  function closeSidebar() {
    const sidebar = elements['admin-sidebar'];

    if (!sidebar) {
      return;
    }

    sidebar.classList.remove('open');

    const toggle = elements['sidebar-toggle'];

    if (toggle) {
      toggle.setAttribute('aria-expanded', 'false');
    }
  }

  function toggleSidebar() {
    const sidebar = elements['admin-sidebar'];

    if (!sidebar) {
      return;
    }

    const isOpen = sidebar.classList.toggle('open');

    const toggle = elements['sidebar-toggle'];

    if (toggle) {
      toggle.setAttribute('aria-expanded', String(isOpen));
    }
  }

  function bindSidebar() {
    const toggle = elements['sidebar-toggle'];
    const close = elements['sidebar-close'];

    if (toggle) {
      toggle.addEventListener('click', toggleSidebar);
    }

    if (close) {
      close.addEventListener('click', closeSidebar);
    }

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        closeSidebar();
      }
    });
  }

  // =====================================
  // LOADING AND ERRORS
  // =====================================

  function showLoading() {
    showElement(elements['initial-loading']);

    hideElement(elements['page-error']);

    const container = elements['module-content'];

    if (container) {
      container.setAttribute('aria-busy', 'true');
    }
  }

  function hideLoading() {
    hideElement(elements['initial-loading']);

    const container = elements['module-content'];

    if (container) {
      container.setAttribute('aria-busy', 'false');
    }
  }

  function showPageError(message) {
    const errorElement = elements['page-error'];

    const safeMessage =
      message || 'Unable to load this page. Please try again.';

    if (!errorElement) {
      console.error(safeMessage);
      return;
    }

    errorElement.textContent = safeMessage;

    showElement(errorElement);
  }

  function clearPageError() {
    const errorElement = elements['page-error'];

    if (errorElement) {
      errorElement.textContent = '';
      hideElement(errorElement);
    }
  }

  function clearPageContent() {
    const container = elements['module-content'];

    if (container) {
      container.replaceChildren();
    }
  }

  // =====================================
  // MODULE HANDLERS
  // =====================================

  function getModuleHandler(pageName) {
    const handlers = {
      dashboard: BXAdmin.dashboard,
      users: BXAdmin.users,
      wallets: BXAdmin.wallets,
      assets: BXAdmin.assets,
      deposits: BXAdmin.deposits,
      withdrawals: BXAdmin.withdrawals,
      transfers: BXAdmin.transfers,
      treasury: BXAdmin.treasury,
      validators: BXAdmin.validators,
      bridge: BXAdmin.bridge,
      governance: BXAdmin.governance,
      monitoring: BXAdmin.monitoring,
      audit: BXAdmin.audit,
      emergency: BXAdmin.emergency
    };

    return handlers[pageName] || null;
  }

  function renderPlaceholder(pageName) {
    const container = elements['module-content'];

    if (!container) {
      return;
    }

    const module = MODULES[pageName] || MODULES.dashboard;

    const section = document.createElement('section');
    section.className = 'panel module-placeholder';

    const heading = document.createElement('h2');
    heading.textContent = module.title;

    const description = document.createElement('p');

    description.textContent =
      'The ' + module.title +
      ' module has not been connected yet.';

    section.append(heading, description);

    container.replaceChildren(section);
  }

  // =====================================
  // PAGE RENDERING
  // =====================================

  async function renderPage(pageName) {
    if (!MODULES[pageName]) {
      console.warn('Unknown BX Admin page:', pageName);
      return false;
    }

    const container = elements['module-content'];

    if (!container) {
      console.error('Module content container was not found.');
      return false;
    }

    /*
     * Every render gets a unique ID.
     * Older asynchronous renders cannot overwrite
     * a newer page.
     */
    const renderId = ++state.renderId;

    state.currentPage = pageName;
    state.isNavigating = true;

    setPageMetadata(pageName);
    setActiveNavigation(pageName);
    closeSidebar();

    showLoading();
    clearPageError();
    clearPageContent();

    try {
      const handler = getModuleHandler(pageName);

      if (handler && typeof handler.render === 'function') {
        await handler.render({
          container: container,
          page: pageName,
          state: state
        });
      } else {
        renderPlaceholder(pageName);
      }

      /*
       * Ignore completion from an outdated render.
       */
      if (renderId !== state.renderId) {
        return false;
      }

      hideElement(elements['page-error']);

      return true;

    } catch (error) {
      /*
       * Ignore errors from an outdated render.
       */
      if (renderId !== state.renderId) {
        return false;
      }

      console.error(
        'BX Admin page error:',
        error
      );

      showPageError(
        'An error occurred while loading this module.'
      );

      if (
        BXAdmin.errorHandler &&
        typeof BXAdmin.errorHandler.handle === 'function'
      ) {
        try {
          BXAdmin.errorHandler.handle(error);
        } catch (handlerError) {
          console.error(
            'Error handler failed:',
            handlerError
          );
        }
      }

      return false;

    } finally {
      if (renderId === state.renderId) {
        hideLoading();
        state.isNavigating = false;
      }
    }
  }

  // =====================================
  // ROUTER INTEGRATION
  // =====================================

  function initializeRouter() {
    const router = BXAdmin.router;

    if (!router) {
      throw new Error(
        'BXAdmin.router is not available. Check core/router.js.'
      );
    }

    if (typeof router.start !== 'function') {
      throw new Error(
        'BXAdmin.router.start() is not available.'
      );
    }

    /*
     * Subscribe to router events.
     * Navigation itself remains the router's responsibility.
     */
    if (
      typeof router.subscribe === 'function' &&
      !routerUnsubscribe
    ) {
      routerUnsubscribe = router.subscribe(
        function (eventName, payload) {
          if (eventName === 'accessDenied') {
            console.warn(
              'Router access denied:',
              payload
            );
          }

          if (eventName === 'notFound') {
            console.warn(
              'Router route not found:',
              payload
            );
          }
        }
      );
    }

    /*
     * Start router only after authentication initialization.
     * The router performs its own permission checks.
     */
    router.start();
  }

  function navigate(pageName, options) {
    const router = BXAdmin.router;

    if (!router || typeof router.navigate !== 'function') {
      console.error('Router is not available.');
      return false;
    }

    return router.navigate(pageName, options);
  }

  // =====================================
  // NETWORK STATUS
  // =====================================

  function updateNetworkStatus(status) {
    const normalizedStatus = [
      'online',
      'offline',
      'degraded'
    ].includes(status)
      ? status
      : 'unknown';

    state.networkStatus = normalizedStatus;

    const indicator = elements['network-status-indicator'];
    const statusText = elements['network-status-text'];
    const footerNetwork = elements['footer-network'];

    if (indicator) {
      indicator.classList.remove(
        'online',
        'offline',
        'degraded'
      );

      if (normalizedStatus !== 'unknown') {
        indicator.classList.add(normalizedStatus);
      }
    }

    const labels = {
      online: 'Connected',
      offline: 'Disconnected',
      degraded: 'Degraded',
      unknown: 'Unknown'
    };

    setText(
      statusText,
      labels[normalizedStatus]
    );

    setText(
      footerNetwork,
      labels[normalizedStatus]
    );
  }

  // =====================================
  // ENVIRONMENT AND PROFILE
  // =====================================

  function initializeEnvironment() {
    const config = window.BXAdminConfig || {};

    setText(
      elements['environment-badge'],
      config.environment || 'Development'
    );
  }

  function initializeProfile() {
    const session = BXAdmin.session;

    if (
      !session ||
      typeof session.getUser !== 'function'
    ) {
      return;
    }

    const user = session.getUser();

    if (!user) {
      return;
    }

    setText(
      elements['admin-name'],
      user.name || user.username || 'Administrator'
    );

    setText(
      elements['admin-role'],
      user.role || 'Admin'
    );
  }

  function updateServerTime() {
    setText(
      elements['server-time'],
      new Date().toLocaleString()
    );
  }

  // =====================================
  // ERROR HANDLING
  // =====================================

  function initializeErrorHandling() {
    window.addEventListener('error', function (event) {
      console.error(
        'BX Admin runtime error:',
        event.error || event.message
      );
    });

    window.addEventListener(
      'unhandledrejection',
      function (event) {
        console.error(
          'BX Admin unhandled promise rejection:',
          event.reason
        );
      }
    );
  }

  // =====================================
  // AUTHENTICATION
  // =====================================

  async function initializeAuthentication() {
    const auth = BXAdmin.auth;

    if (
      auth &&
      typeof auth.initialize === 'function'
    ) {
      await auth.initialize();
    }
  }

  // =====================================
  // APPLICATION INITIALIZATION
  // =====================================

  async function initialize() {
    if (state.initialized) {
      return;
    }

    cacheElements();

    initializeErrorHandling();
    initializeEnvironment();

    bindSidebar();

    updateServerTime();
    updateNetworkStatus('unknown');

    showLoading();

    try {
      /*
       * Authentication must finish before the router starts.
       * The permission manager must be ready before router.start().
       */
      await initializeAuthentication();

      initializeProfile();

      initializeRouter();

      state.initialized = true;

    } catch (error) {
      console.error(
        'BX Admin initialization failed:',
        error
      );

      showPageError(
        'Unable to initialize the admin panel. ' +
        'Please check your session and permissions.'
      );

      hideLoading();

      state.initialized = false;
    }
  }

  // =====================================
  // PUBLIC APPLICATION API
  // =====================================

  BXAdmin.app = {
    initialize: initialize,

    navigate: navigate,

    renderPage: renderPage,

    updateNetworkStatus: updateNetworkStatus,

    closeSidebar: closeSidebar,

    getState: function () {
      return Object.assign({}, state);
    },

    getModules: function () {
      return Object.assign({}, MODULES);
    },

    destroy: function () {
      state.renderId += 1;
      state.isNavigating = false;
      state.initialized = false;

      if (typeof routerUnsubscribe === 'function') {
        routerUnsubscribe();
        routerUnsubscribe = null;
      }

      if (
        BXAdmin.router &&
        typeof BXAdmin.router.stop === 'function'
      ) {
        BXAdmin.router.stop();
      }

      closeSidebar();
      hideLoading();
    }
  };

  // =====================================
  // BOOTSTRAP
  // =====================================

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      initialize,
      { once: true }
    );
  } else {
    initialize();
  }

})();
