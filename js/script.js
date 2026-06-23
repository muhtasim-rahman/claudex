/* ==========================================================================
   CLAUDEX
   A local, offline, single-page viewer for Claude.ai conversation exports.
   No build step, no framework, no server — everything happens in the
   browser tab that's open right now. See README.md for the data contract.
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 0. CREATOR / BRAND CONFIG — edit this block to update the credit
   * card in the sidebar footer. Drop a real photo at assets/profile.jpg
   * and it's picked up automatically (falls back to initials if absent).
   * ------------------------------------------------------------------ */
  const CREATOR = {
    name: 'Muhtasim Rahman',
    tagline: 'Creator of Claudex',
    initials: 'MR',
    photo: 'assets/profile.jpg',
    site: 'https://mdturzo.web.app',
    github: 'https://github.com/muhtasim-rahman',
    linkedin: 'https://linkedin.com/in/mdturzo999',
    facebook: 'https://facebook.com/mdturzo999',
    youtube: 'https://youtube.com/@mdturzo999',
    twitter: 'https://x.com/mdturzo999',
  };

  /* ------------------------------------------------------------------ *
   * 1. CONSTANTS
   * ------------------------------------------------------------------ */

  const IDB_NAME = 'claudex-store';
  const IDB_VERSION = 1;
  const IDB_STORE = 'kv';
  const LEGACY_DATA_KEY = 'dataset-v1';
  const WORKSPACE_INDEX_KEY = 'workspace-index';
  const ACTIVE_WORKSPACE_KEY = 'active-workspace-id';
  const workspaceDataKey = (id) => 'workspace-data:' + id;

  const LS_SORT_KEY = 'claudex:sort';
  const LS_SETTINGS_KEY = 'claudex:settings';

  const SETTINGS_DEFAULTS = {
    theme: 'dark',                 // 'light' | 'dark' | 'system'
    density: 'comfortable',        // 'comfortable' | 'compact'
    fontSize: 'medium',            // 'small' | 'medium' | 'large'
    reduceMotion: false,
    toolDefaultOpen: 'collapsed',  // 'collapsed' | 'expanded'
    thinkDefaultOpen: 'collapsed',
    codeWrap: 'scroll',            // 'scroll' | 'wrap'
    timestamps: 'hover',           // 'hover' | 'always'
    showSnippets: true,
    dateFormat: 'relative',        // 'relative' | 'absolute'
    autoOpenLast: 'last',          // 'last' | 'none'
  };

  // Human-friendly label + Font Awesome icon per known tool name.
  // Anything not listed below still renders fine via the fallback at the
  // bottom of pickToolMeta() — new/unknown tools never break the UI.
  const TOOL_META = {
    view:                 { label: 'Read a file',        icon: 'fa-solid fa-eye' },
    str_replace:          { label: 'Edited a file',       icon: 'fa-solid fa-pen' },
    create_file:          { label: 'Created a file',      icon: 'fa-solid fa-file-circle-plus' },
    bash_tool:            { label: 'Ran a command',       icon: 'fa-solid fa-terminal' },
    web_search:           { label: 'Searched the web',    icon: 'fa-solid fa-magnifying-glass' },
    web_fetch:            { label: 'Fetched a page',      icon: 'fa-solid fa-globe' },
    present_files:        { label: 'Shared files',        icon: 'fa-solid fa-folder-open' },
    ask_user_input_v0:    { label: 'Asked a question',    icon: 'fa-solid fa-circle-question' },
    recommend_claude_apps:{ label: 'Recommended an app',  icon: 'fa-solid fa-puzzle-piece' },
    image_search:         { label: 'Searched images',     icon: 'fa-solid fa-image' },
    weather_fetch:        { label: 'Checked the weather',  icon: 'fa-solid fa-cloud-sun' },
    fetch_sports_data:    { label: 'Checked sports data',  icon: 'fa-solid fa-trophy' },
    places_search:        { label: 'Searched places',     icon: 'fa-solid fa-map-location-dot' },
    places_map_display_v0:{ label: 'Showed a map',        icon: 'fa-solid fa-map' },
    recipe_display_v0:    { label: 'Built a recipe card',  icon: 'fa-solid fa-utensils' },
    message_compose_v1:   { label: 'Drafted a message',   icon: 'fa-solid fa-pen-to-square' },
    memory_user_edits:    { label: 'Updated memory',       icon: 'fa-solid fa-brain' },
    end_conversation:     { label: 'Ended the conversation', icon: 'fa-solid fa-circle-xmark' },
    search_mcp_registry:  { label: 'Looked for connectors', icon: 'fa-solid fa-plug' },
    suggest_connectors:   { label: 'Suggested connectors',  icon: 'fa-solid fa-plug-circle-bolt' },
    'visualize:read_me':       { label: 'Loaded design guide', icon: 'fa-solid fa-swatchbook' },
    'visualize:show_widget':   { label: 'Rendered a visual',   icon: 'fa-solid fa-chart-simple' },
  };

  // File-extension → highlight.js language hint.
  const EXT_LANG = {
    js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
    html: 'xml', htm: 'xml', xml: 'xml', svg: 'xml',
    css: 'css', scss: 'scss', less: 'less',
    json: 'json', md: 'markdown', markdown: 'markdown',
    py: 'python', rb: 'ruby', php: 'php', java: 'java',
    c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', cs: 'csharp',
    go: 'go', rs: 'rust', sh: 'bash', bash: 'bash', zsh: 'bash',
    yml: 'yaml', yaml: 'yaml', sql: 'sql', txt: 'plaintext',
    toml: 'ini', ini: 'ini', dockerfile: 'dockerfile',
  };

  const MONTH_LABELS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  /* ------------------------------------------------------------------ *
   * 2. STATE
   * ------------------------------------------------------------------ */

  const state = {
    conversations: [],
    byId: new Map(),
    activeId: null,
    view: 'empty',            // 'empty' | 'conv' | 'noconv' | 'dashboard'
    sort: 'updated_desc',
    query: '',
    find: { open: false, query: '', matches: [], index: -1 },
    dragDepth: 0,
    settings: Object.assign({}, SETTINGS_DEFAULTS),
    workspaces: [],           // [{id, name, createdAt, updatedAt, convCount}]
    activeWorkspaceId: null,
    dashFilter: null,         // { type: 'month'|'tool', value, label }
  };

  /* ------------------------------------------------------------------ *
   * 3. DOM SHORTHAND
   * ------------------------------------------------------------------ */

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const el = (tag, opts) => {
    const node = document.createElement(tag);
    if (!opts) return node;
    if (opts.class) node.className = opts.class;
    if (opts.html !== undefined) node.innerHTML = opts.html;
    if (opts.text !== undefined) node.textContent = opts.text;
    if (opts.attrs) Object.entries(opts.attrs).forEach(([k, v]) => node.setAttribute(k, v));
    return node;
  };

  // Some browsers (older Safari private mode, sandboxed file:// origins)
  // throw on ANY localStorage access rather than just failing quietly —
  // and this app is explicitly designed to also be opened straight from
  // disk, so these wrappers keep a blocked localStorage from being fatal.
  function safeLSGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeLSSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ *
   * 4. GENERAL UTILITIES
   * ------------------------------------------------------------------ */

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function debounce(fn, wait) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  function formatBytes(bytes) {
    if (bytes == null || isNaN(bytes)) return '';
    if (bytes < 1024) return bytes + ' B';
    const units = ['KB', 'MB', 'GB'];
    let i = -1;
    do { bytes /= 1024; i++; } while (bytes >= 1024 && i < units.length - 1);
    return bytes.toFixed(bytes < 10 ? 1 : 0) + ' ' + units[i];
  }

  function safeDate(value) {
    if (!value) return null;
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }

  function formatDateFull(value) {
    const d = safeDate(value);
    if (!d) return 'Unknown date';
    return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  function formatDateShort(value) {
    const d = safeDate(value);
    if (!d) return '';
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function relativeTime(value) {
    const d = safeDate(value);
    if (!d) return '';
    const now = Date.now();
    const diff = now - d.getTime();
    const sec = Math.round(diff / 1000);
    if (sec < 0) return formatDateShort(value);
    if (sec < 60) return 'just now';
    const min = Math.round(sec / 60);
    if (min < 60) return min + 'm ago';
    const hr = Math.round(min / 60);
    if (hr < 24) return hr + 'h ago';
    const day = Math.round(hr / 24);
    if (day < 7) return day + 'd ago';
    const wk = Math.round(day / 7);
    if (wk < 5) return wk + 'w ago';
    const mo = Math.round(day / 30);
    if (mo < 12) return mo + 'mo ago';
    const yr = Math.round(day / 365);
    return yr + 'y ago';
  }

  function sidebarDateLabel(value) {
    return state.settings.dateFormat === 'absolute' ? formatDateShort(value) : relativeTime(value);
  }

  function durationLabel(startIso, stopIso) {
    const s = safeDate(startIso), e = safeDate(stopIso);
    if (!s || !e) return null;
    let secs = Math.round((e.getTime() - s.getTime()) / 1000);
    if (secs < 0) secs = 0;
    if (secs < 1) return 'a moment';
    if (secs < 60) return secs + 's';
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return mins + 'm ' + rem + 's';
  }

  function msToLabel(ms) {
    if (!ms || ms <= 0) return null;
    const secs = Math.round(ms / 1000);
    if (secs < 1) return 'a moment';
    if (secs < 60) return secs + 's';
    const mins = Math.floor(secs / 60), rem = secs % 60;
    return mins + 'm ' + rem + 's';
  }

  function wordCount(str) {
    if (!str) return 0;
    const m = String(str).trim().match(/\S+/g);
    return m ? m.length : 0;
  }

  function pluralize(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  function fileExt(name) {
    if (!name) return '';
    const m = /\.([a-z0-9]+)$/i.exec(name.trim());
    return m ? m[1].toLowerCase() : '';
  }
  function langForFile(name) { return EXT_LANG[fileExt(name)] || ''; }

  function iconForFile(name, fileType) {
    const ext = fileExt(name);
    if (['png','jpg','jpeg','gif','webp','svg','bmp','ico'].includes(ext)) return 'fa-solid fa-image';
    if (['zip','tar','gz','rar','7z'].includes(ext)) return 'fa-solid fa-file-zipper';
    if (['pdf'].includes(ext)) return 'fa-solid fa-file-pdf';
    if (['csv','xlsx','xls'].includes(ext)) return 'fa-solid fa-file-csv';
    if (['mp3','wav','ogg','m4a'].includes(ext)) return 'fa-solid fa-file-audio';
    if (['mp4','mov','webm','avi'].includes(ext)) return 'fa-solid fa-file-video';
    if (['html','htm','css','js','jsx','ts','tsx','py','json','md','sh','java','c','cpp','go','rs','rb','php'].includes(ext)) return 'fa-solid fa-file-code';
    if (!name && fileType !== 'txt') return 'fa-solid fa-image';
    return 'fa-solid fa-file-lines';
  }

  function pickToolMeta(name) {
    if (TOOL_META[name]) return TOOL_META[name];
    if (name && name.startsWith('mcp__')) {
      const parts = name.split('__');
      const friendly = (parts[2] || parts[1] || name).replace(/_/g, ' ');
      return { label: 'Used ' + friendly, icon: 'fa-solid fa-plug' };
    }
    const friendly = (name || 'tool').replace(/_/g, ' ').replace(/\bv\d+\b/, '').trim();
    return { label: 'Used ' + (friendly || 'a tool'), icon: 'fa-solid fa-screwdriver-wrench' };
  }

  function uid() { return 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36); }
  function genWorkspaceId() { return 'ws_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  function downloadTextFile(filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { attrs: { href: url, download: filename } });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    const ta = el('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    ta.remove();
    return Promise.resolve();
  }

  function slugFilename(name) {
    return (name || 'conversation').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'conversation';
  }

  function basename(p) { return (p || '').split('/').pop(); }
  function truncateMid(s, n) { return (!s || s.length <= n) ? s : s.slice(0, n - 1) + '\u2026'; }

  /* ------------------------------------------------------------------ *
   * 5. INDEXEDDB — generic key/value layer
   * ------------------------------------------------------------------ */

  let _idbPromise = null;
  function idbOpen() {
    if (_idbPromise) return _idbPromise;
    _idbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('no-idb'));
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return _idbPromise;
  }

  async function idbSet(key, value) {
    try {
      const db = await idbOpen();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) { return false; }
  }

  async function idbGet(key) {
    try {
      const db = await idbOpen();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } catch (e) { return undefined; }
  }

  async function idbDelete(key) {
    try {
      const db = await idbOpen();
      return new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (e) { return false; }
  }

  async function idbClear() {
    try {
      const db = await idbOpen();
      return new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (e) { return false; }
  }

  /* ------------------------------------------------------------------ *
   * 6. TOASTS
   * ------------------------------------------------------------------ */

  function showToast(message, type, opts) {
    type = type || 'info';
    const icon = type === 'success' ? 'fa-circle-check' : type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-info';
    const stack = $('#toastStack');
    const t = el('div', { class: 't-' + type, html: '<i class="fa-solid ' + icon + '"></i><span></span>' });
    t.classList.add('toast');
    t.querySelector('span').textContent = message;
    stack.appendChild(t);
    const ttl = (opts && opts.ttl) || 3200;
    setTimeout(() => {
      t.classList.add('is-leaving');
      setTimeout(() => t.remove(), 250);
    }, ttl);
  }

  /* ------------------------------------------------------------------ *
   * 7. MODALS
   * ------------------------------------------------------------------ */

  function openModal(id) { const m = document.getElementById(id); if (m) m.classList.add('is-active'); }
  function closeModal(id) { const m = document.getElementById(id); if (m) m.classList.remove('is-active'); }
  function closeAllModals() { $$('.modal-backdrop.is-active').forEach((m) => m.classList.remove('is-active')); }

  let _confirmCb = null;
  function showConfirm(title, text, onConfirm, opts) {
    $('#confirmTitle').innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>' + escapeHtml(title);
    $('#confirmText').textContent = text;
    $('#confirmActionBtn').textContent = (opts && opts.actionLabel) || 'Confirm';
    _confirmCb = onConfirm;
    openModal('confirmModal');
  }

  /* ------------------------------------------------------------------ *
   * 8. SETTINGS
   * Persisted to localStorage (small preferences, not the conversation
   * data itself — that lives in IndexedDB per-workspace, see below).
   * ------------------------------------------------------------------ */

  function loadSettings() {
    try {
      const raw = safeLSGet(LS_SETTINGS_KEY);
      if (raw) state.settings = Object.assign({}, SETTINGS_DEFAULTS, JSON.parse(raw));
    } catch (e) { state.settings = Object.assign({}, SETTINGS_DEFAULTS); }
  }
  function saveSettings() { safeLSSet(LS_SETTINGS_KEY, JSON.stringify(state.settings)); }

  let _systemThemeMedia = null;
  function resolvedTheme() {
    if (state.settings.theme === 'system') {
      return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    }
    return state.settings.theme;
  }

  function applySettings() {
    const t = resolvedTheme();
    document.body.setAttribute('data-theme', t);
    document.body.setAttribute('data-density', state.settings.density);
    document.body.setAttribute('data-font-size', state.settings.fontSize);
    document.body.setAttribute('data-motion', state.settings.reduceMotion ? 'reduced' : 'normal');
    document.body.setAttribute('data-code-wrap', state.settings.codeWrap);
    document.body.setAttribute('data-timestamps', state.settings.timestamps);
    document.body.setAttribute('data-sidebar-snippets', state.settings.showSnippets ? 'show' : 'hidden');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#1C1B1A' : '#F7F5F0');

    if (state.settings.theme === 'system' && !_systemThemeMedia && window.matchMedia) {
      _systemThemeMedia = window.matchMedia('(prefers-color-scheme: dark)');
      _systemThemeMedia.addEventListener('change', () => { if (state.settings.theme === 'system') applySettings(); });
    }
  }

  function toggleTheme() {
    const current = resolvedTheme();
    state.settings.theme = current === 'dark' ? 'light' : 'dark';
    saveSettings();
    applySettings();
    syncSettingsUI();
  }

  function syncSettingsUI() {
    $$('#settingsModal .segmented').forEach((seg) => {
      const key = seg.getAttribute('data-setting');
      const val = String(state.settings[key]);
      $$('button', seg).forEach((btn) => btn.classList.toggle('is-active', btn.getAttribute('data-value') === val));
    });
    const rm = $('#setReduceMotion'); if (rm) rm.checked = !!state.settings.reduceMotion;
    const sn = $('#setSnippets'); if (sn) sn.checked = !!state.settings.showSnippets;
  }

  /* ------------------------------------------------------------------ *
   * 9. WORKSPACES
   * Each workspace is a fully separate, named dataset — switching one
   * in has zero connection to any other. The index (names/counts) is
   * one small IndexedDB record; each workspace's actual conversations
   * live under their own key so switching never touches the others.
   * ------------------------------------------------------------------ */

  async function loadWorkspaceIndex() {
    const idx = await idbGet(WORKSPACE_INDEX_KEY);
    state.workspaces = Array.isArray(idx) ? idx : [];
  }
  async function saveWorkspaceIndex() { await idbSet(WORKSPACE_INDEX_KEY, state.workspaces); }
  async function loadWorkspaceData(id) {
    const raw = await idbGet(workspaceDataKey(id));
    return Array.isArray(raw) ? raw : [];
  }
  async function saveWorkspaceData(id, rawConvArray) { await idbSet(workspaceDataKey(id), rawConvArray); }

  function suggestWorkspaceName() {
    const n = state.workspaces.length + 1;
    return n === 1 ? 'My conversations' : 'Workspace ' + n;
  }

  async function createWorkspace(name) {
    const ws = { id: genWorkspaceId(), name: name || 'New workspace', createdAt: Date.now(), updatedAt: Date.now(), convCount: 0 };
    state.workspaces.push(ws);
    await saveWorkspaceIndex();
    await saveWorkspaceData(ws.id, []);
    return ws;
  }

  async function persistActiveWorkspace() {
    if (!state.activeWorkspaceId) return;
    const raw = state.conversations.map((c) => c.__raw);
    await saveWorkspaceData(state.activeWorkspaceId, raw);
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    if (ws) { ws.convCount = state.conversations.length; ws.updatedAt = Date.now(); await saveWorkspaceIndex(); }
    renderWorkspacePill();
  }

  async function switchToWorkspace(id) {
    state.activeWorkspaceId = id;
    await idbSet(ACTIVE_WORKSPACE_KEY, id);
    const raw = await loadWorkspaceData(id);
    state.byId = new Map();
    state.activeId = null;
    state.query = '';
    const gs = $('#globalSearch'); if (gs) gs.value = '';
    clearDashFilter();
    ingestRawConversations(raw, { silent: true, noPersist: true, noAutoOpen: state.settings.autoOpenLast === 'none' });
    renderWorkspacePill();
  }

  async function deleteWorkspace(id) {
    state.workspaces = state.workspaces.filter((w) => w.id !== id);
    await saveWorkspaceIndex();
    await idbDelete(workspaceDataKey(id));
    if (state.activeWorkspaceId === id) {
      if (state.workspaces.length) {
        await switchToWorkspace(state.workspaces[0].id);
      } else {
        state.activeWorkspaceId = null;
        await idbDelete(ACTIVE_WORKSPACE_KEY);
        state.conversations = []; state.byId = new Map(); state.activeId = null;
        renderWorkspacePill();
        setView('empty');
      }
    }
    renderWorkspaceList();
    renderSidebar();
  }

  async function renameWorkspace(id, name) {
    const ws = state.workspaces.find((w) => w.id === id);
    if (ws) {
      ws.name = name;
      ws.updatedAt = Date.now();
      await saveWorkspaceIndex();
      renderWorkspacePill();
      renderWorkspaceList();
    }
  }

  async function clearActiveWorkspaceData() {
    state.conversations = []; state.byId = new Map(); state.activeId = null;
    if (state.activeWorkspaceId) {
      await saveWorkspaceData(state.activeWorkspaceId, []);
      const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
      if (ws) { ws.convCount = 0; ws.updatedAt = Date.now(); await saveWorkspaceIndex(); }
    }
    clearDashFilter();
    setView('empty');
    renderSidebar();
    renderWorkspacePill();
  }

  async function clearAllWorkspaces() {
    await idbClear();
    state.workspaces = [];
    state.activeWorkspaceId = null;
    state.conversations = []; state.byId = new Map(); state.activeId = null;
    clearDashFilter();
    setView('empty');
    renderSidebar();
    renderWorkspacePill();
    renderWorkspaceList();
  }

  // A one-time upgrade path for anyone who already imported data under the
  // v1 single-dataset model — folds it into a workspace instead of losing it.
  async function migrateLegacyDatasetIfNeeded() {
    if (state.workspaces.length) return;
    const legacy = await idbGet(LEGACY_DATA_KEY);
    if (legacy && Array.isArray(legacy.conversations) && legacy.conversations.length) {
      const ws = await createWorkspace('My conversations');
      await saveWorkspaceData(ws.id, legacy.conversations);
      ws.convCount = legacy.conversations.length;
      await saveWorkspaceIndex();
      state.activeWorkspaceId = ws.id;
      await idbSet(ACTIVE_WORKSPACE_KEY, ws.id);
      await idbDelete(LEGACY_DATA_KEY);
    }
  }

  function currentWorkspaceName() {
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    return (ws && ws.name) || 'this workspace';
  }

  /* ---- Workspace UI ---- */

  function renderWorkspacePill() {
    const nameEl = $('#workspacePillName');
    if (!nameEl) return;
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    nameEl.textContent = ws ? (ws.name || 'Untitled workspace') : 'No workspace';
  }

  function renderWorkspaceList() {
    const list = $('#workspaceList');
    if (!list) return;
    list.innerHTML = '';
    if (!state.workspaces.length) {
      list.appendChild(el('div', { class: 'sidebar-empty', attrs: { style: 'margin:16px 8px;' },
        html: '<i class="fa-solid fa-layer-group"></i><div>No workspaces yet</div>' }));
      return;
    }
    state.workspaces.slice().sort((a, b) => b.updatedAt - a.updatedAt).forEach((ws) => {
      const isActive = ws.id === state.activeWorkspaceId;
      const item = el('div', { class: 'ws-item' + (isActive ? ' is-active' : ''), attrs: { tabindex: '0' } });
      item.innerHTML =
        '<div class="ws-icon"><i class="fa-solid fa-layer-group"></i></div>' +
        '<div class="ws-text"><div class="ws-item-name"></div><div class="ws-item-sub"></div></div>' +
        '<div class="ws-item-actions">' +
          '<button class="ws-rename-btn" title="Rename" aria-label="Rename"><i class="fa-solid fa-pen"></i></button>' +
          '<button class="ws-delete-btn danger" title="Delete" aria-label="Delete"><i class="fa-solid fa-trash"></i></button>' +
        '</div>';
      item.querySelector('.ws-item-name').textContent = ws.name || 'Untitled workspace';
      item.querySelector('.ws-item-sub').textContent = pluralize(ws.convCount || 0, 'chat') + ' \u00b7 ' + relativeTime(new Date(ws.updatedAt).toISOString());
      item.addEventListener('click', (e) => {
        if (e.target.closest('.ws-item-actions')) return;
        switchToWorkspace(ws.id);
        closeWorkspacePanel();
      });
      item.querySelector('.ws-rename-btn').addEventListener('click', (e) => { e.stopPropagation(); openWsNameModal(ws.id, ws.name); });
      item.querySelector('.ws-delete-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        showConfirm(
          'Delete \u201c' + (ws.name || 'this workspace') + '\u201d?',
          'This permanently removes this workspace and every conversation in it from this browser.',
          async () => { await deleteWorkspace(ws.id); },
          { actionLabel: 'Delete' }
        );
      });
      list.appendChild(item);
    });
  }

  function toggleWorkspacePanel() {
    renderWorkspaceList();
    $('#workspacePanel').classList.toggle('is-open');
  }
  function closeWorkspacePanel() { const p = $('#workspacePanel'); if (p) p.classList.remove('is-open'); }

  let _wsNameTargetId = null;
  function openWsNameModal(id, currentName) {
    _wsNameTargetId = id;
    $('#wsNameModalTitle').textContent = 'Name this workspace';
    $('#wsNameInput').value = currentName || '';
    openModal('wsNameModal');
    setTimeout(() => { $('#wsNameInput').focus(); $('#wsNameInput').select(); }, 60);
  }

  async function handleNewWorkspaceClick() {
    closeWorkspacePanel();
    const ws = await createWorkspace(suggestWorkspaceName());
    await switchToWorkspace(ws.id);
    renderWorkspaceList();
    openWsNameModal(ws.id, ws.name);
  }

  /* ------------------------------------------------------------------ *
   * 10. DATA INGESTION
   * Accepts raw File objects (.json or .zip), figures out what's inside,
   * and normalizes every conversation into a consistent shape the
   * renderer can rely on — regardless of which optional fields a given
   * export happens to include.
   * ------------------------------------------------------------------ */

  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsText(file);
    });
  }

  async function extractJsonTextsFromZip(file) {
    const zip = await JSZip.loadAsync(file);
    const out = [];
    const entries = Object.values(zip.files).filter((f) => !f.dir && /\.json$/i.test(f.name));
    for (const entry of entries) {
      if (/(^|\/)projects\//i.test(entry.name)) continue;
      if (/(^|\/)users\.json$/i.test(entry.name)) continue;
      try {
        const text = await entry.async('string');
        out.push({ name: entry.name, text });
      } catch (e) { /* skip unreadable entry */ }
    }
    return out;
  }

  function looksLikeConversation(obj) {
    return obj && typeof obj === 'object' && (Array.isArray(obj.chat_messages) || Array.isArray(obj.messages));
  }

  function parseConversationsJsonText(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { return null; }
    if (Array.isArray(data)) {
      const convs = data.filter(looksLikeConversation);
      return convs.length ? convs : null;
    }
    if (looksLikeConversation(data)) return [data];
    if (data && Array.isArray(data.conversations)) {
      const convs = data.conversations.filter(looksLikeConversation);
      return convs.length ? convs : null;
    }
    return null;
  }

  function normalizeContentArray(rawContent) {
    if (Array.isArray(rawContent)) return rawContent;
    if (typeof rawContent === 'string' && rawContent) return [{ type: 'text', text: rawContent }];
    return [];
  }

  function normalizeMessage(raw) {
    const content = normalizeContentArray(raw.content);
    return {
      uuid: raw.uuid || uid(),
      sender: raw.sender === 'assistant' ? 'assistant' : (raw.sender === 'human' ? 'human' : (raw.sender || 'human')),
      created_at: raw.created_at || null,
      updated_at: raw.updated_at || raw.created_at || null,
      text: typeof raw.text === 'string' ? raw.text : '',
      content: content,
      attachments: Array.isArray(raw.attachments) ? raw.attachments : [],
      files: Array.isArray(raw.files) ? raw.files : [],
      __raw: raw,
    };
  }

  function plainTextFromContent(content) {
    return (content || [])
      .filter((c) => c && c.type === 'text' && c.text)
      .map((c) => c.text)
      .join('\n\n');
  }

  function normalizeConversation(raw) {
    const rawMessages = Array.isArray(raw.chat_messages) ? raw.chat_messages : (Array.isArray(raw.messages) ? raw.messages : []);
    const messages = rawMessages.map(normalizeMessage).sort((a, b) => {
      const ta = safeDate(a.created_at), tb = safeDate(b.created_at);
      if (ta && tb) return ta - tb;
      return 0;
    });

    let humanCount = 0, assistantCount = 0, words = 0, toolCalls = 0;
    let attachmentCount = 0, fileCount = 0, thinkingMs = 0, thinkingBlocks = 0;
    const toolUsage = {};
    let firstHumanSnippet = '';

    messages.forEach((m) => {
      if (m.sender === 'human') humanCount++;
      else if (m.sender === 'assistant') assistantCount++;
      attachmentCount += m.attachments.length;
      fileCount += m.files.length;

      m.content.forEach((c) => {
        if (!c || typeof c !== 'object') return;
        if (c.type === 'text' && c.text) {
          words += wordCount(c.text);
          if (!firstHumanSnippet && m.sender === 'human') firstHumanSnippet = c.text;
        } else if (c.type === 'thinking') {
          words += wordCount(c.thinking);
          thinkingBlocks++;
          if (c.start_timestamp && c.stop_timestamp) {
            const s = safeDate(c.start_timestamp), e = safeDate(c.stop_timestamp);
            if (s && e && e > s) thinkingMs += (e - s);
          }
        } else if (c.type === 'tool_use') {
          toolCalls++;
          const name = c.name || 'unknown';
          toolUsage[name] = (toolUsage[name] || 0) + 1;
        }
      });

      if (!firstHumanSnippet && m.sender === 'human' && m.text) firstHumanSnippet = m.text;
      if (!firstHumanSnippet && m.sender === 'human' && (m.files.length || m.attachments.length)) {
        const fc = m.files.length, ac = m.attachments.length;
        const bits = [];
        if (fc) bits.push(pluralize(fc, 'image/file'));
        if (ac) bits.push(pluralize(ac, 'attachment'));
        firstHumanSnippet = 'Sent ' + bits.join(', ');
      }
    });

    const createdAt = raw.created_at || (messages[0] && messages[0].created_at) || null;
    const updatedAt = raw.updated_at || (messages.length && messages[messages.length - 1].created_at) || createdAt;

    return {
      uuid: raw.uuid || uid(),
      name: (raw.name || '').trim(),
      summary: raw.summary || '',
      created_at: createdAt,
      updated_at: updatedAt,
      messages: messages,
      stats: {
        messageCount: messages.length, humanCount, assistantCount, words, toolCalls, toolUsage,
        attachmentCount, fileCount, thinkingBlocks, thinkingMs,
      },
      snippet: (firstHumanSnippet || '').replace(/\s+/g, ' ').trim().slice(0, 140),
      __raw: raw,
    };
  }

  function mergeConversationInto(map, conv) {
    const existing = map.get(conv.uuid);
    if (!existing || conv.messages.length >= existing.messages.length) {
      map.set(conv.uuid, conv);
      return true;
    }
    return false;
  }

  function ingestRawConversations(rawList, opts) {
    opts = opts || {};
    let added = 0, updated = 0;
    rawList.forEach((raw) => {
      const conv = normalizeConversation(raw);
      const had = state.byId.has(conv.uuid);
      if (mergeConversationInto(state.byId, conv)) {
        if (had) updated++; else added++;
      }
    });
    state.conversations = Array.from(state.byId.values());
    sortConversations();

    if (!opts.noAutoOpen && !state.activeId && state.conversations.length && state.view !== 'dashboard') {
      state.activeId = state.conversations[0].uuid;
    }

    if (!opts.silent) {
      if (!opts.noPersist) persistActiveWorkspace();
      const parts = [];
      if (added) parts.push(pluralize(added, 'new chat'));
      if (updated) parts.push(pluralize(updated, 'chat') + ' updated');
      showToast(parts.length ? parts.join(', ') + ' imported' : 'Nothing new to import', 'success');
    }

    renderAll();
    return { added, updated };
  }

  async function handleIncomingFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => /\.(json|zip)$/i.test(f.name));
    if (!files.length) {
      showToast('Drop a .json or .zip Claude export', 'error');
      return;
    }
    setLoading(true, files.length > 1 ? 'Reading ' + files.length + ' files\u2026' : 'Reading your export\u2026');
    await new Promise((r) => setTimeout(r, 30));

    let collected = [];
    let badFiles = [];

    for (const file of files) {
      try {
        if (/\.zip$/i.test(file.name)) {
          const jsons = await extractJsonTextsFromZip(file);
          let foundAny = false;
          for (const j of jsons) {
            const convs = parseConversationsJsonText(j.text);
            if (convs) { collected = collected.concat(convs); foundAny = true; }
          }
          if (!foundAny) badFiles.push(file.name);
        } else {
          const text = await readFileAsText(file);
          const convs = parseConversationsJsonText(text);
          if (convs) collected = collected.concat(convs);
          else badFiles.push(file.name);
        }
      } catch (e) {
        badFiles.push(file.name);
      }
    }

    setLoading(false);

    if (!collected.length) {
      showToast('Couldn\u2019t find any conversations in ' + (badFiles[0] || 'that file') + '. Check it\u2019s a Claude data export.', 'error', { ttl: 5000 });
      return;
    }

    if (!state.activeWorkspaceId) {
      const ws = await createWorkspace(suggestWorkspaceName());
      state.activeWorkspaceId = ws.id;
      await idbSet(ACTIVE_WORKSPACE_KEY, ws.id);
      renderWorkspacePill();
    }

    ingestRawConversations(collected);
    renderWorkspaceList();

    if (badFiles.length) {
      showToast(pluralize(badFiles.length, 'file') + ' skipped (no conversations found)', 'error');
    }
  }

  function setLoading(isOn, label) {
    const overlay = $('#loadOverlay');
    if (label) $('#loadLabel').textContent = label;
    overlay.classList.toggle('is-active', !!isOn);
  }

  /* ------------------------------------------------------------------ *
   * 11. SORTING + FILTERING
   * ------------------------------------------------------------------ */

  function sortConversations() {
    const arr = state.conversations;
    switch (state.sort) {
      case 'created_desc': arr.sort((a, b) => (safeDate(b.created_at) || 0) - (safeDate(a.created_at) || 0)); break;
      case 'created_asc': arr.sort((a, b) => (safeDate(a.created_at) || 0) - (safeDate(b.created_at) || 0)); break;
      case 'messages_desc': arr.sort((a, b) => b.stats.messageCount - a.stats.messageCount); break;
      case 'alpha': arr.sort((a, b) => (a.name || 'Untitled').localeCompare(b.name || 'Untitled')); break;
      case 'updated_desc':
      default: arr.sort((a, b) => (safeDate(b.updated_at) || 0) - (safeDate(a.updated_at) || 0));
    }
  }

  function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function highlightTerm(text, q) {
    if (!q) return escapeHtml(text);
    const esc = escapeHtml(text);
    const re = new RegExp('(' + escapeRegExp(escapeHtml(q)) + ')', 'ig');
    return esc.replace(re, '<mark>$1</mark>');
  }

  function conversationSearchHits(conv, q) {
    if (!q) return { titleHit: false, count: 0 };
    const needle = q.toLowerCase();
    let count = 0;
    const titleHit = (conv.name || 'untitled conversation').toLowerCase().includes(needle);
    conv.messages.forEach((m) => {
      m.content.forEach((c) => { if (c.type === 'text' && c.text) count += (c.text.toLowerCase().split(needle).length - 1); });
      if (m.text) count += (m.text.toLowerCase().split(needle).length - 1);
    });
    return { titleHit, count };
  }

  function applyDashFilter(filter) {
    state.dashFilter = filter;
    const banner = $('#dashFilterBanner');
    if (banner) {
      banner.style.display = filter ? 'flex' : 'none';
      if (filter) $('#dashFilterLabel').textContent = filter.label;
    }
    renderSidebar();
  }
  function clearDashFilter() { applyDashFilter(null); }

  function getVisibleConversations() {
    let list = state.conversations;
    if (state.dashFilter) {
      if (state.dashFilter.type === 'month') {
        list = list.filter((c) => {
          const d = safeDate(c.created_at);
          if (!d) return false;
          const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
          return key === state.dashFilter.value;
        });
      } else if (state.dashFilter.type === 'tool') {
        list = list.filter((c) => c.stats.toolUsage[state.dashFilter.value]);
      }
    }
    const q = state.query.trim();
    if (!q) return list;
    return list.filter((c) => {
      const hits = conversationSearchHits(c, q);
      return hits.titleHit || hits.count > 0;
    });
  }

  /* ------------------------------------------------------------------ *
   * 12. SIDEBAR RENDER
   * ------------------------------------------------------------------ */

  function renderSidebar() {
    const list = $('#convList');
    const visible = getVisibleConversations();
    const q = state.query.trim();

    $('#convCountPill').textContent = pluralize(state.conversations.length, 'chat');
    list.innerHTML = '';

    if (!state.conversations.length) {
      list.appendChild(el('div', { class: 'sidebar-empty', html: '<i class="fa-solid fa-comment-slash"></i><div>No conversations loaded yet.</div>' }));
      return;
    }
    if (!visible.length) {
      const reason = state.dashFilter ? state.dashFilter.label : ('\u201c' + escapeHtml(q) + '\u201d');
      list.appendChild(el('div', { class: 'sidebar-empty', html: '<i class="fa-solid fa-magnifying-glass"></i><div>No matches for ' + reason + '</div>' }));
      return;
    }

    visible.forEach((conv) => {
      const isActive = conv.uuid === state.activeId;
      const isEmpty = conv.stats.messageCount === 0;
      const hits = q ? conversationSearchHits(conv, q) : null;

      const item = el('div', { class: 'conv-item' + (isActive ? ' is-active' : '') + (isEmpty ? ' is-empty' : ''), attrs: { role: 'button', tabindex: '0', 'data-uuid': conv.uuid } });

      const title = conv.name || 'Untitled conversation';
      const titleHtml = q ? highlightTerm(title, q) : escapeHtml(title);
      const snippetHtml = q && hits && hits.count > 0 ? highlightTerm(conv.snippet || '\u2026', q) : escapeHtml(conv.snippet || (isEmpty ? 'No messages' : '\u2014'));

      const foot = [];
      foot.push('<span class="badge-count">' + pluralize(conv.stats.messageCount, 'msg') + '</span>');
      foot.push('<span>' + sidebarDateLabel(conv.updated_at) + '</span>');
      if (q && hits && hits.count > 0) foot.push('<span class="match-count">' + pluralize(hits.count, 'match') + '</span>');

      item.innerHTML =
        '<div class="conv-dot"></div>' +
        '<div class="conv-meta">' +
          '<div class="conv-title">' + titleHtml + '</div>' +
          '<div class="conv-snippet">' + snippetHtml + '</div>' +
          '<div class="conv-foot">' + foot.join('') + '</div>' +
        '</div>';

      item.addEventListener('click', () => openConversation(conv.uuid));
      item.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openConversation(conv.uuid); } });
      list.appendChild(item);
    });
  }

  /* ------------------------------------------------------------------ *
   * 13. MARKDOWN PIPELINE
   * marked → highlight.js for fenced code → DOMPurify to sanitize.
   * Untrusted exported text never gets a free pass into innerHTML.
   * ------------------------------------------------------------------ */

  let _markedReady = false;
  function ensureMarkedConfigured() {
    if (_markedReady || typeof marked === 'undefined') return;
    const renderer = new marked.Renderer();

    renderer.code = function (code, infostring) {
      const lang = (infostring || '').trim().split(/\s+/)[0] || '';
      const blockId = uid();
      let highlighted;
      let langLabel = lang || 'text';
      try {
        if (lang && typeof hljs !== 'undefined' && hljs.getLanguage(lang)) {
          highlighted = hljs.highlight(code, { language: lang }).value;
        } else if (typeof hljs !== 'undefined') {
          const auto = hljs.highlightAuto(code);
          highlighted = auto.value;
          langLabel = auto.language || langLabel;
        } else {
          highlighted = escapeHtml(code);
        }
      } catch (e) { highlighted = escapeHtml(code); }

      return (
        '<div class="code-block" data-raw-id="' + blockId + '">' +
          '<div class="code-block-head">' +
            '<span class="code-block-lang">' + escapeHtml(langLabel) + '</span>' +
            '<button class="copy-btn" data-copy-target="' + blockId + '"><i class="fa-regular fa-copy"></i><span>Copy</span></button>' +
          '</div>' +
          '<pre><code class="hljs">' + highlighted + '</code></pre>' +
        '</div>'
      );
    };

    renderer.link = function (href, title, text) {
      const safeHref = href || '#';
      return '<a href="' + escapeHtml(safeHref) + '" target="_blank" rel="noopener noreferrer"' + (title ? ' title="' + escapeHtml(title) + '"' : '') + '>' + text + '</a>';
    };

    marked.setOptions({ renderer: renderer, breaks: true, gfm: true, headerIds: false, mangle: false });
    _markedReady = true;
  }

  function renderMarkdown(text) {
    ensureMarkedConfigured();
    let html;
    try { html = typeof marked !== 'undefined' ? marked.parse(text || '') : escapeHtml(text || ''); }
    catch (e) { html = escapeHtml(text || ''); }
    if (typeof DOMPurify !== 'undefined') {
      html = DOMPurify.sanitize(html, { ADD_ATTR: ['target', 'data-raw-id', 'data-copy-target', 'class'], FORBID_ATTR: ['onerror', 'onload', 'onclick'] });
    }
    return html;
  }

  // Code-copy buttons and "raw input" toggles are wired once via a single
  // delegated listener in installGlobalContentDelegation() further below.

  /* ------------------------------------------------------------------ *
   * 14. COLLAPSIBLE ("xblock") MECHANICS
   * Smooth expand/collapse that still lets nested content (like a "raw
   * input" toggle inside an open tool card) grow freely without being
   * clipped — see the max-height → 'none' handoff below.
   * ------------------------------------------------------------------ */

  function wireCollapsible(xblockEl, defaultOpen) {
    const head = xblockEl.querySelector('.xblock-head');
    const body = xblockEl.querySelector('.xblock-body');
    if (!head || !body) return;

    function onOpenTransitionEnd(e) {
      if (e.propertyName !== 'max-height') return;
      body.removeEventListener('transitionend', onOpenTransitionEnd);
      if (xblockEl.classList.contains('is-open')) body.style.maxHeight = 'none';
    }
    function open() {
      xblockEl.classList.add('is-open');
      body.style.maxHeight = body.scrollHeight + 'px';
      body.addEventListener('transitionend', onOpenTransitionEnd);
    }
    function close() {
      if (body.style.maxHeight === 'none' || !body.style.maxHeight) body.style.maxHeight = body.scrollHeight + 'px';
      void body.offsetHeight;
      requestAnimationFrame(() => { xblockEl.classList.remove('is-open'); body.style.maxHeight = '0px'; });
    }
    head.addEventListener('click', () => { if (xblockEl.classList.contains('is-open')) close(); else open(); });
    head.setAttribute('role', 'button');
    head.setAttribute('tabindex', '0');
    head.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); head.click(); } });

    xblockEl.__grow = function () { if (xblockEl.classList.contains('is-open')) body.style.maxHeight = 'none'; };

    if (defaultOpen) { xblockEl.classList.add('is-open'); body.style.maxHeight = 'none'; }
    else { body.style.maxHeight = '0px'; }
  }

  function installGlobalContentDelegation() {
    document.body.addEventListener('click', (e) => {
      const copyBtn = e.target.closest('.copy-btn[data-copy-target]');
      if (copyBtn) {
        const block = copyBtn.closest('.code-block, .attach-modal-body');
        const codeEl = block ? block.querySelector('pre code') : null;
        const raw = codeEl ? codeEl.textContent : '';
        copyToClipboard(raw).then(() => {
          copyBtn.classList.add('is-copied');
          const span = copyBtn.querySelector('span');
          const prev = span.textContent;
          span.textContent = 'Copied';
          setTimeout(() => { copyBtn.classList.remove('is-copied'); span.textContent = prev; }, 1500);
        });
        return;
      }
      const rawToggle = e.target.closest('.raw-toggle');
      if (rawToggle) {
        const id = rawToggle.getAttribute('data-raw-toggle');
        const body = id ? document.getElementById(id) : null;
        if (!body) return;
        const isOpen = rawToggle.classList.toggle('is-open');
        body.style.display = isOpen ? 'block' : 'none';
        const xb = rawToggle.closest('.xblock');
        if (xb && xb.__grow) xb.__grow();
      }
    });
  }

  /* ------------------------------------------------------------------ *
   * 15. CONTENT BLOCK RENDERERS
   * One function per content "type" the export can contain. Anything
   * unrecognized degrades gracefully instead of breaking the render.
   * ------------------------------------------------------------------ */

  function buildMiniCodeBlock(code, lang) {
    code = code == null ? '' : String(code);
    let highlighted, langLabel = lang || '';
    try {
      if (lang && typeof hljs !== 'undefined' && hljs.getLanguage(lang)) highlighted = hljs.highlight(code, { language: lang }).value;
      else if (typeof hljs !== 'undefined' && code.trim()) { const auto = hljs.highlightAuto(code); highlighted = auto.value; langLabel = auto.language || langLabel; }
      else highlighted = escapeHtml(code);
    } catch (e) { highlighted = escapeHtml(code); }
    const id = uid();
    return (
      '<div class="code-block" data-raw-id="' + id + '">' +
        '<div class="code-block-head"><span class="code-block-lang">' + escapeHtml(langLabel || 'text') + '</span>' +
        '<button class="copy-btn" data-copy-target="' + id + '"><i class="fa-regular fa-copy"></i><span>Copy</span></button></div>' +
        '<pre><code class="hljs">' + highlighted + '</code></pre>' +
      '</div>'
    );
  }

  function renderRichLinkCard(link) {
    if (!link) return '';
    const favicon = link.icon_url ? '<img src="' + escapeHtml(link.icon_url) + '" alt="">' : '<i class="fa-solid fa-link" style="width:17px;text-align:center;color:var(--text-tertiary)"></i>';
    return (
      '<a class="rich-link-card" href="' + escapeHtml(link.url || '#') + '" target="_blank" rel="noopener noreferrer">' + favicon +
        '<div><div class="title">' + escapeHtml(link.title || link.url || 'Link') + '</div>' +
        (link.url ? '<div class="url">' + escapeHtml(link.url) + '</div>' : '') + '</div></a>'
    );
  }

  function renderDisplayContent(dc) {
    if (!dc || !dc.type) return '';
    if (dc.type === 'text' && dc.text) return '<div class="prose" style="font-size:13px;color:var(--text-secondary)">' + renderMarkdown(dc.text) + '</div>';
    if (dc.type === 'json_block' && dc.json_block) {
      let parsed = null;
      try { parsed = JSON.parse(dc.json_block); } catch (e) { /* fall through */ }
      const lang = parsed && parsed.language ? parsed.language : '';
      const code = parsed && parsed.code != null ? parsed.code : dc.json_block;
      return buildMiniCodeBlock(code, lang);
    }
    if (dc.type === 'table' && Array.isArray(dc.table)) {
      const rows = dc.table.map((row) => {
        const k = row && row[0] != null ? row[0] : '';
        const v = row && row[1] != null ? row[1] : '';
        return '<div class="kv-row"><span class="k">' + escapeHtml(k) + '</span><span class="v">' + escapeHtml(v) + '</span></div>';
      }).join('');
      return '<div class="kv-table">' + rows + '</div>';
    }
    if (dc.type === 'rich_link' && dc.link) return renderRichLinkCard(dc.link);
    return '';
  }

  function friendlyInputFallback(useBlock) {
    const input = useBlock.input || {};
    const keys = Object.keys(input);
    if (!keys.length) return '<div style="color:var(--text-tertiary);font-size:12px">No additional input.</div>';
    const LARGE_FIELDS = ['file_text', 'old_str', 'new_str', 'content', 'file_content', 'command'];
    const rows = keys.map((k) => {
      let v = input[k];
      if (LARGE_FIELDS.includes(k) && typeof v === 'string' && v.length > 280) v = v.slice(0, 280) + '\u2026 (' + (v.length - 280) + ' more characters \u2014 see raw input below)';
      else if (v && typeof v === 'object') v = JSON.stringify(v);
      return '<div class="kv-row"><span class="k">' + escapeHtml(k) + '</span><span class="v">' + escapeHtml(String(v)) + '</span></div>';
    }).join('');
    return '<div class="kv-table">' + rows + '</div>';
  }

  function renderStrReplaceDiff(input) {
    const lang = langForFile(input.path || '');
    return (
      (input.description ? '<div style="font-size:12px;color:var(--text-secondary);margin-bottom:10px">' + escapeHtml(input.description) + '</div>' : '') +
      '<div class="tool-section-label" style="color:var(--hue-error)">\u2212 Removed</div>' + buildMiniCodeBlock(input.old_str || '', lang) +
      '<div class="tool-section-label" style="color:var(--hue-success);margin-top:10px">+ Added</div>' + buildMiniCodeBlock(input.new_str || '', lang)
    );
  }

  function renderCreateFileBody(useBlock) {
    const input = useBlock.input || {};
    const lang = langForFile(input.path || '');
    let code = input.file_text || '';
    if (useBlock.display_content && useBlock.display_content.type === 'json_block') {
      try { const parsed = JSON.parse(useBlock.display_content.json_block); if (parsed && parsed.code != null) code = parsed.code; } catch (e) { /* keep fallback */ }
    }
    return ((input.description ? '<div style="font-size:12px;color:var(--text-secondary);margin-bottom:10px">' + escapeHtml(input.description) + '</div>' : '') + buildMiniCodeBlock(code, lang));
  }

  function renderAskUserInputBody(useBlock) {
    const qs = (useBlock.input && useBlock.input.questions) || [];
    let html = qs.map((q) => (
      '<div class="ask-question">' + escapeHtml(q.question || '') + '</div>' +
      '<div class="ask-options">' + (q.options || []).map((o) => '<span class="ask-option">' + escapeHtml(o) + '</span>').join('') + '</div>'
    )).join('');
    html += '<div class="ask-replay-note"><i class="fa-solid fa-circle-info"></i>The chosen answer appears as the next message</div>';
    return html;
  }

  function textFromToolContent(block) {
    if (!block) return '';
    if (Array.isArray(block.content)) return block.content.filter((c) => c && c.type === 'text' && c.text).map((c) => c.text).join('\n');
    return block.message || '';
  }

  function renderSearchResultCards(resultBlock) {
    const items = (resultBlock.content || []).filter((c) => c && (c.url || c.title));
    if (!items.length) return '<div style="color:var(--text-tertiary);font-size:12px">No results came back.</div>';
    return items.map((it) => {
      const favicon = it.metadata && it.metadata.favicon_url;
      const domain = it.metadata && it.metadata.site_domain;
      const snippet = (it.text || '').replace(/\s+/g, ' ').trim().slice(0, 170);
      return (
        '<a class="search-result-card" href="' + escapeHtml(it.url || '#') + '" target="_blank" rel="noopener noreferrer">' +
          (favicon ? '<img class="favicon" src="' + escapeHtml(favicon) + '" alt="">' : '<i class="fa-solid fa-globe favicon"></i>') +
          '<div class="srctext"><span class="title">' + escapeHtml(it.title || it.url) + '</span>' +
          (domain ? '<span class="domain">' + escapeHtml(domain) + '</span>' : '') +
          (snippet ? '<div class="snippet">' + escapeHtml(snippet) + '</div>' : '') + '</div></a>'
      );
    }).join('');
  }

  function renderBashResult(resultBlock) {
    const text = textFromToolContent(resultBlock);
    let parsed = null;
    try { parsed = JSON.parse(text); } catch (e) { /* not JSON, fall through */ }
    if (!parsed || typeof parsed !== 'object' || (parsed.stdout === undefined && parsed.stderr === undefined)) {
      return text ? '<div class="raw-json">' + escapeHtml(text) + '</div>' : '<div style="color:var(--text-tertiary);font-size:12px">No output.</div>';
    }
    const rc = parsed.returncode;
    let html = '';
    if (rc !== undefined) {
      const ok = rc === 0;
      html += '<span style="display:inline-flex;align-items:center;font-size:10.5px;font-family:var(--font-mono);font-weight:700;' +
        'padding:2px 9px;border-radius:999px;margin-bottom:8px;background:' + (ok ? 'var(--hue-success-bg)' : 'var(--hue-error-bg)') +
        ';color:' + (ok ? 'var(--hue-success)' : 'var(--hue-error)') + '">exit ' + rc + '</span>';
    }
    if (parsed.stdout) html += '<div class="raw-json" style="margin-top:6px">' + escapeHtml(parsed.stdout) + '</div>';
    if (parsed.stderr) html += '<div class="raw-json" style="margin-top:6px;color:var(--hue-error)">' + escapeHtml(parsed.stderr) + '</div>';
    if (!parsed.stdout && !parsed.stderr) html += '<div style="color:var(--text-tertiary);font-size:11.5px;margin-top:4px">No output.</div>';
    return html;
  }

  function renderToolResultBody(useBlock, resultBlock) {
    if (resultBlock.is_error) {
      const msg = resultBlock.message || textFromToolContent(resultBlock) || 'This tool call failed.';
      let extra = '';
      if (resultBlock.display_content && resultBlock.display_content.type === 'rich_link') extra = '<div style="margin-top:9px">' + renderRichLinkCard(resultBlock.display_content.link) + '</div>';
      return '<div class="tool-error-text"><i class="fa-solid fa-triangle-exclamation" style="margin-right:6px"></i>' + escapeHtml(msg) + '</div>' + extra;
    }
    if (useBlock.name === 'web_search') return renderSearchResultCards(resultBlock);
    if (useBlock.name === 'bash_tool') return renderBashResult(resultBlock);
    if (resultBlock.display_content && resultBlock.display_content.type === 'rich_link') return renderRichLinkCard(resultBlock.display_content.link);
    if (resultBlock.display_content && resultBlock.display_content.type === 'table') return renderDisplayContent(resultBlock.display_content);
    const text = textFromToolContent(resultBlock);
    if (!text) return '<div style="color:var(--text-tertiary);font-size:12px">No textual output.</div>';
    return '<div class="raw-json">' + escapeHtml(text) + '</div>';
  }

  function toolSubtitle(u) {
    const input = u.input || {};
    switch (u.name) {
      case 'web_search': return input.query || '';
      case 'web_fetch': return input.url || '';
      case 'view': return input.path || '';
      case 'bash_tool': return input.command ? truncateMid(input.command, 72) : (input.description || '');
      case 'create_file': return input.path || '';
      case 'str_replace': return input.path || '';
      case 'present_files': return Array.isArray(input.filepaths) ? input.filepaths.map(basename).join(', ') : '';
      case 'image_search': return input.query || '';
      default: return input.description || input.query || input.path || input.url || '';
    }
  }

  function toolStatus(useBlock, resultBlock) {
    if (!resultBlock) return 'pending';
    if (resultBlock.is_error) return 'error';
    if (useBlock.name === 'bash_tool') {
      try { const parsed = JSON.parse(textFromToolContent(resultBlock)); if (parsed && typeof parsed.returncode === 'number' && parsed.returncode !== 0) return 'error'; }
      catch (e) { /* not JSON — leave as success */ }
    }
    return 'success';
  }

  function toolBodyHtml(useBlock, resultBlock) {
    if (useBlock.name === 'ask_user_input_v0') return '<div class="tool-section">' + renderAskUserInputBody(useBlock) + '</div>';

    let html = '';
    if (useBlock.name === 'str_replace') html += '<div class="tool-section">' + renderStrReplaceDiff(useBlock.input || {}) + '</div>';
    else if (useBlock.name === 'create_file') html += '<div class="tool-section">' + renderCreateFileBody(useBlock) + '</div>';
    else if (useBlock.name !== 'web_search') {
      const dcHtml = renderDisplayContent(useBlock.display_content);
      html += '<div class="tool-section">' + (dcHtml || friendlyInputFallback(useBlock)) + '</div>';
    }

    if (resultBlock) html += '<div class="tool-section"><div class="tool-section-label">Result</div>' + renderToolResultBody(useBlock, resultBlock) + '</div>';
    else html += '<div class="tool-section" style="color:var(--text-tertiary);font-size:11.5px">No result recorded for this call.</div>';

    const rawId = uid();
    html += (
      '<div class="raw-toggle" data-raw-toggle="' + rawId + '"><i class="fa-solid fa-chevron-right"></i><span>Raw input JSON</span></div>' +
      '<div class="raw-json" id="' + rawId + '" style="display:none;margin-top:8px">' + escapeHtml(JSON.stringify(useBlock.input || {}, null, 2)) + '</div>'
    );
    return html;
  }

  function renderToolXBlock(useBlock, resultBlock) {
    const meta = pickToolMeta(useBlock.name);
    const status = toolStatus(useBlock, resultBlock);
    const iconHtml = useBlock.integration_icon_url ? '<img src="' + escapeHtml(useBlock.integration_icon_url) + '" alt="">' : '<i class="' + meta.icon + '"></i>';
    const title = escapeHtml(useBlock.message || meta.label);
    const subtitle = toolSubtitle(useBlock);

    const wrap = el('div', { class: 'xblock kind-tool status-' + status });
    wrap.innerHTML =
      '<div class="xblock-head">' +
        '<div class="xblock-icon">' + iconHtml + '</div>' +
        '<div class="xblock-title-wrap"><div class="xblock-title">' + title + '</div>' +
        (subtitle ? '<div class="xblock-subtitle">' + escapeHtml(subtitle) + '</div>' : '') + '</div>' +
        '<i class="fa-solid fa-chevron-down xblock-chev"></i>' +
      '</div>' +
      '<div class="xblock-body"><div class="xblock-body-inner">' + toolBodyHtml(useBlock, resultBlock) + '</div></div>';
    wireCollapsible(wrap, state.settings.toolDefaultOpen === 'expanded');
    return wrap;
  }

  function renderThinkingXBlock(block) {
    const dur = durationLabel(block.start_timestamp, block.stop_timestamp);
    const title = dur ? ('Thought for ' + dur) : 'Thought process';
    let subtitle = '';
    if (Array.isArray(block.summaries) && block.summaries.length) subtitle = block.summaries.map((s) => s && s.summary).filter(Boolean).join(' \u00b7 ');
    if (!subtitle && block.thinking) subtitle = block.thinking.replace(/\s+/g, ' ').trim().slice(0, 100);

    const wrap = el('div', { class: 'xblock kind-thinking' });
    wrap.innerHTML =
      '<div class="xblock-head">' +
        '<div class="xblock-icon"><i class="fa-solid fa-brain"></i></div>' +
        '<div class="xblock-title-wrap"><div class="xblock-title">' + escapeHtml(title) + '</div>' +
        (subtitle ? '<div class="xblock-subtitle">' + escapeHtml(subtitle) + '</div>' : '') + '</div>' +
        '<i class="fa-solid fa-chevron-down xblock-chev"></i>' +
      '</div>' +
      '<div class="xblock-body"><div class="xblock-body-inner"><div class="prose">' + renderMarkdown(block.thinking || '') + '</div></div></div>';
    wireCollapsible(wrap, state.settings.thinkDefaultOpen === 'expanded');
    return wrap;
  }

  function renderCitationsRow(citations) {
    if (!Array.isArray(citations) || !citations.length) return '';
    const seen = new Set();
    const chips = citations
      .filter((c) => c && (c.url || c.source_url) && !seen.has(c.url || c.source_url) && seen.add(c.url || c.source_url))
      .map((c) => {
        const url = c.url || c.source_url;
        const title = c.title || c.source_title || url;
        return (
          '<a class="citation-chip" href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer">' +
            (c.icon_url ? '<img src="' + escapeHtml(c.icon_url) + '" alt="">' : '<i class="fa-solid fa-link" style="font-size:10px;color:var(--text-tertiary)"></i>') +
            '<span>' + escapeHtml(title) + '</span></a>'
        );
      }).join('');
    return chips ? '<div class="citations-row">' + chips + '</div>' : '';
  }

  /* ------------------------------------------------------------------ *
   * 16. FILE CHIPS + ATTACHMENT PREVIEW MODAL
   * Clicking a chip that has actual content opens a modal — it never
   * grows inline in the thread (that was the old, oversized behavior).
   * ------------------------------------------------------------------ */

  let _attachModalRawContent = '';

  function openAttachmentModal(name, content, fileType) {
    const icon = iconForFile(name, fileType);
    $('#attachModalIcon').innerHTML = '<i class="' + icon + '"></i>';
    $('#attachModalName').textContent = name || 'Untitled file';
    $('#attachModalSub').textContent = pluralize(wordCount(content), 'word') + '  \u00b7  ' + formatBytes(content.length);
    const lang = langForFile(name);
    let highlighted;
    try { highlighted = (lang && typeof hljs !== 'undefined' && hljs.getLanguage(lang)) ? hljs.highlight(content, { language: lang }).value : escapeHtml(content); }
    catch (e) { highlighted = escapeHtml(content); }
    $('#attachModalBody').innerHTML = '<pre><code class="hljs">' + highlighted + '</code></pre>';
    _attachModalRawContent = content || '';
    openModal('attachModal');
  }

  function renderAttachmentChip(att) {
    const hasPreview = !!att.extracted_content;
    const chip = el('div', { class: 'file-chip' + (hasPreview ? '' : ' no-preview') });
    const icon = iconForFile(att.file_name, att.file_type);
    chip.innerHTML =
      '<div class="file-icon"><i class="' + icon + '"></i></div>' +
      '<div class="file-meta">' +
        '<div class="file-name">' + escapeHtml(att.file_name || 'Untitled file') + '</div>' +
        '<div class="file-sub">' + (formatBytes(att.file_size) || (att.file_type || 'file')) + '</div>' +
      '</div>' +
      (hasPreview ? '<i class="fa-solid fa-up-right-and-down-left-from-center file-caret"></i>' : '');
    if (hasPreview) chip.addEventListener('click', () => openAttachmentModal(att.file_name, att.extracted_content, att.file_type));
    return chip;
  }

  function renderFileRefChip(f) {
    const isImageLike = !f.file_name;
    const icon = isImageLike ? 'fa-solid fa-image' : iconForFile(f.file_name);
    const chip = el('div', { class: 'file-chip no-preview' });
    chip.innerHTML =
      '<div class="file-icon"><i class="' + icon + '"></i></div>' +
      '<div class="file-meta">' +
        '<div class="file-name">' + escapeHtml(f.file_name || 'Image attachment') + '</div>' +
        '<div class="file-sub">Not stored in the export</div>' +
      '</div>';
    return chip;
  }

  function renderFilesRow(message) {
    if (!message.attachments.length && !message.files.length) return null;
    const wrap = el('div', { class: 'files-row' });
    message.attachments.forEach((a) => wrap.appendChild(renderAttachmentChip(a)));
    message.files.forEach((f) => wrap.appendChild(renderFileRefChip(f)));
    return wrap;
  }

  /* ------------------------------------------------------------------ *
   * 17. MESSAGE + THREAD ASSEMBLY
   * ------------------------------------------------------------------ */

  function renderMessageBlocks(msg) {
    const frag = document.createDocumentFragment();
    const content = (msg.content && msg.content.length) ? msg.content : (msg.text ? [{ type: 'text', text: msg.text }] : []);

    const resultsByUseId = {};
    content.forEach((c) => { if (c && c.type === 'tool_result' && c.tool_use_id) resultsByUseId[c.tool_use_id] = c; });
    const consumed = new Set();

    let renderedAny = false;
    content.forEach((c) => {
      if (!c || typeof c !== 'object') return;
      if (c.type === 'text' && c.text) {
        const div = el('div', { class: 'prose' });
        div.innerHTML = renderMarkdown(c.text) + renderCitationsRow(c.citations);
        frag.appendChild(div);
        renderedAny = true;
      } else if (c.type === 'thinking' && c.thinking) {
        frag.appendChild(renderThinkingXBlock(c));
        renderedAny = true;
      } else if (c.type === 'tool_use') {
        const result = resultsByUseId[c.id];
        if (result) consumed.add(c.id);
        frag.appendChild(renderToolXBlock(c, result));
        renderedAny = true;
      } else if (c.type === 'tool_result') {
        if (consumed.has(c.tool_use_id)) return;
        frag.appendChild(renderToolXBlock({ name: c.name, input: {}, message: 'Tool result' }, c));
        renderedAny = true;
      }
    });

    if (!renderedAny) {
      frag.appendChild(el('div', { class: 'prose', html: '<span style="color:var(--text-tertiary);font-style:italic">This message had no readable content.</span>' }));
    }
    return frag;
  }

  function renderMessage(msg, index) {
    const isHuman = msg.sender === 'human';
    const wrapper = el('div', { class: 'msg ' + (isHuman ? 'msg-human' : 'msg-assistant') });
    wrapper.style.animationDelay = Math.min(index * 22, 240) + 'ms';
    wrapper.setAttribute('data-msg-uuid', msg.uuid);

    if (!isHuman) wrapper.appendChild(el('div', { class: 'msg-avatar is-assistant', html: '<img src="assets/favicon.svg" alt="">' }));

    const col = el('div', { class: 'msg-col' });
    const senderRow = el('div', { class: 'msg-sender-row' });
    senderRow.innerHTML = '<span class="sender-name">' + (isHuman ? 'You' : 'Claude') + '</span><span class="msg-time">' + formatDateFull(msg.created_at) + '</span>';
    col.appendChild(senderRow);

    if (isHuman) {
      const bubble = el('div', { class: 'bubble-human' });
      const proseDiv = el('div', { class: 'prose' });
      const textContent = plainTextFromContent(msg.content) || msg.text || '';
      proseDiv.innerHTML = textContent ? renderMarkdown(textContent) : '<span style="color:var(--text-tertiary);font-style:italic">No text \u2014 see attached files below</span>';
      bubble.appendChild(proseDiv);
      col.appendChild(bubble);
    } else {
      const blocks = el('div', { class: 'msg-blocks' });
      blocks.appendChild(renderMessageBlocks(msg));
      col.appendChild(blocks);
    }

    const filesRow = renderFilesRow(msg);
    if (filesRow) col.appendChild(filesRow);

    const actionsRow = el('div', { class: 'msg-actions-row' });
    const copyBtn = el('button', { class: 'icon-btn', attrs: { 'aria-label': 'Copy message text', title: 'Copy text' }, html: '<i class="fa-regular fa-copy"></i>' });
    copyBtn.addEventListener('click', () => {
      const text = plainTextFromContent(msg.content) || msg.text || '';
      copyToClipboard(text).then(() => showToast('Copied to clipboard', 'success', { ttl: 1500 }));
    });
    actionsRow.appendChild(copyBtn);
    col.appendChild(actionsRow);

    wrapper.appendChild(col);
    return wrapper;
  }

  function renderThread(conv) {
    const inner = $('#threadInner');
    inner.innerHTML = '';
    if (!conv.messages.length) {
      inner.appendChild(el('div', { class: 'empty-conv-state', attrs: { style: 'height:60vh' }, html: '<i class="fa-solid fa-comment-slash"></i><span>This conversation has no messages.</span>' }));
      return;
    }
    conv.messages.forEach((msg, i) => inner.appendChild(renderMessage(msg, i)));
  }

  /* ------------------------------------------------------------------ *
   * 18. VIEW SWITCHING + CONVERSATION HEADER
   * ------------------------------------------------------------------ */

  function setView(view) {
    state.view = view;
    $('#emptyState').style.display = view === 'empty' ? 'flex' : 'none';
    $('#convView').style.display = view === 'conv' ? 'flex' : 'none';
    $('#noConvState').style.display = view === 'noconv' ? 'flex' : 'none';
    $('#dashView').style.display = view === 'dashboard' ? 'block' : 'none';
    $('#dashboardToggle').classList.toggle('is-active', view === 'dashboard');
  }

  function renderConvHeader(conv) {
    $('#convTitle').textContent = conv.name || 'Untitled conversation';
    const meta = [pluralize(conv.stats.messageCount, 'message')];
    meta.push('Started ' + formatDateShort(conv.created_at));
    if (conv.updated_at && conv.updated_at !== conv.created_at) meta.push('Updated ' + relativeTime(conv.updated_at));
    if (conv.stats.toolCalls) meta.push(pluralize(conv.stats.toolCalls, 'tool call'));
    $('#convMeta').textContent = meta.join('   \u00b7   ');
  }

  function openConversation(uuid) {
    const conv = state.byId.get(uuid);
    if (!conv) return;
    state.activeId = uuid;
    setView('conv');
    renderConvHeader(conv);
    renderThread(conv);
    closeFind();
    $('#threadScroll').scrollTop = 0;
    renderSidebar();
    closeMobileSidebar();
  }

  function renderAll() {
    renderSidebar();
    if (!state.conversations.length) { setView('empty'); return; }
    if (state.view === 'dashboard') { renderDashboard(); return; }
    if (state.activeId && state.byId.has(state.activeId)) openConversation(state.activeId);
    else setView('noconv');
  }

  function exitDashboardToList() {
    if (state.activeId && state.byId.has(state.activeId)) openConversation(state.activeId);
    else setView(state.conversations.length ? 'noconv' : 'empty');
  }

  /* ------------------------------------------------------------------ *
   * 19. MOBILE SIDEBAR DRAWER
   * ------------------------------------------------------------------ */

  function openMobileSidebar() { $('#sidebar').classList.add('is-open'); $('#mobileBackdrop').classList.add('is-visible'); }
  function closeMobileSidebar() { $('#sidebar').classList.remove('is-open'); $('#mobileBackdrop').classList.remove('is-visible'); }

  /* ------------------------------------------------------------------ *
   * 20. IN-CONVERSATION FIND
   * ------------------------------------------------------------------ */

  function collectFindTargets() { return $$('#threadInner .prose, #threadInner .xblock-title, #threadInner .xblock-subtitle'); }
  function updateFindStatus() {
    const n = state.find.matches.length;
    $('#inConvMatchStatus').textContent = n ? (state.find.index + 1) + ' / ' + n : (state.find.query ? 'No matches' : '');
  }
  function gotoFindMatch(i) {
    const m = state.find.matches;
    if (!m.length) return;
    state.find.index = ((i % m.length) + m.length) % m.length;
    const target = m[state.find.index];
    $$('.is-find-flash').forEach((n) => n.classList.remove('is-find-flash'));
    const xb = target.closest('.xblock');
    if (xb && !xb.classList.contains('is-open')) { const head = xb.querySelector('.xblock-head'); if (head) head.click(); }
    const flashTarget = target.closest('.msg') || target;
    flashTarget.classList.add('is-find-flash');
    setTimeout(() => { if (target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, xb ? 80 : 0);
    updateFindStatus();
  }
  function runFind(query) {
    state.find.query = query;
    if (!query) { state.find.matches = []; state.find.index = -1; $$('.is-find-flash').forEach((n) => n.classList.remove('is-find-flash')); updateFindStatus(); return; }
    const needle = query.toLowerCase();
    state.find.matches = collectFindTargets().filter((t) => t.textContent.toLowerCase().includes(needle));
    state.find.index = state.find.matches.length ? 0 : -1;
    updateFindStatus();
    if (state.find.matches.length) gotoFindMatch(0);
  }
  function openFind() {
    if (state.view !== 'conv') return;
    $('#inConvSearch').classList.add('is-active');
    $('#inConvSearchInput').focus();
    $('#inConvSearchInput').select();
  }
  function closeFind() {
    $('#inConvSearch').classList.remove('is-active');
    $('#inConvSearchInput').value = '';
    state.find.query = ''; state.find.matches = []; state.find.index = -1;
    $$('.is-find-flash').forEach((n) => n.classList.remove('is-find-flash'));
    updateFindStatus();
  }

  /* ------------------------------------------------------------------ *
   * 21. DASHBOARD / INSIGHTS
   * ------------------------------------------------------------------ */

  function formatCompactNumber(n) {
    if (n < 1000) return String(n);
    if (n < 1000000) return (n / 1000).toFixed(n < 10000 ? 1 : 0) + 'k';
    return (n / 1000000).toFixed(1) + 'M';
  }

  function computeGlobalStats() {
    const convs = state.conversations;
    let totalMessages = 0, humanMsgs = 0, assistantMsgs = 0, totalWords = 0, totalTools = 0;
    let totalAttachments = 0, totalFiles = 0, totalThinkingMs = 0, totalThinkingBlocks = 0;
    const toolTotals = {};
    const monthCounts = {};
    let longest = null, mostTools = null, earliest = null, latest = null;

    convs.forEach((c) => {
      totalMessages += c.stats.messageCount;
      humanMsgs += c.stats.humanCount;
      assistantMsgs += c.stats.assistantCount;
      totalWords += c.stats.words;
      totalTools += c.stats.toolCalls;
      totalAttachments += c.stats.attachmentCount;
      totalFiles += c.stats.fileCount;
      totalThinkingMs += c.stats.thinkingMs;
      totalThinkingBlocks += c.stats.thinkingBlocks;
      Object.entries(c.stats.toolUsage).forEach(([name, n]) => { toolTotals[name] = (toolTotals[name] || 0) + n; });

      if (!longest || c.stats.messageCount > longest.stats.messageCount) longest = c;
      if (!mostTools || c.stats.toolCalls > mostTools.stats.toolCalls) mostTools = c;

      const cd = safeDate(c.created_at);
      if (cd) {
        if (!earliest || cd < safeDate(earliest.created_at)) earliest = c;
        if (!latest || cd > safeDate(latest.created_at)) latest = c;
        const key = cd.getFullYear() + '-' + String(cd.getMonth() + 1).padStart(2, '0');
        monthCounts[key] = (monthCounts[key] || 0) + c.stats.messageCount;
      }
    });

    return {
      convCount: convs.length, totalMessages, humanMsgs, assistantMsgs, totalWords, totalTools,
      totalAttachments, totalFiles, totalThinkingMs, totalThinkingBlocks, toolTotals, monthCounts,
      longest, mostTools, earliest, latest, avgThinkingMs: totalThinkingBlocks ? totalThinkingMs / totalThinkingBlocks : 0,
    };
  }

  function buildActivityPanel(stats) {
    const panel = el('div', { class: 'dash-panel', html: '<h3><i class="fa-solid fa-chart-column"></i>Activity over time</h3>' });
    const months = Object.keys(stats.monthCounts).sort();
    const recent = months.slice(-12);
    const chart = el('div', { class: 'activity-chart' });
    if (!recent.length) {
      chart.innerHTML = '<div style="color:var(--text-tertiary);font-size:12px">Not enough dated messages to chart yet.</div>';
    } else {
      const max = Math.max(1, ...recent.map((k) => stats.monthCounts[k]));
      recent.forEach((key) => {
        const m = parseInt(key.split('-')[1], 10);
        const count = stats.monthCounts[key];
        const pct = Math.max(4, Math.round((count / max) * 100));
        const isFiltered = state.dashFilter && state.dashFilter.type === 'month' && state.dashFilter.value === key;
        const wrap = el('div', { class: 'activity-bar-wrap' + (isFiltered ? ' is-filtered' : '') });
        wrap.innerHTML = '<div class="activity-bar" style="height:' + pct + '%" data-tip="' + count + ' messages"></div><div class="activity-bar-label">' + MONTH_LABELS[m - 1] + '</div>';
        wrap.addEventListener('click', () => {
          const nowFiltered = state.dashFilter && state.dashFilter.type === 'month' && state.dashFilter.value === key;
          if (nowFiltered) clearDashFilter();
          else { applyDashFilter({ type: 'month', value: key, label: MONTH_LABELS[m - 1] + ' ' + key.split('-')[0] }); exitDashboardToList(); }
        });
        chart.appendChild(wrap);
      });
    }
    panel.appendChild(chart);
    panel.appendChild(el('div', { class: 'panel-hint', text: 'Click a bar to filter the sidebar to that month.' }));
    return panel;
  }

  function buildSenderPanel(stats) {
    const panel = el('div', { class: 'dash-panel', html: '<h3><i class="fa-solid fa-circle-half-stroke"></i>Who said more</h3>' });
    const total = stats.humanMsgs + stats.assistantMsgs || 1;
    const humanPct = Math.round((stats.humanMsgs / total) * 100);
    const wrap = el('div', { class: 'donut-wrap' });
    const donut = el('div', { attrs: { style:
      'width:104px;height:104px;border-radius:50%;flex-shrink:0;' +
      'background:conic-gradient(var(--accent-primary) 0% ' + humanPct + '%, var(--hue-thinking) ' + humanPct + '% 100%);' +
      'display:flex;align-items:center;justify-content:center;'
    } });
    donut.innerHTML = '<div style="width:60px;height:60px;border-radius:50%;background:var(--bg-surface-2);display:flex;align-items:center;justify-content:center;font-family:var(--font-mono);font-size:12.5px;font-weight:700;color:var(--text-primary)">' + humanPct + '%</div>';
    const legend = el('div', { class: 'donut-legend', html:
      '<div class="donut-legend-item"><span class="dot" style="background:var(--accent-primary)"></span>You&nbsp;<b>' + stats.humanMsgs + '</b></div>' +
      '<div class="donut-legend-item"><span class="dot" style="background:var(--hue-thinking)"></span>Claude&nbsp;<b>' + stats.assistantMsgs + '</b></div>'
    });
    wrap.appendChild(donut); wrap.appendChild(legend);
    panel.appendChild(wrap);
    return panel;
  }

  function buildToolsPanel(stats) {
    const panel = el('div', { class: 'dash-panel', html: '<h3><i class="fa-solid fa-toolbox"></i>Most-used tools</h3>' });
    const entries = Object.entries(stats.toolTotals).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const list = el('div', { class: 'bar-list' });
    if (!entries.length) {
      list.innerHTML = '<div style="color:var(--text-tertiary);font-size:12px">No tool calls recorded in this set.</div>';
    } else {
      const max = entries[0][1];
      entries.forEach(([name, count]) => {
        const meta = pickToolMeta(name);
        const pct = Math.max(6, Math.round((count / max) * 100));
        const isFiltered = state.dashFilter && state.dashFilter.type === 'tool' && state.dashFilter.value === name;
        const row = el('div', { class: 'bar-list-row' + (isFiltered ? ' is-filtered' : '') });
        row.innerHTML =
          '<div class="bl-icon"><i class="' + meta.icon + '"></i></div>' +
          '<div class="bl-text"><div class="bl-name"><span>' + escapeHtml(name) + '</span><span class="bl-count">' + count + '</span></div>' +
          '<div class="bl-track"><div class="bl-fill" style="width:' + pct + '%"></div></div></div>';
        row.addEventListener('click', () => {
          const nowFiltered = state.dashFilter && state.dashFilter.type === 'tool' && state.dashFilter.value === name;
          if (nowFiltered) clearDashFilter();
          else { applyDashFilter({ type: 'tool', value: name, label: 'Used ' + name }); exitDashboardToList(); }
        });
        list.appendChild(row);
      });
    }
    panel.appendChild(list);
    if (entries.length) panel.appendChild(el('div', { class: 'panel-hint', text: 'Click a tool to filter the sidebar to chats that used it.' }));
    return panel;
  }

  function buildFactsPanel(stats) {
    const panel = el('div', { class: 'dash-panel', html: '<h3><i class="fa-solid fa-sparkles"></i>Fun facts</h3>' });
    const grid = el('div', { class: 'fact-grid' });
    const facts = [];
    if (stats.longest) facts.push({ label: 'Longest chat', value: (stats.longest.name || 'Untitled') + ' \u2014 ' + stats.longest.stats.messageCount + ' msgs', uuid: stats.longest.uuid, icon: 'fa-solid fa-ruler' });
    if (stats.mostTools && stats.mostTools.stats.toolCalls > 0) facts.push({ label: 'Most tool calls', value: (stats.mostTools.name || 'Untitled') + ' \u2014 ' + stats.mostTools.stats.toolCalls, uuid: stats.mostTools.uuid, icon: 'fa-solid fa-bolt' });
    if (stats.earliest) facts.push({ label: 'First conversation', value: formatDateShort(stats.earliest.created_at), uuid: stats.earliest.uuid, icon: 'fa-solid fa-seedling' });
    if (stats.latest) facts.push({ label: 'Most recent', value: formatDateShort(stats.latest.created_at), uuid: stats.latest.uuid, icon: 'fa-solid fa-clock' });
    facts.push({ label: 'Avg. thinking time', value: msToLabel(stats.avgThinkingMs) || '\u2014', icon: 'fa-solid fa-brain' });
    facts.push({ label: 'Files & attachments', value: (stats.totalAttachments + stats.totalFiles) + ' total', icon: 'fa-solid fa-paperclip' });

    facts.forEach((f) => {
      const card = el('div', { class: 'fact-card' });
      card.innerHTML = '<div class="fact-label"><i class="' + f.icon + '"></i>' + escapeHtml(f.label) + '</div><div class="fact-value">' + escapeHtml(String(f.value)) + '</div>';
      if (f.uuid) card.addEventListener('click', () => openConversation(f.uuid));
      grid.appendChild(card);
    });
    panel.appendChild(grid);
    return panel;
  }

  function renderDashboard() {
    const stats = computeGlobalStats();
    const inner = $('#dashInner');
    inner.innerHTML = '';

    inner.appendChild(el('div', { class: 'dash-head', html:
      '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap">' +
        '<div><h1>Insights</h1><p>' + escapeHtml(currentWorkspaceName()) + ' \u00b7 ' + pluralize(stats.convCount, 'conversation') + '</p></div>' +
        '<button class="btn btn-outline btn-sm" id="dashExportAllBtn"><i class="fa-solid fa-download"></i><span>Export</span></button>' +
      '</div>',
    }));

    const statGrid = el('div', { class: 'stat-grid' });
    [
      { icon: 'fa-solid fa-comments', hue: 'var(--accent-text)', bg: 'var(--accent-light)', value: stats.convCount, label: 'Conversations' },
      { icon: 'fa-solid fa-message', hue: 'var(--hue-info)', bg: 'var(--hue-info-bg)', value: stats.totalMessages, label: 'Total messages' },
      { icon: 'fa-solid fa-pen-nib', hue: 'var(--hue-success)', bg: 'var(--hue-success-bg)', value: formatCompactNumber(stats.totalWords), label: 'Words exchanged' },
      { icon: 'fa-solid fa-screwdriver-wrench', hue: 'var(--hue-thinking)', bg: 'var(--hue-thinking-bg)', value: stats.totalTools, label: 'Tool calls' },
    ].forEach((c) => {
      statGrid.appendChild(el('div', { class: 'stat-card', html:
        '<div class="stat-icon" style="color:' + c.hue + ';background:' + c.bg + '"><i class="' + c.icon + '"></i></div>' +
        '<div class="stat-value">' + c.value + '</div><div class="stat-label">' + c.label + '</div>',
      }));
    });
    inner.appendChild(statGrid);

    const row1 = el('div', { class: 'dash-row' });
    row1.appendChild(buildActivityPanel(stats));
    row1.appendChild(buildSenderPanel(stats));
    inner.appendChild(row1);

    const row2 = el('div', { class: 'dash-row' });
    row2.appendChild(buildToolsPanel(stats));
    row2.appendChild(buildFactsPanel(stats));
    inner.appendChild(row2);
  }

  /* ------------------------------------------------------------------ *
   * 22. EXPORT — Markdown / plain text / styled standalone HTML / JSON
   * ------------------------------------------------------------------ */

  function conversationToMarkdown(conv) {
    const lines = [];
    lines.push('# ' + (conv.name || 'Untitled conversation'));
    lines.push('', '*Exported from Claudex \u00b7 ' + pluralize(conv.stats.messageCount, 'message') + ' \u00b7 started ' + formatDateFull(conv.created_at) + '*', '', '---');
    conv.messages.forEach((m) => {
      lines.push('', '## ' + (m.sender === 'human' ? 'You' : 'Claude'));
      lines.push('*' + formatDateFull(m.created_at) + '*', '');
      const content = (m.content && m.content.length) ? m.content : (m.text ? [{ type: 'text', text: m.text }] : []);
      content.forEach((c) => {
        if (c.type === 'text' && c.text) lines.push(c.text, '');
        else if (c.type === 'thinking' && c.thinking) {
          const dur = durationLabel(c.start_timestamp, c.stop_timestamp);
          lines.push('<details><summary>Thought' + (dur ? ' for ' + dur : '') + '</summary>', '', c.thinking, '', '</details>', '');
        } else if (c.type === 'tool_use') {
          const meta = pickToolMeta(c.name);
          const sub = toolSubtitle(c);
          lines.push('> **' + (c.message || meta.label) + '** \u00b7 `' + c.name + '`' + (sub ? ' \u2014 ' + sub.replace(/\n/g, ' ') : ''), '');
        }
      });
      if (m.attachments.length || m.files.length) {
        const names = m.attachments.map((a) => a.file_name || 'file').concat(m.files.map((f) => f.file_name || 'image'));
        lines.push('*Attached: ' + names.join(', ') + '*', '');
      }
    });
    return lines.join('\n');
  }

  function conversationToPlainText(conv) {
    const lines = [(conv.name || 'Untitled conversation').toUpperCase(), ''];
    conv.messages.forEach((m) => {
      lines.push((m.sender === 'human' ? 'YOU' : 'CLAUDE') + '   (' + formatDateFull(m.created_at) + ')');
      const text = plainTextFromContent(m.content) || m.text || '';
      if (text) lines.push(text);
      const toolLabels = (m.content || []).filter((c) => c.type === 'tool_use').map((c) => pickToolMeta(c.name).label);
      if (toolLabels.length) lines.push('[' + toolLabels.join(', ') + ']');
      lines.push('', '-'.repeat(44), '');
    });
    return lines.join('\n');
  }

  // Minimal, fully self-contained stylesheet for standalone exports — no
  // external CSS files, just enough of the app's own warm look to feel
  // unmistakably "from Claudex" when opened on its own later.
  const STANDALONE_CSS =
    'body{margin:0;background:#F7F5F0;color:#2B2722;font-family:Inter,system-ui,-apple-system,sans-serif;line-height:1.6;}' +
    '.doc{max-width:720px;margin:0 auto;padding:40px 24px 80px;}' +
    '.doc-header{margin-bottom:28px;border-bottom:1px solid #E6E1D6;padding-bottom:18px;}' +
    '.doc-header h1{font-family:Sora,Inter,sans-serif;font-size:24px;margin:0 0 6px;color:#201C18;}' +
    '.doc-meta{font-size:12.5px;color:#978F82;}' +
    'h2{font-family:Sora,Inter,sans-serif;font-size:16px;margin:30px 0 14px;color:#201C18;}' +
    '.doc-msg{margin-bottom:22px;}' +
    '.doc-sender{font-size:12px;font-weight:700;color:#6B6459;margin-bottom:6px;}' +
    '.doc-sender .doc-time{font-weight:400;color:#978F82;margin-left:8px;font-family:monospace;font-size:11px;}' +
    '.doc-msg.human .doc-prose{background:#EFEAE0;border:1px solid #E6E1D6;border-radius:13px;padding:11px 15px;display:inline-block;max-width:88%;}' +
    '.doc-prose{font-size:14.5px;}' +
    '.doc-prose p{margin:0.6em 0;} .doc-prose pre{background:#FFFFFF;border:1px solid #E6E1D6;border-radius:8px;padding:12px 14px;overflow-x:auto;font-size:12.5px;}' +
    '.doc-prose code{font-family:monospace;background:#EFEAE0;padding:0.1em 0.35em;border-radius:4px;font-size:0.9em;}' +
    '.doc-prose pre code{background:none;padding:0;}' +
    '.doc-think{background:#F4F1FB;border:1px solid #E3DCF5;border-radius:10px;padding:10px 13px;margin:10px 0;font-size:13px;color:#564A6E;}' +
    '.doc-think-label{font-weight:700;font-size:11px;text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px;color:#8C7AA8;}' +
    '.doc-tool{background:#F0EDE5;border:1px solid #E6E1D6;border-radius:10px;padding:9px 13px;margin:10px 0;font-size:12.5px;}' +
    '.doc-tool code{font-family:monospace;font-size:11px;color:#978F82;}' +
    '.doc-files{font-size:11.5px;color:#978F82;font-style:italic;margin-top:6px;}' +
    '.doc-stats{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0 26px;}' +
    '.doc-stat{flex:1;min-width:120px;background:#F0EDE5;border-radius:10px;padding:14px 16px;}' +
    '.doc-stat-value{font-family:Sora,sans-serif;font-size:22px;font-weight:700;color:#201C18;}' +
    '.doc-stat-label{font-size:11.5px;color:#978F82;margin-top:3px;}' +
    '.doc-bars{display:flex;flex-direction:column;gap:10px;margin-bottom:24px;}' +
    '.doc-bar-name{font-size:12.5px;font-weight:600;display:flex;justify-content:space-between;margin-bottom:4px;}' +
    '.doc-bar-name span{color:#978F82;font-weight:400;font-family:monospace;}' +
    '.doc-bar-track{height:6px;background:#E6E1D6;border-radius:99px;overflow:hidden;}' +
    '.doc-bar-fill{height:100%;background:#C2683F;border-radius:99px;}' +
    '.doc-facts{display:grid;grid-template-columns:1fr 1fr;gap:10px;}' +
    '.doc-fact{background:#F0EDE5;border-radius:10px;padding:11px 14px;}' +
    '.doc-fact-label{font-size:10.5px;color:#978F82;} .doc-fact-value{font-size:13px;font-weight:700;margin-top:4px;}' +
    '@media(max-width:600px){.doc-facts{grid-template-columns:1fr;}}';

  function standaloneHtmlShell(title, bodyHtml) {
    return (
      '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
      '<title>' + escapeHtml(title) + '</title>' +
      '<link rel="preconnect" href="https://fonts.googleapis.com">' +
      '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@600;700&display=swap" rel="stylesheet">' +
      '<style>' + STANDALONE_CSS + '</style></head><body><div class="doc">' + bodyHtml + '</div></body></html>'
    );
  }

  function conversationToStandaloneHtml(conv) {
    let body = '<div class="doc-header"><h1>' + escapeHtml(conv.name || 'Untitled conversation') + '</h1>' +
      '<div class="doc-meta">' + pluralize(conv.stats.messageCount, 'message') + ' \u00b7 ' + escapeHtml(formatDateFull(conv.created_at)) + ' \u00b7 exported from Claudex</div></div>';

    conv.messages.forEach((m) => {
      const isHuman = m.sender === 'human';
      body += '<div class="doc-msg ' + (isHuman ? 'human' : 'assistant') + '">';
      body += '<div class="doc-sender">' + (isHuman ? 'You' : 'Claude') + '<span class="doc-time">' + escapeHtml(formatDateFull(m.created_at)) + '</span></div>';
      const content = (m.content && m.content.length) ? m.content : (m.text ? [{ type: 'text', text: m.text }] : []);
      let any = false;
      content.forEach((c) => {
        if (c.type === 'text' && c.text) { body += '<div class="doc-prose">' + renderMarkdown(c.text) + '</div>'; any = true; }
        else if (c.type === 'thinking' && c.thinking) {
          const dur = durationLabel(c.start_timestamp, c.stop_timestamp);
          body += '<div class="doc-think"><div class="doc-think-label">Thinking' + (dur ? ' \u00b7 ' + escapeHtml(dur) : '') + '</div><div class="doc-prose">' + renderMarkdown(c.thinking) + '</div></div>';
          any = true;
        } else if (c.type === 'tool_use') {
          const meta = pickToolMeta(c.name);
          body += '<div class="doc-tool"><strong>' + escapeHtml(c.message || meta.label) + '</strong> <code>' + escapeHtml(c.name) + '</code></div>';
          any = true;
        }
      });
      if (!any && isHuman) body += '<div class="doc-prose"><em>No text \u2014 see attached files</em></div>';
      if (m.attachments.length || m.files.length) {
        const names = m.attachments.map((a) => a.file_name || 'file').concat(m.files.map((f) => f.file_name || 'image'));
        body += '<div class="doc-files">Attached: ' + escapeHtml(names.join(', ')) + '</div>';
      }
      body += '</div>';
    });

    return standaloneHtmlShell((conv.name || 'Untitled conversation') + ' \u2014 Claudex export', body);
  }

  function factRowHtml(label, value) { return '<div class="doc-fact"><div class="doc-fact-label">' + escapeHtml(label) + '</div><div class="doc-fact-value">' + escapeHtml(String(value)) + '</div></div>'; }

  function dashboardToStandaloneHtml(stats) {
    let body = '<div class="doc-header"><h1>Insights</h1><div class="doc-meta">' + escapeHtml(currentWorkspaceName()) + ' \u00b7 ' + pluralize(stats.convCount, 'conversation') + ' \u00b7 exported from Claudex \u00b7 ' + escapeHtml(formatDateFull(new Date().toISOString())) + '</div></div>';

    body += '<div class="doc-stats">';
    [['Conversations', stats.convCount], ['Messages', stats.totalMessages], ['Words', formatCompactNumber(stats.totalWords)], ['Tool calls', stats.totalTools]].forEach(([label, val]) => {
      body += '<div class="doc-stat"><div class="doc-stat-value">' + val + '</div><div class="doc-stat-label">' + escapeHtml(label) + '</div></div>';
    });
    body += '</div>';

    const entries = Object.entries(stats.toolTotals).sort((a, b) => b[1] - a[1]).slice(0, 10);
    if (entries.length) {
      body += '<h2>Most-used tools</h2><div class="doc-bars">';
      const max = entries[0][1];
      entries.forEach(([name, count]) => {
        const pct = Math.max(6, Math.round((count / max) * 100));
        body += '<div><div class="doc-bar-name">' + escapeHtml(name) + ' <span>' + count + '</span></div><div class="doc-bar-track"><div class="doc-bar-fill" style="width:' + pct + '%"></div></div></div>';
      });
      body += '</div>';
    }

    body += '<h2>Fun facts</h2><div class="doc-facts">';
    if (stats.longest) body += factRowHtml('Longest chat', (stats.longest.name || 'Untitled') + ' \u2014 ' + stats.longest.stats.messageCount + ' messages');
    if (stats.earliest) body += factRowHtml('First conversation', formatDateShort(stats.earliest.created_at));
    if (stats.latest) body += factRowHtml('Most recent', formatDateShort(stats.latest.created_at));
    body += factRowHtml('Avg. thinking time', msToLabel(stats.avgThinkingMs) || '\u2014');
    body += factRowHtml('Files & attachments', stats.totalAttachments + stats.totalFiles);
    body += '</div>';

    return standaloneHtmlShell('Insights \u2014 Claudex export', body);
  }

  function downloadConversationMd(conv) { downloadTextFile(slugFilename(conv.name) + '.md', conversationToMarkdown(conv), 'text/markdown;charset=utf-8'); }
  function downloadConversationTxt(conv) { downloadTextFile(slugFilename(conv.name) + '.txt', conversationToPlainText(conv), 'text/plain;charset=utf-8'); }
  function downloadConversationHtml(conv) { downloadTextFile(slugFilename(conv.name) + '.html', conversationToStandaloneHtml(conv), 'text/html;charset=utf-8'); }
  function printConversation() { window.print(); }
  function copyConvJson(conv) { copyToClipboard(JSON.stringify(conv.__raw, null, 2)).then(() => showToast('Raw JSON copied', 'success')); }

  function exportAllMarkdown() {
    const parts = state.conversations.map(conversationToMarkdown);
    const text = '# ' + currentWorkspaceName() + ' \u2014 Claudex export\n\n' + pluralize(state.conversations.length, 'conversation') + ' \u00b7 generated ' + formatDateFull(new Date().toISOString()) + '\n\n' + parts.join('\n\n---\n\n');
    downloadTextFile(slugFilename(currentWorkspaceName()) + '-all-conversations.md', text, 'text/markdown;charset=utf-8');
    showToast('Markdown file ready', 'success');
  }
  function exportAllHtml() {
    downloadTextFile(slugFilename(currentWorkspaceName()) + '-insights.html', dashboardToStandaloneHtml(computeGlobalStats()), 'text/html;charset=utf-8');
    showToast('HTML file ready', 'success');
  }
  function exportAllJson() {
    const raw = state.conversations.map((c) => c.__raw);
    downloadTextFile(slugFilename(currentWorkspaceName()) + '-dataset.json', JSON.stringify(raw, null, 2), 'application/json;charset=utf-8');
    showToast('JSON file ready', 'success');
  }

  /* ------------------------------------------------------------------ *
   * 23. DRAG & DROP
   * ------------------------------------------------------------------ */

  function bindDragDrop() {
    const dz = $('#globalDropzone');
    ['dragenter', 'dragover'].forEach((evt) => {
      window.addEventListener(evt, (e) => {
        e.preventDefault();
        if (e.dataTransfer && e.dataTransfer.types && Array.from(e.dataTransfer.types).includes('Files')) dz.classList.add('is-active');
      });
    });
    window.addEventListener('dragleave', (e) => {
      state.dragDepth = Math.max(0, state.dragDepth - 1);
      if (e.clientX <= 0 && e.clientY <= 0) { dz.classList.remove('is-active'); state.dragDepth = 0; }
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      state.dragDepth = 0;
      dz.classList.remove('is-active');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) handleIncomingFiles(e.dataTransfer.files);
    });
    document.addEventListener('mouseleave', () => dz.classList.remove('is-active'));
  }

  /* ------------------------------------------------------------------ *
   * 24. KEYBOARD SHORTCUTS
   * ------------------------------------------------------------------ */

  function isTypingTarget(target) {
    const tag = (target.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || target.isContentEditable;
  }

  function navigateConversation(delta) {
    const visible = getVisibleConversations();
    if (!visible.length) return;
    const idx = visible.findIndex((c) => c.uuid === state.activeId);
    const next = visible[((idx === -1 ? 0 : idx) + delta + visible.length) % visible.length];
    if (next) openConversation(next.uuid);
  }

  function bindShortcuts() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if ($('#inConvSearch').classList.contains('is-active')) { closeFind(); return; }
        if ($$('.modal-backdrop.is-active').length) { closeAllModals(); return; }
        if ($('#workspacePanel').classList.contains('is-open')) { closeWorkspacePanel(); return; }
        if ($('#sidebar').classList.contains('is-open')) { closeMobileSidebar(); return; }
        $('#convMenuPop').classList.remove('is-open');
        return;
      }
      if (e.key === '/' && !isTypingTarget(e.target)) { e.preventDefault(); $('#globalSearch').focus(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (state.view === 'conv') { e.preventDefault(); openFind(); }
        return;
      }
      if (isTypingTarget(e.target)) return;

      if (e.key === 't' || e.key === 'T') { toggleTheme(); return; }
      if (e.key === 'd' || e.key === 'D') { $('#dashboardToggle').click(); return; }
      if (e.key === ',') { syncSettingsUI(); openModal('settingsModal'); return; }
      if (e.key === '?') { openModal('shortcutsModal'); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); navigateConversation(1); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); navigateConversation(-1); return; }
    });
  }

  /* ------------------------------------------------------------------ *
   * 25. UI EVENT BINDING
   * ------------------------------------------------------------------ */

  function triggerFileBrowse() { $('#fileInput').click(); }

  function bindCreatorCard() {
    const nameEl = $('#creditCard .credit-name');
    const taglineEl = $('#creditCard .credit-tagline');
    if (nameEl) nameEl.textContent = CREATOR.name;
    if (taglineEl) taglineEl.textContent = CREATOR.tagline;
    const avatar = $('#creditAvatar');
    if (avatar) {
      avatar.textContent = CREATOR.initials;
      const img = new Image();
      img.onload = () => {
        avatar.innerHTML = '';
        img.alt = CREATOR.name;
        avatar.appendChild(img);
      };
      img.onerror = () => { /* keep initials — no photo file present */ };
      img.src = CREATOR.photo;
    }
    const links = { github: CREATOR.github, linkedin: CREATOR.linkedin, facebook: CREATOR.facebook, youtube: CREATOR.youtube, twitter: CREATOR.twitter };
    $$('#creditCard .credit-socials a').forEach((a, i) => {
      const order = ['github', 'linkedin', 'facebook', 'youtube', 'twitter'];
      const href = links[order[i]];
      if (href) a.setAttribute('href', href);
    });
    $('#creditCard').setAttribute('title', CREATOR.site);
    $('#creditCard').addEventListener('click', (e) => {
      if (e.target.closest('.credit-socials')) return;
      window.open(CREATOR.site, '_blank', 'noopener,noreferrer');
    });
  }

  function bindWorkspaceUI() {
    $('#workspacePill').addEventListener('click', (e) => { e.stopPropagation(); toggleWorkspacePanel(); });
    document.addEventListener('click', (e) => { if (!e.target.closest('#workspacePill') && !e.target.closest('#workspacePanel')) closeWorkspacePanel(); });
    $('#newWorkspaceBtn').addEventListener('click', handleNewWorkspaceClick);
    $('#wsNameSaveBtn').addEventListener('click', async () => {
      const name = $('#wsNameInput').value.trim();
      if (name && _wsNameTargetId) await renameWorkspace(_wsNameTargetId, name);
      closeAllModals();
    });
    $('#wsNameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#wsNameSaveBtn').click(); } });
  }

  function bindSettingsUI() {
    $('#settingsBtn').addEventListener('click', () => { syncSettingsUI(); openModal('settingsModal'); });

    $$('#settingsModal .segmented').forEach((seg) => {
      const key = seg.getAttribute('data-setting');
      seg.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-value]');
        if (!btn) return;
        state.settings[key] = btn.getAttribute('data-value');
        saveSettings();
        applySettings();
        syncSettingsUI();
        if (key === 'dateFormat') renderSidebar();
      });
    });

    $('#setReduceMotion').addEventListener('change', (e) => { state.settings.reduceMotion = e.target.checked; saveSettings(); applySettings(); });
    $('#setSnippets').addEventListener('change', (e) => { state.settings.showSnippets = e.target.checked; saveSettings(); applySettings(); });

    $('#setClearWorkspace').addEventListener('click', () => {
      showConfirm(
        'Clear "' + currentWorkspaceName() + '"?',
        'Removes every conversation in this workspace from this browser. The workspace itself stays, just emptied.',
        async () => { await clearActiveWorkspaceData(); closeAllModals(); },
        { actionLabel: 'Clear' }
      );
    });
    $('#setClearEverything').addEventListener('click', () => {
      showConfirm(
        'Delete all workspaces?',
        'This permanently removes every workspace and every conversation Claudex has stored on this device. This cannot be undone.',
        async () => { await clearAllWorkspaces(); closeAllModals(); },
        { actionLabel: 'Delete all' }
      );
    });
  }

  function bindAttachmentModal() {
    $('#attachModalCopy').addEventListener('click', () => {
      copyToClipboard(_attachModalRawContent || '').then(() => showToast('Copied to clipboard', 'success', { ttl: 1500 }));
    });
  }

  function bindUI() {
    $('#fileInput').addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length) handleIncomingFiles(e.target.files);
      e.target.value = '';
    });
    $('#dropMini').addEventListener('click', triggerFileBrowse);
    $('#addFilesBtn').addEventListener('click', triggerFileBrowse);
    $('#emptyImportBtn').addEventListener('click', triggerFileBrowse);
    $('#emptyHowBtn').addEventListener('click', () => openModal('howtoModal'));

    const debouncedSearch = debounce((val) => { state.query = val; renderSidebar(); }, 140);
    $('#globalSearch').addEventListener('input', (e) => debouncedSearch(e.target.value));

    $('#sortSelect').addEventListener('change', (e) => {
      state.sort = e.target.value;
      safeLSSet(LS_SORT_KEY, state.sort);
      sortConversations();
      renderSidebar();
    });

    $('#dashFilterClear').addEventListener('click', clearDashFilter);

    $('#dashboardToggle').addEventListener('click', () => {
      if (state.view === 'dashboard') exitDashboardToList();
      else {
        if (!state.conversations.length) { showToast('Import a conversation export first', 'error'); return; }
        setView('dashboard');
        renderDashboard();
      }
      closeMobileSidebar();
    });

    $('#themeToggle').addEventListener('click', toggleTheme);
    $('#shortcutsBtn').addEventListener('click', () => openModal('shortcutsModal'));
    $('#menuToggle').addEventListener('click', openMobileSidebar);
    $('#mobileBackdrop').addEventListener('click', closeMobileSidebar);

    $('#brandHome').addEventListener('click', (e) => {
      e.preventDefault();
      state.activeId = null;
      clearDashFilter();
      setView(state.conversations.length ? 'noconv' : 'empty');
      renderSidebar();
      closeMobileSidebar();
    });

    $('#clearDataBtn').addEventListener('click', () => {
      if (!state.conversations.length) { showToast('Nothing to clear', 'info'); return; }
      showConfirm(
        'Clear "' + currentWorkspaceName() + '"?',
        'This removes every imported conversation in this workspace from this browser\u2019s local storage. It cannot be undone, but you can always re-import the export file again afterward.',
        async () => { await clearActiveWorkspaceData(); showToast('Workspace cleared', 'success'); },
        { actionLabel: 'Clear data' }
      );
    });

    $$('[data-close-modal]').forEach((btn) => btn.addEventListener('click', closeAllModals));
    $$('.modal-backdrop').forEach((bd) => bd.addEventListener('click', (e) => { if (e.target === bd) closeAllModals(); }));
    $('#confirmActionBtn').addEventListener('click', () => {
      const cb = _confirmCb;
      closeAllModals();
      if (cb) cb();
    });

    $('#findInConvBtn').addEventListener('click', openFind);
    $('#findCloseBtn').addEventListener('click', closeFind);
    $('#findNextBtn').addEventListener('click', () => gotoFindMatch(state.find.index + 1));
    $('#findPrevBtn').addEventListener('click', () => gotoFindMatch(state.find.index - 1));
    $('#inConvSearchInput').addEventListener('input', debounce((e) => runFind(e.target.value), 140));
    $('#inConvSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); gotoFindMatch(state.find.index + (e.shiftKey ? -1 : 1)); } });

    $('#convMenuBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#convMenuPop').classList.toggle('is-open'); });
    document.addEventListener('click', (e) => { if (!e.target.closest('.menu-anchor')) $('#convMenuPop').classList.remove('is-open'); });

    $('#menuExportMd').addEventListener('click', () => { const c = state.byId.get(state.activeId); if (c) { downloadConversationMd(c); showToast('Markdown downloaded', 'success'); } $('#convMenuPop').classList.remove('is-open'); });
    $('#menuExportTxt').addEventListener('click', () => { const c = state.byId.get(state.activeId); if (c) { downloadConversationTxt(c); showToast('Text file downloaded', 'success'); } $('#convMenuPop').classList.remove('is-open'); });
    $('#menuExportHtml').addEventListener('click', () => { const c = state.byId.get(state.activeId); if (c) { downloadConversationHtml(c); showToast('HTML file downloaded', 'success'); } $('#convMenuPop').classList.remove('is-open'); });
    $('#menuPrint').addEventListener('click', () => { $('#convMenuPop').classList.remove('is-open'); setTimeout(printConversation, 80); });
    $('#menuCopyJson').addEventListener('click', () => { const c = state.byId.get(state.activeId); if (c) copyConvJson(c); $('#convMenuPop').classList.remove('is-open'); });

    $('#exportAllMd').addEventListener('click', () => { exportAllMarkdown(); closeAllModals(); });
    $('#exportAllHtml').addEventListener('click', () => { exportAllHtml(); closeAllModals(); });
    $('#exportAllJson').addEventListener('click', () => { exportAllJson(); closeAllModals(); });
    $('#dashInner').addEventListener('click', (e) => { if (e.target.closest('#dashExportAllBtn')) openModal('exportModal'); });
  }

  /* ------------------------------------------------------------------ *
   * 26. INIT
   * ------------------------------------------------------------------ */

  async function init() {
    ensureMarkedConfigured();
    loadSettings();
    applySettings();
    state.sort = safeLSGet(LS_SORT_KEY) || 'updated_desc';
    $('#sortSelect').value = state.sort;

    installGlobalContentDelegation();
    bindDragDrop();
    bindShortcuts();
    bindUI();
    bindSettingsUI();
    bindWorkspaceUI();
    bindAttachmentModal();
    bindCreatorCard();
    syncSettingsUI();

    setLoading(true, 'Looking for saved workspaces\u2026');
    try {
      await loadWorkspaceIndex();
      await migrateLegacyDatasetIfNeeded();
      const lastActive = await idbGet(ACTIVE_WORKSPACE_KEY);
      if (lastActive && state.workspaces.some((w) => w.id === lastActive)) state.activeWorkspaceId = lastActive;
      else if (state.workspaces.length) state.activeWorkspaceId = state.workspaces[0].id;

      if (state.activeWorkspaceId) {
        const raw = await loadWorkspaceData(state.activeWorkspaceId);
        ingestRawConversations(raw, { silent: true, noPersist: true, noAutoOpen: state.settings.autoOpenLast === 'none' });
      }
      renderWorkspacePill();
      renderWorkspaceList();
    } catch (e) { /* ignore — falls through to empty state below */ }
    setLoading(false);

    if (!state.conversations.length) setView('empty');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();
