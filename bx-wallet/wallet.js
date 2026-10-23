
'use strict';

(() => {
  const MAX_STATUS_LENGTH = 240;

  const state = {
    initialized: false,
    locked: true,
    busy: false,
    accounts: [],
    activeAccountId: null,
  };

  const elements = {};

  function getElement(id) {
    return document.getElementById(id);
  }

  function cacheElements() {
    elements.walletStatus = getElement('wallet-status');
    elements.lockScreen = getElement('wallet-lock-screen');
    elements.walletApp = getElement('wallet-app');
    elements.passwordInput = getElement('wallet-password');
    elements.unlockButton = getElement('wallet-unlock-button');
    elements.lockButton = getElement('wallet-lock-button');
    elements.accountList = getElement('account-list');
    elements.accountSelect = getElement('account-select');
    elements.accountAddress = getElement('account-address');
    elements.refreshButton = getElement('refresh-accounts-button');
  }

  function setStatus(message, type = 'info') {
    if (!elements.walletStatus) return;

    const safeMessage = String(message).slice(0, MAX_STATUS_LENGTH);

    elements.walletStatus.textContent = safeMessage;
    elements.walletStatus.dataset.type = type;
    elements.walletStatus.setAttribute('role', 'status');
    elements.walletStatus.setAttribute('aria-live', 'polite');
  }

  function setBusy(busy) {
    state.busy = Boolean(busy);

    if (elements.unlockButton) {
      elements.unlockButton.disabled = state.busy;
    }

    if (elements.lockButton) {
      elements.lockButton.disabled = state.busy || state.locked;
    }

    if (elements.refreshButton) {
      elements.refreshButton.disabled = state.busy || state.locked;
    }

    document.documentElement.setAttribute(
      'aria-busy',
      String(state.busy)
    );
  }

  function getCore() {
    const core = window.BXWalletCore;

    if (!core || typeof core !== 'object') {
      throw new Error('Wallet core is not configured.');
    }

    return core;
  }

  function requireMethod(object, methodName) {
    if (!object || typeof object[methodName] !== 'function') {
      throw new Error(`Wallet operation "${methodName}" is unavailable.`);
    }

    return object[methodName].bind(object);
  }

  function showLockedView() {
    state.locked = true;
    state.accounts = [];
    state.activeAccountId = null;

    if (elements.lockScreen) {
      elements.lockScreen.hidden = false;
    }

    if (elements.walletApp) {
      elements.walletApp.hidden = true;
    }

    renderAccounts([]);
    renderActiveAccount(null);

    if (elements.passwordInput) {
      elements.passwordInput.value = '';
    }

    if (elements.unlockButton) {
      elements.unlockButton.disabled = false;
    }

    if (elements.lockButton) {
      elements.lockButton.disabled = true;
    }
  }

  function showUnlockedView() {
    state.locked = false;

    if (elements.lockScreen) {
      elements.lockScreen.hidden = true;
    }

    if (elements.walletApp) {
      elements.walletApp.hidden = false;
    }

    if (elements.lockButton) {
      elements.lockButton.disabled = false;
    }
  }

  function validateAccount(account) {
    if (
      !account ||
      typeof account.id !== 'string' ||
      typeof account.address !== 'string' ||
      account.address.trim().length === 0
    ) {
      throw new Error('Wallet core returned invalid account data.');
    }

    return {
      id: account.id,
      address: account.address,
      label:
        typeof account.label === 'string' && account.label.trim()
          ? account.label.trim()
          : 'Account',
    };
  }

  function renderAccounts(accounts) {
    if (elements.accountList) {
      elements.accountList.replaceChildren();
    }

    if (elements.accountSelect) {
      elements.accountSelect.replaceChildren();
    }

    for (const account of accounts) {
      if (elements.accountList) {
        const item = document.createElement('li');
        const label = document.createElement('span');
        const address = document.createElement('code');

        label.textContent = account.label;
        address.textContent = account.address;

        item.append(label, address);
        elements.accountList.appendChild(item);
      }

      if (elements.accountSelect) {
        const option = document.createElement('option');

        option.value = account.id;
        option.textContent = account.label;
        elements.accountSelect.appendChild(option);
      }
    }

    if (elements.accountSelect && state.activeAccountId) {
      elements.accountSelect.value = state.activeAccountId;
    }
  }

  function renderActiveAccount(account) {
    if (elements.accountAddress) {
      elements.accountAddress.textContent = account
        ? account.address
        : 'No account selected';
    }

    if (elements.accountSelect && account) {
      elements.accountSelect.value = account.id;
    }
  }

  async function refreshAccounts() {
    if (state.locked) {
      throw new Error('Unlock the wallet first.');
    }

    const core = getCore();
    const listAccounts = requireMethod(core, 'listAccounts');

    const result = await listAccounts();

    if (!Array.isArray(result)) {
      throw new Error('Wallet core returned an invalid account list.');
    }

    const accounts = result.map(validateAccount);

    const seenIds = new Set();

    for (const account of accounts) {
      if (seenIds.has(account.id)) {
        throw new Error('Wallet core returned duplicate account IDs.');
      }

      seenIds.add(account.id);
    }

    state.accounts = accounts;

    const activeExists = accounts.some(
      (account) => account.id === state.activeAccountId
    );

    if (!activeExists) {
      state.activeAccountId = accounts[0]?.id ?? null;
    }

    renderAccounts(accounts);

    const activeAccount =
      accounts.find(
        (account) => account.id === state.activeAccountId
      ) ?? null;

    renderActiveAccount(activeAccount);
  }

  async function unlockWallet(event) {
    event?.preventDefault();

    if (state.busy || !state.locked) return;

    const password = elements.passwordInput?.value;

    if (typeof password !== 'string' || password.length === 0) {
      setStatus('Enter your wallet password.', 'error');
      elements.passwordInput?.focus();
      return;
    }

    setBusy(true);

    try {
      const core = getCore();
      const unlock = requireMethod(core, 'unlock');

      await unlock(password);

      // Reduce the lifetime of the UI's password reference.
      if (elements.passwordInput) {
        elements.passwordInput.value = '';
      }

      showUnlockedView();
      await refreshAccounts();

      setStatus('Wallet unlocked.', 'success');
    } catch (error) {
      if (elements.passwordInput) {
        elements.passwordInput.value = '';
      }

      showLockedView();

      // Avoid showing raw internal errors or cryptographic details.
      setStatus(
        'Unable to unlock the wallet. Check your password and try again.',
        'error'
      );

      console.error('Wallet unlock failed.');
    } finally {
      setBusy(false);
    }
  }

  async function lockWallet() {
    if (state.busy || state.locked) return;

    setBusy(true);

    try {
      const core = getCore();
      const lock = requireMethod(core, 'lock');

      await lock();

      showLockedView();
      setStatus('Wallet locked.', 'success');
    } catch (error) {
      setStatus(
        'Unable to confirm that the wallet is locked. Check the wallet core.',
        'error'
      );

      console.error('Wallet lock failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAccountChange() {
    if (state.locked || !elements.accountSelect) return;

    const accountId = elements.accountSelect.value;

    const account = state.accounts.find(
      (item) => item.id === accountId
    );

    if (!account) {
      setStatus('Selected account was not found.', 'error');
      return;
    }

    state.activeAccountId = account.id;
    renderActiveAccount(account);
    setStatus(`Selected ${account.label}.`, 'success');
  }

  async function handleRefresh() {
    if (state.busy || state.locked) return;

    setBusy(true);

    try {
      await refreshAccounts();
      setStatus('Accounts refreshed.', 'success');
    } catch (error) {
      setStatus('Unable to load wallet accounts.', 'error');
      console.error('Account refresh failed.');
    } finally {
      setBusy(false);
    }
  }

  function bindEvents() {
    elements.unlockButton?.addEventListener('click', unlockWallet);
    elements.lockButton?.addEventListener('click', lockWallet);
    elements.refreshButton?.addEventListener('click', handleRefresh);

    elements.accountSelect?.addEventListener(
      'change',
      handleAccountChange
    );

    elements.passwordInput?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        unlockWallet(event);
      }
    });
  }

  function init() {
    if (state.initialized) return;

    cacheElements();
    bindEvents();
    showLockedView();

    state.initialized = true;
    setStatus('Wallet is locked.', 'info');
  }

  window.BXWalletUI = Object.freeze({
    init,
    lock: lockWallet,
    refreshAccounts,
    getState() {
      return Object.freeze({
        locked: state.locked,
        busy: state.busy,
        accountCount: state.accounts.length,
        activeAccountId: state.activeAccountId,
      });
    },
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
