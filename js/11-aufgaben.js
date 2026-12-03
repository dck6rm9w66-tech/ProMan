/* ProMan · Aufgaben: Dialog, Status, Checklisten im Dialog, Zusammenführen, Aktivitätsverlauf */

/* Wischen-zum-Löschen wurde entfernt: Die rote Fläche dahinter ragte unter dem Punkt hervor
   (Fehldarstellung), das Löschen per Geste war versteckt und löste leicht versehentlich aus.
   Mobil öffnet jetzt „⋮" die Details des Punktes – dort steht ein klar beschrifteter
   Knopf „Löschen"; in Wissen/Checklisten lässt sich das Löschen per „Rückgängig" zurücknehmen. */

function handleModalClCheckbox(cb) {
    if(cb.checked) {
        const item = cb.closest('.checklist-item');
        const id = item.getAttribute('data-id');
        if(id && isEntityLocked(id)) {
            showToast(_t('lock_point'), "warning");
            cb.checked = false;
        }
    }
}

// --- 4. PROGREss & RATING HELPERS ---
function isTaskDone(task) { return task.status === 'done'; }

/* ============================================================
   STATUS „PAUSIERT"
   Pausieren ist ein eigener, fester Status (id 'paused') und bildet im Kanban-Board die
   Spalte ganz links – wie „Abgeschlossen" (id 'done') ganz rechts. task.isPaused bleibt als
   abgeleiteter Wert erhalten (Filter, Workflows, Icons) und folgt immer dem Status.
   ============================================================ */
function statusTitle(s) {
    if (!s) return '-';
    if (s.id === 'done') return t('col_completed');
    if (s.id === PAUSED_STATUS_ID) return _t('status_paused');
    return s.title;
}
/* Erster „Arbeits"-Status (nicht Pausiert, nicht Abgeschlossen) – Ziel für neue/wieder geöffnete Aufgaben */
function firstWorkStatus() {
    const s = (appData.statuses || []).find(x => x.id !== PAUSED_STATUS_ID && x.id !== 'done');
    return s ? s.id : ((appData.statuses || [])[0] || {}).id || 'done';
}
/* Feste Reihenfolge: Pausiert zuerst, Abgeschlossen zuletzt */
function ensureFixedStatuses() {
    let list = Array.isArray(appData.statuses) ? appData.statuses.slice() : [];
    let p = list.find(s => s.id === PAUSED_STATUS_ID);
    const d = list.find(s => s.id === 'done');
    list = list.filter(s => s.id !== PAUSED_STATUS_ID && s.id !== 'done');
    if (!p) p = { id: PAUSED_STATUS_ID, title: _t('status_paused'), color: '#8A939E' };
    const next = [p, ...list, ...(d ? [d] : [])];
    const changed = next.length !== (appData.statuses || []).length || next.some((s, i) => s !== appData.statuses[i]);
    if (changed) appData.statuses = next;
    return changed;
}
/* Altbestand: per Icon pausierte Aufgaben wandern in den Status „Pausiert" (vorheriger Status gemerkt) */
function migratePausedTasks() {
    (appData.tasks || []).forEach(tk => {
        if (tk.isPaused && tk.status !== 'done' && tk.status !== PAUSED_STATUS_ID) { tk.prePauseStatus = tk.status; tk.status = PAUSED_STATUS_ID; }
        tk.isPaused = tk.status === PAUSED_STATUS_ID;
    });
}
/* Einheitliche Aktions-Icons „Zeit buchen" + „Abschliessen" (bzw. „Wieder öffnen")
   für Liste, Notizen, Checklisten, Milestones, Stakeholder und Buckets.
   Zeit lässt sich nur auf Aufgaben buchen – Stacks bekommen daher nur „Abschliessen". */
function wkActsHtml(type, id, small = false) {
    const cls = `secondary icon-btn wk-act${small ? ' wk-act-sm' : ''}`;
    if (type === 'task') {
        const tk = (appData.tasks || []).find(x => x.id === id); if (!tk) return '';
        const done = isTaskDone(tk);
        return `<span class="wk-acts" onclick="event.stopPropagation()">`
            + `<button class="${cls} wk-booktime" data-ui-min="medium" onclick="event.stopPropagation(); quickTrackTime('${id}')" title="${t('today_book_time')}" aria-label="${t('today_book_time')}"><i class="fas fa-stopwatch"></i></button>`
            + (done
                ? `<button class="${cls}" onclick="event.stopPropagation(); setTaskState('${id}', 'reopen')" title="${t('btn_reopen')}" aria-label="${t('btn_reopen')}"><i class="fas fa-rotate-left"></i></button>`
                : `<button class="${cls} wk-act-done" onclick="event.stopPropagation(); setTaskState('${id}', 'complete')" title="${t('btn_complete')}" aria-label="${t('btn_complete')}"><i class="fas fa-check"></i></button>`)
            + `</span>`;
    }
    const st = (appData.projectStacks || []).find(x => x.id === id); if (!st) return '';
    const done = st.status === 'completed';
    return `<span class="wk-acts" onclick="event.stopPropagation()">`
        + (done
            ? `<button class="${cls}" onclick="event.stopPropagation(); setStackStatus('${id}', 'active')" title="${t('btn_reopen')}" aria-label="${t('btn_reopen')}"><i class="fas fa-rotate-left"></i></button>`
            : `<button class="${cls} wk-act-done" onclick="event.stopPropagation(); setStackStatus('${id}', 'completed')" title="${t('btn_complete')}" aria-label="${t('btn_complete')}"><i class="fas fa-check"></i></button>`)
        + `</span>`;
}

/* „Zeit buchen" an einzelnen Checklistenpunkten: bucht auf die Aufgabe und trägt den Namen
   des Punktes automatisch als Notiz ein. (Milestones gehören zu Stacks – darauf lässt sich
   keine Zeit buchen, deshalb gibt es den Knopf nur bei Punkten von Aufgaben.) */
function clBookBtnHtml(taskId, cpId, extraCls = '') {
    return `<button class="secondary icon-btn cl-book wk-booktime ${extraCls}" data-ui-min="medium" onclick="event.stopPropagation(); clQuickBook('${taskId}','${cpId}')" title="${t('today_book_time')}" aria-label="${t('today_book_time')}"><i class="fas fa-stopwatch"></i></button>`;
}
function clQuickBook(taskId, cpId) {
    const tk = (appData.tasks || []).find(x => x.id === taskId); if (!tk) return;
    const cp = (tk.checklist || []).find(c => c.id === cpId);
    quickTrackTime(taskId, cp ? (cp.title || '') : '');
}
/* Im Aufgaben-Dialog: erst speichern (sonst gingen Änderungen verloren), dann buchen */
function clBookFromModal(btn) {
    const row = btn.closest('.checklist-item'); if (!row) return;
    const title = ((row.querySelector('.cl-title') || {}).value || '').trim();
    const idEl = document.getElementById('taskId'); const taskId = idEl ? idEl.value : '';
    if (!taskId || !(appData.tasks || []).some(x => x.id === taskId)) { showToast(_t('cl_book_save_first'), 'warning'); return; }
    try { saveTask(); } catch (e) {}
    const modal = document.getElementById('taskModal'); if (modal && modal.classList.contains('active')) return;   /* Speichern fehlgeschlagen */
    quickTrackTime(taskId, title);
}

/* Nach jedem Statuswechsel aufrufen: hält isPaused synchron und löst die Pause-Workflows aus */
function syncTaskPause(task, oldStatus, fireWorkflows = true) {
    if (!task) return;
    const nowP = task.status === PAUSED_STATUS_ID, wasP = oldStatus === PAUSED_STATUS_ID;
    task.isPaused = nowP;
    if (nowP && !wasP) {
        if (oldStatus && oldStatus !== 'done') task.prePauseStatus = oldStatus;
        if (fireWorkflows) triggerWorkflows('task_paused', { task });
    }
    if (!nowP && wasP && fireWorkflows) triggerWorkflows('task_resumed', { task });
}

function setTaskState(id, action) {
    if(action !== 'reopen' && isEntityLocked(id)) { showToast(_t('lock_task'), "warning"); return; }
    const task = appData.tasks.find(t => t.id === id); if(!task) return;
    let oldStatus = task.status;

    if(action === 'pause' && task.status !== PAUSED_STATUS_ID && !isTaskDone(task)) { task.status = PAUSED_STATUS_ID; }
    if(action === 'resume' && task.status === PAUSED_STATUS_ID) {
        const back = task.prePauseStatus && appData.statuses.some(s => s.id === task.prePauseStatus) && task.prePauseStatus !== 'done' ? task.prePauseStatus : firstWorkStatus();
        task.status = back;
    }
    if(action === 'complete') {
        task.status = 'done'; task.isPaused = false;
        if(!task.completedAt) task.completedAt = Date.now();
        triggerWorkflows('task_completed', { task }); showToast(t('toast_saved')); openRatingModal('task', id);
    }
    if(action === 'reopen') { task.status = firstWorkStatus(); delete task.completedAt; }
    syncTaskPause(task, oldStatus);
    if(oldStatus !== task.status) { triggerWorkflows('task_status_changed', { task, oldStatus, newStatus: task.status }); }
    { const _actMap = { complete: ['fa-check', t('act_task_done')], reopen: ['fa-rotate-left', t('act_task_reopened')], pause: ['fa-pause', t('act_task_paused')], resume: ['fa-play', t('act_task_resumed')] };
      if(_actMap[action]) logActivity(_actMap[action][0], _actMap[action][1].replace('{n}', task.projectName || '')); }

    saveToLocal();
    if(document.getElementById('taskModal').classList.contains('active')) { openModal(id); }
    renderView(); 
}

function getTaskProgress(task) {
    if(isTaskDone(task)) return 100;
    const cTotal = task.checklist && task.checklist.length > 0 ? task.checklist.length : 1;
    const cDone = task.checklist ? task.checklist.filter(c => c.done).length : 0;
    return Math.round((cDone/cTotal)*100);
}

function generateProgressBarHTML(percent, issecondary = false) {
    /* Inline-Stile, damit der Balken unabhaengig von einer evtl. veralteten Stylesheet-Version
       sichtbar ist. Fortschritt wird gruen dargestellt; bewusst OHNE color-mix,
       da nicht jede Browser-Version das unterstuetzt und der Balken sonst unsichtbar bleibt. */
    const pct = Math.max(0, Math.min(100, Math.round(parseFloat(percent) || 0)));
    /* Nicht „secondary" verwenden: Die globale Button-Klasse .secondary setzt per !important einen weissen Hintergrund. */
    const cssClass = issecondary ? 'pb-fill pb-fill-alt' : 'pb-fill';
    const fillOpacity = '1';
    return `<div class="pb-container" style="width:100%; height:6px; background:var(--border-color); border-radius:4px; overflow:hidden; display:block;">`
         + `<div class="${cssClass}" style="width:${pct}%; height:100%; background:var(--success); opacity:${fillOpacity}; border-radius:4px; display:block;"></div></div>`;
}

function getStackProgress(stackId) {
    const stack = appData.projectStacks.find(s => s.id === stackId); const tasks = appData.tasks.filter(t_obj => t_obj.projectStackId === stackId);
    const mTotal = stack.checklist ? stack.checklist.length : 0; const mDone = stack.checklist ? stack.checklist.filter(c => c.done).length : 0;
    const mPct = mTotal === 0 ? 0 : Math.round((mDone / mTotal) * 100);
    let tProgressSum = 0; tasks.forEach(t_obj => tProgressSum += getTaskProgress(t_obj));
    const tPct = tasks.length === 0 ? 0 : Math.round(tProgressSum / tasks.length);
    return { mPct, tPct, tasksCount: tasks.length };
}

/* --- BUDGET-VERRECHNUNG ---
   Stundensatz-Kaskade: Checkpunkt-Satz > Aufgaben-Satz > Stack-Satz (Standard) > 0.
   Verbrauchtes Budget einer Aufgabe: Summe (Checkpunkt-Dauer in Std × wirksamer Satz) über alle Checkpunkte;
   hat die Aufgabe keine Checkliste, wird stattdessen der bisherige Aufwand (spentTime) × wirksamer Satz verwendet.
   Verbrauchtes Budget eines Stacks: Summe der verbrauchten Budgets aller zugehörigen Aufgaben. */
/* Stundensatz einer Person (aus Einstellungen → Team & Profil). */
/* Arbeitszeiten (Tagesansicht) aus den Einstellungen */
function getWorkDayStart() { return (appData.settings && appData.settings.workDayStart) ? appData.settings.workDayStart : '08:00'; }
function getWorkDayEnd()   { return (appData.settings && appData.settings.workDayEnd)   ? appData.settings.workDayEnd   : '17:00'; }
function _hhmmToMin(s) { const p = String(s || '').split(':'); return ((parseInt(p[0], 10) || 0) * 60) + (parseInt(p[1], 10) || 0); }

/*
 * Ermittelt Start/Ende eines Checklistenpunkts bzw. Milestones.
 * - Mit Uhrzeit: Start wie eingegeben, Ende = Start + Dauer.
 * - Ohne Uhrzeit: ganztägiger Termin auf Basis der Arbeitszeiten aus den Einstellungen
 *   (früher wurde hier fest 09:00 gesetzt). Ohne Dauer läuft er von Arbeitsbeginn bis Arbeitsende.
 */
/* Liest die Checkliste (Checkpunkte bzw. Milestones) aus dem Aufgaben- oder Stack-Dialog –
   gemeinsam für das Speichern von Aufgaben und Stacks (vorher doppelt). */
function readChecklistFromModal(containerSel) {
    const clItems = document.querySelectorAll(containerSel + ' .checklist-item');
    return Array.from(clItems).map((item, index) => {
        const sDateVal = item.querySelector('.cl-start-date')?.value || ''; const sTimeVal = item.querySelector('.cl-start-time')?.value || '';
        const durHours = parseFloat(item.querySelector('.cl-dur-hours')?.value || '0') || 0;
        const durationMin = Math.round(durHours * 60);
        /* Ohne Uhrzeit -> ganztaegig gemaess Arbeitszeiten aus den Einstellungen */
        const _sched = computeChecklistSchedule(sDateVal, sTimeVal, durationMin);
        const finalStart = _sched.startDate;
        const finalDue = _sched.dueDate;
        const _finalDuration = _sched.duration;
        const _isAllDay = _sched.allDay;
        
        let cId = item.getAttribute('data-id');
        if(!cId) cId = generateId();
        const cPreds = tempPredecessors[cId] || [];
        return { id: cId, done: item.querySelector('.cl-done')?.checked || false, title: item.querySelector('.cl-title')?.value || '', assigneeId: item.querySelector('.cl-assignee')?.value || '', startDate: finalStart, duration: _finalDuration, allDay: _isAllDay, dueDate: finalDue, predecessors: cPreds };
    });
}

function computeChecklistSchedule(sDateVal, sTimeVal, durationMin) {
    if (!sDateVal) return { startDate: '', dueDate: '', duration: durationMin || 0, allDay: false };

    const pad = n => String(n).padStart(2, '0');
    const isAllDay = !sTimeVal;
    const startTime = sTimeVal || getWorkDayStart();

    let dur = parseInt(durationMin, 10) || 0;
    if (isAllDay && dur <= 0) {
        /* Ganztägig: von Arbeitsbeginn bis Arbeitsende laut Einstellungen */
        dur = Math.max(0, _hhmmToMin(getWorkDayEnd()) - _hhmmToMin(getWorkDayStart()));
    }

    const base = new Date(sDateVal + 'T' + startTime);
    if (isNaN(base.getTime())) return { startDate: sDateVal, dueDate: '', duration: dur, allDay: isAllDay };

    const end = new Date(base.getTime() + dur * 60000);
    const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    return { startDate: sDateVal + 'T' + startTime, dueDate: fmt(end), duration: dur, allDay: isAllDay };
}

// --- 6. RATING LOGIC ---
function checkTaskCompletion(taskId, newStatusId) {
    if(!appData.statuses.length) return; const lastStatusId = appData.statuses[appData.statuses.length-1].id;
    const task = appData.tasks.find(t_obj => t_obj.id === taskId); const oldStatus = task ? task.status : null;
    if(newStatusId === lastStatusId && oldStatus !== lastStatusId) { setTimeout(() => { openRatingModal('task', taskId); }, 500); }
}

// --- 7. MERGE MODAL LOGIC ---
function openMergeModal(id1, id2) {
    document.getElementById('mergeModal').classList.add('active'); document.getElementById('merge_t1').value = id1; document.getElementById('merge_t2').value = id2;
    document.getElementById('merge_existing_stack').innerHTML = `<option value="">${_t('choose_ph')}</option>` + appData.projectStacks.map(ps => `<option value="${ps.id}">${ps.name}</option>`).join('');
    document.getElementById('merge_new_stack').value = '';
}
function closeMergeModal() { document.getElementById('mergeModal').classList.remove('active'); }
function executeMerge() {
    const id1 = document.getElementById('merge_t1').value; const id2 = document.getElementById('merge_t2').value;
    const exId = document.getElementById('merge_existing_stack').value; const newName = document.getElementById('merge_new_stack').value.trim();
    let targetStackId = null;
    if(newName) {
        targetStackId = generateId(); appData.projectStacks.push({ id: targetStackId, name: newName, status: 'active', checklist: [], startDate: '', dueDate: '', notes: '', history: '', assigneeId: '', stakeholderId: '', bucket: '', predecessors: [] });
        if(activeFilters.stack.length > 0) activeFilters.stack.push(targetStackId); 
    } else if (exId) { targetStackId = exId; } else { showToast(_t('merge_choose_stack'), "error"); return; }
    const t1 = appData.tasks.find(t_obj => t_obj.id === id1); if(t1) t1.projectStackId = targetStackId;
    const t2 = appData.tasks.find(t_obj => t_obj.id === id2); if(t2) t2.projectStackId = targetStackId;
    saveToLocal(); closeMergeModal(); showToast(_t('merge_done'));
}

// --- 8. MODALS & CHECKLISTS LOGIC ---
function switchTaskTab(tabId, btn) {
    document.querySelectorAll('.modal-tab-btn').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.modal-tab-content').forEach(el => { el.style.display = 'none'; el.classList.remove('active'); });
    if(btn) btn.classList.add('active'); const target = document.getElementById(tabId);
    target.classList.add('active'); target.style.display = tabId === 'tab-general' ? 'block' : 'flex';
}


function addModalClDragHandlers(div) {
    /* Natives HTML5-Drag deaktiviert – Sortierung läuft über das zeigerbasierte
       Sortable (siehe IIFE am Dateiende). Nur der Griff .cl-drag startet das Ziehen. */
    div.classList.add('draggable-item');
    div.draggable = false;
}

function buildChecklistItemHTML(title, done, dueDate, assigneeId = '', id = '', startDate = '', duration = null, allDay = false) {
    let sd = '', stime = ''; if (startDate) { if (startDate.includes('T')) [sd, stime] = startDate.split('T'); else sd = startDate; }
    /* Ganztägig = keine Uhrzeit vom User gewählt → Feld leer lassen (intern steht der Arbeitsbeginn im startDate) */
    if (allDay) stime = '';
    /* Dauer in Minuten → Dezimalstunden (Standard 60 Min = 1 Stunde) */
    let durMin = (duration === null || duration === undefined || duration === '') ? 0 : parseInt(duration, 10);
    if (isNaN(durMin) || durMin < 0) durMin = 60;
    const durHours = Math.round((durMin / 60) * 100) / 100;   /* z. B. 1.5 */

    /* Schmale Avatar-Auswahl: Button zeigt aktuelles Kürzel/Bild, Popup listet alle Benutzer */
    const curUser = appData.users.find(u => u.id === assigneeId);
    const curAvatar = assigneeId && curUser ? getAvatarHtml(assigneeId, 'avatar-sm', '') : '<span class="cl-assignee-empty"><i class="fas fa-user"></i></span>';
    const userMenuItems = `<button type="button" class="cl-assignee-opt" data-uid="" onclick="clPickAssignee(this,'')"><span class="cl-assignee-empty"><i class="fas fa-user-slash"></i></span><span>—</span></button>`
        + appData.users.map(u => `<button type="button" class="cl-assignee-opt" data-uid="${u.id}" onclick="clPickAssignee(this,'${u.id}')">${getAvatarHtml(u.id, 'avatar-sm', '')}<span>${escapeHtml ? escapeHtml(u.name) : u.name}</span></button>`).join('');

    return `
    <div class="cl-swipe-container" tabindex="-1">
        <div class="cl-main-row">
            <i class="fas fa-grip-vertical cl-drag"></i>
            <input type="checkbox" class="cl-done" ${done ? 'checked' : ''} onchange="handleModalClCheckbox(this)" title="${_t('cl_done_title')}">
            <div style="display: flex; flex-direction: column; flex: 1; min-width: 0; justify-content: center;">
                <div style="display: flex; align-items: center; width: 100%;">
                    <input type="text" class="cl-title" value="${title}" placeholder="...">
                    <button type="button" class="secondary icon-btn cl-info-btn" onclick="this.closest('.checklist-item').classList.toggle('show-details')" title="${_t('cl_more_title')}" aria-label="${_t('cl_more_title')}"><i class="fas fa-ellipsis-vertical"></i></button>
                </div>
            </div>
        </div>
        <div class="cl-controls">
            <input type="hidden" class="cl-assignee" value="${assigneeId}">
            <div class="cl-assignee-pick" data-ui-min="medium">
                <button type="button" class="cl-assignee-btn" title="${_t('cl_assignee_title')}" onclick="event.stopPropagation(); this.parentNode.classList.toggle('open')">${curAvatar}</button>
                <div class="cl-assignee-menu">${userMenuItems}</div>
            </div>
            <span class="cl-datespan cl-startspan">
                <input type="date" class="cl-start-date" value="${sd}" title="${_t('cl_start_date')}" onchange="clStartChanged(this)">
                <input type="time" class="cl-start-time ${sd ? '' : 'cl-hidden'}" value="${stime}" title="${_t('cl_start_time')}" onchange="clStartChanged(this)">
            </span>
            <span class="cl-datespan cl-durspan" data-ui-min="medium"><span class="cl-datelbl">${_t('cl_time')}</span><input type="number" class="cl-dur-hours" value="${durHours}" min="0" max="999" step="0.25" title="${_t('cl_dur_title')}" onchange="clSumDuration()"><span class="cl-durunit">${_t('u_h')}</span></span>
            <button class="secondary icon-btn cl-dep-btn" data-ui-min="pro" style="padding:4px; font-size:11px; margin-left:4px; color:var(--text-muted);" onclick="openDependencyModalForCl(this)" title="${_t('cl_deps_title')}"><i class="fas fa-link"></i></button>
            <button class="secondary icon-btn cl-book wk-booktime" data-ui-min="medium" style="padding:4px; font-size:11px; margin-left:4px;" onclick="event.stopPropagation(); clBookFromModal(this)" title="${t('today_book_time')}" aria-label="${t('today_book_time')}"><i class="fas fa-stopwatch"></i></button>
            <button class="secondary icon-btn cl-delete-btn" style="color:var(--danger); margin-left:10px;" onclick="this.closest('.checklist-item').remove()" tabindex="-1" title="${_t('delete')}"><i class="fas fa-trash"></i><span class="cl-del-lbl">${_t('delete')}</span></button>
        </div>
    </div>
    <div class="cl-deps-display" data-ui-min="pro" style="padding: 0 35px 4px 35px; width: 100%; display: flex; flex-wrap: wrap; gap: 4px;"></div>`;
}

/* Summe der Checkpunkt-Zeiten (in Stunden) für die Anzeige des geschätzten Gesamtaufwands */
function clDurationTotalHours(containerId) {
    const cont = document.getElementById(containerId); if (!cont) return 0;
    let total = 0;
    cont.querySelectorAll('.checklist-item').forEach(item => {
        const hrs = parseFloat(item.querySelector('.cl-dur-hours')?.value || '0') || 0;
        total += hrs;
    });
    return total;
}

/* Zuständigen aus der Avatar-Auswahl übernehmen */
function clPickAssignee(btn, uid) {
    const row = btn.closest('.checklist-item'); if (!row) return;
    const hidden = row.querySelector('.cl-assignee'); if (hidden) hidden.value = uid || '';
    const showBtn = row.querySelector('.cl-assignee-btn');
    if (showBtn) showBtn.innerHTML = uid ? getAvatarHtml(uid, 'avatar-sm', '') : '<span class="cl-assignee-empty"><i class="fas fa-user"></i></span>';
    const pick = btn.closest('.cl-assignee-pick'); if (pick) pick.classList.remove('open');
}

/* Start-Datum-Picker öffnen (nativer Datepicker) */

/* Start-Datum/-Zeit geändert → Label aktualisieren, Zeitfeld einblenden sobald Datum da ist */
function clStartChanged(input) {
    const row = input.closest('.checklist-item'); if (!row) return;
    const d = row.querySelector('.cl-start-date'); const tm = row.querySelector('.cl-start-time');
    /* Zeitfeld erscheint erst, sobald ein Datum gesetzt ist (sonst ausgeblendet). */
    if (tm) tm.classList.toggle('cl-hidden', !(d && d.value));
    if (d && !d.value && tm) tm.value = '';
}

/* Aktualisiert das geschätzte-Aufwand-Feld (Summe der Checkpunkt-Zeiten) im gerade offenen Modal */
function clSumDuration() {
    /* Aufgaben-Modal */
    if (document.getElementById('taskModal') && document.getElementById('taskModal').classList.contains('active')) {
        const hrs = clDurationTotalHours('t_checklist_container');
        const el = document.getElementById('t_cl_duration_sum');
        if (el) el.textContent = ttNum(hrs);
    }
    /* Stack-Modal */
    if (document.getElementById('stackModal') && document.getElementById('stackModal').classList.contains('active')) {
        const hrs = clDurationTotalHours('s_checklist_container');
        const el = document.getElementById('s_cl_duration_sum');
        if (el) el.textContent = ttNum(hrs);
    }
}

// TASK MODAL
function populateTaskDropdowns() {
    document.getElementById('t_stakeholder').innerHTML = `<option value="" data-i18n="no_stakeholder">${t('no_stakeholder')}</option>` + appData.stakeholders.map(sh => `<option value="${sh.id}">${sh.name}</option>`).join('');
    document.getElementById('t_bucket').innerHTML = `<option value="" data-i18n="no_bucket">${t('no_bucket')}</option>` + appData.buckets.map(b => `<option value="${b}">${b}</option>`).join('');
    document.getElementById('t_status').innerHTML = appData.statuses.map(s => `<option value="${s.id}">${statusTitle(s)}</option>`).join('');
    document.getElementById('t_projectStack').innerHTML = `<option value="">-- ${t('no_project')} --</option>` + appData.projectStacks.map(ps => `<option value="${ps.id}">${ps.name}</option>`).join('');
    document.getElementById('t_assignee').innerHTML = `<option value="" data-i18n="nobody">${t('nobody')}</option>` + appData.users.map(u => `<option value="${u.id}">${u.name}</option>`).join('');
}
function toggleCustomRecurrence() { document.getElementById('custom_recurrence_div').style.display = (document.getElementById('t_recurrence').value === 'custom') ? 'flex' : 'none'; }

function renderTaskChecklistItem(container, title, done, dueDate='', assigneeId='', id='', startDate='', duration=null, allDay=false) {
    const div = document.createElement('div'); div.className = 'checklist-item'; 
    if(id) div.setAttribute('data-id', id);
    div.innerHTML = buildChecklistItemHTML(title, done, dueDate, assigneeId, id, startDate, duration, allDay); addModalClDragHandlers(div); container.appendChild(div);
}

function openTaskToCheckpoint(taskId, checkpointId) { openModal(taskId, checkpointId); }

function openModal(taskId = null, _scrollToCpId = null) {
    try { renderTaskActivityChart(taskId); } catch (e) {}
    populateTaskDropdowns(); document.getElementById('taskModal').classList.add('active'); switchTaskTab('tab-general', document.querySelector('#taskModal .modal-tab-btn')); 
    const container = document.getElementById('t_checklist_container'); container.innerHTML = '';
    document.getElementById('t_file_list').innerHTML = ''; document.getElementById('t_files').value = ''; document.getElementById('t_filepath').value = ''; currentTempFiles = [];
    ['t_projectStack','t_project','t_start_date','t_start_time','t_due_date','t_due_time','t_estTime','t_spentTime','t_notes','t_filepath', 't_assignee', 't_target_budget'].forEach(elId => { const el = document.getElementById(elId); if(el) el.value = ''; });
    document.getElementById('t_desc_rte').innerHTML = '';
    const baseFolderDisplay = appData.settings.attachmentFolder || 'C:\\ProMan_Dateien\\'; document.getElementById('t_base_folder_display').innerText = baseFolderDisplay;

    const actionsContainer = document.getElementById('task_header_actions'); let actionsHtml = '';

    if (taskId) {
        document.getElementById('modalTitle').innerText = t('task_edit');   /* wird unten durch den Aufgaben-Namen ersetzt */ { const _pr = document.getElementById('t_preset_row'); if(_pr) _pr.style.display='none'; } const t_obj = appData.tasks.find(x => x.id === taskId);
        document.getElementById('taskId').value = t_obj.id; document.getElementById('btnDeleteTask').style.display = 'block'; document.getElementById('dropdownShareTask').style.display = 'block';
        
        const isCompleted = isTaskDone(t_obj);
        if(!isCompleted) {
            actionsHtml += `<button class="secondary pm-complete-btn" onclick="setTaskState('${taskId}', 'complete')"><i class="fas fa-check"></i> <span>${t('btn_complete')}</span></button>`;
        } else { actionsHtml += `<button class="secondary pm-complete-btn is-reopen" onclick="setTaskState('${taskId}', 'reopen')"><i class="fas fa-rotate-left"></i> <span>${t('btn_reopen')}</span></button>`; }

        renderInteractiveRating('t_interactive_rating', t_obj.rating);

        let tStartDate = '', tStartTime = '';
        if(t_obj.startDate) { if(t_obj.startDate.includes('T')) [tStartDate, tStartTime] = t_obj.startDate.split('T'); else tStartDate = t_obj.startDate; }

        let tDueDate = '', tDueTime = '';
        if(t_obj.dueDate) { if(t_obj.dueDate.includes('T')) [tDueDate, tDueTime] = t_obj.dueDate.split('T'); else tDueDate = t_obj.dueDate; }

        document.getElementById('t_projectStack').value = t_obj.projectStackId || ''; document.getElementById('t_project').value = t_obj.projectName || ''; document.getElementById('modalTitle').innerText = t_obj.projectName || t('task_edit'); document.getElementById('t_stakeholder').value = t_obj.stakeholderId || ''; document.getElementById('t_bucket').value = t_obj.bucket || ''; document.getElementById('t_status').value = t_obj.status || (appData.statuses.length ? appData.statuses[0].id : ''); document.getElementById('t_priority').value = t_obj.priority || 'medium'; document.getElementById('t_assignee').value = t_obj.assigneeId || ''; document.getElementById('t_recurrence').value = t_obj.recurrence || 'none'; toggleCustomRecurrence();
        if(t_obj.recurrence === 'custom' && t_obj.customRecurrence) { document.getElementById('t_rec_num').value = t_obj.customRecurrence.num; document.getElementById('t_rec_type').value = t_obj.customRecurrence.type; }
        
        document.getElementById('t_start_date').value = tStartDate; document.getElementById('t_start_time').value = tStartTime;
        document.getElementById('t_due_date').value = tDueDate; document.getElementById('t_due_time').value = tDueTime;
        
        document.getElementById('t_estTime').value = (t_obj.estimatedTimeBase !== undefined ? t_obj.estimatedTimeBase : (t_obj.estimatedTime || '')); document.getElementById('t_spentTime').value = t_obj.spentTime || ''; document.getElementById('t_desc_rte').innerHTML = t_obj.description || ''; document.getElementById('t_notes').value = t_obj.notes || '';
        document.getElementById('t_target_budget').value = t_obj.targetBudget || ''; { const _tl = document.getElementById('t_currency_label'); if(_tl) _tl.textContent = getGlobalCurrency(); }
        
        if(t_obj.checklist) t_obj.checklist.forEach(c => renderTaskChecklistItem(container, c.title, c.done, c.dueDate, c.assigneeId, c.id, c.startDate || '', (c.duration !== undefined ? c.duration : null), !!c.allDay)); 
        if(t_obj.files) { currentTempFiles = [...t_obj.files]; renderFileList(); }
        updateDepDisplay();
        clSumDuration();
    } else {
        document.getElementById('modalTitle').innerText = t('task_new'); document.getElementById('taskId').value = ''; document.getElementById('btnDeleteTask').style.display = 'none'; document.getElementById('dropdownShareTask').style.display = 'none';
        renderInteractiveRating('t_interactive_rating', null);
        document.getElementById('t_priority').value = 'medium'; document.getElementById('t_recurrence').value = 'none'; toggleCustomRecurrence(); { const _tl = document.getElementById('t_currency_label'); if(_tl) _tl.textContent = getGlobalCurrency(); }
        if(appData.statuses.length > 0) document.getElementById('t_status').value = firstWorkStatus();
        document.getElementById('t_assignee').value = appData.settings.currentUserId || '';
        populatePresetPicker('task');
        /* Standard-Voreinstellung (Preset) für neue Aufgaben anwenden */
        const _tp = (appData.taskPresets || []).find(p => p.isDefault);
        if (_tp) {
            if (_tp.priority) document.getElementById('t_priority').value = _tp.priority;
            const _sh = document.getElementById('t_stakeholder'); if (_sh && _tp.stakeholderId) _sh.value = _tp.stakeholderId;
            const _bk = document.getElementById('t_bucket'); if (_bk && _tp.bucket) _bk.value = _tp.bucket;
        }
        const _presetCl = (_tp && _tp.checklist && _tp.checklist.length) ? _presetClNorm(_tp.checklist) : _presetClNorm(appData.defaultChecklist);
        _presetCl.forEach(ci => {
            const newId = generateId();
            renderTaskChecklistItem(container, ci.title, false, '', '', newId, '', ci.duration || null);
        });
        if (_tp && _tp.note) { const _rte = document.getElementById('t_desc_rte'); if (_rte) _rte.innerHTML = _tp.note.replace(/\n/g, '<br>'); }
        document.getElementById('t_deps_display').innerHTML = _t('ui_no_deps');
        setTimeout(() => document.getElementById('t_project').focus(), 100);
    }
    actionsContainer.innerHTML = actionsHtml;

    /* Wenn ein bestimmter Checklistenpunkt angesteuert wurde: Tab "Checkliste & Dateien" öffnen und dorthin scrollen */
    if (_scrollToCpId) {
        setTimeout(() => {
            const detailBtn = document.querySelector('#taskModal .modal-tab-btn[onclick*="tab-detail"]');
            switchTaskTab('tab-detail', detailBtn);
            const container = document.getElementById('t_checklist_container');
            if (container) {
                const target = container.querySelector('.checklist-item[data-id="' + _scrollToCpId + '"]');
                if (target) {
                    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    target.classList.add('cl-highlight');
                    setTimeout(() => target.classList.remove('cl-highlight'), 2200);
                }
            }
        }, 150);
    }
}

function closeModal() { document.getElementById('taskModal').classList.remove('active'); }
function addTaskChecklistItem() { 
    const newId = generateId();
    renderTaskChecklistItem(document.getElementById('t_checklist_container'), _t('new_point'), false, '', '', newId); 
}
function deleteTask() {
    const _snap = undoSemantic();
    const id = document.getElementById('taskId').value; const tIdx = appData.tasks.findIndex(t_obj => t_obj.id === id);
    if(tIdx > -1) { const t_obj = appData.tasks.splice(tIdx, 1)[0]; appData.deletedItems.push({ type: 'task', data: t_obj, deletedAt: Date.now() }); }
    saveToLocal(); closeModal(); pmUndoToast(_t('task_trashed'), _snap);
}

function saveTask() {
    try {
        const id = document.getElementById('taskId').value || generateId(); const titleInput = document.getElementById('t_project').value.trim();
        if(!titleInput) { switchTaskTab('tab-general', document.querySelectorAll('#taskModal .modal-tab-btn')[0]); return showToast(_t('need_task_name'), "error"); }
        
        const existingTask = appData.tasks.find(x => x.id === id);

        const checklist = readChecklistFromModal('#t_checklist_container');

        // Diff Checklist für Historie
        let finalNotes = document.getElementById('t_notes').value;
        if (existingTask && existingTask.checklist) {
            checklist.forEach(newItem => {
                if (newItem.done) {
                    const oldItem = existingTask.checklist.find(c => c.id === newItem.id);
                    if (oldItem && !oldItem.done) {
                        const msg = getHistoryTimestamp() + _tf('hist_cp_done', { n: newItem.title });
                        finalNotes = finalNotes ? finalNotes + '\n' + msg : msg;
                    }
                }
            });
        }

        const newStatus = document.getElementById('t_status').value; checkTaskCompletion(id, newStatus);
        const getVal = (elementId) => { const el = document.getElementById(elementId); return el ? el.value : ''; };
        const t_rec = getVal('t_recurrence');

        const taskData = { 
            id, projectStackId: getVal('t_projectStack'), projectName: titleInput, stakeholderId: getVal('t_stakeholder'), bucket: getVal('t_bucket'), status: newStatus, priority: getVal('t_priority'), assigneeId: getVal('t_assignee'),
            recurrence: t_rec, customRecurrence: t_rec === 'custom' ? { num: getVal('t_rec_num'), type: getVal('t_rec_type') } : null, 
            startDate: getCombinedDateTime('t_start_date', 't_start_time'), 
            dueDate: getCombinedDateTime('t_due_date', 't_due_time'), 
            estimatedTimeBase: getVal('t_estTime'), estimatedTime: (function(){ const base = parseFloat(getVal('t_estTime')) || 0; const cpMin = (checklist||[]).reduce((s,c)=> s + (parseInt(c.duration,10)||0), 0); const total = base + cpMin/60; return (base || cpMin) ? String(Number(total.toFixed(2))) : ''; })(), spentTime: getVal('t_spentTime'), description: document.getElementById('t_desc_rte').innerHTML, notes: finalNotes, checklist: checklist, files: currentTempFiles,
            targetBudget: getVal('t_target_budget') !== '' ? parseFloat(getVal('t_target_budget')) : null,
            predecessors: tempPredecessors[id] || []
        };
        
        if(taskData.startDate) checkWorkdayWarning(taskData.startDate, taskData.projectName);
        if(taskData.dueDate) checkWorkdayWarning(taskData.dueDate, taskData.projectName);
        
        const index = appData.tasks.findIndex(t_obj => t_obj.id === id); let oldStatus = null;

        if (index > -1) { 
            oldStatus = appData.tasks[index].status; taskData.completedAt = appData.tasks[index].completedAt; taskData.isPaused = appData.tasks[index].isPaused; taskData.ratingCount = appData.tasks[index].ratingCount || 0; taskData.rating = appData.tasks[index].rating; taskData.ratingHistory = appData.tasks[index].ratingHistory || []; appData.tasks[index] = taskData; triggerWorkflows('task_updated', { task: taskData });
        } else {
            taskData.isPaused = false; taskData.ratingCount = 0; taskData.ratingHistory = []; appData.tasks.push(taskData); 
            if(!appData.settings.noteOrder) appData.settings.noteOrder = [];
            appData.settings.noteOrder.push(id); 
            triggerWorkflows('task_created', { task: taskData });
        }

        if(modalRatingChanged) { let targetEntity = appData.tasks.find(x => x.id === id); if(targetEntity) addRatingToEntity(targetEntity, currentModalRating, currentModalComment); }
        if (newStatus === 'done' && !taskData.completedAt) { taskData.completedAt = Date.now(); triggerWorkflows('task_completed', { task: taskData }); } else if (newStatus !== 'done') { delete taskData.completedAt; }
        syncTaskPause(taskData, oldStatus, !!oldStatus);
        if(oldStatus && oldStatus !== newStatus) { triggerWorkflows('task_status_changed', { task: taskData, oldStatus, newStatus }); }
        
        logActivity(existingTask ? 'fa-pen' : 'fa-plus', (existingTask ? t('act_task_edited') : t('act_task_created')).replace('{n}', taskData.projectName || ''));
        saveToLocal(); closeModal(); showToast(t('toast_saved'));
    } catch(e) { console.error(e); showToast(_t('err_save') + ' ' + e.message, "error"); }
}

/* Aktivitäten eines Tages je Art zusammenfassen (nach Rang sortiert); mehr als 5 Arten → letzte Zeile „+n" */
function actDayKinds(evs) {
    const m = new Map();
    evs.forEach(ev => { const k = m.get(ev.type) || { type: ev.type, icon: ev.icon, rank: ev.rank || 9, n: 0 }; k.n++; m.set(ev.type, k); });
    let kinds = Array.from(m.values()).sort((a, b) => a.rank - b.rank);
    if (kinds.length > 5) { const rest = kinds.slice(4); kinds = kinds.slice(0, 4); kinds.push({ type: 'note', icon: 'fa-ellipsis-h', rank: 99, n: 1, more: rest.length }); }
    return kinds;
}

/* Aktivitätsarten der Historie: Icon + Rang (kleiner = wichtiger, bestimmt das Icon eines Tages) */
const ACT_TYPES = [
    { type: 'done',   icon: 'fa-check-circle',   rank: 1 },
    { type: 'status', icon: 'fa-exchange-alt',   rank: 2 },
    { type: 'pause',  icon: 'fa-pause',          rank: 3 },
    { type: 'resume', icon: 'fa-play',           rank: 3 },
    { type: 'ms',     icon: 'fa-flag-checkered', rank: 4 },
    { type: 'cp',     icon: 'fa-check-square',   rank: 5 },
    { type: 'prio',   icon: 'fa-exclamation',    rank: 6 },
    { type: 'date',   icon: 'fa-calendar-alt',   rank: 7 },
    { type: 'note',   icon: 'fa-comment',        rank: 8 }
];
let _actRx = null;
/* Erkennt die Art einer Historienzeile anhand der Textvorlagen aller Sprachen (die Historie bleibt
   in der Sprache gespeichert, in der sie entstanden ist). */
function actClassify(text) {
    if (!_actRx) {
        const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const mk = tpl => new RegExp('^' + esc(tpl).replace(/\\\{[abn]\\\}/g, '(.+?)') + '\\s*$', 'i');
        const map = { hist_status: 'status', hist_prio: 'prio', hist_start: 'date', hist_due: 'date', hist_paused: 'pause', hist_resumed: 'resume', hist_cp_done: 'cp', hist_ms_done: 'ms' };
        _actRx = [];
        const done = new Set(Object.keys(i18n).map(l => String((i18n[l] || {}).col_completed || '').toLowerCase()).filter(Boolean));
        Object.keys(i18n).forEach(l => Object.keys(map).forEach(k => { const tpl = i18n[l] && i18n[l][k]; if (tpl) _actRx.push({ rx: mk(tpl), type: map[k], key: k, done }); }));
    }
    for (const r of _actRx) {
        const m = text.match(r.rx);
        if (!m) continue;
        if (r.key === 'hist_status' && m[2] && r.done.has(m[2].trim().toLowerCase())) return 'done';
        return r.type;
    }
    return 'note';
}
/* Historie einer Aufgabe (Feld „notes": Zeilen „[Note | TT.MM.JJJJ, hh:mm] Text") → Ereignisse mit Datum */
function taskHistoryEvents(task) {
    const out = [];
    const src = String(task.notes || '');
    const rx = /\[Note \| (\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4}),? (\d{1,2}):(\d{2})\]\s*/g;
    const marks = []; let m;
    while ((m = rx.exec(src))) marks.push({ idx: m.index, end: rx.lastIndex, d: m[1], mo: m[2], y: m[3], hh: m[4], mm: m[5] });
    const def = Object.fromEntries(ACT_TYPES.map(a => [a.type, a]));
    marks.forEach((mk, i) => {
        const text = src.slice(mk.end, i + 1 < marks.length ? marks[i + 1].idx : src.length).trim();
        if (!text) return;
        const type = actClassify(text);
        const date = `${mk.y}-${String(mk.mo).padStart(2, '0')}-${String(mk.d).padStart(2, '0')}`;
        out.push({ date, time: `${String(mk.hh).padStart(2, '0')}:${mk.mm}`, type, icon: def[type].icon, rank: def[type].rank, text: text.length > 140 ? text.slice(0, 137) + '…' : text });
    });
    /* Abschluss ohne passenden Historien-Eintrag (z. B. ältere Daten): aus completedAt ergänzen */
    if (isTaskDone(task) && task.completedAt && !out.some(x => x.type === 'done')) {
        const c = new Date(task.completedAt);
        const date = `${c.getFullYear()}-${String(c.getMonth() + 1).padStart(2, '0')}-${String(c.getDate()).padStart(2, '0')}`;
        out.push({ date, time: `${String(c.getHours()).padStart(2, '0')}:${String(c.getMinutes()).padStart(2, '0')}`, type: 'done', icon: def.done.icon, rank: def.done.rank, text: t('col_completed') });
    }
    return out;
}

/* Aufgaben-Modal: Aktivitätsverlauf (Zeiterfassung) unter dem Aufgabennamen.
   Berücksichtigt die Rechte (fremde Buchungen nur mit Freigabe); ohne Buchungen bleibt der Bereich verborgen. */
/* Gemeinsame Datengrundlage für Modal-Grafik und Exporte (Rechte für fremde Buchungen berücksichtigt) */
function taskActivityData(task) {
    const logs = task ? (appData.timeLogs || []).filter(l => l && l.taskId === task.id && l.date && acLogVisible(l)) : [];
    const agg = {}; let total = 0;
    logs.forEach(l => { const h = parseFloat(l.hours) || 0; agg[l.date] = (agg[l.date] || 0) + h; total += h; });
    const evs = task ? taskHistoryEvents(task) : [];
    const evMap = {}; evs.forEach(ev => { (evMap[ev.date] = evMap[ev.date] || []).push(ev); });
    return { logs, agg, total, evs, evMap, empty: !logs.length && !evs.length };
}

/* Aktivitätsverlauf als PNG (für PDF- und Word-Export): gleiche Logik wie die Modal-Grafik –
   Balken je Tag + Trendkurve, Kalenderwochen, Aktivitäten-Icons und Legende, auf weissem Grund.
   Gibt { url, w, h } (logische Pixel) oder null zurück. */
const ACT_EXPORT_COLORS = { done: '#1f9463', status: null, pause: '#d98a00', resume: '#d98a00', ms: '#8e5bd6', cp: '#3b82c4', prio: '#d9342b', date: '#2a9d9b', note: '#6e7681' };
const ACT_GLYPHS = { 'fa-check-circle': '\uf058', 'fa-exchange-alt': '\uf362', 'fa-pause': '\uf04c', 'fa-play': '\uf04b', 'fa-flag-checkered': '\uf11e', 'fa-check-square': '\uf14a', 'fa-exclamation': '\uf12a', 'fa-calendar-alt': '\uf073', 'fa-comment': '\uf075' };
async function taskActivityChartImage(task, opts = {}) {
    const D = taskActivityData(task);
    if (D.empty) return null;
    let fa = false;
    try { await document.fonts.load('900 16px "Font Awesome 6 Free"'); fa = document.fonts.check('900 16px "Font Awesome 6 Free"'); } catch (e) {}
    const FONT = 'Helvetica, Arial, sans-serif';
    const INK = '#22262b', MUTED = '#6e7681', BORDER = '#d9dde2', GOLD = '#cca300';
    /* Akzentfarbe prüfen: Canvas ignoriert ungültige Farbwerte stillschweigend und zeichnet dann mit der
       zuvor gesetzten Farbe weiter – im Kreis war das Weiss (Status-Icon unsichtbar), in der Legende das
       Textschwarz. Ungültige oder fast weisse Werte → Gold. */
    const accent = (() => {
        const t0 = document.createElement('canvas').getContext('2d');
        t0.fillStyle = '#010203'; t0.fillStyle = String(appData.customColor || '').trim();
        const v = t0.fillStyle;
        if (!v || v === '#010203') return GOLD;
        const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(v);
        if (m) { const [r, g, b] = [m[1], m[2], m[3]].map(h => parseInt(h, 16)); if ((0.299 * r + 0.587 * g + 0.114 * b) > 215) return GOLD; }
        return v;
    })();
    const colOf = (type) => ACT_EXPORT_COLORS[type] || accent;
    const dates = Array.from(new Set([...Object.keys(D.agg), ...Object.keys(D.evMap)])).sort();
    const N = dates.length;
    const ROW = 32, R = 13;
    const W = 1000, PAD = 4, chartH = 120, wkH = 44, rangeH = 24;
    const plotW = W - PAD * 2, slot = plotW / N;
    /* Icons ohne Überdeckung anordnen: jedes Icon in die erste Zeile mit genug Abstand zum vorherigen */
    const evItems = [], lanes = [];
    dates.forEach((d, i) => {
        const evs = D.evMap[d]; if (!evs || !evs.length) return;
        const cx = PAD + (i + 0.5) * slot;
        actDayKinds(evs).forEach(k => {
            let r = lanes.findIndex(lx => cx - lx >= 2 * R + 4); if (r < 0) { r = lanes.length; lanes.push(cx); } else lanes[r] = cx;
            evItems.push({ cx, r, k });
        });
    });
    const evH = lanes.length ? lanes.length * ROW + 6 : 0;
    /* Legende vorab messen (Zeilenumbruch) */
    const cnv0 = document.createElement('canvas').getContext('2d');
    const cnt = {}; D.evs.forEach(ev => { cnt[ev.type] = (cnt[ev.type] || 0) + 1; });
    const items = [];
    if (D.logs.length) items.push({ type: 'time', label: t('act_type_time'), n: D.logs.length });
    ACT_TYPES.filter(a => cnt[a.type]).forEach(a => items.push({ type: a.type, icon: a.icon, label: t('act_type_' + a.type), n: cnt[a.type] }));
    const LG_FS = 16, LG_ROW = 28, LG_GAP = 26;
    let lx = PAD, rows = 1;
    items.forEach(it => {
        cnv0.font = `${LG_FS}px ${FONT}`; const tw = cnv0.measureText(it.label + ' ').width;
        cnv0.font = `bold ${LG_FS}px ${FONT}`; const nw = cnv0.measureText(String(it.n)).width;
        it.w = 22 + tw + nw;
        if (lx + it.w > W - PAD && lx > PAD) { rows++; lx = PAD; }
        it.row = rows - 1; it.x = lx; lx += it.w + LG_GAP;
    });
    const lgH = items.length ? rows * LG_ROW + 8 : 0;
    const H = chartH + evH + wkH + rangeH + lgH;
    const S = Math.max(2, opts.scale || 2);   /* PDF: so fein, dass die gedruckte Breite 300 ppi erreicht */
    const cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S;
    const c = cv.getContext('2d'); c.scale(S, S);
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
    c.textBaseline = 'alphabetic';

    /* Kalenderwochen gruppieren */
    const groups = [];
    dates.forEach((d, i) => {
        const dt = ttParse(d); const th = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 3 - (dt.getDay() + 6) % 7);
        const key = th.getFullYear() + '-' + hwIsoWeek(d); const g = groups[groups.length - 1]; const v = D.agg[d] || 0;
        if (g && g.key === key) { g.n++; g.h += v; } else groups.push({ key, wk: hwIsoWeek(d), yr: th.getFullYear(), start: i, n: 1, h: v });
    });
    const multiYear = groups.length > 1 && groups[0].yr !== groups[groups.length - 1].yr;
    groups.forEach((g, gi) => {
        const x = PAD + g.start * slot, w = g.n * slot;
        if (gi % 2 === 0) { c.fillStyle = 'rgba(110,118,129,0.07)'; c.fillRect(x, 0, w, chartH); }
        if (gi > 0) { c.save(); c.strokeStyle = 'rgba(110,118,129,0.45)'; c.setLineDash([4, 4]); c.lineWidth = 1; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, chartH + evH + wkH - 6); c.stroke(); c.restore(); }
    });
    /* Balken + Kurve */
    const maxV = Math.max(...Object.values(D.agg), 0.1), base = chartH - 10, sc = chartH - 26;
    const barW = Math.min(slot * 0.55, 34); const pts = [];
    dates.forEach((d, i) => {
        const v = D.agg[d] || 0; if (v <= 0) return;
        const cx = PAD + (i + 0.5) * slot, h = v / maxV * sc, y = base - h;
        c.fillStyle = 'rgba(204,163,0,0.35)'; c.fillRect(cx - barW / 2, y, barW, h);
        pts.push({ x: cx, y });
    });
    if (pts.length) {
        c.strokeStyle = GOLD; c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
        if (pts.length === 1) { c.moveTo(pts[0].x - slot / 2, pts[0].y); c.lineTo(pts[0].x + slot / 2, pts[0].y); }
        else {
            c.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length - 1; i++) { const xc = (pts[i].x + pts[i + 1].x) / 2, yc = (pts[i].y + pts[i + 1].y) / 2; c.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc); }
            c.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        }
        c.stroke();
    }
    c.strokeStyle = BORDER; c.lineWidth = 1; c.beginPath(); c.moveTo(0, chartH - 0.5); c.lineTo(W, chartH - 0.5); c.stroke();

    /* Icon zeichnen (Font Awesome, sonst farbiger Punkt) */
    const drawIcon = (icon, color, x, y, size) => {
        if (fa && ACT_GLYPHS[icon]) { c.fillStyle = INK; c.fillStyle = color; c.font = `900 ${size}px "Font Awesome 6 Free"`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ACT_GLYPHS[icon], x, y + 0.5); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; }
        else { c.fillStyle = color; c.beginPath(); c.arc(x, y, size * 0.38, 0, Math.PI * 2); c.fill(); }
    };
    /* Aktivitäten-Zeile */
    if (evH) {
        evItems.forEach(({ cx, r, k }) => {
            {
                const cy = chartH + 6 + R + r * ROW;
                c.fillStyle = '#ffffff'; c.strokeStyle = BORDER; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill(); c.stroke();
                if (k.more) { c.fillStyle = MUTED; c.font = `bold 11px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('+' + k.more, cx, cy + 0.5); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; }
                else drawIcon(k.icon, colOf(k.type), cx, cy, 13);
                if (k.n > 1) {
                    const bx = cx + R - 2, by = cy - R + 3; c.fillStyle = INK; c.beginPath(); c.arc(bx, by, 8, 0, Math.PI * 2); c.fill();
                    c.fillStyle = '#fff'; c.font = `bold 11px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(k.n), bx, by + 0.5); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
                }
            }
        });
    }
    /* Wochen-Beschriftung */
    const wy = chartH + evH;
    groups.forEach((g, gi) => {
        const x = PAD + g.start * slot, w = g.n * slot, cx = x + w / 2;
        const lbl = w < 70 ? String(g.wk) : `${t('cw')} ${g.wk}${multiYear && (gi === 0 || groups[gi - 1].yr !== g.yr) ? ' · ' + g.yr : ''}`;
        c.textAlign = 'center'; c.fillStyle = INK; c.font = `bold 16px ${FONT}`; c.fillText(lbl, cx, wy + 18, Math.max(10, w - 4));
        if (g.h > 0 && w >= 50) { c.fillStyle = MUTED; c.font = `14px ${FONT}`; c.fillText(ttNum(g.h) + ' h', cx, wy + 36, Math.max(10, w - 4)); }
        c.textAlign = 'left';
    });
    /* Zeitraum */
    c.fillStyle = MUTED; c.font = `14px ${FONT}`; c.textAlign = 'right';
    c.fillText(N === 1 ? ttFmtDate(dates[0]) : `${ttFmtDate(dates[0])} – ${ttFmtDate(dates[N - 1])}`, W - PAD, chartH + evH + wkH + 16);
    c.textAlign = 'left';
    /* Legende */
    const ly0 = chartH + evH + wkH + rangeH + 4;
    items.forEach(it => {
        const y = ly0 + it.row * LG_ROW + LG_ROW / 2, x = it.x;
        if (it.type === 'time') { c.fillStyle = 'rgba(204,163,0,0.45)'; c.fillRect(x + 2, y - 8, 12, 16); c.fillStyle = GOLD; c.fillRect(x + 2, y - 8, 12, 3); }
        else drawIcon(it.icon, colOf(it.type), x + 8, y, 14);
        c.textBaseline = 'middle'; c.fillStyle = MUTED; c.font = `${LG_FS}px ${FONT}`; c.fillText(it.label + ' ', x + 22, y + 1);
        const tw = c.measureText(it.label + ' ').width; c.fillStyle = INK; c.font = `bold ${LG_FS}px ${FONT}`; c.fillText(String(it.n), x + 22 + tw, y + 1); c.textBaseline = 'alphabetic';
    });
    return { url: cv.toDataURL('image/png'), w: W, h: H, total: D.total, hasLogs: D.logs.length > 0 };
}

function renderTaskActivityChart(taskId) {
    const box = document.getElementById('t_activity_chart'); if (!box) return;
    const task = taskId ? (appData.tasks || []).find(x => x.id === taskId) : null;
    const { logs, agg, total, evs, evMap } = taskActivityData(task);
    const pxWidth = ((box.parentElement && box.parentElement.clientWidth) || 664) - 26;
    const chart = (logs.length || evs.length) ? buildBarCurveChartHtml(agg, t('activity_chart_title'), { weeks: true, events: evMap, pxWidth }) : '';
    if (!chart) { box.hidden = true; box.innerHTML = ''; return; }
    /* Legende: nur Arten, die vorkommen, mit Anzahl; gebuchte Zeit als Balken-Muster */
    const cnt = {}; evs.forEach(ev => { cnt[ev.type] = (cnt[ev.type] || 0) + 1; });
    const legend = (logs.length ? `<span class="bc-lg bc-lg-time"><i class="bc-lg-bar"></i>${t('act_type_time')} <b>${logs.length}</b></span>` : '')
        + ACT_TYPES.filter(a => cnt[a.type]).map(a => `<span class="bc-lg bc-ev-${a.type}"><i class="fas ${a.icon}"></i>${t('act_type_' + a.type)} <b>${cnt[a.type]}</b></span>`).join('');
    box.innerHTML = `<div class="t-act-head"><span><i class="fas fa-chart-line"></i> ${t('activity_chart_title')}</span>${logs.length ? `<b>${ttNum(total)} h</b>` : ''}</div>${chart}${legend ? `<div class="bc-legend">${legend}</div>` : ''}`;
    box.hidden = false;
}

function buildActivitySparklineHtml(taskIds) {
    const logs = appData.timeLogs.filter(l => taskIds.has(l.taskId));
    if (logs.length === 0) return '';
    const logAgg = {}; logs.forEach(l => { logAgg[l.date] = (logAgg[l.date] || 0) + parseFloat(l.hours); });
    return buildBarCurveChartHtml(logAgg, t('activity_chart_title'));
}
