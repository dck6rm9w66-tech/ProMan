/* ═══════════════════════════════════════════════════════════
   ProMan · Lokaler KI-Assistent
   ───────────────────────────────────────────────────────────
   Anbieter (alle lokal, keine Cloud):
     • browser – eingebaute Browser-KI über die Prompt API
                 (Chrome: Gemini Nano · Edge: Aion Instruct)
     • ollama  – Ollama auf diesem Computer (localhost:11434)
     • openai  – LM Studio & andere OpenAI-kompatible Server
   Grundregeln:
     • Die KI schlägt vor, der Mensch bestätigt (Vorschau, Rückgängig).
     • Antworten kommen als JSON (Schema) und werden geprüft;
       die KI schreibt nie direkt in die Daten.
     • Einstellungen gelten pro Gerät/Browser (localStorage).
   ═══════════════════════════════════════════════════════════ */

const AI_DEF = { enabled: false, address: 'du', provider: 'browser', wlModel: '', ollamaUrl: 'http://localhost:11434', ollamaModel: '', oaUrl: 'http://localhost:1234/v1', oaModel: '', otToken: '' };
const AI = { cfg: null, ctl: null, lmLang: null, status: null };

function aiCfg() {
    if (AI.cfg) return AI.cfg;
    let c = {}; try { c = JSON.parse(localStorage.getItem('pm_ai') || '{}'); } catch (e) {}
    return (AI.cfg = Object.assign({}, AI_DEF, c));
}
function aiSaveCfg(patch) {
    AI.cfg = Object.assign(aiCfg(), patch); AI.status = null;
    try { localStorage.setItem('pm_ai', JSON.stringify(AI.cfg)); } catch (e) {}
    aiApplyBody();
}
function aiOn() { return !!aiCfg().enabled; }
function aiApplyBody() { if (document.body) document.body.classList.toggle('pm-ai-on', aiOn()); }
function aiIsEdge() { return /\bEdg\//.test(navigator.userAgent || ''); }
function aiBrowserModel() { return aiIsEdge() ? 'Aion Instruct (Edge)' : 'Gemini Nano (Chrome)'; }
function aiLang() { const l = (appData && appData.settings && appData.settings.language) || 'de'; return ['de', 'en', 'fr'].includes(l) ? l : 'de'; }
/* Ansprache (Du/Sie) – gespeichert pro Gerät, bleibt nach Neustart erhalten */
function aiAddress() { return aiCfg().address === 'sie' ? 'sie' : 'du'; }
function aiAddrRule() {
    const sie = aiAddress() === 'sie', l = aiLang();
    if (l === 'fr') return sie ? 'Vouvoie les lecteurs (vous, votre).' : 'Tutoie les lecteurs (tu, ton, ta).';
    if (l === 'en') return sie ? 'Use a polite, formal tone.' : 'Use a friendly, informal tone.';
    return sie ? 'Sprich die Leserinnen und Leser per «Sie» an (Sie, Ihnen, Ihr; Anrede z. B. «Guten Tag»).' : 'Sprich die Leserinnen und Leser per «Du» an (du, dir, dein bzw. ihr, euch; Anrede z. B. «Hallo» oder «Hoi»).';
}
function aiSetAddress(a) { aiSaveCfg({ address: a === 'sie' ? 'sie' : 'du' }); document.querySelectorAll('[data-ai-addr]').forEach(b => b.classList.toggle('is-on', b.dataset.aiAddr === aiAddress())); }
function aiAddrToggle(onChange) {
    return `<div class="ai-seg ai-addr" role="radiogroup" aria-label="${escapeHtml(_t('ai_addr'))}" title="${escapeHtml(_t('ai_addr'))}">${['du', 'sie'].map(a => `<button type="button" role="radio" data-ai-addr="${a}" class="ai-seg-btn ${aiAddress() === a ? 'is-on' : ''}" onclick="aiSetAddress('${a}')${onChange ? '; ' + onChange : ''}">${escapeHtml(_t('ai_addr_' + a))}</button>`).join('')}</div>`;
}
function aiLangName() { return { de: 'Deutsch (Schweizer Rechtschreibung: «ss» statt «ß»)', en: 'Englisch', fr: 'Französisch' }[aiLang()]; }

/* Origin-Trial-Token (z. B. für Edge) so früh wie möglich einfügen */
(function () {
    const tok = aiCfg().otToken;
    if (tok) { const m = document.createElement('meta'); m.httpEquiv = 'origin-trial'; m.content = tok; document.head.appendChild(m); }
})();
if (document.body) aiApplyBody(); else document.addEventListener('DOMContentLoaded', aiApplyBody);

/* ── Hilfen ─────────────────────────────────────────────── */
const AI_WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
function aiIso(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function aiToday() { const d = new Date(); return `Heute ist ${AI_WD[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()} (${aiIso(d)}).`; }
function aiDate(s) { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return ''; const d = new Date(s + 'T00:00'); return isNaN(d) ? '' : s; }
function aiTime(s) { return s && /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : ''; }
function aiPlain(html) { const d = document.createElement('div'); d.innerHTML = html || ''; return (d.innerText || d.textContent || '').replace(/\s+\n/g, '\n').trim(); }
function aiClip(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
function aiFmt(d) { if (!d) return ''; try { return typeof fmtDate === 'function' ? fmtDate(d) : d; } catch (e) { return d; } }
function aiJson(text) {
    if (text && typeof text === 'object') return text;
    let s = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    try { return JSON.parse(s); } catch (e) {}
    const a = s.search(/[\[{]/), b = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
    if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) {} }
    throw new Error(_t('ai_err_json'));
}
/* Namen aus einer Liste zuordnen (exakt → Anfang → enthält → Vorname) */
function aiMatch(list, name, key) {
    key = key || 'name'; name = String(name || '').trim().toLowerCase();
    if (!name || !list || !list.length) return null;
    const val = x => String((key === '_self' ? x : x[key]) || '').toLowerCase();
    return list.find(x => val(x) === name) || list.find(x => val(x).startsWith(name)) || list.find(x => name.startsWith(val(x)) && val(x).length > 2)
        || list.find(x => val(x).includes(name) && name.length > 2) || list.find(x => val(x).split(/\s+/)[0] === name.split(/\s+/)[0]) || null;
}
/* Mini-Markdown → HTML (Überschriften, Listen, fett, Absätze) */
function aiMd(text) {
    const lines = escapeHtml(String(text || '')).split(/\r?\n/);
    let html = '', list = null;
    const inline = s => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>');
    const close = () => { if (list) { html += `</${list}>`; list = null; } };
    lines.forEach(l => {
        const t = l.trim();
        let m;
        if (!t) { close(); return; }
        if ((m = t.match(/^#{1,4}\s+(.*)$/))) { close(); html += `<h4>${inline(m[1])}</h4>`; return; }
        if ((m = t.match(/^[-*•]\s+(.*)$/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; return; }
        if ((m = t.match(/^\d+[.)]\s+(.*)$/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; return; }
        close(); html += `<p>${inline(t)}</p>`;
    });
    close();
    return html;
}

/* ── Anbieter ───────────────────────────────────────────── */
async function aiFetch(url, opts, ms) {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), ms || 4000);
    try { return await fetch(url, Object.assign({ signal: ctl.signal }, opts || {})); } finally { clearTimeout(to); }
}
function _lmOpts(l) { return { expectedInputs: [{ type: 'text', languages: [l] }], expectedOutputs: [{ type: 'text', languages: [l] }] }; }
async function aiLmPick() {
    if (!('LanguageModel' in self)) return null;
    const langs = [...new Set([aiLang(), 'de', 'en'])];
    for (const l of langs) {
        try { const a = await LanguageModel.availability(_lmOpts(l)); if (a && a !== 'unavailable') return { lang: l, avail: a }; } catch (e) {}
    }
    try { const a = await LanguageModel.availability(); if (a && a !== 'unavailable') return { lang: null, avail: a }; } catch (e) {}
    return { lang: null, avail: 'unavailable' };
}

/* ── WebLLM: KI direkt im Browser über WebGPU ────────────────
   Für Geräte ohne eingebaute Browser-KI, z. B. iPhone 15 Pro (iOS 26),
   iPad, Mac/Safari, Firefox. Das Modell wird einmalig geladen und im
   Browser-Speicher behalten; Eingaben verlassen das Gerät nicht. */
const AI_WL_VER = '0.2.89';
const AI_WL_URL = `https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@${AI_WL_VER}/+esm`;
const AI_WL_MODELS = [
    { base: 'Qwen2.5-1.5B-Instruct', gb: 1.6, key: 'ai_wl_m_small' },
    { base: 'Qwen3-1.7B', gb: 2.0, key: 'ai_wl_m_q3', think: true },
    { base: 'Qwen2.5-0.5B-Instruct', gb: 0.9, key: 'ai_wl_m_tiny' },
    { base: 'Qwen2.5-3B-Instruct', gb: 2.5, key: 'ai_wl_m_mid', big: true },
    { base: 'Qwen3-4B', gb: 3.4, key: 'ai_wl_m_large', think: true, big: true }
];
AI.wl = { mod: null, engine: null, engineId: '', loading: null, loadingId: '' };
function aiIsIOS() { const ua = navigator.userAgent || ''; return /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function aiIsMobile() { return aiIsIOS() || /Android|Mobi/i.test(navigator.userAgent || ''); }
async function aiGpuInfo() {
    if (AI.gpu) return AI.gpu;
    if (!navigator.gpu) return (AI.gpu = { ok: false });
    try { const a = await navigator.gpu.requestAdapter(); return (AI.gpu = a ? { ok: true, f16: !!(a.features && a.features.has('shader-f16')) } : { ok: false }); }
    catch (e) { return (AI.gpu = { ok: false }); }
}
function aiWlModelDef() { const c = aiCfg(); return AI_WL_MODELS.find(m => m.base === c.wlModel) || AI_WL_MODELS[aiIsMobile() ? 0 : 3]; }
function aiWlModelId(def, f16) { return `${def.base}-${f16 ? 'q4f16_1' : 'q4f32_1'}-MLC`; }
async function aiWlLib() { if (!AI.wl.mod) AI.wl.mod = await (AI.wlImport ? AI.wlImport() : import(AI_WL_URL)); return AI.wl.mod; }
async function aiWlEngine(onProgress) {
    const g = await aiGpuInfo(); if (!g.ok) throw new Error(_t(aiIsIOS() ? 'ai_st_ios_old' : 'ai_st_nogpu'));
    const id = aiWlModelId(aiWlModelDef(), g.f16);
    if (AI.wl.engine && AI.wl.engineId === id) return AI.wl.engine;
    if (AI.wl.loading && AI.wl.loadingId === id) return AI.wl.loading;
    const lib = await aiWlLib();
    if (AI.wl.engine) { try { await AI.wl.engine.unload(); } catch (e) {} AI.wl.engine = null; AI.wl.engineId = ''; }
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}   /* Modell nicht automatisch löschen lassen */
    AI.wl.loadingId = id;
    AI.wl.loading = lib.CreateMLCEngine(id, { initProgressCallback: r => onProgress && onProgress(r.progress || 0, r.text || '') }, { context_window_size: 8192 })
        .then(eng => { AI.wl.engine = eng; AI.wl.engineId = id; return eng; });
    try { return await AI.wl.loading; } finally { AI.wl.loading = null; AI.wl.loadingId = ''; }
}
/* XGrammar versteht nicht jedes Schema-Schlüsselwort → vereinfachen */
function aiWlSchema(sc) { return JSON.parse(JSON.stringify(sc, (k, v) => (k === 'default' || k === 'maxItems' || k === 'minItems') ? undefined : v)); }
function aiWlClean(t) { return String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^\s*<think>[\s\S]*$/, '').trim(); }
async function aiWlGenerate({ system, user, schema, onChunk, signal }) {
    const eng = await aiWlEngine();
    const def = aiWlModelDef();
    const req = { messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.3, max_tokens: schema ? 1600 : 1400 };
    if (def.think) req.extra_body = { enable_thinking: false };
    if (schema) req.response_format = { type: 'json_object', schema: JSON.stringify(aiWlSchema(schema)) };
    const stop = () => { try { eng.interruptGenerate(); } catch (e) {} };
    if (signal) signal.addEventListener('abort', stop);
    try {
        if (onChunk && !schema) {
            req.stream = true;
            let full = '';
            for await (const ch of await eng.chat.completions.create(req)) {
                const d = ch && ch.choices && ch.choices[0] && ch.choices[0].delta && ch.choices[0].delta.content;
                if (d) { full += d; onChunk(aiWlClean(full)); }
                if (signal && signal.aborted) break;
            }
            return aiWlClean(full);
        }
        const r = await eng.chat.completions.create(req);
        const txt = aiWlClean(r && r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content);
        return schema ? aiJson(txt) : txt;
    } finally { if (signal) signal.removeEventListener('abort', stop); }
}
/* Beste Wahl für dieses Gerät (beim Einschalten) */
function aiBestProvider() { const gpu = AI.gpu ? AI.gpu.ok : !!navigator.gpu; return ('LanguageModel' in self) ? 'browser' : (gpu ? 'webllm' : (aiIsIOS() ? 'ollama' : 'browser')); }
function aiToggle(on) {
    const patch = { enabled: on };
    if (on && aiCfg().provider === 'browser' && !('LanguageModel' in self)) patch.provider = aiBestProvider();
    aiSaveCfg(patch); renderAiPanel();
}

/* Status: { state: ready|download|downloading|missing|error, title, detail, models? } */
async function aiStatus(force) {
    if (AI.status && !force) return AI.status;
    const c = aiCfg();
    let st;
    try {
        if (c.provider === 'browser') {
            const p = await aiLmPick();
            if (!p) st = { state: 'missing', title: _t('ai_st_nobrowser'), detail: _t(aiIsIOS() ? 'ai_hint_ios_browser' : aiIsEdge() ? 'ai_hint_edge' : 'ai_hint_chrome') };
            else if (p.avail === 'available') { AI.lmLang = p.lang; st = { state: 'ready', title: _tf('ai_st_ready', { m: aiBrowserModel() }), detail: p.lang && p.lang !== aiLang() ? _t('ai_st_lang_fallback') : '' }; }
            else if (p.avail === 'downloadable') { AI.lmLang = p.lang; st = { state: 'download', title: _t('ai_st_download'), detail: _t('ai_st_download_d') }; }
            else if (p.avail === 'downloading') { AI.lmLang = p.lang; st = { state: 'downloading', title: _t('ai_st_downloading'), detail: '' }; }
            else st = { state: 'missing', title: _t('ai_st_unavail'), detail: _t(aiIsEdge() ? 'ai_hint_edge' : 'ai_hint_hw') };
        } else if (c.provider === 'webllm') {
            const g = await aiGpuInfo();
            const def = aiWlModelDef();
            if (!g.ok) st = { state: 'missing', title: _t(aiIsIOS() ? 'ai_st_ios_old' : 'ai_st_nogpu'), detail: _t(aiIsIOS() ? 'ai_hint_ios_old' : 'ai_hint_nogpu') };
            else {
                const id = aiWlModelId(def, g.f16);
                if (AI.wl.engine && AI.wl.engineId === id) st = { state: 'ready', title: _tf('ai_st_ready', { m: def.base }), detail: '' };
                else {
                    let cached = false;
                    try { const lib = await aiWlLib(); cached = await lib.hasModelInCache(id); }
                    catch (e) { st = { state: 'error', title: _t('ai_st_wl_lib'), detail: _t('ai_hint_wl_lib') }; }
                    if (!st) st = cached ? { state: 'ready', title: _tf('ai_st_ready', { m: def.base }), detail: _t('ai_wl_cached') }
                        : { state: 'download', title: _tf('ai_wl_dl', { gb: def.gb.toString().replace('.', aiLang() === 'en' ? '.' : ',') }), detail: _t(aiIsIOS() ? 'ai_wl_dl_ios' : 'ai_wl_dl_d') };
                }
            }
        } else if (c.provider === 'ollama') {
            const r = await aiFetch(c.ollamaUrl.replace(/\/+$/, '') + '/api/tags');
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const j = await r.json(); const models = (j.models || []).map(m => m.name);
            if (!models.length) st = { state: 'missing', title: _t('ai_st_nomodel'), detail: _t('ai_hint_ollama_pull'), models };
            else { if (!c.ollamaModel || !models.includes(c.ollamaModel)) { AI.cfg.ollamaModel = models[0]; try { localStorage.setItem('pm_ai', JSON.stringify(AI.cfg)); } catch (e) {} } st = { state: 'ready', title: _tf('ai_st_ready', { m: aiCfg().ollamaModel }), detail: '', models }; }
        } else {
            const r = await aiFetch(c.oaUrl.replace(/\/+$/, '') + '/models');
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const j = await r.json(); const models = (j.data || []).map(m => m.id);
            if (!models.length) st = { state: 'missing', title: _t('ai_st_nomodel'), detail: _t('ai_hint_lms_load'), models };
            else { if (!c.oaModel || !models.includes(c.oaModel)) { AI.cfg.oaModel = models[0]; try { localStorage.setItem('pm_ai', JSON.stringify(AI.cfg)); } catch (e) {} } st = { state: 'ready', title: _tf('ai_st_ready', { m: aiCfg().oaModel }), detail: '', models }; }
        }
    } catch (e) {
        st = { state: 'error', title: _t('ai_st_noconn'), detail: _t(c.provider === 'ollama' ? 'ai_hint_ollama' : 'ai_hint_lms') };
    }
    return (AI.status = st);
}

/* Browser-Modell herunterladen (braucht einen Klick des Nutzers) */
async function aiDownloadModel(onProgress) {
    if (aiCfg().provider === 'webllm') { await aiWlEngine(onProgress); AI.status = null; return; }
    const p = await aiLmPick(); if (!p) throw new Error(_t('ai_st_nobrowser'));
    const s = await LanguageModel.create(Object.assign({}, p.lang ? _lmOpts(p.lang) : {}, {
        monitor(m) { m.addEventListener('downloadprogress', e => onProgress && onProgress(e.loaded)); }
    }));
    s.destroy(); AI.status = null;
}

/* Kernaufruf: Text (oder JSON bei schema) erzeugen */
/* ---------- Schutz vor Endlosschleifen ----------
   Kleine Modelle (v. a. die KI im Browser) wiederholen bei langen Aufzählungen gelegentlich dieselbe Zeile,
   bis sie abstürzen. Wiederholt sich eine Zeile dreimal (oder dieselbe Aufgabe in vielen Zeilen), wird die
   Ausgabe angehalten und um die Wiederholungen bereinigt. */
function aiLineKey(l) { return String(l).toLowerCase().replace(/^[\s>*•\-–\d.)]+/, '').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim(); }
/* Index der ersten Zeile, ab der sich ein Muster festfährt: derselbe Block aus 1–6 Zeilen dreimal direkt
   hintereinander, oder vier Listenzeilen in Folge zur selben Aufgabe («TraTa – 2 h», «TraTa – 2,5 h» …). */
function aiLoopAt(lines) {
    const L = lines.map(aiLineKey).map((k, i) => ({ k, i })).filter(x => x.k.length >= 4);
    for (let j = 0; j < L.length; j++) {
        for (let p = 1; p <= 6; p++) {
            if (j + 3 * p > L.length) break;
            let ok = true;
            for (let q = 0; q < p && ok; q++) ok = L[j + q].k === L[j + p + q].k && L[j + q].k === L[j + 2 * p + q].k;
            if (ok) return L[j + p].i;                        /* erste Wiederholung weg, Original bleibt */
        }
        const head = x => x.k.split(/ [–—-] | \(|:/)[0].trim();
        if (head(L[j]).length >= 6 && j + 3 < L.length && [1, 2, 3].every(d => head(L[j + d]) === head(L[j]))) return L[j + 1].i;
    }
    return -1;
}
function aiLoopCut(full) {
    const lines = String(full).split('\n'); lines.pop();          /* letzte, evtl. unvollständige Zeile nicht werten */
    const at = aiLoopAt(lines);
    return at < 0 ? null : aiDedupe(lines.slice(0, at).join('\n'));
}
/* Festgefahrene Wiederholungen am Ende kappen und direkt doppelte Zeilen entfernen */
function aiDedupe(text) {
    let lines = String(text || '').split('\n');
    const at = aiLoopAt(lines); if (at >= 0) lines = lines.slice(0, at);
    return lines.filter((l, i) => { const k = aiLineKey(l); if (k.length < 8) return true; let j = i - 1; while (j >= 0 && !lines[j].trim()) j--; return j < 0 || aiLineKey(lines[j]) !== k; }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
async function aiGuarded(args) {
    const inner = new AbortController(), ext = args.signal;
    if (ext) { if (ext.aborted) inner.abort(); else ext.addEventListener('abort', () => inner.abort(), { once: true }); }
    let loop = null;
    const onChunk = full => { if (loop !== null) return; const c = aiLoopCut(full); if (c !== null) { loop = c; inner.abort(); return; } if (args.onChunk) args.onChunk(full); };
    try {
        const txt = await aiGenerate(Object.assign({}, args, { guard: false, signal: inner.signal, onChunk }));
        return loop !== null ? loop : aiDedupe(txt);
    } catch (e) {
        if (loop !== null && !(ext && ext.aborted)) return loop;
        throw e;
    }
}
async function aiGenerate(args) {
    if (args.guard && !args.schema) return aiGuarded(args);
    const { system, user, schema, onChunk, signal } = args;
    const c = aiCfg();
    if (c.provider === 'webllm') return aiWlGenerate(args);
    if (c.provider === 'browser') {
        const p = await aiLmPick();
        if (!p || p.avail === 'unavailable') throw new Error(_t('ai_st_unavail'));
        const s = await LanguageModel.create(Object.assign({}, p.lang ? _lmOpts(p.lang) : {}, { initialPrompts: [{ role: 'system', content: system }], signal }));
        try {
            if (schema) return aiJson(await s.prompt(user, { responseConstraint: schema, signal }));
            if (onChunk) {
                let full = '';
                for await (const ch of s.promptStreaming(user, { signal })) { full = ch.startsWith(full) && full ? ch : full + ch; onChunk(full); }
                return full;
            }
            return await s.prompt(user, { signal });
        } finally { try { s.destroy(); } catch (e) {} }
    }
    const messages = [{ role: 'system', content: system }, { role: 'user', content: user }];
    const stream = !!onChunk && !schema;
    let url, body;
    if (c.provider === 'ollama') {
        url = c.ollamaUrl.replace(/\/+$/, '') + '/api/chat';
        body = { model: c.ollamaModel, messages, stream, options: { temperature: 0.3, num_ctx: 8192 } };
        if (schema) body.format = schema;
    } else {
        url = c.oaUrl.replace(/\/+$/, '') + '/chat/completions';
        body = { model: c.oaModel, messages, stream, temperature: 0.3 };
        if (schema) body.response_format = { type: 'json_schema', json_schema: { name: 'antwort', schema, strict: false } };
    }
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
    if (!r.ok) throw new Error('HTTP ' + r.status + ' – ' + aiClip(await r.text().catch(() => ''), 160));
    if (!stream) {
        const j = await r.json();
        const txt = c.provider === 'ollama' ? (j.message && j.message.content) : (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content);
        return schema ? aiJson(txt) : (txt || '');
    }
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', full = '';
    for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n'); buf = lines.pop();
        for (let l of lines) {
            l = l.trim(); if (!l) continue;
            if (c.provider === 'ollama') { try { const j = JSON.parse(l); if (j.message && j.message.content) { full += j.message.content; onChunk(full); } } catch (e) {} }
            else if (l.startsWith('data:')) { const d = l.slice(5).trim(); if (d === '[DONE]') continue; try { const j = JSON.parse(d); const dl = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content; if (dl) { full += dl; onChunk(full); } } catch (e) {} }
        }
    }
    return full;
}
function aiBudget(kind) { const p = aiCfg().provider; if (p === 'webllm') return kind === 'report' ? 7000 : 4500; const b = p === 'browser'; return kind === 'report' ? (b ? 9000 : 26000) : (b ? 5500 : 18000); }

/* ── Daten → kompakter Kontext ──────────────────────────── */
function aiUserName(id) { const u = (appData.users || []).find(x => x.id === id); return u ? u.name : ''; }
function aiStackName(id) { const s = (appData.projectStacks || []).find(x => x.id === id); return s ? s.name : ''; }
function aiTaskDue(t) { return t.dueDate ? String(t.dueDate).slice(0, 10) : ''; }
function aiTaskLine(t, ref) {
    const st = (appData.statuses || []).find(x => x.id === t.status);
    const due = aiTaskDue(t), today = aiIso(new Date());
    const cl = t.checklist || [];
    const openCl = cl.filter(c => !c.done).slice(0, 3).map(c => c.title).filter(Boolean);
    const bits = [ref, aiClip(t.projectName, 70)];
    const sn = aiStackName(t.projectStackId); if (sn) bits.push('Stack: ' + aiClip(sn, 40));
    bits.push('Status: ' + (isTaskDone(t) ? 'erledigt' : (st ? statusTitle(st) : '-')) + (t.isPaused ? ' (pausiert)' : ''));
    if (t.startDate) bits.push('Start ' + String(t.startDate).slice(0, 10));
    if (due) bits.push('Fällig ' + due + (!isTaskDone(t) && due < today ? ' (ÜBERFÄLLIG)' : ''));
    const an = aiUserName(t.assigneeId); if (an) bits.push('Zuständig: ' + an);
    if (t.priority && t.priority !== 'medium') bits.push('Prio ' + ({ high: 'hoch', low: 'niedrig' }[t.priority] || t.priority));
    if (cl.length) bits.push(`Checkliste ${cl.filter(c => c.done).length}/${cl.length}` + (openCl.length ? ' – offen: ' + openCl.map(x => aiClip(x, 40)).join('; ') : ''));
    if (isTaskDone(t) && t.completedAt) bits.push('Erledigt am ' + aiIso(new Date(t.completedAt)));
    return bits.join(' | ');
}
/* Relevante Aufgaben für eine Frage auswählen (ohne KI, nach Treffern/Datum) */
function aiPickTasks(question, budget) {
    const q = String(question || '').toLowerCase();
    const words = q.split(/[^a-zäöüéèàç0-9]+/i).filter(w => w.length > 3);
    const wantDone = /erledigt|abgeschlossen|fertig|geschafft|completed|done|termin/.test(q);
    const wantOver = /überfällig|ueberfaellig|verspät|verzug|spät|overdue|kritisch|risik/.test(q);
    const wantWeek = /woche|heute|morgen|bald|nächst|demnächst|week|today/.test(q);
    const today = aiIso(new Date()), in7 = aiIso(new Date(Date.now() + 7 * 864e5));
    const scored = (appData.tasks || []).map(t => {
        const done = isTaskDone(t);
        const hay = [t.projectName, aiStackName(t.projectStackId), aiUserName(t.assigneeId), (t.checklist || []).map(c => c.title).join(' '), aiPlain(t.description).slice(0, 300)].join(' ').toLowerCase();
        let s = words.reduce((a, w) => a + (hay.includes(w) ? 3 : 0), 0);
        const due = aiTaskDue(t);
        if (!done) s += 1; else if (!wantDone) s -= 2;
        if (!done && due && due < today) s += wantOver ? 4 : 1;
        if (!done && due && due >= today && due <= in7) s += wantWeek ? 3 : 0.5;
        return { t, s };
    }).sort((a, b) => b.s - a.s);
    const out = []; let used = 0;
    for (const x of scored) {
        if (x.s <= 0 && out.length >= 12) break;
        const line = aiTaskLine(x.t, 'T' + (out.length + 1));
        if (used + line.length > budget) break;
        out.push({ t: x.t, line }); used += line.length + 1;
    }
    return out;
}
function aiStacksSummary() {
    return (appData.projectStacks || []).slice(0, 25).map(s => {
        const ts = (appData.tasks || []).filter(t => t.projectStackId === s.id);
        return `${aiClip(s.name, 50)}: ${ts.filter(t => !isTaskDone(t)).length} offen / ${ts.length} gesamt` + (s.dueDate ? `, Ende ${String(s.dueDate).slice(0, 10)}` : '');
    }).join('\n');
}

/* ── Dialog ─────────────────────────────────────────────── */
function aiModal() {
    let m = document.getElementById('aiModal');
    if (!m) {
        m = document.createElement('div');
        m.className = 'modal-overlay'; m.id = 'aiModal'; m.style.zIndex = '3100';
        m.onclick = e => { if (e.target === m) aiClose(); };
        m.innerHTML = `<div class="modal-content ai-modal" role="dialog" aria-modal="true" aria-labelledby="aiTitle">
            <div class="modal-header">
                <button class="secondary icon-btn modal-close-btn" onclick="aiClose()" title="${escapeHtml(t('close'))}" aria-label="${escapeHtml(t('close'))}"><i class="fas fa-arrow-left mc-back"></i><i class="fas fa-times mc-x"></i></button>
                <h3 id="aiTitle"></h3>
                <span class="ai-model-chip" id="aiModelChip"></span>
            </div>
            <div class="ai-body" id="aiBody"></div>
            <div class="modal-footer ai-foot" id="aiFoot"></div>
        </div>`;
        document.body.appendChild(m);
    }
    return m;
}
function aiModelLabel() { const c = aiCfg(); if (c.provider === 'webllm') return aiWlModelDef().base; return c.provider === 'browser' ? aiBrowserModel() : (c.provider === 'ollama' ? c.ollamaModel : c.oaModel) || ''; }
function aiOpen(title, body, foot) {
    const m = aiModal();
    document.getElementById('aiTitle').innerHTML = `<i class="fas fa-wand-magic-sparkles"></i> ${escapeHtml(title)}`;
    document.getElementById('aiModelChip').textContent = aiModelLabel();
    aiSet(body, foot);
    m.classList.add('active');
}
function aiSet(body, foot) {
    if (body !== undefined) document.getElementById('aiBody').innerHTML = body;
    if (foot !== undefined) { const f = document.getElementById('aiFoot'); f.innerHTML = foot || ''; f.hidden = !foot; f.classList.remove('is-compact'); }
}
function aiClose() { aiAbort(); AI.back = null; const m = document.getElementById('aiModal'); if (m) m.classList.remove('active'); }
function aiAbort() { if (AI.ctl) { try { AI.ctl.abort(); } catch (e) {} AI.ctl = null; } }
function aiLoadingHtml(msg) {
    return `<div class="ai-loading" role="status"><div class="ai-orb"><i class="fas fa-wand-magic-sparkles"></i></div>
        <p>${escapeHtml(msg || _t('ai_thinking'))}</p><div class="ai-shimmer"><span></span><span></span><span></span></div></div>`;
}
function aiErrHtml(e) {
    return `<div class="ai-error"><i class="fas fa-triangle-exclamation"></i><p>${escapeHtml(_t('ai_err'))}</p><small>${escapeHtml(e && e.message ? e.message : String(e))}</small></div>`;
}
/* Sicherstellen, dass die KI bereit ist – sonst Hinweis mit Weg in die Einstellungen */
async function aiReady() {
    if (!aiOn()) { aiNotReady({ title: _t('ai_off'), detail: _t('ai_off_d') }); return false; }
    const st = await aiStatus();
    if (st.state === 'ready') return true;
    if (st.state === 'download' || st.state === 'downloading') {
        aiOpen(_t('ai_title'), `<div class="ai-empty"><i class="fas fa-cloud-arrow-down"></i><p>${escapeHtml(st.title)}</p><small>${escapeHtml(st.detail || '')}</small><div class="ai-progress" id="aiDlBar" hidden><span></span></div></div>`,
            `<button class="secondary" onclick="aiClose()">${escapeHtml(t('cancel'))}</button><button onclick="aiDlFromModal()"><i class="fas fa-download"></i> ${escapeHtml(_t('ai_dl_btn'))}</button>`);
        return false;
    }
    aiNotReady(st);
    return false;
}
function aiNotReady(st) {
    aiOpen(_t('ai_title'), `<div class="ai-empty"><i class="fas fa-plug-circle-xmark"></i><p>${escapeHtml(st.title)}</p><small>${escapeHtml(st.detail || '')}</small></div>`,
        `<button class="secondary" onclick="aiClose()">${escapeHtml(t('close'))}</button><button onclick="aiClose(); aiOpenSettings();"><i class="fas fa-gear"></i> ${escapeHtml(_t('ai_to_settings'))}</button>`);
}
async function aiDlFromModal() {
    const bar = document.getElementById('aiDlBar'); if (bar) bar.hidden = false;
    try { await aiDownloadModel(p => { if (bar) bar.firstElementChild.style.width = Math.round(p * 100) + '%'; }); aiClose(); showToast(_t('ai_dl_done')); }
    catch (e) { aiSet(aiErrHtml(e)); }
}
function aiOpenSettings() { if (typeof openSettings === 'function') openSettings(); setTimeout(() => { if (typeof switchSettingsTab === 'function') switchSettingsTab('set-ai'); }, 60); }

/* Gemeinsamer Ablauf: Laden → KI → Ergebnis rendern */
async function aiRun(job, render, loadingMsg) {
    aiAbort(); AI.ctl = new AbortController();
    const ctl = AI.ctl;
    aiSet(aiLoadingHtml(loadingMsg), `<button class="secondary" onclick="aiClose()">${escapeHtml(t('cancel'))}</button>`);
    try { const res = await job(ctl.signal); if (ctl.signal.aborted) return; render(res); }
    catch (e) { if (ctl.signal.aborted || (e && e.name === 'AbortError')) return; console.warn('[KI]', e); aiSet(aiErrHtml(e), `<button class="secondary" onclick="aiClose()">${escapeHtml(t('close'))}</button>`); }
    finally { if (AI.ctl === ctl) AI.ctl = null; }
}

/* ═══ 0 · Start (✨ in der Kopfleiste) + Navigation ═════ */
/* AI.back merkt sich, wohin «Zurück» führt: 'home' | 'pickStack' | 'pickTask' | null (= schliessen).
   Wird beim Schliessen zurückgesetzt; innere Schritte ändern es nicht. */
AI.back = null;
function aiSetBack(b) { if (b !== undefined) AI.back = b || null; }
function aiGoBack() {
    aiAbort();
    const b = AI.back;
    if (b === 'home') aiHome();
    else if (b === 'pickStack') aiPickStack('home');
    else if (b === 'pickTask') aiPickTask('home');
    else aiClose();
}
function aiBackBtn() {
    return AI.back ? `<button class="secondary" onclick="aiGoBack()"><i class="fas fa-arrow-left"></i> ${escapeHtml(_t(AI.back === 'home' ? 'ai_overview' : 'ai_back'))}</button>` : '';
}
function aiCancelOrBack() { return aiBackBtn() || `<button class="secondary" onclick="aiClose()">${escapeHtml(t('cancel'))}</button>`; }

async function aiHome() {
    if (!(await aiReady())) return;
    AI.back = null;
    const card = (ico, k, fn, small) => `<button type="button" class="ai-card ${small ? 'is-small' : ''}" onclick="${fn}"><span class="ai-card-ico"><i class="fas ${ico}"></i></span><span><b>${escapeHtml(_t(k))}</b><small>${escapeHtml(_t(k + '_d'))}</small></span></button>`;
    const hasStacks = (appData.projectStacks || []).length, hasTasks = (appData.tasks || []).length;
    aiOpen(_t('ai_title'), `<div class="ai-cards">
        ${card('fa-list-check', 'ai_a_tasks', "aiTasksFromText('', 'home')")}
        ${card('fa-comments', 'ai_a_ask', "aiAskDialog('', 'home')")}
    </div>
    <div class="ai-home-h">${escapeHtml(_t('ai_reports'))}</div>
    <div class="ai-cards is-grid">
        ${card('fa-calendar-week', 'ai_r_week', "aiPeriodReport('week', 'home')", 1)}
        ${card('fa-calendar-days', 'ai_r_month', "aiPeriodReport('month', 'home')", 1)}
        ${hasStacks ? card('fa-layer-group', 'ai_a_stack', "aiPickStack('home')", 1) : ''}
        ${hasTasks ? card('fa-file-lines', 'ai_a_task', "aiPickTask('home')", 1) : ''}
    </div><p class="ai-privacy"><i class="fas fa-lock"></i> ${escapeHtml(_t('ai_privacy'))}</p>`, '');
}
/* Kompatibilität (Suche, ältere Aufrufe) */
function aiWeeklyReport(back) { return aiPeriodReport('week', back); }

/* ═══ 1 · Aufgaben aus Text ══════════════════════════════ */
/* ── 1a · Aufgabe/Stack aus Text ─────────────────────────
   Ergebnis: genau eine Aufgabe ODER ein Stack mit allen erkennbaren Feldern,
   dazu proaktive Vorschläge (Checkliste/Meilensteine, Bucket, Priorität …).
   Vorschläge der KI sind mit ✨ markiert und lassen sich abwählen. */
let _aiTasks = [];
let _aiEnt = null;
let _aiEntForce = 'auto';
const AI_ITEM_SCHEMA = { type: 'array', maxItems: 12, items: { type: 'object', required: ['title'], properties: { title: { type: 'string' }, date: { type: 'string' }, hours: { type: 'number' }, fromText: { type: 'boolean' } } } };
const AI_ENT_SCHEMA = {
    type: 'object', required: ['type', 'name'],
    properties: {
        type: { type: 'string', enum: ['task', 'stack', 'combo'] }, name: { type: 'string' },
        stack: { type: 'string' }, assignee: { type: 'string' }, status: { type: 'string' }, priority: { type: 'string', enum: ['low', 'medium', 'high'] },
        stakeholder: { type: 'string' }, bucket: { type: 'string' },
        startDate: { type: 'string' }, startTime: { type: 'string' }, dueDate: { type: 'string' }, dueTime: { type: 'string' },
        budget: { type: 'number' },
        recurrence: { type: 'string', enum: ['none', 'daily', 'weekly', 'monthly', 'yearly', 'custom'], default: 'none' }, recurrenceEvery: { type: 'number' }, recurrenceUnit: { type: 'string', enum: ['days', 'weeks', 'months'] },
        notes: { type: 'string' },
        checklist: AI_ITEM_SCHEMA,
        links: { type: 'array', maxItems: 10, items: { type: 'string' } },
        tasks: { type: 'array', maxItems: 12, items: { type: 'object', required: ['name'], properties: {
            name: { type: 'string' }, assignee: { type: 'string' }, status: { type: 'string' }, priority: { type: 'string', enum: ['low', 'medium', 'high'] },
            startDate: { type: 'string' }, dueDate: { type: 'string' }, notes: { type: 'string' }, checklist: AI_ITEM_SCHEMA, links: { type: 'array', maxItems: 5, items: { type: 'string' } }, fromText: { type: 'boolean' }
        } } },
        inferred: { type: 'array', items: { type: 'string' } }
    }
};
const AI_ENT_TYPES = ['auto', 'task', 'stack', 'combo'];
async function aiTasksFromText(prefill, back) {
    if (!(await aiReady())) return;
    aiSetBack(back);
    const seg = `<div class="ai-seg" role="tablist">${AI_ENT_TYPES.map(k => `<button type="button" class="ai-seg-btn ${_aiEntForce === k ? 'is-on' : ''}" onclick="_aiEntForce='${k}'; this.parentElement.querySelectorAll('.ai-seg-btn').forEach(b=>b.classList.toggle('is-on', b===this))">${escapeHtml(_t('ai_e_' + k))}</button>`).join('')}</div>`;
    aiOpen(_t('ai_a_tasks'), `${seg}<label class="ai-label" for="aiTxt">${escapeHtml(_t('ai_tasks_label'))}</label>
        <textarea id="aiTxt" class="ai-textarea" rows="8" placeholder="${escapeHtml(_t('ai_tasks_ph'))}">${escapeHtml(prefill || '')}</textarea>
        <p class="ai-tip"><i class="fas fa-lightbulb"></i> ${escapeHtml(_t('ai_tasks_tip'))}</p>`,
        `${aiCancelOrBack()}<span style="flex:1"></span><button onclick="aiEntRun()"><i class="fas fa-wand-magic-sparkles"></i> ${escapeHtml(_t('ai_tasks_go'))}</button>`);
    setTimeout(() => { const ta = document.getElementById('aiTxt'); if (ta) { ta.focus(); ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); aiEntRun(); } }); } }, 80);
}
function aiEntSystem(force) {
    const L = arr => arr.length ? arr.map(x => '«' + x + '»').join(', ') : '(keine)';
    const statuses = (appData.statuses || []).map(s => statusTitle(s));
    const typeRule = force === 'task' ? 'type ist immer «task».' : force === 'stack' ? 'type ist immer «stack».' : force === 'combo' ? 'type ist immer «combo».'
        : 'type: «combo», wenn der Text ein Projekt mit mehreren eigenständigen Arbeitspaketen beschreibt (verschiedene Ergebnisse, Zuständige oder Gewerke); «stack», wenn es ein Projekt mit Phasen ist, aber keine einzelnen Aufgaben braucht; sonst «task» (eine einzelne Tätigkeit).';
    const dateRule = 'NUR wenn der Text ein Datum oder eine Frist nennt (JJJJ-MM-TT); relative Angaben («bis Freitag», «nächste Woche», «Ende Monat», «in zwei Wochen») vom heutigen Datum aus umrechnen; «nächste Woche» ohne Tag = Freitag der nächsten Woche. Steht kein Datum im Text, LEER lassen – ProMan plant die Termine selbst anhand der Auslastung. Nie ein Datum in der Vergangenheit.';
    return `Du bist der Assistent der Projektmanagement-App ProMan. Du liest aus einem Text GENAU EINE Aufgabe, GENAU EINEN Stack (Projekt) oder EINEN Stack mit mehreren Aufgaben (combo) mit allen erkennbaren Angaben aus und machst proaktive Vorschläge.
${aiToday()} Arbeitstage sind Montag bis Freitag.
- ${typeRule}
- name: kurz und aktiv (max. 8 Wörter), ohne Datum und Personennamen. Bei stack/combo der Projektname.
- stack (nur bei task): genau ein Name aus ${L((appData.projectStacks || []).map(s => s.name))}, wenn genannt oder eindeutig passend, sonst leer.
- assignee: genau ein Name aus ${L((appData.users || []).map(u => u.name))}, sonst leer.
- stakeholder: genau ein Name aus ${L((appData.stakeholders || []).map(s => s.name))}, wenn genannt oder eindeutig passend (Kunde, Firma, Abteilung), sonst leer.
- bucket: genau einer aus ${L(appData.buckets || [])}, wenn thematisch passend, sonst leer.
- status: bei task genau einer aus ${L(statuses)} (Standard: «${statuses[0] || ''}», ausser der Text sagt z. B. «läuft bereits» oder «wartet auf Freigabe»); bei stack/combo «active», «paused» oder «completed» (Standard «active»).
- priority (nur task): «high» bei dringend/sofort/wichtig oder Frist innerhalb von 3 Arbeitstagen, «low» bei irgendwann/optional, sonst «medium».
- startDate, dueDate: ${dateRule} startTime, dueTime: HH:MM nur wenn genannt.
- budget: genannter Betrag als Zahl (ohne Währung), sonst 0. (Den Gesamtaufwand nicht angeben – er ergibt sich aus den Stunden der Checklistenpunkte.)
- recurrence: Standard ist «none». Nur wenn der Text ausdrücklich eine Wiederholung nennt (z. B. «jede Woche», «monatlich», «alle 2 Wochen»): «daily», «weekly», «monthly», «yearly» oder «custom» (z. B. «alle 2 Wochen» = custom, recurrenceEvery 2, recurrenceUnit «weeks»). Eine einmalige Frist ist KEINE Wiederholung.
- notes: die wichtigsten Infos und Kontext aus dem Text in 1–4 Sätzen oder Stichpunkten («- »). Nichts erfinden.
- checklist: bei task Teilschritte, bei stack/combo Meilensteine/Phasen – in sinnvoller Reihenfolge, je max. 8 Wörter mit Verb. Schritte aus dem Text mit fromText=true. Ergänze proaktiv 3–6 sinnvolle weitere als Vorschlag (fromText=false), wenn der Text nicht schon vollständig ist. date nur wenn genannt (JJJJ-MM-TT), hours = geschätzter Aufwand (0.25–16).
- tasks (NUR bei combo): die Aufgaben im Stack in sinnvoller Reihenfolge, 3–10 Stück. Aufgaben aus dem Text mit fromText=true; ergänze fehlende, typische Arbeitspakete proaktiv mit fromText=false. Pro Aufgabe: name, assignee (aus der Liste oben, sonst leer), status (aus der Liste oben), priority, startDate/dueDate (${dateRule}), notes (1–2 Sätze), checklist (2–6 Teilschritte mit hours, Regeln wie oben), links.
- links: alle URLs, Webadressen und Datei- oder Ordnerpfade aus dem Text, unverändert.
- inferred: Namen der Felder, die du abgeleitet oder vorgeschlagen hast statt ausdrücklich im Text gefunden (z. B. ["bucket","priority"]).
Schreibe alle Texte auf ${aiLangName()}.`;
}
/* Links/Pfade zusätzlich per Muster finden (zuverlässiger als das Modell) */
function aiFindLinks(txt) {
    const out = [];
    String(txt || '').replace(/\bhttps?:\/\/[^\s<>"')]+|\bwww\.[^\s<>"')]+/gi, m => { out.push(m.replace(/[.,;:!?]+$/, '')); return m; });
    String(txt || '').replace(/(?:"([A-Za-z]:\\[^"\n]+|\\\\[^"\n]+)")|(?:\b[A-Za-z]:\\[^\s"<>|]*(?:[^\s"<>|.,;:!?]))|(?:\\\\[^\s"<>|]+)/g, (m, q) => { out.push((q || m).trim()); return m; });
    return out;
}
async function aiEntRun() {
    const txt = (document.getElementById('aiTxt') || {}).value || '';
    if (txt.trim().length < 3) { document.getElementById('aiTxt')?.focus(); return; }
    const force = _aiEntForce;
    aiRun(signal => aiGenerate({ system: aiEntSystem(force), user: 'Text:\n"""\n' + aiClip(txt, aiBudget()) + '\n"""', schema: AI_ENT_SCHEMA, signal }),
        res => { _aiEnt = aiEntSchedule(aiEntEnrich(aiEntNorm(res || {}, txt, force)), true); aiEntPreview(); }, _t('ai_tasks_busy'));
}
const _aiNum = v => { const n = parseFloat(v); return n > 0 && n < 1e9 ? n : 0; };
function aiNormItems(list, src) {
    const cue = AI_DATE_CUE.test(String(src || '')), today = aiIso(new Date());
    return (Array.isArray(list) ? list : []).map(c => ({ on: true, title: aiClip(String((c && c.title) || '').trim(), 120), date: (cue && aiDate(c.date) >= today) ? aiDate(c.date) : '', hours: _aiNum(c.hours) > 40 ? 0 : Math.round(_aiNum(c.hours) * 4) / 4, fromText: !!c.fromText }))
        .filter(c => c.title).slice(0, 12);
}
function aiNormLinks(list, src) {
    const seen = new Set();
    const links = [...(Array.isArray(list) ? list : []), ...(src ? aiFindLinks(src) : [])].map(l => String(l || '').trim()).filter(l => {
        const k = l.toLowerCase().replace(/[\\/]+$/, ''); if (!l || seen.has(k)) return false; seen.add(k); return !!attClassify(l);
    });
    const norm = l => l.toLowerCase().replace(/[\\/]+$/, '');
    return links.filter(l => !links.some(o => o !== l && norm(o).length > norm(l).length && norm(o).startsWith(norm(l))))   /* Bruchstücke entfernen */
        .slice(0, 10).map(l => ({ on: true, entry: attClassify(l) }));
}
function aiTaskStatusId(name) { const m = aiMatch((appData.statuses || []).map(s => ({ id: s.id, name: statusTitle(s) })), name); return m ? m.id : (typeof firstWorkStatus === 'function' ? firstWorkStatus() : ''); }
function aiNormComboTask(t, src) {
    const us = aiMatch(appData.users, t.assignee);
    return { on: true, open: false, fromText: t.fromText !== false, name: aiClip(String(t.name || '').trim(), 120), assigneeId: us ? us.id : '',
        status: aiTaskStatusId(t.status), priority: ['low', 'medium', 'high'].includes(t.priority) ? t.priority : 'medium',
        ...aiCheckDates(t, src), notes: String(t.notes || '').trim(), items: aiNormItems(t.checklist, src), links: aiNormLinks(t.links, ''), inferred: new Set() };
}
function aiEntNorm(x, src, force) {
    let type = force !== 'auto' ? force : (['stack', 'combo'].includes(x.type) ? x.type : 'task');
    const st = aiMatch(appData.projectStacks, x.stack), us = aiMatch(appData.users, x.assignee), sh = aiMatch(appData.stakeholders, x.stakeholder);
    const bk = aiMatch((appData.buckets || []).map(b => ({ name: b })), x.bucket);
    const e = {
        type, src, name: aiClip(String(x.name || '').trim(), 120),
        stackId: st ? st.id : '', assigneeId: us ? us.id : '', stakeholderId: sh ? sh.id : '', bucket: bk ? bk.name : '',
        status: type === 'task' ? aiTaskStatusId(x.status) : (['active', 'paused', 'completed'].includes(x.status) ? x.status : 'active'),
        priority: ['low', 'medium', 'high'].includes(x.priority) ? x.priority : 'medium',
        ...aiCheckDates(x, src),
        hours: 0, budget: _aiNum(x.budget),
        rec: AI_REC_CUE.test(String(src || '')) && ['daily', 'weekly', 'monthly', 'yearly', 'custom'].includes(x.recurrence) ? x.recurrence : 'none',
        recNum: Math.max(1, Math.round(_aiNum(x.recurrenceEvery) || 1)), recUnit: ['days', 'weeks', 'months'].includes(x.recurrenceUnit) ? x.recurrenceUnit : 'weeks',
        notes: String(x.notes || '').trim(), items: aiNormItems(x.checklist, src), links: aiNormLinks(x.links, src),
        tasks: (Array.isArray(x.tasks) ? x.tasks : []).map(t => aiNormComboTask(t || {}, src)).filter(t => t.name).slice(0, 12),
        inferred: new Set((Array.isArray(x.inferred) ? x.inferred : []).map(f => String(f).toLowerCase()))
    };
    if (e.type === 'combo' && !e.tasks.length) aiEntToCombo(e);
    return e;
}
/* Aus einer Aufgabe/einem Stack einen Stack mit Aufgaben machen (z. B. beim Umschalten) */
function aiEntToCombo(e) {
    if (e.tasks && e.tasks.length) return;
    const tk = { on: true, open: true, fromText: true, name: e.name, assigneeId: e.assigneeId, status: aiTaskStatusId(''), priority: e.priority || 'medium',
        startDate: '', startTime: '', dueDate: '', dueTime: '', startExplicit: false, dueExplicit: false, notes: '', items: e.items.map(c => Object.assign({}, c)), links: [], inferred: new Set() };
    e.tasks = [tk];
    e.items = [];
}
/* ── Termine planen, wenn der Text keine nennt ─────────────
   Grundlage: Arbeitstage (Zeitplan), Tages-Soll, heute noch verbleibende
   Arbeitszeit (Soll − gebucht, begrenzt durch die Uhrzeit), Abwesenheiten
   und die Auslastung durch offene Aufgaben der zuständigen Person
   (Restaufwand gleichmässig bis zu deren Fälligkeit verteilt). */
const AI_DATE_CUE = /\d{1,2}\.\s?\d{1,2}\.|\d{1,2}\.\s?(jan|feb|mär|mar|apr|mai|jun|jul|aug|sep|okt|oct|nov|dez|dec)|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}|\b(heute|morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|wochenende|woche|kw\s?\d+|monat|monatsende|quartal|q[1-4]|januar|februar|märz|april|juni|juli|august|september|oktober|november|dezember|frist|deadline|termin|spätestens|asap|sofort|today|tomorrow|monday|tuesday|wednesday|thursday|friday|week|month|demain|lundi|mardi|mercredi|jeudi|vendredi|semaine|mois)\b|\bin \d+ (tagen|wochen|monaten)|\b(bis|ab|ende|anfang|mitte) (mo|di|mi|do|fr|nächst|kommend|jan|feb|mär|apr|mai|jun|jul|aug|sep|okt|nov|dez|des|der|dieser|diesen|nächster)/i;
const AI_REC_CUE = /\b(täglich|taeglich|wöchentlich|woechentlich|monatlich|jährlich|jaehrlich|quartalsweise|halbjährlich|regelmässig|regelmaessig|regelmäßig|wiederkehrend|wiederholen|wiederholung|jede[nrsm]?\s+(tag|woche|monat|jahr|montag|dienstag|mittwoch|donnerstag|freitag|morgen|quartal)|alle\s+\d+\s+(tage|wochen|monate)|alle\s+(zwei|drei|vier)\s+(tage|wochen|monate)|daily|weekly|monthly|yearly|every\s+\w+|recurring|chaque\s+\w+|toutes\s+les|quotidien|hebdomadaire|mensuel|annuel)/i;
function aiCheckDates(x, src) {
    const cue = AI_DATE_CUE.test(String(src || ''));
    const today = aiIso(new Date());
    const ok = d => { d = aiDate(d); return d && d >= today ? d : ''; };
    const sd = cue ? ok(x.startDate) : '', dd = cue ? ok(x.dueDate) : '';
    return { startDate: sd, startTime: sd ? aiTime(x.startTime) : '', dueDate: dd && (!sd || dd >= sd) ? dd : '', dueTime: dd ? aiTime(x.dueTime) : '',
             startExplicit: !!sd, dueExplicit: !!(dd && (!sd || dd >= sd)) };
}
function aiAddDays(iso, n) { const d = ttParse(iso); d.setDate(d.getDate() + n); return aiIso(d); }
/* Kapazität pro Tag für eine Person (heute bis +horizon Tage) */
function aiCapacity(userId, horizon, excludeId) {
    horizon = horizon || 200;
    const cur = appData.settings.currentUserId || '';
    userId = userId || cur;
    const today = aiIso(new Date()), target = typeof ttTargetHours === 'function' ? ttTargetHours() : 8;
    const mine = o => (o.userId ? o.userId === userId : userId === cur);
    const absOn = iso => (appData.absences || []).filter(a => a.date === iso && mine(a)).reduce((s, a) => s + (parseFloat(a.hours) || 0), 0);
    const days = [];
    for (let i = 0; i < horizon; i++) {
        const iso = aiAddDays(today, i);
        const work = typeof ttIsWorkDay === 'function' ? ttIsWorkDay(iso) : isWorkDay(iso);
        let cap = work ? Math.max(0, target - absOn(iso)) : 0;
        if (i === 0 && cap > 0) {
            const now = new Date(), nowMins = now.getHours() * 60 + now.getMinutes();
            const clockLeft = typeof wtWorkedMinutesUntil === 'function' ? Math.max(0, target - wtWorkedMinutesUntil(nowMins) / 60) : cap;
            const booked = (appData.timeLogs || []).filter(l => l.date === iso && mine(l)).reduce((s, l) => s + (parseFloat(l.hours) || 0), 0);
            cap = Math.max(0, Math.min(cap - booked, clockLeft));
        }
        days.push({ iso, cap, load: 0, work });
    }
    const idx = new Map(days.map((d, i) => [d.iso, i]));
    /* Auslastung durch offene Aufgaben dieser Person */
    (appData.tasks || []).forEach(t => {
        if (isTaskDone(t) || t.isPaused || t.id === excludeId || (t.assigneeId || cur) !== userId) return;
        const due = aiTaskDue(t); if (!due) return;
        const spent = (appData.timeLogs || []).filter(l => l.taskId === t.id).reduce((s, l) => s + (parseFloat(l.hours) || 0), 0) || parseFloat(t.spentTime) || 0;
        let est = parseFloat(t.estimatedTime) || 0;
        if (!est) est = (t.checklist || []).filter(c => !c.done).reduce((s, c) => s + (parseInt(c.duration, 10) || 0) / 60, 0) + spent;
        const rem = Math.max(0, est - spent); if (!rem) return;
        let from = t.startDate ? String(t.startDate).slice(0, 10) : today; if (from < today) from = today;
        let win = days.filter(d => d.cap > 0 && d.iso >= from && d.iso <= due);
        if (!win.length) win = days.filter(d => d.cap > 0).slice(0, 3);   /* überfällig → zuerst erledigen */
        if (!win.length) return;
        win.forEach(d => { d.load += rem / win.length; });
    });
    days.forEach(d => { d.free = Math.max(0, d.cap - d.load); });
    return { days, idx, target };
}
/* Plant Start/Fälligkeit für _aiEnt (nur nicht genannte Felder) */
function aiEntSchedule(e, first) {
    if (!e) return e;
    if (e.type === 'combo') return aiComboSchedule(e, first);
    if (first) { e.startAuto = !e.startExplicit; e.dueAuto = !e.dueExplicit; }
    const planDates = e.startAuto || e.dueAuto;
    const isTask = e.type === 'task';
    const itemsH = e.items.filter(c => c.on).reduce((s, c) => s + (c.hours || 0), 0);
    let effort = e.effort || (isTask ? (itemsH || 2) : (itemsH || 16));
    const share = isTask ? 1 : 0.5;                       /* Stacks laufen neben dem Tagesgeschäft */
    const C = aiCapacity(e.assigneeId, 0, e.excludeId);
    const D = C.days.map(d => Object.assign({}, d, { avail: d.free * share }));
    const today = aiIso(new Date());
    const firstFree = from => D.find(d => d.iso >= from && d.avail >= Math.min(0.5, effort));
    const accumulate = (fromIdx) => { let sum = 0; for (let i = fromIdx; i < D.length; i++) { sum += D[i].avail; if (sum + 1e-6 >= effort) return { iso: D[i].iso, sum }; } return null; };
    let start = e.startAuto ? '' : e.startDate, due = e.dueAuto ? '' : e.dueDate, tight = false, freeSum = 0;
    if (!planDates) { /* beide Termine stehen fest – nur die Punkte verteilen */ }
    else if (!e.startAuto && e.dueAuto) {
        const i = D.findIndex(d => d.iso >= start); const r = i >= 0 ? accumulate(i) : null;
        due = r ? r.iso : aiAddDays(start, Math.ceil(effort / (C.target * share || 4)) + 1); freeSum = r ? r.sum : 0;
    } else if (e.startAuto && !e.dueAuto) {
        /* rückwärts ab Fälligkeit: spätester Start mit genug freier Zeit, nicht vor heute */
        let sum = 0, st = '';
        for (let i = D.length - 1; i >= 0; i--) { if (D[i].iso > due) continue; sum += D[i].avail; if (D[i].avail > 0) st = D[i].iso; if (sum + 1e-6 >= effort) break; }
        freeSum = sum; tight = sum + 1e-6 < effort;
        start = (tight ? (firstFree(today) || {}).iso : st) || today;
        if (start > due) start = due;
    } else {
        const f = firstFree(today); start = f ? f.iso : today;
        const r = accumulate(D.findIndex(d => d.iso === start));
        due = r ? r.iso : aiAddDays(start, Math.ceil(effort / (C.target * share || 4)) + 1); freeSum = r ? r.sum : 0;
        if (!isTask) { const minDue = aiAddDays(start, 7); if (due < minDue) due = minDue; }   /* Stack: mind. gut eine Woche */
        const lastFix = e.items.filter(it => it.date && !it.dateAuto).map(it => it.date).sort().pop(); if (lastFix && due < lastFix) due = lastFix;   /* genannte Termine einschliessen */
    }
    /* Fälligkeit nie auf arbeitsfreie Tage legen */
    const work = iso => (typeof ttIsWorkDay === 'function' ? ttIsWorkDay(iso) : isWorkDay(iso));
    if (e.dueAuto) { let g = 0; while (due && !work(due) && g++ < 7) due = aiAddDays(due, 1); }
    if (e.startAuto) { let g = 0; while (start && !work(start) && g++ < 7) start = aiAddDays(start, 1); }
    /* Start darf nie nach der Fälligkeit liegen */
    if (start && due && start > due) {
        if (e.dueAuto) { const i = D.findIndex(d => d.iso >= start); const r = i >= 0 ? accumulate(i) : null; due = r ? r.iso : start; let g = 0; while (!work(due) && g++ < 7) due = aiAddDays(due, 1); }
        else { let st = due, g = 0; while (st > today && !work(st) && g++ < 7) st = aiAddDays(st, -1); start = st < today ? today : st; if (start > due) start = due; tight = true; }
    }
    if (e.startAuto) { e.startDate = start; e.startTime = ''; e.inferred.add('startdate'); }
    if (e.dueAuto) { e.dueDate = due; e.dueTime = ''; e.inferred.add('duedate'); }
    /* Checklistenpunkte bzw. Meilensteine ohne Datum entlang der Planung verteilen:
       in Reihenfolge, nach ihren Stunden auf die freie Zeit ab Start, immer zwischen Start und Fälligkeit,
       nie in der Vergangenheit und nie an arbeitsfreien Tagen. */
    aiEntSpreadItems(e, D, effort, work, today);
    if (!planDates) { e.plan = null; return e; }
    const busy = D.filter(d => d.iso >= e.startDate && d.iso <= e.dueDate && d.cap > 0);
    const load = busy.length ? busy.reduce((s, d) => s + d.load, 0) / busy.reduce((s, d) => s + d.cap, 0) : 0;
    e.plan = { effort: Math.round(effort * 4) / 4, todayFree: Math.round((D[0] ? D[0].avail : 0) * 4) / 4, load: Math.round(Math.min(1.5, load) * 100), tight, who: aiUserName(e.assigneeId || appData.settings.currentUserId), share };
    return e;
}
function aiEntSpreadItems(e, D, effort, work, today) {
    e.items.forEach(it => { if (it.dateAuto) { it.date = ''; it.dateAuto = false; } });
    const items = e.items.filter(it => it.on);
    if (!items.length || !e.startDate) return;
    const lo = e.startDate > today ? e.startDate : today;
    const hi = e.dueDate && e.dueDate >= lo ? e.dueDate : lo;
    const win = D.filter(d => d.iso >= lo && d.iso <= hi && work(d.iso));
    const clamp = iso => { if (!iso || iso < lo) iso = lo; if (iso > hi) iso = hi; let g = 0; while (!work(iso) && iso < hi && g++ < 7) iso = aiAddDays(iso, 1); return iso; };
    const total = items.reduce((s, it) => s + (it.hours || 0), 0) || items.length;
    const availSum = win.reduce((s, d) => s + d.avail, 0);
    let acc = 0;
    items.forEach((it, n) => {
        acc += it.hours || (total === items.length ? 1 : total / items.length);
        if (it.date) return;                                  /* im Text genannt → bleibt */
        let iso = '';
        if (availSum > 0) {
            const target = acc / total * availSum;   /* bis zur Fälligkeit verteilt, letzter Punkt am Fälligkeitstag */
            let sum = 0; for (const d of win) { sum += d.avail; if (sum + 1e-6 >= target) { iso = d.iso; break; } }
            if (!iso && win.length) iso = win[win.length - 1].iso;
        } else if (win.length) {
            iso = win[Math.min(win.length - 1, Math.floor((n + 1) / items.length * win.length) - (n + 1 === items.length ? 1 : 0))].iso;   /* gleichmässig */
        }
        it.date = clamp(iso || lo); it.dateAuto = true;
    });
}
/* Stack + Aufgaben: Aufgaben nacheinander je Person einplanen (verbraucht deren freie Zeit),
   Stack-Laufzeit = von der ersten bis zur letzten Aufgabe, Meilensteine darüber verteilt. */
function aiComboSchedule(e, first) {
    const today = aiIso(new Date());
    const work = iso => (typeof ttIsWorkDay === 'function' ? ttIsWorkDay(iso) : isWorkDay(iso));
    if (first) { e.startAuto = !e.startExplicit; e.dueAuto = !e.dueExplicit; e.tasks.forEach(t => { t.startAuto = !t.startExplicit; t.dueAuto = !t.dueExplicit; }); }
    const caps = new Map();
    const getD = u => { u = u || appData.settings.currentUserId || ''; if (!caps.has(u)) caps.set(u, aiCapacity(u).days.map(d => Object.assign({}, d, { avail: d.free }))); return caps.get(u); };
    const floor = !e.startAuto && e.startDate > today ? e.startDate : today;
    let total = 0;
    e.tasks.forEach(t => {
        t.tight = false;
        if (!t.on) { t.items.forEach(it => { if (it.dateAuto) { it.date = ''; it.dateAuto = false; } }); return; }
        const effort = t.items.filter(c => c.on).reduce((a, c) => a + (c.hours || 0), 0) || 2; total += effort;
        const D = getD(t.assigneeId);
        const snap = D.map(d => Object.assign({}, d));
        let start = t.startAuto ? '' : t.startDate, due = t.dueAuto ? '' : t.dueDate;
        if (t.startAuto) { const f = D.find(d => d.iso >= floor && d.avail >= Math.min(0.5, effort)); start = f ? f.iso : floor; }
        let rem = effort;
        if (t.dueAuto) {
            due = start;
            for (let i = Math.max(0, D.findIndex(d => d.iso >= start)); i < D.length && rem > 1e-6; i++) { const take = Math.min(D[i].avail, rem); if (take > 0) { D[i].avail -= take; rem -= take; due = D[i].iso; } }
            if (rem > 1e-6) due = aiAddDays(start, Math.ceil(effort / 4) + 1);
        } else {
            D.forEach(d => { if (rem > 1e-6 && d.iso >= start && d.iso <= due) { const take = Math.min(d.avail, rem); d.avail -= take; rem -= take; } });
            if (rem > 1e-6) t.tight = true;
        }
        if (start && due && start > due) {
            if (t.dueAuto) due = start;
            else { let st = due, g = 0; while (st > today && !work(st) && g++ < 7) st = aiAddDays(st, -1); start = st < today ? today : st; if (start > due) start = due; t.tight = true; }
        }
        if (t.startAuto) { let g = 0; while (!work(start) && g++ < 7) start = aiAddDays(start, 1); }
        if (t.dueAuto) { const fx = t.items.filter(it => it.on && it.date && !it.dateAuto).map(it => it.date).sort().pop(); if (fx && fx > due) due = fx; let g = 0; while (!work(due) && g++ < 7) due = aiAddDays(due, 1); if (due < start) due = start; }
        if (start > due) { if (t.dueAuto) due = start; else { start = due < today ? today : due; t.tight = true; } }   /* letzte Absicherung */
        if (t.startAuto) { t.startDate = start; t.startTime = ''; }
        if (t.dueAuto) { t.dueDate = due; t.dueTime = ''; }
        aiEntSpreadItems(t, snap, effort, work, today);
    });
    const on = e.tasks.filter(t => t.on);
    if (e.startAuto) { e.startDate = on.map(t => t.startDate).filter(Boolean).sort()[0] || floor; e.startTime = ''; e.inferred.add('startdate'); }
    if (e.dueAuto) {
        let d = on.map(t => t.dueDate).filter(Boolean).sort().pop() || e.startDate;
        const lastFix = e.items.filter(it => it.date && !it.dateAuto).map(it => it.date).sort().pop(); if (lastFix && d < lastFix) d = lastFix;
        if (d < e.startDate) d = e.startDate;
        e.dueDate = d; e.dueTime = ''; e.inferred.add('duedate');
    } else on.forEach(t => { if (t.dueDate > e.dueDate) t.tight = true; });
    const Ds = aiCapacity(e.assigneeId).days.map(d => Object.assign({}, d, { avail: d.free * 0.5 }));
    aiEntSpreadItems(e, Ds, e.items.filter(c => c.on).reduce((a, c) => a + (c.hours || 0), 0) || 16, work, today);
    e.plan = { combo: true, n: on.length, effort: Math.round(total * 4) / 4, tight: on.filter(t => t.tight).length,
        people: [...new Set(on.map(t => aiUserName(t.assigneeId || appData.settings.currentUserId)).filter(Boolean))].join(', ') };
    return e;
}
function aiEntReplan() {
    const e = _aiEnt; if (!e) return;
    e.startAuto = e.startAuto || !e.startExplicit; e.dueAuto = e.dueAuto || !e.dueExplicit;
    e.items.forEach(it => { if (it.dateAuto) { it.date = ''; it.dateAuto = false; } });
    (e.tasks || []).forEach(t => { t.startAuto = t.startAuto || !t.startExplicit; t.dueAuto = t.dueAuto || !t.dueExplicit; });
    aiEntSchedule(e); aiEntPreview();
}
function aiEntSetType(tp) {
    const e = _aiEnt; if (!e) return;
    const wasCombo = e.type === 'combo';
    if (tp !== 'task' && !['active', 'paused', 'completed'].includes(e.status)) e.status = 'active';
    if (tp === 'task' && ['active', 'paused', 'completed'].includes(e.status)) e.status = typeof firstWorkStatus === 'function' ? firstWorkStatus() : '';
    if (tp === 'combo') aiEntToCombo(e);
    if (wasCombo && tp === 'task' && !e.items.length && e.tasks.length === 1) e.items = e.tasks[0].items.map(c => Object.assign({}, c));
    e.type = tp;
    e.items = e.items.filter(it => !it.past || it.fromText);
    aiEntEnrich(e);
    e.startAuto = e.startAuto || !e.startExplicit; e.dueAuto = e.dueAuto || !e.dueExplicit;
    (e.tasks || []).forEach(t => { if (t.startAuto === undefined) { t.startAuto = !t.startExplicit; t.dueAuto = !t.dueExplicit; } });
    aiEntSchedule(e); aiEntPreview();
}
/* ── Bearbeiten in der Vorschau ── */
function aiScope(sc) { return sc === 'e' ? _aiEnt : (_aiEnt.tasks || [])[+sc]; }
function aiItemSet(sc, i, k, v, quiet) {
    const o = aiScope(sc); const it = o && o.items[i]; if (!it) return;
    it[k] = v;
    if (k === 'date') { it.dateAuto = false; }
    if (k === 'title') it.k = it.k && aiTitleSim(it.k.title, v) >= 0.5 ? it.k : null;
    if (quiet) return;
    aiEntSchedule(_aiEnt); aiEntPreview();
}
function aiItemAdd(sc) {
    const o = aiScope(sc); if (!o) return;
    o.items.push({ on: true, title: '', date: '', hours: 0, fromText: true });
    aiEntSchedule(_aiEnt); aiEntPreview();
    setTimeout(() => { const rows = document.querySelectorAll(`#aiBody [data-sc="${sc}"] .ai-cl-title`); const l = rows[rows.length - 1]; if (l) l.focus(); }, 30);
}
function aiLinkSet(sc, i, v) { const o = aiScope(sc); const l = o && o.links[i]; if (!l) return; const en = attClassify(v); if (en) l.entry = en; else l.entry = Object.assign({}, l.entry, { path: v, name: v }); aiEntPreview(); }
function aiLinkAdd(sc) { const o = aiScope(sc); if (!o) return; o.links.push({ on: true, entry: { type: 'path', kind: 'link', name: '', path: '' } }); aiEntPreview(); setTimeout(() => { const r = document.querySelectorAll(`#aiBody [data-lsc="${sc}"] .ai-link-in`); const l = r[r.length - 1]; if (l) l.focus(); }, 30); }
function aiTaskSet(ti, k, v) {
    const t = (_aiEnt.tasks || [])[ti]; if (!t) return;
    t[k] = v;
    if (k === 'startDate') { t.startAuto = false; t.startExplicit = !!v; }
    if (k === 'dueDate') { t.dueAuto = false; t.dueExplicit = !!v; }
    aiEntSchedule(_aiEnt); aiEntPreview();
}
function aiTaskToggleOpen(ti) { const t = (_aiEnt.tasks || [])[ti]; if (t) { t.open = !t.open; aiEntPreview(); } }
function aiTaskAdd() {
    _aiEnt.tasks.push({ on: true, open: true, fromText: true, name: '', assigneeId: _aiEnt.assigneeId || '', status: aiTaskStatusId(''), priority: 'medium',
        startDate: '', startTime: '', dueDate: '', dueTime: '', startExplicit: false, dueExplicit: false, startAuto: true, dueAuto: true, notes: '', items: [], links: [], inferred: new Set() });
    aiEntSchedule(_aiEnt); aiEntPreview();
    setTimeout(() => { const r = document.querySelectorAll('#aiBody .ai-task-name'); const l = r[r.length - 1]; if (l) l.focus(); }, 30);
}
function aiTaskReplan(ti) { const t = (_aiEnt.tasks || [])[ti]; if (!t) return; t.startAuto = true; t.dueAuto = true; t.startExplicit = false; t.dueExplicit = false; aiEntSchedule(_aiEnt); aiEntPreview(); }

/* Checklistenpunkte: alles direkt editierbar (Titel, Datum, Stunden) */
function aiItemsHtml(sc, items, emptyKey) {
    const rows = items.map((c, i) => `<div class="ai-cl-row ai-item ${c.fromText ? '' : 'is-sug'} ${c.on ? '' : 'is-off'}">
        <input type="checkbox" class="ai-check" ${c.on ? 'checked' : ''} onchange="aiItemSet('${sc}', ${i}, 'on', this.checked)" aria-label="${escapeHtml(_t('ai_take'))}">
        <input type="text" class="ai-cl-title" value="${escapeHtml(c.title)}" placeholder="${escapeHtml(_t('new_point'))}" oninput="aiItemSet('${sc}', ${i}, 'title', this.value, 1)">
        <input type="date" class="ai-cl-date ${c.dateAuto ? 'is-auto' : ''}" value="${c.date || ''}" title="${escapeHtml(_t(c.dateAuto ? 'ai_plan_ms' : 'ai_item_date'))}" onchange="aiItemSet('${sc}', ${i}, 'date', this.value)">
        <span class="ai-hrs"><input type="number" min="0" step="0.25" value="${c.hours || ''}" placeholder="0" title="${escapeHtml(_t('cl_dur_title'))}" onchange="aiItemSet('${sc}', ${i}, 'hours', parseFloat(this.value) || 0)"><small>h</small></span>
        ${c.k ? `<span class="ai-chip is-past" title="${escapeHtml(_t('ai_from_past_t'))}"><i class="fas fa-clock-rotate-left"></i>${escapeHtml(_tf('ai_n_times', { n: c.k.count }))}</span>` : (c.fromText ? '' : `<span class="ai-chip is-sug" title="${escapeHtml(_t('ai_suggested'))}"><i class="fas fa-wand-magic-sparkles"></i></span>`)}
    </div>`).join('');
    return `<div class="ai-cl-list" data-sc="${sc}">${rows || `<p class="ai-sub">${escapeHtml(_t(emptyKey || 'ai_e_none'))}</p>`}</div>
        <button type="button" class="ai-link-btn ai-add" onclick="aiItemAdd('${sc}')"><i class="fas fa-plus"></i> ${escapeHtml(_t('ai_add_point'))}</button>`;
}
function aiLinksHtml(sc, links) {
    const rows = links.map((l, i) => { const th = attThumbHtml(l.entry); const ico = l.entry.kind === 'folder' ? 'fa-folder' : l.entry.kind === 'link' ? 'fa-globe' : (attIcon(l.entry)[0] || 'fa-file');
        return `<div class="ai-cl-row ai-link-row ${l.on ? '' : 'is-off'}"><input type="checkbox" class="ai-check" ${l.on ? 'checked' : ''} onchange="aiScope('${sc}').links[${i}].on=this.checked; this.closest('.ai-link-row').classList.toggle('is-off', !this.checked)">
            <span class="att-thumb sm ${th.cls.replace('has-img', '')}"><i class="fas ${ico}"></i></span>
            <input type="text" class="ai-link-in" value="${escapeHtml(l.entry.path)}" placeholder="${escapeHtml(_t('att_ph_m'))}" onchange="aiLinkSet('${sc}', ${i}, this.value)"></div>`; }).join('');
    return `<div class="ai-cl-list" data-lsc="${sc}">${rows || `<p class="ai-sub">${escapeHtml(_t('ai_e_nolinks'))}</p>`}</div>
        <button type="button" class="ai-link-btn ai-add" onclick="aiLinkAdd('${sc}')"><i class="fas fa-plus"></i> ${escapeHtml(_t('ai_add_link'))}</button>`;
}
function aiEntPreview() {
    const e = _aiEnt; if (!e) return;
    const isTask = e.type === 'task', isCombo = e.type === 'combo';
    const med = true, pro = true;
    const sug = k => e.inferred.has(k) ? `<i class="fas fa-wand-magic-sparkles ai-sug" title="${escapeHtml(_t('ai_suggested'))}"></i>` : '';
    const opt = (list, cur, none) => (none !== null ? `<option value="">${escapeHtml(none)}</option>` : '') + list.map(([v, l]) => `<option value="${escapeHtml(v)}" ${v === cur ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('');
    const sel = (key, list, none) => `<select onchange="_aiEnt.${key}=this.value">${opt(list, e[key], none)}</select>`;
    const row = (lbl, inner, k, cls) => `<label class="ai-f ${cls || ''}"><span class="form-label">${escapeHtml(t(lbl))}${k ? sug(k) : ''}</span>${inner}</label>`;
    const users = (appData.users || []).map(u => [u.id, u.name]);
    const shs = (appData.stakeholders || []).map(s => [s.id, s.name]);
    const bks = (appData.buckets || []).map(b => [b, b]);
    const taskStatuses = (appData.statuses || []).map(s => [s.id, statusTitle(s)]);
    const stackStatuses = [['active', t('stack_status_active')], ['paused', _t('status_paused')], ['completed', t('stack_status_completed')]];
    const prios = [['low', t('prio_low')], ['medium', t('prio_med')], ['high', t('prio_high')]];
    const dt = (k, tk) => { const f = k === 'startDate' ? 'start' : 'due'; return `<div class="ai-dt"><input type="date" class="${e[f + 'Auto'] ? 'is-auto' : ''}" value="${e[k]}" onchange="_aiEnt.${k}=this.value; _aiEnt.${f}Auto=false; _aiEnt.${f}Explicit=!!this.value; _aiEnt.inferred.delete('${k.toLowerCase()}'); aiEntSchedule(_aiEnt); aiEntPreview()"><input type="time" value="${e[tk]}" onchange="_aiEnt.${tk}=this.value"></div>`; };
    const recOpts = [['none', '-'], ['daily', t('daily')], ['weekly', t('weekly')], ['monthly', t('monthly')], ['yearly', t('yearly')], ['custom', t('custom')]];
    const rec = `<div class="ai-dt"><select onchange="_aiEnt.rec=this.value; aiEntPreview()">${recOpts.map(([v, l]) => `<option value="${v}" ${v === e.rec ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('')}</select>${e.rec === 'custom' ? `<input type="number" min="1" value="${e.recNum}" onchange="_aiEnt.recNum=Math.max(1, +this.value||1)" style="max-width:70px"><select onchange="_aiEnt.recUnit=this.value">${[['days', t('days')], ['weeks', t('weeks')], ['months', t('months')]].map(([v, l]) => `<option value="${v}" ${v === e.recUnit ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('')}</select>` : ''}</div>`;
    const cur = typeof getGlobalCurrency === 'function' ? getGlobalCurrency() : '';
    let grid = '';
    if (isTask && med) grid += row('t_stack', sel('stackId', (appData.projectStacks || []).map(s => [s.id, s.name]), '— ' + t('no_project') + ' —'), 'stack');
    if (med) grid += row('t_assignee', `<select onchange="_aiEnt.assigneeId=this.value; if (_aiEnt.plan) { aiEntSchedule(_aiEnt); aiEntPreview(); }">${opt(users, e.assigneeId, t('nobody'))}</select>`, 'assignee');
    grid += row('t_status', `<select onchange="_aiEnt.status=this.value">${opt(isTask ? taskStatuses : stackStatuses, e.status, null)}</select>`, 'status');
    if (isTask && med) grid += row('t_prio', `<select onchange="_aiEnt.priority=this.value">${opt(prios, e.priority, null)}</select>`, 'priority');
    grid += row('t_sh', sel('stakeholderId', shs, t('no_stakeholder')), 'stakeholder');
    grid += row('t_bucket', sel('bucket', bks, t('no_bucket')), 'bucket');
    grid += row('t_start', dt('startDate', 'startTime'), 'startdate');
    grid += row('t_due', dt('dueDate', 'dueTime'), 'duedate');
    if (e.plan) {
        const key = e.plan.combo ? (e.plan.tight ? 'ai_plan_combo_tight' : 'ai_plan_combo') : e.plan.tight ? 'ai_plan_tight' : (e.type === 'stack' ? 'ai_plan_stack' : 'ai_plan_task');
        grid += `<div class="ai-plan is-wide ${e.plan.tight ? 'is-tight' : ''}"><i class="fas ${e.plan.tight ? 'fa-triangle-exclamation' : 'fa-calendar-check'}"></i>
        <span>${escapeHtml(_tf(key, { who: e.plan.who || e.plan.people || '—', h: aiFmtH(e.plan.effort), f: aiFmtH(e.plan.todayFree || 0), l: e.plan.load || 0, n: e.plan.n || 0, t: e.plan.tight || 0 }))}</span>
        <button type="button" class="ai-link-btn" onclick="aiEntReplan()"><i class="fas fa-rotate"></i> ${escapeHtml(_t('ai_plan_again'))}</button></div>`;
    }
    if (pro) grid += row('t_target_budget', `<div class="pm-unit-field"><input type="number" min="0" step="0.01" value="${e.budget || ''}" onchange="_aiEnt.budget=parseFloat(this.value)||0"><span class="pm-unit">${escapeHtml(cur)}</span></div>`, 'budget');
    if (isTask && med) grid += row('t_rec', rec, 'recurrence', 'is-wide');
    const basis = e.basis ? `<p class="ai-sub ai-basis-line"><i class="fas fa-clock-rotate-left"></i> ${escapeHtml(_tf('ai_cl_basis', { n: e.basis.n }))}${e.basis.ratio ? ' · ' + escapeHtml(_tf(e.basis.ratio >= 1 ? 'ai_ratio_more' : 'ai_ratio_less', { p: Math.round(Math.abs(e.basis.ratio - 1) * 100) })) : ''}</p>` : '';
    /* Aufgaben im Stack (Stack + Aufgaben) */
    let tasksHtml = '';
    if (isCombo) {
        const n = e.tasks.filter(x => x.on).length;
        tasksHtml = `<div class="ai-ent-sec"><span class="form-label">${escapeHtml(_tf('ai_e_tasks_h', { n }))}</span><div class="ai-tasks">${e.tasks.map((tk, i) => {
            const auto = tk.startAuto || tk.dueAuto;
            const range = tk.startDate ? (aiFmt(tk.startDate) + (tk.dueDate && tk.dueDate !== tk.startDate ? ' – ' + aiFmt(tk.dueDate) : '')) : '';
            const hrs = tk.items.filter(c => c.on).reduce((a, c) => a + (c.hours || 0), 0);
            return `<div class="ai-task ${tk.on ? '' : 'is-off'} ${tk.open ? 'is-open' : ''}">
                <div class="ai-task-head">
                    <input type="checkbox" class="ai-check" ${tk.on ? 'checked' : ''} onchange="aiTaskSet(${i}, 'on', this.checked)" aria-label="${escapeHtml(_t('ai_take'))}">
                    <input type="text" class="ai-task-name" value="${escapeHtml(tk.name)}" placeholder="${escapeHtml(t('t_name'))}" oninput="_aiEnt.tasks[${i}].name=this.value">
                    <span class="ai-task-meta">
                        ${range ? `<span class="ai-chip ${auto ? 'is-auto' : 'is-due'}"><i class="fas fa-calendar"></i>${escapeHtml(range)}</span>` : ''}
                        ${tk.assigneeId ? `<span class="ai-chip"><i class="fas fa-user"></i>${escapeHtml((aiUserName(tk.assigneeId) || '').split(' ')[0])}</span>` : ''}
                        ${hrs ? `<span class="ai-chip"><i class="fas fa-clock"></i>${aiFmtH(hrs)} h</span>` : ''}
                        ${tk.tight ? `<span class="ai-chip p-high" title="${escapeHtml(_t('ai_task_tight'))}"><i class="fas fa-triangle-exclamation"></i></span>` : ''}
                        ${tk.fromText ? '' : `<span class="ai-chip is-sug" title="${escapeHtml(_t('ai_suggested'))}"><i class="fas fa-wand-magic-sparkles"></i>${escapeHtml(_t('ai_sug_short'))}</span>`}
                    </span>
                    <button type="button" class="ai-task-tg" onclick="aiTaskToggleOpen(${i})" aria-expanded="${tk.open ? 'true' : 'false'}" title="${escapeHtml(_t('ai_task_details'))}"><i class="fas fa-chevron-down"></i></button>
                </div>
                ${tk.open ? `<div class="ai-task-body">
                    <div class="ai-ent-grid is-sub">
                        ${med ? `<label class="ai-f"><span class="form-label">${escapeHtml(t('t_assignee'))}</span><select onchange="aiTaskSet(${i}, 'assigneeId', this.value)">${opt(users, tk.assigneeId, t('nobody'))}</select></label>` : ''}
                        <label class="ai-f"><span class="form-label">${escapeHtml(t('t_status'))}</span><select onchange="_aiEnt.tasks[${i}].status=this.value">${opt(taskStatuses, tk.status, null)}</select></label>
                        ${med ? `<label class="ai-f"><span class="form-label">${escapeHtml(t('t_prio'))}</span><select onchange="_aiEnt.tasks[${i}].priority=this.value">${opt(prios, tk.priority, null)}</select></label>` : ''}
                        <label class="ai-f"><span class="form-label">${escapeHtml(t('t_start'))}</span><input type="date" class="${tk.startAuto ? 'is-auto' : ''}" value="${tk.startDate || ''}" onchange="aiTaskSet(${i}, 'startDate', this.value)"></label>
                        <label class="ai-f"><span class="form-label">${escapeHtml(t('t_due'))}</span><input type="date" class="${tk.dueAuto ? 'is-auto' : ''}" value="${tk.dueDate || ''}" onchange="aiTaskSet(${i}, 'dueDate', this.value)"></label>
                        <div class="ai-f ai-f-btn">${!auto ? `<button type="button" class="ai-link-btn" onclick="aiTaskReplan(${i})"><i class="fas fa-rotate"></i> ${escapeHtml(_t('ai_plan_again'))}</button>` : ''}</div>
                    </div>
                    <label class="ai-f is-wide"><span class="form-label">${escapeHtml(t('t_rtf'))}</span><textarea class="ai-ent-notes is-sm" rows="2" oninput="_aiEnt.tasks[${i}].notes=this.value">${escapeHtml(tk.notes)}</textarea></label>
                    <span class="form-label">${escapeHtml(_t('ai_e_cl'))}</span>${aiItemsHtml(String(i), tk.items)}
                    ${med ? `<span class="form-label">${escapeHtml(t('att_title'))}</span>${aiLinksHtml(String(i), tk.links)}` : ''}
                </div>` : ''}
            </div>`; }).join('')}</div>
            <button type="button" class="ai-link-btn ai-add" onclick="aiTaskAdd()"><i class="fas fa-plus"></i> ${escapeHtml(_t('ai_add_task'))}</button></div>`;
    }
    aiSet(`<div class="ai-ent">
        <div class="ai-ent-head">
            ${med ? `<div class="ai-seg" role="tablist">${['task', 'stack', 'combo'].map(k => `<button type="button" class="ai-seg-btn ${e.type === k ? 'is-on' : ''}" onclick="aiEntSetType('${k}')"><i class="fas ${k === 'task' ? 'fa-file-lines' : k === 'stack' ? 'fa-layer-group' : 'fa-sitemap'}"></i> ${escapeHtml(_t('ai_e_' + k))}</button>`).join('')}</div>` : ''}
            <label class="ai-f is-wide"><span class="form-label">${escapeHtml(t(isTask ? 't_name' : 'ai_stack_name'))}</span><input type="text" class="ai-ent-name" value="${escapeHtml(e.name)}" oninput="_aiEnt.name=this.value"></label>
        </div>
        <div class="ai-ent-grid">${grid}</div>
        <div class="ai-ent-sec"><span class="form-label">${escapeHtml(t('t_rtf'))}</span><textarea class="ai-ent-notes" rows="3" oninput="_aiEnt.notes=this.value">${escapeHtml(e.notes)}</textarea></div>
        ${tasksHtml}
        <div class="ai-ent-sec"><span class="form-label">${escapeHtml(_t(isTask ? 'ai_e_cl' : 'ai_e_ms'))}</span>${basis}${aiItemsHtml('e', e.items)}</div>
        ${med ? `<div class="ai-ent-sec"><span class="form-label">${escapeHtml(_t(isTask ? 'att_title' : 'ai_e_links_stack'))}</span>${aiLinksHtml('e', e.links)}</div>` : ''}
        <p class="ai-legend"><i class="fas fa-wand-magic-sparkles"></i> ${escapeHtml(_t('ai_e_legend'))}</p>
    </div>`,
    `${aiBackBtn() || ''}<button class="secondary" onclick="aiTasksFromText(_aiEnt.src)" title="${escapeHtml(_t('ai_e_edit_text'))}"><i class="fas fa-pen"></i><span class="ai-hide-m"> ${escapeHtml(_t('ai_e_edit_text'))}</span></button><span style="flex:1"></span>
     ${isCombo
        ? `<button class="secondary" onclick="aiEntCreate(true)"><i class="fas fa-up-right-from-square"></i> ${escapeHtml(_t('ai_create_open'))}</button>
           <button onclick="aiEntCreate()"><i class="fas fa-plus"></i> ${escapeHtml(_tf('ai_create_combo', { n: e.tasks.filter(x => x.on && x.name.trim()).length }))}</button>`
        : `<button class="secondary" onclick="aiEntOpen()"><i class="fas fa-up-right-from-square"></i> ${escapeHtml(_t('ai_open_dialog'))}</button>
           <button onclick="aiEntCreate()"><i class="fas fa-plus"></i> ${escapeHtml(_t(isTask ? 'ai_create1' : 'ai_create_stack'))}</button>`}`);
    document.getElementById('aiFoot')?.classList.toggle('is-compact', isCombo);
}
function aiEntNotesHtml(e, withLinks) {
    let h = e.notes ? aiMd(e.notes) : '';
    if (withLinks) { const ls = e.links.filter(l => l.on && l.entry.path); if (ls.length) h += `<p><b>${escapeHtml(_t('ai_e_links_stack'))}:</b></p><ul>${ls.map(l => l.entry.kind === 'link' ? `<li><a href="${escapeHtml(l.entry.path)}" target="_blank" rel="noopener">${escapeHtml(l.entry.path)}</a></li>` : `<li>${escapeHtml(l.entry.path)}</li>`).join('')}</ul>`; }
    return h;
}
function aiEntCombine(d, tm) { return d ? (tm ? d + 'T' + tm : d) : ''; }
function aiEntValidate() { const e = _aiEnt; if (!e) return false; if (!e.name.trim()) { document.querySelector('#aiBody .ai-ent-name')?.focus(); showToast(_t(e.type === 'task' ? 'need_task_name' : 'need_project_name'), 'error'); return false; } return true; }
/* Im normalen Dialog öffnen (alle Felder vorbefüllt, Speichern durch den Nutzer) */
function aiEntOpen() {
    if (!aiEntValidate()) return;
    const e = _aiEnt; const items = e.items.filter(c => c.on && c.title.trim());
    aiClose();
    const set = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined && v !== null && v !== '') el.value = v; };
    if (e.type === 'task') {
        openModal();
        set('t_project', e.name.trim()); set('t_projectStack', e.stackId); set('t_assignee', e.assigneeId); set('t_status', e.status); set('t_priority', e.priority);
        set('t_stakeholder', e.stakeholderId); set('t_bucket', e.bucket); set('t_start_date', e.startDate); set('t_start_time', e.startTime); set('t_due_date', e.dueDate); set('t_due_time', e.dueTime);
        if (e.budget) set('t_target_budget', e.budget);
        set('t_recurrence', e.rec); if (e.rec === 'custom') { set('t_rec_num', e.recNum); set('t_rec_type', e.recUnit); } try { toggleCustomRecurrence(); } catch (x) {}
        document.getElementById('t_desc_rte').innerHTML = aiEntNotesHtml(e, false);
        document.getElementById('modalTitle').innerText = e.name.trim();
        if (items.length) { const c = document.getElementById('t_checklist_container'); c.innerHTML = ''; items.forEach(x => renderTaskChecklistItem(c, x.title.trim(), false, '', '', generateId(), x.date || '', x.hours ? Math.round(x.hours * 60) : null)); try { clSumDuration(); } catch (x) {} }
        e.links.filter(l => l.on && l.entry.path).forEach(l => { if (!currentTempFiles.some(f => f.path === l.entry.path)) currentTempFiles.push(Object.assign({}, l.entry)); });
        renderFileList();
    } else {
        openStackModal();
        set('s_name', e.name.trim()); set('s_assignee', e.assigneeId); set('s_stakeholder', e.stakeholderId); set('s_status', e.status); set('s_bucket', e.bucket);
        set('s_start_date', e.startDate); set('s_start_time', e.startTime); set('s_due_date', e.dueDate); set('s_due_time', e.dueTime); if (e.budget) set('s_target_budget', e.budget);
        document.getElementById('s_notes_rte').innerHTML = aiEntNotesHtml(e, true);
        const ttl = document.getElementById('stackModalTitle'); if (ttl) ttl.innerText = e.name.trim();
        if (items.length) { const c = document.getElementById('s_checklist_container'); c.innerHTML = ''; items.forEach(x => renderTaskChecklistItem(c, x.title.trim(), false, '', '', generateId(), x.date || '', x.hours ? Math.round(x.hours * 60) : null)); }
    }
}
/* Datensätze bauen */
function aiBuildCl(items) { return items.filter(c => c.on && c.title.trim()).map(x => ({ id: generateId(), title: x.title.trim(), done: false, assigneeId: '', startDate: x.date || '', duration: x.hours ? Math.round(x.hours * 60) : null, allDay: !!x.date, dueDate: x.date || '' })); }
function aiBuildTask(src, ctx) {
    ctx = ctx || {};
    const cl = aiBuildCl(src.items || []);
    const cpMin = cl.reduce((a, c) => a + (c.duration || 0), 0);
    return {
        id: generateId(), projectStackId: ctx.stackId !== undefined ? ctx.stackId : (src.stackId || ''), projectName: String(src.name || '').trim(),
        stakeholderId: ctx.stakeholderId !== undefined ? ctx.stakeholderId : (src.stakeholderId || ''), bucket: ctx.bucket !== undefined ? ctx.bucket : (src.bucket || ''),
        status: src.status || (typeof firstWorkStatus === 'function' ? firstWorkStatus() : ''), priority: src.priority || 'medium',
        assigneeId: src.assigneeId || (appData.settings.currentUserId || ''), recurrence: src.rec || 'none', customRecurrence: src.rec === 'custom' ? { num: String(src.recNum), type: src.recUnit } : null,
        startDate: aiEntCombine(src.startDate, src.startTime), dueDate: aiEntCombine(src.dueDate, src.dueTime),
        estimatedTimeBase: '', estimatedTime: cpMin ? String(Number((cpMin / 60).toFixed(2))) : '',
        spentTime: '', description: aiEntNotesHtml(src, false), notes: (typeof getHistoryTimestamp === 'function' ? getHistoryTimestamp() : '') + _t('ai_hist_created'),
        checklist: cl, files: (src.links || []).filter(l => l.on && l.entry.path).map(l => Object.assign({}, l.entry)),
        targetBudget: src.budget || null, predecessors: [], isPaused: false, ratingCount: 0, ratingHistory: []
    };
}
function aiBuildStack(e) {
    const sd = { id: generateId(), name: e.name.trim(), startDate: aiEntCombine(e.startDate, e.startTime), dueDate: aiEntCombine(e.dueDate, e.dueTime), notes: aiEntNotesHtml(e, true),
        history: (typeof getHistoryTimestamp === 'function' ? getHistoryTimestamp() : '') + _t('ai_hist_created'),
        assigneeId: e.assigneeId, stakeholderId: e.stakeholderId, bucket: e.bucket, checklist: aiBuildCl(e.items), predecessors: [], targetBudget: e.budget || null, status: e.status || 'active', ratingCount: 0, ratingHistory: [] };
    if (sd.status === 'completed') sd.completedAt = Date.now();
    return sd;
}
function aiPushTask(tk) {
    appData.tasks.push(tk);
    if (!appData.settings.noteOrder) appData.settings.noteOrder = []; appData.settings.noteOrder.push(tk.id);
    try { triggerWorkflows('task_created', { task: tk }); } catch (x) {}
    try { logActivity('fa-wand-magic-sparkles', t('act_task_created').replace('{n}', tk.projectName)); } catch (x) {}
}
function aiPushStack(sd) {
    appData.projectStacks.push(sd);
    try { if (typeof activeFilters !== 'undefined' && activeFilters.stack && activeFilters.stack.length) activeFilters.stack.push(sd.id); } catch (x) {}
    try { triggerWorkflows('stack_created', { stack: sd }); } catch (x) {}
}
/* Direkt anlegen (mit Rückgängig); openAfter: Stack danach öffnen */
function aiEntCreate(openAfter) {
    if (!aiEntValidate()) return;
    const e = _aiEnt;
    if (e.type === 'combo' && e.tasks.some(x => x.on && !x.name.trim())) { const i = e.tasks.findIndex(x => x.on && !x.name.trim()); e.tasks[i].open = true; aiEntPreview(); setTimeout(() => document.querySelectorAll('#aiBody .ai-task-name')[i]?.focus(), 30); showToast(_t('need_task_name'), 'error'); return; }
    const snap = typeof undoSemantic === 'function' ? undoSemantic() : null;
    let msg, stackId = null;
    if (e.type === 'task') { aiPushTask(aiBuildTask(e)); msg = _t('ai_created1'); }
    else {
        const sd = aiBuildStack(e); aiPushStack(sd); stackId = sd.id;
        if (e.type === 'combo') {
            const list = e.tasks.filter(x => x.on && x.name.trim());
            list.forEach(x => aiPushTask(aiBuildTask(x, { stackId: sd.id, stakeholderId: e.stakeholderId, bucket: e.bucket })));
            msg = _tf('ai_created_combo', { n: list.length });
        } else msg = _t('ai_created_stack');
    }
    saveToLocal();
    if (snap && typeof pmUndoToast === 'function') pmUndoToast(msg, snap); else showToast(msg);
    if (openAfter && stackId) { aiClose(); openStackModal(stackId); return; }
    if (AI.back) aiGoBack(); else aiClose();
}

function aiTasksPreview(srcText) {
    if (!_aiTasks.length) {
        aiSet(`<div class="ai-empty"><i class="fas fa-magnifying-glass"></i><p>${escapeHtml(_t('ai_tasks_none'))}</p></div>`,
            `<button class="secondary" onclick="aiTasksFromText(${escapeHtml(JSON.stringify(srcText))})">${escapeHtml(_t('ai_back'))}</button>`);
        return;
    }
    const chip = (ico, txt, cls) => txt ? `<span class="ai-chip ${cls || ''}"><i class="fas ${ico}"></i>${escapeHtml(txt)}</span>` : '';
    const rows = _aiTasks.map((x, i) => `<div class="ai-prev ${x.on ? '' : 'is-off'}" data-i="${i}">
        <input type="checkbox" class="ai-check" ${x.on ? 'checked' : ''} onchange="aiTaskToggle(${i}, this.checked)" aria-label="${escapeHtml(_t('ai_take'))}">
        <div class="ai-prev-main">
            <input type="text" class="ai-prev-title" value="${escapeHtml(x.title)}" oninput="_aiTasks[${i}].title=this.value">
            <div class="ai-chips">
                ${chip('fa-layer-group', aiStackName(x.stackId))}${chip('fa-user', aiUserName(x.assigneeId))}
                ${chip('fa-handshake', ((appData.stakeholders || []).find(s => s.id === x.stakeholderId) || {}).name)}
                ${x.startDate ? chip('fa-play', aiFmt(x.startDate)) : ''}${x.dueDate ? chip('fa-flag-checkered', aiFmt(x.dueDate) + (x.dueTime ? ' ' + x.dueTime : ''), 'is-due') : ''}
                ${x.hours ? chip('fa-clock', x.hours + ' h') : ''}${x.priority !== 'medium' ? chip('fa-bolt', _t(x.priority === 'high' ? 'prio_high' : 'prio_low'), 'p-' + x.priority) : ''}
                ${x.checklist.length ? chip('fa-list-check', _tf('ai_n_steps', { n: x.checklist.length })) : ''}
            </div>
            ${x.description ? `<p class="ai-prev-desc">${escapeHtml(x.description)}</p>` : ''}
            ${x.checklist.length ? `<ul class="ai-prev-cl">${x.checklist.map(c => `<li>${escapeHtml(c)}</li>`).join('')}</ul>` : ''}
        </div></div>`).join('');
    aiSet(`<p class="ai-sub">${escapeHtml(_tf(_aiTasks.length === 1 ? 'ai_tasks_found1' : 'ai_tasks_found', { n: _aiTasks.length }))}</p><div class="ai-prevs">${rows}</div>`, '');
    aiTasksFoot(srcText);
}
function aiTaskToggle(i, on) { _aiTasks[i].on = on; document.querySelector(`.ai-prev[data-i="${i}"]`)?.classList.toggle('is-off', !on); aiTasksFoot(); }
let _aiTasksSrc = '';
function aiTasksFoot(src) {
    if (src !== undefined) _aiTasksSrc = src;
    const n = _aiTasks.filter(x => x.on).length;
    aiSet(undefined, `<button class="secondary" onclick="aiTasksFromText(_aiTasksSrc)"><i class="fas fa-arrow-left"></i> ${escapeHtml(_t('ai_back'))}</button>
        <span style="flex:1"></span>
        ${n === 1 ? `<button class="secondary" onclick="aiTaskOpenInModal()"><i class="fas fa-pen"></i> ${escapeHtml(_t('ai_open_dialog'))}</button>` : ''}
        <button ${n ? '' : 'disabled'} onclick="aiTasksCreate()"><i class="fas fa-plus"></i> ${escapeHtml(_tf(n === 1 ? 'ai_create1' : 'ai_create', { n }))}</button>`);
}
function aiTaskObj(x) {
    const id = generateId();
    const cl = x.checklist.map(c => ({ id: generateId(), title: c, done: false, assigneeId: '', startDate: '', duration: null, allDay: false, dueDate: '' }));
    const due = x.dueDate ? (x.dueTime ? x.dueDate + 'T' + x.dueTime : x.dueDate) : '';
    return {
        id, projectStackId: x.stackId, projectName: x.title.trim(), stakeholderId: x.stakeholderId, bucket: '', status: typeof firstWorkStatus === 'function' ? firstWorkStatus() : ((appData.statuses[0] || {}).id || ''),
        priority: x.priority, assigneeId: x.assigneeId || (appData.settings.currentUserId || ''), recurrence: 'none', customRecurrence: null,
        startDate: x.startDate || '', dueDate: due, estimatedTimeBase: x.hours ? String(x.hours) : '', estimatedTime: x.hours ? String(x.hours) : '',
        spentTime: '', description: x.description ? '<p>' + escapeHtml(x.description) + '</p>' : '', notes: (typeof getHistoryTimestamp === 'function' ? getHistoryTimestamp() : '') + _t('ai_hist_created'),
        checklist: cl, files: [], targetBudget: null, predecessors: [], isPaused: false, ratingCount: 0, ratingHistory: []
    };
}
function aiTasksCreate() {
    const list = _aiTasks.filter(x => x.on && x.title.trim()); if (!list.length) return;
    const snap = typeof undoSemantic === 'function' ? undoSemantic() : null;
    list.forEach(x => {
        const tk = aiTaskObj(x);
        appData.tasks.push(tk);
        if (!appData.settings.noteOrder) appData.settings.noteOrder = [];
        appData.settings.noteOrder.push(tk.id);
        try { triggerWorkflows('task_created', { task: tk }); } catch (e) {}
        try { logActivity('fa-wand-magic-sparkles', t('act_task_created').replace('{n}', tk.projectName)); } catch (e) {}
    });
    saveToLocal();
    const msg = _tf(list.length === 1 ? 'ai_created1' : 'ai_created', { n: list.length });
    if (snap && typeof pmUndoToast === 'function') pmUndoToast(msg, snap); else showToast(msg);
    if (AI.back) aiGoBack(); else aiClose();
}
function aiTaskOpenInModal() {
    const x = _aiTasks.find(y => y.on); if (!x) return;
    aiClose(); openModal();
    const set = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined && v !== null && v !== '') el.value = v; };
    set('t_project', x.title); set('t_projectStack', x.stackId); set('t_assignee', x.assigneeId); set('t_stakeholder', x.stakeholderId); set('t_priority', x.priority);
    set('t_start_date', x.startDate); set('t_due_date', x.dueDate); set('t_due_time', x.dueTime); if (x.hours) set('t_estTime', x.hours);
    if (x.description) document.getElementById('t_desc_rte').innerHTML = '<p>' + escapeHtml(x.description) + '</p>';
    document.getElementById('modalTitle').innerText = x.title;
    if (x.checklist.length) {
        const c = document.getElementById('t_checklist_container'); c.innerHTML = '';
        x.checklist.forEach(ti => renderTaskChecklistItem(c, ti, false, '', '', generateId()));
        try { clSumDuration(); } catch (e) {}
    }
}

/* ═══ 2 · Checkliste vorschlagen (Aufgaben-Dialog) ══════
   Vergleicht mit vergangenen, vergleichbaren Aufgaben bzw. Stacks
   (ähnlicher Titel, gleicher Stakeholder, gleicher Bucket):
   • häufige Punkte, die hier fehlen, werden ergänzt
   • frühere Zeitschätzungen (Ø) und tatsächlicher Aufwand fliessen ein
   • bestehende Schätzungen werden mit dem Ø verglichen */
const AI_CL_SCHEMA = { type: 'object', required: ['items'], properties: { items: { type: 'array', maxItems: 10, items: { type: 'object', required: ['title'], properties: { title: { type: 'string' }, hours: { type: 'number' }, source: { type: 'string', enum: ['past', 'new'] } } } } } };
const AI_STOP = new Set(['und', 'oder', 'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'für', 'fuer', 'mit', 'von', 'zum', 'zur', 'auf', 'aus', 'bei', 'nach', 'the', 'and', 'for', 'with', 'les', 'des', 'pour', 'avec']);
let _aiCl = [], _aiClEst = [], _aiClInfo = null;
function aiWords(s) { return String(s || '').toLowerCase().replace(/[^a-zäöüéèàç0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !AI_STOP.has(w)).map(w => w.slice(0, 6)); }
function aiTitleSim(a, b) { const A = new Set(aiWords(a)), B = new Set(aiWords(b)); if (!A.size || !B.size) return 0; let n = 0; A.forEach(w => { if (B.has(w)) n++; }); return 2 * n / (A.size + B.size); }
function aiEntDone(e, type) { return type === 'stack' ? e.status === 'completed' : isTaskDone(e); }
/* Vergleichbare Aufgaben/Stacks mit Checkliste finden */
function aiComparables(ctx, max) {
    const type = ctx.type || 'task';
    const pool = type === 'stack' ? (appData.projectStacks || []) : (appData.tasks || []);
    const tw = new Set(aiWords(ctx.title));
    return pool.filter(e => e.id !== ctx.id && (e.checklist || []).some(c => c && c.title)).map(e => {
        const st = type === 'task' ? aiStackOf(e) : {};
        const sh = e.stakeholderId || st.stakeholderId || '', bk = e.bucket || st.bucket || '';
        const ov = aiWords(type === 'stack' ? e.name : e.projectName).filter(w => tw.has(w)).length;
        const shM = !!(ctx.stakeholderId && sh === ctx.stakeholderId), bkM = !!(ctx.bucket && bk === ctx.bucket);
        const score = ov * 2 + (shM ? 2 : 0) + (bkM ? 1.5 : 0) + (type === 'task' && ctx.stackId && e.projectStackId === ctx.stackId ? 0.5 : 0) + (aiEntDone(e, type) ? 0.5 : 0);
        const why = [ov ? 'title' : '', shM ? 'sh' : '', bkM ? 'bk' : ''].filter(Boolean);
        return { e, score, why, done: aiEntDone(e, type), name: type === 'stack' ? e.name : e.projectName };
    }).filter(x => x.score >= 2 && x.why.length).sort((a, b) => b.score - a.score).slice(0, max || 6);
}
/* Punkte der Vergleichs-Einträge zusammenfassen: Titel, wie oft, Ø Schätzung */
function aiClusterItems(comps) {
    const cl = [];
    comps.forEach((c, ci) => (c.e.checklist || []).forEach(it => {
        if (!it || !it.title) return;
        let k = cl.find(x => aiTitleSim(x.title, it.title) >= 0.5);
        if (!k) { k = { title: it.title, src: new Set(), hs: [] }; cl.push(k); }
        k.src.add(ci);
        const h = (parseInt(it.duration, 10) || 0) / 60; if (h > 0) k.hs.push(h);
    }));
    cl.forEach(k => { k.count = k.src.size; k.avg = k.hs.length ? Math.round(k.hs.reduce((a, b) => a + b, 0) / k.hs.length * 4) / 4 : 0; });
    return cl.sort((a, b) => b.count - a.count);
}
/* Tatsächlicher Aufwand vs. Schätzung bei erledigten Vergleichsaufgaben */
function aiEffortRatio(comps) {
    const r = comps.filter(c => c.done).map(c => {
        const est = parseFloat(c.e.estimatedTime) || 0;
        const logs = (appData.timeLogs || []).filter(l => l.taskId === c.e.id).reduce((a, l) => a + (parseFloat(l.hours) || 0), 0);
        const act = logs || parseFloat(c.e.spentTime) || 0;
        return est > 0 && act > 0 ? Math.max(0.3, Math.min(3, act / est)) : 0;
    }).filter(Boolean);
    return r.length >= 2 ? Math.round(r.reduce((a, b) => a + b, 0) / r.length * 100) / 100 : 0;
}
function aiClMatch(clusters, title) { let best = null, bs = 0; clusters.forEach(k => { const s = aiTitleSim(k.title, title); if (s > bs) { bs = s; best = k; } }); return bs >= 0.5 ? best : null; }
function aiFmtH(h) { return (Math.round(h * 100) / 100).toString().replace('.', aiLang() === 'en' ? '.' : ','); }

/* Prompt + Vergleichsbasis für Checklisten-Vorschläge (Modal und Workflows) */
function aiClBuild(ctx, existing, desc) {
    const isStack = ctx.type === 'stack';
    const comps = aiComparables(ctx, 6);
    const clusters = aiClusterItems(comps);
    const minCount = comps.length >= 3 ? 2 : 1;
    const missing = clusters.filter(k => k.count >= minCount && !existing.some(t => aiTitleSim(t, k.title) >= 0.5)).slice(0, 10);
    const ratio = isStack ? 0 : aiEffortRatio(comps);
    const why = c => c.why.map(w => ({ title: 'ähnlicher Titel', sh: 'gleicher Stakeholder', bk: 'gleicher Bucket' }[w])).join(', ');
    const W = isStack ? { one: 'Stack (Projekt)', pts: 'Meilensteine', prev: 'Stacks' } : { one: 'Aufgabe', pts: 'Checklistenpunkte', prev: 'Aufgaben' };
    const user = `${isStack ? 'Stack' : 'Aufgabe'}: ${ctx.title}${!isStack && aiStackName(ctx.stackId) ? '\nStack: ' + aiStackName(ctx.stackId) : ''}${ctx.stakeholderId ? '\nStakeholder: ' + aiShName(ctx.stakeholderId) : ''}${ctx.bucket ? '\nBucket: ' + ctx.bucket : ''}${desc ? '\nBeschreibung: ' + desc : ''}
Bereits vorhandene Punkte: ${existing.length ? existing.map(x => '«' + x + '»').join(', ') : '(keine)'}
${comps.length ? `Vergleichbare frühere ${W.prev} (${comps.length}):\n` + comps.map(c => `- ${aiClip(c.name, 60)} (${why(c)}${c.done ? ', erledigt' : ''}): ` + c.e.checklist.slice(0, 12).map(it => it.title + (it.duration ? ' [' + aiFmtH(it.duration / 60) + ' h]' : '')).join('; ')).join('\n') : `Keine vergleichbaren früheren ${W.prev}.`}
${missing.length ? `Häufige Punkte aus vergleichbaren ${W.prev}, die hier fehlen:\n` + missing.map(k => `- ${k.title} (${k.count}× vorhanden${k.avg ? ', Ø geschätzt ' + aiFmtH(k.avg) + ' h' : ''})`).join('\n') : ''}
${ratio ? `Erfahrung: Vergleichbare erledigte Aufgaben brauchten im Schnitt das ${aiFmtH(ratio)}-Fache der Schätzung.` : ''}`;
    const system = `Du schlägst für ${isStack ? 'einen Stack' : 'eine Aufgabe'} in der Projektmanagement-App ProMan ${W.pts} vor und stützt dich dabei auf vergleichbare frühere ${W.prev} (gleicher Stakeholder, gleicher Bucket, ähnlicher Titel).
- Übernimm passende fehlende Punkte aus vergleichbaren ${W.prev} (source «past») und formuliere sie passend zu ${isStack ? 'diesem Stack' : 'dieser Aufgabe'}.
- Ergänze nur dann neue Punkte (source «new»), wenn wichtige Schritte fehlen. Insgesamt 3 bis 10 Punkte in sinnvoller Reihenfolge, je max. 8 Wörter mit Verb.
- Keine Punkte, die schon vorhanden sind.
- hours: Aufwand in Stunden (0.25 bis 16). Orientiere dich an den früheren Ø-Schätzungen${ratio ? ' und korrigiere mit dem Erfahrungsfaktor' : ''}; 0 wenn unklar.
Schreibe auf ${aiLangName()}.`;
    return { system, user, comps, clusters, minCount, missing, ratio, existing };
}
/* Modell-Antwort → bereinigte Liste neuer Punkte (inkl. häufiger fehlender Punkte) */
function aiClPost(res, B) {
    const ex = B.existing.map(x => x.toLowerCase());
    const num = v => { const n = parseFloat(v); return n > 0 && n <= 40 ? Math.round(n * 4) / 4 : 0; };
    let out = ((res && res.items) || []).map(x => { const tt = aiClip(String(x.title || '').trim(), 120); const k = aiClMatch(B.clusters, tt);
        return { on: true, title: tt, hours: num(x.hours) || (k ? k.avg : 0), past: !!k || x.source === 'past', k }; })
        .filter(x => x.title && !ex.includes(x.title.toLowerCase()) && !B.existing.some(t => aiTitleSim(t, x.title) >= 0.6));
    /* Häufige fehlende Punkte sicher mitnehmen, auch wenn das Modell sie ausgelassen hat */
    B.missing.filter(k => k.count >= Math.max(2, B.minCount) && !out.some(x => aiTitleSim(x.title, k.title) >= 0.5))
        .forEach(k => out.push({ on: true, title: k.title, hours: k.avg ? Math.round(k.avg * (B.ratio || 1) * 4) / 4 : 0, past: true, k }));
    return out.slice(0, 12);
}
async function aiSuggestChecklist() {
    const title = document.getElementById('t_project').value.trim();
    if (!title) { showToast(_t('ai_need_title'), 'warning'); return; }
    if (!(await aiReady())) return;
    aiOpen(_t('ai_cl_title'), '', '');
    const rows = readChecklistFromModal('#t_checklist_container');
    const existing = rows.map(c => c.title).filter(Boolean);
    const desc = aiClip(aiPlain(document.getElementById('t_desc_rte').innerHTML), 1000);
    const stackId = document.getElementById('t_projectStack').value;
    const stObj = (appData.projectStacks || []).find(x => x.id === stackId) || {};
    const ctx = { type: 'task', id: document.getElementById('taskId').value, title, stackId,
        stakeholderId: document.getElementById('t_stakeholder').value || stObj.stakeholderId || '', bucket: document.getElementById('t_bucket').value || stObj.bucket || '' };
    const B = aiClBuild(ctx, existing, desc);
    const { comps, clusters, ratio } = B;
    /* Bestehende Schätzungen mit Ø vergleichen */
    _aiClEst = rows.map(r => { const k = aiClMatch(clusters, r.title); const cur = (parseInt(r.duration, 10) || 0) / 60;
        return k && k.avg > 0 && (!cur || Math.abs(cur - k.avg) / k.avg > 0.3) ? { on: true, id: r.id, title: r.title, cur, avg: k.avg, n: k.hs.length } : null; }).filter(Boolean);
    _aiClInfo = { comps, ratio, sh: aiShName(ctx.stakeholderId), bk: ctx.bucket };
    aiRun(signal => aiGenerate({ system: B.system, user: B.user, schema: AI_CL_SCHEMA, signal }), res => {
        _aiCl = aiClPost(res, B);
        aiClPreview();
    }, _t('ai_cl_busy'));
}
function aiClPreview() {
    const info = _aiClInfo || { comps: [] };
    const basis = info.comps.length
        ? `<details class="ai-basis"><summary><i class="fas fa-clock-rotate-left"></i> ${escapeHtml(_tf('ai_cl_basis', { n: info.comps.length }))}${info.sh ? ` · ${escapeHtml(info.sh)}` : ''}${info.bk ? ` · ${escapeHtml(info.bk)}` : ''}</summary>
            <ul>${info.comps.map(c => `<li>${escapeHtml(c.name || '')} <small>${c.why.map(w => escapeHtml(_t('ai_why_' + w))).join(' · ')}${c.done ? ' · ' + escapeHtml(_t('ai_why_done')) : ''}</small></li>`).join('')}</ul>
            ${info.ratio ? `<p class="ai-ratio"><i class="fas fa-scale-balanced"></i> ${escapeHtml(_tf(info.ratio >= 1 ? 'ai_ratio_more' : 'ai_ratio_less', { p: Math.round(Math.abs(info.ratio - 1) * 100) }))}</p>` : ''}</details>`
        : `<p class="ai-sub"><i class="fas fa-circle-info"></i> ${escapeHtml(_t('ai_cl_nobasis'))}</p>`;
    const items = _aiCl.map((x, i) => `<label class="ai-cl-row ${x.past ? '' : 'is-sug'}">
        <input type="checkbox" class="ai-check" ${x.on ? 'checked' : ''} onchange="_aiCl[${i}].on=this.checked; aiClFoot()">
        <input type="text" class="ai-cl-title" value="${escapeHtml(x.title)}" oninput="_aiCl[${i}].title=this.value">
        ${x.k ? `<span class="ai-chip is-past" title="${escapeHtml(_t('ai_from_past_t'))}"><i class="fas fa-clock-rotate-left"></i>${escapeHtml(_tf('ai_n_times', { n: x.k.count }))}</span>` : (x.past ? '' : `<span class="ai-chip is-sug"><i class="fas fa-wand-magic-sparkles"></i>${escapeHtml(_t('ai_new'))}</span>`)}
        <span class="ai-hrs"><input type="number" min="0" step="0.25" value="${x.hours || ''}" placeholder="h" onchange="_aiCl[${i}].hours=parseFloat(this.value)||0" title="${escapeHtml(_t('cl_dur_title'))}"><small>h</small></span></label>`).join('');
    const est = _aiClEst.length ? `<h4 class="ai-h">${escapeHtml(_t('ai_est_h'))}</h4><p class="ai-sub">${escapeHtml(_t('ai_est_sub'))}</p><div class="ai-cl-list">${_aiClEst.map((x, i) => `<label class="ai-cl-row ai-est-row">
        <input type="checkbox" class="ai-check" checked onchange="_aiClEst[${i}].on=this.checked; aiClFoot()">
        <span class="ai-est-t">${escapeHtml(x.title)}</span>
        <span class="ai-est-v"><s>${x.cur ? aiFmtH(x.cur) + ' h' : '–'}</s><i class="fas fa-arrow-right"></i><b>${aiFmtH(x.avg)} h</b><small>${escapeHtml(_tf('ai_est_n', { n: x.n }))}</small></span></label>`).join('')}</div>` : '';
    if (!_aiCl.length && !_aiClEst.length) { aiSet(basis + `<div class="ai-empty"><i class="fas fa-list-check"></i><p>${escapeHtml(_t('ai_cl_none'))}</p></div>`, `<button class="secondary" onclick="aiClose()">${escapeHtml(t('close'))}</button><button onclick="aiSuggestChecklist()"><i class="fas fa-rotate"></i> ${escapeHtml(_t('ai_again'))}</button>`); return; }
    aiSet(basis + (_aiCl.length ? `<h4 class="ai-h">${escapeHtml(_t('ai_cl_new_h'))}</h4><p class="ai-sub">${escapeHtml(_t('ai_cl_sub'))}</p><div class="ai-cl-list">${items}</div>` : '') + est);
    aiClFoot();
}
function aiClFoot() {
    const n = _aiCl.filter(x => x.on).length + _aiClEst.filter(x => x.on).length;
    aiSet(undefined, `<button class="secondary" onclick="aiSuggestChecklist()"><i class="fas fa-rotate"></i> ${escapeHtml(_t('ai_again'))}</button><span style="flex:1"></span>
        <button class="secondary" onclick="aiClose()">${escapeHtml(t('cancel'))}</button>
        <button ${n ? '' : 'disabled'} onclick="aiClApply()"><i class="fas fa-check"></i> ${escapeHtml(_tf('ai_cl_apply', { n }))}</button>`);
}
function aiClApply() {
    const c = document.getElementById('t_checklist_container');
    const items = _aiCl.filter(x => x.on && x.title.trim());
    items.forEach(x => renderTaskChecklistItem(c, x.title.trim(), false, '', '', generateId(), '', x.hours ? Math.round(x.hours * 60) : null));
    let adj = 0;
    _aiClEst.filter(x => x.on).forEach(x => {
        const row = c.querySelector(`.checklist-item[data-id="${x.id}"]`); const inp = row && row.querySelector('.cl-dur-hours');
        if (inp) { inp.value = x.avg; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); inp.closest('.clr-dur')?.classList.add('has-val'); adj++; }
    });
    try { clSumDuration(); } catch (e) {}
    aiClose();
    const added = items.length ? [...c.children].slice(-items.length) : [];
    if (typeof PM !== 'undefined' && PM.level && PM.level()) added.forEach((el, i) => PM.run(el, { opacity: [0, 1], y: [6, 0] }, { duration: 0.2, delay: i * 0.03, ease: PM.EASE_OUT }));
    if (added[0]) added[0].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    showToast(adj ? _tf('ai_cl_added_adj', { n: items.length, m: adj }) : _tf('ai_cl_added', { n: items.length }));
}
/* Für «Aufgabe/Stack aus Text»: fehlende Punkte aus vergleichbaren Einträgen ergänzen, Aufwand an Ø anpassen */
function aiEntEnrich(e) {
    const kind = e.type === 'task' ? 'task' : 'stack';
    const comps = aiComparables({ type: kind, id: '', title: e.name, stackId: e.stackId, stakeholderId: e.stakeholderId, bucket: e.bucket }, 6);
    e.basis = null;
    if (comps.length) {
        const clusters = aiClusterItems(comps), ratio = kind === 'task' ? aiEffortRatio(comps) : 0;
        e.items.forEach(it => { const k = aiClMatch(clusters, it.title); if (k) { it.k = k; if (!it.hours && k.avg) it.hours = Math.round(k.avg * (ratio || 1) * 4) / 4; } });
        const minCount = comps.length >= 3 ? 2 : 1;
        clusters.filter(k => k.count >= minCount && !e.items.some(it => aiTitleSim(it.title, k.title) >= 0.5)).slice(0, 6)
            .forEach(k => e.items.push({ on: true, title: k.title, date: '', hours: k.avg ? Math.round(k.avg * (ratio || 1) * 4) / 4 : 0, fromText: false, k, past: true }));
        e.items = e.items.slice(0, 16);
        e.basis = { n: comps.length, ratio, names: comps.map(c => c.name) };
    }
    /* Stack + Aufgaben: jede Aufgabe mit vergleichbaren früheren Aufgaben abgleichen */
    if (e.type === 'combo') (e.tasks || []).forEach(t => {
        const tc = aiComparables({ type: 'task', id: '', title: t.name, stakeholderId: e.stakeholderId, bucket: e.bucket }, 4).filter(c => c.why.includes('title'));   /* nur thematisch ähnliche */
        if (!tc.length) return;
        const cl = aiClusterItems(tc), ratio = aiEffortRatio(tc);
        t.items.forEach(it => { const k = aiClMatch(cl, it.title); if (k) { it.k = k; if (!it.hours && k.avg) it.hours = Math.round(k.avg * (ratio || 1) * 4) / 4; } });
        cl.filter(k => k.count >= 2 && !t.items.some(it => aiTitleSim(it.title, k.title) >= 0.5)).slice(0, 3)
            .forEach(k => t.items.push({ on: true, title: k.title, date: '', hours: k.avg ? Math.round(k.avg * (ratio || 1) * 4) / 4 : 0, fromText: false, k, past: true }));
    });
    return e;
}

/* ═══ 3 · Berichte ═══════════════════════════════════════
   Arten: stack · task · period (week | month) – Quartal/Jahr entfernt: zu viel Text für lokale Modelle
   Modi:  status (Bericht) · mail (E-Mail) · short (Kurzfassung)
   Zeitberichte lassen sich nach Zeitraum, Stakeholder und Bucket filtern. */
let _aiReport = { kind: '', id: '', mode: 'status', text: '', p: { kind: 'week', off: 0, sh: '', bucket: '' } };
const AI_REPORT_MODES = ['status', 'mail', 'short'];
const AI_PERIOD_N = { week: 8, month: 12 };          /* zurück */
const AI_PERIOD_F = { week: 8, month: 12 };          /* voraus */
function aiLocale() { return { de: 'de-CH', en: 'en-GB', fr: 'fr-CH' }[aiLang()]; }
function aiIsoWeek(d) { const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(x.getUTCFullYear(), 0, 1)); return Math.ceil(((x - y0) / 864e5 + 1) / 7); }
/* Zeitraum: off = 0 aktuell, 1 = vorheriger, -1 = nächster */
/* Nur noch Woche und Monat; ältere Angaben (Quartal/Jahr) werden zum Monat */
function aiPerKind(k) { return k === 'week' || !k ? 'week' : 'month'; }
function aiPeriod(kind, off) {
    kind = aiPerKind(kind);
    const now = new Date(), y = now.getFullYear(), m = now.getMonth();
    let s, e, label;
    const dm = d => `${d.getDate()}.${d.getMonth() + 1}.`;
    if (kind === 'week') {
        const d = new Date(y, m, now.getDate()); const wd = (d.getDay() + 6) % 7;
        s = new Date(y, m, now.getDate() - wd - 7 * off); e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7);
        const last = new Date(e.getFullYear(), e.getMonth(), e.getDate() - 1);
        label = `${_t('ai_kw')} ${aiIsoWeek(s)} · ${dm(s)}–${dm(last)}${last.getFullYear()}`;
    } else {
        s = new Date(y, m - off, 1); e = new Date(y, m - off + 1, 1);
        label = s.toLocaleDateString(aiLocale(), { month: 'long', year: 'numeric' });
    }
    /* Laufender Zeitraum: ausgewertet wird nur bis heute (cut = Beginn von morgen) */
    const tmr = new Date(y, m, now.getDate() + 1);
    const cut = off === 0 && tmr < e ? tmr : e;
    let title = label;
    if (off === 0) title = kind === 'week' ? `${_t('ai_kw')} ${aiIsoWeek(s)} · ${dm(s)}–${dm(now)}${now.getFullYear()}` : _tf('ai_until_today', { p: label, d: dm(now) });
    return { s, e, cut, title, label: label + (off === 0 ? ' · ' + _t('ai_running') : off < 0 ? ' · ' + _t('ai_future') : ''), current: off === 0, future: off < 0 };
}
/* Titel für Bericht und Betreff: laufend «KW 50 · 7.12.–8.12.2026», sonst der ganze Zeitraum */
function aiPeriodTitle(P) { return P.current ? P.title : P.label.replace(' · ' + _t('ai_future'), ''); }
function aiStackOf(t) { return (appData.projectStacks || []).find(x => x.id === t.projectStackId) || {}; }
function aiShName(id) { const s = (appData.stakeholders || []).find(x => x.id === id); return s ? s.name : ''; }
function aiInScope(t, sh, bucket) {
    const st = aiStackOf(t);
    if (sh && (t.stakeholderId || st.stakeholderId || '') !== sh) return false;
    if (bucket && (t.bucket || st.bucket || '') !== bucket) return false;
    return true;
}
function aiShortLine(t, dateLabel) {
    const bits = [aiClip(t.projectName, 60)];
    const sn = aiStackName(t.projectStackId); if (sn) bits.push('[' + aiClip(sn, 30) + ']');
    if (dateLabel) bits.push(dateLabel);
    const an = aiUserName(t.assigneeId); if (an) bits.push(an);
    return '- ' + bits.join(' · ');
}
function aiCapLines(arr, mk, max) { const out = arr.slice(0, max).map(mk); if (arr.length > max) out.push(`- … und ${arr.length - max} weitere`); return out.join('\n') || '(keine)'; }
/* Verlaufseinträge einer Aufgabe im Zeitraum («[Note | 03.12.2026, 10:15] …») */
/* Von Workflows/KI geschriebene Verlaufszeilen (Bericht verschickt, KI hat ergänzt …) sind keine Bearbeitung */
function aiIsAutoLine(txt) { return /\((Workflow|workflow)\)\s*\.?\s*$|\(Workflow\)[:.]|per E-Mail an .+ gesendet|emailed to |envoyé par e-mail/.test(String(txt || '')); }
function aiHistInPeriod(t, s, e, max, realOnly) {
    const out = [];
    String(t.notes || '').split('\n').forEach(l => {
        const m = l.match(/^\[[^|\]]*\|\s*(\d{1,2})[./](\d{1,2})[./](\d{4})[^\]]*\]\s*(.*)$/); if (!m || !m[4].trim()) return;
        if (realOnly && aiIsAutoLine(m[4])) return;
        const d = new Date(+m[3], +m[2] - 1, +m[1]); if (d >= s && d < e) out.push(`${+m[1]}.${+m[2]}.: ${aiClip(m[4].trim(), 90)}`);
    });
    return out.slice(-(max || 3));
}
/* Kompakte Restlisten mit Platzgarantie: erst normale Zeilen; reicht der Platz nicht, je Stack
   gebündelt («Stack: A (fällig 12.12.); B (Start 01.03.27) …»); erst danach wird gekürzt.
   secs = [[Titel, [{t, line, mini}]]] */
function aiTailRender(secs, room) {
    aiTailRender.truncated = false;
    secs = secs.filter(x => x[1].length);
    if (!secs.length || room <= 0) return '';
    const full = secs.map(([h, it]) => `### ${h} (${it.length})\n` + it.map(x => x.line).join('\n')).join('\n\n');
    if (full.length <= room) return full;
    const miniSec = ([h, it]) => {
        const by = new Map(); it.forEach(x => { const k = aiStackName(x.t.projectStackId) || 'Ohne Stack'; if (!by.has(k)) by.set(k, []); by.get(k).push(x.mini); });
        return `### ${h} (${it.length})\n` + [...by.entries()].map(([k, arr]) => `- ${aiClip(k, 30)}: ${arr.join('; ')}`).join('\n');
    };
    const mini = secs.map(miniSec).join('\n\n');
    if (mini.length <= room) return mini;
    /* Notfall: anteilig kürzen, Anzahl bleibt sichtbar */
    aiTailRender.truncated = true;
    /* Platz nach Reihenfolge (= Wichtigkeit) verteilen; jeder spätere Abschnitt behält mindestens eine Zeile */
    const txts = secs.map(miniSec);
    let left = room;
    return txts.map((txt, i) => {
        const keepFor = (txts.length - i - 1) * 90, can = Math.max(80, left - keepFor - 10);
        const out = txt.length <= can ? txt : txt.slice(0, can).replace(/[^;\n]*$/, '') + ` … (insgesamt ${secs[i][1].length})`;
        left -= out.length + 2; return out;
    }).join('\n\n');
}
function aiMiniDate(d) { if (!d) return ''; const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${dd}.${m}.` + (y !== String(new Date().getFullYear()) ? y.slice(2) : ''); }
/* Kurzname für kompakte Listen; bei nur einer Person entfällt er ganz */
function aiShortUser(id) { if ((appData.users || []).length <= 1) return ''; const n = aiUserName(id); return n ? n.split(' ')[0] : ''; }
/* Seit wann pausiert? Letzte Verlaufszeile «… → Pausiert» bzw. «Pausiert» (Aufgabe oder Stack) */
function aiPausedSince(t) {
    const re = /^\[[^|\]]*\|\s*(\d{1,2})[./](\d{1,2})[./](\d{4})[^\]]*\]\s*(.*)$/;
    const find = txt => { let d = ''; String(txt || '').split('\n').forEach(l => { const m = l.match(re); if (m && /(→\s*(Pausiert|Paused|En pause)|^\s*(Pausiert|Paused|En pause)\b)/i.test(m[4])) d = `${m[1].padStart(2, '0')}.${m[2].padStart(2, '0')}.${m[3]}`; }); return d; };
    if (t.isPaused || t.status === PAUSED_STATUS_ID) return find(t.notes);
    const st = aiStackOf(t); return st ? find(st.history) : '';
}
/* Eigener, immer vollständiger Abschnitt für pausierte Aufgaben (steht vor allen Stack-Blöcken,
   fällt nie dem Platz zum Opfer). Ähnliche Einträge bleiben einzelne Zeilen – kleine Modelle neigen
   sonst dazu, zwei fast gleiche Aufgaben zu einer zusammenzufassen. */
function aiPausedBlock(list, opts) {
    if (!list.length) return '';
    const o = opts || {}, many = list.length > 8, due = t => aiTaskDue(t) || '';
    const lines = list.slice().sort((a, b) => (due(a) || '9999').localeCompare(due(b) || '9999') || String(a.projectName).localeCompare(String(b.projectName))).map((t, i) => {
        const sn = aiStackName(t.projectStackId), cl = t.checklist || [], openCl = cl.filter(c => !c.done);
        const since = aiPausedSince(t), last = aiActDates(t).last, sh = aiShName(t.stakeholderId || aiStackOf(t).stakeholderId);
        const dd = v => many ? aiMiniDate(v) : String(v).slice(0, 10).split('-').reverse().join('.');
        if (many) {   /* viele: eine knappe Zeile je Aufgabe – Vollständigkeit vor Details */
            return `${i + 1}. ${aiClip(t.projectName, 50)}${sn ? ' [' + aiClip(sn, 24) + ']' : ''} – seit ${since ? since.slice(0, 6) : '?'}${!(t.isPaused || t.status === PAUSED_STATUS_ID) ? ' (Stack)' : ''} · ${due(t) ? 'fällig ' + dd(due(t)) + (o.warnBefore && due(t) < o.warnBefore ? '!' : '') : 'o. Termin'}${cl.length ? ` · ${cl.length - openCl.length}/${cl.length}` : ''} · ${last ? 'zul. ' + aiMiniDate(aiIso(new Date(last))) : 'nie bearb.'}`;
        }
        const bits = [
            'pausiert' + (since ? ' seit ' + since : '') + (!(t.isPaused || t.status === PAUSED_STATUS_ID) ? ' (über den Stack)' : ''),
            due(t) ? 'fällig ' + dd(due(t)) + (o.warnBefore && due(t) < o.warnBefore ? ' (Termin im/vor dem Zeitraum!)' : '') : 'ohne Termin',
            aiUserName(t.assigneeId) || '',
            cl.length ? `Checkliste ${cl.length - openCl.length}/${cl.length}` + (openCl.length ? ', offen: ' + openCl.slice(0, 4).map(c => aiClip(c.title, 40)).join('; ') : '') : '',
            last ? 'zuletzt bearbeitet ' + dd(aiIso(new Date(last))) : 'nie bearbeitet',
        ].filter(Boolean).join(' · ');
        const desc = aiClip(aiPlain(t.description || ''), 140);
        return `${i + 1}. ${aiClip(t.projectName, 70)}${sn ? ' [' + aiClip(sn, 40) + ']' : ' [ohne Stack]'}${sh ? ' (' + sh + ')' : ''} – ${bits}${desc ? '\n   Inhalt: ' + desc : ''}`;
    });
    return `PAUSIERTE AUFGABEN (${list.length}) – jede einzeln nennen, auch wenn sich Einträge ähneln${many ? ' (Format: Name [Stack] – pausiert seit · fällig · Checkliste erledigt/gesamt · zuletzt bearbeitet; «!» = Termin im/vor dem Zeitraum)' : ''}:\n${lines.join('\n')}`;
}
/* Pausiert = selbst pausiert ODER der Stack ist pausiert */
function aiIsPaused(t) { if (t.isPaused || t.status === PAUSED_STATUS_ID) return true; const s = aiStackOf(t); return !!(s && s.status === 'paused'); }
/* Erste und letzte Aktivität einer Aufgabe (Verlauf, Zeitbuchungen, Abschluss) in ms – «first» ≈ angelegt */
function aiActDates(t) {
    let first = 0, last = 0;
    const put = ms => { if (!ms || isNaN(ms)) return; if (!first || ms < first) first = ms; if (ms > last) last = ms; };
    String(t.notes || '').split('\n').forEach(l => { if (aiIsAutoLine(l)) return; const m = l.match(/^\[[^|\]]*\|\s*(\d{1,2})[./](\d{1,2})[./](\d{4})/); if (m) put(new Date(+m[3], +m[2] - 1, +m[1], 12).getTime()); });
    (appData.timeLogs || []).forEach(l => { if (l.taskId === t.id && l.date) put(new Date(String(l.date).slice(0, 10) + 'T12:00').getTime()); });
    if (t.completedAt) put(t.completedAt);
    return { first, last };
}
/* Ausführliche Zeile pro Aufgabe für Zeitberichte */
function aiTaskDetail(t, P, logsBy, mode) {
    const st = (appData.statuses || []).find(x => x.id === t.status);
    const cl = t.checklist || [], doneCl = cl.filter(c => c.done), openCl = cl.filter(c => !c.done);
    const due = aiTaskDue(t), today = aiIso(new Date());
    const logs = logsBy.get(t.id) || [];
    const h = logs.reduce((a, l) => a + (parseFloat(l.hours) || 0), 0);
    const bits = [];
    if (mode === 'done') bits.push('erledigt ' + aiIso(new Date(t.completedAt)));
    else bits.push('Status ' + (st ? statusTitle(st) : '-') + (t.isPaused ? ' (pausiert)' : ''));
    if (due && mode !== 'done') bits.push('fällig ' + due + (!isTaskDone(t) && due < today ? ` (ÜBERFÄLLIG seit ${Math.round((new Date(today) - new Date(due)) / 864e5)} Tagen)` : ''));
    const an = aiUserName(t.assigneeId); if (an) bits.push(an);
    if (t.priority === 'high') bits.push('Prio hoch');
    if (h) bits.push(aiFmtH(h) + ' h im Zeitraum');
    if (parseFloat(t.estimatedTime)) bits.push('geplant ' + aiFmtH(parseFloat(t.estimatedTime)) + ' h');
    if (cl.length) bits.push(`Checkliste ${doneCl.length}/${cl.length}`);
    let line = `- ${aiClip(t.projectName, 70)} (${bits.join(', ')})`;
    const extra = [];
    if (mode === 'done' && doneCl.length) extra.push('Umgesetzt: ' + doneCl.slice(0, 5).map(c => aiClip(c.title, 45)).join('; '));
    if (mode !== 'done' && openCl.length) extra.push('Offen: ' + openCl.slice(0, 3).map(c => aiClip(c.title, 45) + (c.startDate ? ' (' + String(c.startDate).slice(0, 10) + ')' : '')).join('; '));
    const desc = aiClip(aiPlain(t.description), 110); if (desc) extra.push('Inhalt: ' + desc);
    const hist = aiHistInPeriod(t, P.s, P.e, 2); if (hist.length) extra.push('Verlauf: ' + hist.join(' | '));
    const notes = logs.map(l => String(l.note || '').trim()).filter(Boolean).slice(-2); if (notes.length) extra.push('Zeiterfassung: ' + notes.map(n => aiClip(n, 60)).join('; '));
    return line + (extra.length ? '\n  ' + extra.join('\n  ') : '');
}
/* ---------- Rückblick: Aktivitäten im Zeitraum ----------
   Ein Zeitbericht beschreibt, was im gewählten Zeitraum geschehen ist – nicht den heutigen Stand.
   Grundlage je Aufgabe: Verlaufszeilen (Status, Pausen, Checkliste, Meilensteine, Termine, Notizen),
   Zeitbuchungen und Abschluss im Zeitraum. Der «Stand am Ende des Zeitraums» wird aus den späteren
   Verlaufszeilen zurückgerechnet. Keine Sammelzeile mit Kennzahlen: kleine Modelle schreiben sie sonst
   als Bericht ab, statt die betroffenen Aufgaben und Stacks vorzustellen. */
function aiEvents(txt) {
    const src = String(txt || ''), out = [];
    const rx = /\[[^|\]\n]*\|\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4}),?\s*(?:(\d{1,2}):(\d{2}))?[^\]\n]*\]\s*/g;
    const marks = []; let m;
    while ((m = rx.exec(src))) marks.push({ idx: m.index, end: rx.lastIndex, m });
    marks.forEach((mk, i) => {
        const text = src.slice(mk.end, i + 1 < marks.length ? marks[i + 1].idx : src.length).replace(/\s+/g, ' ').trim();
        if (!text || aiIsAutoLine(text)) return;
        const [, d, mo, y, hh, mm] = mk.m;
        let type = 'note'; try { type = actClassify(text); } catch (e) {}
        out.push({ ms: new Date(+y, +mo - 1, +d, hh ? +hh : 12, mm ? +mm : 0).getTime(), text, type });
    });
    return out.sort((a, b) => a.ms - b.ms);
}
let _aiStRx = null;
/* «Status geändert: A → B» (in jeder Sprache) → { a, b } */
function aiStatusChange(text) {
    if (!_aiStRx) {
        _aiStRx = [];
        const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        Object.keys(i18n).forEach(l => { const tpl = i18n[l] && i18n[l].hist_status; if (tpl) _aiStRx.push(new RegExp('^' + esc(tpl).replace('\\{a\\}', '(.+?)').replace('\\{b\\}', '(.+?)') + '\\s*$', 'i')); });
    }
    for (const r of _aiStRx) { const m = String(text).match(r); if (m) return { a: m[1].trim(), b: m[2].trim() }; }
    return null;
}
function aiLabelSet(key, extra) {
    const s = new Set(); Object.keys(i18n).forEach(l => { const v = i18n[l] && i18n[l][key]; if (v) s.add(String(v).toLowerCase()); });
    (extra || []).forEach(v => v && s.add(String(v).toLowerCase())); return s;
}
function aiPausedLabels() { const st = (appData.statuses || []).find(x => x.id === PAUSED_STATUS_ID); return aiLabelSet('status_paused', [st ? statusTitle(st) : '']); }
/* Zustand eines Stacks am Zeitpunkt endMs */
function aiStackStateAt(s, endMs) {
    const evs = aiEvents(s.history), later = evs.filter(e => e.ms >= endMs);
    const sc = later.map(e => aiStatusChange(e.text)).find(Boolean);
    const pb = evs.filter(e => e.ms < endMs).map(e => aiStatusChange(e.text)).filter(Boolean).pop();
    const label = pb ? pb.b : sc ? sc.a : histStatusLabel('s', s.status);
    const done = (pb || sc) ? aiLabelSet('stack_status_completed').has(label.toLowerCase()) : s.status === 'completed' && !(s.completedAt && s.completedAt >= endMs);
    return { label, paused: !done && aiPausedLabels().has(label.toLowerCase()), done };
}
/* Zustand einer Aufgabe am Zeitpunkt endMs (Beginn des Tages nach dem Zeitraum) */
function aiTaskStateAt(t, endMs, evs) {
    const later = evs.filter(e => e.ms >= endMs);
    const sc = later.map(e => aiStatusChange(e.text)).find(Boolean);
    /* letzter Wechsel vor dem Ende → dessen Ziel; sonst erster Wechsel danach → dessen Ausgang; sonst heute */
    const pb = evs.filter(e => e.ms < endMs).map(e => aiStatusChange(e.text)).filter(Boolean).pop();
    const status = pb ? pb.b : sc ? sc.a : histStatusLabel('t', isTaskDone(t) ? 'done' : t.status);
    const done = isTaskDone(t) && (t.completedAt ? t.completedAt < endMs : !sc);
    const pe = later.find(e => e.type === 'pause' || e.type === 'resume');
    const flag = pe ? pe.type === 'resume' : !!t.isPaused;
    const paused = !done && (flag || aiPausedLabels().has(String(status).toLowerCase()));
    const st = aiStackOf(t);
    const viaStack = !done && !paused && !!(st && st.id && aiStackStateAt(st, endMs).paused);
    const cl = t.checklist || [];
    const clDone = Math.max(0, cl.filter(c => c.done).length - later.filter(e => e.type === 'cp').length);
    /* Seit wann pausiert (letzte Pause vor dem Ende) */
    let since = 0;
    if (paused || viaStack) {
        const src = paused ? evs : aiEvents(st.history);
        const pl = aiPausedLabels();
        src.filter(e => e.ms < endMs).forEach(e => { const c = aiStatusChange(e.text); if (e.type === 'pause' || (c && pl.has(c.b.toLowerCase()))) since = e.ms; });
    }
    return { status, done, paused, viaStack, since, clDone, clTotal: cl.length };
}
/* Vollständige Listen als Markdown in der Berichtssprache (von der App angehängt, nicht vom Modell) */
function aiPeriodAppendix(d) {
    const fd = iso => aiFmt(String(iso).slice(0, 10)), fm = ms => fd(aiIso(new Date(ms)));
    const sn = t => aiStackName(t.projectStackId);
    const dueTxt = t => { const v = aiTaskDue(t); return v ? _tf('ai_ap_due', { d: fd(v) }) + (d.overdueAt(t) ? ' (' + _t('ai_ap_over') + ')' : '') : _t('ai_ap_nodue'); };
    const lastTxt = t => d.I(t).lastBefore ? _tf('ai_ap_last', { d: fm(d.I(t).lastBefore) }) : _t('ai_ap_never');
    const name = t => `**${t.projectName}**${sn(t) ? ' · ' + sn(t) : ''}`;
    const out = [];
    if (d.pausedEnd.length || d.pausedSt.length) {
        out.push(`## ${_t('ai_ap_paused')} (${d.pausedEnd.length})`);
        d.pausedEnd.slice().sort((a, b) => String(sn(a)).localeCompare(String(sn(b))) || String(a.projectName).localeCompare(String(b.projectName))).forEach(t => {
            const x = d.I(t);
            out.push(`- ${name(t)} – ` + [(x.st.since ? _tf('ai_ap_since', { d: fm(x.st.since) }) : _t('ai_ap_paused_short')) + (x.st.viaStack ? ' (' + _t('ai_ap_via_stack') + ')' : ''), dueTxt(t), x.st.clTotal ? _tf('ai_ap_cl', { a: x.st.clDone, b: x.st.clTotal }) : '', x.acts.length ? _t('ai_ap_worked') : lastTxt(t)].filter(Boolean).join(', '));
        });
        if (d.pausedSt.length) out.push('', `**${_t('ai_ap_paused_st')}:** ` + d.pausedSt.map(s => s.name).join(', '));
    }
    const now = d.idleSorted.filter(t => !d.notYet(t)), later = d.idleSorted.filter(d.notYet);
    if (now.length) {
        out.push('', `## ${_t('ai_ap_idle')} (${now.length})`);
        now.slice().sort((a, b) => (d.overdueAt(b) - d.overdueAt(a)) || String(sn(a)).localeCompare(String(sn(b))) || (aiTaskDue(a) || '9').localeCompare(aiTaskDue(b) || '9')).forEach(t => out.push(`- ${name(t)} – ${dueTxt(t)}, ${lastTxt(t)}`));
    }
    if (later.length) {
        out.push('', `### ${_t('ai_ap_later')} (${later.length})`);
        later.forEach(t => out.push(`- ${name(t)} – ${_tf('ai_ap_start', { d: fd(t.startDate) })}, ${dueTxt(t)}`));
    }
    if (d.idleSt.length) {
        out.push('', `### ${_t('ai_ap_idle_st')} (${d.idleSt.length})`);
        d.idleSt.forEach(s => { const x = d.stInfo.get(s.id); const open = x.all.filter(t => !(d.I(t) ? d.I(t).st.done : isTaskDone(t))).length; out.push(`- **${s.name}** – ${x.st.label}, ${_tf('ai_ap_open', { n: open })}${s.dueDate ? ', ' + _tf('ai_ap_end', { d: fd(s.dueDate) }) : ''}`); });
    }
    return out.length ? out.join('\n').replace(/^\n+/, '') : '';
}
/* opts.lists === false (Statusbericht): Die Listen «Pausiert» und «Ohne Aktivität» schreibt nicht das Modell,
   sondern die App hängt sie vollständig an (aiPeriodData.appendix) – lange Aufzählungen sind die Stelle, an
   der kleine Modelle in Endlosschleifen geraten. */
function aiPeriodData(p, opts) {
    aiPeriodData.appendix = '';
    if (p.off < 0) return aiFuturePeriodData(p);
    const lists = !opts || opts.lists !== false;
    const P0 = aiPeriod(p.kind, p.off), today = aiIso(new Date());
    const sMs = P0.s.getTime(), eMs = P0.cut.getTime();
    const sIso = aiIso(P0.s), eIso = aiIso(P0.cut), endIso = aiIso(P0.e);
    const fmtD = d => d ? String(d).slice(0, 10).split('-').reverse().join('.') : '';
    const fmtMs = ms => fmtD(aiIso(new Date(ms)));
    const lastDayIso = aiIso(new Date(eMs - 864e5));
    const endLbl = fmtD(lastDayIso);
    const tasks = (appData.tasks || []).filter(t => aiInScope(t, p.sh, p.bucket));
    const ids = new Set(tasks.map(t => t.id));
    const logs = (appData.timeLogs || []).filter(l => ids.has(l.taskId) && l.date && String(l.date).slice(0, 10) >= sIso && String(l.date).slice(0, 10) < eIso);
    const logsBy = new Map(); logs.forEach(l => { if (!logsBy.has(l.taskId)) logsBy.set(l.taskId, []); logsBy.get(l.taskId).push(l); });
    const hours = logs.reduce((a, l) => a + (parseFloat(l.hours) || 0), 0);
    const due = t => aiTaskDue(t);

    /* Je Aufgabe: Ereignisse im Zeitraum + Stand am Ende */
    const info = new Map();
    tasks.forEach(t => {
        const evs = aiEvents(t.notes);
        const acts = evs.filter(e => e.ms >= sMs && e.ms < eMs).map(e => ({ ms: e.ms, type: e.type, txt: aiClip(e.text, 110) }));
        const byDay = new Map();
        (logsBy.get(t.id) || []).forEach(l => { const d = String(l.date).slice(0, 10); if (!byDay.has(d)) byDay.set(d, { h: 0, who: new Set(), notes: [] }); const x = byDay.get(d); x.h += parseFloat(l.hours) || 0; const n = aiShortUser(l.userId); if (n) x.who.add(n); if (String(l.note || '').trim()) x.notes.push(aiClip(String(l.note).trim(), 60)); });
        byDay.forEach((x, d) => acts.push({ ms: new Date(d + 'T12:00').getTime(), type: 'log', h: x.h, who: [...x.who], note: x.notes.length > 0, txt: `${aiFmtH(x.h)} h erfasst${x.who.size ? ' (' + [...x.who].join(', ') + ')' : ''}${x.notes.length ? ': ' + x.notes.slice(0, 2).join('; ') : ''}` }));
        if (t.completedAt && t.completedAt >= sMs && t.completedAt < eMs && !acts.some(a => a.type === 'done')) acts.push({ ms: t.completedAt, type: 'done', txt: 'Aufgabe erledigt' });
        acts.sort((a, b) => a.ms - b.ms);
        /* Aufeinanderfolgende Buchungstage ohne Notiz zu einer Zeile bündeln («07.–11.12.: 9,5 h an 5 Tagen erfasst») */
        for (let i = 0; i < acts.length; i++) {
            if (acts[i].type !== 'log' || acts[i].note) continue;
            let j = i; while (j + 1 < acts.length && acts[j + 1].type === 'log' && !acts[j + 1].note) j++;
            if (j > i) { const run = acts.slice(i, j + 1), hh = run.reduce((a, x) => a + x.h, 0), who = [...new Set(run.flatMap(x => x.who))]; acts.splice(i, j - i + 1, { ms: run[0].ms, to: run[j - i].ms, type: 'log', txt: `${aiFmtH(hh)} h an ${run.length} Tagen erfasst${who.length ? ' (' + who.join(', ') + ')' : ''}` }); }
        }
        const h = (logsBy.get(t.id) || []).reduce((a, l) => a + (parseFloat(l.hours) || 0), 0);
        const st = aiTaskStateAt(t, eMs, evs);
        const a = aiActDates(t);
        const lastBefore = Math.max(0, ...evs.filter(e => e.ms < eMs).map(e => e.ms), ...(appData.timeLogs || []).filter(l => l.taskId === t.id && l.date && String(l.date).slice(0, 10) < eIso).map(l => new Date(String(l.date).slice(0, 10) + 'T12:00').getTime()));
        info.set(t.id, { acts, h, st, existed: !a.first || a.first < eMs, lastBefore, doneBefore: !!(isTaskDone(t) && t.completedAt && t.completedAt < sMs) });
    });
    const I = t => info.get(t.id);
    const withAct = tasks.filter(t => I(t).acts.length);
    const relevant = tasks.filter(t => I(t).existed && !I(t).doneBefore);
    const pausedEnd = relevant.filter(t => !I(t).st.done && (I(t).st.paused || I(t).st.viaStack));
    const idle = relevant.filter(t => !I(t).acts.length && !I(t).st.done && !pausedEnd.includes(t));
    const notYet = t => t.startDate && String(t.startDate).slice(0, 10) >= eIso;
    const overdueAt = t => !I(t).st.done && due(t) && due(t) < (P0.current ? today : eIso);

    /* Stacks im Filter */
    const stacksIn = (appData.projectStacks || []).filter(s => (!p.sh || s.stakeholderId === p.sh) && (!p.bucket || s.bucket === p.bucket));
    const stInfo = new Map();
    stacksIn.forEach(s => {
        const evs = aiEvents(s.history);
        const acts = evs.filter(e => e.ms >= sMs && e.ms < eMs).map(e => ({ ms: e.ms, type: e.type, txt: aiClip(e.text, 110) }));
        if (s.completedAt && s.completedAt >= sMs && s.completedAt < eMs && !acts.some(a => /→/.test(a.txt))) acts.push({ ms: s.completedAt, type: 'done', txt: 'Stack abgeschlossen' });
        const st = aiStackStateAt(s, eMs);
        const first = evs.length ? evs[0].ms : 0;
        const all = (appData.tasks || []).filter(t => t.projectStackId === s.id);
        stInfo.set(s.id, { acts, st, existed: !first || first < eMs || all.some(t => info.has(t.id) && info.get(t.id).existed), doneBefore: !!(s.status === 'completed' && s.completedAt && s.completedAt < sMs), all });
    });
    const stHead = s => {
        const x = stInfo.get(s.id); if (!x) return `### Stack: ${aiClip(s.name, 60)}`;
        const doneAt = x.all.filter(t => info.has(t.id) ? info.get(t.id).st.done : (isTaskDone(t) && (!t.completedAt || t.completedAt < eMs))).length;
        return `### Stack: ${aiClip(s.name, 60)} – Stand am ${endLbl}: ${x.st.label} · ${doneAt}/${x.all.length} Aufgaben erledigt${s.dueDate ? ' · Ende ' + fmtD(s.dueDate) : ''}${aiShName(s.stakeholderId) ? ' · ' + aiShName(s.stakeholderId) : ''}`;
    };

    /* Kopf */
    const filt = [p.sh ? 'Stakeholder: ' + aiShName(p.sh) : '', p.bucket ? 'Bucket: ' + p.bucket : ''].filter(Boolean).join(', ');
    const range = sIso === lastDayIso ? fmtD(sIso) : `${fmtD(sIso)} bis ${endLbl}`;
    let head = `BERICHT: ${_t('ai_r_' + p.kind)} – ${aiPeriodTitle(P0)}
Ausgewerteter Zeitraum: ${range}${P0.current ? ` (laufender Zeitraum, ausgewertet bis heute; er endet erst am ${fmtD(aiIso(new Date(P0.e.getTime() - 864e5)))} – nicht als abgeschlossen bezeichnen)` : ' (abgeschlossener Zeitraum)'}
${filt ? 'Filter: ' + filt : 'Filter: keiner'}
Beschreibe, was in diesem Zeitraum geschehen ist. «Stand am ${endLbl}» = Zustand am Ende des ausgewerteten Zeitraums, nicht der heutige Stand.${hours ? `\nIm Zeitraum erfasste Stunden: ${aiFmtH(hours)} h` : ''}`;

    /* Pausiert am Ende des Zeitraums – immer vollständig, jede Aufgabe einzeln */
    if (pausedEnd.length) {
        const many = pausedEnd.length > 8;
        const lines = pausedEnd.slice().sort((a, b) => String(a.projectName).localeCompare(String(b.projectName))).map((t, i) => {
            const x = I(t), sn = aiStackName(t.projectStackId);
            const bits = [
                'pausiert' + (x.st.since ? ' seit ' + fmtMs(x.st.since) : '') + (x.st.viaStack ? ' (über den Stack)' : ''),
                due(t) ? 'fällig ' + fmtD(due(t)) + (overdueAt(t) ? ' (überfällig)' : '') : 'ohne Termin',
                x.st.clTotal ? `Checkliste ${x.st.clDone}/${x.st.clTotal}` : '',
                x.acts.length ? 'im Zeitraum bearbeitet (siehe Aktivitäten)' : (x.lastBefore ? 'zuletzt bearbeitet ' + fmtMs(x.lastBefore) : 'nie bearbeitet'),
                many ? '' : aiShortUser(t.assigneeId)
            ].filter(Boolean).join(' · ');
            const desc = many ? '' : aiClip(aiPlain(t.description || ''), 110);
            return `${i + 1}. ${aiClip(t.projectName, many ? 50 : 70)}${sn ? ' [' + aiClip(sn, many ? 24 : 40) + ']' : ''} – ${bits}${desc ? '\n   Inhalt: ' + desc : ''}`;
        });
        if (lists) head += `\n\nPAUSIERT AM ${endLbl} (${pausedEnd.length}) – jede Aufgabe einzeln nennen, auch wenn sich Einträge ähneln:\n${lines.join('\n')}`;
        else {
            const risky = pausedEnd.filter(t => due(t) && due(t) < endIso).slice(0, 6);
            head += `\n\nPAUSIERT AM ${endLbl}: ${pausedEnd.length} Aufgaben – die App hängt die vollständige Liste selbst an den Bericht; NICHT aufzählen.${risky.length ? ' Für «Risiken» – pausiert mit Termin bis Ende des Zeitraums: ' + risky.map(t => `${aiClip(t.projectName, 50)} (fällig ${fmtD(due(t))})`).join('; ') : ''}`;
        }
    }
    const pausedSt = stacksIn.filter(s => { const x = stInfo.get(s.id); return x.existed && !x.doneBefore && x.st.paused; });
    if (pausedSt.length && lists) head += `\nPausierte Stacks: ${pausedSt.map(s => aiClip(s.name, 50)).join('; ')}`;

    /* Ohne Aktivität: offene Aufgaben und Stacks (kompakt, vollständig) */
    const lastTxt = t => I(t).lastBefore ? 'zuletzt bearbeitet ' + fmtMs(I(t).lastBefore) : 'noch nie bearbeitet';
    const mk = t => { const sn = aiStackName(t.projectStackId); return { t, line: `- ${aiClip(t.projectName, 52)}${sn ? ' [' + aiClip(sn, 24) + ']' : ''} · ` + [notYet(t) ? 'Start erst ' + fmtD(t.startDate) : '', due(t) ? 'fällig ' + fmtD(due(t)) + (overdueAt(t) ? ' (ÜBERFÄLLIG)' : '') : 'ohne Termin', lastTxt(t), aiShortUser(t.assigneeId)].filter(Boolean).join(' · '), mini: aiClip(t.projectName, 40) + ' (' + [notYet(t) ? 'Start ' + aiMiniDate(t.startDate) : '', due(t) ? 'fällig ' + aiMiniDate(due(t)) + (overdueAt(t) ? '!' : '') : 'o. Termin'].filter(Boolean).join(', ') + ')' }; };
    const idleSorted = idle.slice().sort((a, b) => (notYet(a) - notYet(b)) || (overdueAt(b) - overdueAt(a)) || (due(a) || '9999').localeCompare(due(b) || '9999'));
    const stWorked = s => stInfo.get(s.id).acts.length || stInfo.get(s.id).all.some(t => info.has(t.id) && info.get(t.id).acts.length);
    const idleSt = stacksIn.filter(s => { const x = stInfo.get(s.id); return x.existed && !x.doneBefore && !x.st.done && !x.st.paused && !stWorked(s); });
    const stMk = s => { const x = stInfo.get(s.id); const open = x.all.filter(t => !(info.has(t.id) ? info.get(t.id).st.done : isTaskDone(t))).length; return { t: { projectStackId: '' }, line: `- ${aiClip(s.name, 60)} (${x.st.label}, ${open} offene Aufgaben${s.dueDate ? ', Ende ' + fmtD(s.dueDate) : ''})`, mini: aiClip(s.name, 40) }; };
    const tailSecs = [
        ['Offene Aufgaben ohne Aktivität im Zeitraum', idleSorted.filter(t => !notYet(t)).map(mk)],
        ['Erst nach dem Zeitraum startend (auch weit in der Zukunft)', idleSorted.filter(notYet).map(mk)],
        ['Offene Stacks ohne Aktivität im Zeitraum', idleSt.map(stMk)],
    ];
    const tailFull = aiTailRender(tailSecs, 1e9);

    /* Ausblick im laufenden Zeitraum: nach heute bis Periodenende fällig */
    let outlook = '';
    if (P0.current) {
        const up = tasks.filter(t => !isTaskDone(t) && !aiIsPaused(t) && due(t) >= eIso && due(t) < endIso).sort((a, b) => due(a).localeCompare(due(b)));
        if (up.length) outlook = `\n\nAUSBLICK – nach heute bis ${fmtD(aiIso(new Date(P0.e.getTime() - 864e5)))} noch fällig (${up.length}):\n` + up.slice(0, 12).map(t => `- ${aiClip(t.projectName, 52)}${aiStackName(t.projectStackId) ? ' [' + aiClip(aiStackName(t.projectStackId), 24) + ']' : ''} · fällig ${fmtD(due(t))}`).join('\n') + (up.length > 12 ? `\n- … und ${up.length - 12} weitere` : '');
    }

    /* Aktivitäten nach Stack gruppiert; aktivste Stacks zuerst */
    const groups = new Map();
    withAct.forEach(t => { const k = t.projectStackId || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); });
    stacksIn.forEach(s => { if (stInfo.get(s.id).acts.length && !groups.has(s.id)) groups.set(s.id, []); });
    const gScore = k => (groups.get(k) || []).reduce((a, t) => a + I(t).acts.length + I(t).h, 0) + (k && stInfo.has(k) ? stInfo.get(k).acts.length : 0);
    const order = [...groups.keys()].sort((a, b) => (a === '') - (b === '') || gScore(b) - gScore(a));
    const RANK = { done: 1, status: 2, pause: 3, resume: 3, ms: 4, cp: 5, log: 6, note: 7, date: 8, prio: 9 };
    const pick = (acts, cap) => {
        if (acts.length <= cap) return { list: acts, more: 0 };
        const keep = acts.map((a, i) => ({ a, i })).sort((x, y) => (RANK[x.a.type] || 9) - (RANK[y.a.type] || 9) || x.i - y.i).slice(0, cap).sort((x, y) => x.i - y.i).map(x => x.a);
        return { list: keep, more: acts.length - cap };
    };
    const dl = ms => { const d = new Date(ms); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`; };
    const taskBlock = (t, cap, withDesc) => {
        const x = I(t), st = x.st;
        const stateBits = [st.done ? 'erledigt' : st.status + (st.paused ? ' (pausiert)' : st.viaStack ? ' (Stack pausiert)' : ''), st.clTotal ? `Checkliste ${st.clDone}/${st.clTotal}` : '', !st.done && due(t) ? 'fällig ' + fmtD(due(t)) + (overdueAt(t) ? ' (überfällig)' : '') : ''].filter(Boolean).join(' · ');
        const who = aiUserName(t.assigneeId);
        const { list, more } = pick(x.acts, cap);
        let b = `#### Aufgabe: ${aiClip(t.projectName, 70)}${who ? ' (' + who + ')' : ''}${x.h ? ' – ' + aiFmtH(x.h) + ' h im Zeitraum' : ''}\n` + list.map(a => `- ${a.to ? dl(a.ms).slice(0, 3) + '–' + dl(a.to) : dl(a.ms)}: ${a.txt}`).join('\n') + (more ? `\n- … und ${more} weitere Einträge` : '') + `\n- Stand am ${endLbl}: ${stateBits}`;
        if (withDesc) { const desc = aiClip(aiPlain(t.description || ''), 100); if (desc) b += `\n- Inhalt: ${desc}`; }
        return b;
    };
    const total = aiBudget('report');
    const pre = head.length + outlook.length + 200;
    const tailMin = lists ? Math.min(tailFull.length, Math.round(total * 0.4)) : 0;
    /* Kurzzeile, wenn der Platz für den vollen Block nicht reicht – die Aufgabe bleibt einzeln genannt */
    const taskMini = t => {
        const x = I(t), top = pick(x.acts, 1).list[0];
        return `- **${aiClip(t.projectName, 50)}**: ${x.acts.length} Einträge${x.h ? ', ' + aiFmtH(x.h) + ' h' : ''}${top ? ' – u. a. ' + dl(top.ms) + ' ' + aiClip(top.txt, 50) : ''} · Stand: ${x.st.done ? 'erledigt' : aiClip(x.st.status, 20) + (x.st.paused ? ' (pausiert)' : '')}`;
    };
    /* Platzverteilung: jede Aufgabe mit Aktivität erhält mindestens ihre Kurzzeile; danach werden so viele
       wie möglich (in Reihenfolge der Wichtigkeit) zu ausführlichen Blöcken ausgebaut. Reicht selbst das nicht,
       werden die Aufgaben je Stack knapp aufgezählt – genannt bleibt jede, solange irgend möglich. */
    const room = total - pre - tailMin;
    const G = order.map(k => {
        const s = k ? stacksIn.find(x => x.id === k) || (appData.projectStacks || []).find(x => x.id === k) : null;
        const sx = s && stInfo.get(s.id);
        const tl = (groups.get(k) || []).slice().sort((a, b) => I(b).acts.length + I(b).h - I(a).acts.length - I(a).h);
        return { s, sx, tl, hdr: cap => (s ? stHead(s) : '### Ohne Stack') + (sx && sx.acts.length ? '\nStack-Ereignisse: ' + pick(sx.acts, cap + 1).list.map(a => `${dl(a.ms)} ${a.txt}`).join('; ') : '') };
    });
    let actTxt = '', cutT = 0;
    const base = G.reduce((a, g) => a + g.hdr(1).length + 2 + g.tl.reduce((b, t) => b + taskMini(t).length + 1, 0), 0);
    if (base <= room) {
        let best = null;
        for (const [cap, withDesc] of [[10, true], [6, true], [4, false], [2, false], [1, false]]) {
            let extra = room - G.reduce((a, g) => a + g.hdr(cap).length + 2 + g.tl.reduce((b, t) => b + taskMini(t).length + 1, 0), 0);
            if (extra < 0) continue;
            const full = new Map();
            G.forEach(g => g.tl.forEach(t => { const f = taskBlock(t, cap, withDesc), d = f.length - taskMini(t).length; if (d <= extra) { full.set(t.id, f); extra -= d; } }));
            if (!best || full.size > best.full.size) best = { cap, full };
            if (full.size === withAct.length) break;
        }
        best = best || { cap: 1, full: new Map() };
        actTxt = G.map(g => [g.hdr(best.cap), ...g.tl.map(t => best.full.get(t.id) || taskMini(t))].join('\n')).join('\n\n');
    } else {
        /* Notfall: je Stack eine Aufzählung «A (3 Einträge, 5 h, erledigt); B …», anteilig gekürzt */
        const N = G.reduce((a, g) => a + g.tl.length, 0) || 1, avail = room - G.length * 60;
        actTxt = G.map(g => {
            const hdr = g.s ? `### Stack: ${aiClip(g.s.name, 50)}` : '### Ohne Stack';
            const items = g.tl.map(t => `${aiClip(t.projectName, 36)}${I(t).st.done ? ' (erledigt)' : I(t).st.paused ? ' (pausiert)' : ''}`);
            const can = Math.max(50, Math.floor(avail * g.tl.length / N));
            let n = items.length;
            while (n > 1 && items.slice(0, n).join('; ').length + 22 > can) n--;
            cutT += items.length - n;
            return hdr + '\n- ' + items.slice(0, n).join('; ') + (n < items.length ? ` … und ${items.length - n} weitere` : '');
        }).join('\n\n');
    }
    const actHead = withAct.length || stacksIn.some(s => stInfo.get(s.id).acts.length)
        ? `AKTIVITÄTEN IM ZEITRAUM – jede Aufgabe einzeln vorstellen (was geschah, mit Datum; Stand am ${endLbl}):`
        : `AKTIVITÄTEN IM ZEITRAUM: keine – im Zeitraum wurde nichts bearbeitet, keine Zeit erfasst und nichts erledigt.`;
    if (!lists) {
        aiPeriodData.appendix = aiPeriodAppendix({ pausedEnd, pausedSt, idleSorted, idleSt, notYet, overdueAt, I, stInfo, endIso: eIso });
        const nIdle = idle.length + idleSt.length, over = idleSorted.filter(overdueAt).slice(0, 6);
        const note = nIdle ? `\n\nOHNE AKTIVITÄT IM ZEITRAUM: ${idle.length} Aufgaben, ${idleSt.length} Stacks – die App hängt die vollständige Liste selbst an den Bericht; NICHT aufzählen.${over.length ? ' Für «Risiken» – überfällig darunter: ' + over.map(t => `${aiClip(t.projectName, 50)} (fällig ${fmtD(due(t))})`).join('; ') : ''}` : '';
        return `${head}\n\n${actHead}${actTxt ? '\n' + actTxt : ''}${cutT ? `\n(${cutT} weitere Aufgaben mit Aktivität aus Platzgründen nur gezählt)` : ''}${note}${outlook}`;
    }
    const tail = aiTailRender(tailSecs, total - pre - actTxt.length);
    return `${head}\n\n${actHead}${actTxt ? '\n' + actTxt : ''}${cutT ? `\n(${cutT} weitere Aufgaben mit Aktivität aus Platzgründen nur gezählt)` : ''}${tail ? `\n\nOHNE AKTIVITÄT IM ZEITRAUM (offen, nicht pausiert) – jede einzeln nennen:\n${tail}` : ''}${outlook}`;
}
/* Vorschau auf einen kommenden Zeitraum: was ist geplant, wer ist wie ausgelastet */
function aiFuturePeriodData(p) {
    const P = aiPeriod(p.kind, p.off), sIso = aiIso(P.s), eIso = aiIso(P.e), today = aiIso(new Date());
    const fmtD = d => d ? d.split('-').reverse().join('.') : '';
    const all = (appData.tasks || []).filter(t => aiInScope(t, p.sh, p.bucket) && !isTaskDone(t));
    const pausedF = all.filter(aiIsPaused), tasks = all.filter(t => !aiIsPaused(t));   /* inkl. Aufgaben pausierter Stacks */
    const inP = iso => iso && iso >= sIso && iso < eIso;
    const due = t => aiTaskDue(t), st = t => t.startDate ? String(t.startDate).slice(0, 10) : '';
    const clIn = t => (t.checklist || []).filter(c => !c.done && inP(c.startDate ? String(c.startDate).slice(0, 10) : ''));
    const dueIn = tasks.filter(t => inP(due(t))).sort((a, b) => due(a).localeCompare(due(b)));
    const startIn = tasks.filter(t => inP(st(t)) && !dueIn.includes(t)).sort((a, b) => st(a).localeCompare(st(b)));
    const running = tasks.filter(t => !dueIn.includes(t) && !startIn.includes(t) && ((st(t) && st(t) < sIso && due(t) >= eIso) || clIn(t).length));
    const overdueNow = tasks.filter(t => due(t) && due(t) < today);
    const lastTxt = t => { const l = aiActDates(t).last; return l ? 'zuletzt bearbeitet ' + fmtD(aiIso(new Date(l))) : 'noch nie bearbeitet'; };
    /* Jede offene Aufgabe kommt vor: was nicht im Zeitraum liegt, wird kompakt eingeordnet */
    const rest = tasks.filter(t => !dueIn.includes(t) && !startIn.includes(t) && !running.includes(t));
    const beforeF = rest.filter(t => due(t) && due(t) < sIso).sort((a, b) => due(a).localeCompare(due(b)));
    const laterF = rest.filter(t => !beforeF.includes(t) && ((due(t) && due(t) >= eIso) || (st(t) && st(t) >= eIso))).sort((a, b) => (st(a) || due(a)).localeCompare(st(b) || due(b)));
    const noDateF = rest.filter(t => !due(t) && !st(t));
    const otherF = rest.filter(t => !beforeF.includes(t) && !laterF.includes(t) && !noDateF.includes(t));
    const staleTag = t => (Date.now() - (aiActDates(t).last || 0)) > 14 * 864e5 ? (aiActDates(t).last ? '>14 Tage unbearbeitet' : 'nie bearbeitet') : '';
    const compactF = (t, extra) => { const sn = aiStackName(t.projectStackId); return `- ${aiClip(t.projectName, 48)}${sn ? ' [' + aiClip(sn, 22) + ']' : ''} · ` + [extra, st(t) ? 'Start ' + st(t) : '', due(t) ? 'fällig ' + due(t) + (due(t) < today ? ' (überfällig)' : '') : 'ohne Termin', staleTag(t), aiShortUser(t.assigneeId)].filter(Boolean).join(' · '); };
    const stacksF = (appData.projectStacks || []).filter(x => x.status !== 'completed' && (!p.sh || x.stakeholderId === p.sh) && (!p.bucket || x.bucket === p.bucket));
    const pausedStacksF = stacksF.filter(x => x.status === 'paused');
    const stStateF = x => x.status === 'paused' ? 'PAUSIERT' : (x.startDate && String(x.startDate).slice(0, 10) >= eIso) ? 'geplant, Start erst ' + String(x.startDate).slice(0, 10) : (x.dueDate && String(x.dueDate).slice(0, 10) < sIso) ? 'Ende vor dem Zeitraum (' + String(x.dueDate).slice(0, 10) + ')' : 'läuft';
    const stLineF = x => { const ts = (appData.tasks || []).filter(t => t.projectStackId === x.id); return `- ${aiClip(x.name, 60)} (${stStateF(x)}, ${ts.filter(isTaskDone).length}/${ts.length} Aufgaben erledigt${x.dueDate ? ', Ende ' + String(x.dueDate).slice(0, 10) : ''}${aiShName(x.stakeholderId) ? ', ' + aiShName(x.stakeholderId) : ''})`; };
    /* Kapazität & Auslastung je Person (Arbeitstage, Soll, Abwesenheiten, verteilter Restaufwand) */
    const horizon = Math.min(420, Math.ceil((P.e - new Date(today + 'T00:00')) / 864e5) + 1);
    const people = [...new Set([...dueIn, ...startIn, ...running].map(t => t.assigneeId || appData.settings.currentUserId || '').filter(Boolean))];
    if (!people.length && appData.settings.currentUserId) people.push(appData.settings.currentUserId);
    const capLines = people.map(u => {
        const C = aiCapacity(u, horizon); const win = C.days.filter(d => d.iso >= sIso && d.iso < eIso);
        const cap = win.reduce((a, d) => a + d.cap, 0), load = win.reduce((a, d) => a + d.load, 0);
        const absH = (appData.absences || []).filter(a => inP(a.date) && (a.userId ? a.userId === u : u === appData.settings.currentUserId)).reduce((a, x) => a + (parseFloat(x.hours) || 0), 0);
        return { u, cap, load, absH, pct: cap ? Math.round(load / cap * 100) : 0 };
    });
    /* Meilensteine im Zeitraum */
    const msLines = (appData.projectStacks || []).filter(s => s.status !== 'completed').flatMap(s => (s.checklist || []).filter(c => !c.done && inP(c.startDate ? String(c.startDate).slice(0, 10) : '')).map(c => ({ s, c })))
        .filter(x => !p.sh && !p.bucket || ((!p.sh || x.s.stakeholderId === p.sh) && (!p.bucket || x.s.bucket === p.bucket)))
        .sort((a, b) => String(a.c.startDate).localeCompare(String(b.c.startDate)));
    const planned = [...dueIn, ...startIn, ...running].reduce((a, t) => {
        const spent = (appData.timeLogs || []).filter(l => l.taskId === t.id).reduce((x, l) => x + (parseFloat(l.hours) || 0), 0) || parseFloat(t.spentTime) || 0;
        return a + Math.max(0, (parseFloat(t.estimatedTime) || 0) - spent);
    }, 0);
    const noEst = [...dueIn, ...startIn].filter(t => !(parseFloat(t.estimatedTime) > 0)).length;
    const filt = [p.sh ? 'Stakeholder: ' + aiShName(p.sh) : '', p.bucket ? 'Bucket: ' + p.bucket : ''].filter(Boolean).join(', ');
    const head = `Vorschau: ${_t('ai_r_' + p.kind)} – ${P.label.replace(' · ' + _t('ai_future'), '')} (${fmtD(sIso)} bis ${fmtD(aiIso(new Date(P.e.getTime() - 864e5)))}), liegt in der Zukunft
${filt ? 'Filter: ' + filt : 'Filter: keiner (alle Aufgaben)'}
Zur Orientierung (nicht als Zahlenliste wiedergeben): ${dueIn.length} Aufgaben fällig · ${startIn.length} starten · ${running.length} laufen weiter · ${msLines.length} Meilensteine · geplanter Restaufwand ${aiFmtH(planned)} h${noEst ? ` · ${noEst} fällige/startende Aufgaben ohne Aufwandsschätzung` : ''}${overdueNow.length ? ` · ${overdueNow.length} Aufgaben sind heute schon überfällig (belasten die Zeit davor)` : ''}
Kapazität im Zeitraum:\n${capLines.map(c => `- ${aiUserName(c.u) || '—'}: ${aiFmtH(c.cap)} h verfügbar${c.absH ? ` (nach ${aiFmtH(c.absH)} h Abwesenheit)` : ''}, davon ${aiFmtH(c.load)} h mit Aufgaben verplant (${c.pct} %)${c.pct > 100 ? ' – ÜBERLASTET' : c.pct > 85 ? ' – knapp' : ''}`).join('\n') || '(keine)'}
${msLines.length ? 'Meilensteine im Zeitraum:\n' + msLines.slice(0, 15).map(x => `- ${String(x.c.startDate).slice(0, 10)}: ${aiClip(x.c.title, 60)} [${aiClip(x.s.name, 40)}]`).join('\n') : ''}`
        + `\nWeitere offene Aufgaben außerhalb des Zeitraums: ${pausedF.length} pausiert · ${beforeF.length} schon vorher fällig · ${laterF.length} später geplant · ${noDateF.length} ohne Termin${otherF.length ? ' · ' + otherF.length + ' sonstige' : ''} (vollständige Liste am Ende)`
        + (pausedF.length ? '\n' + aiPausedBlock(pausedF, { warnBefore: eIso }) : '')
        + `\nOffene Stacks (${stacksF.length}; davon ${pausedStacksF.length} pausiert) – vollständige Liste:\n` + (stacksF.slice(0, 40).map(stLineF).join('\n') || '(keine)') + (stacksF.length > 40 ? `\n- … und ${stacksF.length - 40} weitere` : '');
    const groups = new Map();
    const add = (t, k) => { const g = t.projectStackId || ''; if (!groups.has(g)) groups.set(g, { due: [], start: [], run: [] }); groups.get(g)[k].push(t); };
    dueIn.forEach(t => add(t, 'due')); startIn.forEach(t => add(t, 'start')); running.forEach(t => add(t, 'run'));
    /* Restliste reservieren, damit Pausiertes und weit in der Zukunft Liegendes nie wegfällt */
    const total = aiBudget('report');
    const mkF = (t, extra, tag) => ({ t, line: compactF(t, extra), mini: aiClip(t.projectName, 40) + ' (' + [tag || '', st(t) ? 'Start ' + aiMiniDate(st(t)) : '', due(t) ? 'fällig ' + aiMiniDate(due(t)) : 'o. Termin'].filter(Boolean).join(', ') + ')' });
    const tailSecs = [
        /* Pausiertes steht vollständig im eigenen Abschnitt im Kopf */
        ['Später geplant (nach dem Zeitraum, auch weit in der Zukunft)', laterF.map(t => mkF(t, ''))],
        ['Offen ohne Termin', noDateF.map(t => mkF(t, ''))],
        ['Schon vor dem Zeitraum fällig, noch offen', beforeF.map(t => mkF(t, ''))],
        ['Sonstige offene', otherF.map(t => mkF(t, ''))],
    ].filter(x => x[1].length);
    const tailLen = tailSecs.reduce((a, x) => a + x[0].length + 6 + x[1].reduce((b, l) => b + l.line.length + 1, 0), 0);
    let out = '';
    /* Passt die Restliste nicht vollständig, Details oben schrittweise kürzen (nie die Aufzählung) */
    for (const fac of [1, 0.6, 0.3, 0]) {
            const budget = Math.max(0, (total - head.length - Math.min(tailLen + 100, Math.round(total * 0.6)) - 300) * fac); let used = 0, cut = 0;
        const blocks = [], shownF = new Set();
        const detail = t => {
            const cl = clIn(t); const base = aiTaskDetail(t, P, new Map(), 'open');
            return cl.length ? base + '\n  Geplant im Zeitraum: ' + cl.slice(0, 4).map(c => `${aiClip(c.title, 45)} (${String(c.startDate).slice(0, 10)})`).join('; ') : base;
        };
        [...groups.entries()].sort((a, b) => (b[1].due.length * 2 + b[1].start.length) - (a[1].due.length * 2 + a[1].start.length)).forEach(([k, g]) => {
            const s = k ? (appData.projectStacks || []).find(x => x.id === k) || {} : null;
            const hdr = s ? `### Stack: ${aiClip(s.name, 60)} (` + [s.dueDate ? 'Ende ' + String(s.dueDate).slice(0, 10) : '', aiShName(s.stakeholderId) ? 'Stakeholder ' + aiShName(s.stakeholderId) : '',
                (s.checklist || []).length ? `Meilensteine ${(s.checklist || []).filter(c => c.done).length}/${(s.checklist || []).length}` : ''].filter(Boolean).join(', ') + ')' : '### Ohne Stack';
            const parts = [hdr];
            const sec = (label, arr) => { if (!arr.length) return; parts.push(label + ':'); arr.forEach(t => parts.push(detail(t))); };
            sec('Fällig im Zeitraum', g.due); sec('Start im Zeitraum', g.start); sec('Läuft weiter', g.run);
            let block = parts.join('\n'), rendered = g.due.concat(g.start, g.run);
            if (used + block.length > budget) { rendered = g.due.concat(g.start).slice(0, 6); block = [hdr, ...rendered.map(t => aiShortLine(t, 'fällig ' + (due(t) || '–')))].join('\n'); if (used + block.length > budget) { cut++; return; } }
            rendered.forEach(t => shownF.add(t.id));
            blocks.push(block); used += block.length + 1;
        });
        /* Was im Zeitraum liegt, aber keinen Platz fand, kommt zuerst in die kompakte Restliste */
        const inRest = [...dueIn, ...startIn, ...running].filter(t => !shownF.has(t.id));
        const secs = tailSecs.slice();
        if (inRest.length) secs.unshift(['Im Zeitraum fällig, startend oder laufend (kompakt)', inRest.map(t => mkF(t, dueIn.includes(t) ? 'FÄLLIG IM ZEITRAUM' : startIn.includes(t) ? 'START IM ZEITRAUM' : 'läuft'))]);
        const tail = aiTailRender(secs, total - head.length - used - 200);
    out = head + '\n\n' + (blocks.join('\n\n') || '(für diesen Zeitraum ist noch nichts geplant)') + (cut ? `\n\n(${cut} weitere Stacks aus Platzgründen ohne Details – siehe Stack-Liste oben)` : '') + (tail ? '\n\n' + tail : '');
            if (!aiTailRender.truncated || fac === 0) break;
    }
    return out;
}
function aiTaskData(id) {
    const tk = (appData.tasks || []).find(x => x.id === id); if (!tk) return '';
    const st = (appData.statuses || []).find(x => x.id === tk.status);
    const cl = tk.checklist || [];
    const fmtCl = c => `${c.done ? '[x]' : '[ ]'} ${aiClip(c.title, 80)}${c.startDate ? ' (' + String(c.startDate).slice(0, 10) + ')' : ''}${c.assigneeId ? ' – ' + aiUserName(c.assigneeId) : ''}`;
    const hist = String(tk.notes || '').trim().split('\n').slice(-12).join('\n');
    const logs = (appData.timeLogs || []).filter(l => l.taskId === id);
    const hours = logs.reduce((a, l) => a + (parseFloat(l.hours) || 0), 0);
    return `Aufgabe: ${tk.projectName}
Status: ${isTaskDone(tk) ? 'erledigt' : (st ? statusTitle(st) : '-')}${tk.isPaused ? ' (pausiert)' : ''}${isTaskDone(tk) && tk.completedAt ? ', erledigt am ' + aiIso(new Date(tk.completedAt)) : ''}
${aiStackName(tk.projectStackId) ? 'Stack: ' + aiStackName(tk.projectStackId) + '\n' : ''}${aiUserName(tk.assigneeId) ? 'Zuständig: ' + aiUserName(tk.assigneeId) + '\n' : ''}${aiShName(tk.stakeholderId) ? 'Stakeholder: ' + aiShName(tk.stakeholderId) + '\n' : ''}${tk.startDate ? 'Start: ' + String(tk.startDate).slice(0, 10) + '\n' : ''}${tk.dueDate ? 'Fällig: ' + aiTaskDue(tk) + (!isTaskDone(tk) && aiTaskDue(tk) < aiIso(new Date()) ? ' (ÜBERFÄLLIG)' : '') + '\n' : ''}Priorität: ${{ high: 'hoch', low: 'niedrig' }[tk.priority] || 'mittel'}
${tk.estimatedTime || hours ? `Aufwand: geplant ${tk.estimatedTime || '-'} h, erfasst ${Math.round((hours || parseFloat(tk.spentTime) || 0) * 10) / 10} h\n` : ''}${cl.length ? `Checkliste (${cl.filter(c => c.done).length}/${cl.length} erledigt):\n${cl.slice(0, 30).map(fmtCl).join('\n')}\n` : ''}${aiPlain(tk.description) ? 'Beschreibung: ' + aiClip(aiPlain(tk.description), 900) + '\n' : ''}${hist ? 'Verlauf (neueste zuletzt):\n' + aiClip(hist, 1200) : ''}`;
}
function aiReportScope() {
    const r = _aiReport;
    if (r.kind === 'stack') return aiStackName(r.id);
    if (r.kind === 'task') return ((appData.tasks || []).find(x => x.id === r.id) || {}).projectName || '';
    const P = aiPeriod(r.p.kind, r.p.off);
    return [_t('ai_r_' + r.p.kind), aiPeriodTitle(P), r.p.sh ? aiShName(r.p.sh) : '', r.p.bucket || ''].filter(Boolean).join(' · ');
}
function aiReportSystem(mode, kind, scope, future, current) {
    const base = `Du schreibst für die Projektmanagement-App ProMan. ${aiToday()}
Nutze ausschliesslich die Daten unten, erfinde nichts. Übernimm Zahlen exakt aus den Daten. Daten im Format TT.MM.JJJJ. Schreibe auf ${aiLangName()}. ${aiAddrRule()}${current ? `
Der Berichtszeitraum läuft noch: Werte nur bis heute aus und nenne den Zeitraum als «vom … bis heute». Beschreibe nichts nach heute als geschehen und bezeichne den Zeitraum nie als abgeschlossen. Was danach noch fällig wird, gehört höchstens in einen Ausblick.` : ''}`;
    const what = kind === 'task' ? 'zur Aufgabe' : kind === 'stack' ? 'zum Projekt' : 'zum Berichtszeitraum';
    const perRule = kind === 'period' && !future ? ' Berichte über das, was im Zeitraum geschehen ist (nicht über den heutigen Stand), und nenne die betroffenen Aufgaben beim Namen statt Kennzahlen.' : '';
    if (mode === 'mail') return base + `
Formuliere eine kurze, freundliche E-Mail an die Projektbeteiligten ${what} «${scope}». ${aiAddrRule()}${perRule}${future ? ' Der Zeitraum liegt in der Zukunft: kündige an, was geplant ist und was vorbereitet werden muss.' : ''}
Erste Zeile: «Betreff: …». Danach Anrede, 3–7 kurze Sätze oder Stichpunkte (Erreichtes, nächste Schritte, Termine, ggf. Risiken), Gruss ohne Namen.`;
    if (mode === 'short') return base + `
Fasse ${what} «${scope}» in höchstens 3 Sätzen zusammen.${perRule} Inhalt: ${future ? 'was ansteht, wie die Auslastung ist, grösstes Risiko' : 'Fortschritt, wichtigster nächster Schritt, grösstes Risiko (falls vorhanden)'}.`;
    if (kind === 'period' && future) return base + `
Der Berichtszeitraum liegt in der ZUKUNFT – schreibe eine Vorschau (was geplant ist, worauf zu achten ist), keinen Rückblick. In Markdown:
## Überblick – 2–3 Sätze in eigenen Worten: was ansteht (wichtigste Aufgaben beim Namen) und wie die Auslastung aussieht. Keine Aufzählung von Kennzahlen.
## Kapazität – pro Person verfügbare und verplante Stunden; Überlastung oder Engpässe klar benennen.
Danach pro Stack aus den Daten ein Abschnitt «### Stackname»; darin jede betroffene Aufgabe als eigener Stichpunkt «**Aufgabenname** – was im Zeitraum ansteht (fällig, Start, geplante Punkte) mit Datum und Zuständigen». Aufgaben nicht zu Zahlen zusammenfassen.
## Pausiert – jede Aufgabe aus «PAUSIERTE AUFGABEN» einzeln (gleiche Anzahl wie dort, ähnliche nicht zusammenfassen) sowie pausierte Stacks; besonders solche mit Termin im oder vor dem Zeitraum, mit Hinweis, ob sie fortgesetzt werden müssen. Weglassen, wenn keine.
## Später geplant & ohne Termin – alle Aufgaben und Stacks aus der Restliste und Stack-Liste, die nach dem Zeitraum liegen (auch weit in der Zukunft), schon vorher fällig sind oder keinen Termin haben: vollständig als knappe Aufzählung mit Datum; lange nicht Bearbeitetes markieren. Weglassen, wenn keine.
## Risiken & Vorbereitung – z. B. Überlastung, Aufgaben ohne Aufwandsschätzung, heute schon Überfälliges, Häufung von Terminen; konkrete Hinweise, was vorher erledigt oder früher gestartet werden sollte.
Lass leere Punkte weg. Erfinde keine Termine.`;
    if (kind === 'period') return base + `
Erstelle einen Rückblick ${what}: Beschreibe, was IN DIESEM ZEITRAUM geschehen ist – nicht den heutigen Stand. Stelle die betroffenen Aufgaben und Stacks einzeln beim Namen vor; fasse sie nicht zu Zahlen zusammen. In Markdown:
## Überblick – 2–3 Sätze in eigenen Worten: was im Zeitraum erreicht oder bewegt wurde, mit den wichtigsten Aufgaben beim Namen. Keine Aufzählung von Kennzahlen, keine Zählungen mit 0. Gab es keine Aktivität, sag das in einem Satz.
## Aktivitäten – für jeden Stack aus «AKTIVITÄTEN IM ZEITRAUM» ein Abschnitt «### Stackname» (Reihenfolge wie in den Daten). Darin jede Aufgabe als eigener Stichpunkt: «**Aufgabenname** (Zuständige) – was im Zeitraum konkret geschah, mit Datum (Statuswechsel, erledigte Checklistenpunkte, erfasste Stunden und deren Notizen, Abschluss); Stand am Ende des Zeitraums; falls offen: nächster Schritt». Weglassen, wenn keine Aktivität.
## Ausblick – nur wenn «AUSBLICK» in den Daten steht: was bis zum Ende des Zeitraums noch fällig wird.
## Risiken – Überfälliges, lange Liegengebliebenes, Pausen mit nahem Termin; weglassen, wenn keine.
Schreibe KEINE Abschnitte zu pausierten Aufgaben oder Aufgaben ohne Aktivität und zähle sie nicht auf – diese vollständigen Listen setzt die App selbst unter den Bericht. Erwähne sie höchstens unter «Risiken», wenn ein Termin gefährdet ist.
Nur Ereignisse aus den Daten mit Datum im Zeitraum als geschehen beschreiben. Nenne jede Aufgabe genau einmal; wiederhole keine Zeile. Lass leere Punkte weg.`;
    return base + `
Erstelle einen sachlichen Statusbericht ${what} in Markdown mit diesen Abschnitten (als «## Überschrift»):
## Stand – 1–2 Sätze mit Fortschritt (z. B. «7 von 12 erledigt») und Terminlage.
## Erledigt – Stichpunkte (nur wenn vorhanden).
## Offen & nächste Schritte – Stichpunkte mit Fälligkeit und Zuständigen.
## Pausiert & liegen geblieben – pausierte Aufgaben sowie offene Aufgaben, die seit über 14 Tagen nicht bearbeitet wurden (mit «zuletzt bearbeitet»); weglassen, wenn keine.
## Risiken – überfällige Punkte, Pausen oder Stillstand, die Termine gefährden; weglassen, wenn keine.`;
}

/* Einstiege */
async function aiStackReport(stackId, mode, back) {
    const id = stackId || (document.getElementById('s_id') || {}).value;
    if (!id) { showToast(_t('ai_need_saved'), 'warning'); return; }
    if (!(await aiReady())) return;
    aiSetBack(back);
    _aiReport = Object.assign(_aiReport, { kind: 'stack', id, mode: mode || 'status', text: '' });
    aiOpen(_tf('ai_report_stack', { n: aiStackName(id) }), '', '');
    aiReportRun();
}
async function aiTaskReport(taskId, mode, back) {
    const id = taskId || (document.getElementById('taskId') || {}).value;
    if (!id) { showToast(_t('ai_need_saved_task'), 'warning'); return; }
    if (!(await aiReady())) return;
    aiSetBack(back);
    _aiReport = Object.assign(_aiReport, { kind: 'task', id, mode: mode || 'status', text: '' });
    aiOpen(_tf('ai_report_task', { n: aiClip(((appData.tasks || []).find(x => x.id === id) || {}).projectName || '', 50) }), '', '');
    aiReportRun();
}
async function aiPeriodReport(kind, back) {
    if (!(await aiReady())) return;
    aiSetBack(back);
    const keep = _aiReport.kind === 'period' ? _aiReport.p : {};
    _aiReport = Object.assign(_aiReport, { kind: 'period', id: '', mode: 'status', text: '', p: { kind: aiPerKind(kind), off: 0, sh: keep.sh || '', bucket: keep.bucket || '' } });
    aiOpen(_t('ai_r_' + _aiReport.p.kind), '', '');
    aiReportRun();
}
/* Auswahllisten (vom Start aus) */
function aiPickList(rows, filterPh) {
    return `${filterPh ? `<div class="ai-pick-filter"><i class="fas fa-search"></i><input type="search" id="aiPickQ" placeholder="${escapeHtml(filterPh)}" oninput="aiPickFilter(this.value)"></div>` : ''}<div class="ai-stack-list" id="aiPickList">${rows}</div>`;
}
function aiPickFilter(q) { q = q.trim().toLowerCase(); document.querySelectorAll('#aiPickList .ai-ref').forEach(b => { b.hidden = q && !b.dataset.q.includes(q); }); }
function aiPickStack(back) {
    aiSetBack(back);
    const rows = (appData.projectStacks || []).map(s => {
        const ts = (appData.tasks || []).filter(t => t.projectStackId === s.id);
        return `<button type="button" class="ai-ref" data-q="${escapeHtml(String(s.name || '').toLowerCase())}" onclick="aiStackReport('${s.id}', 'status', 'pickStack')"><i class="fas fa-layer-group"></i><span class="ai-ref-t">${escapeHtml(s.name || '')}</span><span class="ai-ref-d">${escapeHtml(_tf('ai_open_of', { o: ts.filter(t => !isTaskDone(t)).length, n: ts.length }))}</span><i class="fas fa-arrow-right ai-ref-go"></i></button>`;
    }).join('');
    aiOpen(_t('ai_a_stack'), aiPickList(rows, (appData.projectStacks || []).length > 8 ? _t('ai_pick_stack_ph') : ''), aiBackBtn());
    setTimeout(() => document.getElementById('aiPickQ')?.focus(), 60);
}
function aiPickTask(back) {
    aiSetBack(back);
    const list = (appData.tasks || []).slice().sort((a, b) => (isTaskDone(a) - isTaskDone(b)) || String(aiTaskDue(a) || '9').localeCompare(String(aiTaskDue(b) || '9')));
    const rows = list.map(tk => {
        const due = aiTaskDue(tk), over = !isTaskDone(tk) && due && due < aiIso(new Date());
        return `<button type="button" class="ai-ref" data-q="${escapeHtml((String(tk.projectName || '') + ' ' + aiStackName(tk.projectStackId)).toLowerCase())}" onclick="aiTaskReport('${tk.id}', 'status', 'pickTask')"><i class="fas ${isTaskDone(tk) ? 'fa-circle-check' : 'fa-file-lines'}"></i><span class="ai-ref-t">${escapeHtml(tk.projectName || '')}${aiStackName(tk.projectStackId) ? `<small> · ${escapeHtml(aiStackName(tk.projectStackId))}</small>` : ''}</span>${due ? `<span class="ai-ref-d ${over ? 'is-over' : ''}">${escapeHtml(aiFmt(due))}</span>` : ''}<i class="fas fa-arrow-right ai-ref-go"></i></button>`;
    }).join('');
    aiOpen(_t('ai_a_task'), aiPickList(rows, _t('ai_pick_task_ph')), aiBackBtn());
    setTimeout(() => document.getElementById('aiPickQ')?.focus(), 60);
}

/* Steuerleiste: Modus + (bei Zeitberichten) Zeitraum, Stakeholder, Bucket */
function aiReportControls() {
    const r = _aiReport;
    let h = `<div class="ai-ctrl-row"><div class="ai-seg" role="tablist">${AI_REPORT_MODES.map(m => `<button type="button" role="tab" class="ai-seg-btn ${r.mode === m ? 'is-on' : ''}" onclick="_aiReport.mode='${m}'; aiReportRun()">${escapeHtml(_t('ai_mode_' + m))}</button>`).join('')}</div>${aiAddrToggle('aiReportRun()')}</div>`;
    if (r.kind === 'period') {
        const n = AI_PERIOD_N[r.p.kind] || 6;
        const nf = AI_PERIOD_F[r.p.kind] || 4;
        const o = i => `<option value="${i}" ${r.p.off === i ? 'selected' : ''}>${escapeHtml(aiPeriod(r.p.kind, i).label)}</option>`;
        const per = `<optgroup label="${escapeHtml(_t('ai_grp_future'))}">${Array.from({ length: nf }, (_, k) => o(-(nf - k))).join('')}</optgroup>`
            + `<optgroup label="${escapeHtml(_t('ai_grp_now'))}">${o(0)}</optgroup>`
            + `<optgroup label="${escapeHtml(_t('ai_grp_past'))}">${Array.from({ length: n - 1 }, (_, k) => o(k + 1)).join('')}</optgroup>`;
        const sh = `<option value="">${escapeHtml(_t('ai_all_sh'))}</option>` + (appData.stakeholders || []).map(x => `<option value="${escapeHtml(x.id)}" ${r.p.sh === x.id ? 'selected' : ''}>${escapeHtml(x.name)}</option>`).join('');
        const bk = `<option value="">${escapeHtml(_t('ai_all_bk'))}</option>` + (appData.buckets || []).map(x => `<option value="${escapeHtml(x)}" ${r.p.bucket === x ? 'selected' : ''}>${escapeHtml(x)}</option>`).join('');
        h += `<div class="ai-filters">
            <label><span class="form-label">${escapeHtml(_t('ai_period'))}</span><select onchange="_aiReport.p.off=+this.value; aiReportRun()">${per}</select></label>
            <label><span class="form-label">${escapeHtml(_t('ai_by_sh'))}</span><select onchange="_aiReport.p.sh=this.value; aiReportRun()">${sh}</select></label>
            <label><span class="form-label">${escapeHtml(_t('ai_by_bk'))}</span><select onchange="_aiReport.p.bucket=this.value; aiReportRun()">${bk}</select></label>
        </div>`;
    }
    return h;
}
function aiReportRun() {
    aiAbort(); AI.ctl = new AbortController(); const ctl = AI.ctl;
    const r = _aiReport;
    const data = r.kind === 'stack' ? aiStackData(r.id) : r.kind === 'task' ? aiTaskData(r.id) : aiPeriodData(r.p, { lists: r.mode !== 'status' });
    const appendix = r.kind === 'period' ? aiPeriodData.appendix || '' : '';   /* vollständige Listen, von der App angehängt */
    AI.lastData = data;
    const scope = aiReportScope();
    const ctrls = aiReportControls();
    aiSet(ctrls + `<div class="ai-out" id="aiOut">${aiLoadingHtml(_t('ai_report_busy'))}</div>`, `${aiBackBtn()}<span style="flex:1"></span><button class="secondary" onclick="aiClose()">${escapeHtml(t('cancel'))}</button>`);
    let first = true;
    aiGenerate({ system: aiReportSystem(r.mode, r.kind, scope, r.kind === 'period' && r.p.off < 0, r.kind === 'period' && r.p.off === 0), user: 'Daten:\n' + data, signal: ctl.signal, guard: true, onChunk: full => {
        const out = document.getElementById('aiOut'); if (!out || ctl.signal.aborted) return;
        if (first) { out.classList.add('is-stream'); first = false; }
        out.innerHTML = aiMd(full);
    } }).then(text => {
        if (ctl.signal.aborted) return;
        r.text = String(text || '').trim() + (appendix ? '\n\n' + appendix : '');
        const out = document.getElementById('aiOut'); if (out) { out.classList.remove('is-stream'); out.innerHTML = aiMd(r.text); }
        aiSet(undefined, `${aiBackBtn()}<button class="secondary" onclick="aiReportRun()"><i class="fas fa-rotate"></i> ${escapeHtml(_t('ai_again'))}</button><span style="flex:1"></span>
            <button class="secondary" onclick="aiReportMail()"><i class="fas fa-envelope"></i> ${escapeHtml(_t('ai_as_mail'))}</button>
            <button onclick="aiCopy(_aiReport.text)"><i class="fas fa-copy"></i> ${escapeHtml(_t('ai_copy'))}</button>`);
    }).catch(e => { if (!ctl.signal.aborted) aiSet(ctrls + aiErrHtml(e), `${aiBackBtn()}<span style="flex:1"></span><button class="secondary" onclick="aiClose()">${escapeHtml(t('close'))}</button>`); })
      .finally(() => { if (AI.ctl === ctl) AI.ctl = null; });
}
function aiStackData(stackId) {
    const s = (appData.projectStacks || []).find(x => x.id === stackId); if (!s) return '';
    const ts = (appData.tasks || []).filter(t => t.projectStackId === stackId);
    const budget = aiBudget() - 800; let used = 0;
    const lines = [];
    ts.sort((a, b) => (isTaskDone(a) - isTaskDone(b)) || String(aiTaskDue(a) || '9').localeCompare(String(aiTaskDue(b) || '9')))
        .forEach(t => { const la = aiActDates(t).last; const tail = !isTaskDone(t) ? ' · ' + (la ? 'zuletzt bearbeitet ' + aiIso(new Date(la)) : 'noch nie bearbeitet') : '';
            let l = aiTaskLine(t, '-') + tail;
            /* Platz knapp: kurze Zeile statt weglassen – jede Aufgabe soll vorkommen */
            if (used + l.length >= budget) l = `- ${aiClip(t.projectName, 50)} | ${isTaskDone(t) ? 'erledigt' : aiIsPaused(t) ? 'PAUSIERT' : 'offen'}${aiTaskDue(t) ? ' | fällig ' + aiTaskDue(t) : ''}${t.startDate ? ' | Start ' + String(t.startDate).slice(0, 10) : ''}${tail}`;
            if (used + l.length < budget + 1500) { lines.push(l); used += l.length; } });
    const now = Date.now(), openT = ts.filter(t => !isTaskDone(t));
    const pausedN = openT.filter(aiIsPaused).length, staleN = openT.filter(t => !aiIsPaused(t) && (now - (aiActDates(t).last || 0)) > 14 * 864e5).length;
    const ms = (s.checklist || []).map(c => (c.done ? '[x] ' : '[ ] ') + c.title + (c.startDate ? ' (' + String(c.startDate).slice(0, 10) + ')' : '')).slice(0, 20);
    const notes = aiClip(aiPlain(s.notes), 600);
    return `Stack: ${s.name}\nStatus: ${({ active: 'aktiv', paused: 'PAUSIERT', completed: 'abgeschlossen' })[s.status] || 'aktiv'}${s.startDate ? '\nStart: ' + String(s.startDate).slice(0, 10) : ''}${s.dueDate ? '\nEnde: ' + String(s.dueDate).slice(0, 10) : ''}${aiShName(s.stakeholderId) ? '\nStakeholder: ' + aiShName(s.stakeholderId) : ''}
Aufgaben: ${ts.filter(isTaskDone).length} erledigt von ${ts.length}${pausedN ? ` · ${pausedN} pausiert` : ''}${staleN ? ` · ${staleN} offen und seit über 14 Tagen nicht bearbeitet` : ''}
${lines.join('\n')}${ms.length ? '\nMeilensteine:\n' + ms.join('\n') : ''}${notes ? '\nNotizen: ' + notes : ''}`;
}
function aiStripMd(s) { return String(s || '').replace(/^#{1,4}\s+/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^[*•]\s+/gm, '- '); }
function aiCopy(text) { const v = aiStripMd(text); (navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => showToast(_t('ai_copied'))).catch(() => copyRawPath(v, _t('ai_copied'))); }
function aiReportMail() {
    const r = _aiReport;
    let txt = aiStripMd(r.text), subject = aiReportScope();
    const m = txt.match(/^\s*(Betreff|Subject|Objet)\s*:\s*(.+)$/im);
    if (m) { subject = m[2].trim(); txt = txt.replace(m[0], '').trim(); }
    let shId = '';
    if (r.kind === 'stack') shId = ((appData.projectStacks || []).find(s => s.id === r.id) || {}).stakeholderId;
    else if (r.kind === 'task') { const tk = (appData.tasks || []).find(x => x.id === r.id) || {}; shId = tk.stakeholderId || aiStackOf(tk).stakeholderId; }
    else shId = r.p.sh;
    const sh = (appData.stakeholders || []).find(x => x.id === shId);
    window.location.href = `mailto:${encodeURIComponent((sh && sh.email) || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(txt)}`;
}

/* ═══ 4 · ProMan fragen ═════════════════════════════════ */
const AI_ASK_SCHEMA = { type: 'object', required: ['answer', 'refs'], properties: { answer: { type: 'string' }, refs: { type: 'array', maxItems: 8, items: { type: 'string' } } } };
function aiLooksLikeQuestion(q) { return /\?\s*$/.test(q) || /^(was|wer|wann|wie|wo|welche[rsmn]?|wieviel|wie viele|gibt es|zeig|liste|fasse|what|who|when|which|how|quoi|qui|quand|quel)/i.test(String(q).trim()); }
function aiAskSystem() {
    return `Du beantwortest Fragen zu Projekten und Aufgaben in der Projektmanagement-App ProMan. ${aiToday()}
- Nutze ausschliesslich die Daten unten. Wenn sie die Frage nicht beantworten, sag das ehrlich.
- Antworte kurz: höchstens 6 Sätze oder Stichpunkte («- »). Nenne Aufgaben beim Namen, Daten im Format TT.MM.JJJJ.
- refs: die Kürzel (z. B. «T3») der Aufgaben, auf die sich die Antwort bezieht, höchstens 8.
Schreibe auf ${aiLangName()}. ${aiAddrRule().replace(/Leserinnen und Leser/, 'Nutzerin bzw. den Nutzer')}`;
}
async function aiAskData(q) {
    const picks = aiPickTasks(q, aiBudget() - 900);
    return { picks, user: `Frage: ${q}\n\nAufgaben:\n${picks.map(p => p.line).join('\n') || '(keine)'}\n\nStacks:\n${aiStacksSummary() || '(keine)'}` };
}
function aiAnswerHtml(res, picks) {
    const refs = [...new Set(((res && res.refs) || []).map(r => String(r).toUpperCase().match(/T(\d+)/)).filter(Boolean).map(m => parseInt(m[1], 10) - 1))]
        .map(i => picks[i] && picks[i].t).filter(Boolean);
    let h = `<div class="ai-answer">${aiMd((res && res.answer) || '')}</div>`;
    if (refs.length) {
        h += `<div class="ai-refs"><div class="ai-refs-h">${escapeHtml(_t('ai_related'))}</div>${refs.map(tk => {
            const due = aiTaskDue(tk), over = !isTaskDone(tk) && due && due < aiIso(new Date());
            return `<button type="button" class="ai-ref" onclick="aiOpenTask('${tk.id}')"><i class="fas ${isTaskDone(tk) ? 'fa-circle-check' : 'fa-file-lines'}"></i>
                <span class="ai-ref-t">${escapeHtml(tk.projectName || '')}</span>${due ? `<span class="ai-ref-d ${over ? 'is-over' : ''}">${escapeHtml(aiFmt(due))}</span>` : ''}<i class="fas fa-arrow-right ai-ref-go"></i></button>`;
        }).join('')}</div>`;
    }
    return h;
}
function aiOpenTask(id) { aiClose(); if (typeof closeSearchModal === 'function' && document.getElementById('searchModal').classList.contains('active')) closeSearchModal(); openModal(id); }
async function aiAskDialog(prefill, back) {
    if (!(await aiReady())) return;
    aiSetBack(back);
    const sugg = ['ai_q1', 'ai_q2', 'ai_q3'].map(k => `<button type="button" class="ai-sugg" onclick="document.getElementById('aiQ').value=this.textContent; aiAskRun()">${escapeHtml(_t(k))}</button>`).join('');
    aiOpen(_t('ai_a_ask'), `<div class="ai-ask"><input type="text" id="aiQ" class="ai-q" placeholder="${escapeHtml(_t('ai_ask_ph'))}" value="${escapeHtml(prefill || '')}" onkeydown="if(event.key==='Enter'){event.preventDefault(); aiAskRun();}">
        <button class="ai-q-go" onclick="aiAskRun()" aria-label="${escapeHtml(_t('ai_ask_go'))}"><i class="fas fa-arrow-up"></i></button></div>
        <div class="ai-suggs">${sugg}</div><div id="aiAskOut"></div>`, aiBackBtn());
    setTimeout(() => document.getElementById('aiQ')?.focus(), 80);
    if (prefill) aiAskRun();
}
async function aiAskRun() {
    const q = (document.getElementById('aiQ') || {}).value || ''; if (q.trim().length < 3) return;
    const out = document.getElementById('aiAskOut'); document.querySelector('#aiBody .ai-suggs')?.remove();
    aiAbort(); AI.ctl = new AbortController(); const ctl = AI.ctl;
    out.innerHTML = aiLoadingHtml(_t('ai_ask_busy'));
    try {
        const { picks, user } = await aiAskData(q);
        const res = await aiGenerate({ system: aiAskSystem(), user, schema: AI_ASK_SCHEMA, signal: ctl.signal });
        if (!ctl.signal.aborted) out.innerHTML = aiAnswerHtml(res, picks);
    } catch (e) { if (!ctl.signal.aborted) out.innerHTML = aiErrHtml(e); }
    finally { if (AI.ctl === ctl) AI.ctl = null; }
}
/* In der Suche (Strg+K): Antwort direkt in der Trefferliste */
async function pmSearchAsk(q) {
    q = String(q || '').trim(); if (q.length < 3) return;
    if (!aiOn() || (await aiStatus()).state !== 'ready') { closeSearchModal(); aiReady(); return; }
    const box = document.getElementById('globalSearchResults');
    const sc = document.getElementById('srchScopes'); if (sc) sc.hidden = true;
    aiAbort(); AI.ctl = new AbortController(); const ctl = AI.ctl;
    box.innerHTML = `<div class="srch-ai"><div class="srch-ai-q"><i class="fas fa-wand-magic-sparkles"></i> ${escapeHtml(q)}</div><div class="srch-ai-a">${aiLoadingHtml(_t('ai_ask_busy'))}</div></div>`;
    SRCH.items = [];
    try {
        const { picks, user } = await aiAskData(q);
        const res = await aiGenerate({ system: aiAskSystem(), user, schema: AI_ASK_SCHEMA, signal: ctl.signal });
        const a = box.querySelector('.srch-ai-a');
        if (a && !ctl.signal.aborted) { a.innerHTML = aiAnswerHtml(res, picks) + `<p class="ai-disclaimer">${escapeHtml(_t('ai_disclaimer'))}</p>`; SRCH.items = [...box.querySelectorAll('.ai-ref')]; }
    } catch (e) { const a = box.querySelector('.srch-ai-a'); if (a && !ctl.signal.aborted) a.innerHTML = aiErrHtml(e); }
    finally { if (AI.ctl === ctl) AI.ctl = null; }
}

/* ═══ 5 · Dokumente auswerten (Datei-Betrachter) ════════ */
const AI_DOC_SCHEMA = { type: 'object', required: ['summary', 'items'], properties: {
    summary: { type: 'array', maxItems: 6, items: { type: 'string' } },
    items: { type: 'array', maxItems: 10, items: { type: 'object', required: ['title'], properties: { title: { type: 'string' }, dueDate: { type: 'string' } } } } } };
let _aiDoc = { name: '', items: [] };
async function aiExtractText(file, maxChars) {
    const kind = guessFileKind(file.name, file.type);
    if (kind === 'text') return (await file.text()).slice(0, maxChars);
    if (kind === 'pdf' && window.pdfjsLib) {
        const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
        let out = '';
        for (let i = 1; i <= Math.min(pdf.numPages, 30) && out.length < maxChars; i++) {
            const pg = await pdf.getPage(i); const tc = await pg.getTextContent();
            out += tc.items.map(it => it.str).join(' ').replace(/\s+/g, ' ') + '\n';
        }
        return out.slice(0, maxChars);
    }
    return '';
}
function aiFileCanAnalyze() {
    const c = typeof _fileViewerKey !== 'undefined' && _fileViewerKey ? getCachedFile(_fileViewerKey) : null;
    if (!c) return false;
    const k = guessFileKind(c.file.name, c.file.type); return k === 'pdf' || k === 'text';
}
function aiFileBtnSync() { const b = document.getElementById('fvAiBtn'); if (b) b.hidden = !(aiOn() && aiFileCanAnalyze()); }
async function aiAnalyzeFile() {
    const c = _fileViewerKey ? getCachedFile(_fileViewerKey) : null; if (!c) return;
    if (!(await aiReady())) return;
    _aiDoc = { name: c.file.name, items: [] };
    aiOpen(_tf('ai_doc_title', { n: aiClip(c.file.name, 40) }), '', '');
    aiRun(async signal => {
        const text = await aiExtractText(c.file, aiBudget() - 600);
        if (!text.trim()) throw new Error(_t('ai_doc_notext'));
        const system = `Du wertest ein Dokument für die Projektmanagement-App ProMan aus. ${aiToday()}
- summary: 3–6 kurze Stichpunkte zum Inhalt (Zweck, wichtige Zahlen, Bedingungen).
- items: Fristen, Termine und konkrete To-dos aus dem Dokument als kurze Aufgaben (max. 8 Wörter) mit dueDate (JJJJ-MM-TT) falls genannt, sonst leer.
Nur Inhalte aus dem Dokument, nichts erfinden. Schreibe auf ${aiLangName()}.`;
        return aiGenerate({ system, user: `Dokument «${c.file.name}»:\n"""\n${text}\n"""`, schema: AI_DOC_SCHEMA, signal });
    }, res => {
        _aiDoc.items = ((res && res.items) || []).map(x => ({ on: true, title: aiClip(String(x.title || '').trim(), 120), dueDate: aiDate(x.dueDate) >= aiIso(new Date()) ? aiDate(x.dueDate) : '' })).filter(x => x.title);
        const sum = ((res && res.summary) || []).filter(Boolean);
        const inTask = document.getElementById('taskModal').classList.contains('active');
        aiSet(`${sum.length ? `<div class="ai-answer"><h4>${escapeHtml(_t('ai_doc_sum'))}</h4><ul>${sum.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ul></div>` : ''}
            ${_aiDoc.items.length ? `<h4 class="ai-h">${escapeHtml(_t('ai_doc_items'))}</h4><div class="ai-cl-list">${_aiDoc.items.map((x, i) => `<label class="ai-cl-row">
                <input type="checkbox" class="ai-check" checked onchange="_aiDoc.items[${i}].on=this.checked">
                <input type="text" class="ai-cl-title" value="${escapeHtml(x.title)}" oninput="_aiDoc.items[${i}].title=this.value">
                ${x.dueDate ? `<span class="ai-chip is-due"><i class="fas fa-flag-checkered"></i>${escapeHtml(aiFmt(x.dueDate))}</span>` : ''}</label>`).join('')}</div>` : `<p class="ai-sub">${escapeHtml(_t('ai_doc_noitems'))}</p>`}`,
            `<button class="secondary" onclick="aiCopy(${escapeHtml(JSON.stringify(sum.map(s => '- ' + s).join('\n')))})"><i class="fas fa-copy"></i> ${escapeHtml(_t('ai_copy'))}</button><span style="flex:1"></span>
            ${_aiDoc.items.length ? (inTask ? `<button onclick="aiDocToChecklist()"><i class="fas fa-list-check"></i> ${escapeHtml(_t('ai_doc_to_cl'))}</button>` : `<button onclick="aiDocToTasks()"><i class="fas fa-plus"></i> ${escapeHtml(_t('ai_doc_to_tasks'))}</button>`) : ''}`);
    }, _t('ai_doc_busy'));
}
function aiDocToChecklist() {
    const c = document.getElementById('t_checklist_container'); const items = _aiDoc.items.filter(x => x.on && x.title.trim());
    items.forEach(x => renderTaskChecklistItem(c, x.title.trim(), false, x.dueDate || '', '', generateId(), x.dueDate || ''));
    try { clSumDuration(); } catch (e) {}
    aiClose(); if (typeof closeFileViewer === 'function') closeFileViewer();
    showToast(_tf('ai_cl_added', { n: items.length }));
}
function aiDocToTasks() {
    _aiTasks = _aiDoc.items.filter(x => x.on).map(x => ({ on: true, title: x.title, description: _tf('ai_doc_from', { n: _aiDoc.name }), stackId: '', assigneeId: '', stakeholderId: '', priority: 'medium', startDate: '', dueDate: x.dueDate, dueTime: '', hours: 0, checklist: [] }));
    aiTasksPreview('');
}

/* ═══ 6 · Texte verbessern (Notizen-Editor) ═════════════ */
let _aiRw = { target: '', range: null, src: '', mode: 'improve', text: '' };
const AI_RW_MODES = ['improve', 'shorter', 'bullets', 'formal', 'en', 'fr', 'de'];
function aiRewrite(targetId) {
    const el = document.getElementById(targetId); if (!el) return;
    const sel = window.getSelection(); let range = null, src = '';
    if (sel && sel.rangeCount && !sel.isCollapsed && el.contains(sel.anchorNode)) { range = sel.getRangeAt(0).cloneRange(); src = sel.toString(); }
    if (!src.trim()) src = aiPlain(el.innerHTML);
    if (!src.trim()) { showToast(_t('ai_rw_empty'), 'warning'); return; }
    _aiRw = { target: targetId, range, src, mode: 'improve', text: '' };
    aiReady().then(ok => { if (!ok) return; aiOpen(_t('ai_rw_title'), '', ''); aiRwRun(); });
}
function aiRwInstr(mode) {
    return {
        improve: `Verbessere Rechtschreibung, Grammatik und Lesbarkeit. Inhalt und Ton beibehalten. Schreibe auf ${aiLangName()}.`,
        shorter: `Kürze den Text auf das Wesentliche (etwa die Hälfte). Schreibe auf ${aiLangName()}.`,
        bullets: `Wandle den Text in übersichtliche Stichpunkte («- ») um. Schreibe auf ${aiLangName()}.`,
        formal: `Formuliere den Text höflich und professionell. Schreibe auf ${aiLangName()}.`,
        en: 'Übersetze den Text ins Englische.', fr: 'Übersetze den Text ins Französische.', de: 'Übersetze den Text ins Deutsche (Schweizer Rechtschreibung: «ss» statt «ß»).'
    }[mode] || aiRwInstr('improve');
}
function aiRwSystem(mode) { return `Du bist ein Schreibassistent. ${aiRwInstr(mode)} Wenn der Text Personen direkt anspricht: ${aiAddrRule()} Gib nur den fertigen Text zurück, ohne Einleitung oder Kommentar.`; }
function aiRwRun() {
    aiAbort(); AI.ctl = new AbortController(); const ctl = AI.ctl;
    const modes = `<div class="ai-ctrl-row"><div class="ai-seg ai-seg-wrap" role="tablist">${AI_RW_MODES.map(m => `<button type="button" class="ai-seg-btn ${_aiRw.mode === m ? 'is-on' : ''}" onclick="_aiRw.mode='${m}'; aiRwRun()">${escapeHtml(_t('ai_rw_' + m))}</button>`).join('')}</div>${aiAddrToggle('aiRwRun()')}</div>`;
    aiSet(modes + `<div class="ai-out" id="aiOut">${aiLoadingHtml(_t('ai_rw_busy'))}</div>`, `<button class="secondary" onclick="aiClose()">${escapeHtml(t('cancel'))}</button>`);
    aiGenerate({ system: aiRwSystem(_aiRw.mode), user: aiClip(_aiRw.src, aiBudget()), signal: ctl.signal,
        onChunk: full => { const o = document.getElementById('aiOut'); if (o && !ctl.signal.aborted) { o.classList.add('is-stream'); o.innerHTML = aiMd(full); } } })
    .then(text => {
        if (ctl.signal.aborted) return;
        _aiRw.text = String(text || '').trim();
        const o = document.getElementById('aiOut'); if (o) { o.classList.remove('is-stream'); o.innerHTML = aiMd(_aiRw.text); }
        aiSet(undefined, `<button class="secondary" onclick="aiRwRun()"><i class="fas fa-rotate"></i> ${escapeHtml(_t('ai_again'))}</button><span style="flex:1"></span>
            <button class="secondary" onclick="aiCopy(_aiRw.text)"><i class="fas fa-copy"></i> ${escapeHtml(_t('ai_copy'))}</button>
            <button onclick="aiRwApply()"><i class="fas fa-check"></i> ${escapeHtml(_t(_aiRw.range ? 'ai_rw_replace_sel' : 'ai_rw_replace'))}</button>`);
    }).catch(e => { if (!ctl.signal.aborted) aiSet(modes + aiErrHtml(e), `<button class="secondary" onclick="aiClose()">${escapeHtml(t('close'))}</button>`); })
      .finally(() => { if (AI.ctl === ctl) AI.ctl = null; });
}
function aiRwApply() {
    const el = document.getElementById(_aiRw.target); if (!el || !_aiRw.text) return;
    const html = aiMd(_aiRw.text);
    if (_aiRw.range) {
        const frag = document.createRange().createContextualFragment(html.replace(/^<p>([\s\S]*)<\/p>$/, '$1'));
        _aiRw.range.deleteContents(); _aiRw.range.insertNode(frag);
    } else el.innerHTML = html;
    try { if (typeof handleRTEBlur === 'function') handleRTEBlur(el); } catch (e) {}
    aiClose(); showToast(_t('ai_rw_done'));
}

/* ═══ 7 · Workflows: KI-Aktionen (DANN) ═════════════════
   Laufen im Hintergrund nacheinander (ein Modell, eine Anfrage zur Zeit). Ein Element, dessen
   Dialog gerade offen ist, wird erst bearbeitet, wenn der Dialog zu ist – sonst würde das
   Speichern des Dialogs das KI-Ergebnis wieder überschreiben. Dieselbe Aktion für dasselbe
   Element läuft höchstens alle 10 Minuten (Schutz vor Schleifen bei «… aktualisiert»). */
const AI_WF = { q: [], busy: false, recent: new Map(), failAt: new Map(), pending: new Set(), burst: new Map(), COOL: 10 * 60e3 };
/* Zeitraumberichte gelten nicht pro Element: Ein Workflow, der für 20 Aufgaben zutrifft, soll EINEN
   Bericht schicken. Schlüssel = Workflow + Bericht + Filterziel + Empfänger + Tag; gemerkt in
   appData.settings.aiWfOnce (übersteht Neuladen), Einträge älterer Tage werden aufgeräumt. */
function aiWfOnceKey(action, entity, typeStr, wfName) {
    if (action.type !== 'ai_period') return '';
    const P = String(action.value == null ? '' : action.value).split('|||');
    const dest = P[2] || 'bell', scopeSel = dest === 'mail_sh' ? 'sh' : P[1];   /* an Stakeholder → nur dessen Daten */
    const scope = scopeSel === 'sh' ? 'sh:' + aiWfShId(entity, typeStr) : scopeSel === 'bucket' ? 'bk:' + (entity.bucket || (typeStr === 'task' ? aiStackOf(entity).bucket : '') || '') : 'all';
    const to = dest === 'mail_sh' ? 'sh:' + aiWfShId(entity, typeStr) : dest === 'mail' ? 'm:' + (P[3] || '') : dest;
    return [wfName, P[0] || 'week:0', scope, to].join('|');
}
/* Merker für Zeitraumberichte. Gesetzt wird er erst, wenn der Bericht wirklich zugestellt ist –
   schlägt ein Versuch fehl (KI noch nicht bereit …), darf der nächste Lauf es erneut versuchen.
   · Zustands-Workflows («Aufgabe/Stack erfüllt …»): höchstens einmal pro Tag (sonst ein Bericht je
     neu passendem Element).
   · Ereignisse und «Es ist …»: nur Mehrfach-Auslösung im selben Moment zusammenfassen – ein späteres
     Ereignis (nächster abgeschlossener Stack) schickt wieder einen Bericht.
   Speichern des Workflows setzt den Tagesmerker zurück (wfOnceReset). */
const AI_WF_BURST = 3 * 60e3;
function aiWfOnceStore() {
    const s = appData.settings || (appData.settings = {}), today = aiIso(new Date());
    if (!s.aiWfOnce || typeof s.aiWfOnce !== 'object') s.aiWfOnce = {};
    Object.keys(s.aiWfOnce).forEach(k => { if (s.aiWfOnce[k] !== today) delete s.aiWfOnce[k]; });
    return s.aiWfOnce;
}
function aiWfOnceBlocked(key, daily) {
    if (!key) return false;
    if (AI_WF.pending.has(key)) return true;
    if (daily && aiWfOnceStore()[key] === aiIso(new Date())) return true;
    const t0 = AI_WF.burst.get(key); return !!(t0 && Date.now() - t0 < AI_WF_BURST);
}
function aiWfOnceDone(job, ok) {
    if (!job.once) return;
    AI_WF.pending.delete(job.once);
    if (!ok) return;
    AI_WF.burst.set(job.once, Date.now());
    if (job.daily) aiWfOnceStore()[job.once] = aiIso(new Date());
}
function wfOnceReset(wfName) {
    try { const st = aiWfOnceStore(); Object.keys(st).forEach(k => { if (k.indexOf(wfName + '|') === 0) delete st[k]; }); } catch (e) {}
    try { [...AI_WF.burst.keys()].forEach(k => { if (k.indexOf(wfName + '|') === 0) AI_WF.burst.delete(k); }); } catch (e) {}
    try { [...AI_WF.recent.keys()].forEach(k => { if (k.indexOf(wfName + '|') === 0 || k.indexOf('once|' + wfName + '|') === 0) AI_WF.recent.delete(k); }); } catch (e) {}
}
function aiWfQueue(action, entity, typeStr, wfName) {
    if (!entity || !entity.id) return;
    wfName = wfName || 'Workflow';
    const isClock = String(entity.id).indexOf('__clock_') === 0;
    /* «an Stakeholder»: Elemente ohne Stakeholder gehören zu keinem Empfänger → still überspringen */
    if (action.type === 'ai_period' && String(action.value || '').split('|||')[2] === 'mail_sh' && !aiWfShId(entity, typeStr) && !isClock) return;
    const once = aiWfOnceKey(action, entity, typeStr, wfName);
    let daily = false;
    if (once) {
        const wf = (wfAll() || []).find(w => w.name === wfName);
        daily = !!(wf && wf.trigger === 'entity_exists' && !wfIsClockOnly(wf));
        if (aiWfOnceBlocked(once, daily)) return;          /* schon erstellt bzw. gerade in Arbeit */
    }
    const key = once ? 'once|' + once : [wfName, entity.id, action.type, action.value].join('|');
    if (!once) { const last = AI_WF.recent.get(key); if (last && Date.now() - last < AI_WF.COOL) return; AI_WF.recent.set(key, Date.now()); }
    if (AI_WF.q.length >= 30) return;                      /* Notbremse bei Massen-Auslösung */
    if (once) AI_WF.pending.add(once);
    AI_WF.q.push({ type: action.type, P: String(action.value == null ? '' : action.value).split('|||'), id: entity.id, typeStr, wfName, once, daily,
        pseudo: isClock ? entity : null });   /* zeitgesteuert, ohne Element */
    setTimeout(aiWfPump, 30);
}
function aiWfEntity(job) { if (job.pseudo) return job.pseudo; return (job.typeStr === 'stack' ? appData.projectStacks : appData.tasks || []).find(x => x.id === job.id) || null; }
function aiWfName(e, typeStr) { return (typeStr === 'stack' ? e.name : e.projectName) || t('unnamed'); }
function aiWfEditing(id) {
    const tm = document.getElementById('taskModal'), sm = document.getElementById('stackModal');
    return !!((tm && tm.classList.contains('active') && (document.getElementById('taskId') || {}).value === id)
        || (sm && sm.classList.contains('active') && (document.getElementById('s_id') || {}).value === id));
}
async function aiWfPump() {
    if (AI_WF.busy || !AI_WF.q.length) return;
    AI_WF.busy = true;
    const job = AI_WF.q.shift();
    try {
        for (let i = 0; i < 120 && !job.pseudo && aiWfEditing(job.id); i++) await new Promise(r => setTimeout(r, 5000));   /* max. 10 Min. warten */
        const e = aiWfEntity(job);
        if (e) {
            if (typeof wfBgSetIndicator === 'function') wfBgSetIndicator(true);
            await aiWfExec(job, e);
        }
        aiWfOnceDone(job, true);
    } catch (err) { console.warn('[KI-Workflow]', err); aiWfOnceDone(job, false); aiWfFail(job, err && err.message ? err.message : String(err)); }
    finally { if (typeof wfBgSetIndicator === 'function') wfBgSetIndicator(false); AI_WF.busy = false; if (AI_WF.q.length) setTimeout(aiWfPump, 200); }
}
/* Fehler/KI aus: einmal pro Workflow und halbe Stunde in die Glocke (kein Spam) */
function aiWfFail(job, reason) {
    const k = job.wfName + '|' + reason, last = AI_WF.failAt.get(k);
    if (last && Date.now() - last < 30 * 60e3) return;
    AI_WF.failAt.set(k, Date.now());
    const e = aiWfEntity(job);
    if (!appData.customBellNotifs) appData.customBellNotifs = [];
    appData.customBellNotifs.push({ id: generateId(), title: _tf('ai_wf_fail_t', { w: job.wfName }), desc: _tf('ai_wf_fail_d', { n: e ? aiWfName(e, job.typeStr) : '–', r: reason }), date: Date.now(), entityId: job.id, entityType: job.typeStr });
    try { saveToLocal(true); updateNotificationsBadge(); } catch (x) {}
}
async function aiWfReady() {
    if (!aiOn()) throw new Error(_t('ai_wf_off'));
    const st = await aiStatus(true);
    if (st.state !== 'ready') throw new Error(st.title || _t('ai_st_unavail'));
}
function aiWfShId(e, typeStr) { return e.stakeholderId || (typeStr === 'task' ? aiStackOf(e).stakeholderId : '') || ''; }
/* Ergebnis zustellen: Notizen · Glocke · E-Mail an Adresse · E-Mail an Stakeholder */
function aiWfDeliver(job, e, dest, mail, title, text, noName) {
    text = String(text || '').trim(); if (!text) return;
    if (job.pseudo && dest === 'note') dest = 'bell';   /* ohne Element gibt es keine Notizen */
    const name = aiWfName(e, job.typeStr), kind = job.typeStr === 'stack' ? 's' : 't';
    if (dest === 'mail' || dest === 'mail_sh') {
        let to = dest === 'mail' ? String(mail || '').trim() : ((appData.stakeholders || []).find(x => x.id === aiWfShId(e, job.typeStr)) || {}).email || '';
        if (!to) { aiWfFail(job, _t(dest === 'mail' ? 'ai_wf_no_mail' : 'ai_wf_no_sh_mail')); dest = 'bell'; }
        else {
            let body = aiStripMd(text), subject = noName ? title : title + ' – ' + name;
            const m = body.match(/^\s*(Betreff|Subject|Objet)\s*:\s*(.+)$/im);
            if (m) { subject = m[2].trim(); body = body.replace(m[0], '').trim(); }
            triggerEmailNotif(subject, body, to, true, true);
            if (!job.pseudo) { const real = aiWfEntity(Object.assign({}, job, { pseudo: null })); if (real) histAppendLine(real, kind, _tf('ai_wf_hist_mail', { w: title, v: to })); }
            return;
        }
    }
    if (dest === 'bell') {
        if (!appData.customBellNotifs) appData.customBellNotifs = [];
        appData.customBellNotifs.push({ id: generateId(), title: noName ? title : `${title}: ${name}`, desc: aiClip(aiStripMd(text), 1800), date: Date.now(), entityId: job.pseudo ? '' : e.id, entityType: job.pseudo ? 'custom' : job.typeStr });
        try { updateNotificationsBadge(); } catch (x) {}
        return;
    }
    /* Notizen: Aufgabe → Beschreibung, Stack → Notizen; Kopfzeile mit Datum */
    const f = job.typeStr === 'stack' ? 'notes' : 'description';
    const head = `<p><b>✨ ${escapeHtml(title)} · ${escapeHtml(aiFmt(aiIso(new Date())))}</b></p>`;
    e[f] = (e[f] ? e[f] + '<hr>' : '') + head + aiMd(text);
    histAppendLine(e, kind, _tf('ai_wf_hist_note', { w: title }));
}
function aiWfDone(job, e, structure) {
    try { logActivity('fa-wand-magic-sparkles', _tf('ai_wf_act', { w: job.wfName, n: aiWfName(e, job.typeStr) })); } catch (x) {}
    try { saveToLocal(true); } catch (x) {}
    try { if (structure || (typeof currentView !== 'undefined' && currentView !== 'workflows')) renderView(); } catch (x) {}
}
async function aiWfExec(job, e) {
    const P = job.P, isStack = job.typeStr === 'stack', kind = isStack ? 's' : 't';
    const name = aiWfName(e, job.typeStr);
    /* Checkliste: «past» braucht kein Modell */
    if (job.type === 'ai_checklist') {
        const existing = (e.checklist || []).map(c => c.title).filter(Boolean);
        const st = isStack ? {} : aiStackOf(e);
        const ctx = { type: isStack ? 'stack' : 'task', id: e.id, title: name, stackId: isStack ? '' : e.projectStackId,
            stakeholderId: e.stakeholderId || st.stakeholderId || '', bucket: e.bucket || st.bucket || '' };
        const B = aiClBuild(ctx, existing, aiClip(aiPlain(isStack ? e.notes : e.description), 1000));
        let items;
        if (P[0] === 'past') items = B.missing.filter(k => k.count >= B.minCount).map(k => ({ title: k.title, hours: k.avg ? Math.round(k.avg * (B.ratio || 1) * 4) / 4 : 0 }));
        else { await aiWfReady(); items = aiClPost(await aiGenerate({ system: B.system, user: B.user, schema: AI_CL_SCHEMA }), B); }
        items = items.filter(x => x.title).slice(0, 10);
        if (!items.length) return;
        const cpOld = (e.checklist || []).reduce((a, c) => a + (parseInt(c.duration, 10) || 0), 0);
        if (!e.checklist) e.checklist = [];
        items.forEach(x => e.checklist.push({ id: generateId(), done: false, title: x.title, dueDate: '', startDate: '', assigneeId: '', predecessors: [], duration: x.hours ? Math.round(x.hours * 60) : null }));
        if (!isStack) {   /* Gesamtaufwand = Basis + Summe der Punkte (wie beim Speichern im Dialog) */
            const base = e.estimatedTimeBase !== undefined ? (parseFloat(e.estimatedTimeBase) || 0) : Math.max(0, (parseFloat(e.estimatedTime) || 0) - cpOld / 60);
            const cp = e.checklist.reduce((a, c) => a + (parseInt(c.duration, 10) || 0), 0);
            e.estimatedTimeBase = base ? String(base) : ''; e.estimatedTime = (base || cp) ? String(Number((base + cp / 60).toFixed(2))) : '';
        }
        histAppendLine(e, kind, _tf('ai_wf_hist_cl', { n: items.length, v: items.map(x => x.title).join(', ') }));
        return aiWfDone(job, e, true);
    }
    await aiWfReady();
    if (job.type === 'ai_report') {
        const mode = AI_REPORT_MODES.includes(P[0]) ? P[0] : 'status';
        const data = isStack ? aiStackData(e.id) : aiTaskData(e.id);
        const text = await aiGenerate({ system: aiReportSystem(mode, isStack ? 'stack' : 'task', name, false), user: 'Daten:\n' + data, guard: true });
        aiWfDeliver(job, e, P[1] || 'note', P[2], _t(isStack ? 'ai_wf_t_rep_s' : 'ai_wf_t_rep_t'), text);
        return aiWfDone(job, e, false);
    }
    if (job.type === 'ai_period') {
        const [pk, po] = String(P[0] || 'week:0').split(':');
        const p = { kind: aiPerKind(pk), off: parseInt(po, 10) || 0, sh: '', bucket: '' };
        const dest = P[2] || 'bell', scopeSel = dest === 'mail_sh' ? 'sh' : P[1];   /* an Stakeholder → nur dessen Daten */
        const Pd = aiPeriod(p.kind, p.off);
        const one = async (sh, bucket) => {
            const q = Object.assign({}, p, { sh: sh || '', bucket: bucket || '' });
            const scope = [_t('ai_r_' + q.kind), aiPeriodTitle(Pd), q.sh ? aiShName(q.sh) : '', q.bucket].filter(Boolean).join(' · ');
            const pdata = aiPeriodData(q, { lists: false }), appendix = aiPeriodData.appendix || '';
            const text = String(await aiGenerate({ system: aiReportSystem('status', 'period', scope, q.off < 0, q.off === 0), user: 'Daten:\n' + pdata, guard: true }) || '').trim() + (appendix ? '\n\n' + appendix : '');
            aiWfDeliver(job, job.pseudo ? Object.assign({}, e, { stakeholderId: q.sh }) : e, dest, P[3], scope, text, true);
        };
        if (job.pseudo && (scopeSel === 'sh' || scopeSel === 'bucket')) {
            /* «Es ist …» ohne Element: je Stakeholder (bei «an Stakeholder» nur mit E-Mail) bzw. je Bucket ein Bericht */
            const used = new Set((appData.tasks || []).map(t => scopeSel === 'sh' ? (t.stakeholderId || aiStackOf(t).stakeholderId || '') : (t.bucket || aiStackOf(t).bucket || '')).filter(Boolean));
            const list = scopeSel === 'sh' ? (appData.stakeholders || []).filter(x => used.has(x.id) && (dest !== 'mail_sh' || x.email)).map(x => x.id) : (appData.buckets || []).filter(x => used.has(x));
            if (!list.length) throw new Error(_t(scopeSel === 'sh' && dest === 'mail_sh' ? 'ai_wf_no_sh_any' : 'ai_wf_no_scope'));
            for (const v of list.slice(0, 12)) await (scopeSel === 'sh' ? one(v, '') : one('', v));
            return aiWfDone(job, e, false);
        }
        const sh = scopeSel === 'sh' ? aiWfShId(e, job.typeStr) : '';
        if (scopeSel === 'sh' && !sh && dest === 'mail_sh') throw new Error(_t('ai_wf_no_sh'));
        await one(sh, scopeSel === 'bucket' ? (e.bucket || (isStack ? '' : aiStackOf(e).bucket) || '') : '');
        return aiWfDone(job, e, false);
    }
    if (job.type === 'ai_rewrite') {
        const f = isStack ? 'notes' : 'description', src = aiPlain(String(e[f] || '').replace(/<\/(p|div|li|h\d)>|<br\s*\/?>|<hr\s*\/?>/gi, '$&\n'));
        if (src.trim().length < 3) return;
        const mode = AI_RW_MODES.includes(P[0]) ? P[0] : 'improve';
        const text = String(await aiGenerate({ system: aiRwSystem(mode), user: aiClip(src, aiBudget()) }) || '').trim();
        if (!text) return;
        histAppendLine(e, kind, _tf('ai_wf_hist_rw', { m: _t('ai_rw_' + mode), v: aiClip(src.replace(/\s+/g, ' '), 400) }));
        e[f] = aiMd(text);
        return aiWfDone(job, e, false);
    }
    if (job.type === 'ai_ask') {
        const prompt = String(P[0] || '').trim(); if (!prompt) return;
        const system = `Du bist der KI-Assistent der Projektmanagement-App ProMan. ${aiToday()}
Bearbeite die Anweisung ausschliesslich auf Basis der Daten ${isStack ? 'zum Stack' : 'zur Aufgabe'} unten. Erfinde nichts; fehlt etwas, sag es kurz. Kurz und konkret, Markdown erlaubt. Schreibe auf ${aiLangName()}. ${aiAddrRule()}`;
        const text = await aiGenerate({ system, user: `Anweisung: ${prompt}\n\nDaten:\n${isStack ? aiStackData(e.id) : aiTaskData(e.id)}` });
        aiWfDeliver(job, e, P[1] || 'note', P[2], aiClip(prompt, 60), text);
        return aiWfDone(job, e, false);
    }
    if (job.type === 'ai_docs') {
        const files = (e.files || []).filter(f => f && (f.name || f.path));
        let text = '', used = [];
        const max = aiBudget() - 800;
        for (const f of files.slice(0, 8)) {
            if (text.length >= max) break;
            let file = null; try { file = await attGetFile(f); } catch (x) {}
            if (!file) continue;
            const k = guessFileKind(file.name, file.type); if (k !== 'pdf' && k !== 'text') continue;
            const tx = (await aiExtractText(file, max - text.length).catch(() => '')).trim();
            if (tx) { text += `\n### ${file.name}\n${tx}\n`; used.push(file.name); }
        }
        if (!used.length) throw new Error(_t('ai_wf_no_docs'));
        const res = await aiGenerate({ system: `Du wertest Dokumente für die Projektmanagement-App ProMan aus. ${aiToday()}
- summary: 3–6 kurze Stichpunkte zum Inhalt (Zweck, wichtige Zahlen, Bedingungen).
- items: Fristen, Termine und konkrete To-dos als kurze Aufgaben (max. 8 Wörter) mit dueDate (JJJJ-MM-TT) falls genannt, sonst leer.
Nur Inhalte aus den Dokumenten, nichts erfinden. Schreibe auf ${aiLangName()}.`, user: `Dokumente (${used.join(', ')}):\n"""${text}"""`, schema: AI_DOC_SCHEMA });
        const sum = ((res && res.summary) || []).filter(Boolean), items = ((res && res.items) || []).filter(x => x && x.title);
        const md = `**${_t('ai_doc_sum')}** (${used.join(', ')})\n${sum.map(x => '- ' + x).join('\n')}${items.length ? `\n\n**${_t('ai_doc_items')}**\n` + items.map(x => '- ' + x.title + (aiDate(x.dueDate) ? ' (' + aiFmt(aiDate(x.dueDate)) + ')' : '')).join('\n') : ''}`;
        aiWfDeliver(job, e, P[0] || 'note', P[1], _t('ai_wf_t_docs'), md);
        return aiWfDone(job, e, false);
    }
    if (job.type === 'ai_tasks') {
        const src = aiPlain(isStack ? e.notes : e.description);
        if (src.trim().length < 10 || e.aiWfOrigin) return;   /* keine Ketten: von der KI erzeugte Aufgaben lösen das nicht erneut aus */
        const stackId = isStack ? e.id : (e.projectStackId || '');
        const st = isStack ? e : aiStackOf(e);
        const res = await aiGenerate({ system: aiEntSystem('combo'), user: 'Text:\n"""\n' + aiClip((isStack ? 'Projekt: ' : 'Aufgabe: ') + name + '\n' + src, aiBudget()) + '\n"""', schema: AI_ENT_SCHEMA });
        const x = aiEntNorm(res || {}, src, 'combo');
        x.stakeholderId = e.stakeholderId || st.stakeholderId || ''; x.bucket = e.bucket || st.bucket || '';
        const have = (appData.tasks || []).filter(tk => stackId ? tk.projectStackId === stackId : tk.id === e.id).map(tk => tk.projectName);
        x.tasks = x.tasks.filter(tk => tk.name && !have.some(h => aiTitleSim(h, tk.name) >= 0.6) && aiTitleSim(name, tk.name) < 0.8).slice(0, 8);
        if (!x.tasks.length) return;
        aiEntSchedule(aiEntEnrich(x), true);
        const made = x.tasks.map(tk => { const nt = aiBuildTask(tk, { stackId, stakeholderId: x.stakeholderId, bucket: x.bucket }); if (!isStack) nt.predecessors = [e.id]; nt.aiWfOrigin = true; aiPushTask(nt); return nt.projectName; });
        histAppendLine(e, kind, _tf('ai_wf_hist_tasks', { n: made.length, v: made.join(', ') }));
        return aiWfDone(job, e, true);
    }
}
/* «Termine nach Auslastung planen» – ohne Modell, darum direkt (synchron) im Workflow */
function aiWfPlanDates(e, typeStr, mode) {
    const isStack = typeStr === 'stack', d10 = v => v ? String(v).slice(0, 10) : '';
    const open = (e.checklist || []).filter(c => c && !c.done && c.title);
    const items = open.map(c => ({ on: true, title: c.title, hours: (parseInt(c.duration, 10) || 0) / 60, date: d10(c.startDate || c.dueDate), ref: c }));
    const all = mode === 'all';
    const x = { type: isStack ? 'stack' : 'task', name: aiWfName(e, typeStr), assigneeId: e.assigneeId || '', items, inferred: new Set(),
        startDate: all ? '' : d10(e.startDate), dueDate: all ? '' : d10(e.dueDate), startExplicit: !all && !!e.startDate, dueExplicit: !all && !!e.dueDate, excludeId: e.id };
    if (!isStack) {
        const spent = (appData.timeLogs || []).filter(l => l.taskId === e.id).reduce((a, l) => a + (parseFloat(l.hours) || 0), 0) || parseFloat(e.spentTime) || 0;
        const rem = Math.max(0, (parseFloat(e.estimatedTime) || 0) - spent), itemsH = items.reduce((a, c) => a + c.hours, 0);
        x.effort = Math.max(rem, itemsH) || 0;
    }
    if (x.startExplicit && x.dueExplicit && !items.some(c => !c.date)) return false;   /* nichts zu planen */
    const today = aiIso(new Date());
    if (x.startExplicit && x.startDate < today && !x.dueExplicit) { x.startDate = today; }   /* nicht in die Vergangenheit planen */
    aiEntSchedule(x, true);
    const before = [e.startDate, e.dueDate].join('|');
    if (x.startAuto && x.startDate) e.startDate = x.startDate;
    if (x.dueAuto && x.dueDate) e.dueDate = x.dueDate;
    let n = 0;
    items.forEach(it => { if (it.dateAuto && it.date) { it.ref.startDate = it.date; it.ref.dueDate = it.date; it.ref.allDay = true; n++; } });
    if (before === [e.startDate, e.dueDate].join('|') && !n) return false;
    histAppendLine(e, isStack ? 's' : 't', _tf('ai_wf_hist_plan', { s: e.startDate ? aiFmt(d10(e.startDate)) : '–', d: e.dueDate ? aiFmt(d10(e.dueDate)) : '–', n }));
    return true;
}

/* ═══ Einstellungen → Tab «KI-Assistent» ════════════════ */
async function renderAiPanel() {
    const box = document.getElementById('set-ai'); if (!box) return;
    const c = aiCfg();
    const gpu = await aiGpuInfo();
    const best = ('LanguageModel' in self) ? 'browser' : (gpu.ok ? 'webllm' : '');
    const na = id => id === 'browser' && aiIsIOS();
    const prov = (id, ico, rec) => `<label class="ai-prov ${c.provider === id ? 'is-on' : ''} ${na(id) ? 'is-na' : ''}">
        <input type="radio" name="aiProv" value="${id}" ${c.provider === id ? 'checked' : ''} onchange="aiSaveCfg({provider:'${id}'}); renderAiPanel()">
        <span class="ai-prov-ico"><i class="fas ${ico}"></i></span>
        <span class="ai-prov-txt"><b>${escapeHtml(_t('ai_p_' + id))}${rec ? ` <em>${escapeHtml(_t('ai_recommended'))}</em>` : ''}</b><small>${escapeHtml(na(id) ? _t('ai_p_browser_ios') : id === 'browser' ? _tf('ai_p_browser_d', { m: aiBrowserModel() }) : _t('ai_p_' + id + '_d'))}</small></span></label>`;
    /* Hinweis für iPhones ohne WebGPU (iPhone 14 und älter bzw. vor iOS 26) */
    const iosOld = aiIsIOS() && !gpu.ok;
    const iosNote = iosOld ? `<div class="ai-note is-warn"><i class="fas fa-mobile-screen"></i><div><b>${escapeHtml(_t('ai_ios_old_t'))}</b><br>${escapeHtml(_t('ai_ios_old_d'))}</div></div>` : '';
    let fields = '';
    if (c.provider === 'browser') {
        fields = `<div class="ai-note"><i class="fas fa-circle-info"></i><div>${escapeHtml(_t(aiIsEdge() ? 'ai_edge_note' : 'ai_chrome_note'))}</div></div>
            ${aiIsEdge() ? `<details class="ai-details"><summary>${escapeHtml(_t('ai_edge_ot'))}</summary>
                <p class="set-hint">${escapeHtml(_tf('ai_edge_ot_d', { o: location.origin }))}</p>
                <input type="text" id="aiOt" placeholder="Origin-Trial-Token" value="${escapeHtml(c.otToken || '')}" onchange="aiSaveCfg({otToken:this.value.trim()}); showToast(_t('ai_reload_needed'), 'info')"></details>` : ''}`;
    } else if (c.provider === 'webllm') {
        const cur = aiWlModelDef();
        fields = `<div class="ai-fields is-one"><label><span class="form-label">${escapeHtml(_t('ai_model'))}</span><select onchange="aiSaveCfg({wlModel:this.value}); renderAiPanel()">${AI_WL_MODELS.map(m => `<option value="${m.base}" ${m.base === cur.base ? 'selected' : ''}>${escapeHtml(_tf(m.key, { gb: m.gb.toString().replace('.', aiLang() === 'en' ? '.' : ',') }))}${m.big && aiIsMobile() ? ' – ' + escapeHtml(_t('ai_wl_too_big')) : ''}</option>`).join('')}</select></label></div>
            <div class="ai-note"><i class="fas fa-circle-info"></i><div>${escapeHtml(_t('ai_wl_note'))}${aiIsIOS() ? '<br>' + escapeHtml(_t('ai_wl_note_ios')) : ''}</div></div>`;
    } else if (c.provider === 'ollama') {
        fields = `<div class="ai-fields"><label><span class="form-label">${escapeHtml(_t('ai_url'))}</span><input type="text" value="${escapeHtml(c.ollamaUrl)}" onchange="aiSaveCfg({ollamaUrl:this.value.trim()||AI_DEF.ollamaUrl}); renderAiPanel()"></label>
            <label><span class="form-label">${escapeHtml(_t('ai_model'))}</span><select id="aiModelSel" onchange="aiSaveCfg({ollamaModel:this.value}); renderAiPanel()"><option>${escapeHtml(c.ollamaModel || '…')}</option></select></label></div>
            <details class="ai-details"><summary>${escapeHtml(_t('ai_setup_ollama'))}</summary><ol class="ai-steps">
                <li>${escapeHtml(_t('ai_ol_1'))}</li><li>${escapeHtml(_t('ai_ol_2'))} <code>ollama pull qwen3:4b</code></li>
                <li>${escapeHtml(_t('ai_ol_3'))} <code>setx OLLAMA_ORIGINS "${escapeHtml(location.protocol === 'file:' ? '*' : location.origin)}"</code> <button class="secondary btn-sm" onclick="copyRawPath('setx OLLAMA_ORIGINS &quot;${escapeHtml(location.protocol === 'file:' ? '*' : location.origin)}&quot;')"><i class="fas fa-copy"></i></button></li>
                <li>${escapeHtml(_t('ai_ol_4'))}</li></ol></details>
            <details class="ai-details" ${iosOld ? 'open' : ''}><summary>${escapeHtml(_t('ai_ol_phone'))}</summary><ol class="ai-steps">
                <li>${escapeHtml(_t('ai_ts_1'))}</li>
                <li>${escapeHtml(_t('ai_ts_2'))} <code>tailscale serve --bg http://localhost:11434</code> <button class="secondary btn-sm" onclick="copyRawPath('tailscale serve --bg http://localhost:11434')"><i class="fas fa-copy"></i></button></li>
                <li>${escapeHtml(_t('ai_ts_3'))}</li>
                <li>${escapeHtml(_t('ai_ts_4'))}</li></ol></details>`;
    } else {
        fields = `<div class="ai-fields"><label><span class="form-label">${escapeHtml(_t('ai_url'))}</span><input type="text" value="${escapeHtml(c.oaUrl)}" onchange="aiSaveCfg({oaUrl:this.value.trim()||AI_DEF.oaUrl}); renderAiPanel()"></label>
            <label><span class="form-label">${escapeHtml(_t('ai_model'))}</span><select id="aiModelSel" onchange="aiSaveCfg({oaModel:this.value}); renderAiPanel()"><option>${escapeHtml(c.oaModel || '…')}</option></select></label></div>
            <p class="set-hint">${escapeHtml(_t('ai_lms_hint'))}</p>`;
    }
    box.innerHTML = `<div class="ai-set">
        <div class="ai-set-head">
            <div><h4><i class="fas fa-wand-magic-sparkles"></i> ${escapeHtml(_t('ai_set_title'))}</h4><p class="set-hint">${escapeHtml(_t('ai_set_desc'))}</p></div>
            <label class="ai-switch"><input type="checkbox" ${c.enabled ? 'checked' : ''} onchange="aiToggle(this.checked)"><span></span><b>${escapeHtml(_t(c.enabled ? 'ai_on' : 'ai_off_short'))}</b></label>
        </div>
        ${iosNote}
        <div class="ai-set-body ${c.enabled ? '' : 'is-disabled'}">
            <div class="ai-set-row"><div><span class="form-label">${escapeHtml(_t('ai_addr'))}</span><p class="set-hint" style="margin:2px 0 0;">${escapeHtml(_t('ai_addr_d'))}</p></div>${aiAddrToggle()}</div>
            <span class="form-label">${escapeHtml(_t('ai_provider'))}</span>
            <div class="ai-provs">${prov('browser', 'fa-globe', best === 'browser')}${prov('webllm', 'fa-mobile-screen-button', best === 'webllm')}${prov('ollama', 'fa-server')}${prov('openai', 'fa-microchip')}</div>
            ${fields}
            <div class="ai-status" id="aiStatus"><span class="ai-dot"></span><span>${escapeHtml(_t('ai_checking'))}</span></div>
            <div class="ai-feat"><span class="form-label">${escapeHtml(_t('ai_features'))}</span><ul>${['ai_f1', 'ai_f2', 'ai_f3', 'ai_f4', 'ai_f5', 'ai_f6'].map(k => `<li>${escapeHtml(_t(k))}</li>`).join('')}</ul></div>
        </div></div>`;
    const st = await aiStatus(true);
    const el = document.getElementById('aiStatus'); if (!el) return;
    const sel = document.getElementById('aiModelSel');
    if (sel && st.models && st.models.length) { const cur = c.provider === 'ollama' ? aiCfg().ollamaModel : aiCfg().oaModel; sel.innerHTML = st.models.map(m => `<option ${m === cur ? 'selected' : ''}>${escapeHtml(m)}</option>`).join(''); }
    el.className = 'ai-status is-' + st.state;
    el.innerHTML = `<span class="ai-dot"></span><div class="ai-status-txt"><b>${escapeHtml(st.title)}</b>${st.detail ? `<small>${escapeHtml(st.detail)}</small>` : ''}<div class="ai-progress" id="aiSetBar" hidden><span></span></div></div>
        ${st.state === 'download' ? `<button class="btn-sm" onclick="aiSetDownload(this)"><i class="fas fa-download"></i> ${escapeHtml(_t('ai_dl_btn'))}</button>` : ''}
        ${st.state === 'ready' ? `<button class="secondary btn-sm" onclick="aiTest(this)"><i class="fas fa-play"></i> ${escapeHtml(_t('ai_test'))}</button>` : `<button class="secondary btn-sm" onclick="renderAiPanel()"><i class="fas fa-rotate"></i> ${escapeHtml(_t('ai_recheck'))}</button>`}`;
}
async function aiSetDownload(btn) {
    btn.disabled = true; const bar = document.getElementById('aiSetBar'); if (bar) bar.hidden = false;
    try { await aiDownloadModel(p => { if (bar) bar.firstElementChild.style.width = Math.round(p * 100) + '%'; }); showToast(_t('ai_dl_done')); }
    catch (e) { showToast(e.message || String(e), 'error'); }
    renderAiPanel();
}
async function aiTest(btn) {
    btn.disabled = true; const t0 = performance.now();
    try {
        const r = await aiGenerate({ system: 'Du bist ein Test. Antworte knapp.', user: 'Antworte nur mit dem Wort: Bereit' });
        showToast(_tf('ai_test_ok', { s: ((performance.now() - t0) / 1000).toFixed(1), r: aiClip(String(r).trim(), 40) }));
    } catch (e) { showToast(_t('ai_err') + ' ' + (e.message || e), 'error'); }
    btn.disabled = false;
}
