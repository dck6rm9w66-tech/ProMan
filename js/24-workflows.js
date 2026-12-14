/* ProMan · Workflows inkl. Hintergrundprüfung */

// --- 5.1 WORKFLOW LOGIC ---
/* Bringt einen gespeicherten Workflow in eine vollständige, sichere Form.
   Unvollständige Einträge (ältere Versionen, Teil-Importe) haben bisher das
   Rendern der GANZEN Liste abstürzen lassen – dadurch war kein Workflow sichtbar. */
function wfNormalize(wf) {
    const w = (wf && typeof wf === 'object') ? wf : {};
    if (!w.id) w.id = generateId();
    if (typeof w.name !== 'string') w.name = String(w.name || 'Workflow');
    if (typeof w.trigger !== 'string') w.trigger = '';
    if (w.triggerValue === undefined || w.triggerValue === null) w.triggerValue = '';
    w.conditionLogic = (w.conditionLogic === 'OR') ? 'OR' : 'AND';
    if (!Array.isArray(w.conditions)) w.conditions = [];
    if (!Array.isArray(w.actions)) w.actions = [];
    w.conditions = w.conditions.filter(c => c && typeof c === 'object').map(c => ({
        field: String(c.field || ''), operator: String(c.operator || '='), value: (c.value === undefined || c.value === null) ? '' : c.value
    }));
    w.actions = w.actions.filter(a => a && typeof a === 'object').map(a => ({
        type: String(a.type || ''), value: (a.value === undefined || a.value === null) ? '' : a.value
    }));
    /* Quartals-/Jahresberichte gibt es nicht mehr (zu viel Text für lokale KI) → Monatsbericht */
    w.actions.forEach(a => { if (a.type === 'ai_period' && /^(quarter|year):/.test(String(a.value))) a.value = String(a.value).replace(/^(quarter|year):/, 'month:'); });
    w.active = (w.active === undefined) ? true : !!w.active;
    return w;
}
/* Alle gespeicherten Workflows einmalig säubern und zurückgeben */
function wfAll() {
    if (!appData.settings) appData.settings = {};
    if (!Array.isArray(appData.settings.workflows)) appData.settings.workflows = [];
    appData.settings.workflows = appData.settings.workflows.map(wfNormalize);
    return appData.settings.workflows;
}
/* Beschriftung des Auslösers */
function wfTriggerLabel(wf) {
    const map = { task_created: 'wf_t_t_created', task_updated: 'wf_t_t_updated', task_paused: 'wf_t_t_paused', task_resumed: 'wf_t_t_resumed',
        task_completed: 'wf_t_t_comp', stack_created: 'wf_t_s_created', stack_updated: 'wf_t_s_updated', stack_paused: 'wf_t_s_paused',
        stack_resumed: 'wf_t_s_resumed', stack_completed: 'wf_t_s_comp', entity_exists: 'wf_t_entity_exists' };
    if (wf.trigger === 'task_status_changed') { const st = appData.statuses.find(s => s.id === wf.triggerValue); return `${t('wf_t_t_status')} ${st ? (st.id === 'done' ? t('col_completed') : st.title) : (wf.triggerValue || '')}`; }
    return map[wf.trigger] ? t(map[wf.trigger]) : '';
}

/* ── Workflows in ganzen Sätzen (Container in Verwaltung › Workflows) ── */
function wfScopeOf(wf) { const tr = (wf && wf.trigger) || ''; return tr.startsWith('task_') ? 'task' : tr.startsWith('stack_') ? 'stack' : 'both'; }
const wfCap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
function wfJoin(parts, conj) { if (parts.length <= 1) return parts.join(''); return parts.slice(0, -1).join(', ') + conj + parts[parts.length - 1]; }
const wfLang = () => (appData.settings && appData.settings.language) || 'de';
function wfFmtNum(v) { const n = parseFloat(v); const L = wfLang(); return isNaN(n) ? String(v) : n.toLocaleString(L === 'en' ? 'en-US' : L === 'fr' ? 'fr-CH' : 'de-CH', { maximumFractionDigits: 2 }); }
/* Anzeigewert einer Bedingung (Namen statt IDs, Einheiten) */
function wfValueLabel(field, v) {
    const unknown = _t('wfs_unknown');
    switch (field) {
        case 'priority': return ({ low: t('prio_low'), medium: t('prio_med'), high: t('prio_high') })[v] || v;
        case 'status': { const s = appData.statuses.find(x => x.id === v); return s ? statusTitle(s) : unknown; }
        case 'bucket': return v || unknown;
        case 'assigneeId': { const u = appData.users.find(x => x.id === v); return u ? u.name : unknown; }
        case 'stakeholderId': { const s = appData.stakeholders.find(x => x.id === v); return s ? s.name : unknown; }
        case 'projectStackId': { const s = appData.projectStacks.find(x => x.id === v); return s ? s.name : unknown; }
        case 'recurrence': return ({ none: '–', daily: _t('daily'), weekly: _t('weekly'), monthly: _t('monthly'), yearly: _t('yearly') })[v] || v;
        case 'deadlineRisk': { const d = FC_RISK_DEFS().find(x => x[0] === v); return d ? d[1] : v; }
    }
    if (['estimatedTime', 'spentTime', 'spentTime_thisWeek', 'effort_remaining'].includes(field)) return `${wfFmtNum(v)} ${_t('wfs_unit_h')}`;
    if (['checklistDone', 'budgetRemainingPct', 'budgetConsumedPct'].includes(field)) return `${wfFmtNum(v)} %`;
    if (field === 'duration_days') return `${wfFmtNum(v)} ${_t('wfs_unit_days')}`;
    if (getWfFieldType(field) === 'number') return wfFmtNum(v);
    return String(v == null ? '' : v);
}
function wfConditionSentence(c, scope) {
    const f = c.field, op = c.operator, type = getWfFieldType(f);
    const s = _t('wfs_s_' + f) || f, e = _t('wfs_e_' + (scope || 'both'));
    const val = (op === 'date_equals' && c.value) ? new Date(c.value + 'T00:00').toLocaleDateString(wfLang() === 'en' ? 'en-GB' : wfLang() === 'fr' ? 'fr-CH' : 'de-CH') : wfValueLabel(f, c.value);
    const tf = (k, extra) => _tf(k, Object.assign({ s, e, v: val }, extra || {}));
    if (type === 'boolean') return tf(`wfs_b_${f}_${op === 'is_true' ? 1 : 0}`);
    if (type === 'risk') return tf({ equals: 'wfs_o_risk_eq', not_equals: 'wfs_o_risk_neq', risk_min: 'wfs_o_risk_min', not_empty: 'wfs_o_risk_any', is_empty: 'wfs_o_risk_none' }[op] || 'wfs_o_risk_eq');
    if (type === 'since' || type === 'until') return tf('wfs_o_' + op);
    if (type === 'clock') return wfClockSentence(c);
    const map = {
        equals: type === 'text' ? 'wfs_o_eq_text' : type === 'number' ? 'wfs_o_eq_num' : 'wfs_o_eq',
        not_equals: type === 'text' ? 'wfs_o_neq_text' : type === 'number' ? 'wfs_o_neq_num' : 'wfs_o_neq',
        contains: 'wfs_o_contains', not_contains: 'wfs_o_ncontains',
        is_empty: type === 'text' ? 'wfs_o_empty' : type === 'number' ? 'wfs_o_empty_zero' : 'wfs_o_unset',
        not_empty: type === 'text' ? 'wfs_o_nempty' : 'wfs_o_set',
        greater_than: 'wfs_o_gt', less_than: 'wfs_o_lt',
        date_past: 'wfs_o_past', date_future: 'wfs_o_future', date_less: 'wfs_o_less_days', date_more: 'wfs_o_more_days', date_equals: 'wfs_o_exact_date',
    };
    return tf(map[op] || 'wfs_o_eq');
}
/* Alle Bedingungen als ein Satz, verbunden mit „und" bzw. „oder" */
function wfConditionsText(wf, from = 0) {
    const conds = (wf.conditions || []).filter(c => c && c.field).slice(from);
    if (!conds.length) return '';
    const parts = conds.map(c => { try { return wfConditionSentence(c, wfScopeOf(wf)); } catch (e) { return c.field; } });
    return wfCap(wfJoin(parts, _t(wf.conditionLogic === 'OR' ? 'wfs_or' : 'wfs_and'))) + '.';
}
function wfActionSentence(a) {
    const v = a.value == null ? '' : String(a.value).trim(); const type = a.type;
    const k = 'wfs_a_' + type;
    if (type === 'set_status') {
        const s = appData.statuses.find(x => x.id === v);
        const label = s ? statusTitle(s) : ({ active: t('stack_status_active'), paused: t('status_paused'), completed: t('stack_status_completed') })[v] || v;
        return _tf(k, { v: label });
    }
    if (type === 'set_priority') return _tf(k, { v: wfValueLabel('priority', v) });
    if (type === 'set_assignee') return v ? _tf(k, { v: wfValueLabel('assigneeId', v) }) : _t(k + '_0');
    if (type === 'set_bucket') return v ? _tf(k, { v }) : _t(k + '_0');
    if (type === 'set_stakeholder') return v ? _tf(k, { v: wfValueLabel('stakeholderId', v) }) : _t(k + '_0');
    if (['set_due_rel', 'add_est', 'set_est'].includes(type)) return _tf(k, { v: wfFmtNum(v || 0) });
    if (['set_start_tdy', 'clear_due'].includes(type)) return _t(k);
    const P = wfActParts(a.value);
    const dest = (d, m) => (d === 'bell' ? _t('wf_dest_bell') : d === 'mail' ? (m ? _tf('wfs_dest_mail', { v: m }) : _t('wf_dest_mail')) : d === 'mail_sh' ? _t('wf_dest_mail_sh') : _t('wf_dest_note')).replace(/^→\s*/, '');
    if (type === 'set_pause') return _t(v === 'resume' ? 'wfs_a_resume' : 'wfs_a_pause');
    if (type === 'set_recurrence') return v && v !== 'none' ? _tf(k, { v: t(v) }) : _t(k + '_0');
    if (type === 'move_stack') return v ? _tf(k, { v: wfValueLabel('projectStackId', v) }) : _t(k + '_0');
    if (type === 'shift_due' || type === 'shift_dates') { const n = parseFloat(v) || 0; return _tf(n < 0 ? k + '_neg' : k, { v: wfFmtNum(Math.abs(n)) }); }
    if (type === 'set_start_rel') return _tf(k, { v: wfFmtNum(v || 0) });
    if (['clear_start', 'cl_check_all', 'cl_reset', 'duplicate', 'start_timer', 'stop_timer', 'ai_tasks'].includes(type)) return _t(k);
    if (type === 'create_followup') return v && v !== '0' ? _tf(k, { v }) : _t(k + '_0');
    if (type === 'ai_checklist') return _t(P[0] === 'past' ? 'wfs_a_ai_checklist_past' : k);
    if (type === 'plan_dates') return _t(P[0] === 'all' ? 'wfs_a_plan_dates_all' : k);
    if (type === 'ai_report') return _tf(k, { m: _t('ai_mode_' + (P[0] || 'status')), d: dest(P[1], P[2]) });
    if (type === 'ai_period') { const o = wfPeriodOpts().find(x => x[0] === (P[0] || 'week:0')); return _tf(k, { p: o ? o[1] : P[0], s: _t({ sh: 'wf_scope_sh', bucket: 'wf_scope_bk' }[(P[2] === 'mail_sh' && (P[1] || 'all') === 'all') ? 'sh' : P[1]] || 'wf_scope_all'), d: dest(P[2] || 'bell', P[3]) }); }
    if (type === 'ai_rewrite') return _tf(k, { m: _t('ai_rw_' + (P[0] || 'improve')) });
    if (type === 'ai_docs') return _tf(k, { d: dest(P[0], P[1]) });
    if (type === 'ai_ask') return _tf(k, { v: P[0] || '…', d: dest(P[1], P[2]) });
    if (type === 'send_email') {
        const [mail, msg] = v.includes('|||') ? v.split('|||') : ['', v];
        if (!mail) return _t(k + '_0');
        return msg ? _tf(k + '_msg', { v: mail, m: msg }) : _tf(k, { v: mail });
    }
    if (_t(k + '_0') !== k + '_0') return v ? _tf(k, { v }) : _t(k + '_0');
    return _tf(k, { v });
}
function wfActionsText(wf) { return (wf.actions || []).map(a => { try { return wfActionSentence(a); } catch (e) { return a.type; } }).join(' '); }

/* ── Betroffene Aufgaben und Stacks ────────────────────────────────
   Betroffen = passt auf Auslöser-Art und Bedingungen. Auslöser, die einen Zustand meinen, grenzen
   zusätzlich ein (abgeschlossen, pausiert, Status X) – sonst wären bei einem Workflow ohne Bedingung
   z. B. „Aufgabe wird abgeschlossen" alle Aufgaben betroffen. */
function wfAffected(wf) {
    const out = { tasks: [], stacks: [] }; const tr = wf.trigger || '';
    if (wfIsClockOnly(wf)) return out;   /* zeitgesteuert: läuft einmal, betrifft kein Element */
    const scope = tr.startsWith('task_') ? 'task' : tr.startsWith('stack_') ? 'stack' : 'both';
    const pass = (e) => { try { return evaluateConditions(e, wf.conditions, wf.conditionLogic); } catch (err) { return false; } };
    if (scope !== 'stack') (appData.tasks || []).forEach(x => {
        if (tr === 'task_completed' && !isTaskDone(x)) return;
        if (tr === 'task_paused' && !x.isPaused) return;
        if (tr === 'task_status_changed' && wf.triggerValue && x.status !== wf.triggerValue) return;
        if (pass(x)) out.tasks.push(x);
    });
    if (scope !== 'task') (appData.projectStacks || []).forEach(x => {
        if (tr === 'stack_completed' && x.status !== 'completed') return;
        if (tr === 'stack_paused' && x.status !== 'paused') return;
        if (pass(x)) out.stacks.push(x);
    });
    return out;
}
/* „Neu betroffen" = seit dem letzten Klick auf den Container hinzugekommen.
   Merkliste je Workflow in appData.settings.wfSeen; neue Workflows, geänderte Bedingungen und
   inaktive Workflows übernehmen den aktuellen Stand still (kein Punkt-Gewitter). */
function wfSeenStore() { if (!appData.settings.wfSeen || typeof appData.settings.wfSeen !== 'object') appData.settings.wfSeen = {}; return appData.settings.wfSeen; }
function wfSeenSig(wf) { try { return JSON.stringify([wf.trigger, wf.triggerValue || '', wf.conditionLogic || 'AND', wf.conditions || []]); } catch (e) { return ''; } }
function wfAffKeys(aff) { return aff.tasks.map(x => 't:' + x.id).concat(aff.stacks.map(x => 's:' + x.id)); }
function wfNewKeys(wf, aff, changes) {
    const store = wfSeenStore(); const keys = wfAffKeys(aff); const sig = wfSeenSig(wf);
    let e = store[wf.id];
    if (!e || e.sig !== sig || !wf.active) {
        const same = e && e.sig === sig && e.ids.length === keys.length && keys.every(k => e.ids.includes(k));
        if (!same) { store[wf.id] = { sig, ids: keys }; changes.n++; }
        return [];
    }
    /* Elemente, die nicht mehr betroffen sind, vergessen – kommen sie wieder, gelten sie als neu */
    const kept = e.ids.filter(k => keys.includes(k));
    if (kept.length !== e.ids.length) { e.ids = kept; changes.n++; }
    return keys.filter(k => !e.ids.includes(k));
}
/* Alle Workflows auswerten: { wf, aff, fresh:Set } */
function wfOverview() {
    const changes = { n: 0 };
    const res = wfAll().map(wf => { const aff = wfAffected(wf); return { wf, aff, fresh: new Set(wfNewKeys(wf, aff, changes)) }; });
    /* gelöschte Workflows aus der Merkliste entfernen */
    const store = wfSeenStore(); Object.keys(store).forEach(id => { if (!res.some(r => r.wf.id === id)) { delete store[id]; changes.n++; } });
    if (changes.n) saveToLocal(true);
    return res;
}
function wfNewTotal() { return wfOverview().reduce((sum, r) => sum + r.fresh.size, 0); }

/* Container angeklickt → aktuellen Stand als gesehen merken */
function wfOpenContainer(id) {
    const wf = wfAll().find(w => w.id === id); if (!wf) return;
    const keys = wfAffKeys(wfAffected(wf)); const store = wfSeenStore(); const e = store[id];
    if (e && e.sig === wfSeenSig(wf) && keys.every(k => e.ids.includes(k))) return;
    store[id] = { sig: wfSeenSig(wf), ids: keys }; saveToLocal(true);
    const card = document.querySelector(`.wfv-card[data-wf="${id}"]`);
    if (card) { card.querySelectorAll('.wfv-badge').forEach(x => x.remove()); card.querySelectorAll('.wfv-chip.is-new').forEach(x => x.classList.remove('is-new')); }
    wfUpdateNavBadge();
}
/* Roter Punkt am Menüpunkt (Schiene, Tableiste) und an der Linse „Workflows" */
function wfUpdateNavBadge() {
    let total = 0;
    try { if (typeof viewAllowed !== 'function' || viewAllowed('workflows')) total = wfNewTotal(); } catch (e) { total = 0; }
    const places = (typeof window.wkPlacesWithView === 'function') ? window.wkPlacesWithView('workflows') : [];
    const sel = places.map(k => `[data-wkplace="${k}"]`).concat(['.wk-lens[data-wklens="workflows"]']).join(',');
    document.querySelectorAll('.wk-nav-dot').forEach(x => x.remove());
    if (!total) return;
    document.querySelectorAll(sel).forEach(el => el.insertAdjacentHTML('beforeend', `<span class="wk-nav-dot" title="${escapeHtml(_tf('wfv_new_n', { n: total }))}">${total > 99 ? '99+' : total}</span>`));
}

/* ── Sortierung der Workflow-Kacheln: Manuell (Reihenfolge der Liste, per Ziehen) oder Name ── */
function wfSortMode() { return (appData.settings && appData.settings.wfSort) === 'name' ? 'name' : 'manual'; }
function wfSetSort(mode) {
    if (wfSortMode() === mode) return;
    appData.settings.wfSort = mode === 'name' ? 'name' : 'manual';
    saveToLocal(true); renderView();
}
/* Ziehen wie bei den Hub-Widgets: Maus ab 6 px Bewegung, Touch nach kurzem Gedrückthalten.
   Knöpfe und Chips bleiben normal klickbar. Ziehen bei «Name» stellt auf «Manuell» um. */
let wfDrag = null;
function wfCardPointerDown(ev) {
    if (wfDrag || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    if (ev.target.closest('button, a, input, select, textarea, label, .wfv-chip, .wfv-more')) return;
    const card = ev.currentTarget, grid = document.getElementById('wfvGrid');
    if (!grid || !grid.classList.contains('wfv-sortable') || card.parentNode !== grid) return;
    const sx = ev.clientX, sy = ev.clientY, touch = ev.pointerType !== 'mouse';
    if (!touch) ev.preventDefault();   /* keine Textauswahl beim Ziehen */
    let timer = null;
    const cleanup = () => {
        clearTimeout(timer);
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', cleanup);
        document.removeEventListener('pointercancel', cleanup);
    };
    const start = (e) => { cleanup(); wfBeginDrag(card, grid, ev.pointerId, touch); if (e) wfDragMove(e); };
    const onMove = (e) => {
        const d = Math.hypot(e.clientX - sx, e.clientY - sy);
        if (touch) { if (d > 8) cleanup(); return; }   /* Finger bewegt → Scrollen, kein Ziehen */
        if (d >= 6) start(e);
    };
    if (touch) timer = setTimeout(() => { start(null); try { navigator.vibrate && navigator.vibrate(15); } catch (x) {} }, 420);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', cleanup);
    document.addEventListener('pointercancel', cleanup);
}
function wfNoScroll(e) { if (wfDrag) e.preventDefault(); }
function wfBeginDrag(card, grid, pointerId, touch) {
    wfDrag = { card, grid, moved: false, touch };
    window.__wfDraggedAt = Date.now();
    card.classList.add('wfv-dragging'); document.body.classList.add('hw-dragging-on');
    try { card.setPointerCapture(pointerId); } catch (e) {}
    document.addEventListener('pointermove', wfDragMove);
    document.addEventListener('pointerup', wfDragEnd);
    document.addEventListener('pointercancel', wfDragEnd);
    if (touch) document.addEventListener('touchmove', wfNoScroll, { passive: false });
}
function wfDragMove(ev) {
    if (!wfDrag) return;
    const el = document.elementFromPoint(ev.clientX, ev.clientY);
    const over = el && el.closest ? el.closest('.wfv-card') : null;
    if (!over || over === wfDrag.card || over.parentNode !== wfDrag.grid) return;
    const r = (typeof hwLayoutRect === 'function' ? hwLayoutRect : (x => x.getBoundingClientRect()))(over);
    const me = (typeof hwLayoutRect === 'function' ? hwLayoutRect : (x => x.getBoundingClientRect()))(wfDrag.card);
    const sameRow = Math.abs(r.top - me.top) < 8;
    const after = sameRow ? (ev.clientX > r.left + r.width / 2) : (ev.clientY > r.top + r.height / 2);
    const ref = after ? over.nextSibling : over;
    if (ref === wfDrag.card || wfDrag.card.nextSibling === ref) return;
    const mutate = () => wfDrag.grid.insertBefore(wfDrag.card, ref);
    if (typeof PM !== 'undefined' && PM.flipChildren) PM.flipChildren(wfDrag.grid, mutate, wfDrag.card); else mutate();
    wfDrag.moved = true;
}
function wfDragEnd() {
    window.__wfDraggedAt = Date.now();   /* der folgende Klick öffnet nicht den Editor */
    document.removeEventListener('pointermove', wfDragMove);
    document.removeEventListener('pointerup', wfDragEnd);
    document.removeEventListener('pointercancel', wfDragEnd);
    document.removeEventListener('touchmove', wfNoScroll);
    if (!wfDrag) return;
    const d = wfDrag; wfDrag = null;
    d.card.classList.remove('wfv-dragging'); document.body.classList.remove('hw-dragging-on');
    if (!d.moved) return;
    const order = [...d.grid.querySelectorAll('.wfv-card[data-wf]')].map(c => c.dataset.wf);
    const list = wfAll();
    list.sort((a, b) => { const ia = order.indexOf(a.id), ib = order.indexOf(b.id); return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib); });
    const wasName = wfSortMode() === 'name';
    appData.settings.wfSort = 'manual';
    saveToLocal(true);
    if (wasName) { showToast(_t('wfv_sort_switched')); renderView(); }
}

/* ── Ansicht Verwaltung › Workflows ───────────────────────────── */
const _wfvExpanded = new Set();
function wfvToggleMore(id, ev) { if (ev) ev.stopPropagation(); _wfvExpanded.has(id) ? _wfvExpanded.delete(id) : _wfvExpanded.add(id); wfOpenContainer(id); renderView(); }
function renderWorkflowsView(c) {
    const admin = (typeof acEnabled !== 'function' || !acEnabled() || acIsAdmin());
    const rows = wfOverview();
    const sortMode = wfSortMode();
    if (sortMode === 'name') rows.sort((a, b) => String(a.wf.name || '').localeCompare(String(b.wf.name || ''), undefined, { numeric: true, sensitivity: 'base' }));
    let html = `<div class="wfv">
        <div class="wfv-head">
            <p>${t('wf_desc')}</p>
            <div class="wfv-head-r">
                ${rows.length > 1 ? `<div class="wfv-sort" role="radiogroup" aria-label="${_t('wfv_sort')}"><span class="wfv-sort-l"><i class="fas fa-arrow-down-short-wide"></i> ${_t('wfv_sort')}</span>
                    <button type="button" class="secondary ${sortMode === 'manual' ? 'on' : ''}" role="radio" aria-checked="${sortMode === 'manual'}" onclick="wfSetSort('manual')" title="${escapeHtml(_t('wfv_sort_manual_t'))}">${_t('wfv_sort_manual')}</button>
                    <button type="button" class="secondary ${sortMode === 'name' ? 'on' : ''}" role="radio" aria-checked="${sortMode === 'name'}" onclick="wfSetSort('name')">${_t('wfv_sort_name')}</button></div>` : ''}
                ${admin ? `<button onclick="openWfEditor()"><i class="fas fa-plus"></i> ${t('wf_new')}</button>` : ''}
            </div>
        </div>`;
    if (!rows.length) html += `<div class="wfv-empty"><i class="fas fa-bolt"></i><p>${_t('wf_none_yet')}</p></div>`;
    html += `<div class="wfv-grid${admin && rows.length > 1 ? ' wfv-sortable' : ''}" id="wfvGrid">`;
    rows.forEach(({ wf, aff, fresh }) => {
        try {
            const LIMIT = 8; const open = _wfvExpanded.has(wf.id);
            const chip = (type, x) => {
                const key = (type === 'task' ? 't:' : 's:') + x.id; const isNew = fresh.has(key);
                const name = type === 'task' ? (x.projectName || _t('unnamed')) : (x.name || 'Stack');
                const done = type === 'task' ? isTaskDone(x) : x.status === 'completed';
                const click = type === 'task' ? `openModal('${x.id}')` : `openStackModal('${x.id}')`;
                return { isNew, name, html: `<button type="button" class="secondary wfv-chip${isNew ? ' is-new' : ''}${done ? ' is-done' : ''}" onclick="${click}" title="${escapeHtml(name)}"><i class="fas ${type === 'task' ? 'fa-tasks' : 'fa-folder'}"></i><span>${escapeHtml(name)}</span></button>` };
            };
            const list = aff.tasks.map(x => chip('task', x)).concat(aff.stacks.map(x => chip('stack', x)))
                .sort((a, b) => (b.isNew - a.isNew) || a.name.localeCompare(b.name));
            const shown = open ? list : list.slice(0, LIMIT);
            const n = fresh.size;
            html += `<div class="wfv-card${wf.active ? '' : ' inactive'}" data-wf="${wf.id}"${admin ? ` onpointerdown="wfCardPointerDown(event)"` : ''} onclick="if (Date.now() - (window.__wfDraggedAt || 0) < 400) return; wfOpenContainer('${wf.id}')${admin ? `; tileClick(event, () => openWfEditor('${wf.id}'))` : ''}">
                ${n && wf.active ? `<span class="notif-badge wfv-badge" title="${escapeHtml(_tf('wfv_new_n', { n }))}">${n}</span>` : ''}
                <div class="wfv-top">
                    <h4>${escapeHtml(wf.name || 'Workflow')}${wf.active ? '' : ` <span class="wfv-off">${_t('wfv_inactive')}</span>`}</h4>
                    ${admin ? `<div class="wfv-actions">
                        <button class="secondary icon-btn wfv-run" onclick="runWorkflowNow('${wf.id}')" title="${_t('wf_run_title')}" aria-label="${_t('wf_run')}"><i class="fas fa-play"></i></button>
                        <button class="secondary icon-btn" onclick="toggleWorkflow('${wf.id}')" title="${wf.active ? _t('wfv_deactivate') : _t('wfv_activate')}"><i class="fas ${wf.active ? 'fa-toggle-on' : 'fa-toggle-off'}"></i></button>
                        <button class="secondary icon-btn" onclick="openWfEditor('${wf.id}')" title="${_t('ui_edit')}"><i class="fas fa-pen"></i></button>
                        <button class="secondary icon-btn" style="color:var(--danger);" onclick="deleteWorkflow('${wf.id}')" title="${_t('delete')}"><i class="fas fa-trash"></i></button>
                    </div>` : ''}
                </div>
                ${(() => {
                    /* Auslöser „erfüllt Bedingungen": kein eigener Satz – die Bedingungen stehen direkt hinter WENN */
                    const cond = wfConditionsText(wf), acts = wfActionsText(wf);   /* cond: alle Bedingungen (bei Ereignis-Auslösern) */
                    const row = (badge, style, text) => `<div class="wf-row wfv-sent"><span class="wf-badge"${style}>${badge}</span><span>${escapeHtml(text)}</span></div>`;
                    let r = '';
                    if (wf.trigger === 'entity_exists') {
                        /* wie im Editor: erste Bedingung hinter WENN, weitere hinter UND/ODER */
                        const first = (wf.conditions || []).filter(c => c && c.field).length ? wfConditionsText({ conditions: [wf.conditions.filter(c => c && c.field)[0]] }) : '';
                        const rest = wfConditionsText(wf, 1);
                        r += row(t('wf_if'), '', first || _t('wfs_all'));
                        if (rest) r += row(wf.conditionLogic === 'OR' ? t('wf_or') : t('wf_and'), ' style="background:var(--warning); color:white;"', rest);
                    } else {
                        const st = wf.trigger === 'task_status_changed' ? appData.statuses.find(x => x.id === wf.triggerValue) : null;
                        r += row(t('wf_if'), '', st ? _tf('wfs_t_status', { v: statusTitle(st) }) : wfTriggerLabel(wf));
                        if (cond) r += row(wf.conditionLogic === 'OR' ? t('wf_or') : t('wf_and'), ' style="background:var(--warning); color:white;"', cond);
                    }
                    if (acts) r += row(t('wf_then'), ' style="background:var(--success); color:white;"', acts);
                    return r;
                })()}
                ${wfIsClockOnly(wf) ? `<div class="wfv-aff wfv-clock">
                    <div class="wfv-aff-head"><b><i class="fas fa-clock"></i> ${_t('wfv_clock')}</b><span>${wf.active ? _tf('wfv_clock_next', { v: wfClockFmt(wfClockNext(wf)) }) : _t('wfv_inactive')}</span></div>
                    <p class="wfv-none">${_t('wfv_clock_d')}</p>
                </div>` : `<div class="wfv-aff">
                    <div class="wfv-aff-head"><b>${_t('wfv_affected')}</b><span>${_tf('wfv_counts', { t: aff.tasks.length, s: aff.stacks.length })}</span></div>
                    ${list.length ? `<div class="wfv-chips">${shown.map(x => x.html).join('')}
                        ${list.length > LIMIT ? `<button type="button" class="secondary wfv-more" onclick="wfvToggleMore('${wf.id}', event)">${open ? _t('wfv_less') : _tf('wfv_more', { n: list.length - LIMIT })}</button>` : ''}</div>`
                      : `<p class="wfv-none">${_t('wfv_none')}</p>`}
                </div>`}
            </div>`;
        } catch (err) {
            console.error('Workflow konnte nicht dargestellt werden', wf, err);
            html += `<div class="wfv-card inactive"><h4>${escapeHtml(wf && wf.name ? wf.name : 'Workflow')}</h4><p style="font-size:12px; color:var(--danger);">${_t('wf_broken')}</p>${admin ? `<button class="secondary icon-btn" style="color:var(--danger);" onclick="deleteWorkflow('${wf && wf.id ? wf.id : ''}')"><i class="fas fa-trash"></i></button>` : ''}</div>`;
        }
    });
    html += `</div></div>`;
    c.innerHTML = html;
    wfUpdateNavBadge();
}
/* früher: Liste in den Einstellungen – jetzt die Ansicht neu zeichnen, falls sie offen ist */
function renderWorkflows() { if (typeof currentView !== 'undefined' && currentView === 'workflows') renderView(); else wfUpdateNavBadge(); }

function openWfEditor(id = null) {
    window.wfEditorActive = true;
    const tr = document.getElementById('wf_test_result'); if (tr) { tr.style.display = 'none'; tr.innerHTML = ''; }
    document.getElementById('wfEditorModal').classList.add('active');
    const _ttl = document.getElementById('wfEditorTitle'); if (_ttl) _ttl.textContent = _t(id ? 'wf_edit_title' : 'wf_new');
    if(id) {
        const _found = wfAll().find(x => x.id === id);
        if(!_found) { showToast(_t('wf_not_found'), 'error'); closeWfEditor(); return; }
        wfRenderTemplates(false);
        wfFillEditor(wfNormalize(_found));
    } else {
        wfRenderTemplates(true);
        wfFillEditor({ id: '', name: '', trigger: '', triggerValue: '', conditionLogic: 'AND', conditions: [], actions: [] });
    }
    const body = document.getElementById('wf_editor'); if (body) body.scrollTop = 0;
}
function closeWfEditor() {
    window.wfEditorActive = false;
    const m = document.getElementById('wfEditorModal'); if (m) m.classList.remove('active');
}

function renderWfTriggerValueOptions(preselect = '') {
    const trigger = document.getElementById('wf_edit_trigger').value; const valSelect = document.getElementById('wf_edit_trigger_val');
    if(trigger === 'task_status_changed') {
        valSelect.style.display = 'block';
        /* Erste Option: JEDER Status. Ohne sie war immer der erste Status vorausgewählt,
           wodurch der Workflow nur bei genau diesem Status feuerte und sonst wirkungslos blieb. */
        valSelect.innerHTML = `<option value="" ${!preselect ? 'selected' : ''}>${t('wf_any_status')}</option>`
            + appData.statuses.map(s => `<option value="${s.id}" ${s.id===preselect?'selected':''}>${statusTitle(s)}</option>`).join('');
    }
    else { valSelect.style.display = 'none'; valSelect.innerHTML = ''; }
    wfRefreshStatusActionRows();
}
/* Aktualisiert die Werteauswahl aller "Setze Status auf..."-Aktionszeilen (z. B. nach Auslöser-Wechsel) */
function wfRefreshStatusActionRows() {
    const list = document.getElementById('wf_edit_actions_list');
    if(!list) return;
    list.querySelectorAll('.wf-rule-row').forEach(row => {
        const typeSel = row.querySelector('.wf-act-type'); const valSel = row.querySelector('.wf-act-val');
        if(typeSel) typeSel.innerHTML = getWfActionOptionsHtml(typeSel.value);   /* passende Aktionen je Auslöser */
        if(typeSel && valSel && typeSel.value === 'set_status') renderWfActionValueInput(typeSel, valSel.value);
    });
}

/* ── Zeitbedingung «Es ist [Wochentag], [Uhrzeit]» ─────────────────────────
   Wert: "tag|HH:MM" bzw. "tag|HH:MM|HH:MM" (zwischen). Wie alle Bedingungen löst sie pro Element
   einmal aus, sobald sie zutrifft, und wird wieder scharf, wenn sie nicht mehr zutrifft:
   «um 08:00» gilt bis Tagesende → genau eine Ausführung pro passendem Tag, auch wenn ProMan erst
   um 10 Uhr geöffnet wird. Besteht ein Workflow NUR aus Zeitbedingungen, läuft er einmal
   (nicht für jede Aufgabe) – für Benachrichtigungen, E-Mails, neue Aufgaben und KI-Berichte. */
const WF_CLOCK_DAYS = ['daily', 'workdays', 'weekdays', 'weekend', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const WF_DOW = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const WF_GLOBAL_ACTS = ['notif_bell', 'notif_toast', 'notif_modal', 'notif_push', 'send_email', 'create_task', 'create_stack', 'ai_period'];
function wfClockParse(v) {
    const [d, a, b] = String(v || '').split('|'); const ok = s => /^\d{1,2}:\d{2}$/.test(s || '');
    return { d: WF_CLOCK_DAYS.includes(d) ? d : 'daily', a: ok(a) ? a.padStart(5, '0') : '08:00', b: ok(b) ? b.padStart(5, '0') : '17:00' };
}
function wfClockDayOk(d, date) {
    const wd = date.getDay();
    if (d === 'daily') return true;
    if (d === 'weekdays') return wd >= 1 && wd <= 5;
    if (d === 'weekend') return wd === 0 || wd === 6;
    if (d === 'workdays') return ((appData.settings && appData.settings.workDays) || [1, 2, 3, 4, 5]).includes(wd);
    return WF_DOW[d] === wd;
}
const wfHm = s => { const [h, m] = String(s).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
function wfClockMatch(cond, now = new Date()) {
    const c = wfClockParse(cond.value), m = now.getHours() * 60 + now.getMinutes();
    if (cond.operator === 'clock_between') {
        const A = wfHm(c.a), B = wfHm(c.b);
        if (A <= B) return wfClockDayOk(c.d, now) && m >= A && m < B;
        /* über Mitternacht (z. B. 22:00–06:00): Abend am gewählten Tag, Morgen am Folgetag */
        const y = new Date(now); y.setDate(y.getDate() - 1);
        return (m >= A && wfClockDayOk(c.d, now)) || (m < B && wfClockDayOk(c.d, y));
    }
    if (!wfClockDayOk(c.d, now)) return false;
    if (cond.operator === 'clock_before') return m < wfHm(c.a);
    return m >= wfHm(c.a);   /* clock_at: ab der Uhrzeit bis Tagesende */
}
/* Nächster Beginn eines Zeitfensters nach «from» (für Anzeige und genaue Planung der Prüfung) */
function wfClockNextStart(cond, from = new Date()) {
    const c = wfClockParse(cond.value);
    for (let i = 0; i <= 8; i++) {
        const d = new Date(from); d.setDate(d.getDate() + i);
        if (!wfClockDayOk(c.d, d)) continue;
        const hm = cond.operator === 'clock_before' ? 0 : wfHm(c.a);
        d.setHours(Math.floor(hm / 60), hm % 60, 0, 0);
        if (d > from) return d;
    }
    return null;
}
function wfIsClockOnly(wf) {
    const cs = (wf && wf.conditions || []).filter(c => c && c.field);
    return !!(wf && wf.trigger === 'entity_exists' && cs.length && cs.every(c => c.field === 'nowClock'));
}
function wfClockNext(wf, from = new Date()) {
    let best = null;
    (wf.conditions || []).filter(c => c && c.field === 'nowClock').forEach(c => { const n = wfClockNextStart(c, from); if (n && (!best || n < best)) best = n; });
    return best;
}
function wfClockFmt(d) { return d ? d.toLocaleString(ttLocale(), { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '–'; }
/* Millisekunden bis zum nächsten Zeitfenster eines aktiven Workflows – damit «um 08:00» nicht
   erst beim nächsten 5-Minuten-Takt läuft */
function wfClockSoonMs() {
    let best = null; const now = new Date();
    try { wfAll().filter(w => w.active && w.trigger === 'entity_exists').forEach(w => { const n = wfClockNext(w, now); if (n && (best === null || n - now < best)) best = n - now; }); } catch (e) { return null; }
    return best === null ? null : Math.max(1000, best + 1500);
}
function wfDayName(dow, opt = 'long') { return new Date(2026, 0, 4 + dow).toLocaleDateString(ttLocale(), { weekday: opt }); }   /* 4.1.2026 = Sonntag */
function wfClockDayOpts() {
    return [['daily', _t('wf_clk_daily')], ['workdays', _t('wf_clk_workdays')], ['weekdays', _t('wf_clk_weekdays')], ['weekend', _t('wf_clk_weekend')]]
        .concat(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(k => [k, wfDayName(WF_DOW[k])]));
}
function wfClockSentence(c) {
    const p = wfClockParse(c.value);
    const time = _tf({ clock_before: 'wfs_clk_before', clock_between: 'wfs_clk_between' }[c.operator] || 'wfs_clk_at', { v: p.a, w: p.b });
    if (p.d === 'daily') return _tf('wfs_clk_daily', { t: time });
    const day = WF_DOW[p.d] !== undefined ? wfDayName(WF_DOW[p.d]) : _t('wfs_clk_' + p.d);
    return _tf('wfs_clk', { d: day, t: time });
}
/* Editor: Wochentag + Uhrzeit(en) → .wf-cond-val */
function wfClockSync(el) {
    const box = el.closest('.wf-cond-val-container'), row = el.closest('.wf-rule-row');
    const parts = [...box.querySelectorAll('.wf-clk-part')].map(x => x.value || '');
    const v = parts.join('|'); box.querySelector('.wf-cond-val').value = v; if (row) row.dataset.val = v;
}
function wfClockInputHtml(op, preselect) {
    const p = wfClockParse(preselect);
    return `<div class="wf-clk">
        <select class="wf-clk-part" onchange="wfClockSync(this)">${wfClockDayOpts().map(([v, l]) => `<option value="${v}" ${v === p.d ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('')}</select>
        <input type="time" class="wf-clk-part" value="${p.a}" onchange="wfClockSync(this)" oninput="wfClockSync(this)">
        ${op === 'clock_between' ? `<span>–</span><input type="time" class="wf-clk-part" value="${p.b}" onchange="wfClockSync(this)" oninput="wfClockSync(this)">` : ''}
        <input type="hidden" class="wf-cond-val" value="${escapeHtml([p.d, p.a].concat(op === 'clock_between' ? [p.b] : []).join('|'))}">
    </div>`;
}

function getWfFieldOptionsHtml(selected = '', prefix = '') {
    const fields = [
        { v: 'projectName',    l: t('wf_f_name'),        grp: 'wf_grp_text' },
        { v: 'description',    l: t('wf_f_notes'),        grp: 'wf_grp_text' },
        { v: 'priority',       l: t('wf_f_prio'),         grp: 'wf_grp_choice' },
        { v: 'status',         l: 'Status',               grp: 'wf_grp_choice' },
        { v: 'bucket',         l: t('wf_f_bucket'),       grp: 'wf_grp_choice' },
        { v: 'assigneeId',     l: t('wf_f_assignee'),     grp: 'wf_grp_choice' },
        { v: 'stakeholderId',  l: t('wf_f_sh'),           grp: 'wf_grp_choice' },
        { v: 'projectStackId', l: t('wf_f_stack'),        grp: 'wf_grp_choice' },
        { v: 'recurrence',     l: t('wf_f_rec'),          grp: 'wf_grp_choice' },
        { v: 'isPaused',       l: t('wf_f_paused'),        grp: 'wf_grp_status' },
        { v: 'hasChecklist',   l: t('wf_f_has_cl'),        grp: 'wf_grp_status' },
        { v: 'hasAttachment',  l: t('wf_f_has_att'),       grp: 'wf_grp_status' },
        { v: 'isOverdue',      l: t('wf_f_overdue'),       grp: 'wf_grp_status' },
        { v: 'deadlineRisk',   l: _t('hw_w_fc_risk'),      grp: 'wf_grp_status' },
        { v: 'nowClock',       l: _t('wf_f_now_clock'),   grp: 'wf_grp_date' },
        { v: 'dueDate',        l: t('wf_f_due'),          grp: 'wf_grp_date' },
        { v: 'startDate',      l: t('wf_f_start'),        grp: 'wf_grp_date' },
        { v: 'lastBooking',    l: _t('wf_f_last_booking'), grp: 'wf_grp_date' },
        { v: 'nextBooking',    l: _t('wf_f_next_booking'), grp: 'wf_grp_date' },
        { v: 'estimatedTime',  l: t('wf_f_est'),          grp: 'wf_grp_number' },
        { v: 'spentTime',      l: t('wf_f_spent'),        grp: 'wf_grp_number' },
        { v: 'spentTime_thisWeek', l: t('wf_f_spent_week'), grp: 'wf_grp_number' }, // NEU FÜR DIE KALENDERWOCHE
        { v: 'duration_days',  l: t('wf_f_duration'),     grp: 'wf_grp_number' },
        { v: 'effort_remaining', l: t('wf_f_effort_rem'), grp: 'wf_grp_number' },
        { v: 'checklistDone',  l: t('wf_f_cl_done_pct'),   grp: 'wf_grp_number' },
        { v: 'checklistOpenCount', l: t('wf_f_cl_open_n'), grp: 'wf_grp_number' },
        { v: 'checklistDoneCount', l: t('wf_f_cl_done_n'), grp: 'wf_grp_number' },
        { v: 'taskCount',      l: t('wf_f_task_count'),    grp: 'wf_grp_number' },
        { v: 'budgetRemainingPct', l: t('wf_f_bud_rem_pct'), grp: 'wf_grp_number' },
        { v: 'budgetConsumedPct', l: t('wf_f_bud_used_pct'), grp: 'wf_grp_number' },
        { v: 'budgetRemainingAmount', l: t('wf_f_bud_rem_amt'), grp: 'wf_grp_number' },
        { v: 'budgetConsumedAmount', l: t('wf_f_bud_used_amt'), grp: 'wf_grp_number' },
        { v: 'checklistOpenText', l: t('wf_f_cl_open_txt'), grp: 'wf_grp_text' },
        { v: 'checklistDoneText', l: t('wf_f_cl_done_txt'), grp: 'wf_grp_text' },
    ];
    const groups = ['wf_grp_text', 'wf_grp_choice', 'wf_grp_status', 'wf_grp_date', 'wf_grp_number'];
    let html = '';
    groups.forEach(grp => {
        const gFields = fields.filter(f => f.grp === grp);
        if(gFields.length) {
            html += `<optgroup label="— ${_t(grp)} —">`;
            gFields.forEach(f => { html += `<option value="${prefix}${f.v}" ${selected===f.v?'selected':''}>${f.l}</option>`; });
            html += `</optgroup>`;
        }
    });
    return html;
}

function getWfFieldType(field) {
    if(field === 'lastBooking') return 'since';
    if(field === 'nextBooking') return 'until';
    if(field === 'deadlineRisk') return 'risk';
    if(field === 'nowClock') return 'clock';
    if(['dueDate','startDate'].includes(field)) return 'date';
    if(['estimatedTime','spentTime','spentTime_thisWeek','duration_days','effort_remaining','checklistDone','taskCount','checklistOpenCount','checklistDoneCount','budgetRemainingPct','budgetConsumedPct','budgetRemainingAmount','budgetConsumedAmount'].includes(field)) return 'number';
    if(['isPaused','hasChecklist','hasAttachment','isOverdue'].includes(field)) return 'boolean';
    if(['priority','status','bucket','assigneeId','stakeholderId','projectStackId','recurrence'].includes(field)) return 'select';
    return 'text'; 
}

function getWfOpOptionsHtml(selected = '', fieldType = 'text') {
    const ops = {
        text:    [['equals',t('wfo_eq')],['not_equals',t('wfo_neq')],['contains',t('wfo_contains')],['not_contains',t('wfo_ncontains')],['is_empty',t('wfo_empty')],['not_empty',t('wfo_nempty')]],
        select:  [['equals',t('wfo_is')],['not_equals',t('wfo_is_not')],['is_empty',t('wfo_unset')],['not_empty',t('wfo_set')]],
        boolean: [['is_true',t('wfo_true')],['is_false',t('wfo_false')]],
        date:    [['date_past',t('wfo_past')],['date_future',t('wfo_future')],['date_less',t('wfo_less_days')],['date_more',t('wfo_more_days')],['date_equals',t('wfo_exact_date')],['is_empty',t('wfo_unset')],['not_empty',t('wfo_set')]],
        number:  [['equals',t('wfo_eq')],['not_equals',t('wfo_neq')],['greater_than',t('wfo_gt')],['less_than',t('wfo_lt')],['is_empty',t('wfo_empty_zero')]],
        until:   [['until_less_h',_t('wfo_until_less_h')],['until_less_d',_t('wfo_until_less_d')],['until_more_h',_t('wfo_until_more_h')],['until_more_d',_t('wfo_until_more_d')],['until_none',_t('wfo_until_none')]],
        risk:    [['equals',t('wfo_is')],['not_equals',t('wfo_is_not')],['risk_min',_t('wfo_risk_min')],['not_empty',_t('wfo_risk_any')],['is_empty',_t('wfo_risk_none')]],
        clock:   [['clock_at',_t('wfo_clock_at')],['clock_before',_t('wfo_clock_before')],['clock_between',_t('wfo_clock_between')]],
        since:   [['since_more_h',_t('wfo_since_more_h')],['since_more_d',_t('wfo_since_more_d')],['since_less_h',_t('wfo_since_less_h')],['since_less_d',_t('wfo_since_less_d')],['since_never',_t('wfo_since_never')]],
    };
    return (ops[fieldType] || ops.text).map(([v,l]) => `<option value="${v}" ${selected===v?'selected':''}>${l}</option>`).join('');
}

function renderWfConditionValueInput(rowEl) {
    const field = rowEl.querySelector('.wf-cond-field').value;
    const op    = rowEl.querySelector('.wf-cond-op').value;
    const container = rowEl.querySelector('.wf-cond-val-container');
    const preselect = rowEl.dataset.val || '';
    const fieldType = getWfFieldType(field);
    let html = '';

    if(field === 'nowClock') {
        container.innerHTML = wfClockInputHtml(op, preselect) + (rowEl.id === 'wf_when_row' ? `<small class="wf-act-hint wf-clk-hint"><i class="fas fa-clock"></i> ${escapeHtml(_t('wf_clk_hint'))}</small>` : '');
        const v = container.querySelector('.wf-cond-val'); rowEl.dataset.val = v.value; return;
    }
    if(['date_past','date_future','is_empty','not_empty','is_true','is_false'].includes(op)) {
        html = `<input type="hidden" class="wf-cond-val" value="1"><span style="font-size:12px; color:var(--text-muted); display:flex; align-items:center; height:100%; padding:0 8px;">${t('wfo_no_value')}</span>`;
        container.innerHTML = html; return;
    }
    if(op === 'since_never' || op === 'until_none') {
        html = `<input type="hidden" class="wf-cond-val" value="1"><span style="font-size:12px; color:var(--text-muted); display:flex; align-items:center; height:100%; padding:0 8px;">${t('wfo_no_value')}</span>`;
        container.innerHTML = html; return;
    }
    if(['since_more_h','since_more_d','since_less_h','since_less_d','until_less_h','until_less_d','until_more_h','until_more_d'].includes(op)) {
        const unit = op.endsWith('_h') ? _t('wf_hours') : t('wf_days');
        const hint = op.startsWith('until_') ? _t('wf_until_hint') : _t('wf_since_hint');
        html = `<div style="display:flex; align-items:center; gap:5px; width:100%;"><input type="number" class="wf-cond-val" value="${preselect}" placeholder="X" min="0" step="${op.endsWith('_h') ? '0.5' : '1'}" style="width:64px; min-width:64px; flex:none;"> <span style="font-size:12px; white-space:nowrap;">${unit}</span> <i class="fas fa-circle-info" style="color:var(--text-muted); font-size:12px; cursor:help;" title="${escapeHtml(hint)}"></i></div>`;
        container.innerHTML = html; return;
    }
    if(op === 'date_less' || op === 'date_more') {
        html = `<div style="display:flex; align-items:center; gap:5px; width:100%;"><input type="number" class="wf-cond-val" value="${preselect}" placeholder="X" style="width:60px; min-width:60px; flex:none;"> <span style="font-size:12px; white-space:nowrap;">${t('wf_days')}</span></div>`;
        container.innerHTML = html; return;
    }
    if(op === 'date_equals') {
        html = `<input type="date" class="wf-cond-val" value="${preselect}">`;
        container.innerHTML = html; return;
    }
    if(field === 'deadlineRisk') {
        /* „ist mindestens" vergleicht die Schwere: Im Plan < Knapp < Gefährdet < Überfällig */
        const defs = FC_RISK_DEFS().filter(d => op !== 'risk_min' || d[0] in WF_RISK_RANK);
        const sel = defs.some(d => d[0] === preselect) ? preselect : (op === 'risk_min' ? 'tight' : defs[0][0]);
        html = `<select class="wf-cond-val">` + defs.map(d => `<option value="${d[0]}" ${d[0] === sel ? 'selected' : ''}>${d[1]}</option>`).join('') + `</select>`;
        container.innerHTML = html; rowEl.dataset.val = sel; return;
    }
    if(fieldType === 'number') {
        html = `<input type="number" class="wf-cond-val" value="${preselect}" placeholder="${_t('ph_value')}" step="0.25">`;
        container.innerHTML = html; return;
    }
    if(field === 'priority') {
        html = `<select class="wf-cond-val"><option value="low" ${preselect==='low'?'selected':''}>${t('prio_low')}</option><option value="medium" ${preselect==='medium'?'selected':''}>${t('prio_med')}</option><option value="high" ${preselect==='high'?'selected':''}>${t('prio_high')}</option></select>`;
    } else if(field === 'status') {
        html = `<select class="wf-cond-val"><option value="">${_t('choose_ph')}</option>` + appData.statuses.map(s => `<option value="${s.id}" ${s.id===preselect?'selected':''}>${s.id==='done'?t('col_completed'):s.title}</option>`).join('') + `</select>`;
    } else if(field === 'bucket') {
        html = `<select class="wf-cond-val"><option value="">${_t('wf_empty_opt')}</option>` + appData.buckets.map(b => `<option value="${b}" ${b===preselect?'selected':''}>${b}</option>`).join('') + `</select>`;
    } else if(field === 'stakeholderId') {
        html = `<select class="wf-cond-val"><option value="">${_t('wf_empty_opt')}</option>` + appData.stakeholders.map(s => `<option value="${s.id}" ${s.id===preselect?'selected':''}>${s.name}</option>`).join('') + `</select>`;
    } else if(field === 'assigneeId') {
        html = `<select class="wf-cond-val"><option value="">${_t('wf_empty_opt')}</option>` + appData.users.map(u => `<option value="${u.id}" ${u.id===preselect?'selected':''}>${u.name}</option>`).join('') + `</select>`;
    } else if(field === 'projectStackId') {
        html = `<select class="wf-cond-val"><option value="">${_t('wf_empty_opt')}</option>` + appData.projectStacks.map(s => `<option value="${s.id}" ${s.id===preselect?'selected':''}>${s.name}</option>`).join('') + `</select>`;
    } else if(field === 'recurrence') {
        html = `<select class="wf-cond-val"><option value="none" ${preselect==='none'?'selected':''}>-</option><option value="daily" ${preselect==='daily'?'selected':''}>${_t('daily')}</option><option value="weekly" ${preselect==='weekly'?'selected':''}>${_t('weekly')}</option><option value="monthly" ${preselect==='monthly'?'selected':''}>${_t('monthly')}</option><option value="yearly" ${preselect==='yearly'?'selected':''}>${_t('yearly')}</option></select>`;
    } else {
        html = `<input type="text" class="wf-cond-val" value="${preselect}" placeholder="${_t('ph_value')}">`;
    }
    container.innerHTML = html;
}

function triggerWfCondUpdate(el) {
    const row = el.closest('.wf-rule-row');
    if(el.classList.contains('wf-cond-val')) { row.dataset.val = el.value; return; }
    if(el.classList.contains('wf-cond-field')) {
        const fieldType = getWfFieldType(el.value);
        const opSel = row.querySelector('.wf-cond-op');
        opSel.innerHTML = getWfOpOptionsHtml('', fieldType);
    }
    renderWfConditionValueInput(row);
}

function addWfConditionRow(field='projectName', operator='equals', value='') {
    const list = document.getElementById('wf_edit_conditions_list');
    const div = document.createElement('div'); div.className = 'wf-rule-row'; div.dataset.val = value;
    const fieldType = getWfFieldType(field);
    div.innerHTML = `<div style="flex:1;"><select class="wf-cond-field" onchange="triggerWfCondUpdate(this)">${getWfFieldOptionsHtml(field)}</select></div><div style="flex:1;"><select class="wf-cond-op" onchange="triggerWfCondUpdate(this)">${getWfOpOptionsHtml(operator, fieldType)}</select></div><div class="wf-cond-val-container"></div><button class="secondary icon-btn" style="color:var(--danger); flex-shrink:0;" onclick="this.parentElement.remove()" title="${_t('delete')}"><i class="fas fa-trash"></i></button>`;
    list.appendChild(div); renderWfConditionValueInput(div);
}

/* ── 3. DANN: Aktionen thematisch gruppiert (wie die WENN-Bedingungen) ──
   [Typ, Label-Key, Geltung] – Geltung: 'task' | 'stack' | '' (beide). Passt eine Aktion nicht
   zum Auslöser (z. B. «Checklistenpunkt» bei einem Stack-Auslöser), ist sie ausgegraut. */
const WF_ACT_GROUPS = [
    ['wfa_g_status', [['set_status', 'wf_act_set_stat'], ['set_priority', 'wf_act_set_prio'], ['set_pause', 'wf_act_set_pause'], ['set_recurrence', 'wf_act_set_rec', 'task']]],
    ['wfa_g_assign', [['set_assignee', 'wf_act_set_ass'], ['set_stakeholder', 'wf_act_set_sh'], ['set_bucket', 'wf_act_set_buck'], ['move_stack', 'wf_act_move_stack', 'task']]],
    ['wfa_g_dates', [['set_start_tdy', 'wf_act_set_start_tdy'], ['set_start_rel', 'wf_act_set_start_rel'], ['set_due_rel', 'wf_act_set_due_rel'], ['shift_due', 'wf_act_shift_due'], ['shift_dates', 'wf_act_shift_dates'], ['clear_start', 'wf_act_clear_start'], ['clear_due', 'wf_act_clear_due']]],
    ['wfa_g_effort', [['add_est', 'wf_act_add_est', 'task'], ['set_est', 'wf_act_set_est', 'task']]],
    ['wfa_g_content', [['add_note', 'wf_act_add_note'], ['create_cl', 'wf_a_create_cl', 'task'], ['create_ms', 'wf_a_create_ms', 'stack'], ['cl_check_all', 'wf_act_cl_check_all'], ['cl_reset', 'wf_act_cl_reset']]],
    ['wfa_g_create', [['create_followup', 'wf_act_followup'], ['duplicate', 'wf_act_duplicate'], ['create_task', 'wf_a_create_task'], ['create_stack', 'wf_a_create_stack']]],
    ['wfa_g_time', [['start_timer', 'wf_act_start_timer', 'task'], ['stop_timer', 'wf_act_stop_timer']]],
    ['wfa_g_notify', [['notif_bell', 'wf_act_notif_bell'], ['notif_toast', 'wf_act_notif_toast'], ['notif_modal', 'wf_act_notif_modal'], ['notif_push', 'wf_act_notif_push'], ['send_email', 'wf_act_send_email']]],
    ['wfa_g_ai', [['ai_checklist', 'wf_act_ai_cl'], ['plan_dates', 'wf_act_plan_dates'], ['ai_report', 'wf_act_ai_report'], ['ai_period', 'wf_act_ai_period'], ['ai_tasks', 'wf_act_ai_tasks'], ['ai_rewrite', 'wf_act_ai_rewrite'], ['ai_docs', 'wf_act_ai_docs'], ['ai_ask', 'wf_act_ai_ask']]],
];
const WF_AI_ACTS = ['ai_checklist', 'ai_report', 'ai_period', 'ai_tasks', 'ai_rewrite', 'ai_docs', 'ai_ask'];   /* laufen im Hintergrund nach der Reihe */
function wfActScope(type) { for (const [, items] of WF_ACT_GROUPS) { const f = items.find(x => x[0] === type); if (f) return f[2] || ''; } return ''; }
function getWfActionOptionsHtml(selected = '') {
    const kind = wfActionTargetKind();
    return WF_ACT_GROUPS.map(([g, items]) => `<optgroup label="— ${escapeHtml(_t(g))} —">` + items.map(([v, k, sc]) => {
        const off = sc && kind !== 'both' && sc !== kind && v !== selected;
        return `<option value="${v}" ${selected === v ? 'selected' : ''} ${off ? 'disabled' : ''}>${escapeHtml(t(k))}</option>`;
    }).join('') + `</optgroup>`).join('');
}

/* Welche Art Entität löst diesen Workflow aus? Entscheidet, welche Status-Werte im Editor sinnvoll sind. */
function wfActionTargetKind() {
    const trig = document.getElementById('wf_edit_trigger') ? document.getElementById('wf_edit_trigger').value : '';
    if(trig.indexOf('stack_') === 0) return 'stack';
    if(trig.indexOf('task_') === 0) return 'task';
    return 'both'; /* 'entity_exists' oder noch kein Auslöser gewählt */
}
/* Mehrteilige Werte (z. B. Bericht + Ziel + E-Mail) werden mit ||| in .wf-act-val zusammengeführt */
function wfActParts(v) { return String(v == null ? '' : v).split('|||'); }
function wfActSync(el) {
    const box = el.closest('.wf-act-val-container'); if (!box) return;
    const parts = [...box.querySelectorAll('.wf-act-part')];
    box.querySelector('.wf-act-val').value = parts.map(p => p.value.replace(/\|\|\|/g, '|')).join('|||');
    const dest = box.querySelector('.wf-act-dest'), mail = box.querySelector('.wf-act-mail'), scope = box.querySelector('.wf-act-scope');
    /* Zeitraumbericht «an Stakeholder»: jeder Stakeholder bekommt nur seine eigenen Daten */
    if (dest && scope && dest.value === 'mail_sh' && scope.value === 'all') { scope.value = 'sh'; box.querySelector('.wf-act-val').value = parts.map(p => p.value.replace(/\|\|\|/g, '|')).join('|||'); }
    if (dest && mail) mail.hidden = dest.value !== 'mail';
}
function wfSel(opts, cur, cls = 'wf-act-part') {
    return `<select class="${cls}" onchange="wfActSync(this)">${opts.map(([v, l]) => `<option value="${escapeHtml(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('')}</select>`;
}
function wfNum(cur, unit, step = '1') {
    return `<div class="wf-act-num"><input type="number" class="wf-act-val" value="${escapeHtml(cur)}" placeholder="X" step="${step}"> <span>${escapeHtml(unit)}</span></div>`;
}
const WF_NOVAL = ['set_start_tdy', 'clear_due', 'clear_start', 'cl_check_all', 'cl_reset', 'duplicate', 'start_timer', 'stop_timer', 'ai_tasks'];
/* Ziel eines KI-Ergebnisses: Notizen · Glocke · E-Mail an Adresse · E-Mail an Stakeholder */
function wfDestHtml(dest, mail) {
    return wfSel([['note', _t('wf_dest_note')], ['bell', _t('wf_dest_bell')], ['mail', _t('wf_dest_mail')], ['mail_sh', _t('wf_dest_mail_sh')]], dest || 'note', 'wf-act-part wf-act-dest')
        + `<input type="email" class="wf-act-part wf-act-mail" placeholder="${escapeHtml(_t('wf_email_ph'))}" value="${escapeHtml(mail || '')}" oninput="wfActSync(this)" ${dest === 'mail' ? '' : 'hidden'}>`;
}
function wfPeriodOpts() {
    const o = [];
    ['week', 'month'].forEach(k => [[0, 'wf_per_this'], [1, 'wf_per_last'], [-1, 'wf_per_next']].forEach(([off, lk]) => o.push([k + ':' + off, _tf(lk, { p: _t('wf_per_' + k) })])));
    return o;
}
function renderWfActionValueInput(actionSelectEl, preselect = '') {
    const action = actionSelectEl.value; const container = actionSelectEl.parentElement.querySelector('.wf-act-val-container'); let html = '';
    const P = wfActParts(preselect);
    if(action === 'set_status') {
        const kind = wfActionTargetKind();
        const taskOpts = appData.statuses.map(s => `<option value="${s.id}" ${s.id===preselect?'selected':''}>${statusTitle(s)}</option>`).join('');
        const stackOpts = `<option value="active" ${preselect==='active'?'selected':''}>${t('stack_status_active')}</option>`
            + `<option value="paused" ${preselect==='paused'?'selected':''}>${t('status_paused')}</option>`
            + `<option value="completed" ${preselect==='completed'?'selected':''}>${t('stack_status_completed')}</option>`;
        if(kind === 'stack') html = `<select class="wf-act-val">${stackOpts}</select>`;
        else if(kind === 'task') html = `<select class="wf-act-val">${taskOpts}</select>`;
        else html = `<select class="wf-act-val"><optgroup label="${t('wf_val_group_task')}">${taskOpts}</optgroup><optgroup label="${t('wf_val_group_stack')}">${stackOpts}</optgroup></select>`;
    }
    else if(action === 'set_priority') { html = `<select class="wf-act-val"><option value="low" ${preselect==='low'?'selected':''}>${t('prio_low')}</option><option value="medium" ${preselect==='medium'?'selected':''}>${t('prio_med')}</option><option value="high" ${preselect==='high'?'selected':''}>${t('prio_high')}</option></select>`; }
    else if(action === 'set_pause') { html = wfSel([['pause', _t('wf_pause_on')], ['resume', _t('wf_pause_off')]], preselect || 'pause', 'wf-act-val'); }
    else if(action === 'set_recurrence') { html = wfSel([['none', _t('wf_rec_none')], ['daily', t('daily')], ['weekly', t('weekly')], ['monthly', t('monthly')], ['yearly', t('yearly')]], preselect || 'none', 'wf-act-val'); }
    else if(action === 'set_assignee') { html = `<select class="wf-act-val"><option value="">${_t('wf_empty_opt')}</option>` + appData.users.map(u => `<option value="${u.id}" ${u.id===preselect?'selected':''}>${escapeHtml(u.name)}</option>`).join('') + `</select>`; }
    else if(action === 'set_bucket') { html = `<select class="wf-act-val"><option value="">${_t('wf_empty_opt')}</option>` + appData.buckets.map(b => `<option value="${escapeHtml(b)}" ${b===preselect?'selected':''}>${escapeHtml(b)}</option>`).join('') + `</select>`; }
    else if(action === 'set_stakeholder') { html = `<select class="wf-act-val"><option value="">${_t('wf_empty_opt')}</option>` + appData.stakeholders.map(s => `<option value="${s.id}" ${s.id===preselect?'selected':''}>${escapeHtml(s.name)}</option>`).join('') + `</select>`; }
    else if(action === 'move_stack') { html = `<select class="wf-act-val"><option value="">${_t('wf_no_stack')}</option>` + (appData.projectStacks || []).filter(s => s.status !== 'completed' || s.id === preselect).map(s => `<option value="${s.id}" ${s.id===preselect?'selected':''}>${escapeHtml(s.name)}</option>`).join('') + `</select>`; }
    else if(action === 'set_due_rel' || action === 'set_start_rel') { html = wfNum(preselect, t('wf_days_from_now')); }
    else if(action === 'shift_due' || action === 'shift_dates') { html = wfNum(preselect, _t('wf_days_shift')); }
    else if(WF_NOVAL.includes(action)) { html = `<input type="hidden" class="wf-act-val" value="0"><span class="wf-act-noval">${escapeHtml(_t(action === 'ai_tasks' ? 'wf_ai_tasks_hint' : action === 'duplicate' ? 'wf_dup_hint' : 'wf_no_val_needed'))}</span>`; }
    else if(action === 'add_est' || action === 'set_est') { html = wfNum(preselect, t('wf_hours'), '0.25'); }
    else if(['create_task', 'create_stack', 'create_cl', 'create_ms', 'notif_bell', 'notif_toast', 'notif_modal', 'notif_push'].includes(action)) { html = `<input type="text" class="wf-act-val" placeholder="${_t('wf_text_ph')}" value="${escapeHtml(preselect)}">`; }
    else if(action === 'create_followup') { html = `<input type="text" class="wf-act-val" placeholder="${escapeHtml(_t('wf_followup_ph'))}" value="${escapeHtml(preselect === '0' ? '' : preselect)}">`; }
    else if(action === 'send_email') {
        let pEmail = '', pMsg = '';
        if(preselect && preselect.includes('|||')) { [pEmail, pMsg] = preselect.split('|||'); } else { pMsg = preselect; }
        html = `<input type="email" class="wf-act-part" placeholder="${_t('wf_email_ph')}" value="${escapeHtml(pEmail)}" style="flex:0 1 160px; min-width:120px;" oninput="wfActSync(this)">
            <input type="text" class="wf-act-part" placeholder="${t('wf_msg_ph')}" value="${escapeHtml(pMsg)}" oninput="wfActSync(this)">
            <input type="hidden" class="wf-act-val" value="${escapeHtml(preselect)}">`;
    }
    /* ── KI ── */
    else if(action === 'ai_checklist') { html = wfSel([['all', _t('wf_aicl_all')], ['past', _t('wf_aicl_past')]], P[0] || 'all') + `<input type="hidden" class="wf-act-val">`; }
    else if(action === 'plan_dates') { html = wfSel([['missing', _t('wf_plan_missing')], ['all', _t('wf_plan_all')]], P[0] || 'missing') + `<input type="hidden" class="wf-act-val">`; }
    else if(action === 'ai_report') { html = wfSel(['status', 'short', 'mail'].map(m => [m, _t('ai_mode_' + m)]), P[0] || 'status') + wfDestHtml(P[1], P[2]) + `<input type="hidden" class="wf-act-val">`; }
    else if(action === 'ai_period') { html = wfSel(wfPeriodOpts(), P[0] || 'week:0') + wfSel([['all', _t('wf_scope_all')], ['sh', _t('wf_scope_sh')], ['bucket', _t('wf_scope_bk')]], (P[2] === 'mail_sh' && (P[1] || 'all') === 'all') ? 'sh' : (P[1] || 'all'), 'wf-act-part wf-act-scope') + wfDestHtml(P[2] || 'bell', P[3]) + `<input type="hidden" class="wf-act-val">`; }
    else if(action === 'ai_rewrite') { html = wfSel(['improve', 'shorter', 'bullets', 'formal', 'en', 'fr', 'de'].map(m => [m, _t('ai_rw_' + m)]), P[0] || 'improve') + `<input type="hidden" class="wf-act-val">`; }
    else if(action === 'ai_docs') { html = wfDestHtml(P[0], P[1]) + `<input type="hidden" class="wf-act-val">`; }
    else if(action === 'ai_ask') { html = `<input type="text" class="wf-act-part wf-act-prompt" placeholder="${escapeHtml(_t('wf_ask_ph'))}" value="${escapeHtml(P[0] || '')}" oninput="wfActSync(this)">` + wfDestHtml(P[1], P[2]) + `<input type="hidden" class="wf-act-val">`; }
    else { html = `<input type="text" class="wf-act-val" placeholder="${_t('ph_value')}" value="${escapeHtml(preselect)}">`; }
    /* Hinweis bei KI-Aktionen (KI aus / ohne Modell) */
    if (action === 'plan_dates') html += `<small class="wf-act-hint"><i class="fas fa-circle-info"></i> ${escapeHtml(_t('wf_plan_hint'))}</small>`;
    else if (WF_AI_ACTS.includes(action)) {
        const off = typeof aiOn === 'function' && !aiOn();
        html += `<small class="wf-act-hint ${off ? 'is-warn' : ''}"><i class="fas ${off ? 'fa-triangle-exclamation' : 'fa-wand-magic-sparkles'}"></i> ${escapeHtml(_t(off ? 'wf_ai_off_hint' : (action === 'ai_checklist' ? 'wf_aicl_hint' : action === 'ai_docs' ? 'wf_ai_docs_hint' : 'wf_ai_hint')))}</small>`;
    }
    container.innerHTML = html;
    const multi = !!container.querySelector('.wf-act-part, .wf-act-hint');
    container.classList.toggle('is-multi', multi);
    const row = container.closest('.wf-act-row'); if (row) row.classList.toggle('is-multi', multi || (actionSelectEl.selectedOptions[0] || {}).text.length > 30);   /* lange Aktionsnamen ebenfalls oben */   /* Aktion oben, Werte darunter */
    const first = container.querySelector('.wf-act-part'); if (first) wfActSync(first);
}

function addWfActionRow(type='set_status', value='') {
    const list = document.getElementById('wf_edit_actions_list'); const div = document.createElement('div'); div.className = 'wf-rule-row wf-act-row';
    div.innerHTML = `<select class="wf-act-type" onchange="renderWfActionValueInput(this)" style="flex:1;">${getWfActionOptionsHtml(type)}</select><div class="wf-act-val-container"></div><button class="secondary icon-btn" style="color:var(--danger); flex-shrink:0;" onclick="this.parentElement.remove()" title="${_t('delete')}"><i class="fas fa-trash"></i></button>`;
    list.appendChild(div); renderWfActionValueInput(div.querySelector('.wf-act-type'), value);
}

// Liest den Editor aus für Speichern & Testen
/* ── 1. WENN: Ereignis oder Bedingung (gleiche Auswahl wie bei 2. UND/ODER) ──
   Gespeichert wird wie bisher: Ereignis → trigger; Bedingung → trigger 'entity_exists' und die
   WENN-Bedingung ist conditions[0]. */
const WF_EVENTS = [['task_created','wf_t_t_created'],['task_updated','wf_t_t_updated'],['task_status_changed','wf_t_t_status'],['task_paused','wf_t_t_paused'],['task_resumed','wf_t_t_resumed'],['task_completed','wf_t_t_comp'],
    ['stack_created','wf_t_s_created'],['stack_updated','wf_t_s_updated'],['stack_paused','wf_t_s_paused'],['stack_resumed','wf_t_s_resumed'],['stack_completed','wf_t_s_comp'],['entity_exists','wf_t_always']];
function wfWhenOptionsHtml() {
    return `<option value="">${t('wf_trig_select')}</option><optgroup label="— ${_t('wf_grp_event')} —">`
        + WF_EVENTS.map(([v, k]) => `<option value="ev:${v}">${t(k)}</option>`).join('') + `</optgroup>` + getWfFieldOptionsHtml('', 'cf:');
}
function wfWhenChanged(preOp, preVal, preTrigVal) {
    const sel = document.getElementById('wf_when_sel').value;
    const row = document.getElementById('wf_when_row');
    const opBox = row.querySelector('.wf-when-op'), valBox = row.querySelector('.wf-cond-val-container');
    const trig = document.getElementById('wf_edit_trigger');
    if (sel.startsWith('cf:')) {
        const f = sel.slice(3); trig.value = 'entity_exists';
        row.querySelector('.wf-cond-field').value = f; row.dataset.val = preVal != null ? preVal : '';
        opBox.innerHTML = `<select class="wf-cond-op" onchange="triggerWfCondUpdate(this)">${getWfOpOptionsHtml(preOp || '', getWfFieldType(f))}</select>`;
        opBox.style.display = ''; valBox.style.display = '';
        renderWfConditionValueInput(row);
    } else {
        trig.value = sel.startsWith('ev:') ? sel.slice(3) : '';
        opBox.innerHTML = ''; valBox.innerHTML = ''; opBox.style.display = 'none'; valBox.style.display = 'none';
    }
    renderWfTriggerValueOptions(preTrigVal || '');
}

function getWorkflowStateFromEditor() {
    const id = document.getElementById('wf_edit_id').value || generateId();
    const name = document.getElementById('wf_edit_name').value.trim(); 
    const sel = document.getElementById('wf_when_sel').value;
    let trigger = document.getElementById('wf_edit_trigger').value; 
    const triggerValue = document.getElementById('wf_edit_trigger_val').value; 
    const logic = document.getElementById('wf_edit_cond_logic').value;
    
    const conditions = []; 
    if (sel.startsWith('cf:')) {   /* WENN-Bedingung zuerst */
        const row = document.getElementById('wf_when_row'); const o = row.querySelector('.wf-cond-op'); const v = row.querySelector('.wf-cond-val');
        if (o && v) { conditions.push({ field: sel.slice(3), operator: o.value, value: v.value }); trigger = 'entity_exists'; }
    }
    document.getElementById('wf_edit_conditions_list').querySelectorAll('.wf-rule-row').forEach(row => { 
        const f = row.querySelector('.wf-cond-field'); const o = row.querySelector('.wf-cond-op'); const v = row.querySelector('.wf-cond-val'); 
        if(f && o && v) conditions.push({ field: f.value, operator: o.value, value: v.value }); 
    });
    
    const actions = []; 
    document.getElementById('wf_edit_actions_list').querySelectorAll('.wf-rule-row').forEach(row => { 
        const t = row.querySelector('.wf-act-type'); const v = row.querySelector('.wf-act-val'); 
        if(t && v && v.value !== undefined) actions.push({ type: t.value, value: v.value }); 
    });

    return { id, name, trigger, triggerValue: trigger === 'task_status_changed' ? triggerValue : '', conditionLogic: logic, conditions, actions, active: true };
}

/* Editor mit einem Workflow (oder einer Vorlage) befüllen */
function wfFillEditor(wf) {
    document.getElementById('wf_edit_id').value = wf.id || '';
    document.getElementById('wf_edit_name').value = wf.name || '';
    const sel = document.getElementById('wf_when_sel'); sel.innerHTML = wfWhenOptionsHtml();
    const conds = (wf.conditions || []).slice();
    if (wf.trigger === 'entity_exists' && conds.length) {
        const c0 = conds.shift(); sel.value = 'cf:' + c0.field; wfWhenChanged(c0.operator, c0.value);
    } else {
        sel.value = wf.trigger ? 'ev:' + wf.trigger : ''; wfWhenChanged(null, null, wf.triggerValue || '');
    }
    document.getElementById('wf_edit_cond_logic').value = wf.conditionLogic === 'OR' ? 'OR' : 'AND';
    document.getElementById('wf_edit_conditions_list').innerHTML = ''; conds.forEach(c => addWfConditionRow(c.field, c.operator, c.value));
    document.getElementById('wf_edit_actions_list').innerHTML = ''; (wf.actions || []).forEach(a => addWfActionRow(a.type, a.value));
    if (!(wf.actions || []).length) addWfActionRow();
}

/* ── Vorlagen für produktive Workflows ── */
function wfTemplates() {
    return [
        { k: 'risk', i: 'fa-triangle-exclamation', name: _t('wft_risk'), trigger: 'entity_exists', conditionLogic: 'AND',
          conditions: [{ field: 'deadlineRisk', operator: 'risk_min', value: 'risk' }, { field: 'isPaused', operator: 'is_false', value: '1' }],
          actions: [{ type: 'set_priority', value: 'high' }, { type: 'notif_bell', value: _t('wft_risk_msg') }] },
        { k: 'overdue', i: 'fa-calendar-xmark', name: _t('wft_overdue'), trigger: 'entity_exists', conditionLogic: 'AND',
          conditions: [{ field: 'isOverdue', operator: 'is_true', value: '1' }],
          actions: [{ type: 'notif_bell', value: _t('wft_overdue_msg') }, { type: 'notif_push', value: _t('wft_overdue_msg') }] },
        { k: 'noest', i: 'fa-hourglass-half', name: _t('wft_noest'), trigger: 'entity_exists', conditionLogic: 'AND',
          conditions: [{ field: 'dueDate', operator: 'date_less', value: '3' }, { field: 'estimatedTime', operator: 'is_empty', value: '1' }],
          actions: [{ type: 'notif_bell', value: _t('wft_noest_msg') }] },
        { k: 'idle', i: 'fa-bed', name: _t('wft_idle'), trigger: 'entity_exists', conditionLogic: 'AND',
          conditions: [{ field: 'lastBooking', operator: 'since_more_d', value: '7' }, { field: 'isPaused', operator: 'is_false', value: '1' }, { field: 'status', operator: 'not_equals', value: 'done' }],
          actions: [{ type: 'notif_bell', value: _t('wft_idle_msg') }] },
        { k: 'effort', i: 'fa-gauge-high', name: _t('wft_effort'), trigger: 'entity_exists', conditionLogic: 'AND',
          conditions: [{ field: 'effort_remaining', operator: 'less_than', value: '0' }],
          actions: [{ type: 'set_priority', value: 'high' }, { type: 'notif_toast', value: _t('wft_effort_msg') }] },
        { k: 'budget', i: 'fa-coins', name: _t('wft_budget'), trigger: 'entity_exists', conditionLogic: 'AND',
          conditions: [{ field: 'budgetConsumedPct', operator: 'greater_than', value: '80' }],
          actions: [{ type: 'notif_bell', value: _t('wft_budget_msg') }, { type: 'notif_modal', value: _t('wft_budget_msg') }] },
        { k: 'new', i: 'fa-list-check', name: _t('wft_new'), trigger: 'task_created', conditionLogic: 'AND',
          conditions: [{ field: 'hasChecklist', operator: 'is_false', value: '1' }],
          actions: [{ type: 'create_cl', value: _t('wft_new_cl') }, { type: 'set_start_tdy', value: '0' }] },
        { k: 'done', i: 'fa-flag-checkered', name: _t('wft_done'), trigger: 'task_completed', conditionLogic: 'AND', conditions: [],
          actions: [{ type: 'add_note', value: _t('wft_done_note') }, { type: 'notif_bell', value: _t('wft_done_msg') }] },
        { k: 'week', i: 'fa-calendar-week', name: _t('wft_week'), trigger: 'entity_exists', conditionLogic: 'AND',
          conditions: [{ field: 'nowClock', operator: 'clock_at', value: 'mon|08:00' }],
          actions: [{ type: 'notif_bell', value: _t('wft_week_msg') }].concat(typeof aiOn === 'function' && aiOn() ? [{ type: 'ai_period', value: 'week:1|||all|||bell|||' }] : []) },
        { k: 'timer', i: 'fa-stopwatch', name: _t('wft_timer'), trigger: 'task_completed', conditionLogic: 'AND', conditions: [],
          actions: [{ type: 'stop_timer', value: '0' }] },
    ].concat(typeof aiOn === 'function' && aiOn() ? [
        { k: 'ai_new', i: 'fa-wand-magic-sparkles', name: _t('wft_ai_new'), trigger: 'task_created', conditionLogic: 'AND', conditions: [],
          actions: [{ type: 'ai_checklist', value: 'all' }, { type: 'plan_dates', value: 'missing' }] },
        { k: 'ai_report', i: 'fa-envelope-open-text', name: _t('wft_ai_report'), trigger: 'stack_completed', conditionLogic: 'AND', conditions: [],
          actions: [{ type: 'ai_report', value: 'mail|||mail_sh|||' }] },
    ] : []);
}
function wfRenderTemplates(show) {
    const box = document.getElementById('wf_tpl_box'); if (!box) return;
    if (!show) { box.innerHTML = ''; box.style.display = 'none'; return; }
    box.style.display = '';
    box.innerHTML = `<span class="form-label">${_t('wft_title')}</span><div class="wf-tpl-chips">`
        + wfTemplates().map(tp => `<button type="button" class="secondary wf-tpl-chip" data-tpl="${tp.k}" onclick="wfApplyTemplate('${tp.k}')" title="${escapeHtml(wfConditionsText(tp) || '')} ${escapeHtml(wfActionsText(tp))}"><i class="fas ${tp.i}"></i> ${escapeHtml(tp.name)}</button>`).join('')
        + `</div>`;
}
function wfApplyTemplate(k) {
    const tp = wfTemplates().find(x => x.k === k); if (!tp) return;
    wfFillEditor(Object.assign({}, tp, { id: '' }));
    document.querySelectorAll('.wf-tpl-chip').forEach(b => b.classList.toggle('is-active', b.dataset.tpl === k));
}

function saveWorkflow() {
    const wfData = getWorkflowStateFromEditor();
    if(!wfData.name || !wfData.trigger) return showToast(_t('wf_need_name_trigger'), 'error');
    if(wfData.actions.length === 0) return showToast(_t('wf_need_action'), 'error');
    
    if(!appData.settings.workflows) appData.settings.workflows = [];
    const idx = appData.settings.workflows.findIndex(x => x.id === wfData.id);
    /* Gespeichert = neu scharf: Tagesmerker für KI-Berichte zurücksetzen (alter und neuer Name) */
    if (typeof wfOnceReset === 'function') { wfOnceReset(wfData.name); if (idx > -1) wfOnceReset(appData.settings.workflows[idx].name); }
    if(idx > -1) { 
        wfData.active = appData.settings.workflows[idx].active; 
        appData.settings.workflows[idx] = wfData; 
    } else { 
        appData.settings.workflows.push(wfData); 
    }
    saveToLocal(); closeWfEditor(); renderWorkflows(); showToast(_t('wf_saved'));
}

function deleteWorkflow(id) { const _snap = undoSemantic(); const _wf = (appData.settings.workflows || []).find(w => w.id === id); appData.settings.workflows = appData.settings.workflows.filter(w => w.id !== id); saveToLocal(); renderWorkflows(); pmUndoToast(_tf('wf_deleted', { n: _wf ? (_wf.name || '') : '' }), _snap); }
/* ── «Ausführen»: Workflow jetzt aktiv auf alle aktuell betroffenen Aufgaben/Stacks anwenden ──
   Betroffen = wie in der Kachel angezeigt (Auslöser-Art + Bedingungen). Rein zeitgesteuerte
   Workflows laufen einmal, unabhängig von der Uhrzeit. Läuft auch bei deaktivierten Workflows
   (bewusster Klick); KI-Berichte dürfen dabei erneut entstehen. Änderungen sind rückgängig machbar. */
function wfRunNow(wfIn) {
    const wf = wfNormalize(JSON.parse(JSON.stringify(wfIn || {})));
    if (!wf.actions.length) { showToast(_t('wf_need_action'), 'error'); return null; }
    if (!wf.trigger) { showToast(_t('wf_test_no_trigger'), 'error'); return null; }
    const name = wf.name || 'Workflow';
    if (typeof wfOnceReset === 'function') wfOnceReset(name);
    const snap = undoSemantic();
    const res = { tasks: 0, stacks: 0, clock: false, ai: wf.actions.some(a => WF_AI_ACTS.includes(a.type)), view: false, struct: false };
    const take = r => { if (r && r.viewNeedsUpdate) res.view = true; if (r && r.structureChanged) res.struct = true; };
    _fcRiskCache = null;
    if (wfIsClockOnly(wf)) { take(wfRunClock(wf)); res.clock = true; }
    else {
        const aff = wfAffected(wf);
        const run = (e, type) => {
            _wfExecutionLock = true;
            try { take(executeWorkflowActions(wf.actions, e, type, _t('wf_run_trigger'), name)); type === 'task' ? res.tasks++ : res.stacks++; }
            catch (err) { console.error('Workflow-Aktion fehlerhaft', name, err); }
            finally { _wfExecutionLock = false; }
            try { wfBgMark(wf, e.id, true); } catch (x) {}   /* Hintergrundprüfung löst nicht gleich nochmals aus */
        };
        aff.tasks.forEach(t => run(t, 'task')); aff.stacks.forEach(x => run(x, 'stack'));
    }
    const total = res.tasks + res.stacks;
    if (!res.clock && !total) { showToast(_tf('wf_run_none', { n: name }), 'warning'); return res; }
    saveToLocal(true);
    try { renderView(); } catch (e) {}
    const msg = res.clock ? _tf('wf_run_done_clock', { n: name }) : _tf('wf_run_done', { n: name, t: res.tasks, s: res.stacks }) ;
    const full = msg + (res.ai ? ' ' + _t('wf_run_ai') : '');
    if (res.view || res.struct) pmUndoToast(full, snap); else showToast(full, 'success');
    return res;
}
function runWorkflowNow(id) { const wf = wfAll().find(w => w.id === id); if (wf) wfRunNow(wf); }
/* Im Editor: den aktuellen (auch ungespeicherten) Stand ausführen */
function runCurrentWorkflow() {
    let wf; try { wf = getWorkflowStateFromEditor(); } catch (e) { showToast(_t('wf_test_fail_read'), 'error'); return; }
    if (!wf.name) wf.name = _t('wf_unnamed_run');
    const res = wfRunNow(wf); if (!res) return;
    const box = document.getElementById('wf_test_result');
    if (box) { box.style.display = 'block'; box.className = 'wf-test-result ' + ((res.clock || res.tasks + res.stacks) ? 'good' : 'warn');
        box.innerHTML = '<i class="fas fa-play"></i> ' + escapeHtml(res.clock ? _tf('wf_run_done_clock', { n: wf.name }) : (res.tasks + res.stacks) ? _tf('wf_run_done', { n: wf.name, t: res.tasks, s: res.stacks }) : _tf('wf_run_none', { n: wf.name })) + (res.ai ? '<br>' + escapeHtml(_t('wf_run_ai')) : ''); }
}
function toggleWorkflow(id) { const wf = appData.settings.workflows.find(w => w.id === id); if(wf) { wf.active = !wf.active; saveToLocal(); renderWorkflows(); } }

// TEST WORKFLOW (Simuliert Bedingungsprüfung ohne Aktionen auszuführen)
function testCurrentWorkflow() {
    const box = document.getElementById('wf_test_result');
    const show = (html, kind) => {
        if (box) {
            box.style.display = 'block';
            box.className = 'wf-test-result ' + (kind || 'info');
            box.innerHTML = html;
        }
    };
    let wfData;
    try { wfData = wfNormalize(getWorkflowStateFromEditor()); }
    catch (err) { show(_t('wf_test_fail_read'), 'bad'); return; }

    if (!wfData.trigger) { show(_t('wf_test_no_trigger'), 'bad'); return; }
    if (wfIsClockOnly(wfData)) {   /* zeitgesteuert: einmaliger Lauf, keine betroffenen Elemente */
        let on = false; try { on = evaluateConditions({}, wfData.conditions, wfData.conditionLogic); } catch (e) {}
        const skip = wfData.actions.filter(a => !WF_GLOBAL_ACTS.includes(a.type)).map(a => escapeHtml(t(((WF_ACT_GROUPS.flatMap(g => g[1]).find(x => x[0] === a.type)) || [, a.type])[1]).replace(/…$/, '')).replace(/^(.*)$/, '«$1»'));
        show(`${_t(on ? 'wf_test_clock_on' : 'wf_test_clock_off')}<br>${_tf('wfv_clock_next', { v: wfClockFmt(wfClockNext(wfData)) })}<br>${wfData.actions.length - skip.length} ${t('wf_actions_n')} ${t('wf_would_run')}${skip.length ? `<br><span style="color:var(--warning);">${_tf('wf_test_clock_skip', { v: skip.join(', ') })}</span>` : ''}`, on ? 'good' : 'info');
        return;
    }

    let hitTasks = [], hitStacks = [];
    try {
        if (wfData.trigger.indexOf('task_') === 0 || wfData.trigger === 'entity_exists') {
            (appData.tasks || []).forEach(x => { if (evaluateConditions(x, wfData.conditions, wfData.conditionLogic)) hitTasks.push(x.projectName || _t('task')); });
        }
        if (wfData.trigger.indexOf('stack_') === 0 || wfData.trigger === 'entity_exists') {
            (appData.projectStacks || []).forEach(x => { if (evaluateConditions(x, wfData.conditions, wfData.conditionLogic)) hitStacks.push(x.name || 'Stack'); });
        }
    } catch (err) {
        show(_t('wf_test_bad_cond') + ' ' + escapeHtml(String(err.message || err)), 'bad');
        return;
    }

    const total = hitTasks.length + hitStacks.length;
    const condTxt = wfData.conditions.length === 0
        ? _t('wf_test_no_cond')
        : `${wfData.conditions.length} ${t('wf_conditions_n')}, ${t('wf_linked_with')} <b>${wfData.conditionLogic === 'OR' ? t('wf_or') : t('wf_and')}</b>.`;
    const actTxt = wfData.actions.length === 0
        ? `<span style="color:var(--danger);">${_t('wf_test_no_action')}</span>`
        : `${wfData.actions.length} ${t('wf_actions_n')} ${t('wf_would_run')}`;

    let list = '';
    if (total > 0) {
        const names = hitTasks.concat(hitStacks).slice(0, 8).map(n => escapeHtml(n));
        list = `<div style="margin-top:6px; font-size:11px; color:var(--text-muted);">${names.join(', ')}${total > 8 ? ' … (+' + (total - 8) + ')' : ''}</div>`;
    }

    /* Es wird IMMER ein Ergebnis angezeigt – auch wenn nichts zutrifft. */
    if (total > 0) {
        show(`${_tf('wf_test_hits', { n: total, t: hitTasks.length, s: hitStacks.length })}<br>${condTxt}<br>${actTxt}${list}`, 'good');
    } else {
        show(`${_t('wf_test_nohits')}<br>${condTxt}<br>${actTxt}`, 'warn');
    }
}

// --- WORKFLOW ENGINE ---
let _wfExecutionLock = false; 

/*
 * Zeitpunkt der letzten Zeitbuchung einer Aufgabe bzw. eines Stacks (über alle seine Aufgaben).
 * Buchungen tragen seit 10/2026 einen Zeitstempel (ts). Ältere Buchungen kennen nur das Datum –
 * für sie gilt das Arbeitsende jenes Tages (nie später als jetzt). Ein laufender Timer zählt als
 * „wird gerade gebucht".
 */
function wfLastBookingInfo(entity) {
    const isTask = ('projectName' in entity);
    const taskIds = isTask ? [entity.id] : (appData.tasks || []).filter(tk => tk.projectStackId === entity.id).map(tk => tk.id);
    const now = Date.now();
    const endHm = getWorkDayEnd();
    let lastMs = null;
    (appData.timeLogs || []).forEach(l => {
        if (!l || !taskIds.includes(l.taskId)) return;
        const d = String(l.date || '').slice(0, 10);
        if (d && d > ttIso(new Date())) return; /* vorausgeplant – zählt erst als „nächste Zeitbuchung" */
        let ms = null;
        if (l.ts && (!d || ttIso(new Date(l.ts)) === d)) ms = l.ts;
        else if (d) { const p = d.split('-').map(Number); const hm = endHm.split(':').map(Number); ms = new Date(p[0], p[1] - 1, p[2], hm[0] || 17, hm[1] || 0).getTime(); }
        if (ms === null || isNaN(ms)) return;
        ms = Math.min(ms, now);
        if (lastMs === null || ms > lastMs) lastMs = ms;
    });
    const running = (typeof activeTimers === 'object' && activeTimers) ? taskIds.some(id => activeTimers[id] && activeTimers[id].running) : false;
    let startMs = null;
    if (entity.startDate) { const s = new Date(String(entity.startDate).length <= 10 ? entity.startDate + 'T00:00' : entity.startDate).getTime(); if (!isNaN(s) && s <= now) startMs = s; }
    const closed = isTask ? isTaskDone(entity) : entity.status === 'completed';
    return { lastMs, startMs, running, closed, never: lastMs === null && !running };
}

/*
 * Nächste (vorausgeplante) Zeitbuchung: die früheste Buchung, deren Zeitpunkt noch bevorsteht.
 * Buchungen haben nur ein Datum – als Zeitpunkt gilt der Arbeitsbeginn jenes Tages.
 * Bei Stacks zählt die früheste geplante Buchung auf einer seiner Aufgaben.
 */
function wfNextBookingInfo(entity) {
    const isTask = ('projectName' in entity);
    const taskIds = isTask ? [entity.id] : (appData.tasks || []).filter(tk => tk.projectStackId === entity.id).map(tk => tk.id);
    const now = Date.now();
    const hm = getWorkDayStart().split(':').map(Number);
    let nextMs = null;
    (appData.timeLogs || []).forEach(l => {
        if (!l || !taskIds.includes(l.taskId)) return;
        const d = String(l.date || '').slice(0, 10); if (!d) return;
        const p = d.split('-').map(Number);
        const ms = new Date(p[0], p[1] - 1, p[2], hm[0] || 8, hm[1] || 0).getTime();
        if (isNaN(ms) || ms <= now) return;
        if (nextMs === null || ms < nextMs) nextMs = ms;
    });
    const closed = isTask ? isTaskDone(entity) : entity.status === 'completed';
    return { nextMs, closed };
}

/* Termin-Risiko für Workflow-Bedingungen.
   Workflows laufen oft, bevor die geänderte Aufgabe gespeichert ist (z. B. beim Anlegen oder im Dialog):
   Dann wird das Risiko mit genau dieser Fassung des Elements berechnet und der Zwischenspeicher danach
   wieder verworfen. */
const WF_RISK_RANK = { ok: 0, tight: 1, risk: 2, overdue: 3 };
function wfDeadlineRisk(entity) {
    const isTask = ('projectName' in entity);
    const list = isTask ? appData.tasks : appData.projectStacks;
    const get = () => isTask ? riskOfTask(entity) : riskOfStack(entity);
    const idx = list.findIndex(x => x.id === entity.id);
    if (idx > -1 && list[idx] === entity) return get();
    const prev = idx > -1 ? list[idx] : null;
    if (idx > -1) list[idx] = entity; else list.push(entity);
    _fcRiskCache = null;
    try { return get(); }
    finally { if (idx > -1) list[idx] = prev; else list.splice(list.indexOf(entity), 1); _fcRiskCache = null; }
}

function evaluateConditions(entity, conditions, logic = 'AND') {
    if(!conditions || conditions.length === 0) return true;

    const results = conditions.map(cond => {
        if(cond.field === 'nowClock') return wfClockMatch(cond);
        let eVal = entity[cond.field];

        if(cond.field === 'duration_days') {
            eVal = (entity.startDate && entity.dueDate) ? (new Date(entity.dueDate.split('T')[0]) - new Date(entity.startDate.split('T')[0])) / 86400000 : null;
        }
        if(cond.field === 'effort_remaining') {
            eVal = parseFloat(entity.estimatedTime || 0) - parseFloat(entity.spentTime || 0);
        }
        if(cond.field === 'isPaused') {
            eVal = !!(entity.isPaused || entity.status === 'paused');
        }
        if(cond.field === 'hasChecklist') {
            eVal = Array.isArray(entity.checklist) && entity.checklist.length > 0;
        }
        if(cond.field === 'hasAttachment') {
            eVal = Array.isArray(entity.files) && entity.files.length > 0;
        }
        if(cond.field === 'isOverdue') {
            const due = entity.dueDate;
            eVal = due ? new Date(due) < new Date() && !isTaskDone(entity) && entity.status !== 'completed' : false;
        }
        if(cond.field === 'deadlineRisk') {
            eVal = wfDeadlineRisk(entity) || '';
            if(cond.operator === 'risk_min') return eVal in WF_RISK_RANK && cond.value in WF_RISK_RANK && WF_RISK_RANK[eVal] >= WF_RISK_RANK[cond.value];
        }
        if(cond.field === 'checklistDone') {
            const cl = entity.checklist || [];
            eVal = cl.length > 0 ? Math.round((cl.filter(c => c.done).length / cl.length) * 100) : 0;
        }
        if(cond.field === 'checklistOpenCount') {
            eVal = (entity.checklist || []).filter(c => !c.done).length;
        }
        if(cond.field === 'checklistDoneCount') {
            eVal = (entity.checklist || []).filter(c => c.done).length;
        }
        if(cond.field === 'checklistOpenText') {
            eVal = (entity.checklist || []).filter(c => !c.done).map(c => c.title || '').join(' | ');
        }
        if(cond.field === 'checklistDoneText') {
            eVal = (entity.checklist || []).filter(c => c.done).map(c => c.title || '').join(' | ');
        }
        if(cond.field === 'taskCount') {
            eVal = appData.tasks.filter(t => t.projectStackId === entity.id).length;
        }
        if(['budgetRemainingPct','budgetConsumedPct','budgetRemainingAmount','budgetConsumedAmount'].includes(cond.field)) {
            const isTaskEntity = ('projectName' in entity);
            const target = parseFloat(entity.targetBudget) || 0;
            const consumed = isTaskEntity ? getTaskConsumedBudget(entity) : getStackConsumedBudget(entity);
            const consumedPct = target > 0 ? (consumed / target) * 100 : 0;
            if(cond.field === 'budgetConsumedPct') eVal = Math.round(consumedPct * 100) / 100;
            if(cond.field === 'budgetRemainingPct') eVal = Math.round((100 - consumedPct) * 100) / 100;
            if(cond.field === 'budgetConsumedAmount') eVal = Math.round(consumed * 100) / 100;
            if(cond.field === 'budgetRemainingAmount') eVal = Math.round((target - consumed) * 100) / 100;
        }
        if(cond.field === 'status') {
            eVal = entity.status || (entity.isPaused ? 'paused' : '');
        }
        // NEU: Berechnung Aufwand diese Woche
        if(cond.field === 'spentTime_thisWeek') {
            const now = new Date(); const currentKw = getISOWeek(now); const currentYear = now.getFullYear();
            const logs = appData.timeLogs.filter(l => l.taskId === entity.id);
            let sum = 0;
            logs.forEach(l => {
                const lDate = new Date(l.date);
                if(getISOWeek(lDate) === currentKw && lDate.getFullYear() === currentYear) sum += parseFloat(l.hours);
            });
            eVal = sum;
        }

        /* Letzte Zeitbuchung: wie lange ruht die Aufgabe bzw. der Stack schon? */
        if(cond.field === 'lastBooking') {
            const info = wfLastBookingInfo(entity);
            const op = cond.operator;
            if(op === 'since_never') return info.never && !info.closed;
            const x = parseFloat(String(cond.value).replace(',', '.'));
            if(isNaN(x) || x < 0) return false;
            const limitMs = x * (op.endsWith('_h') ? 3600000 : 86400000);
            if(op === 'since_more_h' || op === 'since_more_d') {
                /* Ruhen gilt nur für offene Arbeit; ohne jede Buchung zählt ab dem Startdatum */
                if(info.closed || info.running) return false;
                const ref = info.lastMs !== null ? info.lastMs : info.startMs;
                return ref !== null && (Date.now() - ref) > limitMs;
            }
            if(op === 'since_less_h' || op === 'since_less_d') {
                if(info.running) return true;
                return info.lastMs !== null && (Date.now() - info.lastMs) <= limitMs;
            }
            return false;
        }

        /* Nächste Zeitbuchung: vorausgeplante Buchung mit Datum in der Zukunft */
        if(cond.field === 'nextBooking') {
            const info = wfNextBookingInfo(entity);
            const op = cond.operator;
            if(op === 'until_none') return info.nextMs === null && !info.closed;
            const x = parseFloat(String(cond.value).replace(',', '.'));
            if(isNaN(x) || x < 0 || info.nextMs === null) return false;
            const dist = info.nextMs - Date.now();
            const limitMs = x * (op.endsWith('_h') ? 3600000 : 86400000);
            if(op === 'until_less_h' || op === 'until_less_d') return dist <= limitMs;
            if(op === 'until_more_h' || op === 'until_more_d') return dist > limitMs;
            return false;
        }

        if(eVal === undefined || eVal === null) eVal = '';

        if(cond.operator === 'is_true')  return eVal === true || eVal === 'true' || eVal === 1;
        if(cond.operator === 'is_false') return eVal === false || eVal === 'false' || eVal === 0 || eVal === '';

        if(cond.operator === 'is_empty')  return eVal === '' || eVal === null || eVal === undefined || eVal === 0 || eVal === 'none';
        if(cond.operator === 'not_empty') return eVal !== '' && eVal !== null && eVal !== undefined && eVal !== 0 && eVal !== 'none';

        if(cond.operator === 'equals')       return String(eVal) === String(cond.value);
        if(cond.operator === 'not_equals')   return String(eVal) !== String(cond.value);
        if(cond.operator === 'contains')     return String(eVal).toLowerCase().includes(String(cond.value).toLowerCase());
        if(cond.operator === 'not_contains') return !String(eVal).toLowerCase().includes(String(cond.value).toLowerCase());

        if(cond.operator === 'greater_than') return parseFloat(eVal) > parseFloat(cond.value);
        if(cond.operator === 'less_than')    return parseFloat(eVal) < parseFloat(cond.value);

        const dateStr = String(eVal);
        if(cond.operator === 'date_equals')  return dateStr.startsWith(cond.value);
        if(cond.operator === 'date_past')    { if(!eVal) return false; return new Date(dateStr) < new Date(); }
        if(cond.operator === 'date_future')  { if(!eVal) return false; return new Date(dateStr) > new Date(); }
        if(cond.operator === 'date_less' || cond.operator === 'date_more') {
            if(!eVal) return false;
            const diffDays = (new Date(dateStr) - new Date()) / 86400000;
            if(cond.operator === 'date_less') return diffDays >= 0 && diffDays < parseFloat(cond.value);
            if(cond.operator === 'date_more') return diffDays > parseFloat(cond.value);
        }
        return false;
    });

    if(logic === 'OR') return results.some(r => r); 
    return results.every(r => r);
}

function executeWorkflowActions(actions, entity, typeStr, triggerNameStr, wfName = '') {
    let viewNeedsUpdate = false;
    let structureChanged = false;
    /* Name der betroffenen Aufgabe/des Stacks: wird in Benachrichtigungen und im Aktivitaets-
       protokoll gebraucht, damit der User sieht, WEN eine Automatisierung betrifft - bisher stand
       dort nur die DANN-Aktion selbst ("Status gesetzt" o.ae.) ohne jeden Bezug zum Element. */
    const wfEntityName = entity.projectName || entity.name || entity.title || t('unnamed');
    const wfIsClock = String(entity.id || '').indexOf('__clock_') === 0;   /* zeitgesteuerter Lauf ohne Element */
    const wfEntityKind = wfIsClock ? _t('wf_entity_clock') : typeStr === 'stack' ? t('wf_entity_stack') : t('task');

    actions.forEach(action => {
        if(action.type === 'set_status') {
            /* Kanban-Status (Aufgaben: todo/inProgress/.../done, inkl. selbst angelegter Spalten) und
               Stack-Status (active/paused/completed) ueberschneiden sich wertemaessig nicht. Bei einem
               Workflow fuer "Aufgabe ODER Stack existiert" kann ein und dieselbe Aktion auf beide Typen
               treffen; ein Wert aus dem jeweils falschen Bereich wuerde den Status sonst auf einen Wert
               setzen, den die Oberflaeche fuer diesen Typ nicht kennt -> der Status wirkt dann "entfernt"
               (keine der Pausiert/Abgeschlossen/Aktiv-Anzeigen trifft mehr zu). Daher: nur anwenden, wenn
               der Wert zum tatsaechlichen Entitaetstyp passt; sonst ueberspringen statt zu beschaedigen. */
            const STACK_STATUS_VALUES = ['active', 'paused', 'completed'];
            const isStackStatusValue = STACK_STATUS_VALUES.includes(action.value);
            const matchesEntityType = typeStr === 'stack' ? isStackStatusValue : (action.value === PAUSED_STATUS_ID || !isStackStatusValue);
            if(matchesEntityType && entity.status !== action.value) {
                const _oldSt = entity.status;
                entity.status = action.value;
                if (typeStr === 'task') syncTaskPause(entity, _oldSt, false);
                const doneValue = typeStr === 'stack' ? 'completed' : 'done';
                if(action.value === doneValue) { if(typeStr === 'task') entity.isPaused = false; if(!entity.completedAt) entity.completedAt = Date.now(); }
                else { delete entity.completedAt; }
                viewNeedsUpdate = true;
            }
        }
        if(action.type === 'set_priority') { entity.priority = action.value; viewNeedsUpdate = true; }
        if(action.type === 'set_assignee') { entity.assigneeId = action.value; viewNeedsUpdate = true; }
        if(action.type === 'set_bucket') { entity.bucket = action.value; viewNeedsUpdate = true; }
        if(action.type === 'set_stakeholder') { entity.stakeholderId = action.value; viewNeedsUpdate = true; }
        if(action.type === 'set_due_rel') { const days = parseInt(action.value) || 0; const d = new Date(); d.setDate(d.getDate() + days); entity.dueDate = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0]; viewNeedsUpdate = true; }
        if(action.type === 'set_start_tdy') { entity.startDate = new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().split('T')[0]; viewNeedsUpdate = true; }
        if(action.type === 'clear_due') { entity.dueDate = ''; viewNeedsUpdate = true; }
        if(action.type === 'add_est') { let curEst = parseFloat(entity.estimatedTime) || 0; entity.estimatedTime = (curEst + parseFloat(action.value || 0)).toFixed(2); viewNeedsUpdate = true; }
        if(action.type === 'set_est') { entity.estimatedTime = parseFloat(action.value || 0).toFixed(2); viewNeedsUpdate = true; }
        
        if(action.type === 'add_note') { histAppendLine(entity, typeStr === 'stack' ? 's' : 't', action.value); viewNeedsUpdate = true; }
        
        if(action.type === 'notif_bell') {
            if(!appData.customBellNotifs) appData.customBellNotifs = [];
            appData.customBellNotifs.push({ id: generateId(), title: `${wfEntityKind}: ${wfEntityName}`, desc: action.value, date: Date.now(), entityId: wfIsClock ? '' : entity.id, entityType: wfIsClock ? 'custom' : typeStr });
            viewNeedsUpdate = true; 
        }
        if(action.type === 'notif_toast') { _rawToast(`🤖 ${wfEntityKind}: ${wfEntityName} — ${action.value}`, 'info'); }
        if(action.type === 'notif_modal') { showNotifModal(`${wfEntityKind}: ${wfEntityName}`, action.value, 'info'); }
        if(action.type === 'notif_push') { sendPushNotification(`${wfEntityKind}: ${wfEntityName}`, { body: action.value, data: wfIsClock ? {} : { entity: typeStr === 'stack' ? 'stack' : 'task', id: entity.id } }); }

        if(action.type === 'create_task') {
            const newTask = {
                id: generateId(), projectStackId: '', projectName: action.value || _t('new_task'),
                stakeholderId: '', bucket: '', status: appData.statuses.length ? firstWorkStatus() : 'todo',
                priority: 'medium', recurrence: 'none', customRecurrence: null, startDate: '', dueDate: '',
                estimatedTime: '', spentTime: '', description: '', notes: '', checklist: [], files: [], assigneeId: '', predecessors: []
            };
            appData.tasks.push(newTask);
            if(!appData.settings.noteOrder) appData.settings.noteOrder = [];
            appData.settings.noteOrder.push(newTask.id);
            structureChanged = true;
        }
        if(action.type === 'create_stack') {
            const newStack = {
                id: generateId(), name: action.value || _t('new_stack'), status: 'active',
                startDate: '', dueDate: '', notes: '', history: '', assigneeId: '',
                stakeholderId: '', bucket: '', checklist: [], predecessors: []
            };
            appData.projectStacks.push(newStack);
            structureChanged = true;
        }
        if(action.type === 'create_cl' && typeStr === 'task') {
            if(!entity.checklist) entity.checklist = [];
            entity.checklist.push({ id: generateId(), done: false, title: action.value || _t('new_point'), dueDate: '', assigneeId: '', predecessors: [] });
            structureChanged = true;
        }
        if(action.type === 'create_ms' && typeStr === 'stack') {
            if(!entity.checklist) entity.checklist = [];
            entity.checklist.push({ id: generateId(), done: false, title: action.value || _t('new_milestone'), dueDate: '', assigneeId: '', predecessors: [] });
            structureChanged = true;
        }
        /* ── Neue Aktionen (v135) ── */
        const _isoToday = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().split('T')[0]; };
        const _shift = (val, n) => { if (!val) return val; const s = String(val), day = s.slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return val; const d = new Date(day + 'T12:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) + s.slice(10); };
        if(action.type === 'set_pause') {
            const resume = action.value === 'resume';
            if (typeStr === 'task') {
                const old = entity.status;
                if (!resume && entity.status !== PAUSED_STATUS_ID && !isTaskDone(entity)) { entity.status = PAUSED_STATUS_ID; syncTaskPause(entity, old, false); viewNeedsUpdate = true; }
                if (resume && entity.status === PAUSED_STATUS_ID) { entity.status = entity.prePauseStatus && appData.statuses.some(s => s.id === entity.prePauseStatus) && entity.prePauseStatus !== 'done' ? entity.prePauseStatus : firstWorkStatus(); syncTaskPause(entity, old, false); viewNeedsUpdate = true; }
            } else {
                if (!resume && entity.status === 'active') { entity.status = 'paused'; viewNeedsUpdate = true; }
                if (resume && entity.status === 'paused') { entity.status = 'active'; viewNeedsUpdate = true; }
            }
        }
        if(action.type === 'set_recurrence' && typeStr === 'task') { entity.recurrence = ['daily', 'weekly', 'monthly', 'yearly'].includes(action.value) ? action.value : 'none'; entity.customRecurrence = null; viewNeedsUpdate = true; }
        if(action.type === 'move_stack' && typeStr === 'task') { if ((entity.projectStackId || '') !== (action.value || '')) { entity.projectStackId = action.value || ''; structureChanged = true; } }
        if(action.type === 'set_start_rel') { const n = parseInt(action.value) || 0; entity.startDate = _shift(_isoToday(), n); if (entity.dueDate && String(entity.dueDate).slice(0, 10) < entity.startDate) entity.dueDate = entity.startDate; viewNeedsUpdate = true; }
        if(action.type === 'shift_due') { const n = parseInt(action.value) || 0; entity.dueDate = _shift(entity.dueDate || _isoToday(), n); if (entity.startDate && String(entity.startDate).slice(0, 10) > String(entity.dueDate).slice(0, 10)) entity.startDate = String(entity.dueDate).slice(0, 10); viewNeedsUpdate = true; }
        if(action.type === 'shift_dates') { const n = parseInt(action.value) || 0; if (entity.startDate) entity.startDate = _shift(entity.startDate, n); if (entity.dueDate) entity.dueDate = _shift(entity.dueDate, n); (entity.checklist || []).forEach(c => { if (!c.done) { if (c.startDate) c.startDate = _shift(c.startDate, n); if (c.dueDate) c.dueDate = _shift(c.dueDate, n); } }); viewNeedsUpdate = true; }
        if(action.type === 'clear_start') { entity.startDate = ''; viewNeedsUpdate = true; }
        if(action.type === 'cl_check_all' || action.type === 'cl_reset') {
            const on = action.type === 'cl_check_all'; let n = 0;
            (entity.checklist || []).forEach(c => { if (!!c.done !== on) { c.done = on; n++; } });
            if (n) structureChanged = true;
        }
        if(action.type === 'create_followup') {
            const stackId = typeStr === 'stack' ? entity.id : (entity.projectStackId || '');
            const nm = (action.value && action.value !== '0') ? action.value : _tf('wf_followup_name', { n: wfEntityName });
            const nt = { id: generateId(), projectStackId: stackId, projectName: nm, stakeholderId: entity.stakeholderId || '', bucket: entity.bucket || '',
                status: appData.statuses.length ? firstWorkStatus() : 'todo', priority: entity.priority || 'medium', recurrence: 'none', customRecurrence: null,
                startDate: typeStr === 'task' && entity.dueDate ? String(entity.dueDate).slice(0, 10) : '', dueDate: '', estimatedTime: '', spentTime: '', description: '',
                notes: getHistoryTimestamp() + _tf('wf_followup_hist', { n: wfEntityName }), checklist: [], files: [], assigneeId: entity.assigneeId || '', predecessors: typeStr === 'task' ? [entity.id] : [] };
            appData.tasks.push(nt); if (!appData.settings.noteOrder) appData.settings.noteOrder = []; appData.settings.noteOrder.push(nt.id);
            histAppendLine(entity, typeStr === 'stack' ? 's' : 't', _tf('wf_followup_src', { n: nm }));
            structureChanged = true;
        }
        if(action.type === 'duplicate') {
            const cp = JSON.parse(JSON.stringify(entity)); cp.id = generateId();
            (cp.checklist || []).forEach(c => { c.id = generateId(); c.done = false; });
            delete cp.completedAt; cp.ratingCount = 0; cp.ratingHistory = []; delete cp.rating;
            if (typeStr === 'task') {
                cp.projectName = _tf('wf_copy_name', { n: entity.projectName || '' }); cp.status = firstWorkStatus(); cp.isPaused = false; cp.spentTime = ''; cp.predecessors = [];
                cp.notes = getHistoryTimestamp() + _tf('wf_copy_hist', { n: entity.projectName || '' });
                appData.tasks.push(cp); if (!appData.settings.noteOrder) appData.settings.noteOrder = []; appData.settings.noteOrder.push(cp.id);
            } else {
                cp.name = _tf('wf_copy_name', { n: entity.name || '' }); cp.status = 'active'; cp.predecessors = [];
                cp.history = getHistoryTimestamp() + _tf('wf_copy_hist', { n: entity.name || '' });
                appData.projectStacks.push(cp);
            }
            structureChanged = true;
        }
        if(action.type === 'start_timer' && typeStr === 'task' && !isTaskDone(entity) && typeof activeTimers === 'object') {
            if (!activeTimers[entity.id]) activeTimers[entity.id] = { taskId: entity.id, running: false, start: 0, accum: 0, note: '' };
            if (!activeTimers[entity.id].running) { startTimer(entity.id); try { updateTimerDisplays(); } catch (e) {} }
        }
        if(action.type === 'stop_timer' && typeof activeTimers === 'object') {
            const ids = typeStr === 'task' ? [entity.id] : (appData.tasks || []).filter(x => x.projectStackId === entity.id).map(x => x.id);
            ids.forEach(id => { if (activeTimers[id]) { try { stopTimer(id); viewNeedsUpdate = true; } catch (e) { console.error(e); } } });
        }
        if(action.type === 'plan_dates' && typeof aiWfPlanDates === 'function') { if (aiWfPlanDates(entity, typeStr, wfActParts(action.value)[0] || 'missing')) viewNeedsUpdate = true; }
        if(WF_AI_ACTS.includes(action.type) && typeof aiWfQueue === 'function') aiWfQueue(action, entity, typeStr, wfName || triggerNameStr);
        if(action.type === 'send_email') {
            let targetEmail = '', customMsg = '';
            if(action.value && action.value.includes('|||')) { [targetEmail, customMsg] = action.value.split('|||'); } else { customMsg = action.value || ''; }
            
            const eName = entity.projectName || entity.name || entity.title || _t('unnamed');
            const ePrio = entity.priority || '-';
            const eDue = entity.dueDate || '-';
            const eStatusObj = appData.statuses.find(s => s.id === entity.status);
            const eStatus = eStatusObj ? (eStatusObj.id === 'done' ? _t('col_completed') : eStatusObj.title) : (entity.status || '-');
            const eUserObj = appData.users.find(u => u.id === entity.assigneeId);
            const eUser = eUserObj ? eUserObj.name : _t('not_assigned');
            /* Stakeholder der Aufgabe bzw. des Stacks */
            const eShObj = (appData.stakeholders || []).find(s => s.id === entity.stakeholderId);
            const eSh = eShObj ? eShObj.name : _t('no_stakeholder');
            /* Absender: der aktuell angemeldete Nutzer (statt „ProMan Automatisierung") */
            const meObj = (appData.users || []).find(u => u.id === appData.settings.currentUserId);
            const eSender = (meObj && meObj.name) ? meObj.name : 'ProMan';
            /* Auslöser: Name des Workflows (statt des internen Codes wie „task_updated") */
            const eTrigger = (wfName && String(wfName).trim()) || triggerNameStr;

            if (wfIsClock) {   /* zeitgesteuert: nur die Nachricht, keine Element-Details */
                triggerEmailNotif(eName, _tf('mail_wf_clock_body', { msg: customMsg, sender: eSender }), targetEmail, true);
                return;
            }
            const subject = _tf('mail_wf_subject', { n: eName });
            const body = _tf('mail_wf_body', { trigger: eTrigger, msg: customMsg, type: typeStr, name: eName, sh: eSh, status: eStatus, prio: ePrio, due: eDue, user: eUser, sender: eSender });
            
            triggerEmailNotif(subject, body, targetEmail, true);
        }
    });

    /* Hat die Automatisierung die Aufgabe/den Stack tatsaechlich veraendert (nicht nur eine
       Benachrichtigung ausgeloest ohne Datenaenderung), erscheint das jetzt auch im Hub unter
       "Letzte Aktivitaeten" - bisher blieben Workflow-Aenderungen dort komplett unsichtbar. */
    if(viewNeedsUpdate || structureChanged) {
        try { logActivity('fa-robot', t('act_wf_updated').replace('{w}', wfName || triggerNameStr || t('wf_bg_trigger_name')).replace('{n}', wfEntityName)); } catch(e) {}
    }

    return { viewNeedsUpdate, structureChanged };
}

/* ============================================================
   WORKFLOW-HINTERGRUNDPRÜFUNG (alle 5 Minuten)
   Prüft zustandsbasierte Workflows („Aufgabe oder Stack existiert") gegen
   alle Aufgaben und Stacks – auch ohne Benutzeraktion. Das ist v. a. für
   zeitabhängige Bedingungen wichtig (z. B. „überfällig").

   Flankengesteuert: Ein Workflow feuert pro Element nur, wenn die Bedingung
   NEU zutrifft. Solange sie weiter zutrifft, passiert nichts mehr; erst wenn
   sie einmal nicht mehr zutrifft, kann sie später erneut auslösen. Ohne das
   würden Aktionen wie „Notiz anhängen", „Aufgabe erstellen", „E-Mail senden"
   oder „Fälligkeit = heute + N" alle 5 Minuten wiederholt.

   Ereignisbasierte Auslöser (erstellt, aktualisiert, Status …) werden hier
   bewusst nicht geprüft – sie beschreiben einen Moment, keinen Zustand.
   ============================================================ */
const WF_BG_INTERVAL_MS = 5 * 60 * 1000;
const WF_BG_RETRY_MS = 30 * 1000;
const WF_BG_MIN_SPIN_MS = 900;
let _wfBgTimer = null;
let _wfBgRunning = false;

function wfBgState() {
    if (!appData.settings) appData.settings = {};
    if (!appData.settings.wfBgState || typeof appData.settings.wfBgState !== 'object') appData.settings.wfBgState = {};
    return appData.settings.wfBgState;
}
/* Signatur der Bedingungen: Wird ein Workflow umgestellt, startet seine Merkliste neu. */
function wfBgSignature(wf) {
    try { return JSON.stringify([wf.trigger, wf.conditionLogic || 'AND', wf.conditions || []]); } catch (e) { return ''; }
}
function wfBgEntry(wf) {
    const st = wfBgState();
    const sig = wfBgSignature(wf);
    if (!st[wf.id] || st[wf.id].sig !== sig) st[wf.id] = { sig, ids: [] };
    return st[wf.id];
}
/* Vom ereignisgesteuerten Pfad aufgerufen, damit die Hintergrundprüfung nicht doppelt auslöst. */
function wfBgMark(wf, entityId, matched) {
    if (!wf || wf.trigger !== 'entity_exists' || !entityId || !appData.settings) return;
    const e = wfBgEntry(wf);
    const has = e.ids.includes(entityId);
    if (matched && !has) e.ids.push(entityId);
    if (!matched && has) e.ids = e.ids.filter(x => x !== entityId);
}

function wfBgSetIndicator(on) {
    const el = document.getElementById('wfBgIndicator');
    if (!el) return;
    el.hidden = !on;
    el.setAttribute('aria-busy', on ? 'true' : 'false');
}
function wfBgUserIsBusy() {
    if (document.querySelector('.modal-overlay.active')) return true;
    const a = document.activeElement;
    return !!(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)));
}
function wfBgSchedule(ms) {
    const c = wfClockSoonMs(); if (c !== null && c < ms) ms = c;
    clearTimeout(_wfBgTimer);
    _wfBgTimer = setTimeout(runWorkflowBackgroundCheck, ms);
}

/* Zeitgesteuerter Workflow ohne Element: einmal ausführen, nur passende Aktionen */
function wfRunClock(wf) {
    const pseudo = { id: '__clock_' + wf.id, projectName: wf.name || 'Workflow', name: wf.name || 'Workflow', checklist: [], files: [], notes: '', description: '' };
    const acts = (wf.actions || []).filter(a => WF_GLOBAL_ACTS.includes(a.type));
    const prevLock = _wfExecutionLock; _wfExecutionLock = true;
    try { return executeWorkflowActions(acts, pseudo, 'task', _t('wf_entity_clock'), wf.name) || {}; }
    catch (err) { console.error('Zeit-Workflow fehlerhaft', wf.name, err); return {}; }
    finally { _wfExecutionLock = prevLock; }
}
function runWorkflowBackgroundCheck() {
    if (_wfBgRunning) return;
    let wfs;
    try { wfs = wfAll().filter(w => w.active && w.trigger === 'entity_exists'); }
    catch (e) { console.error('Workflows konnten nicht gelesen werden', e); wfBgSchedule(WF_BG_INTERVAL_MS); return; }
    if (wfs.length === 0) { wfBgSchedule(WF_BG_INTERVAL_MS); return; }
    /* Nicht mitten in eine Eingabe oder einen offenen Dialog hineinschreiben – kurz später erneut versuchen. */
    if (_wfExecutionLock || wfBgUserIsBusy()) { wfBgSchedule(WF_BG_RETRY_MS); return; }

    _wfBgRunning = true;
    const started = Date.now();
    wfBgSetIndicator(true);

    /* Kurz warten, damit der Browser das Lade-Symbol zeichnen kann, bevor gerechnet wird. */
    setTimeout(() => {
        let executed = 0, viewNeedsUpdate = false, structureChanged = false;
        try {
            const st = wfBgState();
            const entities = [
                ...(appData.tasks || []).map(x => ({ e: x, type: 'task' })),
                ...(appData.projectStacks || []).map(x => ({ e: x, type: 'stack' }))
            ];
            const liveIds = new Set(entities.map(x => x.e.id));
            const mailCatchUp = !appData.settings.wfMailOutboxV1;
            wfs.forEach(wf => {
                const entry = wfBgEntry(wf);
                if (wfIsClockOnly(wf)) {
                    let on = false;
                    try { on = evaluateConditions({}, wf.conditions, wf.conditionLogic); } catch (err) { console.error(err); }
                    if (on && !entry.ids.includes('__clock__')) {
                        const r = wfRunClock(wf); if (r.viewNeedsUpdate) viewNeedsUpdate = true; if (r.structureChanged) structureChanged = true; executed++;
                    }
                    entry.ids = on ? ['__clock__'] : [];
                    return;
                }
                const prev = new Set(entry.ids.filter(id => liveIds.has(id)));
                const now = [];
                entities.forEach(({ e, type }) => {
                    let matches = false;
                    try { matches = evaluateConditions(e, wf.conditions, wf.conditionLogic); }
                    catch (err) { console.error('Workflow-Bedingung fehlerhaft', wf.name, err); return; }
                    if (!matches) return;
                    now.push(e.id);
                    /* Bereits ausgelöst (hier oder im ereignisgesteuerten Pfad, der ebenfalls markiert)?
                       Dann nicht erneut. Früher wurde der allererste Lauf komplett unterdrückt – Elemente,
                       die dauerhaft passen (z. B. „Letzte Zeitbuchung länger her als 3 Tage"), lösten
                       dadurch nie eine Aktion aus. */
                    if (prev.has(e.id)) {
                        /* Einmalig nach dem Update: Elemente, die schon vorher passten, hatten ihre
                           Mail zwar „ausgelöst", der Browser hatte sie aber blockiert. Nur die Mail-
                           Aktionen dieser Elemente werden einmal in den E-Mail-Ausgang nachgeholt. */
                        if (mailCatchUp) {
                            const mailActs = (wf.actions || []).filter(a => a.type === 'send_email');
                            if (mailActs.length) { try { executeWorkflowActions(mailActs, e, type, t('wf_bg_trigger_name'), wf.name); } catch (err) { console.error(err); } }
                        }
                        return;
                    }
                    _wfExecutionLock = true;
                    try {
                        const res = executeWorkflowActions(wf.actions || [], e, type, t('wf_bg_trigger_name'), wf.name) || {};
                        if (res.viewNeedsUpdate) viewNeedsUpdate = true;
                        if (res.structureChanged) structureChanged = true;
                        executed++;
                    } catch (err) { console.error('Workflow-Aktion fehlerhaft', wf.name, err); }
                    _wfExecutionLock = false;
                });
                entry.ids = now;
            });
            /* Merklisten gelöschter Workflows aufräumen */
            const wfIds = new Set(wfAll().map(w => w.id));
            Object.keys(st).forEach(k => { if (!wfIds.has(k)) delete st[k]; });
            appData.settings.wfBgInitialized = true;
            appData.settings.wfMailOutboxV1 = true;
            appData.settings.wfBgLastRun = Date.now();
        } catch (err) {
            console.error('Workflow-Hintergrundprüfung fehlgeschlagen', err);
        } finally {
            _wfExecutionLock = false;
        }

        try {
            if (structureChanged || viewNeedsUpdate) saveToLocal(false);
            else saveToLocal(true);
            if (executed > 0) showToast(t('wf_bg_toast').replace('{n}', executed));
        } catch (err) { console.error(err); }

        const rest = Math.max(0, WF_BG_MIN_SPIN_MS - (Date.now() - started));
        setTimeout(() => {
            wfBgSetIndicator(false);
            const el = document.getElementById('wfBgIndicator');
            if (el) el.title = `${t('wf_bg_last')} ${new Date().toLocaleTimeString(ttLocale(), { hour: '2-digit', minute: '2-digit' })}`;
            _wfBgRunning = false;
            wfBgSchedule(WF_BG_INTERVAL_MS);
        }, rest);
    }, 60);
}

function startWorkflowBackgroundCheck() {
    /* Erster Lauf kurz nach dem Start, danach alle 5 Minuten */
    wfBgSchedule(20 * 1000);
}

function triggerWorkflows(eventName, context) {
    if(_wfExecutionLock) return;
    /* Fehler in einem Workflow dürfen NIE die auslösende Aktion (z. B. eine
       Statusänderung im Kanban oder im Modal) abbrechen. Daher ist der gesamte
       Ablauf abgesichert. */
    let activeWfs;
    try {
        activeWfs = wfAll().filter(w => w.active && (w.trigger === eventName || w.trigger === 'entity_exists'));
    } catch(err) { console.error('Workflows konnten nicht gelesen werden', err); return; }
    
    if(activeWfs.length === 0) return;
    _fcRiskCache = null;   /* Termin-Risiko neu berechnen – das auslösende Element wurde evtl. gerade verändert */

    let globalViewNeedsUpdate = false;
    let globalStructureChanged = false;

    activeWfs.forEach(wf => {
        if(wfIsClockOnly(wf)) return;   /* rein zeitgesteuert: nur die Hintergrundprüfung */
        if(eventName === 'task_status_changed' && wf.triggerValue && wf.triggerValue !== context.newStatus) return;
        let entity = context.task || context.stack || null; if(!entity) return;
        let typeStr = context.task ? 'task' : 'stack';

        let matches = false;
        try { matches = evaluateConditions(entity, wf.conditions, wf.conditionLogic); }
        catch(err) { console.error('Workflow-Bedingung fehlerhaft', wf && wf.name, err); return; }
        try { wfBgMark(wf, entity.id, matches); } catch(err) {}
        if(matches) {
            _wfExecutionLock = true;
            try {
                const res = executeWorkflowActions(wf.actions, entity, typeStr, eventName, wf.name) || {};
                if(res.viewNeedsUpdate) globalViewNeedsUpdate = true;
                if(res.structureChanged) globalStructureChanged = true;
            } catch(err) { console.error('Workflow-Aktion fehlerhaft', wf && wf.name, err); }
            _wfExecutionLock = false;
        }
    });

    if (globalStructureChanged || globalViewNeedsUpdate) {
        setTimeout(() => { 
            saveToLocal(true); 
            if(globalStructureChanged) renderView();
        }, 50);
    }
}
