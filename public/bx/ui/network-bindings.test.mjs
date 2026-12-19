import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCoinNetworkDataset,
  getMarketBoundRows,
  renderWalletBadges
} from './network-bindings.js';

test('getMarketBoundRows returns all 76 coins with 5 BXS-bound assets', () => {
  const rows = getMarketBoundRows();
  assert.equal(rows.length, 76);

  const boundSymbols = rows.filter((r) => r.networkBound).map((r) => r.symbol);
  assert.deepEqual(boundSymbols, ['BX', 'EUBX', 'VY', 'STR', 'XBC']);

  const bx = rows.find((r) => r.symbol === 'BX');
  assert.equal(bx.chainId, 1001);
  assert.equal(bx.decimals, 12);
  assert.equal(bx.addressPrefix, 'bx');
});

test('applyCoinNetworkDataset populates dataset attributes correctly', () => {
  const el = { dataset: {} };
  const meta = applyCoinNetworkDataset(el, 'EUBX');

  assert.ok(meta);
  assert.equal(el.dataset.chainId, '1001');
  assert.equal(el.dataset.decimals, '12');
  assert.equal(el.dataset.networkBound, 'true');
  assert.equal(el.dataset.addressPrefix, 'xb');

  const externalEl = { dataset: {} };
  applyCoinNetworkDataset(externalEl, 'USDT');
  assert.equal(externalEl.dataset.chainId, '1001');
  assert.equal(externalEl.dataset.networkBound, 'false');
});

test('renderWalletBadges creates asset badge elements for requested symbols', () => {
  const createEl = (tag) => ({
    tag,
    className: '',
    textContent: '',
    dataset: {},
    children: [],
    append(...nodes) {
      this.children.push(...nodes);
    },
    appendChild(node) {
      this.children.push(node);
    }
  });

  const container = {
    children: [],
    ownerDocument: { createElement: createEl },
    replaceChildren() {
      this.children = [];
    },
    appendChild(node) {
      this.children.push(node);
    }
  };

  renderWalletBadges(container, ['BX', 'VY']);
  assert.equal(container.children.length, 2);
  assert.equal(container.children[0].dataset.addressPrefix, 'bx');
  assert.match(container.children[0].children[1].textContent, /BXS #1001/);
  assert.equal(container.children[1].children[0].textContent, 'VY');
});
