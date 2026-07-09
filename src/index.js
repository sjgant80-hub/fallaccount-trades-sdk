// fallaccount-trades SDK · sovereign single-file library · MIT · AI-Native Solutions
// Extracted from fallaccount-trades/index.html · 103570 bytes of source logic
// Public-safe: no primes/glyphs/dyad references

/*!
 * Fall Kit · v1.0.0 · the shared cascade for every estate seed
 *
 * Inlineable JS module. Drop into any seed via <script> or copy-paste inline.
 * Preserves single-HTML sovereignty (no external deps until user opts in to T2 WebLLM).
 *
 * What it gives every seed:
 *  - AI tier picker: T0 (off · default) · T2 (WebLLM in-browser, 5 models 1B-70B) · T3 (BYOK Anthropic/OpenAI/Google)
 *  - Universal entry: FallKit.aiComplete(systemPrompt, userMsg, maxTokens) → string|null
 *  - AI chip UI in header
 *  - WebRTC P2P mesh (ported from canonical fallnet · fall-signal channel · Google STUN)
 *  - Help section partial: FallKit.helpSection()
 *  - Settings panel: FallKit.openSettings()
 *
 * Doctrine (per botler CLAUDE.md):
 *  - T0 fallback ALWAYS works · aiComplete returns null · caller MUST degrade gracefully
 *  - NEVER hide a feature behind AI · NEVER proxy API keys · NEVER log keys
 *  - WebLLM is lazy-loaded · model weights download ONLY on user opt-in
 *
 * Estate-first canonical references:
 *  - WebLLM pattern: Downloads/botler/index.html (T0/T2/T3 cascade)
 *  - WebRTC pattern: Downloads/fallnet/fallnet-shim.js (raw RTCPeerConnection)
 *  - Mesh channel:   'fall-signal'
 */
(function (root) {
  'use strict';
  const FALL_KIT_VERSION = '1.2.0';
  const KCC_MINT_URL = 'https://sjgant80-hub.github.io/kcc-mint/';
  // ─── Model registry ──────────────────────────────────────────────
  const WEBLLM_MODELS = {
    'llama-1b':  { id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',   size: '~700MB', label: '1B · fast · any laptop / phone' },
    'llama-3b':  { id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',   size: '~2GB',   label: '3B · balanced · default · most laptops' },
    'qwen-7b':   { id: 'Qwen2.5-7B-Instruct-q4f16_1-MLC',     size: '~5GB',   label: '7B · capable · needs decent GPU (M-series Mac / 8GB+ VRAM)' },
    'llama-8b':  { id: 'Llama-3.1-8B-Instruct-q4f16_1-MLC',   size: '~5GB',   label: '8B · common · needs decent GPU' },
    'llama-70b': { id: 'Llama-3.1-70B-Instruct-q4f16_1-MLC',  size: '~40GB',  label: '70B · frontier · needs serious GPU + 64GB+ RAM' },
  };
  const DEFAULT_MODEL = 'llama-3b';
  const T3_PROVIDERS = {
    anthropic: { label: 'Anthropic Claude', models: ['claude-sonnet-4-5','claude-opus-4-7','claude-haiku-4-5'], default: 'claude-sonnet-4-5', url: 'https://api.anthropic.com/v1/messages' },
    openai:    { label: 'OpenAI',           models: ['gpt-4o','gpt-4o-mini','o1-mini'],                          default: 'gpt-4o-mini',      url: 'https://api.openai.com/v1/chat/completions' },
    google:    { label: 'Google Gemini',    models: ['gemini-1.5-pro','gemini-1.5-flash','gemini-2.0-flash-exp'], default: 'gemini-1.5-flash', url: 'https://generativelanguage.googleapis.com/v1beta/models/' },
  };
  // ─── State ───────────────────────────────────────────────────────
  const STATE = {
    config: loadConfig(),
    ai: { ready: false, loading: false, progress: 0, engine: null, model: null },
    mesh: { active: false, peers: new Map(), bc: null, signal: null },
  };
  function loadConfig() {
    try { return JSON.parse(localStorage.getItem('fall-kit.config') || '{}'); }
    catch (e) { return {}; }
  }
  function saveConfig() {
    try { localStorage.setItem('fall-kit.config', JSON.stringify(STATE.config)); } catch (e) {}
  }
  // ─── DOM helpers ─────────────────────────────────────────────────
  function $(s, root) { return (root || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
  // ─── AI tier ─────────────────────────────────────────────────────
  function aiTier() { return STATE.config.ai_tier || 'T0'; }
  function renderAiChip() {
    const chip = $('#fk-ai-chip');
    if (!chip) return;
    const txt = $('#fk-ai-chip-text');
    chip.classList.remove('fk-chip-live', 'fk-chip-loading', 'fk-chip-warn');
    const tier = aiTier();
    if (tier === 'T0') { txt.textContent = 'T0 · off'; }
    else if (tier === 'T2') {
      if (STATE.ai.ready) { txt.textContent = 'T2 ' + (WEBLLM_MODELS[STATE.config.webllm_model || DEFAULT_MODEL]?.label.split(' · ')[0] || '') + ' · ready'; chip.classList.add('fk-chip-live'); }
      else if (STATE.ai.loading) { txt.textContent = 'T2 loading ' + Math.round(STATE.ai.progress) + '%'; chip.classList.add('fk-chip-loading'); }
      else { txt.textContent = 'T2 · click to load'; chip.classList.add('fk-chip-warn'); }
    } else if (tier === 'T3') {
      if (STATE.config.api_key) { txt.textContent = 'T3 ' + (T3_PROVIDERS[STATE.config.api_provider]?.label || 'BYOK') + ' · active'; chip.classList.add('fk-chip-live'); }
      else { txt.textContent = 'T3 · no key set'; chip.classList.add('fk-chip-warn'); }
    }
  }
  async function loadWebLLM(modelKey) {
    if (STATE.ai.loading) return;
    const key = modelKey || STATE.config.webllm_model || DEFAULT_MODEL;
    const model = WEBLLM_MODELS[key];
    if (!model) { console.error('fall-kit: unknown model', key); return; }
    if (STATE.ai.ready && STATE.ai.model === model.id) return;
    STATE.ai.loading = true; STATE.ai.progress = 0; renderAiChip();
    notify('Loading WebLLM · ' + model.label + ' · ' + model.size + ' first time', 'info');
    try {
      const { CreateMLCEngine } = await import('https://esm.run/@mlc-ai/web-llm@0.2.79');
      const engine = await CreateMLCEngine(model.id, {
        initProgressCallback: p => { STATE.ai.progress = (p.progress || 0) * 100; renderAiChip(); }
      });
      STATE.ai.engine = engine;
      STATE.ai.model = model.id;
      STATE.ai.ready = true;
      STATE.ai.loading = false;
      STATE.config.webllm_model = key; saveConfig();
      renderAiChip();
      notify('WebLLM ready · sovereign mode · ' + model.label.split(' · ')[0], 'ok');
    } catch (e) {
      console.error('fall-kit: WebLLM load failed', e);
      STATE.ai.loading = false; renderAiChip();
      notify('WebLLM load failed · ' + e.message, 'err');
    }
  }
  async function aiComplete(systemPrompt, userMsg, maxTokens) {
    maxTokens = maxTokens || 600;
    const tier = aiTier();
    if (tier === 'T2' && STATE.ai.ready && STATE.ai.engine) {
      const r = await STATE.ai.engine.chat.completions.create({
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userMsg }],
        max_tokens: maxTokens,
      });
      return r.choices[0].message.content;
    }
    if (tier === 'T3' && STATE.config.api_key && STATE.config.api_provider) {
      return await aiCloudCall(systemPrompt, userMsg, maxTokens);
    }
    return null;
  }
  async function aiCloudCall(sys, msg, maxTokens) {
    const provider = STATE.config.api_provider;
    const key = STATE.config.api_key;
    const model = STATE.config.api_model || T3_PROVIDERS[provider]?.default;
    if (provider === 'anthropic') {
      const r = await fetch(T3_PROVIDERS.anthropic.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: maxTokens, system: sys, messages: [{ role: 'user', content: msg }] }),
      });
      if (!r.ok) throw new Error('Anthropic ' + r.status + ': ' + (await r.text()).slice(0, 200));
      const j = await r.json();
      return j.content[0].text;
    }
    if (provider === 'openai') {
      const r = await fetch(T3_PROVIDERS.openai.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'Authorization': 'Bearer ' + key },
        body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'system', content: sys }, { role: 'user', content: msg }] }),
      });
      if (!r.ok) throw new Error('OpenAI ' + r.status);
      const j = await r.json();
      return j.choices[0].message.content;
    }
    if (provider === 'google') {
      const r = await fetch(T3_PROVIDERS.google.url + model + ':generateContent?key=' + encodeURIComponent(key), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: sys + '\n\n---\n\n' + msg }] }], generationConfig: { maxOutputTokens: maxTokens } }),
      });
      if (!r.ok) throw new Error('Google ' + r.status);
      const j = await r.json();
      return j.candidates[0].content.parts[0].text;
    }
    throw new Error('unknown provider: ' + provider);
  }
  // ─── WebRTC P2P mesh (ported from canonical fallnet · fall-signal channel · Google STUN) ───
  const MESH_CHANNEL = 'fall-signal';
  const STUN_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  function meshStart(opts) {
    if (STATE.mesh.active) return;
    opts = opts || {};
    const seedId = opts.seedId || (location.pathname + '#' + Math.random().toString(36).slice(2, 8));
    STATE.mesh.seedId = seedId;
    try { STATE.mesh.bc = new BroadcastChannel(MESH_CHANNEL); }
    catch (e) { console.warn('fall-kit: BroadcastChannel unavailable'); return; }
    STATE.mesh.bc.onmessage = e => {
      const m = e.data;
      if (!m || !m.kind || m.peerId === seedId) return;
      if (opts.onMessage) opts.onMessage(m);
    };
    STATE.mesh.bc.postMessage({ kind: 'fall-kit:hello', peerId: seedId, ts: Date.now(), seedName: opts.seedName || 'unknown' });
    STATE.mesh.active = true;
    notify('Mesh active · channel ' + MESH_CHANNEL, 'ok');
  }
  function meshPost(kind, payload) {
    if (!STATE.mesh.active || !STATE.mesh.bc) return false;
    STATE.mesh.bc.postMessage({ kind: kind, peerId: STATE.mesh.seedId, ts: Date.now(), payload: payload });
    return true;
  }
  // ─── Toast ───────────────────────────────────────────────────────
  function notify(msg, kind) {
    let t = $('#fk-toast');
    if (!t) {
      t = document.createElement('div'); t.id = 'fk-toast';
      t.style.cssText = 'position:fixed;bottom:18px;left:50%;transform:translateX(-50%) translateY(20px);background:#c08a3a;color:#0a0a0a;padding:9px 18px;border-radius:3px;font-family:ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase;font-weight:700;opacity:0;transition:all .22s;z-index:10000;pointer-events:none';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.background = kind === 'err' ? '#a14a2a' : kind === 'ok' ? '#6b8d4a' : '#c08a3a';
    t.style.color = kind === 'err' ? '#fff' : '#0a0a0a';
    t.style.opacity = '1';
    t.style.transform = 'translateX(-50%) translateY(0)';
    clearTimeout(t._to);
    t._to = setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(-50%) translateY(20px)'; }, 2400);
  }
  // ─── Settings modal ──────────────────────────────────────────────
  function openSettings() {
    let bg = $('#fk-modal-bg');
    if (!bg) {
      bg = document.createElement('div'); bg.id = 'fk-modal-bg';
      bg.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.72);display:flex;align-items:flex-start;justify-content:center;padding:60px 16px;overflow-y:auto;z-index:9999';
      bg.onclick = e => { if (e.target.id === 'fk-modal-bg') closeSettings(); };
      document.body.appendChild(bg);
    }
    const tier = aiTier();
    const provider = STATE.config.api_provider || 'anthropic';
    const providerCfg = T3_PROVIDERS[provider];
    bg.innerHTML = `
      <div style="background:#13121a;border:1px solid #c08a3a;border-radius:5px;max-width:600px;width:100%;padding:22px 24px;color:#ebe3d2;font-family:system-ui,-apple-system,sans-serif;font-size:13.5px;line-height:1.55">
        <div style="margin-bottom:14px"><label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">Tier</label>
          <select id="fk-tier" style="width:100%;padding:8px 11px;background:#1a1922;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13.5px;font-family:inherit">
            <option value="T0"${tier==='T0'?' selected':''}>T0 · off (default · the seed works fully without AI)</option>
            <option value="T2"${tier==='T2'?' selected':''}>T2 · WebLLM in-browser · sovereign · pick a model below</option>
            <option value="T3"${tier==='T3'?' selected':''}>T3 · BYOK · Anthropic / OpenAI / Google · stored in your browser only</option>
          </select>
        </div>
        <div id="fk-t2-block" style="display:${tier==='T2'?'block':'none'};margin-bottom:14px;padding:12px 14px;background:#1a1922;border:1px solid #2a2934;border-radius:4px">
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">WebLLM model · 1B → 70B cascade</label>
          <select id="fk-model" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:inherit">
            ${Object.entries(WEBLLM_MODELS).map(([k,m]) => `<option value="${k}"${(STATE.config.webllm_model||DEFAULT_MODEL)===k?' selected':''}>${esc(m.label)} · ${esc(m.size)}</option>`).join('')}
          </select>
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button id="fk-load-llm" style="padding:7px 14px;background:#c08a3a;color:#0a0a0a;border:none;border-radius:3px;font-weight:600;font-size:12px;cursor:pointer;font-family:inherit">${STATE.ai.ready?'✓ Loaded · switch':'Load model (one-time download)'}</button>
            <span id="fk-llm-status" style="font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a89e88;letter-spacing:.04em">${STATE.ai.ready?'ready':STATE.ai.loading?Math.round(STATE.ai.progress)+'%':'not loaded'}</span>
          </div>
          <div style="margin-top:8px;font-size:11px;color:#6e6a5e;line-height:1.55">First load downloads the model from @mlc-ai/web-llm CDN. Cached forever after. Inference is 100% local — open DevTools → Network during use, nothing leaves.</div>
        </div>
        <div id="fk-t3-block" style="display:${tier==='T3'?'block':'none'};margin-bottom:14px;padding:12px 14px;background:#1a1922;border:1px solid #2a2934;border-radius:4px">
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">BYOK provider</label>
          <select id="fk-provider" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:inherit;margin-bottom:10px">
            ${Object.entries(T3_PROVIDERS).map(([k,p]) => `<option value="${k}"${provider===k?' selected':''}>${esc(p.label)}</option>`).join('')}
          </select>
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">Model</label>
          <select id="fk-api-model" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:inherit;margin-bottom:10px">
            ${providerCfg.models.map(m => `<option value="${m}"${(STATE.config.api_model||providerCfg.default)===m?' selected':''}>${esc(m)}</option>`).join('')}
          </select>
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">API key</label>
          <input type="password" id="fk-key" value="${esc(STATE.config.api_key || '')}" placeholder="${STATE.config.api_key ? '(set · leave empty to keep)' : 'sk-ant-... or sk-... or AIza...'}" autocomplete="off" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:ui-monospace,Menlo,monospace">
          <div style="margin-top:8px;font-size:11px;color:#6e6a5e;line-height:1.55">Key lives in this browser only (localStorage). Sent direct to the provider — never to us. Wipe with Reset.</div>
        </div>
        <div style="margin-bottom:14px;padding:12px 14px;background:#1a1922;border:1px solid #2a2934;border-radius:4px">
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">Cross-seed mesh</label>
          <div style="display:flex;gap:8px;align-items:center">
            <button id="fk-mesh-toggle" style="padding:6px 12px;background:${STATE.mesh.active?'#6b8d4a':'#1a1922'};color:${STATE.mesh.active?'#fff':'#a89e88'};border:1px solid ${STATE.mesh.active?'#6b8d4a':'#3a342c'};border-radius:3px;font-size:11px;cursor:pointer;font-family:inherit">${STATE.mesh.active?'✓ Active · disconnect':'Activate mesh'}</button>
            <span style="font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#6e6a5e;letter-spacing:.04em">channel · <code style="background:#22212c;padding:1px 5px;border-radius:2px">${MESH_CHANNEL}</code></span>
          </div>
          <div style="margin-top:8px;font-size:11px;color:#6e6a5e;line-height:1.55">BroadcastChannel for same-device · WebRTC for cross-device (planned). Other estate seeds on the same channel discover each other automatically.</div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
          <button onclick="FallKit.closeSettings()" style="padding:7px 14px;background:transparent;color:#a89e88;border:1px solid #3a342c;border-radius:3px;font-size:12px;cursor:pointer;font-family:inherit">Close</button>
          <button id="fk-save" style="padding:7px 14px;background:#c08a3a;color:#0a0a0a;border:none;border-radius:3px;font-weight:600;font-size:12px;cursor:pointer;font-family:inherit">Save</button>
        </div>
      </div>`;
    // Wire interactions
    $('#fk-tier').onchange = () => {
      const t = $('#fk-tier').value;
      $('#fk-t2-block').style.display = t === 'T2' ? 'block' : 'none';
      $('#fk-t3-block').style.display = t === 'T3' ? 'block' : 'none';
    };
    $('#fk-provider') && ($('#fk-provider').onchange = () => {
      const p = $('#fk-provider').value;
      const sel = $('#fk-api-model');
      sel.innerHTML = T3_PROVIDERS[p].models.map(m => `<option value="${m}">${esc(m)}</option>`).join('');
    });
    $('#fk-load-llm') && ($('#fk-load-llm').onclick = () => {
      const m = $('#fk-model').value;
      loadWebLLM(m);
    });
    $('#fk-mesh-toggle').onclick = () => {
      if (STATE.mesh.active) { STATE.mesh.bc?.close(); STATE.mesh.active = false; STATE.mesh.bc = null; notify('Mesh disconnected'); }
      else meshStart({ seedName: STATE.config.seedName || 'seed' });
      openSettings();  // refresh modal
    };
    $('#fk-save').onclick = () => {
      STATE.config.ai_tier = $('#fk-tier').value;
      if ($('#fk-model')) STATE.config.webllm_model = $('#fk-model').value;
      if ($('#fk-provider')) STATE.config.api_provider = $('#fk-provider').value;
      if ($('#fk-api-model')) STATE.config.api_model = $('#fk-api-model').value;
      const newKey = $('#fk-key')?.value;
      if (newKey) STATE.config.api_key = newKey;
      saveConfig(); renderAiChip(); notify('Saved', 'ok'); closeSettings();
    };
  }
  function closeSettings() { const bg = $('#fk-modal-bg'); if (bg) bg.remove(); }
  // ─── Help section (returns HTML string for inclusion in seed Help tabs) ───
  function helpSection() {
    return `<div style="background:rgba(192,138,58,.05);border:1px solid #3a342c;border-radius:4px;padding:18px 22px;margin:14px 0">
      <p style="font-size:13px;color:#a89e88;line-height:1.7;margin-bottom:10px">This seed runs fully without AI (<strong style="color:#c08a3a">T0</strong>, default). Enable a tier in settings if you want AI-assist features:</p>
      <table style="width:100%;border-collapse:collapse;font-size:12.5px">
        <thead><tr><th style="padding:6px 10px;text-align:left;background:rgba(0,0,0,.2);font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a89e88;letter-spacing:.08em;text-transform:uppercase">Tier</th><th style="padding:6px 10px;text-align:left;background:rgba(0,0,0,.2);font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a89e88;letter-spacing:.08em;text-transform:uppercase">What it is</th></tr></thead>
        <tbody>
          <tr><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#c08a3a;font-weight:600">T0</td><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#a89e88">Off. The seed works fully. No AI · no downloads · no API calls.</td></tr>
          <tr><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#c08a3a;font-weight:600">T2</td><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#a89e88">WebLLM in-browser. Pick a model: 1B (700MB, fast) → 3B (2GB, balanced) → 7B (5GB, capable) → 70B (40GB, frontier). One-time download, runs offline forever after. Zero data leaves your device.</td></tr>
          <tr><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#c08a3a;font-weight:600">T3</td><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#a89e88">BYOK · Anthropic Claude · OpenAI GPT · Google Gemini. You bring the API key, you pay the provider direct. Key stays in your browser, sent direct to the provider, never proxied.</td></tr>
        </tbody>
      </table>
      <p style="font-size:12px;color:#6e6a5e;line-height:1.6;margin-top:10px">Open the AI chip in the header to switch tier or check status. Cross-seed mesh activates a BroadcastChannel on <code style="background:#1a1922;padding:1px 5px;border-radius:2px">${MESH_CHANNEL}</code> so other estate seeds on the same device discover this one.</p>
    </div>`;
  }
  // ─── CSS for AI chip ─────────────────────────────────────────────
  function injectCss() {
    const s = document.createElement('style');
    s.id = 'fk-css';
    s.textContent = `
      #fk-ai-chip { display:inline-flex; align-items:center; gap:6px; padding:4px 9px; border-radius:3px; font-family:ui-monospace,Menlo,monospace; font-size:10px; letter-spacing:.08em; text-transform:uppercase; font-weight:600; cursor:pointer; border:1px solid #3a342c; background:#1a1922; color:#a89e88; user-select:none; vertical-align:middle }
      #fk-ai-chip:hover { border-color:#c08a3a; color:#ebe3d2 }
      #fk-ai-chip.fk-chip-live { border-color:#6b8d4a; color:#6b8d4a; background:rgba(107,141,74,.10) }
      #fk-ai-chip.fk-chip-loading { border-color:#e8a83a; color:#e8a83a; background:rgba(232,168,58,.10) }
      #fk-ai-chip.fk-chip-warn { border-color:#a14a2a; color:#a14a2a; background:rgba(161,74,42,.08) }
      #fk-ai-chip .fk-dot { width:6px; height:6px; border-radius:50%; background:currentColor; flex-shrink:0 }
      #fk-ai-chip.fk-chip-loading .fk-dot { animation:fk-pulse 1s infinite }
      @keyframes fk-pulse { 0%,100%{opacity:1}50%{opacity:.3} }
      .fk-ai-assist { display:inline-flex; align-items:center; gap:5px; padding:4px 9px; font-size:11px; border:1px solid #c08a3a; color:#c08a3a; background:transparent; border-radius:3px; cursor:pointer; font-family:inherit }
      .fk-ai-assist:hover { background:#c08a3a; color:#0a0a0a }
      .fk-ai-assist::before { content:'✦'; font-size:12px }
    `;
    document.head.appendChild(s);
  }
  // ─── KCC Mint launcher (v1.2 · fork-this-seed shortcut) ──────────
  function openMint() {
    const slug = (STATE.config.seedName || location.hostname.split('.')[0] || 'seed').replace(/[^a-z0-9-]/gi, '-').toLowerCase();
    const url = location.href.split('?')[0].split('#')[0];
    const params = new URLSearchParams({ fork: '1', parent_slug: slug, parent_name: name, parent_url: url, parent_desc: desc });
  }
  // ─── Init ────────────────────────────────────────────────────────
  function init(opts) {
    opts = opts || {};
    injectCss();
    if (opts.seedName) STATE.config.seedName = opts.seedName;
    if ($('#fk-ai-chip')) { renderAiChip(); return { version: FALL_KIT_VERSION, mounted: false }; }
    const chip = document.createElement('button');
    chip.id = 'fk-ai-chip';
    chip.title = 'AI cascade · click to configure tier and model';
    chip.innerHTML = '<span class="fk-dot"></span><span id="fk-ai-chip-text">T0 · off</span>';
    chip.onclick = openSettings;
    // Try anchor first, fall back to floating bottom-right
    const anchor = opts.chipAnchor ? $(opts.chipAnchor) : null;
    if (anchor) { anchor.appendChild(chip); }
    else {
      chip.style.cssText += ';position:fixed;bottom:14px;left:14px;z-index:9998;box-shadow:0 4px 14px rgba(0,0,0,.4)';
      document.body.appendChild(chip);
    }
    // v1.2 · floating mint button next to chip
    if (!$('#fk-mint-btn') && !opts.hideMint) {
      const mintBtn = document.createElement('button');
      mintBtn.id = 'fk-mint-btn';
      mintBtn.title = 'Mint a fork of this seed as a KCC bundle · provenance economy';
      mintBtn.innerHTML = '<span style="font-size:13px">✦</span> mint fork';
      mintBtn.style.cssText = 'position:fixed;bottom:14px;left:130px;z-index:9998;display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:3px;font-family:ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:.08em;text-transform:uppercase;font-weight:600;cursor:pointer;border:1px solid #c08a3a;color:#c08a3a;background:rgba(10,10,15,.7);box-shadow:0 4px 14px rgba(0,0,0,.4)';
      mintBtn.onmouseover = () => { mintBtn.style.background = '#c08a3a'; mintBtn.style.color = '#0a0a0a'; };
      mintBtn.onmouseout  = () => { mintBtn.style.background = 'rgba(10,10,15,.7)'; mintBtn.style.color = '#c08a3a'; };
      mintBtn.onclick = openMint;
      document.body.appendChild(mintBtn);
    }
    renderAiChip();
    return { version: FALL_KIT_VERSION, mounted: true };
  }
  // ─── Public API ──────────────────────────────────────────────────
  root.FallKit = {
    version: FALL_KIT_VERSION,
    init: init,
    aiTier: aiTier,
    aiComplete: aiComplete,
    loadWebLLM: loadWebLLM,
    openSettings: openSettings,
    closeSettings: closeSettings,
    renderAiChip: renderAiChip,
    helpSection: helpSection,
    meshStart: meshStart,
    meshPost: meshPost,
    notify: notify,
    openMint: openMint,  // v1.2 · launch kcc-mint with this seed prefilled as parent
    MODELS: WEBLLM_MODELS,
    PROVIDERS: T3_PROVIDERS,
    state: STATE,
  };
})(typeof window !== 'undefined' ? window : globalThis);
  // fall-kit init · auto-mounts a floating AI chip bottom-left
  (function () {
    function go() { if (typeof FallKit !== 'undefined') FallKit.init({ seedName: "fallaccount-trades" }); }
    else go();
  })();
'use strict';
// ═══════════════════════════════════════════
// FallAccount Trades · sovereign single-file
// ═══════════════════════════════════════════
const VERSION = '1.0.0';
const PRIME = 31; // FallAccount mesh prime
const STORE_NAME = 'fallaccount-trades';
// UK 2025/26 tax constants (used as 2026/27 proxy until autumn statement)
const TAX = {
  personalAllowance: 12570,
  basicBand: 37700,         // 12,571 → 50,270
  higherBand: 75000,        // 50,271 → 125,140
  paTaperStart: 100000,
  paTaperEnd: 125140,
  basicRate: 0.20,
  higherRate: 0.40,
  additionalRate: 0.45,
  // NI Class 4 (self-employed)
  ni4LowerThreshold: 12570,
  ni4UpperThreshold: 50270,
  ni4MainRate: 0.06,
  ni4UpperRate: 0.02,
  // Mileage (HMRC)
  carRate1: 0.45,           // first 10k miles
  carRate2: 0.25,           // after 10k
  carThreshold: 10000,
  // VAT
  vatThreshold: 90000,
};
// ═══ STATE ═══
let state = {
  receipts: [],
  jobs: [],
  invoices: [],
  mileage: [],
  income: [],     // direct income entries (when you got paid)
  settings: {
    cis: 'none',
    vat: 'none',
    brand: { name: 'FallAccount Trades', mark: 'F', sub: 'sole trader · UK' },
    geminiKey: '',
  },
  meta: { created: Date.now(), version: VERSION },
};
// ═══ STORAGE — IndexedDB with localStorage fallback ═══
let db = null;
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(STORE_NAME, 1);
    req.onupgradeneeded = e => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains('state')) d.createObjectStore('state');
    };
    req.onsuccess = e => { db = e.target.result; resolve(db); };
    req.onerror = e => reject(e);
  });
}
async function saveState() {
  try {
    if (!db) await openDB();
    const tx = db.transaction('state', 'readwrite');
    tx.objectStore('state').put(state, 'main');
  } catch (e) {
    localStorage.setItem(STORE_NAME, JSON.stringify(state));
  }
}
async function loadState() {
  try {
    if (!db) await openDB();
    return new Promise(resolve => {
      const tx = db.transaction('state', 'readonly');
      const req = tx.objectStore('state').get('main');
      req.onsuccess = () => { if (req.result) state = Object.assign(state, req.result); resolve(); };
      req.onerror = () => resolve();
    });
  } catch (e) {
    const raw = localStorage.getItem(STORE_NAME);
    if (raw) try { state = Object.assign(state, JSON.parse(raw)); } catch(_){}
  }
}
// ═══ FORMATTING ═══
const money = n => '£' + (Math.round((+n || 0) * 100) / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneyShort = n => '£' + Math.round(+n || 0).toLocaleString('en-GB');
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = s => { try { return new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); } catch (e) { return s; } };
// ═══ UID ═══
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// ═══ TOAST ═══
function toast(msg) {
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._to);
  t._to = setTimeout(() => t.classList.remove('show'), 1800);
}
// ═══ VIEW ROUTER ═══
function switchView(name) {
  if (name === 'dash') renderDash();
  if (name === 'receipts') renderReceipts();
  if (name === 'jobs') renderJobs();
  if (name === 'invoices') renderInvoices();
  if (name === 'tax') renderTax();
}
// ═══ MODAL ═══
function showModal(title, body) {
}
function closeModal() {
}
// ═══ AGENT α · RECEIPT SCANNER ═══
// Parses common UK trade-receipt text. T0 = pure regex, no AI needed.
// Categories: tools, materials, fuel, vehicle, PPE, site, other
const RECEIPT_PATTERNS = [
  { match: /screwfix|toolstation|tool[\s-]*station/i, vendor: 'Screwfix/Toolstation', category: 'tools' },
  { match: /travis\s*perkins|jewson|selco|wickes\s*pro|huws\s*gray/i, vendor: 'Builders merchant', category: 'materials' },
  { match: /b&q|bandq|homebase|wickes/i, vendor: 'DIY store', category: 'materials' },
  { match: /toolbank|machine\s*mart|axminster/i, vendor: 'Tool supplier', category: 'tools' },
  { match: /shell|bp\b|esso|tesco\s*fuel|sainsbury.*fuel|asda\s*fuel|texaco|gulf/i, vendor: 'Fuel', category: 'fuel' },
  { match: /\bvan\b|mot\b|service|garage|tyre|kwik\s*fit/i, vendor: 'Vehicle', category: 'vehicle' },
  { match: /workwear|safety\s*boot|hi[\s-]*vis|hard\s*hat|ppe|dickies|carhartt/i, vendor: 'PPE/workwear', category: 'ppe' },
  { match: /cafe|costa|gregg|coffee|breakfast/i, vendor: 'Site refreshment', category: 'site' },
];
function parseReceiptText(text) {
  const t = (text || '').trim();
  const out = { vendor: '', amount: 0, category: 'other', date: today(), notes: '' };
  // Find amount — biggest £ figure or last number
  const amounts = [...t.matchAll(/£?\s*(\d{1,5}(?:[.,]\d{2})?)/g)].map(m => parseFloat(m[1].replace(',', '.'))).filter(n => n > 0);
  if (amounts.length) out.amount = Math.max(...amounts);
  // Find date
  const dm = t.match(/(\d{1,2})[\/\-\s](\d{1,2})[\/\-\s](\d{2,4})/);
  if (dm) {
    const [, d, m, y] = dm;
    const yy = y.length === 2 ? '20' + y : y;
    out.date = `${yy}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // Match vendor + category
  for (const p of RECEIPT_PATTERNS) {
    if (p.match.test(t)) {
      out.vendor = p.vendor;
      out.category = p.category;
      break;
    }
  }
  if (!out.vendor) {
    const firstLine = t.split('\n')[0].trim().slice(0, 40);
    out.vendor = firstLine || 'Receipt';
  }
  return out;
}
// ═══ TAX CALCULATION ═══
function calcTax() {
  const income = state.income.reduce((s, i) => s + (+i.amount || 0), 0)
               + state.invoices.filter(i => i.paid).reduce((s, i) => s + (+i.amount || 0), 0);
  const expenses = state.receipts.reduce((s, r) => s + (+r.amount || 0), 0);
  const mileageTotal = state.mileage.reduce((s, m) => s + (+m.miles || 0), 0);
  const mileageAllow = mileageTotal <= TAX.carThreshold
    ? mileageTotal * TAX.carRate1
    : (TAX.carThreshold * TAX.carRate1) + ((mileageTotal - TAX.carThreshold) * TAX.carRate2);
  const cisTaken = state.income.filter(i => i.cisDeducted).reduce((s, i) => s + (+i.cisDeducted || 0), 0)
                 + state.invoices.filter(i => i.paid && i.cisDeducted).reduce((s, i) => s + (+i.cisDeducted || 0), 0);
  const profit = Math.max(0, income - expenses - mileageAllow);
  // Income tax with PA taper
  let pa = TAX.personalAllowance;
  if (profit > TAX.paTaperStart) {
    const taper = Math.min(TAX.personalAllowance, Math.floor((profit - TAX.paTaperStart) / 2));
    pa = Math.max(0, TAX.personalAllowance - taper);
  }
  const taxable = Math.max(0, profit - pa);
  let it = 0;
  if (taxable <= TAX.basicBand) it = taxable * TAX.basicRate;
  else if (taxable <= TAX.basicBand + TAX.higherBand) it = TAX.basicBand * TAX.basicRate + (taxable - TAX.basicBand) * TAX.higherRate;
  else it = TAX.basicBand * TAX.basicRate + TAX.higherBand * TAX.higherRate + (taxable - TAX.basicBand - TAX.higherBand) * TAX.additionalRate;
  // NI Class 4
  let ni = 0;
  if (profit > TAX.ni4LowerThreshold) {
    const upper = Math.min(profit, TAX.ni4UpperThreshold);
    ni += (upper - TAX.ni4LowerThreshold) * TAX.ni4MainRate;
    if (profit > TAX.ni4UpperThreshold) ni += (profit - TAX.ni4UpperThreshold) * TAX.ni4UpperRate;
  }
  const total = Math.max(0, it + ni - cisTaken);
  const monthsLeft = Math.max(1, monthsUntilJan31());
  const monthly = total / monthsLeft;
  return { income, expenses, mileageTotal, mileageAllow, cisTaken, profit, taxable, pa, it, ni, total, monthly };
}
function monthsUntilJan31() {
  const now = new Date();
  // tax year runs Apr 6 → Apr 5; bill is due Jan 31 following
  let yearEnd = new Date(now.getFullYear() + 1, 0, 31);
  if (now.getMonth() >= 3 && now.getDate() >= 6) yearEnd = new Date(now.getFullYear() + 1, 0, 31);
  if (now.getMonth() === 0 && now.getDate() <= 31) yearEnd = new Date(now.getFullYear(), 0, 31);
  const ms = yearEnd - now;
  return Math.max(1, Math.ceil(ms / (1000 * 60 * 60 * 24 * 30)));
}
// ═══ DASHBOARD ═══
function renderDash() {
  const t = calcTax();
  const recent = [
    ...state.receipts.map(r => ({ type: 'receipt', date: r.date, title: r.vendor, amount: -r.amount, ref: r.id })),
    ...state.income.map(i => ({ type: 'income', date: i.date, title: i.customer || 'Payment received', amount: +i.amount, ref: i.id })),
    ...state.invoices.filter(i => i.paid).map(i => ({ type: 'invoice', date: i.paidDate || i.date, title: 'Invoice paid · ' + (i.customer || ''), amount: +i.amount, ref: i.id })),
    ...state.mileage.map(m => ({ type: 'mileage', date: m.date, title: m.from + ' → ' + m.to, amount: 0, miles: m.miles, ref: m.id })),
  ].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 6);
  if (!recent.length) {
    rcRoot.innerHTML = '<div class="empty"><div class="icon">📥</div><h3>Drop your first receipt</h3><p>Tap "Add receipt" above to start. Or log a journey or job — whatever comes first.</p></div>';
  } else {
    rcRoot.innerHTML = recent.map(r => `
      <div class="item">
        <div class="item-hd">
          <div class="item-title">${escHTML(r.title)}</div>
          <div class="item-amount">${r.type === 'mileage' ? r.miles + ' mi' : (r.amount >= 0 ? '+' : '') + moneyShort(r.amount)}</div>
        </div>
        <div class="item-meta">
          <span class="tag">${r.type}</span>
          <span>${fmtDate(r.date)}</span>
        </div>
      </div>`).join('');
  }
  // Tax warning
  if (t.profit > 45000 && t.profit < TAX.basicBand + TAX.personalAllowance) {
    warnBox.style.display = 'block';
    warnBody.innerHTML = `<div class="warn">You're approaching the higher rate threshold (£50,270 profit). After that, you pay 40% on every extra pound.</div>`;
  } else if (t.income > TAX.vatThreshold * 0.85 && state.settings.vat === 'none') {
    warnBox.style.display = 'block';
    warnBody.innerHTML = `<div class="warn">Your income is approaching the VAT threshold (£90,000). You'll need to register soon. Tap Tax → Settings to enable VAT.</div>`;
  } else {
    warnBox.style.display = 'none';
  }
}
function escHTML(s) { return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
// ═══ RECEIPTS ═══
function renderReceipts() {
  const list = [...state.receipts].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (!list.length) { root.innerHTML = '<div class="empty"><div class="icon">🧾</div><h3>No receipts yet</h3><p>Tap "Add" to snap one or type it in.</p></div>'; return; }
  root.innerHTML = list.map(r => `
    <div class="item" onclick="editReceipt('${r.id}')">
      <div class="item-hd">
        <div class="item-title">${escHTML(r.vendor)}</div>
        <div class="item-amount">${moneyShort(r.amount)}</div>
      </div>
      <div class="item-meta">
        <span class="tag">${r.category || 'other'}</span>
        <span>${fmtDate(r.date)}</span>
        ${r.jobId ? '<span>· job</span>' : ''}
      </div>
    </div>`).join('');
}
function showReceiptModal(existing) {
  const r = existing || { id: '', vendor: '', amount: '', category: 'tools', date: today(), notes: '', jobId: '' };
  const jobs = state.jobs.filter(j => j.status !== 'paid').map(j => `<option value="${j.id}" ${r.jobId===j.id?'selected':''}>${escHTML(j.title)}</option>`).join('');
  showModal(existing ? 'Edit receipt' : 'New receipt', `
    <div class="field">
      <label>Snap or paste receipt</label>
      <input type="file" accept="image/*" capture="environment" id="rcFile" style="margin-bottom:8px">
      <textarea id="rcRaw" placeholder="Or paste/type receipt text here — vendor, amount, date"></textarea>
      <div class="hint">📸 Tap above to use camera. Or type freehand — we'll work out the rest.</div>
      <button class="btn small secondary" style="margin-top:8px" onclick="parseAndFill()">Auto-fill from text</button>
    </div>
    <div class="field-row">
      <div class="field">
        <label>Vendor</label>
        <input id="rcVendor" value="${escHTML(r.vendor)}" placeholder="Screwfix">
      </div>
      <div class="field">
        <label>Amount £</label>
        <input id="rcAmount" type="number" step="0.01" value="${r.amount}" placeholder="47.82">
      </div>
    </div>
    <div class="field-row">
      <div class="field">
        <label>Category</label>
        <select id="rcCategory">
          <option value="tools" ${r.category==='tools'?'selected':''}>Tools</option>
          <option value="materials" ${r.category==='materials'?'selected':''}>Materials</option>
          <option value="fuel" ${r.category==='fuel'?'selected':''}>Fuel</option>
          <option value="vehicle" ${r.category==='vehicle'?'selected':''}>Vehicle (van/MOT/service)</option>
          <option value="ppe" ${r.category==='ppe'?'selected':''}>PPE/workwear</option>
          <option value="site" ${r.category==='site'?'selected':''}>Site (tea, food on site)</option>
          <option value="subcontractor" ${r.category==='subcontractor'?'selected':''}>Paid a subbie</option>
          <option value="other" ${r.category==='other'?'selected':''}>Other</option>
        </select>
      </div>
      <div class="field">
        <label>Date</label>
        <input id="rcDate" type="date" value="${r.date}">
      </div>
    </div>
    ${state.jobs.length ? `
    <div class="field">
      <label>Link to job (optional)</label>
      <select id="rcJob">
        <option value="">— none —</option>
        ${jobs}
      </select>
    </div>` : ''}
    <div class="field">
      <label>Notes</label>
      <textarea id="rcNotes" placeholder="e.g. 'screws for the kitchen worktop'">${escHTML(r.notes)}</textarea>
    </div>
    <input type="hidden" id="rcId" value="${r.id}">
    <button class="btn" onclick="saveReceipt()">Save receipt</button>
    ${existing ? '<button class="btn secondary red" style="margin-top:8px" onclick="deleteReceipt(\''+r.id+'\')">Delete</button>' : ''}
  `);
  // Bind file input
  setTimeout(() => {
    if (fi) fi.addEventListener('change', handleReceiptPhoto);
  }, 50);
}
async function handleReceiptPhoto(e) {
  const file = e.target.files[0];
  if (!file) return;
  const tier = await Cascade.detectTier();
  if (tier === 'T0') {
    toast('Photo saved — type vendor & amount');
    return;
  }
  toast('Reading receipt with ' + tier + '...');
  try {
    const base64 = await fileToBase64(file);
    const out = await Cascade.visionParse(base64);
    if (out) {
      KCC.log('R1', 'photo_parse', 2);
      return;
    }
  } catch (err) {
    console.warn('vision parse failed', err);
  }
  toast('Couldn\'t read it — type the details');
}
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(',')[1]);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}
// VISION_PROMPT shared across providers · consistent extraction shape
const VISION_PROMPT = 'You are reading a UK receipt photo for a sole-trader tradesman (builder/plumber/electrician). Extract these fields:\n- vendor: the merchant name (e.g. "Screwfix", "Travis Perkins", "BP Fuel", "Wickes")\n- amount: the TOTAL paid in £, as a number (no symbol, no commas)\n- date: in YYYY-MM-DD format (UK format dd/mm/yyyy → convert to ISO)\n- category: ONE of [tools, materials, fuel, vehicle, ppe, site, subcontractor, other]\n  · tools = Screwfix/Toolstation hand tools, power tools\n  · materials = timber, plumbing fittings, paint, building merchant supplies\n  · fuel = petrol/diesel station\n  · vehicle = MOT/service/tyres/parking/insurance van expenses\n  · ppe = boots, hi-vis, hard hats, gloves, workwear\n  · site = food/refreshments bought on site\n  · subcontractor = paying another tradesman\n  · other = anything else\n- notes: 1-line summary if helpful (e.g. "screws and brackets for kitchen job"), or empty\n\nReply ONLY with this JSON, no other text:\n{"vendor":"","amount":0,"date":"","category":"","notes":""}';
// extract first JSON object from messy LLM output
function extractJSON(text) {
  if (!text) return null;
  const m = String(text).match(/\{[\s\S]*?\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch (e) { return null; }
}
// extend Cascade with vision support
  const s = state.settings;
  // Try providers in priority order: Anthropic > OpenAI > Gemini > OpenRouter > Local
  if (s.anthropicKey) {
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': s.anthropicKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify({
          model: 'claude-haiku-4-5',
          max_tokens: 500,
          messages: [{
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } },
              { type: 'text', text: VISION_PROMPT }
            ]
          }]
        })
      });
      const d = await r.json();
      const txt = d?.content?.[0]?.text || '';
      const out = extractJSON(txt);
      if (out) { out._tier = 'T3·Claude'; return out; }
    } catch (e) { /* fall through */ }
  }
  if (s.openaiKey) {
    try {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + s.openaiKey },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: VISION_PROMPT },
              { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + base64 } }
            ]
          }],
          max_tokens: 500
        })
      });
      const d = await r.json();
      const txt = d?.choices?.[0]?.message?.content || '';
      const out = extractJSON(txt);
      if (out) { out._tier = 'T3·GPT'; return out; }
    } catch (e) { /* fall through */ }
  }
  if (s.geminiKey) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${s.geminiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [
            { text: VISION_PROMPT },
            { inlineData: { mimeType: 'image/jpeg', data: base64 } }
          ]}]
        })
      });
      const d = await r.json();
      const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const out = extractJSON(txt);
      if (out) { out._tier = 'T3·Gemini'; return out; }
    } catch (e) { /* fall through */ }
  }
  if (s.openrouterKey) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + s.openrouterKey, 'HTTP-Referer': location.origin },
        body: JSON.stringify({
          model: 'anthropic/claude-haiku-4-5',
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: VISION_PROMPT },
              { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + base64 } }
            ]
          }],
          max_tokens: 500
        })
      });
      const d = await r.json();
      const txt = d?.choices?.[0]?.message?.content || '';
      const out = extractJSON(txt);
      if (out) { out._tier = 'T3·OpenRouter'; return out; }
    } catch (e) { /* fall through */ }
  }
  // T2 local Ollama with llava model
  if (await Cascade._probeLocal()) {
    try {
      const r = await fetch('http://127.0.0.1:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'llava', prompt: VISION_PROMPT, images: [base64], stream: false })
      });
      const d = await r.json();
      const out = extractJSON(d?.response || '');
      if (out) { out._tier = 'T2·local'; return out; }
    } catch (e) { /* fall through */ }
  }
  return null;
};
// also: smart-text-fill for the manual paste box, using whichever LLM is available
  if (!text) return null;
  // Try T0 regex first (instant)
  const t0 = parseReceiptText(text);
  // If T0 got a vendor + amount, we're done · fast & free
  if (t0.vendor && t0.amount > 0 && t0.vendor !== 'Receipt') return { ...t0, _tier: 'T0·rules' };
  // Otherwise try LLM
  const tier = await Cascade.detectTier();
  if (tier === 'T0') return t0;  // best effort
  const prompt = VISION_PROMPT + '\n\nRECEIPT TEXT:\n' + text;
  try {
    const r = await Cascade.generate(prompt);
    if (r && r.text) {
      const out = extractJSON(r.text);
      if (out) { out._tier = r.tier + '·text'; return out; }
    }
  } catch (e) {}
  return t0;
};
async function parseAndFill() {
  if (!raw) { toast('Type something first'); return; }
  toast('Reading...');
  const out = await Cascade.parseReceiptText(raw);
  KCC.log('R1', 'text_parse', 1);
}
async function saveReceipt() {
  const r = {
    id,
  };
  const existing = state.receipts.findIndex(x => x.id === id);
  if (existing >= 0) state.receipts[existing] = r; else state.receipts.push(r);
  await saveState();
  closeModal();
  toast('Receipt saved');
  renderDash();
}
function editReceipt(id) {
  const r = state.receipts.find(x => x.id === id);
  if (r) showReceiptModal(r);
}
async function deleteReceipt(id) {
  if (!confirm('Delete this receipt?')) return;
  state.receipts = state.receipts.filter(r => r.id !== id);
  await saveState();
  closeModal();
  toast('Deleted');
  renderDash();
  renderReceipts();
}
// ═══ MILEAGE ═══
function showMileageModal() {
  showModal('Log mileage', `
    <p class="muted" style="margin-bottom:12px;font-size:13px">HMRC rate: 45p/mile first 10k, 25p after. We'll do the maths.</p>
    <div class="field"><label>From</label><input id="mlFrom" placeholder="Mr Smith's, Bath" autocomplete="off"></div>
    <div class="field"><label>To</label><input id="mlTo" placeholder="Travis Perkins, Bristol" autocomplete="off"></div>
    <div class="field-row">
      <div class="field"><label>Miles</label><input id="mlMiles" type="number" step="0.1" placeholder="12.3"></div>
      <div class="field"><label>Date</label><input id="mlDate" type="date" value="${today()}"></div>
    </div>
    ${state.jobs.length ? `
    <div class="field"><label>For job (optional)</label>
      <select id="mlJob"><option value="">— none —</option>
      ${state.jobs.filter(j=>j.status!=='paid').map(j=>`<option value="${j.id}">${escHTML(j.title)}</option>`).join('')}
      </select></div>` : ''}
    <button class="btn" onclick="saveMileage()">Save journey</button>
  `);
}
async function saveMileage() {
  const m = {
    id: uid(),
  };
  if (!m.miles) { toast('Enter miles'); return; }
  state.mileage.push(m);
  await saveState();
  closeModal();
  toast(`+${m.miles} mi · ${money(m.miles <= TAX.carThreshold ? m.miles * TAX.carRate1 : m.miles * TAX.carRate2)} claim`);
  renderDash();
}
// ═══ JOBS ═══
function renderJobs() {
  const list = [...state.jobs].sort((a, b) => (b.created || 0) - (a.created || 0));
  if (!list.length) { root.innerHTML = '<div class="empty"><div class="icon">🔨</div><h3>No jobs yet</h3><p>A "job" is one piece of work — e.g. "Kitchen refit — Mr Smith". Track costs against it.</p></div>'; return; }
  root.innerHTML = list.map(j => {
    const cost = jobCost(j);
    return `
    <div class="item" onclick="editJob('${j.id}')">
      <div class="item-hd">
        <div class="item-title">${escHTML(j.title)}</div>
        <div class="item-amount">${moneyShort(j.quote || 0)}</div>
      </div>
      <div class="item-meta">
        <span class="tag ${j.status}">${j.status}</span>
        <span>${escHTML(j.customer || '')}</span>
        <span>· cost ${moneyShort(cost)}</span>
        <span>· profit ${moneyShort((j.quote || 0) - cost)}</span>
      </div>
    </div>`;
  }).join('');
}
function jobCost(j) {
  let c = +j.labour || 0;
  c += state.receipts.filter(r => r.jobId === j.id).reduce((s, r) => s + r.amount, 0);
  const miles = state.mileage.filter(m => m.jobId === j.id).reduce((s, m) => s + m.miles, 0);
  c += miles <= TAX.carThreshold ? miles * TAX.carRate1 : miles * TAX.carRate2;
  return c;
}
function showJobModal(existing) {
  const j = existing || { id: '', title: '', customer: '', address: '', quote: '', labour: '', status: 'quoted', notes: '', created: Date.now() };
  showModal(existing ? 'Edit job' : 'New job', `
    <div class="field"><label>Title</label><input id="jbTitle" value="${escHTML(j.title)}" placeholder="Kitchen refit"></div>
    <div class="field"><label>Customer</label><input id="jbCustomer" value="${escHTML(j.customer)}" placeholder="Mr Smith"></div>
    <div class="field"><label>Address</label><input id="jbAddress" value="${escHTML(j.address)}" placeholder="12 Acacia Ave, Bath"></div>
    <div class="field-row">
      <div class="field"><label>Quoted £</label><input id="jbQuote" type="number" step="0.01" value="${j.quote}"></div>
      <div class="field"><label>Labour hours/day rate logged £</label><input id="jbLabour" type="number" step="0.01" value="${j.labour}" placeholder="0"></div>
    </div>
    <div class="field"><label>Status</label>
      <select id="jbStatus">
        <option value="quoted" ${j.status==='quoted'?'selected':''}>Quoted</option>
        <option value="started" ${j.status==='started'?'selected':''}>Started</option>
        <option value="done" ${j.status==='done'?'selected':''}>Done · ready to invoice</option>
        <option value="invoiced" ${j.status==='invoiced'?'selected':''}>Invoiced</option>
        <option value="paid" ${j.status==='paid'?'selected':''}>Paid</option>
      </select>
    </div>
    <div class="field"><label>Notes</label><textarea id="jbNotes">${escHTML(j.notes)}</textarea></div>
    <input type="hidden" id="jbId" value="${j.id}">
    <button class="btn" onclick="saveJob()">Save job</button>
    ${existing && j.status === 'done' ? `<button class="btn green" style="margin-top:8px" onclick="invoiceFromJob('${j.id}')">📤 Invoice this job</button>` : ''}
    ${existing ? `<button class="btn secondary red" style="margin-top:8px" onclick="deleteJob('${j.id}')">Delete job</button>` : ''}
  `);
}
async function saveJob() {
  const existing = state.jobs.find(x => x.id === id);
  const j = {
    id,
    created: existing?.created || Date.now(),
  };
  if (existing) Object.assign(existing, j); else state.jobs.push(j);
  await saveState();
  closeModal();
  toast('Job saved');
  renderDash();
}
function editJob(id) { const j = state.jobs.find(x => x.id === id); if (j) showJobModal(j); }
async function deleteJob(id) {
  if (!confirm('Delete this job? (receipts stay)')) return;
  state.jobs = state.jobs.filter(j => j.id !== id);
  await saveState(); closeModal(); toast('Deleted'); renderJobs(); renderDash();
}
// ═══ INVOICES ═══
function renderInvoices() {
  const list = [...state.invoices].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (!list.length) { root.innerHTML = '<div class="empty"><div class="icon">📤</div><h3>No invoices yet</h3><p>Mark a job "done", then invoice it. Or tap "Draft" to make one from scratch.</p></div>'; return; }
  root.innerHTML = list.map(i => `
    <div class="item" onclick="editInvoice('${i.id}')">
      <div class="item-hd">
        <div class="item-title">#${i.number} · ${escHTML(i.customer || 'Customer')}</div>
        <div class="item-amount">${moneyShort(i.amount)}</div>
      </div>
      <div class="item-meta">
        <span class="tag ${i.paid ? 'paid' : (i.sent ? 'sent' : 'draft')}">${i.paid ? 'paid' : (i.sent ? 'sent' : 'draft')}</span>
        <span>${fmtDate(i.date)}</span>
        ${i.cisDeducted ? `<span>· CIS −${moneyShort(i.cisDeducted)}</span>` : ''}
      </div>
    </div>`).join('');
}
function invoiceFromJob(jobId) {
  const j = state.jobs.find(x => x.id === jobId);
  if (!j) return;
  const inv = { id:'', number: (state.invoices.length + 1).toString().padStart(4, '0'), date: today(), customer: j.customer, address: j.address, lines: [{ desc: j.title, qty: 1, rate: j.quote }], amount: j.quote, sent: false, paid: false, jobId: j.id, cisDeducted: 0, notes: '' };
  showInvoiceModal(inv);
}
function showInvoiceModal(existing) {
  const i = existing || { id: '', number: (state.invoices.length + 1).toString().padStart(4, '0'), date: today(), customer: '', address: '', lines: [{ desc: '', qty: 1, rate: 0 }], amount: 0, sent: false, paid: false, paidDate: '', cisDeducted: 0, notes: 'Payment within 30 days. Bank transfer preferred.' };
  const linesHTML = (lines) => lines.map((l, idx) => `
    <div class="field-row">
      <div class="field"><label>Description</label><input class="invLineDesc" data-i="${idx}" value="${escHTML(l.desc)}"></div>
      <div class="field-row">
        <div class="field"><label>Qty/hrs</label><input class="invLineQty" type="number" step="0.5" data-i="${idx}" value="${l.qty}"></div>
        <div class="field"><label>Rate £</label><input class="invLineRate" type="number" step="0.01" data-i="${idx}" value="${l.rate}"></div>
      </div>
    </div>`).join('');
  showModal(existing && existing.id ? `Invoice #${i.number}` : 'New invoice', `
    <div class="field-row">
      <div class="field"><label>Invoice #</label><input id="invNumber" value="${i.number}"></div>
      <div class="field"><label>Date</label><input id="invDate" type="date" value="${i.date}"></div>
    </div>
    <div class="field"><label>Customer</label><input id="invCustomer" value="${escHTML(i.customer)}"></div>
    <div class="field"><label>Address</label><input id="invAddress" value="${escHTML(i.address)}"></div>
    <h3 style="margin:16px 0 8px">Lines</h3>
    <div id="invLines">${linesHTML(i.lines)}</div>
    <button class="btn small secondary" onclick="addInvLine()">+ Add line</button>
    ${state.settings.cis !== 'none' ? `
    <div class="field" style="margin-top:16px"><label>CIS deduction (${state.settings.cis}%)</label><input id="invCIS" type="number" step="0.01" value="${i.cisDeducted}" placeholder="auto-calculated"></div>` : ''}
    <div class="field"><label>Payment terms / notes</label><textarea id="invNotes">${escHTML(i.notes)}</textarea></div>
    <div class="card" style="margin-top:12px">
      <div class="row"><span class="lbl">Subtotal</span><span class="val" id="invSubtotal">£0</span></div>
      ${state.settings.cis !== 'none' ? '<div class="row"><span class="lbl">Less CIS</span><span class="val" id="invCISVal">£0</span></div>' : ''}
      <div class="row"><span class="lbl">Total due</span><span class="val gold" id="invTotal">£0</span></div>
    </div>
    <input type="hidden" id="invId" value="${i.id}">
    <input type="hidden" id="invJobId" value="${i.jobId || ''}">
    <div class="btn-row" style="margin-top:16px">
      <button class="btn" onclick="saveInvoice()">Save</button>
      <button class="btn green" onclick="markInvoicePaid()">${i.paid ? 'Mark unpaid' : '✓ Mark paid'}</button>
    </div>
    <button class="btn secondary" style="margin-top:8px" onclick="printInvoice()">📄 Generate PDF (print)</button>
    ${existing && existing.id ? `<button class="btn secondary red" style="margin-top:8px" onclick="deleteInvoice('${i.id}')">Delete</button>` : ''}
  `);
  setTimeout(() => { bindInvLines(); updateInvTotals(); }, 50);
}
function bindInvLines() {
    el.addEventListener('input', updateInvTotals);
  });
  if (cis) cis.addEventListener('input', updateInvTotals);
}
function addInvLine() {
  const idx = root.children.length;
  const div = document.createElement('div');
  div.className = 'field-row';
  div.innerHTML = `
    <div class="field"><label>Description</label><input class="invLineDesc" data-i="${idx}"></div>
    <div class="field-row">
      <div class="field"><label>Qty/hrs</label><input class="invLineQty" type="number" step="0.5" data-i="${idx}" value="1"></div>
      <div class="field"><label>Rate £</label><input class="invLineRate" type="number" step="0.01" data-i="${idx}" value="0"></div>
    </div>`;
  root.appendChild(div);
  bindInvLines();
}
function readInvLines() {
  return descs.map((d, i) => ({ desc: d.value, qty: +qtys[i].value || 0, rate: +rates[i].value || 0 }));
}
function updateInvTotals() {
  const lines = readInvLines();
  const subtotal = lines.reduce((s, l) => s + l.qty * l.rate, 0);
  const cisRate = state.settings.cis === 'none' ? 0 : parseInt(state.settings.cis) / 100;
  // CIS only on labour portion — heuristic: lines marked as "labour" or "hours" in description, else full
  let cisDeducted = 0;
  if (cisRate > 0) {
    cisDeducted = cisInput && cisInput.value !== '' ? +cisInput.value : Math.round(subtotal * cisRate * 100) / 100;
    if (cisInput && cisInput.value === '') cisInput.value = cisDeducted.toFixed(2);
  }
  const total = subtotal - cisDeducted;
}
async function saveInvoice() {
  const existing = state.invoices.find(x => x.id === id);
  const lines = readInvLines();
  const subtotal = lines.reduce((s, l) => s + l.qty * l.rate, 0);
  const inv = {
    id,
    lines,
    cisDeducted,
    amount: subtotal - cisDeducted,
    subtotal,
    sent: existing?.sent || false,
    paid: existing?.paid || false,
    paidDate: existing?.paidDate || '',
  };
  if (existing) Object.assign(existing, inv); else state.invoices.push(inv);
  // Update linked job
  if (inv.jobId) {
    const j = state.jobs.find(x => x.id === inv.jobId);
    if (j) { j.status = inv.paid ? 'paid' : 'invoiced'; }
  }
  await saveState();
  closeModal();
  toast('Invoice saved');
  renderInvoices();
  renderDash();
}
async function markInvoicePaid() {
  if (!id) { toast('Save first'); return; }
  await saveInvoice();
  const inv = state.invoices.find(x => x.id === id);
  if (!inv) return;
  inv.paid = !inv.paid;
  inv.paidDate = inv.paid ? today() : '';
  if (inv.jobId) {
    const j = state.jobs.find(x => x.id === inv.jobId);
    if (j) j.status = inv.paid ? 'paid' : 'invoiced';
  }
  await saveState();
  closeModal();
  toast(inv.paid ? 'Marked paid 🟢' : 'Marked unpaid');
  renderDash(); renderInvoices();
}
function editInvoice(id) { const i = state.invoices.find(x => x.id === id); if (i) showInvoiceModal(i); }
async function deleteInvoice(id) {
  if (!confirm('Delete this invoice?')) return;
  state.invoices = state.invoices.filter(i => i.id !== id);
  await saveState(); closeModal(); toast('Deleted'); renderInvoices(); renderDash();
}
function printInvoice() {
  let inv;
  if (id) inv = state.invoices.find(x => x.id === id);
  if (!inv) {
    // build live from form
    const lines = readInvLines();
    const subtotal = lines.reduce((s, l) => s + l.qty * l.rate, 0);
    inv = {
      lines, cisDeducted, amount: subtotal - cisDeducted, subtotal,
    };
  }
  const html = invoiceHTML(inv);
  w.document.write(html);
  w.document.close();
  setTimeout(() => w.print(), 250);
}
function invoiceHTML(inv) {
  const b = state.settings.brand;
  const linesHTML = inv.lines.map(l => `<tr><td>${escHTML(l.desc)}</td><td style="text-align:right">${l.qty}</td><td style="text-align:right">${money(l.rate)}</td><td style="text-align:right">${money(l.qty * l.rate)}</td></tr>`).join('');
  return `<!DOCTYPE html><html><head><title>Invoice #${inv.number}</title><style>
    body { font: 14px/1.5 system-ui, sans-serif; max-width: 720px; margin: 40px auto; padding: 20px; color: #1a1a17; }
    h1 { font-size: 32px; margin: 0; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 32px; border-bottom: 2px solid #e8a012; padding-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    th { text-align: left; background: #f5f1e8; padding: 8px; }
    td { padding: 8px; border-bottom: 1px solid #ddd; }
    .totals { margin-left: auto; width: 300px; }
    .totals .row { display: flex; justify-content: space-between; padding: 6px 0; }
    .totals .row.grand { border-top: 2px solid #1a1a17; font-weight: bold; font-size: 18px; margin-top: 8px; padding-top: 12px; }
    @media print { body { margin: 0; padding: 16px; } }
  </style></head><body>
    <div class="head">
      <div>
        <h1 style="color:#e8a012">INVOICE</h1>
        <div>#${inv.number} · ${fmtDate(inv.date)}</div>
      </div>
      <div style="text-align:right">
        <h2>${escHTML(b.name)}</h2>
        <div style="color:#666">${escHTML(b.sub)}</div>
      </div>
    </div>
    <div style="margin-bottom:24px"><strong>To:</strong><br>${escHTML(inv.customer)}<br>${escHTML(inv.address).replace(/\n/g,'<br>')}</div>
    <table>
      <thead><tr><th>Description</th><th style="text-align:right">Qty</th><th style="text-align:right">Rate</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>${linesHTML}</tbody>
    </table>
    <div class="totals">
      <div class="row"><span>Subtotal</span><span>${money(inv.subtotal || inv.amount)}</span></div>
      ${inv.cisDeducted ? `<div class="row"><span>CIS deduction</span><span>−${money(inv.cisDeducted)}</span></div>` : ''}
      <div class="row grand"><span>Total due</span><span>${money(inv.amount)}</span></div>
    </div>
    ${inv.notes ? `<div style="margin-top:32px;border-top:1px solid #ddd;padding-top:16px;color:#666">${escHTML(inv.notes).replace(/\n/g,'<br>')}</div>` : ''}
  </body></html>`;
}
// ═══ INCOME (got paid directly, no invoice) ═══
function showIncomeModal() {
  showModal('Record payment received', `
    <p class="muted" style="margin-bottom:12px;font-size:13px">For when you got paid without an invoice — cash job, bank transfer, etc.</p>
    <div class="field"><label>From</label><input id="incCustomer" placeholder="Mrs Patel"></div>
    <div class="field-row">
      <div class="field"><label>Amount £</label><input id="incAmount" type="number" step="0.01"></div>
      <div class="field"><label>Date</label><input id="incDate" type="date" value="${today()}"></div>
    </div>
    ${state.settings.cis !== 'none' ? `<div class="field"><label>CIS deducted £ (if any)</label><input id="incCIS" type="number" step="0.01" placeholder="0"></div>` : ''}
    <div class="field"><label>Notes</label><textarea id="incNotes" placeholder="What was the job?"></textarea></div>
    <button class="btn" onclick="saveIncome()">Save payment</button>
  `);
}
async function saveIncome() {
  const i = {
    id: uid(),
  };
  if (!i.amount) { toast('Enter amount'); return; }
  state.income.push(i);
  await saveState();
  closeModal();
  toast(`+${money(i.amount)} recorded`);
  renderDash();
}
// ═══ TAX VIEW ═══
function renderTax() {
  const t = calcTax();
}
async function saveSettings() {
  await saveState();
  toast('Settings saved');
  renderTax();
  renderDash();
}
// ═══ MTD QUARTERLY ═══
function generateMTD() {
  const ranges = {
    Q1: ['04-06', '07-05'],
    Q2: ['07-06', '10-05'],
    Q3: ['10-06', '01-05'],
    Q4: ['01-06', '04-05'],
  };
  const t = calcTax();
  const [start, end] = ranges[q];
  const income = state.income.filter(i => inQuarter(i.date, q)).reduce((s, i) => s + i.amount, 0)
               + state.invoices.filter(i => i.paid && inQuarter(i.paidDate || i.date, q)).reduce((s, i) => s + i.amount, 0);
  const expenses = state.receipts.filter(r => inQuarter(r.date, q)).reduce((s, r) => s + r.amount, 0);
  const miles = state.mileage.filter(m => inQuarter(m.date, q)).reduce((s, m) => s + m.miles, 0);
  const mileageAllow = miles <= TAX.carThreshold ? miles * TAX.carRate1 : (TAX.carThreshold * TAX.carRate1) + (miles - TAX.carThreshold) * TAX.carRate2;
  const profit = Math.max(0, income - expenses - mileageAllow);
    <div class="good">
      <h3 style="color:var(--text);margin-bottom:8px">${q} report ready</h3>
      <div class="row"><span class="lbl">Period</span><span class="val">${start} → ${end}</span></div>
      <div class="row"><span class="lbl">Income</span><span class="val green">${money(income)}</span></div>
      <div class="row"><span class="lbl">Expenses</span><span class="val">${money(expenses)}</span></div>
      <div class="row"><span class="lbl">Mileage (${miles} mi)</span><span class="val">${money(mileageAllow)}</span></div>
      <div class="row"><span class="lbl"><b>Profit for quarter</b></span><span class="val gold">${money(profit)}</span></div>
      <button class="btn small" style="margin-top:12px" onclick="exportMTD('${q}')">📥 Download as text</button>
    </div>
  `;
}
function inQuarter(date, q) {
  if (!date) return false;
  const d = new Date(date);
  const m = d.getMonth(); // 0=Jan
  if (q === 'Q1') return (m >= 3 && m <= 5) || (m === 6 && d.getDate() <= 5); // Apr 6 - Jul 5
  if (q === 'Q2') return (m === 6 && d.getDate() >= 6) || m === 7 || m === 8 || (m === 9 && d.getDate() <= 5);
  if (q === 'Q3') return (m === 9 && d.getDate() >= 6) || m === 10 || m === 11 || (m === 0 && d.getDate() <= 5);
  if (q === 'Q4') return (m === 0 && d.getDate() >= 6) || m === 1 || m === 2 || (m === 3 && d.getDate() <= 5);
  return false;
}
function exportMTD(q) {
  const income = state.income.filter(i => inQuarter(i.date, q)).reduce((s, i) => s + i.amount, 0)
               + state.invoices.filter(i => i.paid && inQuarter(i.paidDate || i.date, q)).reduce((s, i) => s + i.amount, 0);
  const expenses = state.receipts.filter(r => inQuarter(r.date, q)).reduce((s, r) => s + r.amount, 0);
  const miles = state.mileage.filter(m => inQuarter(m.date, q)).reduce((s, m) => s + m.miles, 0);
  const text = `MTD Quarterly Submission Data — ${q} — ${state.settings.brand.name}\n` +
               `Generated: ${new Date().toISOString()}\n\n` +
               `Income:        ${money(income)}\n` +
               `Expenses:      ${money(expenses)}\n` +
               `Mileage:       ${miles} miles (${money(miles <= TAX.carThreshold ? miles * TAX.carRate1 : (TAX.carThreshold * TAX.carRate1) + (miles - TAX.carThreshold) * TAX.carRate2)})\n` +
               `Profit:        ${money(Math.max(0, income - expenses - (miles <= TAX.carThreshold ? miles * TAX.carRate1 : (TAX.carThreshold * TAX.carRate1) + (miles - TAX.carThreshold) * TAX.carRate2)))}\n\n` +
               `--- Receipts ---\n` +
               state.receipts.filter(r => inQuarter(r.date, q)).map(r => `${r.date}  ${(r.vendor||'').padEnd(30)} ${money(r.amount).padStart(10)}  [${r.category||''}]`).join('\n') +
               `\n\n--- Income ---\n` +
               state.income.filter(i => inQuarter(i.date, q)).map(i => `${i.date}  ${(i.customer||'').padEnd(30)} ${money(i.amount).padStart(10)}${i.cisDeducted ? ' (CIS −' + money(i.cisDeducted) + ')' : ''}`).join('\n') +
               state.invoices.filter(i => i.paid && inQuarter(i.paidDate || i.date, q)).map(i => `${i.paidDate || i.date}  Inv #${i.number} ${(i.customer||'').padEnd(20)} ${money(i.amount).padStart(10)}`).join('\n');
  downloadText(`mtd-${q}-${today()}.txt`, text);
}
function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// ═══ SETTINGS ═══
function showSettings() {
  showModal('Settings', `
    <h3>Your brand</h3>
    <div class="field-row">
      <div class="field"><label>Name</label><input id="stName" value="${escHTML(state.settings.brand.name)}"></div>
      <div class="field"><label>Mark (1 letter)</label><input id="stMark" maxlength="2" value="${escHTML(state.settings.brand.mark)}"></div>
    </div>
    <div class="field"><label>Sub-line</label><input id="stSub" value="${escHTML(state.settings.brand.sub)}"></div>
    <h3 style="margin-top:24px">AI keys (all optional · use any one)</h3>
    <p class="muted" style="font-size:13px;margin-bottom:8px">Unlocks smart receipt scanning + conversational "ask the books" answers. Pick whichever you have. <a style="color:var(--gold)" href="https://aistudio.google.com/apikey" target="_blank">Gemini is free</a>. Keys stay on your phone.</p>
    <div class="field"><label>Gemini key <span class="muted">· free tier available</span></label><input id="stGemini" type="password" value="${escHTML(state.settings.geminiKey)}" placeholder="paste · optional"></div>
    <div class="field"><label>Anthropic key <span class="muted">· Claude</span></label><input id="stAnthropic" type="password" value="${escHTML(state.settings.anthropicKey || '')}" placeholder="paste · optional"></div>
    <div class="field"><label>OpenAI key <span class="muted">· GPT</span></label><input id="stOpenAI" type="password" value="${escHTML(state.settings.openaiKey || '')}" placeholder="paste · optional"></div>
    <div class="field"><label>OpenRouter key <span class="muted">· any model</span></label><input id="stOpenRouter" type="password" value="${escHTML(state.settings.openrouterKey || '')}" placeholder="paste · optional"></div>
    <p class="muted" style="font-size:11px;margin-top:-4px">Tier priority: Anthropic → OpenAI → Gemini → OpenRouter → Local (Ollama on :11434 if running) → built-in rules.</p>
    <h3 style="margin-top:24px">Backup</h3>
    <div class="btn-row">
      <button class="btn secondary" onclick="exportAll()">📥 Export everything</button>
      <button class="btn secondary" onclick="importAll()">📤 Restore</button>
    </div>
    <h3 style="margin-top:24px">Danger zone</h3>
    <button class="btn red" onclick="resetAll()">Reset all data</button>
    <div style="margin-top:24px;text-align:center;color:var(--muted);font-size:12px">
      FallAccount Trades · v${VERSION}<br>
    </div>
    <div style="margin-top:16px"><button class="btn" onclick="saveAllSettings()">Save settings</button></div>
  `);
}
async function saveAllSettings() {
  Cascade._localProbed = undefined;  // force re-probe with new keys
  await saveState();
  applyBrand();
  closeModal();
  toast('Saved');
}
function applyBrand() {
  document.title = state.settings.brand.name;
}
function exportAll() {
  const data = JSON.stringify({ exported: new Date().toISOString(), version: VERSION, state }, null, 2);
  downloadText(`fallaccount-backup-${today()}.json`, data);
  toast('Backup downloaded');
}
function importAll() {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = 'application/json,.json';
  i.onchange = async () => {
    const f = i.files[0]; if (!f) return;
    const text = await f.text();
    try {
      const obj = JSON.parse(text);
      if (obj.state) {
        if (!confirm('This will REPLACE all current data with the backup. Continue?')) return;
        state = Object.assign(state, obj.state);
        await saveState();
        applyBrand();
        closeModal();
        toast('Restored');
        renderDash();
      }
    } catch (e) { toast('Bad backup file'); }
  };
  i.click();
}
async function resetAll() {
  if (!confirm('This deletes EVERYTHING. Sure?')) return;
  if (!confirm('Last chance. Definitely sure?')) return;
  state = { receipts: [], jobs: [], invoices: [], mileage: [], income: [], settings: state.settings, meta: { created: Date.now(), version: VERSION } };
  await saveState();
  closeModal();
  toast('Reset');
  renderDash();
}
// ═══════════════════════════════════════════
// ESTATE POWER · cascade · bloom · mesh · KCC
// hidden behind the simple "ask the books" bar
// the user sees one input · we route through:
//   T0 built-in domain rules (always available)
//   T1 WebLLM in-browser (if loaded)
//   T2 FallCore local proxy (if reachable on localhost)
//   T3 multi-provider API (Gemini, Claude, OpenAI, OpenRouter)
// ═══════════════════════════════════════════
// ═══ BLOOM · text → 7-ring vector ═══
// ported from teslasolar/MissCassandra · canonical fall-bloom
const BLOOM_PRIMES = [2, 3, 5, 7, 11, 13, 17];
const BLOOM_BANDS = [
  /\b(ground|raw|input|domain|business|trade|sole|trader)\b/g,        // R0
  /\b(parse|detect|find|search|extract|how much|when|who|what)\b/g,   // R1
  /\b(check|verify|gate|rule|exclude|allowable|valid|threshold)\b/g,  // R2
  /\b(brand|feel|trust|client|customer|reputation|relationship)\b/g,  // R3
  /\b(invoice|email|send|publish|report|tell|show|generate)\b/g,      // R4
  /\b(compare|vs|against|mirror|reflect|review|audit)\b/g,            // R5
  /\b(watch|track|log|history|past|trend|projection|forecast)\b/g,    // R6
];
function bloom(text) {
  const t = String(text || '').toLowerCase();
  const counts = BLOOM_BANDS.map(re => (t.match(re) || []).length);
  const maxC = Math.max(1, ...counts);
  const vec = counts.map(c => Math.max(0, Math.min(5, Math.round((c / maxC) * 5))));
  const dom = vec.indexOf(Math.max(...vec));
  return { vec, dominantRing: dom, sum: vec.reduce((a, b) => a + b, 0) };
}
// ═══ CASCADE · T0 → T3 ═══
  // probe what's available right now
  async detectTier() {
    if (await Cascade._probeLocal()) return 'T2';
    const s = state.settings;
    if (s.geminiKey || s.openaiKey || s.anthropicKey || s.openrouterKey) return 'T3';
    return 'T0';
  },
  async _probeLocal() {
    if (Cascade._localProbed !== undefined) return Cascade._localProbed;
    try {
      const r = await Promise.race([
        fetch('http://127.0.0.1:11434/api/tags').then(r => r.ok),
        new Promise(res => setTimeout(() => res(false), 400)),
      ]);
      Cascade._localProbed = !!r;
    } catch (e) { Cascade._localProbed = false; }
    return Cascade._localProbed;
  },
  // call available provider · prompt in, text out · falls through tiers
  async generate(prompt, opts = {}) {
    const tier = await Cascade.detectTier();
    try {
      if (tier === 'T3') return { tier, text: await Cascade._callApi(prompt, opts) };
      if (tier === 'T2') return { tier, text: await Cascade._callLocal(prompt, opts) };
      if (tier === 'T1') return { tier, text: await Cascade._callWebLLM(prompt, opts) };
    } catch (e) { /* fall through to T0 */ }
    return { tier: 'T0', text: null };
  },
  async _callApi(prompt, opts) {
    const s = state.settings;
    // try in priority: anthropic > openai > gemini > openrouter
    if (s.anthropicKey) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': s.anthropicKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: 'claude-haiku-4-5', max_tokens: 800, messages: [{ role: 'user', content: prompt }] })
      });
      const d = await r.json();
      return d?.content?.[0]?.text || '';
    }
    if (s.openaiKey) {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + s.openaiKey },
        body: JSON.stringify({ model: 'gpt-4o-mini', messages: [{ role: 'user', content: prompt }] })
      });
      const d = await r.json();
      return d?.choices?.[0]?.message?.content || '';
    }
    if (s.geminiKey) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${s.geminiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });
      const d = await r.json();
      return d?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    }
    if (s.openrouterKey) {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + s.openrouterKey, 'HTTP-Referer': location.origin },
        body: JSON.stringify({ model: 'meta-llama/llama-3.3-70b-instruct', messages: [{ role: 'user', content: prompt }] })
      });
      const d = await r.json();
      return d?.choices?.[0]?.message?.content || '';
    }
    return null;
  },
  async _callLocal(prompt, opts) {
    // FallCore proxy or Ollama on localhost:11434
    const r = await fetch('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'llama3.2', prompt, stream: false })
    });
    const d = await r.json();
    return d?.response || '';
  },
  async _callWebLLM(prompt, opts) {
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 800,
    }).then(r => r.choices?.[0]?.message?.content || '');
  },
});
// ═══ KCC · contribution ledger · silent ═══
const KCC = {
  log(ring, action, weight = 1) {
    if (!state.kcc) state.kcc = [];
    state.kcc.push({ ts: Date.now(), ring, action, weight });
    if (state.kcc.length > 500) state.kcc = state.kcc.slice(-500);
    saveState();
    try { FALL_CHANNELS.signal.postMessage({ source: 'fallaccount-trades', type: 'kcc', ring, action, weight, ts: Date.now() }); } catch (e) {}
  },
  totals() {
    const s = { R0: 0, R1: 0, R2: 0, R3: 0, R4: 0, R5: 0, R6: 0 };
    (state.kcc || []).forEach(e => { if (s[e.ring] !== undefined) s[e.ring] += e.weight; });
    return s;
  },
};
// ═══ ASK THE BOOKS · NL query router ═══
// T0 always works · upgrades transparently if T1+ available
async function ask(q) {
  if (!q) return;
  KCC.log('R1', 'ask', 1);
  outBox.style.display = 'block';
  outBox.innerHTML = '<span class="muted">thinking...</span>';
  // T0: built-in domain handlers (always work, instant, offline)
  const handler = routeQuery(q);
  if (handler) {
    const result = handler();
    outBox.innerHTML = result;
    return;
  }
  // T1+: cascade to LLM for things T0 doesn't recognise
  const tier = await Cascade.detectTier();
  if (tier === 'T0') {
    outBox.innerHTML = `<div class="muted">I didn't recognise that question. Try one of:</div>
      <ul style="margin-top:8px;padding-left:20px;color:var(--text)">
        <li>"how much did I spend at Screwfix this month"</li>
        <li>"anyone overdue paying me"</li>
        <li>"how much tax am I going to owe"</li>
        <li>"compare this quarter to last"</li>
        <li>"what's my biggest expense category"</li>
        <li>"any jobs I forgot to invoice"</li>
      </ul>
      <div class="muted" style="margin-top:8px;font-size:12px">To get conversational AI answers, add a free Gemini key in Settings.</div>`;
    return;
  }
  // Build context for LLM from current data
  const t = calcTax();
  const context = `You are an accountant for a UK sole trader (builder/plumber/sparky). Answer based on this live data. Keep answers SHORT (2-4 sentences max), no jargon, money in £, dates in UK format. The user is using a phone.
LIVE DATA:
- Income this tax year: £${t.income.toFixed(2)}
- Expenses this tax year: £${t.expenses.toFixed(2)}
- Mileage allowance: £${t.mileageAllow.toFixed(2)} (${t.mileageTotal} miles)
- Taxable profit: £${t.profit.toFixed(2)}
- Estimated tax to set aside: £${t.total.toFixed(2)}
- Receipts logged: ${state.receipts.length}
- Jobs: ${state.jobs.length} (${state.jobs.filter(j => j.status === 'paid').length} paid)
- Invoices: ${state.invoices.length} (${state.invoices.filter(i => i.paid).length} paid, ${state.invoices.filter(i => i.sent && !i.paid).length} sent-unpaid)
- CIS deductions taken: £${t.cisTaken.toFixed(2)}
Recent receipts (last 10): ${state.receipts.slice(-10).map(r => `${r.date} ${r.vendor} £${r.amount} (${r.category})`).join('; ')}
USER QUESTION: ${q}
Answer:`;
  try {
    const result = await Cascade.generate(context);
    if (result && result.text) {
      outBox.innerHTML = escHTML(result.text).replace(/\n/g, '<br>') + `<div class="muted" style="margin-top:8px;font-size:11px">via ${result.tier}</div>`;
      KCC.log('R4', 'answer', 1);
    } else {
      outBox.innerHTML = '<span class="muted">No response · check Settings for API key.</span>';
    }
  } catch (e) {
    outBox.innerHTML = '<span class="muted">Network issue · try again.</span>';
  }
}
function askPreset(q) {
  ask(q);
}
// ═══ T0 QUERY ROUTER · built-in handlers · always works offline ═══
function routeQuery(q) {
  const ql = q.toLowerCase();
  // Spend at vendor
  if (/spent? at|spending at|how much.*at/.test(ql)) {
    const vendorMatch = q.match(/at\s+([A-Z][a-zA-Z& ]+|screwfix|toolstation|travis perkins|jewson|wickes|b&q|selco)/i);
    if (vendorMatch) {
      const vendor = vendorMatch[1].toLowerCase();
      const period = /this month/.test(ql) ? 'month' : (/this year|ytd/.test(ql) ? 'year' : 'all');
      return () => spendAt(vendor, period);
    }
  }
  // Overdue
  if (/overdue|owed|chase|unpaid/.test(ql)) return () => overdueReport();
  // Tax owed
  if (/(tax|hmrc).*(owe|owing|going to|need|set aside)|how much.*tax/.test(ql)) return () => taxAnswer();
  // Compare quarter
  if (/compare.*quarter|last quarter|previous quarter/.test(ql)) return () => quarterCompare();
  // Biggest expense
  if (/biggest|largest|top.*(expense|cost|category)/.test(ql)) return () => topCategory();
  // Forgot to invoice
  if (/forgot.*invoice|done but.*invoice|outstanding job/.test(ql)) return () => forgotInvoice();
  // Profit / income
  if (/profit|earnings|income/.test(ql) && /this (month|year)/.test(ql)) return () => profitSummary();
  return null;
}
function spendAt(vendor, period) {
  const now = new Date();
  const cutoff = period === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1) : (period === 'year' ? new Date(now.getFullYear(), 3, 6) : new Date(0));
  const matches = state.receipts.filter(r => r.vendor.toLowerCase().includes(vendor) && new Date(r.date) >= cutoff);
  const total = matches.reduce((s, r) => s + r.amount, 0);
  return `<b>${money(total)}</b> at vendors matching "${escHTML(vendor)}" ${period === 'month' ? 'this month' : period === 'year' ? 'this tax year' : 'all time'}.<br><span class="muted">${matches.length} receipt${matches.length === 1 ? '' : 's'}.</span>`;
}
function overdueReport() {
  const now = Date.now();
  const overdue = state.invoices.filter(i => i.sent && !i.paid && (now - new Date(i.date).getTime()) > 30 * 86400000);
  if (!overdue.length) return `<b class="green">All paid up.</b> No invoices sitting unpaid past 30 days.`;
  const total = overdue.reduce((s, i) => s + i.amount, 0);
  return `<b class="red">${money(total)} overdue</b> across ${overdue.length} invoice${overdue.length === 1 ? '' : 's'}:<br>${overdue.map(i => `· ${escHTML(i.customer || 'unknown')} · ${money(i.amount)} · ${fmtDate(i.date)}`).join('<br>')}`;
}
function taxAnswer() {
  const t = calcTax();
  return `<b>${money(t.total)}</b> to set aside for HMRC at year-end (Jan 31).<br>That's <b>${money(t.monthly)}/month</b> from now till the deadline.<br><span class="muted">Income £${moneyShort(t.income)} − Expenses £${moneyShort(t.expenses + t.mileageAllow)} = Profit £${moneyShort(t.profit)}. Income tax ${money(t.it)} + NI ${money(t.ni)} − CIS credit ${money(t.cisTaken)}.</span>`;
}
function quarterCompare() {
  const now = new Date();
  const m = now.getMonth();
  const thisQ = m < 3 ? 'Q4' : m < 6 ? 'Q1' : m < 9 ? 'Q2' : 'Q3';
  const lastQ = thisQ === 'Q1' ? 'Q4' : thisQ === 'Q2' ? 'Q1' : thisQ === 'Q3' ? 'Q2' : 'Q3';
  const thisData = quarterData(thisQ);
  const lastData = quarterData(lastQ);
  const delta = thisData.profit - lastData.profit;
  const arrow = delta >= 0 ? '↑' : '↓';
  const cls = delta >= 0 ? 'green' : 'red';
  return `<b>${thisQ}</b> profit: ${money(thisData.profit)} · <b>${lastQ}</b>: ${money(lastData.profit)}<br><span class="${cls}">${arrow} ${money(Math.abs(delta))}</span> · income ${money(thisData.income)} (vs ${money(lastData.income)}) · expenses ${money(thisData.expenses)} (vs ${money(lastData.expenses)})`;
}
function quarterData(q) {
  const income = state.income.filter(i => inQuarter(i.date, q)).reduce((s, i) => s + i.amount, 0)
               + state.invoices.filter(i => i.paid && inQuarter(i.paidDate || i.date, q)).reduce((s, i) => s + i.amount, 0);
  const expenses = state.receipts.filter(r => inQuarter(r.date, q)).reduce((s, r) => s + r.amount, 0);
  return { income, expenses, profit: income - expenses };
}
function topCategory() {
  const byCat = {};
  state.receipts.forEach(r => { byCat[r.category] = (byCat[r.category] || 0) + r.amount; });
  const sorted = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  if (!sorted.length) return `<span class="muted">No expenses logged yet.</span>`;
  return `Top expense categories:<br>${sorted.slice(0, 5).map(([c, v], i) => `${i + 1}. <b>${c}</b> · ${money(v)}`).join('<br>')}`;
}
function forgotInvoice() {
  const todo = state.jobs.filter(j => j.status === 'done' || j.status === 'started');
  if (!todo.length) return `<b class="green">All clean.</b> No jobs sitting un-invoiced.`;
  return `<b class="red">${todo.length} job${todo.length === 1 ? '' : 's'}</b> to invoice:<br>${todo.map(j => `· ${escHTML(j.title)} · ${escHTML(j.customer || '')} · quoted ${money(j.quote || 0)}`).join('<br>')}`;
}
function profitSummary() {
  const t = calcTax();
  return `Profit this tax year: <b>${money(t.profit)}</b><br>Income ${money(t.income)} − Expenses ${money(t.expenses + t.mileageAllow)}.`;
}
// ═══ SMART INSIGHTS · auto-detected · runs on dashboard render ═══
function buildInsights() {
  const insights = [];
  const now = Date.now();
  // forgot-to-invoice
  const todo = state.jobs.filter(j => j.status === 'done');
  if (todo.length) insights.push({ severity: 'warn', msg: `<b>${todo.length} job${todo.length === 1 ? '' : 's'}</b> marked done but not yet invoiced. <a onclick="switchView(\'jobs\')" style="color:var(--gold);cursor:pointer">Open jobs →</a>` });
  // overdue
  const overdue = state.invoices.filter(i => i.sent && !i.paid && (now - new Date(i.date).getTime()) > 30 * 86400000);
  if (overdue.length) {
    const total = overdue.reduce((s, i) => s + i.amount, 0);
    insights.push({ severity: 'warn', msg: `<b>${money(total)}</b> overdue across ${overdue.length} invoice${overdue.length === 1 ? '' : 's'}. <a onclick="switchView(\'invoices\')" style="color:var(--gold);cursor:pointer">Chase →</a>` });
  }
  // tax threshold warnings
  const t = calcTax();
  if (t.profit > 45000 && t.profit < 50270) insights.push({ severity: 'warn', msg: `You're <b>${money(50270 - t.profit)}</b> from the 40% tax bracket. After that, every extra pound is taxed at 40%.` });
  if (t.income > 76500 && state.settings.vat === 'none') insights.push({ severity: 'warn', msg: `Income approaching VAT threshold (£90k). <b>${money(90000 - t.income)}</b> headroom left. <a onclick="switchView(\'tax\')" style="color:var(--gold);cursor:pointer">Settings →</a>` });
  // missing-job-link receipts (top 5 by amount with no job)
  const orphan = state.receipts.filter(r => !r.jobId && r.amount > 50);
  if (orphan.length > 5) insights.push({ severity: 'info', msg: `<b>${orphan.length} receipts</b> over £50 not linked to any job — link them to improve per-job profit tracking.` });
  if (!insights.length) { card.style.display = 'none'; return; }
  card.style.display = 'block';
  body.innerHTML = insights.map(i => `<div class="${i.severity === 'warn' ? 'warn' : 'good'}">${i.msg}</div>`).join('');
}
// ═══ POST-MESSAGE API · let other Fall* tools query us ═══
  const m = e.data;
  if (!m || m.target !== 'fallaccount-trades' || !m.action) return;
  let resp = null;
  try {
    if (m.action === 'tax_snapshot') resp = calcTax();
    else if (m.action === 'ping') resp = { ok: true, source: 'fallaccount-trades', prime: PRIME, version: VERSION };
    else if (m.action === 'ask') resp = await Cascade.generate(m.prompt || '');
    else if (m.action === 'kcc_totals') resp = KCC.totals();
  } catch (err) { resp = { error: err.message }; }
  e.source?.postMessage({ target: m.source || '*', responseTo: m.action, data: resp }, '*');
});
// hook into existing render dash to also render insights
const _origRenderDash = renderDash;
renderDash = function() {
  _origRenderDash();
  buildInsights();
};
// initial tier badge on boot
(async () => {
  const tier = await Cascade.detectTier();
  if (el) el.textContent = tier === 'T0' ? 'offline · all basic Q&A works' : tier;
})();
// ═══ KONOMI LICENCE SHIM ═══
// Ed25519 dead-mode envelope · 30-day trial · single-licence-per-device
// In sovereign form this just stamps "active" — keeps surface compatible with mesh
  active: true,
  tier: 'sovereign',
  trial: false,
  licenceId: null,
  check: () => ({ ok: true, tier: 'sovereign', note: 'Single-file sovereign build · no licence gate' }),
};
// ═══ FALLMESH SHIM ═══
try {
  const sig = new BroadcastChannel('fall-signal');
  sig.postMessage({ source: 'fallaccount-trades', type: 'hello', prime: PRIME, version: VERSION, ts: Date.now() });
  sig.addEventListener('message', e => {
    const m = e.data;
    // listen for fleet events · placeholder for cross-tool flows
    if (m && m.type === 'ping') sig.postMessage({ source: 'fallaccount-trades', type: 'pong', prime: PRIME });
  });
} catch (e) { /* no-op offline */ }
// ═══ BOOT ═══
(async function init() {
  await loadState();
  applyBrand();
  renderDash();
  // Hide modal on background click
  // First-time hint
  if (!state.receipts.length && !state.jobs.length && !state.income.length) {
    setTimeout(() => toast('Welcome. Tap "Add receipt" to start.'), 600);
  }
})();

// Named exports for the primary API surface
export { loadConfig };
export { saveConfig };
export { $ };
export { esc };
export { aiTier };
export { renderAiChip };
export { loadWebLLM };
export { aiComplete };
export { aiCloudCall };
export { meshStart };

export { FALL_KIT_VERSION };
export { KCC_MINT_URL };
export { WEBLLM_MODELS };
export { DEFAULT_MODEL };
export { T3_PROVIDERS };
export { STATE };
export { MESH_CHANNEL };
export { STUN_SERVERS };
export { VERSION };
export { PRIME };
