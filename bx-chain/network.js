
"use strict";

class ChainNetwork {
  static data = null;
  static peers = [];
  static loading = false;
  static error = null;
  static lastUpdated = null;
  static listeners = new Set();

  static API() {
    if (typeof window !== "undefined" && window.ChainAPI) {
      return window.ChainAPI;
    }

    if (typeof globalThis !== "undefined" && globalThis.ChainAPI) {
      return globalThis.ChainAPI;
    }

    throw new Error("ChainAPI is not initialized");
  }

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  static emit() {
    const state = this.getState();

    for (const listener of this.listeners) {
      try {
        listener(state);
      } catch (error) {
        console.error("[ChainNetwork] Listener error:", error);
      }
    }
  }

  static getState() {
    return {
      data: this.data,
      peers: [...this.peers],
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated
    };
  }

  static toNumber(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  static normalizePeer(peer) {
    if (!peer || typeof peer !== "object") {
      throw new TypeError("Invalid peer data");
    }

    const source = peer.peer ?? peer.data ?? peer;

    return {
      ...source,
      id: source.id ?? source.peerId ?? source.peer_id ?? source.nodeId ?? null,
      address:
        source.address ??
        source.multiaddr ??
        source.endpoint ??
        source.url ??
        null,
      host: source.host ?? null,
      port: this.toNumber(source.port),
      status: source.status ?? "unknown",
      connected:
        typeof source.connected === "boolean"
          ? source.connected
          : typeof source.isConnected === "boolean"
            ? source.isConnected
            : null,
      latency: this.toNumber(source.latency ?? source.latencyMs),
      version: source.version ?? source.nodeVersion ?? null,
      lastSeen: source.lastSeen ?? source.last_seen ?? null
    };
  }

  static normalize(response) {
    if (!response || typeof response !== "object") {
      throw new TypeError("Invalid network response");
    }

    const source = response.network ?? response.data ?? response;

    const peerList = Array.isArray(source.peers)
      ? source.peers
      : Array.isArray(source.nodes)
        ? source.nodes
        : [];

    return {
      ...source,
      status: source.status ?? "unknown",
      networkId: source.networkId ?? source.network_id ?? null,
      networkName: source.networkName ?? source.name ?? null,
      peerCount: this.toNumber(
        source.peerCount ?? source.peersCount ?? source.totalPeers
      ),
      connectedPeers: this.toNumber(
        source.connectedPeers ?? source.connected_peers
      ),
      inboundPeers: this.toNumber(
        source.inboundPeers ?? source.inbound_peers
      ),
      outboundPeers: this.toNumber(
        source.outboundPeers ?? source.outbound_peers
      ),
      protocolVersion: source.protocolVersion ?? source.protocol_version ?? null,
      peers: peerList.map((peer) => this.normalizePeer(peer))
    };
  }

  static async load(options = {}) {
    if (this.loading && !options.force) {
      return this.data;
    }

    this.loading = true;
    this.error = null;
    this.emit();

    try {
      const api = this.API();

      if (typeof api.getNetwork !== "function") {
        throw new Error("ChainAPI must implement getNetwork()");
      }

      const response = await api.getNetwork(options);
      this.data = this.normalize(response);
      this.peers = [...this.data.peers];
      this.lastUpdated = new Date().toISOString();

      return this.data;
    } catch (error) {
      this.error = error;
      throw error;
    } finally {
      this.loading = false;
      this.emit();
    }
  }

  static async refresh(options = {}) {
    return this.load({ ...options, force: true });
  }

  static async loadPeers(options = {}) {
    const api = this.API();

    if (typeof api.getPeers === "function") {
      const response = await api.getPeers(options);
      this.peers = this.extractPeers(response);
      this.emit();
      return [...this.peers];
    }

    if (this.data?.peers) {
      return [...this.peers];
    }

    await this.load(options);
    return [...this.peers];
  }

  static extractPeers(response) {
    const list = Array.isArray(response)
      ? response
      : response && typeof response === "object"
        ? response.peers ?? response.nodes ?? response.data ?? []
        : [];

    if (!Array.isArray(list)) {
      return [];
    }

    return list.map((peer) => this.normalizePeer(peer));
  }

  static get() {
    return this.data;
  }

  static getPeers() {
    return [...this.peers];
  }

  static getPeer(identifier) {
    if (identifier === undefined || identifier === null) {
      return null;
    }

    const key = String(identifier);

    return (
      this.peers.find(
        (peer) =>
          String(peer.id ?? "") === key ||
          String(peer.address ?? "") === key
      ) ?? null
    );
  }

  static getConnectedPeers() {
    return this.peers.filter((peer) => {
      if (peer.connected !== null) {
        return peer.connected;
      }

      return ["connected", "online", "active"].includes(
        String(peer.status).toLowerCase()
      );
    });
  }

  static getPeerCount() {
    return this.data?.peerCount ?? this.peers.length;
  }

  static getConnectedPeerCount() {
    return this.data?.connectedPeers ?? this.getConnectedPeers().length;
  }

  static getStatus() {
    return this.data?.status ?? "unknown";
  }

  static isOnline() {
    return ["online", "connected", "active", "healthy"].includes(
      String(this.getStatus()).toLowerCase()
    );
  }

  static getLastUpdated() {
    return this.lastUpdated;
  }

  static getError() {
    return this.error;
  }

  static isLoading() {
    return this.loading;
  }

  static reset() {
    this.data = null;
    this.peers = [];
    this.error = null;
    this.lastUpdated = null;
    this.emit();
  }
}

if (typeof window !== "undefined") {
  window.ChainNetwork = ChainNetwork;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainNetwork;
}
