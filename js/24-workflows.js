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

/* ── Betroffene Aufgaben und Stacks ────────────────────────────────
   Betroffen = passt auf Auslöser-Art und Bedingungen. Auslöser, die einen Zustand meinen, grenzen
   zusätzlich ein (abgeschlossen, pausiert, Status X) – sonst wären bei einem Workflow ohne Bedingung
   z. B. „Aufgabe wird abgeschlossen" alle Aufgaben betroffen. */
function wfAffected(wf) {
    const out = { tasks: [], stacks: [] }; const tr = wf.trigger || '';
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
    try { if (typeof uiViewAllowed !== 'function' || uiViewAllowed('workflows')) total = wfNewTotal(); } catch (e) { total = 0; }
    const places = (typeof window.wkPlacesWithView === 'function') ? window.wkPlacesWithView('workflows') : [];
    const sel = places.map(k => `[data-wkplace="${k}"]`).concat(['.wk-lens[data-wklens="workflows"]']).join(',');
    document.querySelectorAll('.wk-nav-dot').forEach(x => x.remove());
    if (!total) return;
    document.querySelectorAll(sel).forEach(el => el.insertAdjacentHTML('beforeend', `<span class="wk-nav-dot" title="${escapeHtml(_tf('wfv_new_n', { n: total }))}">${total > 99 ? '99+' : total}</span>`));
}

/* ── Ansicht Verwaltung › Workflows ───────────────────────────── */
const _wfvExpanded = new Set();
function wfvToggleMore(id, ev) { if (ev) ev.stopPropagation(); _wfvExpanded.has(id) ? _wfvExpanded.delete(id) : _wfvExpanded.add(id); wfOpenContainer(id); renderView(); }
function renderWorkflowsView(c) {
    const admin = (typeof acEnabled !== 'function' || !acEnabled() || acIsAdmin());
    const rows = wfOverview();
    let html = `<div class="wfv">
        <div class="wfv-head">
            <p>${t('wf_desc')}</p>
            ${admin ? `<button onclick="openWfEditor()"><i class="fas fa-plus"></i> ${t('wf_new')}</button>` : ''}
        </div>`;
    if (!rows.length) html += `<div class="wfv-empty"><i class="fas fa-magic"></i><p>${_t('wf_none_yet')}</p></div>`;
    html += `<div class="wfv-grid">`;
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
            html += `<div class="wfv-card${wf.active ? '' : ' inactive'}" data-wf="${wf.id}" onclick="wfOpenContainer('${wf.id}')"${admin ? ` ondblclick="tileDblClick(event, () => openWfEditor('${wf.id}'))"` : ''}>
                ${n && wf.active ? `<span class="notif-badge wfv-badge" title="${escapeHtml(_tf('wfv_new_n', { n }))}">${n}</span>` : ''}
                <div class="wfv-top">
                    <h4>${escapeHtml(wf.name || 'Workflow')}${wf.active ? '' : ` <span class="wfv-off">${_t('wfv_inactive')}</span>`}</h4>
                    ${admin ? `<div class="wfv-actions">
                        <button class="secondary icon-btn" onclick="toggleWorkflow('${wf.id}')" title="${wf.active ? _t('wfv_deactivate') : _t('wfv_activate')}"><i class="fas ${wf.active ? 'fa-toggle-on' : 'fa-toggle-off'}"></i></button>
                        <button class="secondary icon-btn" onclick="openWfEditor('${wf.id}')" title="${_t('ui_edit')}"><i class="fas fa-pen"></i></button>
                        <button class="secondary icon-btn" style="color:var(--danger);" onclick="deleteWorkflow('${wf.id}')" title="${_t('delete')}"><i class="fas fa-trash"></i></button>
                    </div>` : ''}
                </div>
                <div class="wf-row"><span class="wf-badge">${t('wf_if')}</span> <span style="font-size:13px;">${wfTriggerLabel(wf)}</span></div>
                ${wf.conditions && wf.conditions.length > 0 ? `<div class="wf-row"><span class="wf-badge" style="background:var(--warning); color:white;">${wf.conditionLogic === 'AND' ? t('wf_and') : t('wf_or')}</span> <span style="font-size:12px; color:var(--text-muted);">${wf.conditions.length} ${t('wf_conditions_n')}</span></div>` : ''}
                <div class="wf-row"><span class="wf-badge" style="background:var(--success); color:white;">${t('wf_then')}</span> <span style="font-size:12px; color:var(--text-muted);">${wf.actions.length} ${t('wf_actions_n')}</span></div>
                <div class="wfv-aff">
                    <div class="wfv-aff-head"><b>${_t('wfv_affected')}</b><span>${_tf('wfv_counts', { t: aff.tasks.length, s: aff.stacks.length })}</span></div>
                    ${list.length ? `<div class="wfv-chips">${shown.map(x => x.html).join('')}
                        ${list.length > LIMIT ? `<button type="button" class="secondary wfv-more" onclick="wfvToggleMore('${wf.id}', event)">${open ? _t('wfv_less') : _tf('wfv_more', { n: list.length - LIMIT })}</button>` : ''}</div>`
                      : `<p class="wfv-none">${_t('wfv_none')}</p>`}
                </div>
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
    if(id) {
        const _found = wfAll().find(x => x.id === id);
        if(!_found) { showToast(_t('wf_not_found'), 'error'); closeWfEditor(); return; }
        const wf = wfNormalize(_found);
        document.getElementById('wf_edit_id').value = wf.id; document.getElementById('wf_edit_name').value = wf.name; document.getElementById('wf_edit_trigger').value = wf.trigger;
        renderWfTriggerValueOptions(wf.triggerValue); document.getElementById('wf_edit_cond_logic').value = wf.conditionLogic || 'AND';
        document.getElementById('wf_edit_conditions_list').innerHTML = ''; if(wf.conditions) wf.conditions.forEach(c => addWfConditionRow(c.field, c.operator, c.value));
        document.getElementById('wf_edit_actions_list').innerHTML = ''; if(wf.actions) wf.actions.forEach(a => addWfActionRow(a.type, a.value));
    } else {
        document.getElementById('wf_edit_id').value = ''; document.getElementById('wf_edit_name').value = ''; document.getElementById('wf_edit_trigger').value = ''; document.getElementById('wf_edit_trigger_val').style.display = 'none'; document.getElementById('wf_edit_cond_logic').value = 'AND'; document.getElementById('wf_edit_conditions_list').innerHTML = ''; document.getElementById('wf_edit_actions_list').innerHTML = '';
        addWfActionRow(); 
    }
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
        if(typeSel && valSel && typeSel.value === 'set_status') renderWfActionValueInput(typeSel, valSel.value);
    });
}

function getWfFieldOptionsHtml(selected = '') {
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
            gFields.forEach(f => { html += `<option value="${f.v}" ${selected===f.v?'selected':''}>${f.l}</option>`; });
            html += `</optgroup>`;
        }
    });
    return html;
}

function getWfFieldType(field) {
    if(field === 'lastBooking') return 'since';
    if(field === 'nextBooking') return 'until';
    if(field === 'deadlineRisk') return 'risk';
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
        html = `<input type="number" class="wf-cond-val" value="${preselect}" placeholder="..." step="0.25">`;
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
        html = `<input type="text" class="wf-cond-val" value="${preselect}" placeholder="...">`;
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

function getWfActionOptionsHtml(selected = '') {
    return `<option value="set_status" ${selected==='set_status'?'selected':''}>${t('wf_act_set_stat')}</option>
    <option value="set_priority" ${selected==='set_priority'?'selected':''}>${t('wf_act_set_prio')}</option>
    <option value="set_assignee" ${selected==='set_assignee'?'selected':''}>${t('wf_act_set_ass')}</option>
    <option value="set_bucket" ${selected==='set_bucket'?'selected':''}>${t('wf_act_set_buck')}</option>
    <option value="set_stakeholder" ${selected==='set_stakeholder'?'selected':''}>${t('wf_act_set_sh')}</option>
    <option value="set_due_rel" ${selected==='set_due_rel'?'selected':''}>${t('wf_act_set_due_rel')}</option>
    <option value="set_start_tdy" ${selected==='set_start_tdy'?'selected':''}>${t('wf_act_set_start_tdy')}</option>
    <option value="clear_due" ${selected==='clear_due'?'selected':''}>${t('wf_act_clear_due')}</option>
    <option value="add_est" ${selected==='add_est'?'selected':''}>${t('wf_act_add_est')}</option>
    <option value="set_est" ${selected==='set_est'?'selected':''}>${t('wf_act_set_est')}</option>
    <option value="add_note" ${selected==='add_note'?'selected':''}>${t('wf_act_add_note')}</option>
    <option value="notif_bell" ${selected==='notif_bell'?'selected':''}>${t('wf_act_notif_bell')}</option>
    <option value="notif_toast" ${selected==='notif_toast'?'selected':''}>${t('wf_act_notif_toast')}</option>
    <option value="notif_modal" ${selected==='notif_modal'?'selected':''}>${t('wf_act_notif_modal')}</option>
    <option value="notif_push" ${selected==='notif_push'?'selected':''}>${t('wf_act_notif_push')}</option>
    <option value="create_task" ${selected==='create_task'?'selected':''}>${t('wf_a_create_task')}</option>
    <option value="create_stack" ${selected==='create_stack'?'selected':''}>${t('wf_a_create_stack')}</option>
    <option value="create_cl" ${selected==='create_cl'?'selected':''}>${t('wf_a_create_cl')}</option>
    <option value="create_ms" ${selected==='create_ms'?'selected':''}>${t('wf_a_create_ms')}</option>
    <option value="send_email" ${selected==='send_email'?'selected':''}>${t('wf_act_send_email')}</option>
    `;
}

/* Welche Art Entität löst diesen Workflow aus? Entscheidet, welche Status-Werte im Editor sinnvoll sind. */
function wfActionTargetKind() {
    const trig = document.getElementById('wf_edit_trigger') ? document.getElementById('wf_edit_trigger').value : '';
    if(trig.indexOf('stack_') === 0) return 'stack';
    if(trig.indexOf('task_') === 0) return 'task';
    return 'both'; /* 'entity_exists' oder noch kein Auslöser gewählt */
}
function renderWfActionValueInput(actionSelectEl, preselect = '') {
    const action = actionSelectEl.value; const container = actionSelectEl.parentElement.querySelector('.wf-act-val-container'); let html = '';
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
    else if(action === 'set_assignee') { html = `<select class="wf-act-val"><option value="">${_t('wf_empty_opt')}</option>` + appData.users.map(u => `<option value="${u.id}" ${u.id===preselect?'selected':''}>${u.name}</option>`).join('') + `</select>`; } 
    else if(action === 'set_bucket') { html = `<select class="wf-act-val"><option value="">${_t('wf_empty_opt')}</option>` + appData.buckets.map(b => `<option value="${b}" ${b===preselect?'selected':''}>${b}</option>`).join('') + `</select>`; } 
    else if(action === 'set_stakeholder') { html = `<select class="wf-act-val"><option value="">${_t('wf_empty_opt')}</option>` + appData.stakeholders.map(s => `<option value="${s.id}" ${s.id===preselect?'selected':''}>${s.name}</option>`).join('') + `</select>`; } 
    else if(action === 'set_due_rel') { html = `<div style="display:flex; align-items:center; gap:5px; width:100%;"><input type="number" class="wf-act-val" value="${preselect}" placeholder="X" style="width:60px; min-width:60px; flex:none;"> <span style="font-size:12px; white-space:nowrap;">${t('wf_days_from_now')}</span></div>`; } 
    else if(action === 'set_start_tdy' || action === 'clear_due') { html = `<input type="hidden" class="wf-act-val" value="0"><span style="font-size:12px; color:var(--text-muted); display:flex; align-items:center; height:100%;">${t('wf_no_val_needed')}</span>`; } 
    else if(action === 'add_est' || action === 'set_est') { html = `<div style="display:flex; align-items:center; gap:5px; width:100%;"><input type="number" class="wf-act-val" value="${preselect}" placeholder="X" step="0.25" style="width:70px; min-width:70px; flex:none;"> <span style="font-size:12px; white-space:nowrap;">${t('wf_hours')}</span></div>`; } 
    else if(['create_task', 'create_stack', 'create_cl', 'create_ms', 'notif_bell', 'notif_toast', 'notif_modal', 'notif_push'].includes(action)) { html = `<input type="text" class="wf-act-val" placeholder="${_t('wf_text_ph')}" value="${preselect}">`; }
    else if(action === 'send_email') { 
        let pEmail = '', pMsg = '';
        if(preselect && preselect.includes('|||')) { [pEmail, pMsg] = preselect.split('|||'); } else { pMsg = preselect; }
        html = `<div style="display:flex; gap:5px; width:100%;">
            <input type="email" placeholder="${_t('wf_email_ph')}" value="${pEmail}" style="width:140px; min-width:140px; flex:none;" onchange="this.parentElement.querySelector('.wf-act-val').value = this.value + '|||' + this.nextElementSibling.value">
            <input type="text" placeholder="${t('wf_msg_ph')}" value="${pMsg}" style="flex:1;" onchange="this.parentElement.querySelector('.wf-act-val').value = this.previousElementSibling.value + '|||' + this.value">
            <input type="hidden" class="wf-act-val" value="${preselect}">
        </div>`;
    }
    else { html = `<input type="text" class="wf-act-val" placeholder="..." value="${preselect}">`; }
    container.innerHTML = html;
}

function addWfActionRow(type='set_status', value='') {
    const list = document.getElementById('wf_edit_actions_list'); const div = document.createElement('div'); div.className = 'wf-rule-row';
    div.innerHTML = `<select class="wf-act-type" onchange="renderWfActionValueInput(this)" style="flex:1;">${getWfActionOptionsHtml(type)}</select><div class="wf-act-val-container"></div><button class="secondary icon-btn" style="color:var(--danger); flex-shrink:0;" onclick="this.parentElement.remove()" title="${_t('delete')}"><i class="fas fa-trash"></i></button>`;
    list.appendChild(div); renderWfActionValueInput(div.querySelector('.wf-act-type'), value);
}

// Liest den Editor aus für Speichern & Testen
function getWorkflowStateFromEditor() {
    const id = document.getElementById('wf_edit_id').value || generateId();
    const name = document.getElementById('wf_edit_name').value.trim(); 
    const trigger = document.getElementById('wf_edit_trigger').value; 
    const triggerValue = document.getElementById('wf_edit_trigger_val').value; 
    const logic = document.getElementById('wf_edit_cond_logic').value;
    
    const conditions = []; 
    document.getElementById('wf_edit_conditions_list').querySelectorAll('.wf-rule-row').forEach(row => { 
        const f = row.querySelector('.wf-cond-field'); const o = row.querySelector('.wf-cond-op'); const v = row.querySelector('.wf-cond-val'); 
        if(f && o && v) conditions.push({ field: f.value, operator: o.value, value: v.value }); 
    });
    
    const actions = []; 
    document.getElementById('wf_edit_actions_list').querySelectorAll('.wf-rule-row').forEach(row => { 
        const t = row.querySelector('.wf-act-type'); const v = row.querySelector('.wf-act-val'); 
        if(t && v && v.value !== undefined) actions.push({ type: t.value, value: v.value }); 
    });

    return { id, name, trigger, triggerValue, conditionLogic: logic, conditions, actions, active: true };
}

function saveWorkflow() {
    const wfData = getWorkflowStateFromEditor();
    if(!wfData.name || !wfData.trigger) return showToast(_t('wf_need_name_trigger'), 'error');
    if(wfData.actions.length === 0) return showToast(_t('wf_need_action'), 'error');
    
    if(!appData.settings.workflows) appData.settings.workflows = [];
    const idx = appData.settings.workflows.findIndex(x => x.id === wfData.id);
    if(idx > -1) { 
        wfData.active = appData.settings.workflows[idx].active; 
        appData.settings.workflows[idx] = wfData; 
    } else { 
        appData.settings.workflows.push(wfData); 
    }
    saveToLocal(); closeWfEditor(); renderWorkflows(); showToast(_t('wf_saved'));
}

function deleteWorkflow(id) { if(confirm(_t('wf_confirm_delete'))) { appData.settings.workflows = appData.settings.workflows.filter(w => w.id !== id); saveToLocal(); renderWorkflows(); showToast(_t('wf_deleted')); } }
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
    const wfEntityKind = typeStr === 'stack' ? t('wf_entity_stack') : t('task');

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
            appData.customBellNotifs.push({ id: generateId(), title: `${wfEntityKind}: ${wfEntityName}`, desc: action.value, date: Date.now(), entityId: entity.id, entityType: typeStr });
            viewNeedsUpdate = true; 
        }
        if(action.type === 'notif_toast') { _rawToast(`🤖 ${wfEntityKind}: ${wfEntityName} — ${action.value}`, 'info'); }
        if(action.type === 'notif_modal') { showNotifModal(`${wfEntityKind}: ${wfEntityName}`, action.value, 'info'); }
        if(action.type === 'notif_push') { sendPushNotification(`${wfEntityKind}: ${wfEntityName}`, { body: action.value, data: { entity: typeStr === 'stack' ? 'stack' : 'task', id: entity.id } }); }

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
    clearTimeout(_wfBgTimer);
    _wfBgTimer = setTimeout(runWorkflowBackgroundCheck, ms);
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
