import { createCdpHandler } from './cdp.js';

const PING_INTERVAL_MS = 30_000;
const RECONNECT_DELAYS_MS = [1_000, 2_000, 4_000, 8_000, 16_000];
const TERMINAL_CLOSE_REASONS = new Set(['closed by leader', 'preview revoked']);

class SocketController {
  pingInterval = null;
  reconnectTimer = null;
  reconnectAttempt = 0;
  terminal = false;
  suspended = false;
  resumePending = false;
  pingOnOpen = false;

  constructor({ ws, createWebSocket, onFrame }) {
    this.ws = ws;
    this.createWebSocket = createWebSocket;
    this.onFrame = onFrame;
  }

  send(data) {
    if (!this.socketIsOpen()) return false;
    try {
      this.ws.send(data);
      return true;
    } catch {
      return false;
    }
  }

  start() {
    this.wireSocket(this.ws);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('pagehide', this.onPageHide);
    window.addEventListener('pageshow', this.onPageShow);
    if (this.socketIsOpen()) this.startKeepalive();
    else if (this.ws.readyState === WebSocket.CLOSED) this.scheduleReconnect();
  }

  socketIsOpen() {
    return this.ws.readyState === undefined || this.ws.readyState === WebSocket.OPEN;
  }

  clearPingInterval() {
    if (this.pingInterval === null) return;
    clearInterval(this.pingInterval);
    this.pingInterval = null;
  }

  sendPing = () => {
    this.send('ping');
  };

  startKeepalive() {
    this.clearPingInterval();
    this.pingInterval = setInterval(this.sendPing, PING_INTERVAL_MS);
  }

  clearReconnectTimer() {
    if (this.reconnectTimer === null) return;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  connectReplacement() {
    if (this.terminal || this.suspended) return;
    try {
      this.ws = this.createWebSocket();
      this.wireSocket(this.ws);
      if (this.socketIsOpen()) this.handleSocketOpen(this.ws);
      else if (this.ws.readyState === WebSocket.CLOSED) this.scheduleReconnect();
    } catch (err) {
      console.error('[preview-bridge] WebSocket reconnect failed:', err);
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    if (this.terminal || this.suspended || this.reconnectTimer !== null) return;
    const delay =
      RECONNECT_DELAYS_MS[Math.min(this.reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)];
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connectReplacement();
    }, delay);
  }

  onSocketMessage = async (event) => {
    if (event.currentTarget != null && event.currentTarget !== this.ws) return;
    if (event.data === 'pong') {
      this.reconnectAttempt = 0;
      return;
    }
    try {
      const frame = JSON.parse(event.data);
      if (frame.t === 'cdp.req') {
        this.reconnectAttempt = 0;
        await this.onFrame(frame);
      }
    } catch (err) {
      console.error('[preview-bridge] message handler failed:', err);
    }
  };

  onSocketOpen = (event) => {
    if (event?.currentTarget != null && event.currentTarget !== this.ws) return;
    this.handleSocketOpen(this.ws);
  };

  handleSocketOpen(socket) {
    if (socket !== this.ws || this.terminal || this.suspended) return;
    if (this.pingOnOpen) {
      this.pingOnOpen = false;
      this.sendPing();
    }
    this.startKeepalive();
  }

  onSocketClose = (event) => {
    const socket = event?.currentTarget ?? this.ws;
    this.unwireSocket(socket);
    if (socket !== this.ws) return;
    this.clearPingInterval();
    if (event?.code === 1000 && TERMINAL_CLOSE_REASONS.has(event.reason)) {
      this.latchTerminalState();
      return;
    }
    this.scheduleReconnect();
  };

  latchTerminalState() {
    this.terminal = true;
    this.suspended = true;
    this.resumePending = false;
    this.pingOnOpen = false;
    this.clearReconnectTimer();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('pageshow', this.onPageShow);
  }

  onSocketError = (event) => {
    if (event.currentTarget == null || event.currentTarget === this.ws) {
      console.error('[preview-bridge] WebSocket error:', event);
    }
  };

  wireSocket(socket) {
    socket.addEventListener('message', this.onSocketMessage);
    socket.addEventListener('open', this.onSocketOpen);
    socket.addEventListener('close', this.onSocketClose);
    socket.addEventListener('error', this.onSocketError);
  }

  unwireSocket(socket) {
    socket.removeEventListener('message', this.onSocketMessage);
    socket.removeEventListener('open', this.onSocketOpen);
    socket.removeEventListener('close', this.onSocketClose);
    socket.removeEventListener('error', this.onSocketError);
  }

  onVisibilityChange = () => {
    if (this.terminal) return;
    if (document.visibilityState !== 'visible') {
      this.resumePending = true;
      this.sendPing();
      return;
    }
    this.resume();
  };

  onPageShow = () => {
    this.resume();
  };

  resume() {
    if (this.terminal || !this.resumePending) return;
    this.resumePending = false;
    this.suspended = false;
    this.clearReconnectTimer();
    if (this.socketIsOpen()) {
      this.sendPing();
      this.startKeepalive();
    } else if (this.ws.readyState !== WebSocket.CONNECTING) {
      this.pingOnOpen = true;
      this.connectReplacement();
    } else {
      this.pingOnOpen = true;
    }
  }

  onPageHide = () => {
    if (this.terminal) return;
    this.suspended = true;
    this.resumePending = true;
    this.clearPingInterval();
    this.clearReconnectTimer();
    if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
      this.ws.close();
    }
  };
}

export function startPreviewBridge({ ws, createWebSocket }) {
  const handler = createCdpHandler();
  const controller = new SocketController({ ws, createWebSocket, onFrame });

  async function onFrame(frame) {
    const response = { t: 'cdp.res', id: frame.id };
    try {
      response.result = await handler(frame.method, frame.params ?? {});
    } catch (err) {
      response.error = {
        code: typeof err?.code === 'number' ? err.code : -32603,
        message: err?.message ?? String(err),
      };
    }
    controller.send(JSON.stringify(response));
  }

  window.slicc = {
    emit(name, detail) {
      const frame = JSON.stringify({ t: 'emit', name, detail });
      if (!controller.send(frame)) navigator.sendBeacon('/__slicc/emit', frame);
    },
    on(name, callback) {
      window.addEventListener(name, (event) => {
        callback(event.detail);
      });
    },
  };
  window.__slicc = window.slicc;
  controller.start();
}
