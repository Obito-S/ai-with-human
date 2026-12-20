// REST + Server-Sent Events bridge client connecting the 3D world UI to FastAPI backend.

export class BridgeClient {
  constructor({ onEvent, onConnection }) {
    this.onEvent = onEvent || (() => {});
    this.onConnection = onConnection || (() => {});
    this.es = null;
    this.connected = false;
  }

  connect() {
    if (this.es) this.es.close();
    this.es = new EventSource('/api/events');
    this.es.addEventListener('connected', () => {
      this.connected = true;
      this.onConnection(true);
    });
    this.es.addEventListener('message', (e) => {
      try {
        const evt = JSON.parse(e.data);
        this.onEvent(evt.type, evt.payload || {});
      } catch {
        // Ignore malformed payloads
      }
    });
    this.es.onerror = () => {
      this.connected = false;
      this.onConnection(false);
    };
  }

  async _json(url, opts = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts,
    });
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }
    if (!res.ok) {
      throw new Error(data.detail || data.error || `HTTP ${res.status}`);
    }
    return data;
  }

  bootstrap() { return this._json('/api/bootstrap'); }
  saveSettings(patch) { return this._json('/api/settings', { method: 'POST', body: JSON.stringify(patch) }); }
  sendChat(message, useLLM = true) { return this._json('/api/chat', { method: 'POST', body: JSON.stringify({ message, use_llm: useLLM }) }); }
  clearChat() { return this._json('/api/chat/clear', { method: 'POST' }); }
  saveWorld(state) { return this._json('/api/world/save', { method: 'POST', body: JSON.stringify(state) }); }
  loadWorld() { return this._json('/api/world/load'); }
  pushTelemetry(data) {
    return fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).catch(() => {});
  }
  getExamples() { return this._json('/api/examples'); }
  getExample(id) { return this._json(`/api/examples/${encodeURIComponent(id)}`); }
  getModules() { return this._json('/api/modules'); }
  getModule(name) { return this._json(`/api/modules/${encodeURIComponent(name)}`); }
  saveModule(name, code, enabled = true) {
    return this._json('/api/modules', { method: 'POST', body: JSON.stringify({ name, code, enabled }) });
  }
  toggleModule(name, enabled) {
    return this._json(`/api/modules/${encodeURIComponent(name)}/toggle`, { method: 'POST', body: JSON.stringify({ enabled }) });
  }
  deleteModule(name) {
    return this._json(`/api/modules/${encodeURIComponent(name)}`, { method: 'DELETE' });
  }
  listSnapshots() { return this._json('/api/snapshots'); }
  createSnapshot(label, code, worldState) {
    return this._json('/api/snapshots', { method: 'POST', body: JSON.stringify({ label, code, world_state: worldState }) });
  }
  getSnapshot(id) { return this._json(`/api/snapshots/${encodeURIComponent(id)}`); }
  getBridgeInfo() { return this._json('/api/bridge/info'); }
}
