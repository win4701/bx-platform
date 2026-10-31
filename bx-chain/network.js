
"use strict";

class ChainNetwork {
  static version = "4.2.0";

  static data = null;
  static peers = [];

  static loading = false;
  static peersLoading = false;

  static error = null;
  static peersError = null;

  static lastUpdated = null;
  static peersLastUpdated = null;

  static listeners = new Set();

  static requestSequence = 0;
  static peersRequestSequence = 0;

  static activeRequest = null;
  static activePeersRequest = null;

  static destroyed = false;

  // --------------------------------------------------
  // API
  // --------------------------------------------------

  static API() {
    if (
      typeof window !== "undefined" &&
      window.ChainAPI
    ) {
      return window.ChainAPI;
    }

    if (
      typeof globalThis !== "undefined" &&
      globalThis.ChainAPI
    ) {
      return globalThis.ChainAPI;
    }

    throw new Error("ChainAPI is not initialized");
  }

  // --------------------------------------------------
  // Utilities
  // --------------------------------------------------

  static isObject(value) {
    return (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value)
    );
  }

  static toNumber(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    const number = Number(value);

    return Number.isFinite(number)
      ? number
      : null;
  }

  static toNonNegativeNumber(value) {
    const number = this.toNumber(value);

    return (
      number !== null &&
      number >= 0
    )
      ? number
      : null;
  }

  static clone(value) {
    if (Array.isArray(value)) {
      return value.map((item) => this.clone(item));
    }

    if (this.isObject(value)) {
      const result = {};

      for (const key of Object.keys(value)) {
        result[key] = this.clone(value[key]);
      }

      return result;
    }

    return value;
  }

  static getErrorMessage(error) {
    return error && typeof error.message === "string"
      ? error.message
      : String(error || "Unknown error");
  }

  static unwrapNetwork(response) {
    if (!this.isObject(response)) {
      throw new TypeError("Invalid network response");
    }

    let source = response;

    for (let depth = 0; depth < 5; depth += 1) {
      if (this.isObject(source.network)) {
        source = source.network;
        continue;
      }

      if (this.isObject(source.data)) {
        source = source.data;
        continue;
      }

      break;
    }

    if (!this.isObject(source)) {
      throw new TypeError("Invalid network data");
    }

    return source;
  }

  // --------------------------------------------------
  // Events
  // --------------------------------------------------

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  static emit() {
    const state = this.getState();

    for (const listener of [...this.listeners]) {
      try {
        const result = listener(state);

        if (
          result &&
          typeof result.then === "function"
        ) {
          result.catch((error) => {
            this.error = error;
          });
        }
      } catch (error) {
        this.error = error;
      }
    }
  }

  // --------------------------------------------------
  // State
  // --------------------------------------------------

  static getState() {
    return {
      data: this.get(),
      peers: this.getPeers(),

      loading: this.loading,
      peersLoading: this.peersLoading,

      error: this.error
        ? this.getErrorMessage(this.error)
        : null,

      peersError: this.peersError
        ? this.getErrorMessage(this.peersError)
        : null,

      lastUpdated: this.lastUpdated,
      peersLastUpdated: this.peersLastUpdated
    };
  }

  // --------------------------------------------------
  // Peer normalization
  // --------------------------------------------------

  static normalizePeer(peer) {
    if (!this.isObject(peer)) {
      throw new TypeError("Invalid peer data");
    }

    let source = peer;

    if (this.isObject(source.peer)) {
      source = source.peer;
    } else if (this.isObject(source.data)) {
      source = source.data;
    }

    const connected =
      typeof source.connected === "boolean"
        ? source.connected
        : typeof source.isConnected === "boolean"
          ? source.isConnected
          : null;

    return {
      ...this.clone(source),

      id:
        source.id ??
        source.peerId ??
        source.peer_id ??
        source.nodeId ??
        null,

      address:
        source.address ??
        source.multiaddr ??
        source.endpoint ??
        source.url ??
        null,

      host: source.host ?? null,

      port: this.toNonNegativeNumber(source.port),

      status: source.status ?? "unknown",

      connected,

      latency: this.toNonNegativeNumber(
        source.latency ?? source.latencyMs
      ),

      version:
        source.version ??
        source.nodeVersion ??
        null,

      lastSeen:
        source.lastSeen ??
        source.last_seen ??
        null
    };
  }

  // --------------------------------------------------
  // Network normalization
  // --------------------------------------------------

  static normalize(response) {
    const source = this.unwrapNetwork(response);

    const peerList = Array.isArray(source.peers)
      ? source.peers
      : Array.isArray(source.nodes)
        ? source.nodes
        : [];

    const peers = peerList.map((peer) =>
      this.normalizePeer(peer)
    );

    return {
      ...this.clone(source),

      status: source.status ?? "unknown",

      networkId:
        source.networkId ??
        source.network_id ??
        null,

      networkName:
        source.networkName ??
        source.name ??
        null,

      peerCount: this.toNonNegativeNumber(
        source.peerCount ??
        source.peersCount ??
        source.totalPeers
      ) ?? peers.length,

      connectedPeers: this.toNonNegativeNumber(
        source.connectedPeers ??
        source.connected_peers
      ),

      inboundPeers: this.toNonNegativeNumber(
        source.inboundPeers ??
        source.inbound_peers
      ),

      outboundPeers: this.toNonNegativeNumber(
        source.outboundPeers ??
        source.outbound_peers
      ),

      protocolVersion:
        source.protocolVersion ??
        source.protocol_version ??
        null,

      peers
    };
  }

  // --------------------------------------------------
  // Network loading
  // --------------------------------------------------

  static async load(options = {}) {
    if (!this.isObject(options)) {
      throw new TypeError("Load options must be an object");
    }

    if (this.destroyed) {
      this.destroyed = false;
    }

    const force = options.force === true;

    if (this.activeRequest && !force) {
      return this.activeRequest.promise;
    }

    const sequence = ++this.requestSequence;

    const apiOptions = { ...options };
    delete apiOptions.force;

    const request = {
      sequence,
      promise: null
    };

    this.loading = true;
    this.error = null;
    this.emit();

    request.promise = this.loadInternal(
      apiOptions,
      sequence
    );

    this.activeRequest = request;

    try {
      return await request.promise;
    } finally {
      if (this.activeRequest === request) {
        this.activeRequest = null;
        this.loading = false;
        this.emit();
      }
    }
  }

  static async loadInternal(options, sequence) {
    try {
      const api = this.API();

      if (typeof api.getNetwork !== "function") {
        throw new Error(
          "ChainAPI must implement getNetwork()"
        );
      }

      const response = await api.getNetwork(options);

      if (
        sequence !== this.requestSequence ||
        this.destroyed
      ) {
        throw new Error("Network request was superseded");
      }

      const normalized = this.normalize(response);

      this.data = normalized;
      this.peers = this.clone(normalized.peers);

      this.lastUpdated = new Date().toISOString();
      this.peersLastUpdated = this.lastUpdated;

      this.error = null;
      this.peersError = null;

      this.emit();

      return this.get();
    } catch (error) {
      if (sequence === this.requestSequence) {
        this.error = error;
        this.emit();
      }

      throw error;
    }
  }

  static async refresh(options = {}) {
    return this.load({
      ...options,
      force: true
    });
  }

  // --------------------------------------------------
  // Peer extraction
  // --------------------------------------------------

  static extractPeers(response) {
    let source = response;

    for (let depth = 0; depth < 5; depth += 1) {
      if (Array.isArray(source)) {
        return source.map((peer) =>
          this.normalizePeer(peer)
        );
      }

      if (!this.isObject(source)) {
        return [];
      }

      if (Array.isArray(source.peers)) {
        return source.peers.map((peer) =>
          this.normalizePeer(peer)
        );
      }

      if (Array.isArray(source.nodes)) {
        return source.nodes.map((peer) =>
          this.normalizePeer(peer)
        );
      }

      if (Array.isArray(source.data)) {
        return source.data.map((peer) =>
          this.normalizePeer(peer)
        );
      }

      if (this.isObject(source.data)) {
        source = source.data;
        continue;
      }

      break;
    }

    return [];
  }

  // --------------------------------------------------
  // Load peers
  // --------------------------------------------------

  static async loadPeers(options = {}) {
    if (!this.isObject(options)) {
      throw new TypeError("Peer options must be an object");
    }

    if (this.destroyed) {
      this.destroyed = false;
    }

    const force = options.force === true;

    if (this.activePeersRequest && !force) {
      return this.activePeersRequest.promise;
    }

    const sequence = ++this.peersRequestSequence;

    const apiOptions = { ...options };
    delete apiOptions.force;

    const request = {
      sequence,
      promise: null
    };

    this.peersLoading = true;
    this.peersError = null;
    this.emit();

    request.promise = this.loadPeersInternal(
      apiOptions,
      sequence
    );

    this.activePeersRequest = request;

    try {
      return await request.promise;
    } finally {
      if (this.activePeersRequest === request) {
        this.activePeersRequest = null;
        this.peersLoading = false;
        this.emit();
      }
    }
  }

  static async loadPeersInternal(options, sequence) {
    try {
      const api = this.API();

      let peers;

      if (typeof api.getPeers === "function") {
        const response = await api.getPeers(options);
        peers = this.extractPeers(response);
      } else {
        if (this.data?.peers) {
          return this.getPeers();
        }

        const response = await api.getNetwork(options);

        if (
          sequence !== this.peersRequestSequence ||
          this.destroyed
        ) {
          throw new Error("Peer request was superseded");
        }

        const normalized = this.normalize(response);

        peers = normalized.peers;
        this.data = normalized;
        this.lastUpdated = new Date().toISOString();
      }

      if (
        sequence !== this.peersRequestSequence ||
        this.destroyed
      ) {
        throw new Error("Peer request was superseded");
      }

      this.peers = this.clone(peers);
      this.peersLastUpdated = new Date().toISOString();
      this.peersError = null;

      // Update peer details in network data without changing
      // unrelated network metadata.
      if (this.data) {
        this.data = {
          ...this.data,
          peers: this.clone(peers),
          peerCount: this.data.peerCount ?? peers.length
        };
      }

      this.emit();

      return this.getPeers();
    } catch (error) {
      if (sequence === this.peersRequestSequence) {
        this.peersError = error;
        this.emit();
      }

      throw error;
    }
  }

  static async refreshPeers(options = {}) {
    return this.loadPeers({
      ...options,
      force: true
    });
  }

  // --------------------------------------------------
  // Network accessors
  // --------------------------------------------------

  static get() {
    return this.data
      ? this.clone(this.data)
      : null;
  }

  static getPeers() {
    return this.clone(this.peers);
  }

  static getPeer(identifier) {
    if (
      identifier === undefined ||
      identifier === null
    ) {
      return null;
    }

    const key = String(identifier);

    const peer = this.peers.find(
      (item) =>
        String(item.id ?? "") === key ||
        String(item.address ?? "") === key
    );

    return peer
      ? this.clone(peer)
      : null;
  }

  // --------------------------------------------------
  // Peer filters
  // --------------------------------------------------

  static isPeerConnected(peer) {
    if (!peer) {
      return false;
    }

    if (typeof peer.connected === "boolean") {
      return peer.connected;
    }

    return [
      "connected",
      "online",
      "active"
    ].includes(
      String(peer.status).toLowerCase()
    );
  }

  static getConnectedPeers() {
    return this.getPeers().filter((peer) =>
      this.isPeerConnected(peer)
    );
  }

  static getDisconnectedPeers() {
    return this.getPeers().filter((peer) =>
      !this.isPeerConnected(peer)
    );
  }

  static getPeerCount() {
    return this.data?.peerCount ?? this.peers.length;
  }

  static getConnectedPeerCount() {
    if (this.data?.connectedPeers !== null &&
        this.data?.connectedPeers !== undefined) {
      return this.data.connectedPeers;
    }

    return this.getConnectedPeers().length;
  }

  // --------------------------------------------------
  // Network status
  // --------------------------------------------------

  static getStatus() {
    return this.data?.status ?? "unknown";
  }

  static isOnline() {
    return [
      "online",
      "connected",
      "active",
      "healthy"
    ].includes(
      String(this.getStatus()).toLowerCase()
    );
  }

  static getLastUpdated() {
    return this.lastUpdated;
  }

  static getPeersLastUpdated() {
    return this.peersLastUpdated;
  }

  static getError() {
    return this.error;
  }

  static getPeersError() {
    return this.peersError;
  }

  static isLoading() {
    return this.loading;
  }

  static arePeersLoading() {
    return this.peersLoading;
  }

  // --------------------------------------------------
  // Cache management
  // --------------------------------------------------

  static reset() {
    ++this.requestSequence;
    ++this.peersRequestSequence;

    this.activeRequest = null;
    this.activePeersRequest = null;

    this.loading = false;
    this.peersLoading = false;

    this.data = null;
    this.peers = [];

    this.error = null;
    this.peersError = null;

    this.lastUpdated = null;
    this.peersLastUpdated = null;

    this.emit();

    return true;
  }

  static destroy(options = {}) {
    this.reset();

    this.destroyed = true;

    if (options.preserveListeners !== true) {
      this.listeners.clear();
    }

    return true;
  }

  static getInfo() {
    return {
      version: this.version,

      hasData: this.data !== null,

      peerCount: this.peers.length,
      connectedPeerCount: this.getConnectedPeers().length,

      loading: this.loading,
      peersLoading: this.peersLoading,

      hasError: Boolean(this.error),
      hasPeersError: Boolean(this.peersError),

      lastUpdated: this.lastUpdated,
      peersLastUpdated: this.peersLastUpdated,

      activeRequest: Boolean(this.activeRequest),
      activePeersRequest: Boolean(this.activePeersRequest),

      listeners: this.listeners.size,
      destroyed: this.destroyed
    };
  }
}

// Browser global.
if (typeof window !== "undefined") {
  window.ChainNetwork = ChainNetwork;
}

// CommonJS.
if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainNetwork;
}
