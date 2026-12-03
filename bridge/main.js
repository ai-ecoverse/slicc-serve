import { startPreviewBridge } from './bridge.js';

export function boot() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const scripts = document.querySelectorAll('script[data-slicc-token][data-slicc-ws]');
  const script = scripts[scripts.length - 1];
  const token = script?.dataset.sliccToken;
  const wsUrl = script?.dataset.sliccWs;
  if (!token || !wsUrl) return;
  try {
    startPreviewBridge({
      ws: new WebSocket(wsUrl),
      createWebSocket: () => new WebSocket(wsUrl),
    });
  } catch (err) {
    console.error('[preview-bridge] bootstrap failed:', err);
  }
}

boot();
