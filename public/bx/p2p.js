/* BLOXIO P2P — Production Peer-to-Peer Marketplace & Escrow Client */
(() => {
  'use strict';

  const init = () => {
    const root = document.getElementById('p2p');
    if (!root || root.dataset.p2pReady === '1') return;
    root.dataset.p2pReady = '1';

    const $ = (selector) => root.querySelector(selector);
    const $$ = (selector) => [...root.querySelectorAll(selector)];

    const API_BASE = (
      window.BLOXIO_CONFIG?.p2pApiBase ||
      window.BLOXIO_API?.baseUrl ||
      '/api/p2p'
    ).replace(/\/+$/, '');

    const state = {
      side: 'buy',
      expressSide: 'buy',
      section: 'market',
      asset: 'BX',
      fiat: 'EUR',
      amount: '',
      expressAmount: '',
      expressQuote: null,
      currencyTarget: 'fiat',
      payment: 'all',
      filters: { payment: 'all', min: '', max: '', merchant: '' },
      offers: [],
      orders: [],
      orderFilter: 'active',
      selectedOffer: null,
      loadingOffers: false,
      errorMessage: '',
      pollTimer: null
    };

    const currencies = [
      { type: 'crypto', code: 'BX', mark: 'B', name: 'Bloxio', icon: '/assets/images/coins/bx.png' },
      { type: 'crypto', code: 'USDT', mark: '₮', name: 'Tether', icon: '/assets/images/coins/usdt.png' },
      { type: 'crypto', code: 'EUBX', mark: '€', name: 'Euro Bloxio', icon: '/assets/images/coins/eubx.png' },
      { type: 'crypto', code: 'BTC', mark: '₿', name: 'Bitcoin', icon: '/assets/images/coins/btc.png' },
      { type: 'crypto', code: 'SOL', mark: 'S', name: 'Solana', icon: '/assets/images/coins/sol.png' },
      { type: 'crypto', code: 'ETH', mark: '◆', name: 'Ethereum', icon: '/assets/images/coins/eth.png' },
      { type: 'fiat', code: 'EUR', mark: '€', countryCode: 'eu', region: '00 · Primary currency', name: 'Euro' },
      { type: 'fiat', code: 'DZD', mark: 'د.ج', countryCode: 'dz', region: 'Africa · North', name: 'Algerian Dinar' },
      { type: 'fiat', code: 'MAD', mark: 'د.م.', countryCode: 'ma', region: 'Africa · North', name: 'Moroccan Dirham' },
      { type: 'fiat', code: 'EGP', mark: 'E£', countryCode: 'eg', region: 'Africa · North', name: 'Egyptian Pound' },
      { type: 'fiat', code: 'TND', mark: 'د.ت', countryCode: 'tn', region: 'Africa · North', name: 'Tunisian Dinar' },
      { type: 'fiat', code: 'LYD', mark: 'ل.د', countryCode: 'ly', region: 'Africa · North', name: 'Libyan Dinar' },
      { type: 'fiat', code: 'MRU', mark: 'UM', countryCode: 'mr', region: 'Africa · North', name: 'Mauritanian Ouguiya' },
      { type: 'fiat', code: 'SDG', mark: 'ج.س.', countryCode: 'sd', region: 'Africa · North', name: 'Sudanese Pound' },
      { type: 'fiat', code: 'OMR', mark: 'ر.ع.', countryCode: 'om', region: 'Middle East', name: 'Omani Rial' },
      { type: 'fiat', code: 'JOD', mark: 'د.ا', countryCode: 'jo', region: 'Middle East', name: 'Jordanian Dinar' },
      { type: 'fiat', code: 'LBP', mark: 'ل.ل', countryCode: 'lb', region: 'Middle East', name: 'Lebanese Pound' },
      { type: 'fiat', code: 'RUB', mark: '₽', countryCode: 'ru', region: 'Europe & Eurasia', name: 'Russian Ruble' },
      { type: 'fiat', code: 'ARS', mark: '$', countryCode: 'ar', region: 'Americas', name: 'Argentine Peso' },
      { type: 'fiat', code: 'UYU', mark: '$U', countryCode: 'uy', region: 'Americas', name: 'Uruguayan Peso' },
      { type: 'fiat', code: 'TRY', mark: '₺', countryCode: 'tr', region: 'Middle East & Asia', name: 'Turkish Lira' },
      { type: 'fiat', code: 'PKR', mark: '₨', countryCode: 'pk', region: 'Middle East & Asia', name: 'Pakistani Rupee' },
      { type: 'fiat', code: 'CNY', mark: '¥', countryCode: 'cn', region: 'Middle East & Asia', name: 'Chinese Yuan' },
      { type: 'fiat', code: 'GBP', mark: '£', countryCode: 'gb', region: 'Europe', name: 'British Pound' },
      { type: 'fiat', code: 'CHF', mark: 'Fr', countryCode: 'ch', region: 'Europe', name: 'Swiss Franc' },
      { type: 'fiat', code: 'AED', mark: 'د.إ', countryCode: 'ae', region: 'Middle East', name: 'UAE Dirham' },
      { type: 'fiat', code: 'SAR', mark: '﷼', countryCode: 'sa', region: 'Middle East', name: 'Saudi Riyal' },
      { type: 'fiat', code: 'QAR', mark: 'ر.ق', countryCode: 'qa', region: 'Middle East', name: 'Qatari Riyal' },
      { type: 'fiat', code: 'KWD', mark: 'د.ك', countryCode: 'kw', region: 'Middle East', name: 'Kuwaiti Dinar' },
      { type: 'fiat', code: 'JPY', mark: '¥', countryCode: 'jp', region: 'Middle East & Asia', name: 'Japanese Yen' },
      { type: 'fiat', code: 'INR', mark: '₹', countryCode: 'in', region: 'Middle East & Asia', name: 'Indian Rupee' },
      { type: 'fiat', code: 'BRL', mark: 'R$', countryCode: 'br', region: 'Americas', name: 'Brazilian Real' },
      { type: 'fiat', code: 'MXN', mark: '$', countryCode: 'mx', region: 'Americas', name: 'Mexican Peso' },
      { type: 'fiat', code: 'USD', mark: '$', countryCode: 'us', region: 'Dollar currencies', name: 'US Dollar' },
      { type: 'fiat', code: 'CAD', mark: '$', countryCode: 'ca', region: 'Dollar currencies', name: 'Canadian Dollar' },
      { type: 'fiat', code: 'AUD', mark: '$', countryCode: 'au', region: 'Dollar currencies', name: 'Australian Dollar' },
      { type: 'fiat', code: 'NZD', mark: '$', countryCode: 'nz', region: 'Dollar currencies', name: 'New Zealand Dollar' },
      { type: 'fiat', code: 'SGD', mark: '$', countryCode: 'sg', region: 'Dollar currencies', name: 'Singapore Dollar' },
      { type: 'fiat', code: 'HKD', mark: '$', countryCode: 'hk', region: 'Dollar currencies', name: 'Hong Kong Dollar' },
      { type: 'fiat', code: 'TWD', mark: '$', countryCode: 'tw', region: 'Dollar currencies', name: 'New Taiwan Dollar' },
      { type: 'fiat', code: 'BND', mark: '$', countryCode: 'bn', region: 'Dollar currencies', name: 'Brunei Dollar' },
      { type: 'fiat', code: 'FJD', mark: '$', countryCode: 'fj', region: 'Dollar currencies', name: 'Fiji Dollar' },
      { type: 'fiat', code: 'SBD', mark: '$', countryCode: 'sb', region: 'Dollar currencies', name: 'Solomon Islands Dollar' },
      { type: 'fiat', code: 'XCD', mark: '$', countryCode: 'ag', region: 'Dollar currencies', name: 'Eastern Caribbean Dollar' },
      { type: 'fiat', code: 'BBD', mark: '$', countryCode: 'bb', region: 'Dollar currencies', name: 'Barbadian Dollar' },
      { type: 'fiat', code: 'BSD', mark: '$', countryCode: 'bs', region: 'Dollar currencies', name: 'Bahamian Dollar' },
      { type: 'fiat', code: 'BZD', mark: '$', countryCode: 'bz', region: 'Dollar currencies', name: 'Belize Dollar' },
      { type: 'fiat', code: 'GYD', mark: '$', countryCode: 'gy', region: 'Dollar currencies', name: 'Guyanese Dollar' },
      { type: 'fiat', code: 'JMD', mark: '$', countryCode: 'jm', region: 'Dollar currencies', name: 'Jamaican Dollar' },
      { type: 'fiat', code: 'LRD', mark: '$', countryCode: 'lr', region: 'Dollar currencies', name: 'Liberian Dollar' },
      { type: 'fiat', code: 'NAD', mark: '$', countryCode: 'na', region: 'Dollar currencies', name: 'Namibian Dollar' },
      { type: 'fiat', code: 'SRD', mark: '$', countryCode: 'sr', region: 'Dollar currencies', name: 'Surinamese Dollar' },
      { type: 'fiat', code: 'TTD', mark: '$', countryCode: 'tt', region: 'Dollar currencies', name: 'Trinidad and Tobago Dollar' }
    ];

    const paymentLabels = {
      bank: 'Bank transfer',
      postal: 'Postal',
      wallet: 'E-wallet'
    };

    const currencySheet = $('#p2pCurrencySheet');
    const currencyBackdrop = $('#p2pCurrencyBackdrop');
    const filterSheet = $('#p2pFilterDrawer');
    const filterBackdrop = $('#p2pFilterBackdrop');
    const orderModal = $('#p2pOrderModal');
    const orderBackdrop = $('#p2pOrderBackdrop');
    const currencyList = $('#p2pCurrencyList');
    const currencySearch = $('#p2pCurrencySearch');
    const offerListEl = $('#p2pOfferList');
    const ordersListEl = $('#p2pOrdersList');
    const noteEl = $('#p2pConnectionNote');
    const manager = window.BLOXIO_ICONS || null;

    const getAuthToken = () =>
      window.BLOXIO_AUTH?.getToken?.() ||
      localStorage.getItem('bloxio_token') ||
      sessionStorage.getItem('bloxio_token') ||
      '';

    const apiRequest = async (path, options = {}) => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs || 10000);
      const token = getAuthToken();

      try {
        const headers = {
          Accept: 'application/json',
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(options.headers || {})
        };

        const response = await fetch(`${API_BASE}${path}`, {
          ...options,
          headers,
          credentials: options.credentials || 'include',
          signal: controller.signal
        });

        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          const message = payload?.error || payload?.message || `HTTP ${response.status}`;
          const err = new Error(message);
          err.status = response.status;
          throw err;
        }
        return payload;
      } finally {
        clearTimeout(timeoutId);
      }
    };

    const setStatusNote = (text, mode = 'live') => {
      if (!noteEl) return;
      noteEl.dataset.statusMode = mode;
      noteEl.innerHTML = `<span class="p2p-status-dot"></span>${escapeHtml(text)}`;
    };

    const escapeHtml = (value) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const formatNumber = (num, decimals = 4) => {
      const n = Number(num);
      if (!Number.isFinite(n)) return '—';
      return n.toLocaleString(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: decimals
      });
    };

    const updateOffersTitle = () => {
      const title = $('#p2pOffersTitle');
      if (title) {
        const action = state.side === 'buy' ? 'Buy' : 'Sell';
        const amountText = state.amount ? ` (${state.amount} ${state.fiat})` : '';
        title.textContent = `${action} ${state.asset} with ${state.fiat}${amountText}`;
      }
    };

    const syncExpressView = () => {
      const switchContainer = $('#p2pExpressSwitch');
      if (switchContainer) switchContainer.dataset.side = state.expressSide;

      const pay = $('#p2pPayLabel');
      const receive = $('#p2pReceiveLabel');
      const payCurrency = $('#p2pPayCurrency');
      const receiveCurrency = $('#p2pReceiveCurrency');
      const payAmount = $('#p2pPayAmount');
      const receiveAmount = $('#p2pReceiveAmount');
      const expressHeading = $('.p2p-express-heading p');
      const submitBtn = $('.p2p-express-submit');
      const estimatedEl = $('#p2pEstimatedPrice');
      const feeEl = $('#p2pExpressFee');

      if (pay) pay.textContent = state.expressSide === 'buy' ? 'You pay' : 'You sell';
      if (receive) receive.textContent = state.expressSide === 'buy' ? 'You receive' : 'You get';
      if (payCurrency) payCurrency.textContent = state.expressSide === 'buy' ? state.fiat : state.asset;
      if (receiveCurrency) receiveCurrency.textContent = state.expressSide === 'buy' ? state.asset : state.fiat;

      if (payAmount) {
        payAmount.placeholder = state.expressSide === 'buy'
          ? `Enter ${state.fiat} amount`
          : `Enter ${state.asset} amount`;
      }

      if (expressHeading) {
        expressHeading.innerHTML = `${state.expressSide === 'buy' ? 'Buy' : 'Sell'} ${escapeHtml(state.asset)} with ${escapeHtml(state.fiat)}<br><small>Instant matched escrow execution</small>`;
      }

      const quote = state.expressQuote;
      if (quote && Number(quote.receiveAmount) > 0) {
        if (receiveAmount) {
          receiveAmount.value = `${formatNumber(quote.receiveAmount, 6)} ${state.expressSide === 'buy' ? state.asset : state.fiat}`;
        }
        if (estimatedEl) estimatedEl.textContent = `${formatNumber(quote.unitPrice, 4)} ${state.fiat}/${state.asset}`;
        if (feeEl) feeEl.textContent = `${formatNumber(quote.feeAmount ?? 0, 4)} ${quote.feeCurrency || state.asset}`;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = `${state.expressSide === 'buy' ? 'Buy' : 'Sell'} ${state.asset} Now`;
        }
      } else {
        if (receiveAmount) receiveAmount.value = '';
        if (estimatedEl) estimatedEl.textContent = 'Enter an amount';
        if (feeEl) feeEl.textContent = '0.00';
        if (submitBtn) {
          submitBtn.disabled = !(Number(state.expressAmount) > 0);
          submitBtn.textContent = `${state.expressSide === 'buy' ? 'Buy' : 'Sell'} ${state.asset}`;
        }
      }
    };

    const updateFilterBadge = () => {
      const trigger = $('#p2pFilterOpen');
      if (!trigger) return;
      const activeCount = [
        state.filters.payment && state.filters.payment !== 'all' ? 1 : 0,
        state.filters.min ? 1 : 0,
        state.filters.max ? 1 : 0,
        state.filters.merchant ? 1 : 0
      ].reduce((sum, item) => sum + item, 0);

      let badge = trigger.querySelector('.p2p-filter-count');
      if (activeCount > 0) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'p2p-filter-count';
          trigger.append(badge);
        }
        badge.textContent = String(activeCount);
      } else if (badge) {
        badge.remove();
      }
    };

    const setSheet = (sheet, backdrop, open) => {
      if (!sheet || !backdrop) return;
      sheet.hidden = !open;
      backdrop.hidden = !open;
      document.body.classList.toggle(
        'p2p-sheet-open',
        Boolean(currencySheet && !currencySheet.hidden) ||
        Boolean(filterSheet && !filterSheet.hidden) ||
        Boolean(orderModal && !orderModal.hidden)
      );
      if (open) {
        const focusable = sheet.querySelector('input:not([type="hidden"]), button:not([disabled]), select');
        if (focusable) focusable.focus();
      }
    };

    const updateFiatFlag = (currency) => {
      const code = currency.countryCode || 'eu';
      const source = manager
        ? manager.flag(code, { width: 40 })
        : `https://flagcdn.com/${code}.svg`;
      ['#p2pFiatFlag', '#p2pExpressFiatFlag'].forEach((selector) => {
        const flag = $(selector);
        if (!flag) return;
        flag.src = source;
        flag.alt = currency.code;
        flag.onerror = () => { flag.onerror = null; flag.removeAttribute('src'); };
      });
    };

    const updateTokenIcon = (currency) => {
      ['#p2pAssetIcon', '#p2pExpressAssetIcon'].forEach((selector) => {
        const icon = $(selector);
        if (!icon || !currency.icon) return;
        icon.src = currency.icon;
        icon.alt = currency.code;
      });
    };

    const selectCurrency = (currency) => {
      if (currency.type === 'fiat') {
        state.fiat = currency.code;
        const label = $('#p2pFiatLabel');
        const fiatSuffix = $('#p2pFiatSuffix');
        const expressFiat = $('#p2pExpressFiat');
        if (label) label.textContent = currency.code;
        if (fiatSuffix) fiatSuffix.textContent = currency.code;
        if (expressFiat) expressFiat.textContent = currency.code;
        updateFiatFlag(currency);
      } else {
        state.asset = currency.code;
        const assetLabel = $('#p2pAssetLabel');
        const expressAsset = $('#p2pExpressAsset');
        if (assetLabel) assetLabel.textContent = currency.code;
        if (expressAsset) expressAsset.textContent = currency.code;
        updateTokenIcon(currency);
      }

      $$('.p2p-crypto-btn').forEach((button) => {
        const active = button.dataset.p2pCurrencyCode === state.asset;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });

      state.expressQuote = null;
      updateOffersTitle();
      syncExpressView();
      renderCurrencies(currencySearch ? currencySearch.value : '');
      loadOffers();
      if (state.section === 'express' && Number(state.expressAmount) > 0) {
        fetchExpressQuote();
      }
    };

    const renderOffers = () => {
      if (!offerListEl) return;

      if (state.loadingOffers) {
        offerListEl.innerHTML = `
          <div class="p2p-empty-state" aria-busy="true">
            <div class="p2p-empty-icon" aria-hidden="true">⟳</div>
            <h3>Loading verified merchant offers…</h3>
            <p>Fetching live liquidity, limits, and payment methods for ${escapeHtml(state.asset)} / ${escapeHtml(state.fiat)}.</p>
          </div>
        `;
        return;
      }

      if (state.errorMessage) {
        offerListEl.innerHTML = `
          <div class="p2p-empty-state p2p-error-state" role="alert">
            <div class="p2p-empty-icon" aria-hidden="true">!</div>
            <h3>Unable to load P2P offers</h3>
            <p>${escapeHtml(state.errorMessage)}</p>
            <button type="button" class="p2p-retry-btn" id="p2pRetryOffers">Retry</button>
          </div>
        `;
        $('#p2pRetryOffers')?.addEventListener('click', () => loadOffers());
        return;
      }

      if (!state.offers.length) {
        offerListEl.innerHTML = `
          <div class="p2p-empty-state" id="p2pEmptyState">
            <div class="p2p-empty-icon" aria-hidden="true">⇄</div>
            <h3>No matching offers right now</h3>
            <p>Try adjusting your amount, payment method, or merchant filters for ${escapeHtml(state.side.toUpperCase())} ${escapeHtml(state.asset)} in ${escapeHtml(state.fiat)}.</p>
          </div>
        `;
        return;
      }

      offerListEl.replaceChildren();
      state.offers.forEach((offer) => {
        const card = document.createElement('article');
        card.className = 'p2p-offer-card';
        card.dataset.offerId = offer.id;

        const methods = Array.isArray(offer.paymentMethods) ? offer.paymentMethods : [];
        const methodBadges = methods
          .map((m) => `<span class="p2p-offer-method">${escapeHtml(paymentLabels[m] || m)}</span>`)
          .join('');

        const actionLabel = state.side === 'buy'
          ? `Buy ${escapeHtml(state.asset)}`
          : `Sell ${escapeHtml(state.asset)}`;

        card.innerHTML = `
          <div class="p2p-offer-advertiser">
            <strong>${escapeHtml(offer.merchantName || 'Verified Merchant')}</strong>
            <small>${escapeHtml(String(offer.completedOrders ?? 0))} orders · ${escapeHtml(String(offer.completionRate ?? '100'))}% completion</small>
          </div>
          <div class="p2p-offer-price">
            <strong>${formatNumber(offer.price, 4)} <span>${escapeHtml(state.fiat)}</span></strong>
          </div>
          <div class="p2p-offer-limits">
            <div><span>Available</span> <strong>${formatNumber(offer.availableAmount, 4)} ${escapeHtml(state.asset)}</strong></div>
            <div><span>Limit</span> <strong>${formatNumber(offer.minLimit, 2)} – ${formatNumber(offer.maxLimit, 2)} ${escapeHtml(state.fiat)}</strong></div>
          </div>
          <div class="p2p-offer-payments">${methodBadges}</div>
          <div class="p2p-offer-cta">
            <button type="button" class="p2p-offer-action" data-p2p-trade-offer="${escapeHtml(offer.id)}">${actionLabel}</button>
          </div>
        `;

        card.querySelector('[data-p2p-trade-offer]')?.addEventListener('click', () => openOrderModal(offer));
        offerListEl.append(card);
      });
    };

    const loadOffers = async () => {
      state.loadingOffers = true;
      state.errorMessage = '';
      renderOffers();

      const params = new URLSearchParams({
        side: state.side,
        asset: state.asset,
        fiat: state.fiat
      });
      if (state.amount) params.set('amount', state.amount);
      if (state.filters.payment && state.filters.payment !== 'all') {
        params.set('payment', state.filters.payment);
      }
      if (state.filters.min) params.set('min', state.filters.min);
      if (state.filters.max) params.set('max', state.filters.max);
      if (state.filters.merchant) params.set('merchant', state.filters.merchant);

      try {
        const data = await apiRequest(`/offers?${params.toString()}`);
        state.offers = Array.isArray(data) ? data : (data.offers || []);
        state.loadingOffers = false;
        state.errorMessage = '';
        setStatusNote(`Live P2P marketplace connected · ${state.offers.length} offer(s) available`, 'live');
      } catch (err) {
        state.offers = [];
        state.loadingOffers = false;
        state.errorMessage = err?.message || 'Could not reach the P2P service.';
        setStatusNote(`P2P service unreachable (${state.errorMessage})`, 'error');
      }

      renderOffers();
    };

    let quoteDebounce = null;
    const fetchExpressQuote = async () => {
      const amt = Number(state.expressAmount);
      if (!(amt > 0)) {
        state.expressQuote = null;
        syncExpressView();
        return;
      }

      try {
        const params = new URLSearchParams({
          side: state.expressSide,
          asset: state.asset,
          fiat: state.fiat,
          amount: String(amt)
        });
        const quote = await apiRequest(`/express/quote?${params.toString()}`);
        state.expressQuote = quote;
      } catch (err) {
        state.expressQuote = null;
        const estimatedEl = $('#p2pEstimatedPrice');
        if (estimatedEl) estimatedEl.textContent = err?.message || 'Quote unavailable';
      }
      syncExpressView();
    };

    const openOrderModal = (offer) => {
      state.selectedOffer = offer;
      const titleEl = $('#p2pOrderTitle');
      const merchantEl = $('#p2pOrderMerchant');
      const unitPriceEl = $('#p2pOrderUnitPrice');
      const limitsEl = $('#p2pOrderLimits');
      const windowEl = $('#p2pOrderWindow');
      const fiatLabelEl = $('#p2pOrderFiatLabel');
      const assetLabelEl = $('#p2pOrderAssetLabel');
      const fiatInput = $('#p2pOrderFiatInput');
      const assetInput = $('#p2pOrderAssetInput');
      const methodSelect = $('#p2pOrderPaymentSelect');
      const errEl = $('#p2pOrderError');

      if (errEl) {
        errEl.hidden = true;
        errEl.textContent = '';
      }

      const price = Number(offer.price) || 0;
      if (titleEl) titleEl.textContent = `${state.side === 'buy' ? 'Buy' : 'Sell'} ${state.asset} from ${offer.merchantName || 'Merchant'}`;
      if (merchantEl) {
        merchantEl.innerHTML = `<strong>${escapeHtml(offer.merchantName || 'Verified Merchant')}</strong> · <span>${escapeHtml(String(offer.completionRate ?? '100'))}% completion</span>`;
      }
      if (unitPriceEl) unitPriceEl.textContent = `${formatNumber(price, 4)} ${state.fiat}`;
      if (limitsEl) limitsEl.textContent = `${formatNumber(offer.minLimit, 2)} – ${formatNumber(offer.maxLimit, 2)} ${state.fiat}`;
      if (windowEl) windowEl.textContent = `${offer.paymentWindowMinutes || 15} min`;
      if (fiatLabelEl) fiatLabelEl.textContent = `Fiat amount (${state.fiat})`;
      if (assetLabelEl) assetLabelEl.textContent = `Crypto amount (${state.asset})`;

      if (methodSelect) {
        const methods = Array.isArray(offer.paymentMethods) && offer.paymentMethods.length
          ? offer.paymentMethods
          : ['bank'];
        methodSelect.innerHTML = methods
          .map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(paymentLabels[m] || m)}</option>`)
          .join('');
      }

      const initialFiat = state.amount && Number(state.amount) > 0 ? Number(state.amount) : Number(offer.minLimit) || 0;
      if (fiatInput) fiatInput.value = initialFiat > 0 ? String(initialFiat) : '';
      if (assetInput) {
        assetInput.value = price > 0 && initialFiat > 0 ? String(Number((initialFiat / price).toFixed(6))) : '';
      }

      setSheet(orderModal, orderBackdrop, true);
    };

    const submitOrder = async () => {
      const offer = state.selectedOffer;
      if (!offer) return;

      const fiatInput = $('#p2pOrderFiatInput');
      const assetInput = $('#p2pOrderAssetInput');
      const methodSelect = $('#p2pOrderPaymentSelect');
      const submitBtn = $('#p2pOrderSubmit');
      const errEl = $('#p2pOrderError');

      const fiatAmount = Number(fiatInput?.value);
      const assetAmount = Number(assetInput?.value);
      const paymentMethod = methodSelect?.value || 'bank';

      if (!(fiatAmount > 0) || !(assetAmount > 0)) {
        if (errEl) {
          errEl.textContent = 'Enter a valid positive amount before creating the order.';
          errEl.hidden = false;
        }
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Locking Escrow…';
      }
      if (errEl) errEl.hidden = true;

      try {
        await apiRequest('/orders', {
          method: 'POST',
          body: JSON.stringify({
            offerId: offer.id,
            side: state.side,
            asset: state.asset,
            fiat: state.fiat,
            fiatAmount,
            assetAmount,
            paymentMethod
          })
        });

        setSheet(orderModal, orderBackdrop, false);
        await Promise.all([loadOffers(), loadOrders()]);
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.status === 401
            ? 'Please sign in first to place a P2P escrow order.'
            : (err?.message || 'Could not create order.');
          errEl.hidden = false;
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Confirm & Lock Escrow';
        }
      }
    };

    const renderOrders = () => {
      if (!ordersListEl) return;
      const filtered = state.orders.filter((order) => {
        const status = String(order.status || '').toLowerCase();
        if (state.orderFilter === 'active') {
          return ['pending_payment', 'paid', 'escrow_locked', 'disputed'].includes(status);
        }
        if (state.orderFilter === 'completed') {
          return ['released', 'completed', 'cancelled', 'expired'].includes(status);
        }
        return true;
      });

      if (!filtered.length) {
        ordersListEl.innerHTML = `<p class="p2p-disclaimer">No ${escapeHtml(state.orderFilter)} P2P orders found.</p>`;
        return;
      }

      ordersListEl.replaceChildren();
      filtered.forEach((order) => {
        const item = document.createElement('div');
        item.className = 'p2p-order-row';
        const status = String(order.status || 'pending_payment').toLowerCase();

        let actionsHtml = '';
        if (status === 'pending_payment' || status === 'escrow_locked') {
          actionsHtml += `<button type="button" class="p2p-order-btn" data-order-action="paid" data-order-id="${escapeHtml(order.id)}">Mark Paid</button>`;
        }
        if (status === 'paid' && String(order.side).toLowerCase() === 'sell') {
          actionsHtml += `<button type="button" class="p2p-order-btn primary" data-order-action="release" data-order-id="${escapeHtml(order.id)}">Release Escrow</button>`;
        }
        if (['pending_payment', 'escrow_locked', 'paid'].includes(status)) {
          actionsHtml += `<button type="button" class="p2p-order-btn danger" data-order-action="dispute" data-order-id="${escapeHtml(order.id)}">Dispute</button>`;
        }

        item.innerHTML = `
          <div>
            <strong>${escapeHtml(String(order.side || '').toUpperCase())} ${formatNumber(order.assetAmount, 4)} ${escapeHtml(order.asset)}</strong>
            <small>${formatNumber(order.fiatAmount, 2)} ${escapeHtml(order.fiat)} · Status: <b>${escapeHtml(status)}</b></small>
          </div>
          <div class="p2p-order-row-actions">${actionsHtml}</div>
        `;

        item.querySelectorAll('[data-order-action]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const action = btn.dataset.orderAction;
            const orderId = btn.dataset.orderId;
            btn.disabled = true;
            try {
              await apiRequest(`/orders/${encodeURIComponent(orderId)}/${action}`, { method: 'POST' });
              await loadOrders();
            } catch (err) {
              setStatusNote(err?.message || 'Order action failed', 'error');
              btn.disabled = false;
            }
          });
        });

        ordersListEl.append(item);
      });
    };

    const loadOrders = async () => {
      if (!ordersListEl) return;
      if (!getAuthToken()) {
        ordersListEl.innerHTML = '<p class="p2p-disclaimer">Sign in to view and manage your live escrow orders.</p>';
        return;
      }

      try {
        const data = await apiRequest('/orders');
        state.orders = Array.isArray(data) ? data : (data.orders || []);
        renderOrders();
      } catch (err) {
        if (err.status === 401) {
          ordersListEl.innerHTML = '<p class="p2p-disclaimer">Session expired. Please sign in again to see your orders.</p>';
        } else {
          ordersListEl.innerHTML = `<p class="p2p-disclaimer">Could not load orders: ${escapeHtml(err?.message || 'Service error')}</p>`;
        }
      }
    };

    function renderCurrencies(query = '') {
      if (!currencyList) return;
      const needle = String(query).trim().toLowerCase();
      const list = currencies.filter((c) =>
        c.type === state.currencyTarget &&
        `${c.code} ${c.mark || ''} ${c.name || ''} ${c.countryCode || ''}`.toLowerCase().includes(needle)
      );
      currencyList.replaceChildren();

      const appendOption = (currency) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'p2p-currency-option';
        button.setAttribute('aria-selected', String(
          currency.type === 'fiat' ? state.fiat === currency.code : state.asset === currency.code
        ));

        if (currency.type === 'fiat') {
          const flag = document.createElement('img');
          flag.className = 'p2p-flag-icon';
          flag.alt = '';
          flag.loading = 'lazy';
          flag.width = 24;
          flag.height = 18;
          flag.src = manager
            ? manager.flag(currency.countryCode, { width: 40 })
            : `https://flagcdn.com/${currency.countryCode}.svg`;
          flag.onerror = () => { flag.onerror = null; flag.replaceWith(document.createTextNode(currency.mark)); };
          button.append(flag);
        } else if (currency.icon) {
          const icon = document.createElement('img');
          icon.className = 'p2p-token-icon';
          icon.alt = '';
          icon.loading = 'lazy';
          icon.width = 28;
          icon.height = 28;
          icon.src = currency.icon;
          icon.onerror = () => {
            icon.onerror = null;
            const mark = document.createElement('span');
            mark.className = 'p2p-coin-mark p2p-coin-usdt';
            mark.textContent = currency.mark;
            icon.replaceWith(mark);
          };
          button.append(icon);
        } else {
          const mark = document.createElement('span');
          mark.className = 'p2p-coin-mark p2p-coin-usdt';
          mark.textContent = currency.mark;
          button.append(mark);
        }

        const code = document.createElement('strong');
        code.textContent = currency.code;
        button.append(code);

        if (currency.name) {
          const name = document.createElement('small');
          name.className = 'p2p-currency-name';
          name.textContent = currency.name;
          button.append(name);
        }

        const check = document.createElement('span');
        check.className = 'p2p-currency-check';
        check.textContent = button.getAttribute('aria-selected') === 'true' ? '✓' : '';
        button.append(check);
        button.addEventListener('click', () => {
          selectCurrency(currency);
          if (currencySearch) currencySearch.value = '';
          setSheet(currencySheet, currencyBackdrop, false);
        });
        currencyList.append(button);
      };

      if (state.currencyTarget === 'fiat') {
        const groups = new Map();
        list.forEach((currency) => {
          if (!groups.has(currency.region)) groups.set(currency.region, []);
          groups.get(currency.region).push(currency);
        });
        if (groups.has('00 · Primary currency')) {
          const primary = groups.get('00 · Primary currency');
          groups.delete('00 · Primary currency');
          const ordered = new Map([['00 · Primary currency', primary], ...groups]);
          groups.clear();
          ordered.forEach((items, region) => groups.set(region, items));
        }
        groups.forEach((items, region) => {
          const heading = document.createElement('div');
          heading.className = 'p2p-currency-region-label';
          heading.textContent = region;
          currencyList.append(heading);
          items.forEach(appendOption);
        });
      } else {
        list.forEach(appendOption);
      }

      if (!list.length) {
        const empty = document.createElement('p');
        empty.className = 'p2p-disclaimer';
        empty.textContent = state.currencyTarget === 'fiat' ? 'No matching currency' : 'No matching token';
        currencyList.append(empty);
      }
    }

    const openCurrencySheet = (target) => {
      state.currencyTarget = target === 'asset' ? 'crypto' : 'fiat';
      const title = $('#p2pCurrencyTitle');
      if (title) title.textContent = state.currencyTarget === 'fiat' ? 'Select payment currency' : 'Select token';
      if (currencySearch) {
        currencySearch.value = '';
        currencySearch.placeholder = state.currencyTarget === 'fiat' ? 'Search currency' : 'Search token';
      }
      renderCurrencies();
      setSheet(currencySheet, currencyBackdrop, true);
    };

    // Event bindings
    $$('.p2p-crypto-btn').forEach((button) => {
      button.addEventListener('click', () => {
        const currency = currencies.find((c) => c.type === 'crypto' && c.code === button.dataset.p2pCurrencyCode);
        if (currency) selectCurrency(currency);
      });
    });

    const amountInput = $('#p2pAmount');
    let amountDebounce = null;
    amountInput?.addEventListener('input', () => {
      state.amount = amountInput.value.trim();
      updateOffersTitle();
      clearTimeout(amountDebounce);
      amountDebounce = setTimeout(() => loadOffers(), 250);
    });

    $$('[data-p2p-preset-amount]').forEach((button) => {
      button.addEventListener('click', () => {
        const preset = button.dataset.p2pPresetAmount || '';
        state.amount = preset;
        if (amountInput) amountInput.value = preset;
        updateOffersTitle();
        loadOffers();
      });
    });

    $$('[data-p2p-side]').forEach((button) => button.addEventListener('click', () => {
      state.side = button.dataset.p2pSide === 'sell' ? 'sell' : 'buy';
      $$('[data-p2p-side]').forEach((item) => {
        const active = item === button;
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      updateOffersTitle();
      loadOffers();
    }));

    $$('[data-p2p-section]').forEach((button) => button.addEventListener('click', () => {
      state.section = button.dataset.p2pSection === 'express' ? 'express' : 'market';
      $$('[data-p2p-section]').forEach((item) => {
        const active = item === button;
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      const market = $('.p2p-market-view');
      const express = $('.p2p-express-view');
      if (market) market.hidden = state.section !== 'market';
      if (express) express.hidden = state.section !== 'express';
      if (state.section === 'express' && Number(state.expressAmount) > 0) {
        fetchExpressQuote();
      }
    }));

    $$('[data-p2p-open-currency]').forEach((button) => {
      button.addEventListener('click', () => openCurrencySheet(button.dataset.p2pOpenCurrency));
    });

    $$('[data-p2p-payment]').forEach((button) => button.addEventListener('click', () => {
      const clicked = button.dataset.p2pPayment || 'all';
      state.payment = state.payment === clicked ? 'all' : clicked;
      $$('[data-p2p-payment]').forEach((item) => {
        const active = item.dataset.p2pPayment === state.payment;
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      const select = $('#p2pFilterPayment');
      if (select) select.value = state.payment;
      state.filters.payment = state.payment;
      updateFilterBadge();
      loadOffers();
    }));

    const applyFilters = () => {
      state.filters = {
        payment: $('#p2pFilterPayment')?.value || 'all',
        min: $('#p2pMinAmount')?.value || '',
        max: $('#p2pMaxAmount')?.value || '',
        merchant: $('#p2pMerchantSearch')?.value.trim() || ''
      };
      state.payment = state.filters.payment;
      $$('[data-p2p-payment]').forEach((button) => {
        const active = button.dataset.p2pPayment === state.payment;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      updateFilterBadge();
      setSheet(filterSheet, filterBackdrop, false);
      loadOffers();
    };

    $('#p2pFilterOpen')?.addEventListener('click', () => setSheet(filterSheet, filterBackdrop, true));
    $('#p2pFilterApply')?.addEventListener('click', applyFilters);
    $('#p2pFilterReset')?.addEventListener('click', () => {
      ['p2pFilterPayment', 'p2pMinAmount', 'p2pMaxAmount', 'p2pMerchantSearch'].forEach((id) => {
        const element = document.getElementById(id);
        if (element) element.value = id === 'p2pFilterPayment' ? 'all' : '';
      });
      state.filters = { payment: 'all', min: '', max: '', merchant: '' };
      state.payment = 'all';
      $$('[data-p2p-payment]').forEach((button) => {
        const active = button.dataset.p2pPayment === 'all';
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      updateFilterBadge();
      loadOffers();
    });

    // Order modal amount sync
    $('#p2pOrderFiatInput')?.addEventListener('input', (e) => {
      const price = Number(state.selectedOffer?.price) || 0;
      const fiatVal = Number(e.target.value);
      const assetInput = $('#p2pOrderAssetInput');
      if (assetInput && price > 0) {
        assetInput.value = fiatVal > 0 ? String(Number((fiatVal / price).toFixed(6))) : '';
      }
    });

    $('#p2pOrderAssetInput')?.addEventListener('input', (e) => {
      const price = Number(state.selectedOffer?.price) || 0;
      const assetVal = Number(e.target.value);
      const fiatInput = $('#p2pOrderFiatInput');
      if (fiatInput && price > 0) {
        fiatInput.value = assetVal > 0 ? String(Number((assetVal * price).toFixed(2))) : '';
      }
    });

    $('#p2pOrderSubmit')?.addEventListener('click', submitOrder);
    $('#p2pOrderClose')?.addEventListener('click', () => setSheet(orderModal, orderBackdrop, false));
    $('#p2pOrderCancel')?.addEventListener('click', () => setSheet(orderModal, orderBackdrop, false));
    orderBackdrop?.addEventListener('click', () => setSheet(orderModal, orderBackdrop, false));

    // Close currency & filter sheets
    $$('[data-p2p-close-sheet]').forEach((button) =>
      button.addEventListener('click', () => setSheet(currencySheet, currencyBackdrop, false)));
    $$('[data-p2p-close-filter]').forEach((button) =>
      button.addEventListener('click', () => setSheet(filterSheet, filterBackdrop, false)));
    currencyBackdrop?.addEventListener('click', () => setSheet(currencySheet, currencyBackdrop, false));
    filterBackdrop?.addEventListener('click', () => setSheet(filterSheet, filterBackdrop, false));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        setSheet(currencySheet, currencyBackdrop, false);
        setSheet(filterSheet, filterBackdrop, false);
        setSheet(orderModal, orderBackdrop, false);
      }
    });

    currencySearch?.addEventListener('input', () => renderCurrencies(currencySearch.value));

    // Express controls
    const expressPayInput = $('#p2pPayAmount');
    expressPayInput?.addEventListener('input', () => {
      state.expressAmount = expressPayInput.value.trim();
      state.expressQuote = null;
      syncExpressView();
      clearTimeout(quoteDebounce);
      quoteDebounce = setTimeout(() => fetchExpressQuote(), 250);
    });

    $$('[data-p2p-express-side]').forEach((button) => button.addEventListener('click', () => {
      state.expressSide = button.dataset.p2pExpressSide === 'sell' ? 'sell' : 'buy';
      $$('[data-p2p-express-side]').forEach((item) => {
        const active = item === button;
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      state.expressQuote = null;
      syncExpressView();
      if (Number(state.expressAmount) > 0) fetchExpressQuote();
    }));

    $('.p2p-express-submit')?.addEventListener('click', async () => {
      if (!state.expressQuote?.offerId || !(Number(state.expressAmount) > 0)) return;
      try {
        await apiRequest('/express/orders', {
          method: 'POST',
          body: JSON.stringify({
            offerId: state.expressQuote.offerId,
            side: state.expressSide,
            asset: state.asset,
            fiat: state.fiat,
            amount: Number(state.expressAmount)
          })
        });
        if (expressPayInput) expressPayInput.value = '';
        state.expressAmount = '';
        state.expressQuote = null;
        syncExpressView();
        await Promise.all([loadOffers(), loadOrders()]);
      } catch (err) {
        setStatusNote(err?.message || 'Express order could not be created', 'error');
      }
    });

    // Order filter tabs
    $$('[data-p2p-order-filter]').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.orderFilter = tab.dataset.p2pOrderFilter || 'active';
        $$('[data-p2p-order-filter]').forEach((t) => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        renderOrders();
      });
    });

    // Realtime WS + safe polling fallback
    const socket = window.BLOXIO_WS || window.socket || null;
    if (socket && typeof socket.on === 'function') {
      socket.on('p2p:offers:updated', () => loadOffers());
      socket.on('p2p:orders:updated', () => loadOrders());
    }

    const startPolling = () => {
      if (state.pollTimer) clearInterval(state.pollTimer);
      state.pollTimer = setInterval(() => {
        if (document.visibilityState === 'visible') {
          loadOffers();
          if (getAuthToken()) loadOrders();
        }
      }, 20000);
    };

    // Initial boot
    const initialFiat = currencies.find((c) => c.code === state.fiat);
    if (initialFiat) updateFiatFlag(initialFiat);
    const initialAsset = currencies.find((c) => c.type === 'crypto' && c.code === state.asset);
    if (initialAsset) updateTokenIcon(initialAsset);

    updateOffersTitle();
    syncExpressView();
    updateFilterBadge();
    loadOffers();
    loadOrders();
    startPolling();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
