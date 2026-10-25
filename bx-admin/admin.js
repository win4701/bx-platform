'use strict';

/**
 * BX Admin V3
 * Main application controller.
 *
 * This file handles:
 * - Application initialization
 * - Navigation and page routing
 * - Sidebar interactions
 * - Page metadata
 * - Dashboard summary loading
 * - Network status display
 * - Global error handling
 *
 * Important:
 * API endpoints and response formats must be confirmed
 * against the actual BXS Network backend before production use.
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
    networkStatus: 'unknown'
  };

  const elements = {};

  function getElement(id) {
    return document.getElementById(id);
  }

  function cacheElements() {
    [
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
      'notification-container'
    ].forEach(function (id) {
      elements[id] = getElement(id);
    });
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

  function setText(element, value) {
    if (element) {
      element.textContent = String(value ?? '');
    }
  }

  function setPageMetadata(pageName) {
    const module = MODULES[pageName] || MODULES.dashboard;

    setText(elements['page-title'], module.title + ' | BX Admin');
    setText(elements['page-heading'], module.title);
    setText(elements['page-description'], module.description);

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

  function showLoading() {
    showElement(elements['initial-loading']);
    hideElement(elements['page-error']);

    if (elements['module-content']) {
      elements['module-content'].setAttribute('aria-busy', 'true');
    }
  }

  function hideLoading() {
    hideElement(elements['initial-loading']);

    if (elements['module-content']) {
      elements['module-content'].setAttribute('aria-busy', 'false');
    }
  }

  function showPageError(message) {
    const errorElement = elements['page-error'];

    if (!errorElement) {
      console.error(message);
      return;
    }

    errorElement.textContent =
      message || 'Unable to load this page. Please try again.';

    showElement(errorElement);
  }

  function clearPageContent() {
    const container = elements['module-content'];

    if (container) {
      container.replaceChildren();
    }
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

    return handlers[pageName];
  }

  async function renderPage(pageName) {
    if (!MODULES[pageName]) {
      pageName = 'dashboard';
    }

    if (state.isNavigating) {
      return;
    }

    state.isNavigating = true;
    state.currentPage = pageName;

    setPageMetadata(pageName);
    setActiveNavigation(pageName);
    closeSidebar();
    showLoading();
    clearPageContent();

    try {
      const handler = getModuleHandler(pageName);

      if (handler && typeof handler.render === 'function') {
        await handler.render({
          container: elements['module-content'],
          page: pageName,
          state: state
        });
      } else {
        renderPlaceholder(pageName);
      }

      hideElement(elements['page-error']);
    } catch (error) {
      console.error('BX Admin page error:', error);

      showPageError(
        'An error occurred while loading this module.'
      );
    } finally {
      hideLoading();
      state.isNavigating = false;
    }
  }

  function navigate(pageName) {
    if (!MODULES[pageName]) {
      return;
    }

    const nextHash = '#' + pageName;

    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
      return;
    }

    renderPage(pageName);
  }

  function handleRouteChange() {
    const pageName = window.location.hash
      .replace(/^#\/?/, '')
      .split('/')[0];

    renderPage(MODULES[pageName] ? pageName : 'dashboard');
  }

  function bindNavigation() {
    document.addEventListener('click', function (event) {
      const link = event.target.closest('[data-route]');

      if (!link) {
        return;
      }

      const pageName = link.dataset.route;

      if (!MODULES[pageName]) {
        return;
      }

      event.preventDefault();
      navigate(pageName);
    });

    window.addEventListener('hashchange', handleRouteChange);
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

  function updateNetworkStatus(status) {
    const normalizedStatus =
      ['online', 'offline', 'degraded'].includes(status)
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

    setText(statusText, labels[normalizedStatus]);
    setText(footerNetwork, labels[normalizedStatus]);
  }

  function updateServerTime() {
    setText(
      elements['server-time'],
      new Date().toLocaleString()
    );
  }

  function initializeEnvironment() {
    const config = window.BXAdminConfig || {};

    setText(
      elements['environment-badge'],
      config.environment || 'Development'
    );
  }

  function initializeProfile() {
    const session = BXAdmin.session;

    if (!session) {
      return;
    }

    if (typeof session.getUser === 'function') {
      const user = session.getUser();

      if (user) {
        setText(
          elements['admin-name'],
          user.name || user.username || 'Administrator'
        );

        setText(
          elements['admin-role'],
          user.role || 'Admin'
        );
      }
    }
  }

  function initializeErrorHandling() {
    window.addEventListener('error', function (event) {
      console.error('BX Admin runtime error:', event.error || event.message);
    });

    window.addEventListener('unhandledrejection', function (event) {
      console.error('BX Admin unhandled promise rejection:', event.reason);
    });
  }

  async function initializeAuthentication() {
    const auth = BXAdmin.auth;

    if (!auth || typeof auth.initialize !== 'function') {
      return;
    }

    await auth.initialize();
  }

  async function initialize() {
    if (state.initialized) {
      return;
    }

    cacheElements();
    initializeErrorHandling();
    initializeEnvironment();
    bindNavigation();
    bindSidebar();
    updateServerTime();
    updateNetworkStatus('unknown');

    try {
      await initializeAuthentication();
      initializeProfile();

      state.initialized = true;
      handleRouteChange();
    } catch (error) {
      console.error('BX Admin initialization failed:', error);

      showPageError(
        'Unable to initialize the admin session. Please sign in again.'
      );

      hideLoading();
    }
  }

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
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, {
      once: true
    });
  } else {
    initialize();
  }
})();
