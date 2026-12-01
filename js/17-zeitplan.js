/* ProMan · Zeitplan: Kalender, Tagesverlauf, Einplanen */

// SCHEDULE / CALENDAR / TIMELINE HELPERS

function safeRenderSchedule() {
    const sub = document.getElementById('plannerSubContainer');
    if(sub) renderSchedule(sub); else renderView();
}

function safeRenderTimeline() {
    const sub = document.getElementById('plannerSubContainer');
    if(sub) renderTimeline(sub); else renderView();
}

function changeCalendarDate(dir) {
    if(scheduleMode === 'day') {
        scheduleCurrentDate.setDate(scheduleCurrentDate.getDate() + dir);
    } else if(scheduleMode === 'week') {
        scheduleCurrentDate.setDate(scheduleCurrentDate.getDate() + (dir * 7));
    } else if(scheduleMode === 'month') {
        scheduleCurrentDate.setMonth(scheduleCurrentDate.getMonth() + dir);
    } else if(scheduleMode === 'year') {
        scheduleCurrentDate.setFullYear(scheduleCurrentDate.getFullYear() + dir);
    }
    safeRenderSchedule();
}

function goToToday() { 
    scheduleCurrentDate = new Date(); safeRenderSchedule(); 
    setTimeout(() => { const el = document.querySelector('.cal-day.today, .month-card.current'); if(el) el.scrollIntoView({behavior: 'smooth', block: 'center'}); }, 100);
}

function getDatesInRange(startStr, endStr) {
    let dates = []; 
    if (!startStr && !endStr) return dates;
    
    let s = startStr ? startStr : endStr; 
    let e = endStr ? endStr : startStr;
    
    let current = new Date(s); 
    if (isNaN(current.getTime())) return dates;
    current.setHours(0,0,0,0); 
    
    let end = new Date(e); 
    if (isNaN(end.getTime())) return [current];
    end.setHours(0,0,0,0);
    
    if (current > end) return [end]; 
    
    let safetyCounter = 0;
    while (current <= end && safetyCounter < 1000) { 
        dates.push(new Date(current)); 
        current.setDate(current.getDate() + 1); 
        safetyCounter++;
    }
    return dates;
}

function getISOWeek(d) {
    const date = new Date(d.getTime()); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() + 3 - (date.getDay() + 6) % 7);
    const week1 = new Date(date.getFullYear(), 0, 4); return 1 + Math.round(((date.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
}

function timeToMinutes(timeStr) {
    if(!timeStr) return 0;
    const parts = timeStr.split(':');
    const h = parseInt(parts[0]) || 0;
    const m = parseInt(parts[1]) || 0;
    return (h * 60) + m;
}

function formatTimeFromMinutes(mins) {
    if(isNaN(mins) || mins < 0) mins = 0;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// --- DRAG & DROP: Aufgaben/Stacks aus "Ganztägig" oder "Backlog / Ungeplant" in die Tages-, Wochen-, Monats- oder Jahresplanung ziehen ---
function handleSchedDragStart(e, type, id, parentId) {
    e.stopPropagation();
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.setData('type', type);
    if (parentId) e.dataTransfer.setData('parent', parentId);
    e.dataTransfer.effectAllowed = 'move';
}
function handleSchedDragOver(e, el) {
    e.preventDefault(); e.stopPropagation();
    if(e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    el.classList.add('sched-drop-hover');
}
function handleSchedDragLeave(el) {
    el.classList.remove('sched-drop-hover');
}
function scheduleAssignDate(type, id, dateStr, timeStr = null) {
    if(!dateStr || (type !== 'task' && type !== 'stack')) return;
    const newVal = timeStr ? `${dateStr}T${timeStr}` : dateStr;
    let changedName = '';
    if(type === 'task') {
        const task = appData.tasks.find(x => x.id === id);
        if(task) { task.startDate = newVal; task.dueDate = newVal; changedName = task.projectName; }
    } else if(type === 'stack') {
        const stack = appData.projectStacks.find(x => x.id === id);
        if(stack) { stack.startDate = newVal; stack.dueDate = newVal; changedName = stack.name; }
    }
    if(!changedName) return;
    const [y, mo, da] = dateStr.split('-');
    const dateLabel = `${da}.${mo}.${y}`;
    saveToLocal(); safeRenderSchedule();
    showToast(_tf('sched_planned', { n: changedName, d: dateLabel, t: timeStr ? _tf('sched_at_time', { t: timeStr }) : '' }));
}
function handleSchedDropDate(e, el, dateStr) {
    e.preventDefault(); e.stopPropagation();
    if(el) el.classList.remove('sched-drop-hover');
    const type = e.dataTransfer.getData('type'); const id = e.dataTransfer.getData('text/plain');
    if(!type || !id) return;
    scheduleAssignDate(type, id, dateStr);
}
function handleSchedDropTimeline(e, el) {
    e.preventDefault(); e.stopPropagation();
    if(el) el.classList.remove('sched-drop-hover');
    const type = e.dataTransfer.getData('type'); const id = e.dataTransfer.getData('text/plain');
    if(!type || !id) return;
    const rect = el.getBoundingClientRect();
    let pct = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0;
    pct = Math.max(0, Math.min(1, pct));
    const startMins = parseFloat(el.dataset.startMins) || 0;
    const totalMins = parseFloat(el.dataset.totalMins) || 0;
    let mins = startMins + pct * totalMins;
    mins = Math.round(mins / 15) * 15; // Auf 15 Minuten runden
    const timeStr = formatTimeFromMinutes(mins);
    const dateStr = el.dataset.date;
    /* Checklistenpunkt / Meilenstein direkt einplanen (Dauer bleibt, sonst 60 Min.) */
    if (type === 'task-checklist' || type === 'milestone') {
        const parentId = e.dataTransfer.getData('parent');
        schedSetClTime(type === 'milestone' ? 'stack' : 'task', parentId, id, dateStr, mins, null);
        return;
    }
    /* Aufgabe/Stack: nicht mehr die ganze Planung ändern – Checklistenpunkte für diesen Zeitblock wählen */
    if (type === 'task' || type === 'stack') { openSchedClModal(type, id, dateStr, mins); return; }
    scheduleAssignDate(type, id, dateStr, timeStr);
}

/* ══ Tagesverlauf: Zeitblöcke aus Checklistenpunkten ══════════════════════════ */
function schedParent(kind, pid) { return kind === 'stack' ? (appData.projectStacks || []).find(x => x.id === pid) : (appData.tasks || []).find(x => x.id === pid); }
function schedClDuration(cl) { const d = parseInt(cl && cl.duration, 10); return d > 0 ? d : 60; }
/* Zeit eines Checklistenpunkts setzen: Start (Minuten) + Dauer (Minuten) */
function schedSetClTime(kind, pid, clId, dateStr, startMin, durMin, opts = {}) {
    const p = schedParent(kind, pid); const cl = p && (p.checklist || []).find(x => x.id === clId);
    if (!cl) return;
    const dur = Math.max(15, Math.round(durMin != null ? durMin : schedClDuration(cl)));
    const sched = computeChecklistSchedule(dateStr, formatTimeFromMinutes(startMin), dur);
    cl.startDate = sched.startDate; cl.dueDate = sched.dueDate; cl.duration = sched.duration; cl.allDay = false;
    if (!opts.silent) { saveToLocal(); safeRenderSchedule(); showToast(_tf('sched_cl_planned', { n: cl.title || _t('unnamed'), a: formatTimeFromMinutes(startMin), b: formatTimeFromMinutes(startMin + dur) })); }
}
let _schedCl = null;
function openSchedClModal(kind, id, dateStr, startMin) {
    const p = schedParent(kind, id); if (!p) return;
    _schedCl = { kind, id, dateStr, startMin, sel: new Set(), news: [] };
    let ov = document.getElementById('schedClModal');
    if (!ov) { ov = document.createElement('div'); ov.id = 'schedClModal'; ov.className = 'modal-overlay'; document.body.appendChild(ov);
        ov.addEventListener('mousedown', (ev) => { if (ev.target === ov) closeSchedClModal(); }); }
    renderSchedClModal();
    ov.classList.add('active');
    setTimeout(() => { const i = document.getElementById('scm_new'); if (i && !(p.checklist || []).some(c => !c.done)) i.focus(); }, 60);
}
function closeSchedClModal() { const ov = document.getElementById('schedClModal'); if (ov) ov.classList.remove('active'); _schedCl = null; }
function schedClToggle(clId) { if (!_schedCl) return; _schedCl.sel.has(clId) ? _schedCl.sel.delete(clId) : _schedCl.sel.add(clId); renderSchedClModal(); }
function schedClAddNew() {
    const i = document.getElementById('scm_new'), d = document.getElementById('scm_new_dur');
    const title = (i && i.value || '').trim(); if (!title || !_schedCl) return;
    const dur = Math.max(15, parseInt(d && d.value, 10) || 60);
    _schedCl.news.push({ title, dur });
    renderSchedClModal();
    setTimeout(() => { const n = document.getElementById('scm_new'); if (n) n.focus(); }, 20);
}
function schedClRemoveNew(i) { if (!_schedCl) return; _schedCl.news.splice(i, 1); renderSchedClModal(); }
function schedClSetStart(v) { if (!_schedCl) return; const m = wtHM(v); if (!isNaN(m)) _schedCl.startMin = m; renderSchedClModal(true); }
function renderSchedClModal(keepFocus) {
    const ov = document.getElementById('schedClModal'); if (!ov || !_schedCl) return;
    const s = _schedCl, p = schedParent(s.kind, s.id); if (!p) return;
    const name = s.kind === 'stack' ? p.name : p.projectName;
    const isStack = s.kind === 'stack';
    const open = (p.checklist || []).filter(c => !c.done);
    const [y, mo, da] = s.dateStr.split('-');
    /* Vorschau: ausgewählte Punkte nacheinander ab der Startzeit */
    let cur = s.startMin; const plan = [];
    open.filter(c => s.sel.has(c.id)).forEach(c => { const d = schedClDuration(c); plan.push({ t: c.title, a: cur, b: cur + d }); cur += d; });
    s.news.forEach(n => { plan.push({ t: n.title, a: cur, b: cur + n.dur, isNew: true }); cur += n.dur; });
    const fmtWhen = (c) => { const sd = (c.startDate || c.dueDate || ''); if (!sd) return _t('scm_unplanned'); const dd = sd.split('T')[0].split('-'); const tm = sd.includes('T') ? ' ' + sd.split('T')[1].slice(0, 5) : ''; return `${dd[2]}.${dd[1]}.${tm}`; };
    const startVal = formatTimeFromMinutes(s.startMin);
    const focusedId = keepFocus && document.activeElement ? document.activeElement.id : null;
    ov.innerHTML = `<div class="modal-content bottom-sheet-mobile scm" role="dialog" aria-modal="true" aria-labelledby="scmTitle">
        <div class="modal-header">
            <div><h3 id="scmTitle">${_t(isStack ? 'scm_title_ms' : 'scm_title')}</h3>
                <p class="scm-sub"><i class="fas ${isStack ? 'fa-folder' : 'fa-tasks'}"></i> ${escapeHtml(name)} · ${da}.${mo}.${y}</p></div>
            <button class="secondary icon-btn modal-close-btn" onclick="closeSchedClModal()" aria-label="${_t('cancel')}"><i class="fas fa-times"></i></button>
        </div>
        <div class="modal-body-simple scm-body">
            <p class="scm-hint">${_t(isStack ? 'scm_hint_ms' : 'scm_hint')}</p>
            <label class="scm-start"><span>${_t('scm_start')}</span><input type="time" id="scm_start" value="${startVal}" step="900" onchange="schedClSetStart(this.value)"></label>
            <div class="scm-sec">${_t(isStack ? 'scm_existing_ms' : 'scm_existing')}</div>
            <div class="scm-list">${open.length ? open.map(c => `<label class="scm-item${s.sel.has(c.id) ? ' on' : ''}">
                <input type="checkbox" ${s.sel.has(c.id) ? 'checked' : ''} onchange="schedClToggle('${c.id}')">
                <span class="scm-item-txt"><b>${escapeHtml(c.title || _t('unnamed'))}</b><small>${fmtWhen(c)} · ${ttNum(schedClDuration(c) / 60)} h</small></span>
            </label>`).join('') : `<div class="scm-empty">${_t(isStack ? 'scm_none_ms' : 'scm_none')}</div>`}</div>
            <div class="scm-sec">${_t(isStack ? 'scm_new_ms' : 'scm_new')}</div>
            ${s.news.map((n, i) => `<div class="scm-new-row"><i class="fas fa-plus-circle"></i><span>${escapeHtml(n.title)}</span><small>${n.dur} ${_t('min_short')}</small><button type="button" class="secondary icon-btn" onclick="schedClRemoveNew(${i})" aria-label="${_t('delete')}"><i class="fas fa-xmark"></i></button></div>`).join('')}
            <form class="scm-add" onsubmit="event.preventDefault(); schedClAddNew();">
                <input type="text" id="scm_new" placeholder="${_t(isStack ? 'scm_new_ph_ms' : 'scm_new_ph')}" maxlength="120">
                <select id="scm_new_dur" aria-label="${_t('scm_dur')}">${[15, 30, 45, 60, 90, 120, 180, 240].map(m => `<option value="${m}" ${m === 60 ? 'selected' : ''}>${m < 60 ? m + ' ' + _t('min_short') : ttNum(m / 60) + ' h'}</option>`).join('')}</select>
                <button type="submit" class="secondary"><i class="fas fa-plus"></i></button>
            </form>
            ${plan.length ? `<div class="scm-plan"><div class="scm-sec">${_t('scm_preview')}</div>${plan.map(x => `<div class="scm-plan-row"><span class="scm-plan-time">${formatTimeFromMinutes(x.a)}–${formatTimeFromMinutes(x.b)}</span><span>${escapeHtml(x.t)}</span>${x.isNew ? `<em>${_t('scm_new_badge')}</em>` : ''}</div>`).join('')}</div>` : ''}
        </div>
        <div class="modal-footer" style="justify-content:space-between;">
            <button class="secondary" onclick="closeSchedClModal()">${_t('cancel')}</button>
            <button onclick="schedClApply()" ${plan.length ? '' : 'disabled'}><i class="fas fa-calendar-check"></i> ${plan.length ? _tf('scm_apply', { n: plan.length }) : _t('scm_apply0')}</button>
        </div>
    </div>`;
    if (focusedId) { const f = document.getElementById(focusedId); if (f) try { f.focus(); } catch (e) {} }
}
function schedClApply() {
    const s = _schedCl; if (!s) return;
    const p = schedParent(s.kind, s.id); if (!p) return;
    /* Eingabe im Feld „Neu" ohne Klick auf + trotzdem übernehmen */
    const pend = document.getElementById('scm_new'); if (pend && pend.value.trim()) schedClAddNew();
    if (!p.checklist) p.checklist = [];
    let cur = s.startMin, n = 0;
    p.checklist.filter(c => !c.done && s.sel.has(c.id)).forEach(c => { const d = schedClDuration(c); schedSetClTime(s.kind, s.id, c.id, s.dateStr, cur, d, { silent: true }); cur += d; n++; });
    s.news.forEach(x => {
        const cl = { id: generateId(), done: false, title: x.title, dueDate: '', assigneeId: '', predecessors: [] };
        p.checklist.push(cl);
        schedSetClTime(s.kind, s.id, cl.id, s.dateStr, cur, x.dur, { silent: true }); cur += x.dur; n++;
    });
    closeSchedClModal();
    saveToLocal(); safeRenderSchedule();
    showToast(_tf('scm_done', { n, a: formatTimeFromMinutes(s.startMin), b: formatTimeFromMinutes(cur) }));
}
/* Griffe links/rechts an einem Zeitblock: Start bzw. Ende in 15-Min.-Schritten ziehen */
let _schedRz = null;
function schedRzStart(ev, edge, kind, pid, clId, dateStr) {
    ev.preventDefault(); ev.stopPropagation();
    const block = ev.target.closest('.cal-event'); const lane = document.getElementById('sched-timeline-drop');
    if (!block || !lane) return;
    const p = schedParent(kind, pid); const cl = p && (p.checklist || []).find(x => x.id === clId); if (!cl) return;
    const sd = cl.startDate && cl.startDate.includes('T') ? cl.startDate : (cl.dueDate || '');
    const a = wtHM((sd.split('T')[1] || '').slice(0, 5)); const bRaw = wtHM(((cl.dueDate || '').split('T')[1] || '').slice(0, 5));
    const startMins = parseFloat(lane.dataset.startMins) || 0, totalMins = parseFloat(lane.dataset.totalMins) || 60;
    const s0 = isNaN(a) ? startMins : a; const e0 = (!isNaN(bRaw) && bRaw > s0) ? bRaw : s0 + schedClDuration(cl);
    _schedRz = { edge, kind, pid, clId, dateStr, block, lane, startMins, totalMins, s: s0, e: e0, moved: false };
    block.classList.add('is-resizing');
    try { ev.target.setPointerCapture(ev.pointerId); } catch (e) {}
    document.addEventListener('pointermove', schedRzMove);
    document.addEventListener('pointerup', schedRzEnd, { once: true });
}
function schedRzMove(ev) {
    const r = _schedRz; if (!r) return;
    const rect = r.lane.getBoundingClientRect();
    let m = r.startMins + Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width)) * r.totalMins;
    m = Math.round(m / 15) * 15;
    if (r.edge === 'l') r.s = Math.min(m, r.e - 15); else r.e = Math.max(m, r.s + 15);
    r.s = Math.max(r.startMins, r.s); r.e = Math.min(r.startMins + r.totalMins, r.e);
    r.moved = true;
    r.block.style.left = ((r.s - r.startMins) / r.totalMins * 100) + '%';
    r.block.style.width = ((r.e - r.s) / r.totalMins * 100) + '%';
    const lbl = r.block.querySelector('.sched-ev-time'); if (lbl) lbl.textContent = formatTimeFromMinutes(r.s) + ' - ' + formatTimeFromMinutes(r.e);
}
function schedRzEnd() {
    document.removeEventListener('pointermove', schedRzMove);
    const r = _schedRz; _schedRz = null; if (!r) return;
    r.block.classList.remove('is-resizing');
    /* den folgenden Klick (öffnet sonst die Aufgabe) unterdrücken */
    if (r.moved) {
        const stop = (e) => { e.stopPropagation(); e.preventDefault(); };
        document.addEventListener('click', stop, { capture: true, once: true });
        setTimeout(() => document.removeEventListener('click', stop, { capture: true }), 50);
        schedSetClTime(r.kind, r.pid, r.clId, r.dateStr, r.s, r.e - r.s);
    }
}

// --- QUICK ACTIONS FÜR DIE LISTENANSICHT ---
function quickDeferEvent(type, id, parentId, origDateStr) {
    if(!origDateStr) return;
    const d = new Date(origDateStr);
    d.setDate(d.getDate() + 1); // +1 Tag
    const newDateStr = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
    
    let changedName = '';
    if(type === 'task') {
        const task = appData.tasks.find(x => x.id === id);
        if(task) { task.dueDate = newDateStr; changedName = task.projectName; }
    } else if (type === 'stack') {
        const stack = appData.projectStacks.find(x => x.id === id);
        if(stack) { stack.dueDate = newDateStr; changedName = stack.name; }
    } else if (type === 'milestone' || type === 'task-checklist') {
        const parent = (type === 'milestone') ? appData.projectStacks.find(x => x.id === parentId) : appData.tasks.find(x => x.id === parentId);
        if(parent && parent.checklist) {
            const clItem = parent.checklist.find(x => x.id === id);
            if(clItem) { clItem.dueDate = newDateStr; changedName = clItem.title; }
        }
    }
    saveToLocal(); safeRenderSchedule(); showToast(_tf('sched_deferred', { n: changedName }));
}

function quickCompleteEvent(type, id, parentId) {
    if(isEntityLocked(id)) return showToast(_t('lock_element'), "warning");
    let changedName = '';
    if(type === 'task') {
        const task = appData.tasks.find(x => x.id === id);
        if(task) { task.status = 'done'; task.isPaused = false; task.completedAt = Date.now(); changedName = task.projectName; }
    } else if (type === 'stack') {
        const stack = stack = appData.projectStacks.find(x => x.id === id);
        if(stack) { stack.status = 'completed'; stack.completedAt = Date.now(); changedName = stack.name; }
    } else if (type === 'milestone' || type === 'task-checklist') {
        const parent = (type === 'milestone') ? appData.projectStacks.find(x => x.id === parentId) : appData.tasks.find(x => x.id === parentId);
        if(parent && parent.checklist) {
            const clItem = parent.checklist.find(x => x.id === id);
            if(clItem) { clItem.done = true; changedName = clItem.title; }
        }
    }
    saveToLocal(); safeRenderSchedule(); showToast(_tf('sched_done', { n: changedName }));
}

/* Wechselt zur Zeiterfassung und stellt sicher, dass nicht die Budget-Unteransicht offen bleibt. */
function goToTimeTracking() {
    timeSubView = 'tracking';
    switchView('time');
}

function quickTrackTime(taskId, noteText = '') {
    /* Immer zur Zeiterfassung wechseln – war zuvor „Budget" offen, fehlt sonst das Formular. */
    timeSubView = 'tracking';
    switchView('time');
    setTimeout(() => {
        const sel = document.getElementById('tt_task');
        if(sel) {
            /* Ist die Aufgabe abgeschlossen, fehlt sie in der Auswahl – dann
               fügen wir sie einmalig hinzu, damit trotzdem gebucht werden kann. */
            if (![...sel.options].some(o => o.value === taskId)) {
                const tk = appData.tasks.find(x => x.id === taskId);
                if (tk) {
                    const opt = document.createElement('option');
                    opt.value = taskId;
                    opt.textContent = (isTaskDone(tk) ? '✓ ' : '') + tk.projectName;
                    sel.appendChild(opt);
                }
            }
            sel.value = taskId;
        }
        const hrs = document.getElementById('tt_hours');
        if(hrs) { hrs.focus(); hrs.select(); }
        if(noteText) { const noteEl = document.getElementById('tt_note'); if(noteEl) noteEl.value = noteText; }
    }, 120);
}

/* Darstellung eines Zeitplan-Eintrags (Farbe, Symbol, Titel, Klickziel, Status) –
   gemeinsam für Tages-, Wochen- und Monatsansicht (vorher dreifach kopiert). */
function schedEventMeta(ev) {
    let color='var(--text-main)'; let bg='rgba(0,0,0,0.05)'; let icon=''; let title=''; let click=''; let isComp = false; let isPaused = false;
    if(ev.type === 'stack') { color='var(--primary-color)'; bg='var(--primary-light)'; icon='<i class="fas fa-folder"></i>'; title=ev.data.name; click=`openStackModal('${ev.data.id}')`; isComp = (ev.data.status === 'completed'); isPaused = ev.data.status === 'paused'; } 
    else if(ev.type === 'milestone') { color='var(--primary-color)'; bg='var(--primary-lightest)'; icon='<i class="fas fa-flag"></i>'; title=ev.data.title; click=`openStackModal('${ev.parent.id}')`; isComp = (ev.data.done || ev.parent.status === 'completed'); isPaused = ev.parent.status === 'paused' && !isComp; } 
    else if(ev.type === 'task') { color='var(--primary-color)'; bg='var(--primary-light)'; icon='<i class="fas fa-tasks"></i>'; title=ev.data.projectName; click=`openModal('${ev.data.id}')`; isComp = isTaskDone(ev.data); isPaused = ev.data.isPaused && !isComp; }
    else if(ev.type === 'task-checklist') { color='var(--primary-color)'; bg='var(--primary-lightest)'; icon='<i class="fas fa-check-square"></i>'; title=ev.data.title; click=`openTaskToCheckpoint('${ev.parent.id}','${ev.data.id}')`; isComp = (ev.data.done || isTaskDone(ev.parent)); isPaused = ev.parent.isPaused && !isComp; } else if(ev.type === 'absence') { color = ttAbsColor(ev.data.type); bg = 'color-mix(in srgb, ' + color + ' 16%, transparent)'; icon = '<i class="fas ' + (ttAbsIcon(ev.data.type)) + '"></i>'; title = ttAbsLabel(ev.data.type) + (ev.data.note ? ' – ' + ev.data.note : ''); click = "switchView('time')"; }
    return { color, bg, icon, title, click, isComp, isPaused };
}

function renderSchedule(c) {
    /* Medium: Ansichten „Verlauf" und „Tag" gibt es nur in Pro */
    const schedPro = uiAtLeast('pro');
    if (!schedPro && (scheduleMode === 'list' || scheduleMode === 'day')) scheduleMode = 'week';
    let html = `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 20px; flex-wrap: wrap; gap: 15px;">
        <div style="display:flex; gap:5px; overflow-x:auto; padding-bottom:5px; flex:1;">
            ${schedPro ? `<button class="secondary ${scheduleMode==='list'?'active':''}" onclick="scheduleMode='list'; safeRenderSchedule()"><i class="fas fa-clock-rotate-left"></i> ${t('sched_history')}</button>
            <button class="secondary ${scheduleMode==='day'?'active':''}" onclick="scheduleMode='day'; safeRenderSchedule()"><i class="fas fa-calendar-day"></i> ${t('day')}</button>` : ''}
            <button class="secondary ${scheduleMode==='week'?'active':''}" onclick="scheduleMode='week'; safeRenderSchedule()"><i class="fas fa-calendar-week"></i> ${t('week')}</button>
            <button class="secondary ${scheduleMode==='month'?'active':''}" onclick="scheduleMode='month'; safeRenderSchedule()"><i class="fas fa-calendar-alt"></i> ${t('month')}</button>
            <button class="secondary ${scheduleMode==='year'?'active':''}" onclick="scheduleMode='year'; safeRenderSchedule()"><i class="fas fa-calendar"></i> ${t('year')}</button>
        </div>
        <button class="secondary" onclick="goToToday()"><i class="fas fa-bullseye"></i> ${t('today')}</button>
    </div>`;
    
    let events = []; let unscheduledItems = [];
    const tasks = getFilteredTasks(); const stacks = getFilteredStacks();
    const hideDone = appData.settings.globalHideCompleted;
    const workDays = appData.settings.workDays || [1,2,3,4,5];
    
    const pushSpanned = (startStr, endStr, type, data, parent) => {
        let dates = getDatesInRange(startStr, endStr); if(dates.length === 0) return;
        
        let isTimed = false;
        let startTime = null;
        let endTime = null;
        
        if (startStr && startStr.includes('T')) { isTimed = true; startTime = startStr.split('T')[1]; }
        if (endStr && endStr.includes('T')) { isTimed = true; endTime = endStr.split('T')[1]; }

        if(dates.length === 1) { 
            events.push({ date: dates[0], type, data, parent, span: 'single', isTimed, startTime, endTime, origDateStr: endStr }); 
        } else { 
            dates.forEach((d, idx) => { 
                let span = idx === 0 ? 'start' : (idx === dates.length - 1 ? 'end' : 'middle'); 
                let sTime = (span === 'start') ? startTime : null;
                let eTime = (span === 'end') ? endTime : null;
                events.push({ date: new Date(d), type, data, parent, span, isTimed: (sTime || eTime) ? true : false, startTime: sTime, endTime: eTime, origDateStr: endStr }); 
            }); 
        }
    };

    const getEndOfYearStr = (dateStr) => { if(!dateStr) return null; return `${new Date(dateStr).getFullYear()}-12-31`; };

    tasks.forEach(t_obj => { 
        let taskMatchesUser = activeFilters.users.length === 0 || activeFilters.users.includes(t_obj.assigneeId || '');
        let start = t_obj.startDate; let end = t_obj.dueDate;
        
        if(!start && !end) { if(taskMatchesUser) unscheduledItems.push({ type: 'task', data: t_obj }); } 
        else { if(start && !end) end = getEndOfYearStr(start); if((start || end) && taskMatchesUser) pushSpanned(start, end, 'task', t_obj, t_obj); }

        if(t_obj.checklist) t_obj.checklist.forEach(cl => { 
            let clMatchesUser = activeFilters.users.length === 0 || activeFilters.users.includes(cl.assigneeId || '');
            if(hideDone && cl.done) return;
            if(cl.dueDate && (taskMatchesUser || clMatchesUser)) { pushSpanned(cl.startDate || cl.dueDate, cl.dueDate, 'task-checklist', cl, t_obj); }
        });
    });
    
    stacks.forEach(s => {
        let stackMatchesUser = activeFilters.users.length === 0 || activeFilters.users.includes(s.assigneeId || '');
        let start = s.startDate; let end = s.dueDate;

        if(!start && !end) { if(stackMatchesUser) unscheduledItems.push({ type: 'stack', data: s }); } 
        else { if(start && !end) end = getEndOfYearStr(start); if((start || end) && stackMatchesUser) pushSpanned(start, end, 'stack', s, s); }

        if(s.checklist) s.checklist.forEach(m => { 
            let mMatchesUser = activeFilters.users.length === 0 || activeFilters.users.includes(m.assigneeId || '');
            if(hideDone && m.done) return;
            if(m.dueDate && (stackMatchesUser || mMatchesUser)) { pushSpanned(m.startDate || m.dueDate, m.dueDate, 'milestone', m, s); }
        });
    });

    // Abwesenheiten (Urlaub, Krank, Feiertag, Kompensation) als Ereignisse mitführen
    /* Abgeschlossene (herausgefilterte) Aufgaben: zukünftige, offene Checkpunkte trotzdem zeigen */
    if(hideDone) {
        const _todayIso = ttTodayIso();
        appData.tasks.forEach(t_obj => {
            if(!isTaskDone(t_obj)) return;
            let taskMatchesUser = activeFilters.users.length === 0 || activeFilters.users.includes(t_obj.assigneeId || '');
            if(!taskMatchesUser) return;
            (t_obj.checklist || []).forEach(cl => {
                if(cl.done) return;
                const clDate = (cl.dueDate || '').split('T')[0];
                if(clDate && clDate >= _todayIso) pushSpanned(cl.startDate || cl.dueDate, cl.dueDate, 'task-checklist', cl, t_obj);
            });
        });
    }
    (appData.absences || []).forEach(a => {
        events.push({ date: ttParse(a.date), type: 'absence', data: a, parent: null, span: 'single' });
    });

    const isDay = scheduleMode === 'day';
    const isWeek = scheduleMode === 'week'; 
    const isMonth = scheduleMode === 'month'; 
    const isYear = scheduleMode === 'year';

    if(isDay || isWeek || isMonth || isYear) {
        let label = ''; let wStart, wEnd;
        if (isYear) { label = `${scheduleCurrentDate.getFullYear()}`; } 
        else if (isMonth) { label = `${scheduleCurrentDate.toLocaleString(ttLocale(), { month: 'long' })} ${scheduleCurrentDate.getFullYear()}`; } 
        else if (isWeek) {
            const currentDay = scheduleCurrentDate.getDay(); const diff = scheduleCurrentDate.getDate() - currentDay + (currentDay === 0 ? -6 : 1);
            wStart = new Date(scheduleCurrentDate); wStart.setDate(diff); wStart.setHours(0,0,0,0);
            wEnd = new Date(wStart); wEnd.setDate(wStart.getDate() + 6); const opts = { day: '2-digit', month: 'short' }; const kw = getISOWeek(wStart);
            label = `${wStart.toLocaleDateString(ttLocale(), opts)} - ${wEnd.toLocaleDateString(ttLocale(), opts)} ${wEnd.getFullYear()} (${_t('cw')} ${kw})`;
        }
        else if (isDay) {
            const opts = { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' };
            label = scheduleCurrentDate.toLocaleDateString(ttLocale(), opts);
        }

        html += `<div style="display:flex; gap:5px; align-items:center; width:100%; justify-content:space-between;">
            <button class="secondary icon-btn" onclick="changeCalendarDate(-1)" style="min-width:44px;"><i class="fas fa-chevron-left"></i></button>
            <span style="margin: 0 10px; font-weight:bold; font-size:14px; text-align:center;">${label}</span>
            <button class="secondary icon-btn" onclick="changeCalendarDate(1)" style="min-width:44px;"><i class="fas fa-chevron-right"></i></button>
        </div></div>`;
        
        if(isDay) {
            // --- TAGESANSICHT RENDERING ---
            const tzOffset = scheduleCurrentDate.getTimezoneOffset() * 60000;
            const dStr = new Date(scheduleCurrentDate.getTime() - tzOffset).toISOString().split('T')[0];
            
            const dayEvents = events.filter(e => {
                const eTz = new Date(e.date.getTime() - tzOffset);
                return eTz.toISOString().split('T')[0] === dStr;
            });
            
            const allDayEvents = dayEvents.filter(e => !e.isTimed);
            const timedEvents = dayEvents.filter(e => e.isTimed);

            const wdStartStr = appData.settings.workDayStart || '08:00';
            const wdEndStr = appData.settings.workDayEnd || '17:00';
            const startMins = timeToMinutes(wdStartStr);
            const endMins = timeToMinutes(wdEndStr);
            const totalMins = Math.max(60, endMins - startMins);
            
            html += `<div style="display:flex; flex-direction:column; flex:1; min-height:0; width:100%;">`;

            // Ganztägige Box
            html += `<div id="sched-allday-drop" ondragover="handleSchedDragOver(event, this)" ondragleave="handleSchedDragLeave(this)" ondrop="handleSchedDropDate(event, this, '${dStr}')" style="background:var(--surface-color); border:1px solid var(--border-color); border-radius:var(--radius); margin-bottom:15px; padding:15px; box-shadow:var(--shadow); flex-shrink:0;">`;
            html += `<h4 style="margin-bottom:10px; font-size:13px; color:var(--text-muted);"><i class="fas fa-calendar-day"></i> ${_t('sched_allday')}</h4>`;
            
            if(allDayEvents.length === 0) {
                html += `<div style="font-size:12px; color:var(--text-muted); font-style:italic;">${_t('sched_no_entries_day')}</div>`;
            } else {
                html += `<div style="display:flex; flex-wrap:wrap; gap:8px;">`;
                allDayEvents.forEach(ev => {
                    let { color, bg, icon, title, click, isComp, isPaused } = schedEventMeta(ev);
                    
                    let spanText = '';
                    if(ev.span === 'start') spanText = '(Start)';
                    if(ev.span === 'end') spanText = '(Deadline)';
                    if(ev.span === 'middle') spanText = '(Laufend)';

                    let pausedIcon = isPaused ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : '';
                    const isDraggableItem = ev.type === 'task' || ev.type === 'stack' || ((ev.type === 'task-checklist' || ev.type === 'milestone') && ev.parent && !isComp);
                    const dragAttrs = isDraggableItem ? `draggable="true" ondragstart="handleSchedDragStart(event, '${ev.type}', '${ev.data.id}', '${ev.parent ? ev.parent.id : ''}')"` : '';
                    
                    html += `<div class="cal-event ${isComp?'is-completed':''}" ${dragAttrs} style="background:${bg}; color:${color}; padding:6px 12px; font-size:12px; display:inline-flex; flex-direction:row; align-items:center; gap:6px; border-radius:20px; cursor:pointer; border: 1px solid ${color};" onclick="${click}">
                        ${icon} <span style="font-weight:bold; white-space:nowrap;">${pausedIcon}${title} <span style="font-weight:normal; font-size:10px; opacity:0.7;">${spanText}</span></span>
                        ${ev.type === 'task-checklist' && ev.parent ? clBookBtnHtml(ev.parent.id, ev.data.id, 'cl-book-cal') : ''}
                    </div>`;
                });
                html += `</div>`;
            }
            html += `</div>`;

            // Horizontaler Zeitverlauf
            html += `<div style="background:var(--surface-color); border:1px solid var(--border-color); border-radius:var(--radius); padding:15px; box-shadow:var(--shadow); overflow-x:auto; flex:1; display:flex; flex-direction:column;">`;
            html += `<h4 style="margin-bottom:15px; font-size:13px; color:var(--text-muted);"><i class="fas fa-clock"></i> ${_tf('day_course', { a: wdStartStr, b: wdEndStr })}</h4>`;

            let levelOccupied = [[]];
            let timedEventsRenderData = [];

            timedEvents.forEach(ev => {
                let evStartMins = startMins;
                if(ev.startTime) evStartMins = Math.max(startMins, timeToMinutes(ev.startTime));
                
                let evEndMins = endMins;
                if(ev.endTime) evEndMins = Math.min(endMins, timeToMinutes(ev.endTime));
                else if(ev.startTime && ev.span === 'single') evEndMins = Math.min(endMins, evStartMins + 60); 
                
                if(isNaN(evStartMins) || isNaN(evEndMins) || evStartMins >= endMins || evEndMins <= startMins) return;

                const leftPct = ((evStartMins - startMins) / totalMins) * 100;
                const widthPct = ((evEndMins - evStartMins) / totalMins) * 100;

                let visualEndMins = Math.max(evEndMins, evStartMins + 60);

                let level = 0;
                let foundLevel = false;
                
                let loopSafety = 0;
                while(!foundLevel && loopSafety < 500) {
                    loopSafety++;
                    if(!levelOccupied[level]) levelOccupied[level] = [];
                    let overlap = levelOccupied[level].some(slot => !(visualEndMins <= slot.s || evStartMins >= slot.e));
                    if(!overlap) {
                        levelOccupied[level].push({s: evStartMins, e: visualEndMins});
                        foundLevel = true;
                    } else {
                        level++;
                    }
                }

                timedEventsRenderData.push({ ev, evStartMins, evEndMins, leftPct, widthPct, level });
            });

            const containerHeight = Math.max(350, (levelOccupied.length * 50) + 30);
            html += `<div id="sched-timeline-drop" data-date="${dStr}" data-start-mins="${startMins}" data-total-mins="${totalMins}" ondragover="handleSchedDragOver(event, this)" ondragleave="handleSchedDragLeave(this)" ondrop="handleSchedDropTimeline(event, this)" style="position:relative; width:100%; min-width:800px; height:${containerHeight}px; border-bottom:2px solid var(--border-color); margin-bottom:10px;">`;
            
            // --- Past Time Background & Current Time Line ---
            let grayWidth = 0; let showRedLine = false; let redLinePct = 0;
            const nowObj = new Date();
            const calDateObj = new Date(scheduleCurrentDate); calDateObj.setHours(0,0,0,0);
            const todayDateZero = new Date(nowObj); todayDateZero.setHours(0,0,0,0);

            if (calDateObj < todayDateZero) {
                grayWidth = 100;
            } else if (calDateObj.getTime() === todayDateZero.getTime()) {
                const nowMins = nowObj.getHours() * 60 + nowObj.getMinutes();
                if (nowMins > startMins) {
                    const clampedMins = Math.min(nowMins, endMins);
                    grayWidth = ((clampedMins - startMins) / totalMins) * 100;
                }
                if (nowMins >= startMins && nowMins <= endMins) {
                    showRedLine = true;
                    redLinePct = ((nowMins - startMins) / totalMins) * 100;
                }
            }

            if (grayWidth > 0) {
                html += `<div style="position:absolute; left:0; top:0; bottom:0; width:${grayWidth}%; background:var(--text-main); opacity:0.05; z-index:0; pointer-events:none;"></div>`;
            }
            /* Pause als schraffiertes Band */
            {
                const bw = wtBreakWindow();
                if (bw && bw.e > startMins && bw.s < endMins) {
                    const bs = Math.max(startMins, bw.s), be = Math.min(endMins, bw.e);
                    html += `<div class="sched-break-band" style="left:${((bs - startMins) / totalMins) * 100}%; width:${((be - bs) / totalMins) * 100}%;" title="${_tf('wt_break_mark', { a: appData.settings.breakStart, b: appData.settings.breakEnd })}"><span><i class="fas fa-mug-hot"></i> ${_t('wt_break')}</span></div>`;
                }
            }
            if (showRedLine) {
                html += `<div style="position:absolute; left:${redLinePct}%; top:0; bottom:0; width:2px; background:var(--danger); z-index:15; transform:translateX(-50%); pointer-events:none; opacity:0.5;"></div>`;
                html += `<div style="position:absolute; left:${redLinePct}%; top:0; width:6px; height:6px; border-radius:50%; background:var(--danger); z-index:15; transform:translate(-50%, -50%); pointer-events:none;"></div>`;
            }
            // ------------------------------------------------

            // Grid Lines
            for(let m = startMins; m <= endMins; m += 60) {
                const pct = ((m - startMins) / totalMins) * 100;
                html += `<div style="position:absolute; left:${pct}%; top:0; bottom:-10px; width:1px; background:var(--border-color); z-index:1;"></div>`;
                html += `<div style="position:absolute; left:${pct}%; bottom:-25px; transform:translateX(-50%); font-size:10px; color:var(--text-muted); font-weight:bold;">${formatTimeFromMinutes(m)}</div>`;
            }

                        // Place Timed Events
            timedEventsRenderData.forEach(item => {
                const ev = item.ev;
                let { color, bg, icon, title, click, isComp, isPaused } = schedEventMeta(ev);

                let topPos = item.level * 50 + 10;
                let timeLabel = `${formatTimeFromMinutes(item.evStartMins)} - ${formatTimeFromMinutes(item.evEndMins)}`;
                let pausedIcon = isPaused ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : '';

                const _rz = (ev.type === 'task-checklist' || ev.type === 'milestone') && ev.parent && !isComp;
                const _rzKind = ev.type === 'milestone' ? 'stack' : 'task';
                const _rzArgs = _rz ? `'${_rzKind}','${ev.parent.id}','${ev.data.id}','${dStr}'` : '';
                html += `<div class="cal-event sched-ev${_rz ? ' sched-ev-rz' : ''} ${isComp?'is-completed':''}" ${_rz ? `draggable="true" ondragstart="handleSchedDragStart(event, '${ev.type}', '${ev.data.id}', '${ev.parent.id}')"` : ''} style="position:absolute; left:${item.leftPct}%; width:${item.widthPct}%; min-width:${_rz ? 44 : 140}px; height:42px; top:${topPos}px; background:${bg}; color:${color}; border:1px solid ${color}; padding:6px 10px; z-index:10; box-shadow:0 2px 4px rgba(0,0,0,0.1); display:flex; flex-direction:column; justify-content:center; cursor:pointer;" onclick="${click}" title="${timeLabel} | ${title}">
                    <div class="sched-ev-time" style="font-size:10px; opacity:0.8; margin-bottom:2px; line-height:1; font-weight:normal;">${timeLabel}</div>
                    <div style="font-weight:bold; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; line-height:1;">${icon} ${pausedIcon}${title}</div>
                    ${ev.type === 'task-checklist' && ev.parent ? clBookBtnHtml(ev.parent.id, ev.data.id, 'cl-book-cal cl-book-abs') : ''}
                    ${_rz ? `<span class="sched-rz l" draggable="false" onpointerdown="schedRzStart(event,'l',${_rzArgs})" onclick="event.stopPropagation()" title="${_t('sched_rz_start')}" aria-label="${_t('sched_rz_start')}"></span><span class="sched-rz r" draggable="false" onpointerdown="schedRzStart(event,'r',${_rzArgs})" onclick="event.stopPropagation()" title="${_t('sched_rz_end')}" aria-label="${_t('sched_rz_end')}"></span>` : ''}
                </div>`;
            });

            html += `</div></div></div>`; // End Timeline Container + End Flex wrapper
        }
        else if (isMonth || isWeek) {
            const eventsMap = {};
            events.forEach(ev => { 
                const tzDate = new Date(ev.date.getTime() - (ev.date.getTimezoneOffset() * 60000));
                const dStr = tzDate.toISOString().split('T')[0]; 
                if(!eventsMap[dStr]) eventsMap[dStr] = []; eventsMap[dStr].push(ev); 
            });

            let gridCols = workDays.length; if(gridCols === 0) gridCols = 7;
            html += `<div style="overflow-x:auto;"><div class="calendar-grid" style="min-width:700px; gap:0; border-left:1px solid var(--border-color); border-top:1px solid var(--border-color); grid-template-columns: repeat(${gridCols}, 1fr);">`;
            
            const dayNames = ({ de:['So','Mo','Di','Mi','Do','Fr','Sa'], en:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], fr:['Dim','Lun','Mar','Mer','Jeu','Ven','Sam'] })[ttLang()] || ['So','Mo','Di','Mi','Do','Fr','Sa'];
            let sortedWorkDays = [...workDays].sort((a,b) => { if(a===0) return 1; if(b===0) return -1; return a-b; });
            const _todayDow = new Date().getDay();
            sortedWorkDays.forEach(d => { const _isTodayCol = (d === _todayDow); html += `<div class="cal-day-header" style="border-right:1px solid var(--border-color); border-bottom:1px solid var(--border-color); border-radius:0; border-left:none; border-top:none; ${_isTodayCol ? 'color:var(--text-main); font-weight:800; background:#FFF6DA; background:color-mix(in srgb, var(--wk-magnet, #FFC93C) 24%, var(--surface-color)); box-shadow: inset 0 -3px 0 var(--wk-magnet, #FFC93C);' : ''}">${dayNames[d]}</div>`; });
            
            const todayStr = new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().split('T')[0];

            const renderDay = (dateStr, dayNum, minHeight) => {
                const dayEvents = eventsMap[dateStr] || []; let evHtml = '';
                dayEvents.sort((a,b) => { const typeW = {'stack':1, 'task':2, 'milestone':3, 'task-checklist':4}; if(typeW[a.type] !== typeW[b.type]) return typeW[a.type] - typeW[b.type]; return 0; });
                
                dayEvents.forEach(ev => {
                    let { color, bg, icon, title, click, isComp, isPaused } = schedEventMeta(ev);
                    
                    let actualStart = ev.data.startDate; let actualDue = ev.data.dueDate;
                    if(ev.type === 'milestone' || ev.type === 'task-checklist') { actualStart = null; actualDue = ev.data.dueDate ? ev.data.dueDate.split('T')[0] : null; }
                    let isstartToday = actualStart === dateStr; let isDueToday = actualDue === dateStr;
                    let startBadge = isstartToday ? `<span style="background:var(--success); color:white; padding:2px 4px; border-radius:3px; font-size:9px; margin-right:4px; font-weight:bold; box-shadow:0 1px 2px rgba(0,0,0,0.2);">${_t('start_badge')}</span>` : '';
                    let dueBadge = isDueToday ? `<span style="background:var(--danger); color:white; padding:2px 4px; border-radius:3px; font-size:9px; margin-left:4px; font-weight:bold; box-shadow:0 1px 2px rgba(0,0,0,0.2);"><i class="fas fa-exclamation-circle"></i> ${_t('sched_due_badge')}</span>` : '';

                    let displayTitle = title;
                    if (ev.span === 'start' && !isstartToday) displayTitle = title + ' &rarr;';
                    else if (ev.span === 'end' && !isDueToday) displayTitle = '&rarr; ' + title;
                    else if (ev.span === 'middle') displayTitle = '&rarr; ' + title + ' &rarr;';
                    
                    let pausedIcon = isPaused ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:2px;"></i>' : '';
                    let timeIcon = ev.isTimed ? `<i class="far fa-clock" style="font-size:9px; margin-right:4px; opacity:0.7;"></i>` : '';
                    
                    displayTitle = timeIcon + pausedIcon + displayTitle;
                    
                    let spanClass = ev.span === 'single' ? '' : `span-${ev.span}`;
                    let borderStyle = '';
                    if(isstartToday) borderStyle += `border-left: 3px solid var(--success); `;
                    if(isDueToday) borderStyle += `border-right: 3px solid var(--danger); `;

                    let clHtml = '';
                    if (isWeek && (ev.type === 'stack' || ev.type === 'task') && ev.data.checklist) {
                        let openCl = ev.data.checklist;
                        if(hideDone) openCl = openCl.filter(c => !c.done);
                        if (activeFilters.users.length > 0) openCl = openCl.filter(c => activeFilters.users.includes(c.assigneeId || ''));
                        if(openCl.length > 0) {
                            clHtml = `<div style="display:flex; flex-direction:column; gap:3px; margin-top:4px; padding-left:22px; opacity:0.85;">`;
                            openCl.forEach(cl => { let lineThrough = cl.done ? 'text-decoration:line-through; opacity:0.6;' : ''; clHtml += `<div style="font-size:9.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight:normal; display:flex; align-items:center; gap:4px; ${lineThrough}"><i class="${cl.done ? 'fas fa-check-square' : 'far fa-square'}"></i> <span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis;">${cl.title}</span>${ev.type === 'task' ? clBookBtnHtml(ev.data.id, cl.id, 'cl-book-cal cl-book-xs') : ''}</div>`; });
                            clHtml += `</div>`;
                        }
                    }

                    evHtml += `<div class="cal-event ${spanClass} ${isComp?'is-completed':''}" style="background:${bg}; color:${color}; ${borderStyle} margin-bottom:4px; padding: 6px;" onclick="${click}" title="${title}"><div class="cal-event-title">${startBadge}<span style="margin-right:2px;">${icon}</span><span style="flex:1; overflow:hidden; text-overflow:ellipsis;">${displayTitle}</span>${dueBadge}${ev.type === 'task-checklist' && ev.parent ? clBookBtnHtml(ev.parent.id, ev.data.id, 'cl-book-cal') : ''}</div>${clHtml}</div>`;
                });
                
                let kwBadge = ''; const iterD = new Date(dateStr);
                if(iterD.getDay() === 1 || iterD.getDate() === 1) { kwBadge = `<span style="font-size:9px; color:var(--primary-color); background:var(--primary-lightest); padding:2px 4px; border-radius:4px; margin-right:auto;">${_t('cw')} ${getISOWeek(iterD)}</span>`; }

                const _isToday = (dateStr === todayStr);
                /* Heutiger Tag: Hervorhebung muss inline gesetzt werden, da die
                   inline-Rahmen sonst die Regel .cal-day.today ueberschreiben. */
                const _todayCell = _isToday
                    ? 'border:2px solid var(--wk-magnet, #FFC93C) !important; background:#FFF6DA; background:color-mix(in srgb, var(--wk-magnet, #FFC93C) 20%, var(--surface-color)) !important;'
                    : 'border-right:1px solid var(--border-color); border-bottom:1px solid var(--border-color); border-left:none; border-top:none;';
                const _todayNum = _isToday
                    ? 'background:var(--wk-magnet, #FFC93C); color:#22262B; border-radius:999px; min-width:20px; height:20px; display:inline-flex; align-items:center; justify-content:center; padding:0 6px; font-weight:800;'
                    : '';
                return `<div class="cal-day ${_isToday?'today':''}" ondragover="handleSchedDragOver(event, this)" ondragleave="handleSchedDragLeave(this)" ondrop="handleSchedDropDate(event, this, '${dateStr}')" style="min-height:${minHeight}; ${_todayCell} border-radius:0; padding:4px 2px;"><div style="display:flex; justify-content:flex-end; align-items:center; font-size:12px; font-weight:bold; color:${_isToday?'var(--text-main)':'var(--text-muted)'}; margin-bottom: 4px; padding-right:4px;">${kwBadge}<span style="${_todayNum}">${dayNum}</span></div>${evHtml}</div>`;
            };

            if (isMonth) {
                const year = scheduleCurrentDate.getFullYear();
                
                let firstDayOfMonth = new Date(year, scheduleCurrentDate.getMonth(), 1);
                let daysInMonth = new Date(year, scheduleCurrentDate.getMonth() + 1, 0).getDate();
                
                let firstWorkDayIndex = sortedWorkDays.indexOf(firstDayOfMonth.getDay());
                if(firstWorkDayIndex === -1) {
                    for(let j=1; j<=7; j++) {
                        let checkD = new Date(year, scheduleCurrentDate.getMonth(), 1+j);
                        let dIdx = sortedWorkDays.indexOf(checkD.getDay());
                        if(dIdx > -1) { firstWorkDayIndex = dIdx; break; }
                    }
                }
                
                for(let i=0; i<firstWorkDayIndex; i++) {
                    html += `<div class="cal-day empty" style="border-right:1px solid var(--border-color); border-bottom:1px solid var(--border-color); border-radius:0; border-left:none; border-top:none;"></div>`;
                }

                for(let i=1; i<=daysInMonth; i++) {
                    let currD = new Date(year, scheduleCurrentDate.getMonth(), i);
                    if(workDays.includes(currD.getDay())) {
                        const dateStr = `${year}-${String(scheduleCurrentDate.getMonth()+1).padStart(2,'0')}-${String(i).padStart(2,'0')}`; 
                        html += renderDay(dateStr, i, '70px');
                    }
                }
            } else if (isWeek) {
                for(let i=0; i<7; i++) {
                    const d = new Date(wStart); d.setDate(d.getDate() + i); 
                    if(workDays.includes(d.getDay())) {
                        const tzDate = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)); const dateStr = tzDate.toISOString().split('T')[0];
                        html += renderDay(dateStr, d.getDate(), 'max(400px, calc(100vh - 260px))');
                    }
                }
            }
            html += '</div></div>';
        } else if (isYear) {
            html += `<div class="year-grid">`; const y = scheduleCurrentDate.getFullYear();
            for(let m = 0; m < 12; m++) {
                let monthName = new Date(y, m, 1).toLocaleString(ttLocale(), {month: 'long'});
                let mEvents = events.filter(e => e.date.getFullYear() === y && e.date.getMonth() === m);
                const isCurrentMonth = (new Date().getFullYear() === y && new Date().getMonth() === m);
                const monthFirstDayStr = `${y}-${String(m+1).padStart(2,'0')}-01`;

                /* Einträge des Monats als echte Titel auflisten (dedupliziert, nach Datum sortiert) */
                const seen = new Set();
                const entries = [];
                mEvents.slice().sort((a, b) => a.date - b.date).forEach(ev => {
                    let key = '', title = '', icon = '', col = 'var(--primary-color)', click = '', comp = false;
                    if (ev.type === 'task') {
                        key = 'T' + ev.data.id; title = ev.data.projectName; icon = 'fa-tasks';
                        click = `event.stopPropagation(); openModal('${ev.data.id}')`; comp = isTaskDone(ev.data);
                    } else if (ev.type === 'stack') {
                        key = 'S' + ev.data.id; title = ev.data.name; icon = 'fa-folder';
                        click = `event.stopPropagation(); openStackModal('${ev.data.id}')`; comp = ev.data.status === 'completed';
                    } else if (ev.type === 'milestone') {
                        key = 'M' + ev.parent.id + ev.data.id; title = ev.data.title; icon = 'fa-flag';
                        click = `event.stopPropagation(); openStackModal('${ev.parent.id}')`; comp = !!ev.data.done;
                    } else if (ev.type === 'task-checklist') {
                        key = 'C' + ev.parent.id + ev.data.id; title = ev.data.title; icon = 'fa-check-square';
                        click = `event.stopPropagation(); openTaskToCheckpoint('${ev.parent.id}','${ev.data.id}')`; comp = !!ev.data.done;
                    } else if (ev.type === 'absence') {
                        key = 'A' + ev.data.id; title = ttAbsLabel(ev.data.type) + (ev.data.note ? ' – ' + ev.data.note : '');
                        icon = ttAbsIcon(ev.data.type); col = ttAbsColor(ev.data.type);
                        click = `event.stopPropagation(); switchView('time')`;
                    } else return;
                    if (!key || seen.has(key)) return;
                    seen.add(key);
                    entries.push({ title: title || '-', icon, col, click, comp, day: ev.date.getDate() });
                });

                const MAX = 6;
                const shown = entries.slice(0, MAX);
                const restCount = entries.length - shown.length;

                html += `<div class="month-card ${isCurrentMonth?'current':''}" onclick="scheduleCurrentDate.setMonth(${m}); scheduleMode='month'; safeRenderSchedule()" ondragover="handleSchedDragOver(event, this)" ondragleave="handleSchedDragLeave(this)" ondrop="handleSchedDropDate(event, this, '${monthFirstDayStr}')">
                    <div class="month-card-title">${monthName}</div>
                    <div class="month-card-list">
                        ${shown.map(en => `<div class="mc-item ${en.comp ? 'is-done' : ''}" title="${escapeHtml(en.title)}" onclick="${en.click}">
                            <span class="mc-day">${en.day}.</span>
                            <i class="fas ${en.icon}" style="color:${en.col};"></i>
                            <span class="mc-title">${escapeHtml(en.title)}</span>
                        </div>`).join('')}
                        ${restCount > 0 ? `<div class="mc-more">+${restCount} ${t('year_more')}</div>` : ''}
                        ${entries.length === 0 ? `<span style="opacity:0.5; font-size:12px; display:block; text-align:center; margin-top:10px;">${_t('sched_no_entries')}</span>` : ''}
                    </div>
                </div>`;
            }
            html += `</div>`;
        }
    } else {
        // --- NEUE ANGEREICHERTE LISTENANSICHT ---
        html += `</div>`; // Close upper flex container
        
        let listEvents = events.filter(e => e.span === 'single' || e.span === 'end'); 
        listEvents.sort((a,b) => a.date - b.date);

        // Gruppieren
        const todayZero = new Date(); todayZero.setHours(0,0,0,0);
        const tomorrowZero = new Date(todayZero); tomorrowZero.setDate(tomorrowZero.getDate() + 1);
        
        const endOfWeek = new Date(todayZero); 
        const daysToSunday = todayZero.getDay() === 0 ? 0 : 7 - todayZero.getDay();
        endOfWeek.setDate(todayZero.getDate() + daysToSunday);
        endOfWeek.setHours(23,59,59,999);

        let groups = {
            past: [],      /* vergangene Abwesenheiten – keine Aufgaben, daher nicht „überfällig" */
            overdue: [],
            today: [],
            tomorrow: [],
            thisWeek: [],
            later: []
        };

        listEvents.forEach(ev => {
            /* Abwesenheiten haben kein origDateStr, sondern ein eigenes Datum – vorher landeten sie deshalb alle in „Später". */
            const isAbsence = ev.type === 'absence';
            const dateStr = ev.origDateStr || (isAbsence && ev.data ? ev.data.date : null);
            if(!dateStr) { groups.later.push(ev); return; }
            const d = isAbsence ? ttParse(dateStr) : new Date(dateStr); 
            if (isNaN(d)) { groups.later.push(ev); return; }
            d.setHours(0,0,0,0);
            
            if (d < todayZero) (isAbsence ? groups.past : groups.overdue).push(ev);
            else if (d.getTime() === todayZero.getTime()) groups.today.push(ev);
            else if (d.getTime() === tomorrowZero.getTime()) groups.tomorrow.push(ev);
            else if (d <= endOfWeek) groups.thisWeek.push(ev);
            else groups.later.push(ev);
        });

        html += `<div style="max-width: 900px; margin: 0 auto; overflow-x: hidden;">`;

        const renderEnrichedCard = (ev) => {
            /* Abwesenheiten (Urlaub, Krank, Feiertag, Kompensation) gesondert darstellen */
            if (ev.type === 'absence') {
                const a = ev.data;
                const absDate = a.date ? ttFmtDate(a.date) : '';
                return `<div class="agenda-card absence" style="--abs:${ttAbsColor(a.type)}" onclick="switchView('time')">
                    <div class="agenda-ic" style="background:${ttAbsColor(a.type)}"><i class="fas ${ttAbsIcon(a.type)}"></i></div>
                    <div class="agenda-body"><b>${ttAbsLabel(a.type)}</b><span class="agenda-sub">${absDate}${ttAbsRange(a)}${a.note ? ' · ' + escapeHtml(a.note) : ''}</span></div>
                    <div class="agenda-hours">${ttNum(a.hours)} h</div>
                </div>`;
            }
            const isTaskType = ev.type === 'task' || ev.type === 'task-checklist';
            const actualTask = isTaskType ? (ev.type === 'task' ? ev.data : ev.parent) : null;
            const actualStack = !isTaskType ? (ev.type === 'stack' ? ev.data : ev.parent) : null;
            if (!actualTask && !actualStack) return '';   /* Absturzschutz */
            
            let isComp = isTaskType ? isTaskDone(actualTask) : (actualStack ? actualStack.status === 'completed' : false);
            /* Checkpunkt einer abgeschlossenen Aufgabe: gilt nur als erledigt, wenn der Checkpunkt selbst erledigt ist */
            if (ev.type === 'task-checklist') isComp = !!ev.data.done;
            if (hideDone && isComp) return '';

            const isPaused = isTaskType ? actualTask.isPaused : actualStack.status === 'paused';
            
            const title = ev.type === 'task' ? ev.data.projectName : (ev.type === 'stack' ? ev.data.name : ev.data.title);
            const icon = ev.type === 'stack' ? 'fa-folder' : (ev.type === 'task' ? 'fa-tasks' : (ev.type === 'milestone' ? 'fa-flag' : 'fa-check-square'));
            
            let stakeholderId = actualTask ? actualTask.stakeholderId : (actualStack ? actualStack.stakeholderId : null);
            let sh = appData.stakeholders.find(s => s.id === stakeholderId);
            let bucket = actualTask ? actualTask.bucket : (actualStack ? actualStack.bucket : null);
            let prio = actualTask ? actualTask.priority : null;
            let assigneeId = ev.data.assigneeId || (isTaskType ? actualTask.assigneeId : actualStack.assigneeId);
            
            let contextStr = '';
            if(isTaskType && actualTask && actualTask.projectStackId) {
                const s = appData.projectStacks.find(x => x.id === actualTask.projectStackId);
                if(s) contextStr += `<span style="color:var(--text-muted);"><i class="fas fa-folder"></i> Stack: ${s.name}</span>`;
            } else if (!isTaskType && actualStack && ev.type === 'milestone') {
                contextStr += `<span style="color:var(--text-muted);"><i class="fas fa-folder"></i> Stack: ${actualStack.name}</span>`;
            } else if (isTaskType && actualTask && ev.type === 'task-checklist') {
                contextStr += `<span style="color:var(--text-muted);"><i class="fas fa-tasks"></i> ${_t('sched_task_ctx')} ${actualTask.projectName}</span>`;
            }

            if(sh) contextStr += (contextStr ? ' <span style="color:var(--border-color); margin:0 5px;">|</span> ' : '') + `<span style="color:${sh.color};"><i class="fas fa-user"></i> ${sh.name}</span>`;
            if(bucket) contextStr += (contextStr ? ' <span style="color:var(--border-color); margin:0 5px;">|</span> ' : '') + `<span style="color:var(--text-muted);">${bucket}</span>`;

            let prioHtml = '';
            if(prio) {
                const pLabels = { low: t('prio_low'), medium: t('prio_med'), high: t('prio_high') };
                prioHtml = `<span class="badge ${prio}" style="margin-left:10px;">Prio: ${pLabels[prio]}</span>`;
            }

            let nextStepHtml = '';
            let clToSearch = actualTask ? actualTask.checklist : (actualStack ? actualStack.checklist : []);
            if(clToSearch && clToSearch.length > 0) {
                const openStep = clToSearch.find(c => !c.done);
                if(openStep) {
                    nextStepHtml = `<div style="font-size:12px; color:var(--text-muted); margin-top:8px; display:flex; align-items:center; gap:5px;"><i class="fas fa-arrow-right" style="color:var(--primary-color);"></i> <b>${_t('sched_next_step')}</b> ${openStep.title}</div>`;
                }
            }

            let progressHtml = '';
            if(isTaskType && actualTask) {
                const prog = getTaskProgress(actualTask);
                const est = parseFloat(actualTask.estimatedTime||0); const spent = parseFloat(actualTask.spentTime||0);
                let timeStr = '';
                if(est > 0 || spent > 0) timeStr = `<span style="font-size:11px; color:var(--text-muted);"><i class="fas fa-hourglass-half"></i> ${spent}h / ${est}h</span>`;
                
                progressHtml = `<div style="display:flex; align-items:center; gap:10px; margin-top:10px;">
                    <div style="flex:1; max-width:200px;">${generateProgressBarHTML(prog, true)}</div>
                    ${timeStr}
                </div>`;
            }

            const d = ev.date;
            const dNum = d.getDate();
            const dMon = d.toLocaleString(ttLocale(), {month:'short'});
            const dWd = d.toLocaleString(ttLocale(), {weekday:'short'});
            
            let isLate = new Date() > d && !isComp;
            let dateColor = isLate ? 'var(--danger)' : 'var(--primary-color)';
            let borderColor = sh ? sh.color : 'var(--border-color)';

            const clickFn = isTaskType ? `openModal('${actualTask.id}')` : `openStackModal('${actualStack.id}')`;
            let pausedIcon = isPaused ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : '';
            let lockedIcon = isEntityLocked(ev.data.id) ? '<i class="fas fa-lock" style="color:var(--text-muted); font-size:12px; margin-right:6px;" title="' + _t('locked') + '"></i>' : '';

            const targetId = ev.type === 'milestone' || ev.type === 'task-checklist' ? ev.data.id : (actualTask ? actualTask.id : actualStack.id);
            const parentId = actualTask ? actualTask.id : (actualStack ? actualStack.id : null);
            
            let actionHtml = `<div style="display:flex; flex-direction:column; gap:5px; align-items:flex-end;">
                ${getAvatarHtml(assigneeId, 'avatar-md')}
                <div style="display:flex; gap:5px; margin-top:10px;">
                    <button class="secondary icon-btn" style="color:var(--success); border-color:var(--success); background:rgba(16,185,129,0.05);" onclick="event.stopPropagation(); quickCompleteEvent('${ev.type}', '${targetId}', '${parentId}')" title="${_t('cl_done_title')}"><i class="fas fa-check"></i></button>
                    ${isTaskType ? `<button class="secondary icon-btn" style="color:var(--primary-color); border-color:var(--primary-color); background:var(--primary-lightest);" onclick="event.stopPropagation(); quickTrackTime('${actualTask.id}')" title="${_t('sched_track_time')}"><i class="fas fa-stopwatch"></i></button>` : ''}
                    <button class="secondary icon-btn" style="color:var(--text-muted);" onclick="event.stopPropagation(); quickDeferEvent('${ev.type}', '${targetId}', '${parentId}', '${ev.origDateStr}')" title="${_t('sched_defer_title')}"><i class="fas fa-calendar-plus"></i></button>
                </div>
            </div>`;

            return `<div class="${isComp ? 'is-completed' : ''}" style="display:flex; background:var(--surface-color); margin-bottom:10px; border-radius:var(--radius); border:1px solid var(--border-color); border-left:4px solid ${borderColor}; cursor:pointer; transition:0.2s; box-shadow:var(--shadow); overflow:hidden; max-width:100%;" onclick="${clickFn}" onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform='translateY(0)'">
                
                <div style="width: 60px; min-width: 60px; display:flex; flex-direction:column; justify-content:center; align-items:center; background:rgba(0,0,0,0.02); border-right:1px solid var(--border-color); padding:8px;">
                    <div style="font-size:11px; color:var(--text-muted); text-transform:uppercase;">${dWd}</div>
                    <div style="font-size:22px; font-weight:bold; color:${dateColor}; line-height:1.1;">${dNum}</div>
                    <div style="font-size:12px; color:${dateColor};">${dMon}</div>
                </div>

                <div style="flex:1; padding:10px 12px; overflow:hidden; min-width:0;">
                    ${contextStr ? `<div style="font-size:11px; margin-bottom:4px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${contextStr}</div>` : ''}
                    <h4 style="font-size:14px; margin:0; display:flex; align-items:center; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                        ${lockedIcon} <i class="fas ${icon}" style="color:var(--text-muted); margin-right:8px; flex-shrink:0;"></i> ${pausedIcon}${title} ${prioHtml}
                    </h4>
                    ${nextStepHtml}
                    ${progressHtml}
                </div>

                <div style="padding:10px 12px; border-left:1px dashed var(--border-color); display:flex; align-items:center; flex-shrink:0;">
                    ${actionHtml}
                </div>

            </div>`;
        };

        const renderSection = (title, icon, color, arr) => {
            if(arr.length === 0) return '';
            let sHtml = `<h3 style="margin-top:25px; margin-bottom:15px; font-size:15px; color:${color}; border-bottom:2px solid ${color}; padding-bottom:5px; display:flex; align-items:center; gap:8px;"><i class="fas ${icon}"></i> ${title} <span class="badge" style="background:var(--bg-color); color:var(--text-main); margin-left:auto;">${arr.length}</span></h3>`;
            arr.forEach(ev => sHtml += renderEnrichedCard(ev));
            return sHtml;
        };

        html += renderSection(_t('notif_overdue'), 'fa-exclamation-circle', 'var(--danger)', groups.overdue);
        html += renderSection(_t('today'), 'fa-calendar-day', 'var(--primary-color)', groups.today);
        html += renderSection(_t('tomorrow'), 'fa-sun', 'var(--warning)', groups.tomorrow);
        html += renderSection(_t('today_this_week'), 'fa-calendar-week', 'var(--text-main)', groups.thisWeek);
        html += renderSection(_t('today_later'), 'fa-calendar', 'var(--text-muted)', groups.later);

        /* Vergangene Abwesenheiten: eingeklappt am Ende, neueste zuerst */
        if (groups.past.length > 0) {
            const pastSorted = groups.past.slice().sort((a, b) => b.date - a.date);
            html += `<details class="sched-past">
                <summary><i class="fas fa-clock-rotate-left"></i> ${t('sched_past_absences')} <span class="badge" style="background:var(--bg-color); color:var(--text-main); margin-left:auto;">${pastSorted.length}</span></summary>
                <div class="sched-past-list">${pastSorted.map(renderEnrichedCard).join('')}</div>
            </details>`;
        }

        if(listEvents.length === 0) {
            html += `<div style="text-align:center; padding: 60px 20px; color:var(--text-muted); background:var(--surface-color); border-radius:var(--radius); border:1px dashed var(--border-color); margin-top:20px;">
                <i class="fas fa-mug-hot" style="font-size:48px; color:var(--border-color); margin-bottom:20px; display:block;"></i>
                <h3 style="margin-bottom:10px; color:var(--text-main);">${_t('sched_all_done')}</h3>
                <p style="font-size:13px; max-width:400px; margin:0 auto 20px auto;">${_t('sched_all_done_desc')}</p>
                <button onclick="openModal()"><i class="fas fa-plus"></i> ${_t('sched_plan_task')}</button>
            </div>`;
        }
        html += `</div>`;
    }

    // Ungeplante Items (Ohne Datum) - Prominenter darstellen wenn Liste aktiv
    if(unscheduledItems.length > 0) {
        let unschHtml = `<div style="margin-top: 40px; max-width:900px; margin-left:auto; margin-right:auto; text-align:left;">
            <h3 style="border-bottom:2px solid var(--border-color); padding-bottom:5px; margin-bottom:15px; font-size:16px;">
                <i class="fas fa-inbox" style="color:var(--text-muted); "></i> ${_t('backlog')}
                <span style="font-size:11px; font-weight:normal; color:var(--text-muted); margin-left:10px;">${_t('backlog_tip_drag')}</span>
            </h3><div style="display:flex; flex-wrap:wrap; gap:10px; justify-content: start;">`;
        
        unscheduledItems.forEach(item => {
            let icon = item.type === 'stack' ? 'fa-folder' : 'fa-tasks'; let title = item.type === 'stack' ? item.data.name : item.data.projectName;
            let fn = item.type === 'stack' ? `openStackModal('${item.data.id}')` : `openModal('${item.data.id}')`;
            let isComp = item.type === 'stack' ? item.data.status === 'completed' : isTaskDone(item.data); let isPaused = item.type === 'stack' ? item.data.status === 'paused' : (item.data.isPaused && !isComp);
            let pausedIcon = isPaused ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : ''; let opacity = isComp ? 'opacity:0.6;' : '';

            unschHtml += `<div class="cal-event" draggable="true" ondragstart="handleSchedDragStart(event, '${item.type}', '${item.data.id}')" style="background:var(--surface-color); border:1px solid var(--border-color); padding:8px 15px; border-radius:20px; cursor:grab; display:inline-flex; align-items:center; flex-direction:row; box-shadow:var(--shadow); transition:0.2s; ${opacity}" onclick="${fn}" onmouseover="this.style.borderColor='var(--primary-color)'" onmouseout="this.style.borderColor='var(--border-color)'"><i class="fas ${icon}" style="color:var(--primary-color); margin-right:8px;"></i><span style="font-weight:bold; white-space:nowrap;">${pausedIcon}${title}</span></div>`;
        });
        unschHtml += `</div></div>`; html += unschHtml;
    }

    c.innerHTML = html;
}
