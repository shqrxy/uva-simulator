// Web Worker wrapper for src/route-core.js
// Keeps A* pathfinding completely off the 3D render thread.
import { createRouter } from './route-core.js';

let router = null;

self.onmessage = e => {
  const msg = e.data;
  if (!msg) return;
  if (msg.type === 'init') {
    try {
      router = createRouter(msg.walkgraph);
      self.postMessage({ type: 'ready', stats: router.stats() });
    } catch (err) {
      self.postMessage({ type: 'error', error: String(err && err.message || err) });
    }
    return;
  }
  if (msg.type === 'route') {
    if (!router) {
      self.postMessage({ type: 'route', id: msg.id, result: { ok: false, reason: 'Router not initialized' } });
      return;
    }
    try {
      const result = router.route(msg.req);
      self.postMessage({ type: 'route', id: msg.id, result });
    } catch (err) {
      self.postMessage({ type: 'route', id: msg.id, result: { ok: false, reason: String(err && err.message || err) } });
    }
  }
};
