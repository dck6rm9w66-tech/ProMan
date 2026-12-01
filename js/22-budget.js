/* ProMan · Budget, Stundensätze, Posten ausschliessen */

function getUserHourlyRate(userId) {
    if (!userId) return null;
    const u = appData.users.find(x => x.id === userId);
    if (!u) return null;
    if (u.hourlyRate === null || u.hourlyRate === undefined || u.hourlyRate === '') return null;
    const v = parseFloat(u.hourlyRate);
    return isNaN(v) ? null : v;
}
function getGlobalCurrency() {
    const c = appData.settings ? appData.settings.currency : null;
    return (c === 'CHF' || c === 'EUR' || c === 'USD') ? c : 'EUR';
}
function updateGlobalCurrency(val) {
    appData.settings.currency = (val === 'CHF' || val === 'EUR' || val === 'USD') ? val : 'EUR';
    saveToLocal(true);
    const tl = document.getElementById('t_currency_label'); if (tl) tl.textContent = getGlobalCurrency();
    const sl = document.getElementById('s_currency_label'); if (sl) sl.textContent = getGlobalCurrency();
    renderView();
}
function getDefaultHourlyRate() {
    const v = parseFloat(appData.settings ? appData.settings.defaultHourlyRate : null);
    return isNaN(v) ? 0 : v;
}
/*
 * Der Stundensatz richtet sich immer nach der zuständigen Person.
 * Reihenfolge: Zuständiger des Checkpunkts/Milestones → der Aufgabe → des Stacks.
 * Ist niemand zuständig (oder für die Person kein Satz hinterlegt), gilt der Standard-Lohn/h.
 */
function getEffectiveHourlyRate(checkpoint, task, stack) {
    const candidates = [
        checkpoint && checkpoint.assigneeId,
        task && task.assigneeId,
        stack && stack.assigneeId
    ];
    for (const uid of candidates) {
        const r = getUserHourlyRate(uid);
        if (r !== null) return r;
    }
    return getDefaultHourlyRate();
}
/* Tatsächlich erfasste Stunden einer Aufgabe (Zeitbuchungen; ersatzweise der Ist-Aufwand). */
function getTaskTrackedHours(task) {
    if (!task) return 0;
    const logged = (appData.timeLogs || []).filter(l => l.taskId === task.id)
        .reduce((sum, l) => sum + (parseFloat(l.hours) || 0), 0);
    if (logged > 0) return logged;
    return parseFloat(task.spentTime) || 0;
}
/*
 * Verbrauchtes Budget einer Aufgabe = tatsächlich erfasste Zeit × Stundensatz.
 * (Früher wurden bei vorhandener Checkliste die GEPLANTEN Dauern gerechnet – das
 *  hat den Verbrauch massiv überschätzt und passte nicht zur Verlaufsgrafik.)
 */
function getTaskConsumedBudget(task) {
    if (!task) return 0;
    const stack = task.projectStackId ? appData.projectStacks.find(s => s.id === task.projectStackId) : null;
    return getTaskTrackedHours(task) * getEffectiveHourlyRate(null, task, stack);
}
function getStackConsumedBudget(stack) {
    if (!stack) return 0;
    return appData.tasks.filter(t => t.projectStackId === stack.id).reduce((sum, t) => sum + getTaskConsumedBudget(t), 0);
}
/* Baut eine kleine Statuszeile mit Fortschrittsbalken für die Budget-Anzeige (Modal & Übersicht) */
function buildBudgetSummaryHtml(targetBudget, currency, consumed) {
    const target = parseFloat(targetBudget) || 0;
    if (target <= 0) return '';
    const pct = Math.round((consumed / target) * 100);
    const barColor = pct > 100 ? 'var(--danger)' : (pct >= 80 ? 'var(--warning)' : 'var(--success)');
    const remaining = target - consumed;
    return `<div style="background:var(--bg-color); border:1px solid var(--border-color); border-radius:var(--radius); padding:12px;">
        <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:6px;">
            <span><b>${consumed.toFixed(2)} ${currency}</b> ${t('budget_consumed')}</span>
            <span style="color:var(--text-muted);">${t('budget_target')}: ${target.toFixed(2)} ${currency}</span>
        </div>
        <div class="pb-container"><div class="pb-fill" style="width:${Math.min(pct,100)}%; background:${barColor};"></div></div>
        <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted); margin-top:4px;">
            <span>${pct}% ${t('budget_used_pct')}</span>
            <span>${remaining >= 0 ? t('budget_remaining') + ': ' + remaining.toFixed(2) + ' ' + currency : t('budget_over') + ': ' + Math.abs(remaining).toFixed(2) + ' ' + currency}</span>
        </div>
    </div>`;
}

/* Ermittelt den effektiven Stundensatz einer einzelnen Zeitbuchung (Checkpunkt > Aufgabe > Stack). */
function getLogHourlyRate(log) {
    const task = appData.tasks.find(x => x.id === log.taskId);
    if (!task) return 0;
    const stack = task.projectStackId ? appData.projectStacks.find(s => s.id === task.projectStackId) : null;
    return getEffectiveHourlyRate(null, task, stack);
}

/* Währung einer Aufgabe: eigene > Stack-Währung > Standard */
function getTaskCurrency(task) {
    /* Die Währung ist global (Einstellungen) - frühere Einzelwährungen werden ignoriert. */
    return getGlobalCurrency();
}

/* Aggregiert die verbrauchten Budgetkosten (Stunden × effektiver Satz) je Kalendermonat, gruppiert nach Währung. */
function getBudgetConsumptionByMonth() {
    const byCurrencyMonth = {}; /* { currency: { 'YYYY-MM': amount } } */
    (appData.timeLogs || []).forEach(log => {
        if (!log || !log.date) return;
        const task = appData.tasks.find(x => x.id === log.taskId);
        if (!task) return;
        if (bxTaskExcluded(task)) return;   /* aus der Budget-Berechnung genommen */
        const rate = getLogHourlyRate(log);
        if (rate <= 0) return;
        const cur = getTaskCurrency(task);
        const month = String(log.date).slice(0, 7);
        const cost = (parseFloat(log.hours) || 0) * rate;
        if (!byCurrencyMonth[cur]) byCurrencyMonth[cur] = {};
        byCurrencyMonth[cur][month] = (byCurrencyMonth[cur][month] || 0) + cost;
    });
    return byCurrencyMonth;
}

/* Aggregiert alle erfassten Stunden je Kalendermonat (unabhängig von Sätzen/Budgets). */
function getHoursByMonth() {
    const byMonth = {};
    (appData.timeLogs || []).forEach(log => {
        if (!log || !log.date) return;
        if (bxLogExcluded(log)) return;
        const month = String(log.date).slice(0, 7);
        byMonth[month] = (byMonth[month] || 0) + (parseFloat(log.hours) || 0);
    });
    return byMonth;
}

/* Baut ein kleines Balken-Trenddiagramm im Hub-Stil. rows: [{label, value, title}] */
function buildBudgetTrendBars(rows, color) {
    if (!rows.length) return `<div class="wk-tr-empty">${t('today_no_bookings')}</div>`;
    const max = Math.max(0.0001, ...rows.map(r => r.value));
    return rows.map(r => `<div class="wk-tr-col" title="${escapeHtml(r.title)}"><div class="wk-tr-bar"><span class="wk-tr-fill" style="height:${Math.max(2, Math.round(r.value / max * 100))}%;background:${color}"></span></div><u>${escapeHtml(r.label)}</u></div>`).join('');
}

/* Speichert das globale Monatsbudget aus der Budget-Ansicht */
function saveMonthlyBudget() {
    const amtEl = document.getElementById('mb_amount');
    if (!amtEl) return;
    const raw = amtEl.value;
    appData.settings.monthlyBudget = (raw !== '' && parseFloat(raw) > 0) ? parseFloat(raw) : null;
    saveToLocal(true);
    renderTimeTracking(document.getElementById('mainContainer'));
    showToast(appData.settings.monthlyBudget ? t('mb_saved') : t('mb_cleared'));
}

/*
 * Berechnet Trend-Kennzahlen für das globale Monatsbudget in einer Währung.
 * Liefert u. a. Verbrauch des laufenden Monats, Veränderung zum Vormonat,
 * 3-Monats-Durchschnitt, Tagesdurchschnitt (Burn Rate) und Hochrechnung zum Monatsende.
 */
function getMonthlyBudgetTrends(currency) {
    const byCur = getBudgetConsumptionByMonth();
    const monthMap = byCur[currency] || {};
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const curKey = now.getFullYear() + '-' + pad(now.getMonth() + 1);
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevKey = prevDate.getFullYear() + '-' + pad(prevDate.getMonth() + 1);

    const current = monthMap[curKey] || 0;
    const previous = monthMap[prevKey] || 0;

    /* Veränderung zum Vormonat in Prozent */
    let deltaPct = null;
    if (previous > 0) deltaPct = ((current - previous) / previous) * 100;
    else if (current > 0) deltaPct = 100;

    /* Durchschnitt der letzten 3 abgeschlossenen Monate */
    const past = [];
    for (let i = 1; i <= 3; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const k = d.getFullYear() + '-' + pad(d.getMonth() + 1);
        past.push(monthMap[k] || 0);
    }
    const avg3 = past.reduce((a, b) => a + b, 0) / 3;

    /* Burn Rate und Hochrechnung – auf Basis der ARBEITSTAGE aus den Einstellungen,
       damit Wochenenden den Tagesschnitt nicht verfälschen. */
    const dayOfMonth = now.getDate();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const wd = (appData.settings && appData.settings.workDays && appData.settings.workDays.length)
        ? appData.settings.workDays : [1, 2, 3, 4, 5];
    let workDaysElapsed = 0, workDaysTotal = 0;
    for (let d = 1; d <= daysInMonth; d++) {
        const dow = new Date(now.getFullYear(), now.getMonth(), d).getDay();
        if (!wd.includes(dow)) continue;
        workDaysTotal++;
        if (d <= dayOfMonth) workDaysElapsed++;
    }
    const workDaysLeft = Math.max(0, workDaysTotal - workDaysElapsed);

    /*
     * Tagesverbrauch über ein gleitendes 30-Tage-Fenster statt nur über den laufenden Monat.
     * Sonst ergibt eine einzelne Buchung am Monatsanfang einen absurd hohen Tageswert
     * (z. B. 1.000 statt ~45) und damit eine völlig überzogene Hochrechnung.
     */
    const windowDays = 30;
    const winStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (windowDays - 1));
    let windowSpend = 0, windowWorkDays = 0;
    for (let i = 0; i < windowDays; i++) {
        const d = new Date(winStart.getFullYear(), winStart.getMonth(), winStart.getDate() + i);
        const key = d.getFullYear() + '-' + pad(d.getMonth() + 1);
        const dayKey = key + '-' + pad(d.getDate());
        if (wd.includes(d.getDay())) windowWorkDays++;
        /* Tageswerte aus den Buchungen dieses Tages */
        (appData.timeLogs || []).forEach(log => {
            if (!log || log.date !== dayKey) return;
            const task = appData.tasks.find(x => x.id === log.taskId);
            if (!task || getTaskCurrency(task) !== currency) return;
            if (bxTaskExcluded(task)) return;
            const rate = getLogHourlyRate(log);
            if (rate > 0) windowSpend += (parseFloat(log.hours) || 0) * rate;
        });
    }
    const perDay = windowWorkDays > 0 ? windowSpend / windowWorkDays : 0;
    /* Hochrechnung = bereits verbraucht + erwarteter Verbrauch der verbleibenden Arbeitstage */
    const projection = current + (perDay * workDaysLeft);

    /* Alle Monate aufsteigend – für die Verlaufsgrafik */
    const allMonths = Object.keys(monthMap).sort();

    return { monthMap, allMonths, curKey, prevKey, current, previous, deltaPct, avg3, perDay, projection, dayOfMonth, daysInMonth, workDaysElapsed, workDaysTotal, workDaysLeft };
}

/*
 * Budget-Übersicht (Zeit → Budget).
 * Zeigt IMMER Kennzahlen und Grafiken – auch wenn noch gar kein Zielbudget hinterlegt ist:
 * dann werden ersatzweise die erfassten Stunden bzw. die bereits angefallenen Kosten dargestellt.
 */
/* ══════════════════════════════════════════════════════════════════
   BUDGET – Posten aus der Berechnung nehmen (Aufgaben, Stacks, Stakeholder, Buckets)
   Gespeichert in appData.settings.budgetExclude. Ein ausgeschlossener Stack, Stakeholder
   oder Bucket nimmt alle zugehörigen Aufgaben (und deren Buchungen) mit heraus.
   ══════════════════════════════════════════════════════════════════ */
function bxGet() {
    const s = appData.settings || (appData.settings = {});
    let x = s.budgetExclude;
    if (!x || typeof x !== 'object') x = s.budgetExclude = {};
    ['task', 'stack', 'sh', 'bucket'].forEach(k => { if (!Array.isArray(x[k])) x[k] = []; });
    return x;
}
function bxCount() { const x = bxGet(); return x.task.length + x.stack.length + x.sh.length + x.bucket.length; }
/* Grund des Ausschlusses: null = einbezogen, sonst {kind, name, direct} */
function bxStackReason(s) {
    if (!s) return null; const x = bxGet();
    if (x.stack.includes(s.id)) return { kind: 'stack', name: s.name, direct: true };
    if (s.stakeholderId && x.sh.includes(s.stakeholderId)) { const sh = (appData.stakeholders || []).find(q => q.id === s.stakeholderId); return { kind: 'sh', name: sh ? sh.name : '' }; }
    if (s.bucket && x.bucket.includes(s.bucket)) return { kind: 'bucket', name: s.bucket };
    return null;
}
function bxTaskReason(tk) {
    if (!tk) return null; const x = bxGet();
    if (x.task.includes(tk.id)) return { kind: 'task', name: tk.projectName, direct: true };
    if (tk.stakeholderId && x.sh.includes(tk.stakeholderId)) { const sh = (appData.stakeholders || []).find(q => q.id === tk.stakeholderId); return { kind: 'sh', name: sh ? sh.name : '' }; }
    if (tk.bucket && x.bucket.includes(tk.bucket)) return { kind: 'bucket', name: tk.bucket };
    if (tk.projectStackId) { const st = (appData.projectStacks || []).find(q => q.id === tk.projectStackId); const r = bxStackReason(st); if (r) return { kind: r.direct ? 'stack' : r.kind, name: r.direct ? (st && st.name) : r.name }; }
    return null;
}
function bxTaskExcluded(tk) { return !!bxTaskReason(tk); }
function bxStackExcluded(s) { return !!bxStackReason(s); }
/* Buchung: Aufgabe – oder direkt auf einen Stack gebucht */
function bxLogExcluded(log) {
    if (!log || !bxCount()) return false;
    let tk = (appData.tasks || []).find(q => q.id === log.taskId);
    /* auch Buchungen gelöschter Aufgaben (Papierkorb) ihrem Stack/Stakeholder/Bucket zuordnen */
    if (!tk) { const del = (appData.deletedItems || []).find(d => d && d.type === 'task' && d.data && d.data.id === log.taskId); if (del) tk = del.data; }
    if (tk) return bxTaskExcluded(tk);
    const st = (appData.projectStacks || []).find(q => q.id === log.taskId);
    return st ? bxStackExcluded(st) : false;
}
function bxToggle(kind, id) {
    const x = bxGet(); const arr = x[kind]; if (!arr) return;
    const i = arr.indexOf(id);
    if (i >= 0) arr.splice(i, 1); else arr.push(id);
    saveToLocal(true); bxRerenderKeepScroll();
}
function bxReset() { const x = bxGet(); x.task = []; x.stack = []; x.sh = []; x.bucket = []; saveToLocal(true); bxRerenderKeepScroll(); showToast(_t('bx_reset_done'), 'success'); }
function bxRerenderKeepScroll() {
    const mc = document.getElementById('mainContainer'); const se = document.scrollingElement;
    const a = mc ? mc.scrollTop : 0, b = se ? se.scrollTop : 0;
    const bc = document.getElementById('tt_budgets_container'); const cIn = bc ? bc.scrollTop : 0;
    ttRerender();
    if (mc) mc.scrollTop = a; if (se) se.scrollTop = b;
    const bc2 = document.getElementById('tt_budgets_container'); if (bc2) bc2.scrollTop = cIn;
}
let bxOpen = false, bxTab = 'task', bxQuery = '';
function bxSetOpen(v) { bxOpen = v; bxRerenderKeepScroll(); if (v) setTimeout(() => { const q = document.getElementById('bx_q'); if (q) try { q.focus({ preventScroll: true }); } catch (e) {} }, 30); }
function bxSetTab(tab) { bxTab = tab; bxQuery = ''; bxRerenderKeepScroll(); }
function bxSearch(v) { bxQuery = v || ''; const box = document.getElementById('bx_list'); if (box) box.innerHTML = bxListHtml(); }
function bxReasonText(r) {
    if (!r || r.direct) return '';
    const lbl = { stack: _t('bx_tab_stack_one'), sh: _t('bx_tab_sh_one'), bucket: _t('bx_tab_bucket_one'), task: _t('bx_tab_task_one') }[r.kind] || '';
    return _tf('bx_via', { x: lbl + ' „' + escapeHtml(r.name || '') + '“' });
}
function bxEntries(kind) {
    if (kind === 'task') return (appData.tasks || []).map(tk => { const st = tk.projectStackId ? (appData.projectStacks || []).find(q => q.id === tk.projectStackId) : null; return { id: tk.id, name: tk.projectName || _t('unnamed'), meta: st ? st.name : '', done: isTaskDone(tk), reason: bxTaskReason(tk) }; });
    if (kind === 'stack') return (appData.projectStacks || []).map(s => ({ id: s.id, name: s.name || _t('unnamed'), meta: '', done: s.status === 'completed', reason: bxStackReason(s) }));
    if (kind === 'sh') return (appData.stakeholders || []).map(s => ({ id: s.id, name: s.name || _t('unnamed'), meta: '', color: s.color, reason: bxGet().sh.includes(s.id) ? { direct: true } : null }));
    return (appData.buckets || []).map(b => ({ id: b, name: b, meta: '', color: (typeof getBucketColor === 'function') ? getBucketColor(b) : '', reason: bxGet().bucket.includes(b) ? { direct: true } : null }));
}
function bxListHtml() {
    const q = bxQuery.trim().toLowerCase();
    const list = bxEntries(bxTab).filter(it => !q || (it.name + ' ' + it.meta).toLowerCase().includes(q));
    if (!list.length) return `<div class="bx-empty">${_t('bx_none')}</div>`;
    const ic = { task: 'fa-tasks', stack: 'fa-folder', sh: 'fa-user-tie', bucket: 'fa-box-open' }[bxTab];
    return list.map(it => {
        const direct = !!(it.reason && it.reason.direct), implicit = !!(it.reason && !it.reason.direct);
        const on = !it.reason;
        const idEsc = String(it.id).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        return `<label class="bx-row${on ? '' : ' is-out'}${implicit ? ' is-implicit' : ''}${it.done ? ' is-done' : ''}">
            <span class="bx-ic"${it.color ? ` style="color:${it.color}"` : ''}><i class="fas ${ic}"></i></span>
            <span class="bx-txt"><b>${escapeHtml(it.name)}</b>${it.meta ? `<small>${escapeHtml(it.meta)}</small>` : ''}${implicit ? `<small class="bx-via">${bxReasonText(it.reason)}</small>` : ''}</span>
            <span class="bx-state">${on ? _t('bx_in') : _t('bx_out')}</span>
            <input type="checkbox" class="bx-switch" ${on ? 'checked' : ''} ${implicit ? 'disabled' : ''} onchange="bxToggle('${bxTab}','${idEsc}')" aria-label="${escapeHtml(it.name)}: ${on ? _t('bx_exclude') : _t('bx_include')}">
        </label>`;
    }).join('');
}
function bxPanelHtml() {
    const x = bxGet(); const n = bxCount();
    const name = (kind, id) => {
        if (kind === 'task') { const tk = (appData.tasks || []).find(q => q.id === id); return tk ? tk.projectName : null; }
        if (kind === 'stack') { const s = (appData.projectStacks || []).find(q => q.id === id); return s ? s.name : null; }
        if (kind === 'sh') { const s = (appData.stakeholders || []).find(q => q.id === id); return s ? s.name : null; }
        return id;
    };
    const ic = { task: 'fa-tasks', stack: 'fa-folder', sh: 'fa-user-tie', bucket: 'fa-box-open' };
    let chips = '';
    ['stack', 'task', 'sh', 'bucket'].forEach(k => x[k].forEach(id => {
        const nm = name(k, id); if (nm === null || nm === undefined) return;
        const idEsc = String(id).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        chips += `<span class="bx-chip"><i class="fas ${ic[k]}"></i>${escapeHtml(nm)}<button type="button" class="secondary bx-chip-x" onclick="bxToggle('${k}','${idEsc}')" title="${_t('bx_include')}" aria-label="${_t('bx_include')}: ${escapeHtml(nm)}"><i class="fas fa-xmark"></i></button></span>`;
    }));
    const cnt = (k) => x[k].length ? ` <span class="bx-tab-n">${x[k].length}</span>` : '';
    return `<div class="bx-panel${n ? ' has-out' : ''}">
        <div class="bx-head">
            <div class="bx-title"><i class="fas fa-filter-circle-xmark"></i><div><b>${_t('bx_title')}</b><span>${n ? _tf('bx_n_out', { n }) : _t('bx_all_in')}</span></div></div>
            <div class="bx-head-acts">
                ${n ? `<button type="button" class="secondary bx-link" onclick="bxReset()"><i class="fas fa-rotate-left"></i> ${_t('bx_reset')}</button>` : ''}
                <button type="button" class="secondary bx-toggle" aria-expanded="${bxOpen}" onclick="bxSetOpen(${!bxOpen})"><i class="fas ${bxOpen ? 'fa-check' : 'fa-sliders'}"></i> ${bxOpen ? _t('bx_done') : _t('bx_adjust')}</button>
            </div>
        </div>
        ${chips ? `<div class="bx-chips">${chips}</div>` : ''}
        ${bxOpen ? `<div class="bx-body">
            <div class="bx-tabs" role="tablist">
                ${['task', 'stack', 'sh', 'bucket'].map(k => `<button type="button" role="tab" class="secondary bx-tab" aria-selected="${bxTab === k}" onclick="bxSetTab('${k}')"><i class="fas ${ic[k]}"></i> ${_t('bx_tab_' + k)}${cnt(k)}</button>`).join('')}
            </div>
            <div class="bx-search"><i class="fas fa-search"></i><input type="search" id="bx_q" value="${escapeHtml(bxQuery)}" placeholder="${_t('bx_search')}" oninput="bxSearch(this.value)"></div>
            <div class="bx-list" id="bx_list">${bxListHtml()}</div>
            <p class="bx-hint"><i class="fas fa-circle-info"></i> ${_t('bx_hint')}</p>
        </div>` : ''}
    </div>`;
}
/* kleiner Knopf an Zeilen der Budget-Ansicht: direkt aus der Berechnung nehmen */
function bxRowBtn(kind, id) {
    return `<button type="button" class="secondary bx-row-btn" onclick="event.stopPropagation(); bxToggle('${kind}','${id}')" title="${_t('bx_exclude')}" aria-label="${_t('bx_exclude')}"><i class="fas fa-eye-slash"></i></button>`;
}

function renderBudgetsOverview(c) {
    if (!c) return;

    /* ── Datenbasis ── */
    const stacksWithBudget = (appData.projectStacks || []).filter(s => parseFloat(s.targetBudget) > 0 && !bxStackExcluded(s));
    const standaloneTasksWithBudget = (appData.tasks || []).filter(t_obj => !t_obj.projectStackId && parseFloat(t_obj.targetBudget) > 0 && !bxTaskExcluded(t_obj));

    const items = [];
    stacksWithBudget.forEach(s => items.push({
        type: 'stack', id: s.id, name: s.name || t('unnamed'),
        target: parseFloat(s.targetBudget) || 0, currency: getGlobalCurrency(),
        consumed: getStackCostInRange(s), status: s.status
    }));
    standaloneTasksWithBudget.forEach(t_obj => items.push({
        type: 'task', id: t_obj.id, name: t_obj.projectName || t('unnamed'),
        target: parseFloat(t_obj.targetBudget) || 0, currency: getGlobalCurrency(),
        consumed: getTaskCostInRange(t_obj), status: t_obj.status
    }));
    const hasBudgets = items.length > 0;

    /* Kosten aller Aufgaben (auch ohne Zielbudget) – nach Währung */
    const costByCurrency = {};
    let totalCostAll = 0;
    (appData.tasks || []).forEach(t_obj => {
        if (bxTaskExcluded(t_obj)) return;
        const cost = getTaskCostInRange(t_obj);
        if (cost <= 0) return;
        const cur = getTaskCurrency(t_obj);
        costByCurrency[cur] = (costByCurrency[cur] || 0) + cost;
        totalCostAll += cost;
    });

    const rangeOn = ttRangeActive();
    const totalHours = ttRangeLogs().filter(l => !bxLogExcluded(l)).reduce((s, l) => s + (parseFloat(l.hours) || 0), 0);
    const consumptionByMonth = getBudgetConsumptionByMonth();
    const hoursByMonth = getHoursByMonth();
    /* Monate, die den gewählten Zeitraum berühren (Monatswerte selbst bleiben vollständig) */
    const rb = ttRangeBounds();
    const monthInRange = (m) => (!rb.from || m >= rb.from.slice(0, 7)) && (!rb.to || m <= rb.to.slice(0, 7));
    const monthsLimit = rangeOn ? 12 : 6;
    const hasCostData = Object.keys(consumptionByMonth).length > 0;

    /* Summen je Währung für budgetierte Posten */
    const byCurrency = {};
    items.forEach(it => {
        if (!byCurrency[it.currency]) byCurrency[it.currency] = { target: 0, consumed: 0, count: 0, over: 0 };
        byCurrency[it.currency].target += it.target;
        byCurrency[it.currency].consumed += it.consumed;
        byCurrency[it.currency].count++;
        if (it.consumed > it.target) byCurrency[it.currency].over++;
    });

    let html = '';

    /* ══ GLOBALES MONATSBUDGET – Eingabe + Trendauswertung ══ */
    const mbCur = getGlobalCurrency();
    const mbAmount = parseFloat(appData.settings.monthlyBudget) || 0;

    html += `<div style="background:var(--surface-color); border:1px solid var(--border-color); border-radius:var(--radius); padding:16px 20px; margin-bottom:14px;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap;">
            <div style="min-width:0;">
                <div style="font-size:13px; font-weight:700;"><i class="fas fa-wallet" style="color:var(--primary-color); margin-right:8px;"></i>${t('mb_title')}</div>
                <div style="font-size:11px; color:var(--text-muted); margin-top:3px;">${t('mb_hint')}</div>
            </div>
            <div style="display:flex; gap:6px; align-items:center; flex-shrink:0;">
                <input type="number" id="mb_amount" min="0" step="1" placeholder="0.00" value="${mbAmount > 0 ? mbAmount : ''}" style="width:120px; text-align:right;">
                <span style="display:inline-flex; align-items:center; padding:0 10px; font-size:12px; color:var(--text-muted); border:1px solid var(--border-color); border-radius:var(--radius);">${mbCur}</span>
                <button class="secondary" onclick="saveMonthlyBudget()"><i class="fas fa-check"></i> ${t('save')}</button>
            </div>
        </div>
    </div>`;

    if (mbAmount > 0) {
        const tr = getMonthlyBudgetTrends(mbCur);
        const usedPct = Math.round((tr.current / mbAmount) * 100);
        const projPct = Math.round((tr.projection / mbAmount) * 100);
        const remaining = mbAmount - tr.current;
        const usedColor = usedPct > 100 ? 'var(--danger)' : (usedPct >= 80 ? 'var(--warning)' : 'var(--success)');
        const projColor = projPct > 100 ? 'var(--danger)' : (projPct >= 80 ? 'var(--warning)' : 'var(--success)');
        const daysLeft = Math.max(0, tr.workDaysLeft || 0);
        const dailyAllowance = daysLeft > 0 ? Math.max(0, remaining) / daysLeft : 0;

        const arrow = (v) => v === null ? '' : (v > 0 ? '<i class="fas fa-arrow-up"></i>' : (v < 0 ? '<i class="fas fa-arrow-down"></i>' : '<i class="fas fa-minus"></i>'));
        const deltaColor = tr.deltaPct === null ? 'var(--text-muted)' : (tr.deltaPct > 0 ? 'var(--danger)' : (tr.deltaPct < 0 ? 'var(--success)' : 'var(--text-muted)'));
        const deltaTxt = tr.deltaPct === null ? '–' : (tr.deltaPct > 0 ? '+' : '') + ttNum(Math.round(tr.deltaPct * 10) / 10) + '%';
        const avgDelta = tr.avg3 > 0 ? ((tr.current - tr.avg3) / tr.avg3) * 100 : null;
        const avgDeltaTxt = avgDelta === null ? '–' : (avgDelta > 0 ? '+' : '') + ttNum(Math.round(avgDelta * 10) / 10) + '%';
        const avgDeltaColor = avgDelta === null ? 'var(--text-muted)' : (avgDelta > 0 ? 'var(--danger)' : 'var(--success)');

        /* Verlaufsbalken der letzten 6 Monate – eingefärbt gegen das Monatsbudget, mit Ziellinie */
        const monthsShown = (() => {
            const keys = [];
            const now = new Date(); const pad = n => String(n).padStart(2, '0');
            for (let i = 5; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); keys.push(d.getFullYear() + '-' + pad(d.getMonth() + 1)); }
            return keys;
        })();
        const maxVal = Math.max(mbAmount, ...monthsShown.map(m => tr.monthMap[m] || 0));
        const targetPct = maxVal > 0 ? (mbAmount / maxVal) * 100 : 0;
        const histBars = monthsShown.map(m => {
            const val = tr.monthMap[m] || 0;
            const h = maxVal > 0 ? Math.max(2, Math.round(val / maxVal * 100)) : 2;
            const col = val > mbAmount ? 'var(--danger)' : (val >= mbAmount * 0.8 ? 'var(--warning)' : 'var(--success)');
            const isCur = m === tr.curKey;
            return `<div class="wk-tr-col" title="${m}: ${ttNum(val)} ${mbCur}${val > mbAmount ? ' — ' + t('mb_over_budget') : ''}"><div class="wk-tr-bar"><span class="wk-tr-fill" style="height:${h}%;background:${col};${isCur ? 'opacity:.75;' : ''}"></span></div><u>${m.slice(5)}.${m.slice(2, 4)}</u></div>`;
        }).join('');

        html += `<section class="wk-graphs">
            <div class="wk-graph-card">
                <div class="wk-graph-h"><b>${t('mb_current_month')}</b><u>${t('mb_day_of')} ${tr.dayOfMonth}/${tr.daysInMonth}</u></div>
                <div style="display:flex; align-items:baseline; gap:8px; margin:6px 0 10px;">
                    <span style="font-size:24px; font-weight:700; color:${usedColor};">${usedPct}%</span>
                    <span style="font-size:12px; color:var(--text-muted);">${t('budget_used_pct')}</span>
                </div>
                <div class="pb-container" style="height:10px;"><div class="pb-fill" style="width:${Math.min(usedPct, 100)}%; background:${usedColor};"></div></div>
                <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted); margin-top:8px;">
                    <span><b style="color:var(--text-main);">${ttNum(tr.current)}</b> / ${ttNum(mbAmount)} ${mbCur}</span>
                    <span>${remaining >= 0 ? t('budget_remaining') + ': ' + ttNum(remaining) : t('budget_over') + ': ' + ttNum(Math.abs(remaining))} ${mbCur}</span>
                </div>
            </div>

            <div class="wk-graph-card">
                <div class="wk-graph-h"><b>${t('mb_history')} (${mbCur})</b><u>${t('mb_vs_budget')}</u></div>
                <div class="wk-trend" style="position:relative;">
                    ${targetPct > 0 && targetPct <= 100 ? `<div title="${t('mb_title')}: ${ttNum(mbAmount)} ${mbCur}" style="position:absolute; left:0; right:0; bottom:calc(${Math.min(targetPct, 100)}% * 0.72 + 18px); border-top:2px dashed var(--primary-color); opacity:.7; z-index:2; pointer-events:none;"></div>` : ''}
                    ${histBars}
                </div>
                <div style="font-size:10.5px; color:var(--text-muted); margin-top:6px;"><span style="display:inline-block; width:14px; border-top:2px dashed var(--primary-color); vertical-align:middle;"></span> ${t('mb_target_line')}</div>
            </div>

            <div class="wk-graph-card">
                <div class="wk-graph-h"><b>${t('mb_trends')}</b><u>${t('mb_forecast')}</u></div>
                <div style="display:flex; flex-direction:column; gap:9px; margin-top:4px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;">
                        <span style="color:var(--text-muted);">${t('mb_vs_prev')}</span>
                        <b style="color:${deltaColor};">${arrow(tr.deltaPct)} ${deltaTxt}</b>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;">
                        <span style="color:var(--text-muted);">${t('mb_vs_avg3')}</span>
                        <b style="color:${avgDeltaColor};">${arrow(avgDelta)} ${avgDeltaTxt}</b>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;">
                        <span style="color:var(--text-muted);">${t('mb_burn_rate')}</span>
                        <b>${ttNum(tr.perDay)} ${mbCur}</b>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;">
                        <span style="color:var(--text-muted);">${t('mb_daily_left')}</span>
                        <b>${ttNum(dailyAllowance)} ${mbCur}</b>
                    </div>
                    <div style="border-top:1px solid var(--border-color); padding-top:9px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-bottom:5px;">
                            <span style="color:var(--text-muted);">${t('mb_projection')}</span>
                            <b style="color:${projColor};">${ttNum(tr.projection)} ${mbCur} · ${projPct}%</b>
                        </div>
                        <div class="pb-container" style="height:6px;"><div class="pb-fill" style="width:${Math.min(projPct, 100)}%; background:${projColor};"></div></div>
                        <div style="font-size:10.5px; color:${projColor}; margin-top:5px;">
                            ${projPct > 100 ? '<i class="fas fa-exclamation-triangle"></i> ' + t('mb_will_exceed') : '<i class="fas fa-check-circle"></i> ' + t('mb_on_track')}
                        </div>
                    </div>
                </div>
            </div>
        </section>`;
    }

    /* ══ Posten aus der Berechnung nehmen ══ */
    html += bxPanelHtml();

    /* ══ GRAFIKEN OBEN (Hub-Stil) – immer sichtbar ══ */
    let graphsHtml = '';

    /* Karte 1: Trend – Kosten je Monat, sonst ersatzweise Stunden je Monat */
    if (hasCostData) {
        const primaryCur = Object.keys(consumptionByMonth).sort((a, b) => {
            const sa = Object.values(consumptionByMonth[a]).reduce((x, y) => x + y, 0);
            const sb = Object.values(consumptionByMonth[b]).reduce((x, y) => x + y, 0);
            return sb - sa;
        })[0];
        const monthMap = consumptionByMonth[primaryCur] || {};
        const shown = Object.keys(monthMap).filter(monthInRange).sort().slice(-monthsLimit);
        const rows = shown.map(m => ({ label: m.slice(5) + '.' + m.slice(2, 4), value: monthMap[m], title: m + ': ' + ttNum(monthMap[m]) + ' ' + primaryCur }));
        graphsHtml += `<div class="wk-graph-card">
            <div class="wk-graph-h"><b>${t('budgets_trend')} (${primaryCur})</b><u>${t('budgets_last_months')}</u></div>
            <div class="wk-trend">${buildBudgetTrendBars(rows, '#cca300')}</div>
        </div>`;
    } else {
        const shown = Object.keys(hoursByMonth).filter(monthInRange).sort().slice(-monthsLimit);
        const rows = shown.map(m => ({ label: m.slice(5) + '.' + m.slice(2, 4), value: hoursByMonth[m], title: m + ': ' + ttNum(hoursByMonth[m]) + ' h' }));
        graphsHtml += `<div class="wk-graph-card">
            <div class="wk-graph-h"><b>${t('budgets_hours_trend')}</b><u>${t('budgets_last_months')}</u></div>
            <div class="wk-trend">${buildBudgetTrendBars(rows, 'var(--primary-color)')}</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:8px;"><i class="fas fa-info-circle"></i> ${t('budgets_no_rates_hint')}</div>
        </div>`;
    }

    /* Karte 2: Bisher angefallene Kosten / erfasste Stunden */
    const costLines = Object.keys(costByCurrency).sort().map(cur =>
        `<div style="display:flex; justify-content:space-between; font-size:12px; margin-top:4px;"><span style="color:var(--text-muted);">${cur}</span><b>${ttNum(costByCurrency[cur])}</b></div>`
    ).join('');
    graphsHtml += `<div class="wk-graph-card">
        <div class="wk-graph-h"><b>${rangeOn ? t('tr_costs_in_range') : t('budgets_costs_so_far')}</b><u>${ttNum(totalHours)} h</u></div>
        <div style="display:flex; align-items:baseline; gap:8px; margin:6px 0 4px;">
            <span style="font-size:24px; font-weight:700; color:var(--primary-color);">${totalCostAll > 0 ? ttNum(totalCostAll) : ttNum(totalHours)}</span>
            <span style="font-size:12px; color:var(--text-muted);">${totalCostAll > 0 ? t('budgets_total_costs') : t('budgets_total_hours')}</span>
        </div>
        ${costLines || `<div style="font-size:11px; color:var(--text-muted); margin-top:6px;">${t('budgets_no_costs_yet')}</div>`}
    </div>`;

    /* Karte 3: Budget-Auslastung, sonst Hinweis-Karte */
    if (hasBudgets) {
        /* Eine Karte je Währung – so bleiben Überschreitungen in JEDER Währung sichtbar. */
        Object.keys(byCurrency).sort((a, b) => byCurrency[b].target - byCurrency[a].target).forEach(cur => {
            const sums = byCurrency[cur];
            const pct = sums.target > 0 ? Math.round((sums.consumed / sums.target) * 100) : 0;
            const remaining = sums.target - sums.consumed;
            const barColor = pct > 100 ? 'var(--danger)' : (pct >= 80 ? 'var(--warning)' : 'var(--success)');
            graphsHtml += `<div class="wk-graph-card">
                <div class="wk-graph-h"><b>${t('budgets_overview')} (${cur})</b><u>${sums.count} ${sums.count === 1 ? t('budgets_item') : t('budgets_items')}</u></div>
                <div style="display:flex; align-items:baseline; gap:8px; margin:6px 0 10px;">
                    <span style="font-size:24px; font-weight:700; color:${barColor};">${pct}%</span>
                    <span style="font-size:12px; color:var(--text-muted);">${t('budget_used_pct')}</span>
                </div>
                <div class="pb-container" style="height:10px;"><div class="pb-fill" style="width:${Math.min(pct, 100)}%; background:${barColor};"></div></div>
                <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted); margin-top:8px;">
                    <span><b style="color:var(--text-main);">${ttNum(sums.consumed)}</b> / ${ttNum(sums.target)} ${cur}</span>
                    <span>${remaining >= 0 ? t('budget_remaining') + ': ' + ttNum(remaining) : t('budget_over') + ': ' + ttNum(Math.abs(remaining))} ${cur}</span>
                </div>
                ${sums.over > 0 ? `<div style="font-size:11px; color:var(--danger); margin-top:6px;"><i class="fas fa-exclamation-triangle"></i> ${sums.over} ${sums.over === 1 ? t('budgets_over_one') : t('budgets_over_many')}</div>` : ''}
            </div>`;
        });
    } else {
        const openStacks = (appData.projectStacks || []).filter(s => s.status !== 'completed').length;
        const openTasks = (appData.tasks || []).filter(t_obj => !isTaskDone(t_obj)).length;
        graphsHtml += `<div class="wk-graph-card">
            <div class="wk-graph-h"><b>${t('budgets_overview')}</b><u>${t('budgets_not_configured')}</u></div>
            <div style="display:flex; align-items:baseline; gap:8px; margin:6px 0 10px;">
                <span style="font-size:24px; font-weight:700; color:var(--text-muted);">–</span>
                <span style="font-size:12px; color:var(--text-muted);">${t('budgets_no_target')}</span>
            </div>
            <div style="font-size:11px; color:var(--text-muted); line-height:1.6;">
                <div><i class="fas fa-folder" style="width:14px;"></i> ${openStacks} ${t('budgets_open_stacks')}</div>
                <div><i class="fas fa-tasks" style="width:14px;"></i> ${openTasks} ${t('budgets_open_tasks')}</div>
            </div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:10px; padding-top:8px; border-top:1px solid var(--border-color);">
                <i class="fas fa-lightbulb"></i> ${t('budgets_empty_hint')}
            </div>
        </div>`;
    }

    html += `<section class="wk-graphs">${graphsHtml}</section>`;

    /* ══ DETAILLISTE ══ */
    if (hasBudgets) {
        const sortedItems = items.slice().sort((a, b) => {
            const pa = a.target > 0 ? a.consumed / a.target : 0;
            const pb = b.target > 0 ? b.consumed / b.target : 0;
            return pb - pa;
        });
        html += `<div style="background:var(--surface-color); border:1px solid var(--border-color); border-radius:var(--radius); padding:20px; margin-top:6px;">
            <h3 style="font-size:15px; margin-bottom:${rangeOn ? '4px' : '16px'};"><i class="fas fa-list-ul" style="color:var(--primary-color); margin-right:8px;"></i>${t('budgets_details')}</h3>
            ${rangeOn ? `<div style="font-size:11.5px; color:var(--text-muted); margin-bottom:14px;"><i class="fas fa-calendar-days"></i> ${t('tr_consumed_in_range')}: ${ttRangeLabel()}</div>` : ''}
            <div style="display:flex; flex-direction:column; gap:14px;">`;
        sortedItems.forEach(it => {
            const pct = it.target > 0 ? Math.round((it.consumed / it.target) * 100) : 0;
            const barColor = pct > 100 ? 'var(--danger)' : (pct >= 80 ? 'var(--warning)' : 'var(--success)');
            const remaining = it.target - it.consumed;
            const icon = it.type === 'stack' ? 'fa-folder' : 'fa-tasks';
            const openFn = it.type === 'stack' ? `openStackModal('${it.id}')` : `openModal('${it.id}')`;
            const isDone = it.status === 'completed' || it.status === 'done';
            html += `<div style="cursor:pointer; ${isDone ? 'opacity:0.6;' : ''}" onclick="${openFn}">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px; gap:10px;">
                    <span style="font-size:13px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"><i class="fas ${icon}" style="color:var(--primary-color); margin-right:7px;"></i>${escapeHtml(it.name)}</span>
                    <span style="display:inline-flex; align-items:center; gap:8px; flex-shrink:0;"><span style="font-size:12px; color:${barColor}; font-weight:600; white-space:nowrap;">${pct}%</span>${bxRowBtn(it.type, it.id)}</span>
                </div>
                <div class="pb-container" style="height:8px;"><div class="pb-fill" style="width:${Math.min(pct, 100)}%; background:${barColor};"></div></div>
                <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted); margin-top:4px;">
                    <span>${ttNum(it.consumed)} / ${ttNum(it.target)} ${it.currency}</span>
                    <span>${remaining >= 0 ? t('budget_remaining') + ': ' + ttNum(remaining) : t('budget_over') + ': ' + ttNum(Math.abs(remaining))} ${it.currency}</span>
                </div>
            </div>`;
        });
        html += `</div></div>`;
    }

    /* Kostentreiber – immer, sofern Kosten oder Stunden vorhanden sind */
    const drivers = (appData.tasks || []).filter(t_obj => !bxTaskExcluded(t_obj)).map(t_obj => {
        const cost = getTaskCostInRange(t_obj);
        const hours = ttRangeLogs().filter(l => l.taskId === t_obj.id).reduce((s, l) => s + (parseFloat(l.hours) || 0), 0);
        const st = t_obj.projectStackId ? (appData.projectStacks || []).find(x => x.id === t_obj.projectStackId) : null;
        return { id: t_obj.id, name: t_obj.projectName || t('unnamed'), stackName: st ? st.name : '', cost, hours, currency: getTaskCurrency(t_obj), done: isTaskDone(t_obj) };
    }).filter(d => d.cost > 0 || d.hours > 0).sort((a, b) => (b.cost - a.cost) || (b.hours - a.hours)).slice(0, 10);

    if (drivers.length > 0) {
        const maxDriver = Math.max(...drivers.map(d => d.cost > 0 ? d.cost : d.hours));
        html += `<div style="background:var(--surface-color); border:1px solid var(--border-color); border-radius:var(--radius); padding:20px; margin-top:16px;">
            <h3 style="font-size:15px; margin-bottom:16px;"><i class="fas fa-chart-bar" style="color:var(--primary-color); margin-right:8px;"></i>${t('budgets_cost_drivers')}${rangeOn ? ` <span style="font-weight:normal; font-size:12px; color:var(--text-muted);">· ${ttRangeLabel()}</span>` : ''}</h3>
            <div style="display:flex; flex-direction:column; gap:12px;">`;
        drivers.forEach(d => {
            const val = d.cost > 0 ? d.cost : d.hours;
            const unit = d.cost > 0 ? d.currency : 'h';
            const w = maxDriver > 0 ? Math.max(2, Math.round(val / maxDriver * 100)) : 0;
            html += `<div style="cursor:pointer; ${d.done ? 'opacity:0.6;' : ''}" onclick="openModal('${d.id}')">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px; gap:10px;">
                    <span style="font-size:12.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"><i class="fas fa-tasks" style="color:var(--primary-color); margin-right:6px;"></i>${escapeHtml(d.name)}${d.stackName ? `<span style="color:var(--text-muted); font-size:11px;"> · ${escapeHtml(d.stackName)}</span>` : ''}</span>
                    <span style="display:inline-flex; align-items:center; gap:8px; flex-shrink:0;"><span style="font-size:11.5px; color:var(--text-muted); white-space:nowrap;"><b style="color:var(--text-main);">${ttNum(val)}</b> ${unit}${d.cost > 0 ? ' · ' + ttNum(d.hours) + ' h' : ''}</span>${bxRowBtn('task', d.id)}</span>
                </div>
                <div class="pb-container" style="height:6px;"><div class="pb-fill" style="width:${w}%; background:#cca300;"></div></div>
            </div>`;
        });
        html += `</div></div>`;
    } else if (rangeOn) {
        html += `<div style="text-align:center; padding:28px 20px; color:var(--text-muted); background:var(--surface-color); border:1px solid var(--border-color); border-radius:var(--radius); margin-top:16px;">
            <p style="font-size:14px;"><i class="fas fa-circle-info"></i> ${t('tr_empty')}</p>
            <p style="font-size:12px; margin-top:6px;">${t('tr_empty_hint_budget')}</p>
        </div>`;
    } else if (!hasBudgets) {
        html += `<div style="text-align:center; padding:40px 20px; color:var(--text-muted); background:var(--surface-color); border:1px solid var(--border-color); border-radius:var(--radius); margin-top:6px;">
            <i class="fas fa-coins" style="font-size:34px; opacity:0.3; margin-bottom:12px;"></i>
            <p style="font-size:14px;">${t('budgets_empty')}</p>
            <p style="font-size:12px; margin-top:6px;">${t('budgets_empty_hint')}</p>
        </div>`;
    }

    c.innerHTML = html;
    c.style.overflowY = 'auto';
}
