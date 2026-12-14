/* ProMan · Checklisten: eine Zeilen-Komponente für alle Stellen + Bewegungen (Motion) */

/* ============================================================
   CHECKLISTEN – EINE ZEILE FÜR ALLE STELLEN
   ------------------------------------------------------------
   Dieselbe Zeile in der Checklisten-/Meilenstein-Ansicht (speichert sofort,
   „live") und im Aufgaben- bzw. Stack-Dialog (DOM ist der Zwischenstand,
   gespeichert wird mit „Speichern" über readChecklistFromModal).

   Aufbau einer Zeile (.checklist-item.clr):
     [Strich] (●) Titel ……………… [Datum] [Uhrzeit] [Std] (Avatar) | ⏱ 🔗 🗑
   • Datum, Uhrzeit und Stunden sind direkt in der Zeile editierbar,
     im Ruhezustand aber als ruhige Chips dargestellt.
   • Aktionen erscheinen am Desktop beim Überfahren/Fokus.
   • Am Handy: Meta-Zeile unter dem Titel, Wischen rechts = erledigt,
     links = löschen, langes Antippen = sortieren (34-checklisten-dragdrop.js).
   • Erledigte Punkte gleiten in die Gruppe „Erledigt" (CSS-order, die
     gespeicherte Reihenfolge bleibt unverändert).
   • Fortschritt „n von m erledigt" + Balken je Liste; bei 100 % Vorschlag,
     die Aufgabe bzw. den Stack abzuschliessen.
   ============================================================ */

const CL_SETTLE_MS = 650;

function clMotion() { try { return (typeof PM !== 'undefined' && PM.level) ? PM.level() : 0; } catch (e) { return 0; } }
/* Federn aus dem gemeinsamen Bewegungssystem (js/37-motion.js) */
const clS = (k) => (typeof PM !== 'undefined' && PM.S && PM.S[k]) ? PM.S[k] : { visualDuration: 0.32, bounce: 0.1 };
function clRun(el, kf, o) { if (!el || clMotion() < 1) return null; try { return PM.run(el, kf, o || { spring: clS('base') }); } catch (e) { return null; } }

function clEnt(ptype, pid) {
    return ptype === 'stack' ? (appData.projectStacks || []).find(x => x.id === pid) : (appData.tasks || []).find(x => x.id === pid);
}
function clTodayStr() {
    const n = new Date(); return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
}
/* Termin-Zustand eines Punktes für die Datums-Chip-Farbe */
function clDateState(d, done) {
    if (!d || done) return '';
    const td = clTodayStr();
    return d < td ? 'is-overdue' : (d === td ? 'is-today' : '');
}
function clSplitStart(item) {
    let d = '', tm = '';
    const src = item.startDate || item.dueDate || '';
    if (src) { if (src.includes('T')) [d, tm] = src.split('T'); else d = src; }
    if (item.allDay) tm = '';
    return { d, tm: (tm || '').slice(0, 5) };
}

/* Inneres HTML einer Zeile. ctx: { mode:'live'|'modal', kind:'task'|'stack' } */
function clRowInner(item, ctx) {
    ctx = ctx || {};
    const live = ctx.mode === 'live';
    const { d, tm } = clSplitStart(item);
    let durMin = (item.duration === undefined || item.duration === null || item.duration === '') ? 0 : parseInt(item.duration, 10);
    if (isNaN(durMin) || durMin < 0) durMin = 0;
    const durH = durMin > 0 ? Math.round(durMin / 60 * 100) / 100 : '';
    const uid = item.assigneeId || '';
    const hasUser = uid && (appData.users || []).some(u => u.id === uid);
    const curAv = hasUser ? getAvatarHtml(uid, 'avatar-sm', '') : '<span class="cl-assignee-empty"><i class="fas fa-user"></i></span>';
    const menu = `<button type="button" class="cl-assignee-opt" data-uid="" onclick="clPickAssignee(this,'')"><span class="cl-assignee-empty"><i class="fas fa-user-slash"></i></span><span>—</span></button>`
        + (appData.users || []).map(u => `<button type="button" class="cl-assignee-opt" data-uid="${u.id}" onclick="clPickAssignee(this,'${u.id}')">${getAvatarHtml(u.id, 'avatar-sm', '')}<span>${escapeHtml(u.name || '')}</span></button>`).join('');
    const ds = clDateState(d, item.done);
    const locked = live && item.id && isEntityLocked(item.id) ? `<i class="fas fa-lock clr-lock" title="${_t('lock_title')}"></i>` : '';
    const book = ctx.kind === 'stack' ? '' :
        `<button type="button" class="secondary icon-btn wk-act wk-act-sm cl-book wk-booktime" data-ui-min="medium" data-cl-act="book" title="${t('today_book_time')}" aria-label="${t('today_book_time')}"><i class="fas fa-stopwatch"></i></button>`;
    return `
    <div class="cl-swipe-container clr-box">
        <div class="clr-swipe-bg" aria-hidden="true"><span class="clr-sw-done"><i class="fas fa-check"></i> ${_t('cl_done_title')}</span><span class="clr-sw-del">${_t('delete')} <i class="fas fa-trash"></i></span></div>
        <div class="clr-fg">
            <span class="clr-handle" aria-hidden="true" title="${_t('cl_drag')}"></span>
            <label class="clr-check" title="${_t('cl_done_title')}"><input type="checkbox" class="cl-done" ${item.done ? 'checked' : ''} aria-label="${_t('cl_done_title')}"><span class="clr-tick" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M2.2 6.4l2.5 2.5L9.8 3.6"/></svg></span></label>
            <div class="clr-title-wrap">${locked}<input type="text" class="cl-title" value="${escapeHtml(item.title || '')}" placeholder="${_t('unnamed')}" aria-label="${_t('t_name')}"><span class="clr-strike" aria-hidden="true"></span></div>
            <div class="clr-meta">
                <input type="hidden" class="cl-assignee" value="${uid}">
                <span class="clr-chip clr-date ${ds} ${d ? 'has-val' : ''}"><button type="button" class="secondary clr-chip-add" data-cl-act="date" aria-label="${_t('cl_start_date')}"><i class="far fa-calendar"></i><span class="clr-add-lbl">${_t('cl_add_date')}</span></button><input type="date" class="cl-start-date" value="${d}" title="${_t('cl_start_date')}" aria-label="${_t('cl_start_date')}"></span>
                <span class="clr-chip clr-time ${tm ? 'has-val' : ''} ${d ? '' : 'cl-hidden'}"><button type="button" class="secondary clr-chip-add" data-cl-act="time" aria-label="${_t('cl_start_time')}"><i class="far fa-clock"></i><span class="clr-add-lbl">${_t('cl_add_time')}</span></button><input type="time" class="cl-start-time" value="${tm}" title="${_t('cl_start_time')}" aria-label="${_t('cl_start_time')}"></span>
                <span class="clr-chip clr-dur ${durH !== '' ? 'has-val' : ''}" data-ui-min="medium" title="${_t('cl_dur_title')}"><input type="number" class="cl-dur-hours" value="${durH}" min="0" max="999" step="0.25" placeholder="–" aria-label="${_t('cl_dur_title')}"><span class="clr-unit">h</span></span>
                <div class="cl-assignee-pick" data-ui-min="medium"><button type="button" class="cl-assignee-btn" title="${_t('cl_assignee_title')}" aria-label="${_t('cl_assignee_title')}" onclick="event.stopPropagation(); this.parentNode.classList.toggle('open')">${curAv}</button><div class="cl-assignee-menu">${menu}</div></div>
            </div>
            <div class="clr-acts">
                ${book}
                <button type="button" class="secondary icon-btn wk-act wk-act-sm cl-dep-btn" data-ui-min="pro" data-cl-act="dep" title="${_t('cl_deps_title')}" aria-label="${_t('cl_deps_title')}"><i class="fas fa-link"></i></button>
                <button type="button" class="secondary icon-btn wk-act wk-act-sm cl-delete-btn" data-cl-act="del" title="${_t('delete')}" aria-label="${_t('delete')}"><i class="fas fa-trash"></i></button>
            </div>
        </div>
    </div>
    <div class="cl-deps-display" data-ui-min="pro"></div>`;
}
/* Ganze Zeile als HTML (Ansicht, sofort speichernd) */
function clRowHtml(item, ptype, pid) {
    const cls = 'checklist-item clr draggable-item' + (item.done ? ' is-done cl-settled' : '');
    return `<div class="${cls}" draggable="false" data-live="1" data-parent-type="${ptype}" data-parent-id="${pid}" data-id="${item.id}">${clRowInner(item, { mode: 'live', kind: ptype })}</div>`;
}
/* Zeile als Element für einen Dialog (Zwischenstand im DOM) */
function clModalRowEl(item, kind) {
    const div = document.createElement('div');
    div.className = 'checklist-item clr' + (item.done ? ' is-done cl-settled' : '');
    if (item.id) div.setAttribute('data-id', item.id);
    div.innerHTML = clRowInner(item, { mode: 'modal', kind: kind || 'task' });
    if (typeof addModalClDragHandlers === 'function') addModalClDragHandlers(div);
    return div;
}

/* ---------- Hilfen für die sofort speichernde Ansicht ---------- */
function clRowInfo(row) {
    if (!row || row.dataset.live !== '1') return null;
    const ptype = row.dataset.parentType, pid = row.dataset.parentId;
    const parent = clEnt(ptype, pid); if (!parent || !Array.isArray(parent.checklist)) return null;
    const idx = parent.checklist.findIndex(c => c.id === row.dataset.id);
    if (idx < 0) return null;
    return { ptype, pid, parent, idx, item: parent.checklist[idx] };
}
let _clRenderTimer = null;
/* Ansicht neu zeichnen (renderView → die Motion-Engine lässt verschobene Punkte gleiten
   und neue einfedern); gebündelt, damit mehrere schnelle Haken nur ein Neuzeichnen auslösen */
function clRerender(delay) {
    clearTimeout(_clRenderTimer);
    const go = () => { _clRenderTimer = null; try { renderView(); } catch (e) {} };
    if (delay) _clRenderTimer = setTimeout(go, delay); else go();
}

/* ---------- Liste: Klasse, „Erledigt"-Trenner, Fortschritt, Vorschlag ---------- */
function clListKind(list) {
    if (list.dataset.kind) return list.dataset.kind;
    if (list.id === 's_checklist_container') return 'stack';
    const r = list.querySelector('.checklist-item[data-parent-type]');
    return r ? r.dataset.parentType : 'task';
}
function clRefresh(list) {
    if (!list || !list.isConnected || list === document.body || !list.parentNode) return;
    list.classList.add('cl-list');
    let sep = list.querySelector(':scope > .clr-done-sep');
    if (!sep) { sep = document.createElement('div'); sep.className = 'clr-done-sep'; sep.setAttribute('aria-hidden', 'true'); list.appendChild(sep); }
    sep.textContent = _t('cl_done_group');
    const rows = Array.from(list.querySelectorAll(':scope > .checklist-item'));
    let prog = list.previousElementSibling;
    if (!prog || !prog.classList.contains('clr-progress')) {
        prog = document.createElement('div'); prog.className = 'clr-progress';
        prog.innerHTML = '<div class="clr-prog-head"><span class="clr-prog-txt"></span></div><div class="clr-prog-bar"><i></i></div><div class="clr-suggest-slot"></div>';
        list.parentNode.insertBefore(prog, list);
    }
    /* Zählen: in der Ansicht aus den Daten (auch ausgeblendete Punkte), im Dialog aus dem DOM */
    let n = 0, total = 0, live = false, ptype = clListKind(list), pid = '';
    const liveRow = rows.find(r => r.dataset.live === '1');
    if (liveRow) {
        const p = clEnt(liveRow.dataset.parentType, liveRow.dataset.parentId);
        if (p) { live = true; pid = p.id; const cl = p.checklist || []; total = cl.length; n = cl.filter(c => c.done).length; }
    }
    if (!live) { total = rows.length; n = rows.filter(r => { const cb = r.querySelector('.cl-done'); return cb && cb.checked; }).length; }
    prog.hidden = total === 0;
    const txt = prog.querySelector('.clr-prog-txt');
    const newTxt = _tf('cl_progress', { n, t: total });
    if (txt.textContent !== newTxt) {
        const bump = txt.textContent !== '' && prog.dataset.n !== undefined && String(n) !== prog.dataset.n;
        txt.textContent = newTxt;
        if (bump) clRun(txt, { y: [-4, 0], opacity: [0.4, 1] }, { spring: clS('snap') });
    }
    prog.dataset.n = String(n);
    const fill = prog.querySelector('.clr-prog-bar > i');
    fill.style.width = (total ? Math.round(n / total * 100) : 0) + '%';
    prog.classList.toggle('is-complete', total > 0 && n === total);
    /* Vorschlag bei 100 % */
    const slot = prog.querySelector('.clr-suggest-slot');
    let showSug = total > 0 && n === total;
    if (showSug) {
        if (live) {
            const p = clEnt(ptype, pid);
            showSug = !!p && (ptype === 'stack' ? p.status !== 'completed' : !isTaskDone(p)) && !isEntityLocked(pid);
        } else {
            const modal = list.closest('.modal-overlay');
            const cbtn = modal && modal.querySelector('.pm-complete-btn');
            showSug = !!cbtn && !cbtn.classList.contains('is-reopen');
        }
    }
    if (showSug && !slot.firstChild) {
        slot.innerHTML = `<div class="clr-suggest"><i class="fas fa-flag-checkered" aria-hidden="true"></i><span>${_t(ptype === 'stack' ? 'cl_all_done_stack' : 'cl_all_done_task')}</span><button type="button" class="secondary" data-cl-act="complete-parent" data-live="${live ? 1 : 0}" data-ptype="${ptype}" data-pid="${pid}"><i class="fas fa-check"></i> ${t('btn_complete')}</button></div>`;
        clRun(slot.firstChild, { opacity: [0, 1], scale: [0.98, 1], y: [-4, 0] }, { spring: clS('base') });
    } else if (!showSug && slot.firstChild) slot.innerHTML = '';
}
function clRefreshOf(el) { const l = el && el.closest ? el.closest('.cl-list') : null; if (l) clRefresh(l); }

/* ---------- Abhaken ---------- */
/* Durchstreichung genau so lang wie der Titeltext */
let _clMeasureCtx = null;
function clFitStrike(row) {
    const inp = row.querySelector('.cl-title'), st = row.querySelector('.clr-strike'); if (!inp || !st) return;
    try {
        _clMeasureCtx = _clMeasureCtx || document.createElement('canvas').getContext('2d');
        const cs = getComputedStyle(inp);
        _clMeasureCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const w = _clMeasureCtx.measureText(inp.value || inp.placeholder || '').width;
        st.style.width = Math.min(w + 2, inp.clientWidth - 6) + 'px';
        st.style.left = (parseFloat(cs.paddingLeft) || 4) + inp.offsetLeft + 'px';
    } catch (e) {}
}
function clAnimTick(row, on) {
    if (on) clFitStrike(row);
    if (clMotion() < 2) return;
    const tick = row.querySelector('.clr-tick');
    if (on) clRun(tick, { scale: [0.7, 1] }, { spring: clS('snap') });
    else clRun(tick, { scale: [1.08, 1] }, { spring: clS('base') });
}
function clOnToggle(cb) {
    const row = cb.closest('.checklist-item'); if (!row) return;
    const val = cb.checked;
    if (val && row.dataset.id && isEntityLocked(row.dataset.id)) { showToast(_t('lock_point'), 'warning'); cb.checked = false; return; }
    row.classList.toggle('is-done', val);
    clAnimTick(row, val);
    const info = clRowInfo(row);
    const delay = clMotion() >= 1 ? CL_SETTLE_MS : 0;
    if (info) {
        /* Daten sofort, Neuzeichnen verzögert (dann gleitet der Punkt in „Erledigt") */
        updateGlobalCl(info.ptype, info.pid, info.idx, 'done', val, { render: false, toast: false });
        clRefreshOf(row);
        if (val && appData.settings.globalHideCompleted) {
            /* „Erledigte ausblenden": Punkt klappt nach dem Haken weich zu statt zu verschwinden */
            clearTimeout(_clRenderTimer);
            setTimeout(() => { if (row.isConnected) clCollapse(row, () => clRerender(0)); else clRerender(0); }, delay);
        } else clRerender(delay);
    } else {
        clRefreshOf(row);
        const list = row.closest('.cl-list');
        setTimeout(() => {
            if (!row.isConnected) return;
            const cbNow = row.querySelector('.cl-done'); const v = !!(cbNow && cbNow.checked);
            if (row.classList.contains('cl-settled') === v) return;
            if (list && clMotion() >= 2 && typeof PM !== 'undefined') PM.flipChildren(list, () => row.classList.toggle('cl-settled', v));
            else row.classList.toggle('cl-settled', v);
        }, delay);
    }
}

/* ---------- Titel, Termine, Zuständig (Ansicht speichert sofort) ---------- */
function clCommitTitle(input) {
    const row = input.closest('.checklist-item'); const info = clRowInfo(row); if (!info) return;
    const val = input.value;
    if (info.item.title === val) return;
    info.item.title = val;
    logActivity('fa-pen', t('act_cp_edited').replace('{k}', info.ptype === 'stack' ? t('act_ms') : t('act_cp')).replace('{n}', val || ''));
    saveToLocal(true);
}
function clSyncChips(row) {
    const d = row.querySelector('.cl-start-date'), tm = row.querySelector('.cl-start-time'), du = row.querySelector('.cl-dur-hours');
    const dChip = row.querySelector('.clr-date'), tChip = row.querySelector('.clr-time'), uChip = row.querySelector('.clr-dur');
    if (d && !d.value && tm) tm.value = '';
    if (dChip) {
        dChip.classList.toggle('has-val', !!(d && d.value));
        dChip.classList.remove('is-overdue', 'is-today');
        const st = clDateState(d ? d.value : '', row.classList.contains('is-done')); if (st) dChip.classList.add(st);
    }
    if (tChip) { tChip.classList.toggle('cl-hidden', !(d && d.value)); tChip.classList.toggle('has-val', !!(tm && tm.value)); }
    if (uChip) uChip.classList.toggle('has-val', !!(du && du.value !== ''));
}
function clOnSchedule(input) {
    const row = input.closest('.checklist-item'); if (!row) return;
    clSyncChips(row);
    const info = clRowInfo(row);
    if (info) {
        const dateVal = (row.querySelector('.cl-start-date') || {}).value || '';
        const timeVal = (row.querySelector('.cl-start-time') || {}).value || '';
        const durHours = parseFloat((row.querySelector('.cl-dur-hours') || {}).value || '0') || 0;
        const sched = computeChecklistSchedule(dateVal, timeVal, Math.round(durHours * 60));
        Object.assign(info.item, { startDate: sched.startDate, dueDate: sched.dueDate, duration: sched.duration, allDay: sched.allDay });
        checkWorkdayWarning(sched.dueDate, 'Checklistenpunkt');
        logActivity('fa-pen', t('act_cp_edited').replace('{k}', info.ptype === 'stack' ? t('act_ms') : t('act_cp')).replace('{n}', info.item.title || ''));
        saveToLocal(true);
    } else {
        if (typeof clSumDuration === 'function') clSumDuration();
    }
}
/* Chip „+ Datum" / „+ Uhrzeit": Feld zeigen und Kalender öffnen */
function clOpenChip(btn) {
    const chip = btn.closest('.clr-chip'); if (!chip) return;
    const inp = chip.querySelector('input'); if (!inp) return;
    chip.classList.add('is-editing');
    try { inp.focus(); } catch (e) {}
    try { if (inp.showPicker) inp.showPicker(); } catch (e) {}
    clRun(chip, { scale: [0.96, 1] }, { spring: clS('snap') });
}

/* ---------- Schnellerfassung ---------- */
function clQuickAdd(input) {
    const title = (input.value || '').trim(); if (!title) return;
    const ptype = input.dataset.parentType, pid = input.dataset.parentId;
    if (ptype && pid) {
        const parent = clEnt(ptype, pid); if (!parent) return;
        if (!Array.isArray(parent.checklist)) parent.checklist = [];
        parent.checklist.push({ id: generateId(), done: false, title, dueDate: '', assigneeId: '', predecessors: [] });
        logActivity('fa-plus', t('act_cp_added').replace('{k}', ptype === 'stack' ? t('act_ms') : t('act_cp')).replace('{n}', parent.name || parent.projectName || ''));
        saveToLocal(true);
        input.value = '';
        clRerender(0);
        /* Fokus bleibt in der Schnellerfassung derselben Liste */
        const again = document.querySelector(`.cl-quick[data-parent-id="${pid}"]`);
        if (again) { try { again.focus(); } catch (e) {} }
        return;
    }
    const cont = document.getElementById(input.dataset.target); if (!cont) return;
    const kind = input.dataset.kind || 'task';
    const row = clModalRowEl({ id: generateId(), title, done: false }, kind);
    cont.appendChild(row);
    input.value = '';
    clRun(row, { opacity: [0, 1], y: [-6, 0] }, { spring: clS('base') });
    if (typeof clSumDuration === 'function') clSumDuration();
    clRefresh(cont);
}

/* Sofort-Zeile: Sobald in «Punkt hinzufügen» getippt wird, entsteht der Punkt als richtige Zeile und
   der Cursor wandert mit dem Text hinein. So sind Datum, Uhrzeit, Stunden und Zuständig schon
   während des Schreibens bedienbar – Enter ist nicht mehr nötig (springt aber weiterhin zur
   nächsten Schnellerfassung). Bleibt der Titel leer und ist nichts eingetragen, verschwindet
   die Zeile beim Verlassen wieder. */
const _clDrafts = new Set();
function clFocusTitle(inp) {
    if (!inp) return;
    try { inp.focus({ preventScroll: true }); const n = inp.value.length; inp.setSelectionRange(n, n); } catch (e) {}
}
function clQuickDraft(input) {
    const text = input.value || ''; if (!text.trim()) return;
    const ptype = input.dataset.parentType, pid = input.dataset.parentId;
    const id = generateId();
    if (ptype && pid) {
        const parent = clEnt(ptype, pid); if (!parent) return;
        if (!Array.isArray(parent.checklist)) parent.checklist = [];
        parent.checklist.push({ id, done: false, title: text, dueDate: '', assigneeId: '', predecessors: [] });
        logActivity('fa-plus', t('act_cp_added').replace('{k}', ptype === 'stack' ? t('act_ms') : t('act_cp')).replace('{n}', parent.name || parent.projectName || ''));
        saveToLocal(true);
        input.value = '';
        _clDrafts.add(id);
        clRerender(0);
        const row = document.querySelector(`.checklist-item[data-id="${id}"]`);
        clFocusTitle(row && row.querySelector('.cl-title'));
        return;
    }
    const cont = document.getElementById(input.dataset.target); if (!cont) return;
    const row = clModalRowEl({ id, title: text, done: false }, input.dataset.kind || 'task');
    row.dataset.draft = '1';
    cont.appendChild(row);
    input.value = '';
    clRun(row, { opacity: [0, 1], y: [-6, 0] }, { spring: clS('base') });
    clRefresh(cont);
    clFocusTitle(row.querySelector('.cl-title'));
}
/* Leere Sofort-Zeile ohne weitere Angaben beim Verlassen entfernen */
function clDropEmptyDraft(row) {
    if (!row || !row.isConnected) return;
    if (row.contains(document.activeElement)) return;   /* Fokus ist nur in ein anderes Feld der Zeile gewandert */
    const title = ((row.querySelector('.cl-title') || {}).value || '').trim();
    const info = clRowInfo(row);
    const isDraft = row.dataset.draft === '1' || (info && _clDrafts.has(info.item.id));
    if (!isDraft) return;
    if (title) { delete row.dataset.draft; if (info) _clDrafts.delete(info.item.id); return; }
    const filled = ['.cl-start-date', '.cl-dur-hours'].some(sel => ((row.querySelector(sel) || {}).value || '') !== '') || ((row.querySelector('.cl-assignee') || {}).value || '') !== '';
    if (filled) return;
    if (info) { _clDrafts.delete(info.item.id); info.parent.checklist.splice(info.idx, 1); saveToLocal(true); clRerender(0); return; }
    const cont = row.parentNode; row.remove(); if (typeof clSumDuration === 'function') clSumDuration(); clRefresh(cont);
}
document.addEventListener('input', e => {
    const el = e.target;
    if (el.classList && el.classList.contains('cl-quick') && !e.isComposing && (el.value || '').trim()) clQuickDraft(el);
});
document.addEventListener('compositionend', e => {
    const el = e.target;
    if (el.classList && el.classList.contains('cl-quick') && (el.value || '').trim()) clQuickDraft(el);
});

/* ---------- Löschen: zuklappen, Rückgängig ---------- */
let _clModalDel = null;
function clCollapse(row, done) {
    if (clMotion() < 1) { done(); return; }
    const h = row.offsetHeight;
    row.style.overflow = 'hidden';
    const a = row.animate([{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0, marginTop: '0px', marginBottom: '0px' }], { duration: 200, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' });
    a.onfinish = done;
}
function clDelete(row) {
    if (!row) return;
    const info = clRowInfo(row);
    if (info) { clCollapse(row, () => deleteGlobalCl(info.ptype, info.pid, info.idx)); return; }
    const cont = row.parentNode; const next = row.nextElementSibling;
    clCollapse(row, () => {
        row.getAnimations().forEach(a => a.cancel()); row.style.overflow = '';
        row.remove();
        if (typeof clSumDuration === 'function') clSumDuration();
        clRefresh(cont);
        _clModalDel = { row, cont, next };
        const title = (row.querySelector('.cl-title') || {}).value || _t('unnamed');
        _rawToast(`${escapeHtml(_tf('cl_deleted_named', { n: title }))} <button type="button" class="secondary toast-undo" onclick="clModalUndo(this)">${_t('undo')}</button>`, 'success');
    });
}
function clModalUndo(btn) {
    const d = _clModalDel; _clModalDel = null;
    const tst = btn && btn.closest('.toast'); if (tst) tst.remove();
    if (!d || !d.cont || !d.cont.isConnected) return;
    d.cont.insertBefore(d.row, d.next && d.next.parentNode === d.cont ? d.next : null);
    clRun(d.row, { opacity: [0, 1], scale: [0.98, 1] }, { spring: clS('base') });
    if (typeof clSumDuration === 'function') clSumDuration();
    clRefresh(d.cont);
    _rawToast(_t('cl_restored'));
}

/* ---------- Aufgabe/Stack abschliessen aus dem Vorschlag ---------- */
function clCompleteParent(btn) {
    const ptype = btn.dataset.ptype;
    if (btn.dataset.live === '1') {
        if (ptype === 'stack') setStackStatus(btn.dataset.pid, 'completed'); else setTaskState(btn.dataset.pid, 'complete');
        return;
    }
    /* Im Dialog: erst speichern (sonst gingen die Haken verloren), dann abschliessen */
    if (ptype === 'stack') {
        const idBefore = (document.getElementById('s_id') || {}).value;
        try { saveStack(); } catch (e) {}
        if (document.getElementById('stackModal').classList.contains('active')) return;
        const st = idBefore ? (appData.projectStacks || []).find(x => x.id === idBefore) : (appData.projectStacks || [])[appData.projectStacks.length - 1];
        if (st) setStackStatus(st.id, 'completed');
    } else {
        const idBefore = (document.getElementById('taskId') || {}).value;
        try { saveTask(); } catch (e) {}
        if (document.getElementById('taskModal').classList.contains('active')) return;
        const tk = idBefore ? (appData.tasks || []).find(x => x.id === idBefore) : (appData.tasks || [])[appData.tasks.length - 1];
        if (tk) setTaskState(tk.id, 'complete');
    }
}

/* ---------- Ereignisse (eine Stelle für alle Listen) ---------- */
document.addEventListener('change', e => {
    const el = e.target; if (!el.closest) return;
    if (!el.closest('.checklist-item.clr')) return;
    if (el.classList.contains('cl-done')) clOnToggle(el);
    else if (el.classList.contains('cl-start-date') || el.classList.contains('cl-start-time') || el.classList.contains('cl-dur-hours')) clOnSchedule(el);
});
document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-cl-act]'); if (!b) return;
    const act = b.dataset.clAct;
    if (act === 'complete-parent') { clCompleteParent(b); return; }
    const row = b.closest('.checklist-item'); if (!row) return;
    if (act === 'date' || act === 'time') clOpenChip(b);
    else if (act === 'del') clDelete(row);
    else if (act === 'dep') openDependencyModalForCl(b);
    else if (act === 'book') {
        const info = clRowInfo(row);
        if (info) clQuickBook(info.pid, row.dataset.id); else clBookFromModal(b);
    }
});
document.addEventListener('focusout', e => {
    const el = e.target; if (!el.closest || !el.closest('.checklist-item.clr')) return;
    if (el.classList.contains('cl-title')) clCommitTitle(el);
    { const row = el.closest('.checklist-item.clr'); setTimeout(() => clDropEmptyDraft(row), 0); }
    if (el.classList.contains('cl-start-date') || el.classList.contains('cl-start-time')) {
        const chip = el.closest('.clr-chip'); if (chip && !el.value) chip.classList.remove('is-editing');
    }
});
document.addEventListener('keydown', e => {
    const el = e.target; if (!el.classList) return;
    if (el.classList.contains('cl-quick') && e.key === 'Enter') { e.preventDefault(); clQuickAdd(el); return; }
    if (el.classList.contains('cl-title') && e.key === 'Enter' && el.closest('.checklist-item.clr')) {
        e.preventDefault();
        /* Enter springt zur Schnellerfassung der Liste – schnelles Weiterschreiben */
        const list = el.closest('.cl-list'); el.blur();
        let q = null;
        if (list) { let n = list.nextElementSibling; while (n && !q) { q = n.classList && n.classList.contains('clr-quick-wrap') ? n.querySelector('.cl-quick') : (n.querySelector ? n.querySelector('.cl-quick') : null); n = n.nextElementSibling; } }
        if (q) try { q.focus(); } catch (er) {}
    }
});

/* ---------- Handy: Wischen rechts = erledigt, links = löschen ---------- */
(function () {
    let sw = null;
    const NO = 'button, .clr-check, .cl-assignee-menu, input[type="date"], input[type="time"], input[type="number"], .cl-deps-display';
    document.addEventListener('touchstart', e => {
        const fg = e.target.closest && e.target.closest('.checklist-item.clr .clr-fg');
        if (!fg || e.touches.length > 1 || e.target.closest(NO)) { sw = null; return; }
        const t0 = e.touches[0];
        sw = { fg, row: fg.closest('.checklist-item'), x: t0.clientX, y: t0.clientY, dx: 0, on: false };
    }, { passive: true });
    document.addEventListener('touchmove', e => {
        if (!sw) return;
        if (document.body.classList.contains('cl-dragging')) { reset(sw, false); sw = null; return; }
        const t0 = e.touches[0]; const dx = t0.clientX - sw.x, dy = t0.clientY - sw.y;
        if (!sw.on) {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
            if (Math.abs(dx) < 14) return;
            sw.on = true; sw.row.classList.add('is-swiping');
            if (document.activeElement && sw.row.contains(document.activeElement)) try { document.activeElement.blur(); } catch (er) {}
        }
        if (e.cancelable) e.preventDefault();
        const w = sw.fg.offsetWidth || 300;
        sw.dx = Math.max(-w, Math.min(w, dx));
        sw.fg.style.transform = `translateX(${sw.dx}px)`;
        sw.row.classList.toggle('sw-right', sw.dx > 0);
        sw.row.classList.toggle('sw-left', sw.dx < 0);
        const armed = Math.abs(sw.dx) > w * 0.35;
        if (armed && !sw.row.classList.contains('sw-armed') && navigator.vibrate) try { navigator.vibrate(8); } catch (er) {}
        sw.row.classList.toggle('sw-armed', armed);
    }, { passive: false });
    function reset(s, animate) {
        const from = s.dx;
        s.fg.style.transform = '';
        if (animate && from) clRun(s.fg, { x: [from, 0] }, { spring: clS('base') });
        setTimeout(() => s.row.classList.remove('is-swiping', 'sw-right', 'sw-left', 'sw-armed'), animate ? 380 : 0);
    }
    function end() {
        if (!sw) return; const s = sw; sw = null;
        if (!s.on) return;
        const w = s.fg.offsetWidth || 300;
        if (s.dx > w * 0.35) {
            reset(s, true);
            const cb = s.row.querySelector('.cl-done');
            if (cb) { cb.checked = !cb.checked; cb.dispatchEvent(new Event('change', { bubbles: true })); }
        } else if (s.dx < -w * 0.35) {
            const a = s.fg.animate([{ transform: `translateX(${s.dx}px)` }, { transform: `translateX(${-w - 20}px)` }], { duration: 160, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
            a.onfinish = () => { clDelete(s.row); };
        } else reset(s, true);
    }
    document.addEventListener('touchend', end);
    document.addEventListener('touchcancel', () => { if (sw) { reset(sw, true); sw = null; } });
})();

/* ---------- Jede neu eingefügte Zeile/Liste vorbereiten ---------- */
(function () {
    const pending = new Set(); let queued = false;
    const flush = () => { queued = false; pending.forEach(l => { try { clRefresh(l); } catch (e) {} }); pending.clear(); };
    const add = l => { if (l) { pending.add(l); if (!queued) { queued = true; requestAnimationFrame(flush); } } };
    const start = () => {
        new MutationObserver(list => {
            list.forEach(r => {
                const tgt = r.target;
                if (tgt.nodeType === 1 && tgt.classList.contains('cl-list')) add(tgt);
                r.addedNodes.forEach(n => {
                    if (n.nodeType !== 1) return;
                    const rows = n.classList.contains('checklist-item') ? [n] : (n.querySelectorAll ? n.querySelectorAll('.checklist-item') : []);
                    rows.forEach(row => {
                        if (row.classList.contains('cl-drag-ghost') || !row.querySelector(':scope > .clr-box')) return;
                        const par = row.parentNode;
                        if (!par || par === document.body || !(par.classList.contains('cl-list') || /_checklist_container$/.test(par.id || ''))) return;
                        if (!row.classList.contains('clr')) {
                            row.classList.add('clr');
                            const cb = row.querySelector('.cl-done');
                            if (cb && cb.checked) row.classList.add('is-done', 'cl-settled');
                        }
                        add(par);
                    });
                    if (n.classList.contains('cl-list')) add(n);
                    else if (n.querySelectorAll) n.querySelectorAll('.cl-list').forEach(add);
                });
            });
        }).observe(document.body, { childList: true, subtree: true });
        document.querySelectorAll('.cl-list').forEach(add);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
