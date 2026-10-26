tests/monitoring.test.js

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const monitoringSource = fs.readFileSync(
path.join(__dirname, '../modules/monitoring/monitoring.js'),
'utf8'
);

function createDeferred() {
let resolve;
let reject;

const promise = new Promise((res, rej) => {
resolve = res;
reject = rej;
});

return { promise, resolve, reject };
}

function createContainer() {
const listeners = {};

return {
innerHTML: '',
dataset: {},

addEventListener(eventName, callback) {
  listeners[eventName] = callback;
},

dispatch(eventName, event) {
  if (listeners[eventName]) {
    listeners[eventName](event);
  }
},

contains() {
  return true;
}

};
}

function createEnvironment(options = {}) {
const requests = [];
const intervals = new Map();
const clearedIntervals = [];
const errors = [];

let nextIntervalId = 1;

const api = {
get(pathname, config = {}) {
const deferred = options.request
? options.request(pathname, config)
: Promise.resolve({
data: {
overview: {
networkStatus: 'healthy',
onlineNodes: 3,
activeValidators: 2,
averageLatency: 25,
networkUptime: 99.9,
blockHeight: 1200
},
nodes: [],
services: [],
alerts: []
}
});

  requests.push({
    path: pathname,
    signal: config.signal,
    promise: deferred
  });

  return deferred;
}

};

const BXAdmin = {
api,
errorHandler: {
handle(error, context) {
errors.push({ error, context });
}
}
};

const document = {
hidden: false
};

const context = {
BXAdmin,
document,
AbortController,
console,
Date,
Map,
Promise,
Set,
String,
Number,
Object,
Array,
Math,
JSON,
Error,
TypeError,

setInterval(callback, delay) {
  const id = nextIntervalId++;
  intervals.set(id, { callback, delay });
  return id;
},

clearInterval(id) {
  clearedIntervals.push(id);
  intervals.delete(id);
}

};

context.window = context;

vm.runInNewContext(monitoringSource, context, {
filename: 'monitoring.js'
});

return {
monitoring: BXAdmin.monitoring,
BXAdmin,
document,
requests,
intervals,
clearedIntervals,
errors
};
}

function samplePayload(overrides = {}) {
return {
overview: {
networkStatus: 'healthy',
onlineNodes: 2,
activeValidators: 1,
averageLatency: 42.5,
networkUptime: 99.95,
blockHeight: 1500
},

nodes: [
  {
    id: 'node-1',
    name: 'Validator Node',
    network: 'BXS Mainnet',
    status: 'online',
    blockHeight: 1500,
    latency: 20,
    uptime: 99.9,
    lastSeen: '2026-01-01T10:00:00.000Z'
  }
],

services: [
  {
    id: 'api-service',
    name: 'API Service',
    status: 'operational',
    responseTime: 35,
    lastChecked: '2026-01-01T10:00:00.000Z'
  }
],

alerts: [
  {
    id: 'alert-1',
    title: 'High latency',
    description: 'Latency is above the expected threshold.',
    severity: 'warning',
    status: 'acknowledged',
    source: 'Network Monitor',
    createdAt: '2026-01-01T10:00:00.000Z'
  }
],

...overrides

};
}

test('monitoring module is initialized', () => {
const env = createEnvironment();

assert.equal(typeof env.monitoring.render, 'function');
assert.equal(typeof env.monitoring.load, 'function');
assert.equal(typeof env.monitoring.startAutoRefresh, 'function');
assert.equal(typeof env.monitoring.stopAutoRefresh, 'function');
assert.equal(typeof env.monitoring.getState, 'function');
assert.equal(typeof env.monitoring.destroy, 'function');
});

test('load requests the monitoring overview endpoint', async () => {
const env = createEnvironment();

await env.monitoring.load();

assert.equal(env.requests.length, 1);
assert.equal(
env.requests[0].path,
'/admin/monitoring/overview'
);
});

test('load stores overview, nodes, services and alerts', async () => {
const payload = samplePayload();
const env = createEnvironment({
request: () => Promise.resolve({ data: payload })
});

await env.monitoring.load();

const state = env.monitoring.getState();

assert.equal(state.overview.onlineNodes, 2);
assert.equal(state.overview.blockHeight, 1500);

assert.equal(state.nodes.length, 1);
assert.equal(state.nodes[0].name, 'Validator Node');
assert.equal(state.nodes[0].network, 'BXS Mainnet');

assert.equal(state.services.length, 1);
assert.equal(state.services[0].name, 'API Service');

assert.equal(state.alerts.length, 1);
assert.equal(state.alerts[0].title, 'High latency');

assert.equal(state.isLoading, false);
assert.equal(state.error, null);
assert.ok(state.lastUpdated);
});

test('load accepts a response without a data wrapper', async () => {
const env = createEnvironment({
request: () => Promise.resolve(samplePayload())
});

await env.monitoring.load();

const state = env.monitoring.getState();

assert.equal(state.overview.onlineNodes, 2);
assert.equal(state.nodes.length, 1);
});

test('load normalizes alternate API field names', async () => {
const env = createEnvironment({
request: () => Promise.resolve({
data: {
overview: {},
nodes: [
{
nodeId: 'node-2',
hostname: 'Node Two',
chain: 'Testnet',
block_height: 200,
last_seen: '2026-01-01T10:00:00.000Z'
}
],
services: [
{
name: 'Worker',
response_time: 12,
last_checked: '2026-01-01T10:00:00.000Z'
}
],
alerts: [
{
id: 'alert-2',
message: 'Worker warning',
created_at: '2026-01-01T10:00:00.000Z'
}
]
}
})
});

await env.monitoring.load();

const state = env.monitoring.getState();

assert.equal(state.nodes[0].id, 'node-2');
assert.equal(state.nodes[0].name, 'Node Two');
assert.equal(state.nodes[0].network, 'Testnet');
assert.equal(state.nodes[0].blockHeight, 200);

assert.equal(state.services[0].responseTime, 12);
assert.equal(state.alerts[0].title, 'Worker warning');
});

test('unknown statuses are normalized to unknown', async () => {
const env = createEnvironment({
request: () => Promise.resolve({
data: {
overview: {
networkStatus: 'unexpected-status'
},
nodes: [
{ id: 'node-1', status: 'unexpected-status' }
],
services: [
{ id: 'service-1', status: 'unexpected-status' }
],
alerts: [
{
id: 'alert-1',
severity: 'unexpected-status',
status: 'unexpected-status'
}
]
}
})
});

await env.monitoring.load();

const state = env.monitoring.getState();

assert.equal(state.nodes[0].status, 'unknown');
assert.equal(state.services[0].status, 'unknown');
assert.equal(state.alerts[0].severity, 'unknown');
assert.equal(state.alerts[0].status, 'unknown');
});

test('load handles API errors and reports them to the error handler', async () => {
const env = createEnvironment({
request: () => Promise.reject(new Error('Monitoring API failed'))
});

await env.monitoring.load();

const state = env.monitoring.getState();

assert.equal(state.error, 'Monitoring API failed');
assert.equal(state.isLoading, false);
assert.equal(env.errors.length, 1);
assert.equal(env.errors[0].context.module, 'monitoring');
assert.equal(
env.errors[0].context.action,
'loadMonitoring'
);
});

test('load handles an unavailable API client', async () => {
const env = createEnvironment();

env.BXAdmin.api = null;

await env.monitoring.load();

const state = env.monitoring.getState();

assert.equal(
state.error,
'BXAdmin API client is not available.'
);
assert.equal(state.isLoading, false);
assert.equal(env.errors.length, 1);
});

test('load ignores AbortError without reporting it as an application error', async () => {
const abortError = new Error('Request aborted');
abortError.name = 'AbortError';

const env = createEnvironment({
request: () => Promise.reject(abortError)
});

await env.monitoring.load();

const state = env.monitoring.getState();

assert.equal(state.error, null);
assert.equal(state.isLoading, false);
assert.equal(env.errors.length, 0);
});

test('a new load aborts the previous request', async () => {
const firstRequest = createDeferred();
const secondRequest = createDeferred();

let requestCount = 0;

const env = createEnvironment({
request: () => {
requestCount++;

  return requestCount === 1
    ? firstRequest.promise
    : secondRequest.promise;
}

});

const firstLoad = env.monitoring.load();
const firstSignal = env.requests[0].signal;

const secondLoad = env.monitoring.load();

assert.equal(firstSignal.aborted, true);

secondRequest.resolve({
data: {
overview: { onlineNodes: 9 },
nodes: [],
services: [],
alerts: []
}
});

await secondLoad;

firstRequest.resolve({
data: {
overview: { onlineNodes: 1 },
nodes: [],
services: [],
alerts: []
}
});

await firstLoad;

assert.equal(
env.monitoring.getState().overview.onlineNodes,
9
);
});

test('render displays the monitoring sections', () => {
const env = createEnvironment();
const container = createContainer();

env.monitoring.render({ container });

assert.match(container.innerHTML, /Network Monitoring/);
assert.match(container.innerHTML, /Network Overview/);
assert.match(container.innerHTML, /Network Nodes/);
assert.match(container.innerHTML, /System Services/);
assert.match(container.innerHTML, /System Alerts/);
});

test('render displays loaded monitoring data', async () => {
const env = createEnvironment({
request: () => Promise.resolve({
data: samplePayload()
})
});

const container = createContainer();

env.monitoring.render({ container });

await Promise.resolve();
await Promise.resolve();

assert.match(container.innerHTML, /Validator Node/);
assert.match(container.innerHTML, /BXS Mainnet/);
assert.match(container.innerHTML, /API Service/);
assert.match(container.innerHTML, /High latency/);
});

test('render escapes HTML in API-provided text', async () => {
const env = createEnvironment({
request: () => Promise.resolve({
data: {
overview: {},
nodes: [
{
id: 'node-1',
name: '<script>alert(1)</script>',
status: 'online'
}
],
services: [],
alerts: [
{
id: 'alert-1',
title: '<img src=x onerror=alert(1)>',
description: '<script>bad()</script>',
severity: 'warning',
status: 'unknown'
}
]
}
})
});

const container = createContainer();

env.monitoring.render({ container });

await Promise.resolve();
await Promise.resolve();

assert.doesNotMatch(container.innerHTML, /<script>/);
assert.doesNotMatch(container.innerHTML, /<img src=x/);

assert.match(
container.innerHTML,
/<script>alert(1)</script>/
);
});

test('render binds click events only once per container', () => {
const env = createEnvironment();
const container = createContainer();

let listenerCount = 0;
const originalAddEventListener =
container.addEventListener.bind(container);

container.addEventListener = (eventName, callback) => {
listenerCount++;
originalAddEventListener(eventName, callback);
};

env.monitoring.render({ container });
env.monitoring.render({ container });

assert.equal(listenerCount, 1);
});

test('refresh button triggers a new monitoring request', async () => {
const env = createEnvironment();
const container = createContainer();

env.monitoring.render({ container });

await Promise.resolve();
await Promise.resolve();

const initialRequestCount = env.requests.length;

const button = {
dataset: { action: 'refresh' }
};

container.dispatch('click', {
target: {
closest(selector) {
assert.equal(selector, '[data-action]');
return button;
}
}
});

assert.equal(env.requests.length, initialRequestCount + 1);
});

test('auto refresh uses the configured 30-second interval', () => {
const env = createEnvironment();
const container = createContainer();

env.monitoring.render({ container });

const timers = Array.from(env.intervals.values());

assert.equal(timers.length, 1);
assert.equal(timers[0].delay, 30000);
});

test('startAutoRefresh replaces an existing timer', () => {
const env = createEnvironment();
const container = createContainer();

env.monitoring.render({ container });

const firstTimerId = Array.from(env.intervals.keys())[0];

env.monitoring.startAutoRefresh();

assert.equal(env.clearedIntervals.includes(firstTimerId), true);
assert.equal(env.intervals.size, 1);
});

test('stopAutoRefresh clears the active timer', () => {
const env = createEnvironment();
const container = createContainer();

env.monitoring.render({ container });

const timerId = Array.from(env.intervals.keys())[0];

env.monitoring.stopAutoRefresh();

assert.equal(env.intervals.size, 0);
assert.equal(env.clearedIntervals.includes(timerId), true);
});

test('auto refresh does not load data when the document is hidden', async () => {
const env = createEnvironment();
const container = createContainer();

env.monitoring.render({ container });

await Promise.resolve();
await Promise.resolve();

const initialRequestCount = env.requests.length;
const timer = Array.from(env.intervals.values())[0];

env.document.hidden = true;
timer.callback();

assert.equal(env.requests.length, initialRequestCount);
});

test('auto refresh does not start another load while loading', async () => {
const pendingRequest = createDeferred();

const env = createEnvironment({
request: () => pendingRequest.promise
});

const container = createContainer();

env.monitoring.render({ container });

const timer = Array.from(env.intervals.values())[0];

timer.callback();

assert.equal(env.requests.length, 1);

pendingRequest.resolve({
data: samplePayload()
});

await Promise.resolve();
await Promise.resolve();
});

test('destroy stops auto refresh and aborts the active request', () => {
const pendingRequest = createDeferred();

const env = createEnvironment({
request: () => pendingRequest.promise
});

const container = createContainer();

env.monitoring.render({ container });

const signal = env.requests[0].signal;
const timerId = Array.from(env.intervals.keys())[0];

env.monitoring.destroy();

assert.equal(signal.aborted, true);
assert.equal(env.intervals.size, 0);
assert.equal(env.clearedIntervals.includes(timerId), true);

const state = env.monitoring.getState();

assert.equal(state.overview, null);
assert.equal(state.nodes.length, 0);
assert.equal(state.services.length, 0);
assert.equal(state.alerts.length, 0);
assert.equal(state.isLoading, false);
});

test('destroy prevents a pending request from updating state', async () => {
const pendingRequest = createDeferred();

const env = createEnvironment({
request: () => pendingRequest.promise
});

const container = createContainer();

env.monitoring.render({ container });

env.monitoring.destroy();

pendingRequest.resolve({
data: {
overview: { onlineNodes: 99 },
nodes: [],
services: [],
alerts: []
}
});

await Promise.resolve();
await Promise.resolve();

assert.equal(env.monitoring.getState().overview, null);
});

test('getState returns copies of the main collections', async () => {
const env = createEnvironment({
request: () => Promise.resolve({
data: samplePayload()
})
});

await env.monitoring.load();

const firstState = env.monitoring.getState();

firstState.nodes.push({ id: 'fake-node' });
firstState.services.push({ id: 'fake-service' });
firstState.alerts.push({ id: 'fake-alert' });

const secondState = env.monitoring.getState();

assert.equal(secondState.nodes.length, 1);
assert.equal(secondState.services.length, 1);
assert.equal(secondState.alerts.length, 1);
});
