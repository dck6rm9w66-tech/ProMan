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

const AI_DEF = { enabled: false, provider: 'browser', ollamaUrl: 'http://localhost:11434', ollamaModel: '', oaUrl: 'http://localhost:1234/v1', oaModel: '', otToken: '' };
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

/* Status: { state: ready|download|downloading|missing|error, title, detail, models? } */
async function aiStatus(force) {
    if (AI.status && !force) return AI.status;
    const c = aiCfg();
    let st;
    try {
        if (c.provider === 'browser') {
            const p = await aiLmPick();
            if (!p) st = { state: 'missing', title: _t('ai_st_nobrowser'), detail: _t(aiIsEdge() ? 'ai_hint_edge' : 'ai_hint_chrome') };
            else if (p.avail === 'available') { AI.lmLang = p.lang; st = { state: 'ready', title: _tf('ai_st_ready', { m: aiBrowserModel() }), detail: p.lang && p.lang !== aiLang() ? _t('ai_st_lang_fallback') : '' }; }
            else if (p.avail === 'downloadable') { AI.lmLang = p.lang; st = { state: 'download', title: _t('ai_st_download'), detail: _t('ai_st_download_d') }; }
            else if (p.avail === 'downloading') { AI.lmLang = p.lang; st = { state: 'downloading', title: _t('ai_st_downloading'), detail: '' }; }
            else st = { state: 'missing', title: _t('ai_st_unavail'), detail: _t(aiIsEdge() ? 'ai_hint_edge' : 'ai_hint_hw') };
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
    const p = await aiLmPick(); if (!p) throw new Error(_t('ai_st_nobrowser'));
    const s = await LanguageModel.create(Object.assign({}, p.lang ? _lmOpts(p.lang) : {}, {
        monitor(m) { m.addEventListener('downloadprogress', e => onProgress && onProgress(e.loaded)); }
    }));
    s.destroy(); AI.status = null;
}

/* Kernaufruf: Text (oder JSON bei schema) erzeugen */
async function aiGenerate({ system, user, schema, onChunk, signal }) {
    const c = aiCfg();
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
function aiBudget() { return aiCfg().provider === 'browser' ? 5500 : 18000; }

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
    if (t.completedAt) bits.push('Erledigt am ' + aiIso(new Date(t.completedAt)));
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
function aiModelLabel() { const c = aiCfg(); return c.provider === 'browser' ? aiBrowserModel() : (c.provider === 'ollama' ? c.ollamaModel : c.oaModel) || ''; }
function aiOpen(title, body, foot) {
    const m = aiModal();
    document.getElementById('aiTitle').innerHTML = `<i class="fas fa-wand-magic-sparkles"></i> ${escapeHtml(title)}`;
    document.getElementById('aiModelChip').textContent = aiModelLabel();
    aiSet(body, foot);
    m.classList.add('active');
}
function aiSet(body, foot) {
    if (body !== undefined) document.getElementById('aiBody').innerHTML = body;
    if (foot !== undefined) { const f = document.getElementById('aiFoot'); f.innerHTML = foot || ''; f.hidden = !foot; }
}
function aiClose() { aiAbort(); const m = document.getElementById('aiModal'); if (m) m.classList.remove('active'); }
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

/* ═══ 0 · Start (✨ in der Kopfleiste) ═══════════════════ */
async function aiHome() {
    if (!(await aiReady())) return;
    const card = (ico, k, fn) => `<button type="button" class="ai-card" onclick="${fn}"><span class="ai-card-ico"><i class="fas ${ico}"></i></span><span><b>${escapeHtml(_t(k))}</b><small>${escapeHtml(_t(k + '_d'))}</small></span></button>`;
    aiOpen(_t('ai_title'), `<div class="ai-cards">
        ${card('fa-list-check', 'ai_a_tasks', 'aiTasksFromText()')}
        ${card('fa-comments', 'ai_a_ask', 'aiAskDialog()')}
        ${card('fa-file-lines', 'ai_a_week', 'aiWeeklyReport()')}
        ${(appData.projectStacks || []).length ? card('fa-layer-group', 'ai_a_stack', 'aiPickStack()') : ''}
    </div><p class="ai-privacy"><i class="fas fa-lock"></i> ${escapeHtml(_t('ai_privacy'))}</p>`, '');
}

/* ═══ 1 · Aufgaben aus Text ══════════════════════════════ */
const AI_TASK_SCHEMA = {
    type: 'object', required: ['tasks'],
    properties: { tasks: { type: 'array', maxItems: 15, items: { type: 'object', required: ['title', 'priority'], properties: {
        title: { type: 'string' }, description: { type: 'string' }, stack: { type: 'string' }, assignee: { type: 'string' }, stakeholder: { type: 'string' },
        priority: { type: 'string', enum: ['low', 'medium', 'high'] }, startDate: { type: 'string' }, dueDate: { type: 'string' }, dueTime: { type: 'string' },
        estimatedHours: { type: 'number' }, checklist: { type: 'array', maxItems: 8, items: { type: 'string' } }
    } } } }
};
let _aiTasks = [];
async function aiTasksFromText(prefill) {
    if (!(await aiReady())) return;
    aiOpen(_t('ai_a_tasks'), `<label class="ai-label" for="aiTxt">${escapeHtml(_t('ai_tasks_label'))}</label>
        <textarea id="aiTxt" class="ai-textarea" rows="7" placeholder="${escapeHtml(_t('ai_tasks_ph'))}">${escapeHtml(prefill || '')}</textarea>
        <p class="ai-tip"><i class="fas fa-lightbulb"></i> ${escapeHtml(_t('ai_tasks_tip'))}</p>`,
        `<button class="secondary" onclick="aiClose()">${escapeHtml(t('cancel'))}</button><button onclick="aiTasksRun()"><i class="fas fa-wand-magic-sparkles"></i> ${escapeHtml(_t('ai_tasks_go'))}</button>`);
    setTimeout(() => { const ta = document.getElementById('aiTxt'); if (ta) { ta.focus(); ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); aiTasksRun(); } }); } }, 80);
}
function aiTaskSystem() {
    const L = arr => arr.length ? arr.map(x => '«' + x + '»').join(', ') : '(keine)';
    return `Du bist der Assistent der Projektmanagement-App ProMan und wandelst Text in Aufgaben um.
${aiToday()} Arbeitstage sind Montag bis Freitag.
Regeln:
- Erkenne jede eigenständige Aufgabe. Ein einzelner Satz ergibt meist eine Aufgabe, eine E-Mail oder Besprechungsnotizen oft mehrere.
- title: kurz und aktiv (max. 8 Wörter), ohne Datum und ohne Personennamen.
- startDate, dueDate: nur wenn im Text genannt, immer als JJJJ-MM-TT. Relative Angaben («bis Freitag», «morgen», «nächste Woche», «Ende Monat») vom heutigen Datum aus umrechnen. «Nächste Woche» ohne Tag = Freitag der nächsten Woche. Sonst leer lassen.
- dueTime: HH:MM nur wenn eine Uhrzeit genannt ist.
- assignee: genau ein Name aus ${L((appData.users || []).map(u => u.name))}, sonst leer.
- stack: genau ein Name aus ${L((appData.projectStacks || []).map(s => s.name))}, sonst leer.
- stakeholder: genau ein Name aus ${L((appData.stakeholders || []).map(s => s.name))}, sonst leer.
- priority: «high» bei dringend/sofort/asap/wichtig, «low» bei irgendwann/optional, sonst «medium».
- estimatedHours: nur wenn ein Aufwand genannt ist (z. B. «2 Stunden» = 2, «halber Tag» = 4), sonst 0.
- checklist: konkrete Teilschritte nur, wenn sie im Text stehen (max. 8), sonst leer.
- description: 1–2 Sätze Kontext aus dem Text, sonst leer. Nichts erfinden.
Schreibe alle Texte auf ${aiLangName()}.`;
}
async function aiTasksRun() {
    const txt = (document.getElementById('aiTxt') || {}).value || '';
    if (txt.trim().length < 3) { document.getElementById('aiTxt')?.focus(); return; }
    aiRun(signal => aiGenerate({ system: aiTaskSystem(), user: 'Text:\n"""\n' + aiClip(txt, aiBudget()) + '\n"""', schema: AI_TASK_SCHEMA, signal }),
        res => { _aiTasks = aiNormTasks(res && res.tasks); aiTasksPreview(txt); }, _t('ai_tasks_busy'));
}
function aiNormTasks(list) {
    return (Array.isArray(list) ? list : []).filter(x => x && String(x.title || '').trim()).slice(0, 15).map(x => {
        const st = aiMatch(appData.projectStacks, x.stack), us = aiMatch(appData.users, x.assignee), sh = aiMatch(appData.stakeholders, x.stakeholder);
        const h = parseFloat(x.estimatedHours);
        return {
            on: true, title: aiClip(String(x.title).trim(), 120), description: String(x.description || '').trim(),
            stackId: st ? st.id : '', assigneeId: us ? us.id : '', stakeholderId: sh ? sh.id : '',
            priority: ['low', 'medium', 'high'].includes(x.priority) ? x.priority : 'medium',
            startDate: aiDate(x.startDate), dueDate: aiDate(x.dueDate), dueTime: aiTime(x.dueTime),
            hours: h > 0 && h < 1000 ? Math.round(h * 4) / 4 : 0,
            checklist: (Array.isArray(x.checklist) ? x.checklist : []).map(c => aiClip(String(c || '').trim(), 120)).filter(Boolean).slice(0, 8)
        };
    });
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
    saveToLocal(); aiClose();
    const msg = _tf(list.length === 1 ? 'ai_created1' : 'ai_created', { n: list.length });
    if (snap && typeof pmUndoToast === 'function') pmUndoToast(msg, snap); else showToast(msg);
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

/* ═══ 2 · Checkliste vorschlagen (Aufgaben-Dialog) ══════ */
const AI_CL_SCHEMA = { type: 'object', required: ['items'], properties: { items: { type: 'array', maxItems: 8, items: { type: 'object', required: ['title'], properties: { title: { type: 'string' }, hours: { type: 'number' } } } } } };
let _aiCl = [];
function aiSimilarTasks(title, excludeId, n) {
    const words = String(title || '').toLowerCase().split(/[^a-zäöüéèàç0-9]+/i).filter(w => w.length > 3);
    if (!words.length) return [];
    return (appData.tasks || []).filter(t => t.id !== excludeId && (t.checklist || []).length)
        .map(t => { const h = String(t.projectName || '').toLowerCase(); return { t, s: words.reduce((a, w) => a + (h.includes(w) ? 1 : 0), 0) + (isTaskDone(t) ? 0.3 : 0) }; })
        .filter(x => x.s >= 1).sort((a, b) => b.s - a.s).slice(0, n || 3).map(x => x.t);
}
async function aiSuggestChecklist() {
    const title = document.getElementById('t_project').value.trim();
    if (!title) { showToast(_t('ai_need_title'), 'warning'); return; }
    if (!(await aiReady())) return;
    aiOpen(_t('ai_cl_title'), '', '');
    const existing = readChecklistFromModal('#t_checklist_container').map(c => c.title).filter(Boolean);
    const desc = aiClip(aiPlain(document.getElementById('t_desc_rte').innerHTML), 1200);
    const stack = aiStackName(document.getElementById('t_projectStack').value);
    const sim = aiSimilarTasks(title, document.getElementById('taskId').value, 3);
    const user = `Aufgabe: ${title}${stack ? '\nStack/Projekt: ' + stack : ''}${desc ? '\nBeschreibung: ' + desc : ''}
Bereits vorhandene Punkte: ${existing.length ? existing.map(x => '«' + x + '»').join(', ') : '(keine)'}
${sim.length ? 'Checklisten ähnlicher Aufgaben als Orientierung:\n' + sim.map(t => '- ' + aiClip(t.projectName, 60) + ': ' + t.checklist.slice(0, 10).map(c => c.title).join('; ')).join('\n') : ''}`;
    const system = `Du schlägst für eine Aufgabe in der Projektmanagement-App ProMan konkrete, umsetzbare Checklistenpunkte vor.
- 3 bis 8 Punkte in sinnvoller Reihenfolge, je max. 8 Wörter, mit Verb (z. B. «Entwurf an Kunde senden»).
- Keine Punkte, die schon vorhanden sind. Orientiere dich an ähnlichen Aufgaben, wenn sie passen.
- hours: realistische Schätzung in Stunden (0.25 bis 8), 0 wenn unklar.
Schreibe auf ${aiLangName()}.`;
    aiRun(signal => aiGenerate({ system, user, schema: AI_CL_SCHEMA, signal }), res => {
        const ex = existing.map(x => x.toLowerCase());
        _aiCl = ((res && res.items) || []).map(x => ({ on: true, title: aiClip(String(x.title || '').trim(), 120), hours: (parseFloat(x.hours) > 0 && parseFloat(x.hours) <= 40) ? Math.round(parseFloat(x.hours) * 4) / 4 : 0 }))
            .filter(x => x.title && !ex.includes(x.title.toLowerCase())).slice(0, 8);
        aiClPreview();
    }, _t('ai_cl_busy'));
}
function aiClPreview() {
    if (!_aiCl.length) { aiSet(`<div class="ai-empty"><i class="fas fa-list-check"></i><p>${escapeHtml(_t('ai_cl_none'))}</p></div>`, `<button class="secondary" onclick="aiClose()">${escapeHtml(t('close'))}</button><button onclick="aiSuggestChecklist()"><i class="fas fa-rotate"></i> ${escapeHtml(_t('ai_again'))}</button>`); return; }
    aiSet(`<p class="ai-sub">${escapeHtml(_t('ai_cl_sub'))}</p><div class="ai-cl-list">${_aiCl.map((x, i) => `<label class="ai-cl-row">
        <input type="checkbox" class="ai-check" checked onchange="_aiCl[${i}].on=this.checked; aiClFoot()">
        <input type="text" class="ai-cl-title" value="${escapeHtml(x.title)}" oninput="_aiCl[${i}].title=this.value">
        ${x.hours ? `<span class="ai-chip"><i class="fas fa-clock"></i>${x.hours} h</span>` : ''}</label>`).join('')}</div>`);
    aiClFoot();
}
function aiClFoot() {
    const n = _aiCl.filter(x => x.on).length;
    aiSet(undefined, `<button class="secondary" onclick="aiSuggestChecklist()"><i class="fas fa-rotate"></i> ${escapeHtml(_t('ai_again'))}</button><span style="flex:1"></span>
        <button class="secondary" onclick="aiClose()">${escapeHtml(t('cancel'))}</button>
        <button ${n ? '' : 'disabled'} onclick="aiClApply()"><i class="fas fa-plus"></i> ${escapeHtml(_tf('ai_cl_apply', { n }))}</button>`);
}
function aiClApply() {
    const c = document.getElementById('t_checklist_container');
    const items = _aiCl.filter(x => x.on && x.title.trim());
    items.forEach(x => renderTaskChecklistItem(c, x.title.trim(), false, '', '', generateId(), '', x.hours ? Math.round(x.hours * 60) : null));
    try { clSumDuration(); } catch (e) {}
    aiClose();
    const added = [...c.children].slice(-items.length);
    if (typeof PM !== 'undefined' && PM.level && PM.level()) added.forEach((el, i) => PM.run(el, { opacity: [0, 1], y: [6, 0] }, { duration: 0.2, delay: i * 0.03, ease: PM.EASE_OUT }));
    if (added[0]) added[0].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    showToast(_tf('ai_cl_added', { n: items.length }));
}

/* ═══ 3 · Berichte (Stack, Woche) ═══════════════════════ */
let _aiReport = { kind: '', id: '', mode: 'status', text: '' };
const AI_REPORT_MODES = ['status', 'mail', 'short'];
function aiReportSystem(mode, scope) {
    const base = `Du schreibst für die Projektmanagement-App ProMan. ${aiToday()}
Nutze ausschliesslich die Daten unten, erfinde nichts. Daten im Format TT.MM.JJJJ. Schreibe auf ${aiLangName()}.`;
    if (mode === 'mail') return base + `
Formuliere eine kurze, freundliche E-Mail (Sie-Form) an die Projektbeteiligten zum aktuellen Stand${scope ? ' von «' + scope + '»' : ''}.
Erste Zeile: «Betreff: …». Danach Anrede, 3–6 kurze Sätze oder Stichpunkte (Erreichtes, nächste Schritte, ggf. Termine), Gruss ohne Namen.`;
    if (mode === 'short') return base + `
Fasse den Stand in höchstens 3 Sätzen zusammen: Fortschritt, wichtigster nächster Schritt, grösstes Risiko (falls vorhanden).`;
    return base + `
Erstelle einen sachlichen Statusbericht in Markdown mit diesen Abschnitten (als «## Überschrift»):
## Stand – 1–2 Sätze mit Fortschritt (z. B. «7 von 12 Aufgaben erledigt»).
## Erledigt – Stichpunkte (nur wenn vorhanden).
## Offen & nächste Schritte – Stichpunkte mit Fälligkeit und Zuständigen.
## Risiken – überfällige oder pausierte Aufgaben; weglassen, wenn keine.`;
}
function aiStackData(stackId) {
    const s = (appData.projectStacks || []).find(x => x.id === stackId); if (!s) return '';
    const ts = (appData.tasks || []).filter(t => t.projectStackId === stackId);
    const budget = aiBudget() - 800; let used = 0;
    const lines = [];
    ts.sort((a, b) => (isTaskDone(a) - isTaskDone(b)) || String(aiTaskDue(a) || '9').localeCompare(String(aiTaskDue(b) || '9')))
        .forEach((t, i) => { const l = aiTaskLine(t, '-'); if (used + l.length < budget) { lines.push(l); used += l.length; } });
    const ms = (s.checklist || []).map(c => (c.done ? '[x] ' : '[ ] ') + c.title + (c.startDate ? ' (' + String(c.startDate).slice(0, 10) + ')' : '')).slice(0, 20);
    const notes = aiClip(aiPlain(s.notes), 600);
    return `Stack: ${s.name}${s.startDate ? '\nStart: ' + String(s.startDate).slice(0, 10) : ''}${s.dueDate ? '\nEnde: ' + String(s.dueDate).slice(0, 10) : ''}
Aufgaben: ${ts.filter(isTaskDone).length} erledigt von ${ts.length}
${lines.join('\n')}${ms.length ? '\nMeilensteine:\n' + ms.join('\n') : ''}${notes ? '\nNotizen: ' + notes : ''}`;
}
function aiWeekData() {
    const now = Date.now(), wk = now - 7 * 864e5, today = aiIso(new Date()), in7 = aiIso(new Date(now + 7 * 864e5));
    const all = appData.tasks || [];
    const done = all.filter(t => isTaskDone(t) && t.completedAt && t.completedAt >= wk);
    const over = all.filter(t => !isTaskDone(t) && aiTaskDue(t) && aiTaskDue(t) < today);
    const next = all.filter(t => !isTaskDone(t) && aiTaskDue(t) && aiTaskDue(t) >= today && aiTaskDue(t) <= in7);
    const cap = (arr, n) => arr.slice(0, n).map(t => aiTaskLine(t, '-')).join('\n') || '(keine)';
    const b = Math.floor((aiBudget() - 600) / 3 / 140);
    return `Zeitraum: letzte 7 Tage und kommende 7 Tage.
Erledigt in den letzten 7 Tagen (${done.length}):\n${cap(done, b)}
Überfällig (${over.length}):\n${cap(over, b)}
Fällig in den nächsten 7 Tagen (${next.length}):\n${cap(next, b)}
Stacks:\n${aiStacksSummary()}`;
}
async function aiStackReport(stackId) {
    const id = stackId || (document.getElementById('s_id') || {}).value;
    if (!id) { showToast(_t('ai_need_saved'), 'warning'); return; }
    if (!(await aiReady())) return;
    _aiReport = { kind: 'stack', id, mode: 'status', text: '' };
    aiOpen(_tf('ai_report_stack', { n: aiStackName(id) }), '', '');
    aiReportRun();
}
function aiPickStack() {
    const rows = (appData.projectStacks || []).map(s => {
        const ts = (appData.tasks || []).filter(t => t.projectStackId === s.id);
        return `<button type="button" class="ai-ref" onclick="aiStackReport('${s.id}')"><i class="fas fa-layer-group"></i><span class="ai-ref-t">${escapeHtml(s.name || '')}</span><span class="ai-ref-d">${escapeHtml(_tf('ai_open_of', { o: ts.filter(t => !isTaskDone(t)).length, n: ts.length }))}</span><i class="fas fa-arrow-right ai-ref-go"></i></button>`;
    }).join('');
    aiOpen(_t('ai_a_stack'), `<div class="ai-stack-list">${rows}</div>`, `<button class="secondary" onclick="aiHome()"><i class="fas fa-arrow-left"></i> ${escapeHtml(_t('ai_back'))}</button>`);
}
async function aiWeeklyReport() {
    if (!(await aiReady())) return;
    _aiReport = { kind: 'week', id: '', mode: 'status', text: '' };
    aiOpen(_t('ai_a_week'), '', '');
    aiReportRun();
}
function aiReportModes() {
    return `<div class="ai-seg" role="tablist">${AI_REPORT_MODES.map(m => `<button type="button" role="tab" class="ai-seg-btn ${_aiReport.mode === m ? 'is-on' : ''}" onclick="_aiReport.mode='${m}'; aiReportRun()">${escapeHtml(_t('ai_mode_' + m))}</button>`).join('')}</div>`;
}
function aiReportRun() {
    aiAbort(); AI.ctl = new AbortController(); const ctl = AI.ctl;
    const scope = _aiReport.kind === 'stack' ? aiStackName(_aiReport.id) : '';
    const data = _aiReport.kind === 'stack' ? aiStackData(_aiReport.id) : aiWeekData();
    aiSet(aiReportModes() + `<div class="ai-out" id="aiOut">${aiLoadingHtml(_t('ai_report_busy'))}</div>`, `<button class="secondary" onclick="aiClose()">${escapeHtml(t('cancel'))}</button>`);
    let first = true;
    aiGenerate({ system: aiReportSystem(_aiReport.mode, scope), user: 'Daten:\n' + data, signal: ctl.signal, onChunk: full => {
        const out = document.getElementById('aiOut'); if (!out || ctl.signal.aborted) return;
        if (first) { out.classList.add('is-stream'); first = false; }
        out.innerHTML = aiMd(full);
    } }).then(text => {
        if (ctl.signal.aborted) return;
        _aiReport.text = String(text || '').trim();
        const out = document.getElementById('aiOut'); if (out) { out.classList.remove('is-stream'); out.innerHTML = aiMd(_aiReport.text); }
        aiSet(undefined, `<button class="secondary" onclick="aiReportRun()"><i class="fas fa-rotate"></i> ${escapeHtml(_t('ai_again'))}</button><span style="flex:1"></span>
            <button class="secondary" onclick="aiReportMail()"><i class="fas fa-envelope"></i> ${escapeHtml(_t('ai_as_mail'))}</button>
            <button onclick="aiCopy(_aiReport.text)"><i class="fas fa-copy"></i> ${escapeHtml(_t('ai_copy'))}</button>`);
    }).catch(e => { if (!ctl.signal.aborted) aiSet(aiReportModes() + aiErrHtml(e), `<button class="secondary" onclick="aiClose()">${escapeHtml(t('close'))}</button>`); })
      .finally(() => { if (AI.ctl === ctl) AI.ctl = null; });
}
function aiStripMd(s) { return String(s || '').replace(/^#{1,4}\s+/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^[*•]\s+/gm, '- '); }
function aiCopy(text) { const v = aiStripMd(text); (navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => showToast(_t('ai_copied'))).catch(() => copyRawPath(v, _t('ai_copied'))); }
function aiReportMail() {
    let txt = aiStripMd(_aiReport.text), subject = _aiReport.kind === 'stack' ? aiStackName(_aiReport.id) : _t('ai_a_week');
    const m = txt.match(/^\s*(Betreff|Subject|Objet)\s*:\s*(.+)$/im);
    if (m) { subject = m[2].trim(); txt = txt.replace(m[0], '').trim(); }
    const sh = _aiReport.kind === 'stack' ? (appData.stakeholders || []).find(x => x.id === ((appData.projectStacks || []).find(s => s.id === _aiReport.id) || {}).stakeholderId) : null;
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
Schreibe auf ${aiLangName()}.`;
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
async function aiAskDialog(prefill) {
    if (!(await aiReady())) return;
    const sugg = ['ai_q1', 'ai_q2', 'ai_q3'].map(k => `<button type="button" class="ai-sugg" onclick="document.getElementById('aiQ').value=this.textContent; aiAskRun()">${escapeHtml(_t(k))}</button>`).join('');
    aiOpen(_t('ai_a_ask'), `<div class="ai-ask"><input type="text" id="aiQ" class="ai-q" placeholder="${escapeHtml(_t('ai_ask_ph'))}" value="${escapeHtml(prefill || '')}" onkeydown="if(event.key==='Enter'){event.preventDefault(); aiAskRun();}">
        <button class="ai-q-go" onclick="aiAskRun()" aria-label="${escapeHtml(_t('ai_ask_go'))}"><i class="fas fa-arrow-up"></i></button></div>
        <div class="ai-suggs">${sugg}</div><div id="aiAskOut"></div>`, '');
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
        _aiDoc.items = ((res && res.items) || []).map(x => ({ on: true, title: aiClip(String(x.title || '').trim(), 120), dueDate: aiDate(x.dueDate) })).filter(x => x.title);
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
function aiRwRun() {
    aiAbort(); AI.ctl = new AbortController(); const ctl = AI.ctl;
    const modes = `<div class="ai-seg ai-seg-wrap" role="tablist">${AI_RW_MODES.map(m => `<button type="button" class="ai-seg-btn ${_aiRw.mode === m ? 'is-on' : ''}" onclick="_aiRw.mode='${m}'; aiRwRun()">${escapeHtml(_t('ai_rw_' + m))}</button>`).join('')}</div>`;
    const instr = {
        improve: `Verbessere Rechtschreibung, Grammatik und Lesbarkeit. Inhalt und Ton beibehalten. Schreibe auf ${aiLangName()}.`,
        shorter: `Kürze den Text auf das Wesentliche (etwa die Hälfte). Schreibe auf ${aiLangName()}.`,
        bullets: `Wandle den Text in übersichtliche Stichpunkte («- ») um. Schreibe auf ${aiLangName()}.`,
        formal: `Formuliere den Text höflich und professionell (Sie-Form). Schreibe auf ${aiLangName()}.`,
        en: 'Übersetze den Text ins Englische.', fr: 'Übersetze den Text ins Französische.', de: 'Übersetze den Text ins Deutsche (Schweizer Rechtschreibung: «ss» statt «ß»).'
    }[_aiRw.mode];
    aiSet(modes + `<div class="ai-out" id="aiOut">${aiLoadingHtml(_t('ai_rw_busy'))}</div>`, `<button class="secondary" onclick="aiClose()">${escapeHtml(t('cancel'))}</button>`);
    aiGenerate({ system: `Du bist ein Schreibassistent. ${instr} Gib nur den fertigen Text zurück, ohne Einleitung oder Kommentar.`, user: aiClip(_aiRw.src, aiBudget()), signal: ctl.signal,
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

/* ═══ Einstellungen → Tab «KI-Assistent» ════════════════ */
async function renderAiPanel() {
    const box = document.getElementById('set-ai'); if (!box) return;
    const c = aiCfg();
    const prov = (id, ico, rec) => `<label class="ai-prov ${c.provider === id ? 'is-on' : ''}">
        <input type="radio" name="aiProv" value="${id}" ${c.provider === id ? 'checked' : ''} onchange="aiSaveCfg({provider:'${id}'}); renderAiPanel()">
        <span class="ai-prov-ico"><i class="fas ${ico}"></i></span>
        <span class="ai-prov-txt"><b>${escapeHtml(_t('ai_p_' + id))}${rec ? ` <em>${escapeHtml(_t('ai_recommended'))}</em>` : ''}</b><small>${escapeHtml(id === 'browser' ? _tf('ai_p_browser_d', { m: aiBrowserModel() }) : _t('ai_p_' + id + '_d'))}</small></span></label>`;
    let fields = '';
    if (c.provider === 'browser') {
        fields = `<div class="ai-note"><i class="fas fa-circle-info"></i><div>${escapeHtml(_t(aiIsEdge() ? 'ai_edge_note' : 'ai_chrome_note'))}</div></div>
            ${aiIsEdge() ? `<details class="ai-details"><summary>${escapeHtml(_t('ai_edge_ot'))}</summary>
                <p class="set-hint">${escapeHtml(_tf('ai_edge_ot_d', { o: location.origin }))}</p>
                <input type="text" id="aiOt" placeholder="Origin-Trial-Token" value="${escapeHtml(c.otToken || '')}" onchange="aiSaveCfg({otToken:this.value.trim()}); showToast(_t('ai_reload_needed'), 'info')"></details>` : ''}`;
    } else if (c.provider === 'ollama') {
        fields = `<div class="ai-fields"><label><span class="form-label">${escapeHtml(_t('ai_url'))}</span><input type="text" value="${escapeHtml(c.ollamaUrl)}" onchange="aiSaveCfg({ollamaUrl:this.value.trim()||AI_DEF.ollamaUrl}); renderAiPanel()"></label>
            <label><span class="form-label">${escapeHtml(_t('ai_model'))}</span><select id="aiModelSel" onchange="aiSaveCfg({ollamaModel:this.value}); renderAiPanel()"><option>${escapeHtml(c.ollamaModel || '…')}</option></select></label></div>
            <details class="ai-details"><summary>${escapeHtml(_t('ai_setup_ollama'))}</summary><ol class="ai-steps">
                <li>${escapeHtml(_t('ai_ol_1'))}</li><li>${escapeHtml(_t('ai_ol_2'))} <code>ollama pull qwen3:4b</code></li>
                <li>${escapeHtml(_t('ai_ol_3'))} <code>setx OLLAMA_ORIGINS "${escapeHtml(location.protocol === 'file:' ? '*' : location.origin)}"</code> <button class="secondary btn-sm" onclick="copyRawPath('setx OLLAMA_ORIGINS &quot;${escapeHtml(location.protocol === 'file:' ? '*' : location.origin)}&quot;')"><i class="fas fa-copy"></i></button></li>
                <li>${escapeHtml(_t('ai_ol_4'))}</li></ol></details>`;
    } else {
        fields = `<div class="ai-fields"><label><span class="form-label">${escapeHtml(_t('ai_url'))}</span><input type="text" value="${escapeHtml(c.oaUrl)}" onchange="aiSaveCfg({oaUrl:this.value.trim()||AI_DEF.oaUrl}); renderAiPanel()"></label>
            <label><span class="form-label">${escapeHtml(_t('ai_model'))}</span><select id="aiModelSel" onchange="aiSaveCfg({oaModel:this.value}); renderAiPanel()"><option>${escapeHtml(c.oaModel || '…')}</option></select></label></div>
            <p class="set-hint">${escapeHtml(_t('ai_lms_hint'))}</p>`;
    }
    box.innerHTML = `<div class="ai-set">
        <div class="ai-set-head">
            <div><h4><i class="fas fa-wand-magic-sparkles"></i> ${escapeHtml(_t('ai_set_title'))}</h4><p class="set-hint">${escapeHtml(_t('ai_set_desc'))}</p></div>
            <label class="ai-switch"><input type="checkbox" ${c.enabled ? 'checked' : ''} onchange="aiSaveCfg({enabled:this.checked}); renderAiPanel()"><span></span><b>${escapeHtml(_t(c.enabled ? 'ai_on' : 'ai_off_short'))}</b></label>
        </div>
        <div class="ai-set-body ${c.enabled ? '' : 'is-disabled'}">
            <span class="form-label">${escapeHtml(_t('ai_provider'))}</span>
            <div class="ai-provs">${prov('browser', 'fa-globe', true)}${prov('ollama', 'fa-server')}${prov('openai', 'fa-microchip')}</div>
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
