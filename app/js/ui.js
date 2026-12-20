// Ultra-clean open-world HUD controller (minimal chat, 9-slot hotbar, collapsible code drawer, settings).

import { HOTBAR_BLOCKS } from './textures.js';

export function formatHour(h) {
  const hh = Math.floor(((h % 24) + 24) % 24);
  const mm = Math.floor((h - Math.floor(h)) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export class UIController {
  constructor(handlers) {
    this.handlers = handlers;
    this.pendingCode = null;
    this.providers = {};
    this.bridgeInfo = {};
    this.aiName = 'Nova';
    this.humanName = 'Player';
    this._renderHotbar();
    this._bind();
  }

  _el(id) {
    return document.getElementById(id);
  }

  _esc(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  toast(text) {
    const div = document.createElement('div');
    div.className = 'toast';
    div.textContent = text;
    this._el('toast-stack').appendChild(div);
    setTimeout(() => div.remove(), 2600);
  }

  setSSEStatus(online) {
    this._el('sse-dot').classList.toggle('online', Boolean(online));
  }

  updateHUD(hour, pos, agentCount = 1, res = null, village = null) {
    this._el('hud-clock').textContent = formatHour(hour);
    this._el('hud-coords').textContent = `${Math.round(pos.x)}, ${Math.round(pos.y)}, ${Math.round(pos.z)}`;
    const ac = this._el('hud-agents');
    if (ac) ac.textContent = `${agentCount} AI`;
    if (res) {
      const rr = this._el('hud-res');
      if (rr) {
        const popPart = village ? ` · 👨‍👩‍👧 ${village.population}/${village.housing_cap} · ${village.phase_icon} ${village.phase_label}` : '';
        rr.textContent = `🌾 ${res.food} · 🪵 ${res.materials} · 💡 ${res.science}${popPart}`;
      }
    }
  }

  setCameraModeUI(mode) {
    const isFP = mode === 'firstperson';
    this._el('btn-camera').textContent = isFP ? '📷 第一人称' : '📷 第三人称';
    this._el('crosshair').classList.toggle('hidden', !isFP);
    if (!isFP) this._el('fp-lock-pill').classList.add('hidden');
  }

  setPointerLockUI(isFP, locked) {
    this._el('fp-lock-pill').classList.toggle('hidden', !isFP || locked);
  }

  setHotbarIndex(idx) {
    document.querySelectorAll('#hotbar .hb-slot').forEach((el, i) => el.classList.toggle('active', i === idx));
  }

  openCodePanel(open) {
    this._el('code-panel').classList.toggle('collapsed', !open);
    this._el('btn-toggle-code').classList.toggle('active', open);
  }

  setCodeStatus({ state, label, error }) {
    const b = this._el('code-status-badge');
    b.className = 'status-badge ' + (state || '');
    b.textContent = (state || 'READY').toUpperCase();
    if (label) b.title = error ? `${label}: ${error}` : label;
  }

  appendConsole(level, text) {
    const box = this._el('code-console');
    const div = document.createElement('div');
    div.className = `log-line ${level}`;
    div.textContent = `[${new Date().toTimeString().slice(0, 8)}] ${text}`;
    box.appendChild(div);
    while (box.children.length > 100) box.firstChild.remove();
    box.scrollTop = box.scrollHeight;
  }

  setEditorCode(code) { this._el('code-editor').value = code || ''; }
  getEditorCode() { return this._el('code-editor').value; }

  showPendingCode(payload) {
    this.pendingCode = payload;
    this._el('pending-code-bar').classList.remove('hidden');
    this.setEditorCode(payload.code);
    this.openCodePanel(true);
    this.appendConsole('warn', `Pending: ${payload.label}`);
  }

  addChatMessage(entry) {
    const wrap = this._el('chat-messages');
    const div = document.createElement('div');
    const role = entry.role || 'ai';
    div.className = `chat-line ${role}`;
    if (role === 'human' || role === 'ai') {
      const who = document.createElement('span');
      who.className = 'who';
      who.textContent = role === 'human' ? `${this.humanName}:` : `${entry.meta?.speaker || this.aiName}:`;
      if (role === 'ai' && entry.meta?.badge_color) who.style.color = entry.meta.badge_color;
      div.appendChild(who);
      div.appendChild(document.createTextNode(entry.text || ''));
    } else {
      div.textContent = entry.text || '';
      if (role === 'code' && entry.meta?.snapshot_id) {
        div.addEventListener('click', () => this.handlers.onLoadSnapshot(entry.meta.snapshot_id, false));
      }
    }
    wrap.appendChild(div);
    while (wrap.children.length > 60) wrap.firstChild.remove();
    wrap.scrollTop = wrap.scrollHeight;
  }

  clearChatUI() { this._el('chat-messages').innerHTML = ''; }

  setSendBusy(busy) {
    const b = this._el('btn-send');
    b.disabled = busy;
    b.textContent = busy ? '...' : '发送';
  }

  renderExamples(list) {
    const box = this._el('examples-list');
    box.innerHTML = '';
    list.forEach((ex) => {
      const card = document.createElement('div');
      card.className = 'list-card';
      card.innerHTML = `
        <div class="list-card-title">${this._esc(ex.title)}</div>
        <div class="list-card-meta">${this._esc(ex.filename)}</div>
        <div class="list-card-actions">
          <button class="primary-btn small" data-run>执行</button>
          <button class="ghost-btn small" data-load>看代码</button>
        </div>
      `;
      card.querySelector('[data-run]').addEventListener('click', () => this.handlers.onRunExample(ex.id, true));
      card.querySelector('[data-load]').addEventListener('click', () => this.handlers.onRunExample(ex.id, false));
      box.appendChild(card);
    });
  }

  renderModules(list) {
    const box = this._el('modules-list');
    box.innerHTML = '';
    if (!list.length) {
      box.innerHTML = '<div class="list-card-meta">暂无模块。点击「存模块」即可写入 world_live/modules/。</div>';
      return;
    }
    list.forEach((m) => {
      const card = document.createElement('div');
      card.className = 'list-card';
      card.innerHTML = `
        <div class="list-card-title">${this._esc(m.name)}</div>
        <div class="list-card-meta">${m.enabled ? '启用中' : '已停用'}</div>
        <div class="list-card-actions">
          <button class="primary-btn small" data-run>运行</button>
          <button class="ghost-btn small" data-toggle>${m.enabled ? '停用' : '启用'}</button>
          <button class="ghost-btn small" data-del>删</button>
        </div>
      `;
      card.querySelector('[data-run]').addEventListener('click', () => this.handlers.onLoadModule(m.name));
      card.querySelector('[data-toggle]').addEventListener('click', () => this.handlers.onToggleModule(m.name, !m.enabled));
      card.querySelector('[data-del]').addEventListener('click', () => this.handlers.onDeleteModule(m.name));
      box.appendChild(card);
    });
  }

  renderSnapshots(list) {
    const box = this._el('snapshots-list');
    box.innerHTML = '';
    if (!list.length) {
      box.innerHTML = '<div class="list-card-meta">每次注入代码会自动留存回滚快照。</div>';
      return;
    }
    list.forEach((s) => {
      const card = document.createElement('div');
      card.className = 'list-card';
      card.innerHTML = `
        <div class="list-card-title">${this._esc(s.label)}</div>
        <div class="list-card-meta">${new Date((s.created_at || 0) * 1000).toLocaleTimeString()}</div>
        <div class="list-card-actions">
          <button class="primary-btn small" data-restore>回滚运行</button>
          <button class="ghost-btn small" data-view>看代码</button>
        </div>
      `;
      card.querySelector('[data-restore]').addEventListener('click', () => this.handlers.onLoadSnapshot(s.id, true));
      card.querySelector('[data-view]').addEventListener('click', () => this.handlers.onLoadSnapshot(s.id, false));
      box.appendChild(card);
    });
  }

  applySettingsUI(settings, providers, bridge) {
    if (providers) {
      this.providers = providers;
      const sel = this._el('set-provider');
      sel.innerHTML = '';
      Object.entries(providers).forEach(([id, info]) => {
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = info.label;
        sel.appendChild(opt);
      });
    }
    if (bridge) {
      this.bridgeInfo = bridge;
      this._el('bridge-url-text').textContent = bridge.url;
      this._el('bridge-brain-file').textContent = bridge.brain_file;
    }
    this.aiName = settings.ai_name || 'Nova';
    this.humanName = settings.human_name || 'Player';
    this._el('set-provider').value = settings.provider || 'deepseek';
    this._el('set-base-url').value = settings.base_url || '';
    this._el('set-api-key').value = '';
    this._el('key-status-note').textContent = settings.has_api_key ? `（已存 ${settings.api_key_masked}）` : '（未配置）';
    this._el('set-model').value = settings.model || '';
    this._el('set-temp').value = settings.temperature ?? 0.7;
    this._el('set-ai-name').value = this.aiName;
    this._el('set-human-name').value = this.humanName;
    this._el('set-auto-cycle').checked = settings.auto_cycle_time !== false;
    this._el('set-sound').checked = settings.sound_enabled !== false;
    this._el('set-time-slider').value = String(settings.time_of_day ?? 10.4);
    this._el('chk-auto-run').checked = settings.auto_run_code !== false;
    this._el('set-bridge-token').checked = Boolean(settings.bridge_require_token);
  }

  _renderHotbar() {
    const bar = this._el('hotbar');
    bar.innerHTML = '';
    HOTBAR_BLOCKS.slice(0, 9).forEach((b, i) => {
      const slot = document.createElement('button');
      slot.className = 'hb-slot' + (i === 3 ? ' active' : '');
      slot.title = `${i + 1}. ${b.label}`;
      slot.innerHTML = `
        <span class="hb-num">${i + 1}</span>
        <span class="hb-swatch" style="background:${b.icon}"></span>
        <span class="hb-label">${b.label}</span>
      `;
      slot.addEventListener('click', () => {
        this.setHotbarIndex(i);
        this.handlers.onSelectHotbar(i);
      });
      bar.appendChild(slot);
    });
  }

  _bind() {
    // CS2-style Y key all-chat (also supports Enter / Esc)
    const chatInput = this._el('chat-input');
    const chatForm = this._el('chat-form');
    chatInput.addEventListener('focus', () => chatForm.classList.add('focused'));
    chatInput.addEventListener('blur', () => chatForm.classList.remove('focused'));

    window.addEventListener('keydown', (e) => {
      const typing = document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
      if (!typing && (e.key.toLowerCase() === 'y' || e.key === 'Enter')) {
        e.preventDefault();
        this.handlers.onOpenChat();
        chatInput.focus();
      } else if (e.key === 'Escape' && document.activeElement === chatInput) {
        chatInput.blur();
        this.handlers.onCloseChat();
      }
    });

    this._el('btn-toggle-code').addEventListener('click', () => {
      const closed = this._el('code-panel').classList.contains('collapsed');
      this.openCodePanel(closed);
    });
    this._el('btn-code-hide').addEventListener('click', () => this.openCodePanel(false));
    this._el('btn-camera').addEventListener('click', () => this.handlers.onToggleCamera());
    this._el('btn-sound').addEventListener('click', () => {
      const on = this.handlers.onToggleSound();
      this._el('btn-sound').textContent = on ? '🔊' : '🔇';
    });
    this._el('btn-save').addEventListener('click', () => this.handlers.onSaveWorld());

    // Code tabs
    document.querySelectorAll('[data-ctab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.ctab;
        document.querySelectorAll('[data-ctab]').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#code-panel .tab-pane').forEach((p) => p.classList.toggle('active', p.id === `ctab-${target}`));
        if (target === 'snapshots') this.handlers.onRefreshSnapshots();
        if (target === 'modules') this.handlers.onRefreshModules();
      });
    });

    this._el('btn-run-code').addEventListener('click', () => this.handlers.onRunCode(this.getEditorCode()));
    this._el('code-editor').addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        this.handlers.onRunCode(this.getEditorCode());
      }
    });
    this._el('btn-code-pause').addEventListener('click', () => {
      const p = this.handlers.onPauseToggle();
      this._el('btn-code-pause').textContent = p ? '▶' : '⏸';
    });
    this._el('btn-save-module').addEventListener('click', () => this.handlers.onSaveModulePrompt(this.getEditorCode()));
    this._el('chk-auto-run').addEventListener('change', (e) => this.handlers.onAutoRunChange(e.target.checked));
    this._el('btn-approve-pending').addEventListener('click', () => {
      if (this.pendingCode) {
        this._el('pending-code-bar').classList.add('hidden');
        this.handlers.onRunCode(this.pendingCode.code, this.pendingCode.label);
        this.pendingCode = null;
      }
    });
    this._el('btn-dismiss-pending').addEventListener('click', () => {
      this._el('pending-code-bar').classList.add('hidden');
      this.pendingCode = null;
    });
    this._el('btn-clear-log').addEventListener('click', () => (this._el('code-console').innerHTML = ''));
    this._el('btn-create-snapshot').addEventListener('click', () => this.handlers.onCreateSnapshot());
    this._el('btn-refresh-snapshots').addEventListener('click', () => this.handlers.onRefreshSnapshots());

    // Chat submit -> send & return directly to gameplay (just like CS2!)
    this._el('chat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = this._el('chat-input');
      const val = input.value.trim();
      input.value = '';
      input.blur();
      if (val) this.handlers.onSendChat(val);
      this.handlers.onCloseChat();
    });

    // Settings
    this._el('btn-settings').addEventListener('click', () => this._el('settings-modal').classList.remove('hidden'));
    this._el('settings-close').addEventListener('click', () => this._el('settings-modal').classList.add('hidden'));
    this._el('settings-cancel').addEventListener('click', () => this._el('settings-modal').classList.add('hidden'));
    this._el('btn-clear-chat').addEventListener('click', () => this.handlers.onClearChat());
    document.querySelectorAll('[data-stab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.stab;
        document.querySelectorAll('[data-stab]').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#settings-modal .tab-pane').forEach((p) => p.classList.toggle('active', p.id === `stab-${target}`));
      });
    });
    this._el('set-provider').addEventListener('change', (e) => {
      const p = this.providers[e.target.value];
      if (p) {
        this._el('set-base-url').value = p.base_url;
        this._el('set-model').value = p.model;
      }
    });
    this._el('set-time-slider').addEventListener('input', (e) => {
      this.handlers.onTimeChange(parseFloat(e.target.value));
    });
    this._el('settings-save').addEventListener('click', () => {
      this.handlers.onSaveSettings({
        provider: this._el('set-provider').value,
        base_url: this._el('set-base-url').value.trim(),
        api_key: this._el('set-api-key').value.trim(),
        model: this._el('set-model').value.trim(),
        temperature: parseFloat(this._el('set-temp').value) || 0.7,
        ai_name: this._el('set-ai-name').value.trim() || 'Nova',
        human_name: this._el('set-human-name').value.trim() || 'Player',
        auto_cycle_time: this._el('set-auto-cycle').checked,
        sound_enabled: this._el('set-sound').checked,
        time_of_day: parseFloat(this._el('set-time-slider').value) || 10.4,
        bridge_require_token: this._el('set-bridge-token').checked,
      });
      this._el('settings-modal').classList.add('hidden');
    });
    this._el('btn-copy-agent-prompt').addEventListener('click', () => this.handlers.onCopyAgentPrompt());
  }
}
