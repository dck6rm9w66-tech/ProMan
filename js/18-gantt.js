/* ProMan · Gantt / Verlauf mit Markern */

// TIMELINE MARKER & DRAG LOGIC
let tlDragState = null; 
let tlMinDateMs = 0;

function zoomTimeline(dir) {
    if(dir > 0) appData.settings.tlPixelsPerDay = Math.min(150, appData.settings.tlPixelsPerDay + 10);
    else appData.settings.tlPixelsPerDay = Math.max(10, appData.settings.tlPixelsPerDay - 10);
    saveToLocal(true);
    safeRenderTimeline();
}

function scrollToTodayTimeline() {
    const container = document.querySelector('.timeline-track-container');
    if(!container) return;
    const today = new Date(); today.setHours(0,0,0,0);
    const todayXPos = ((today.getTime() - tlMinDateMs) / 86400000) * appData.settings.tlPixelsPerDay;
    const targetScroll = todayXPos + 220 - (container.clientWidth / 2);
    container.scrollTo({ left: Math.max(0, targetScroll), behavior: 'smooth' });
}

function startTimelineDrag(e, type, id, action, idx) {
    e.stopPropagation();
    /* Touch: Balken erst nach Gedrückthalten verschieben, sonst würde jeder horizontale
       Scroll-Wisch, der auf einem Balken beginnt, Termine verschieben. */
    if (e.type === 'touchstart' && !e._lpConfirmed && e.touches && e.touches[0]) {
        const sx = e.touches[0].clientX, sy = e.touches[0].clientY, target = e.target;
        const bar = target.closest ? target.closest('.gantt-bar') : null;
        let timer = null;
        const cleanup = () => {
            clearTimeout(timer);
            document.removeEventListener('touchmove', onMv);
            document.removeEventListener('touchend', cleanup);
            document.removeEventListener('touchcancel', cleanup);
            if (bar) bar.removeEventListener('contextmenu', noCtx);
        };
        const onMv = (ev) => {
            const t = ev.touches && ev.touches[0]; if (!t) return;
            if (Math.abs(t.clientX - sx) > LP_TOLERANCE || Math.abs(t.clientY - sy) > LP_TOLERANCE) cleanup();
        };
        const noCtx = (ev) => ev.preventDefault();
        document.addEventListener('touchmove', onMv, { passive: true });
        document.addEventListener('touchend', cleanup);
        document.addEventListener('touchcancel', cleanup);
        if (bar) bar.addEventListener('contextmenu', noCtx);
        timer = setTimeout(() => {
            cleanup();
            lpHaptic();
            startTimelineDrag({ type: 'touchstart', _lpConfirmed: true, touches: [{ clientX: sx, clientY: sy }], target, stopPropagation() {} }, type, id, action, idx);
        }, LP_DELAY_MS);
        return;
    }
    let clientX = e.clientX; if (e.touches && e.touches.length > 0) { clientX = e.touches[0].clientX; }
    
    let entity;
    if(type === 'task') entity = appData.tasks.find(t => t.id === id);
    else if(type === 'stack') entity = appData.projectStacks.find(s => s.id === id);
    else if(type === 'milestone' || type === 'task-checklist') {
        const parent = (type === 'milestone') ? appData.projectStacks.find(s => s.id === id) : appData.tasks.find(t => t.id === id);
        if(parent && parent.checklist && parent.checklist[idx]) entity = parent.checklist[idx];
    }
    if(!entity) return;

    tlDragState = {
        type, id, action, entity, idx,
        startX: clientX,
        origStart: (type === 'milestone' || type === 'task-checklist') ? (entity.dueDate ? new Date(entity.dueDate.split('T')[0]).getTime() : null) : (entity.startDate ? new Date(entity.startDate).getTime() : null),
        origEnd: (type === 'milestone' || type === 'task-checklist') ? (entity.dueDate ? new Date(entity.dueDate.split('T')[0]).getTime() : null) : (entity.dueDate ? new Date(entity.dueDate).getTime() : null)
    };

    if(!tlDragState.origStart && tlDragState.origEnd) tlDragState.origStart = tlDragState.origEnd;
    if(!tlDragState.origEnd && tlDragState.origStart) tlDragState.origEnd = tlDragState.origStart;
    
    /* Balken-Element für die Live-Vorschau merken */
    const handleEl = e.target.closest('.gantt-bar');
    tlDragState.barEl = handleEl || null;
    if (tlDragState.barEl) {
        tlDragState.barLeft0 = parseFloat(tlDragState.barEl.style.left) || 0;
        tlDragState.barWidth0 = parseFloat(tlDragState.barEl.style.width) || tlDragState.barEl.offsetWidth;
        tlDragState.barEl.classList.add('gantt-bar-dragging');
    }

    document.addEventListener('mousemove', handleTimelineMouseMove);
    document.addEventListener('mouseup', handleTimelineMouseUp);
    document.addEventListener('touchmove', handleTimelineMouseMove, {passive: false});
    document.addEventListener('touchend', handleTimelineMouseUp);
}

function handleTimelineMouseMove(e) {
    if(!tlDragState) return;
    let clientX = e.clientX;
    if (e.touches && e.touches.length > 0) { clientX = e.touches[0].clientX; e.preventDefault(); }
    
    const dx = clientX - tlDragState.startX;
    const daysDiff = Math.round(dx / appData.settings.tlPixelsPerDay);
    const msDiff = daysDiff * 86400000;

    let newStart = tlDragState.origStart; let newEnd = tlDragState.origEnd;

    if(tlDragState.action === 'move') {
        if(newStart) newStart += msDiff;
        if(newEnd) newEnd += msDiff;
    } else if(tlDragState.action === 'start') {
        if(newStart) newStart += msDiff;
        if(newStart > newEnd) newStart = newEnd;
    } else if(tlDragState.action === 'end') {
        if(newEnd) newEnd += msDiff;
        if(newEnd < newStart) newEnd = newStart;
    }
    
    tlDragState.currentStart = newStart; tlDragState.currentEnd = newEnd;

    /* Live-Vorschau: Balken direkt mitbewegen */
    if (tlDragState.barEl) {
        const ppd = appData.settings.tlPixelsPerDay;
        const shift = daysDiff * ppd;
        if (tlDragState.action === 'move') {
            tlDragState.barEl.style.left = (tlDragState.barLeft0 + shift) + 'px';
        } else if (tlDragState.action === 'start') {
            let nl = tlDragState.barLeft0 + shift;
            let nw = tlDragState.barWidth0 - shift;
            if (nw < ppd) { nw = ppd; nl = tlDragState.barLeft0 + tlDragState.barWidth0 - ppd; }
            tlDragState.barEl.style.left = nl + 'px';
            tlDragState.barEl.style.width = nw + 'px';
        } else if (tlDragState.action === 'end') {
            let nw = tlDragState.barWidth0 + shift;
            if (nw < ppd) nw = ppd;
            tlDragState.barEl.style.width = nw + 'px';
        }
    }

    const preview = document.getElementById('timeline-drag-preview');
    const track = document.getElementById('timeline-track');
    if(preview && track) {
        const rect = track.getBoundingClientRect();
        preview.style.display = 'block';
        preview.style.left = (clientX - rect.left) + 'px';
        let sstr = newStart ? new Date(newStart).toLocaleDateString(ttLocale()) : '';
        let eStr = newEnd ? new Date(newEnd).toLocaleDateString(ttLocale()) : '';
        preview.innerText = (sstr === eStr || !sstr) ? (eStr || sstr) : `${sstr} - ${eStr}`;
    }
}

function handleTimelineMouseUp(e) {
    if(!tlDragState) return;
    document.removeEventListener('mousemove', handleTimelineMouseMove);
    document.removeEventListener('mouseup', handleTimelineMouseUp);
    document.removeEventListener('touchmove', handleTimelineMouseMove);
    document.removeEventListener('touchend', handleTimelineMouseUp);
    
    const preview = document.getElementById('timeline-drag-preview');
    if(preview) preview.style.display = 'none';
    if(tlDragState.barEl) tlDragState.barEl.classList.remove('gantt-bar-dragging');

    if(tlDragState.currentStart !== undefined || tlDragState.currentEnd !== undefined) {
        const toDateStr = (ms) => {
            if(!ms) return ''; const d = new Date(ms);
            return new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
        };

        let changedName = '';
        if (tlDragState.type === 'milestone' || tlDragState.type === 'task-checklist') {
            changedName = tlDragState.entity.title;
        } else if (tlDragState.type === 'task') {
            changedName = tlDragState.entity.projectName;
        } else {
            changedName = tlDragState.entity.name;
        }

        if(tlDragState.type === 'milestone' || tlDragState.type === 'task-checklist') {
            if(tlDragState.currentEnd) {
                let originalTime = '';
                if(tlDragState.entity.dueDate && tlDragState.entity.dueDate.includes('T')) { originalTime = 'T' + tlDragState.entity.dueDate.split('T')[1]; }
                const newD = toDateStr(tlDragState.currentEnd);
                tlDragState.entity.dueDate = newD + originalTime;
                checkWorkdayWarning(newD, changedName);
            }
        } else {
            if(tlDragState.currentStart) {
                const newS = toDateStr(tlDragState.currentStart);
                tlDragState.entity.startDate = newS;
                checkWorkdayWarning(newS, changedName);
            }
            if(tlDragState.currentEnd) {
                const newE = toDateStr(tlDragState.currentEnd);
                tlDragState.entity.dueDate = newE;
                checkWorkdayWarning(newE, changedName);
            }
        }
        saveToLocal(); safeRenderTimeline(); showToast(_t('date_set_abs'));
    }
    tlDragState = null;
}

function handleTimelineDragOver(e, minDateMs) {
    e.preventDefault(); 
    const track = document.getElementById('timeline-track');
    const preview = document.getElementById('timeline-drag-preview');
    if(!track || !preview) return;
    
    const rect = track.getBoundingClientRect();
    let x = e.clientX - rect.left; if(x < 0) x = 0; if(x > rect.width) x = rect.width;
    const daysOffset = (x - 220) / appData.settings.tlPixelsPerDay;
    const d = new Date(minDateMs + (daysOffset * 86400000));
    
    preview.style.display = 'block'; preview.style.left = x + 'px'; preview.innerText = d.toLocaleDateString(ttLocale());
}

function handleTimelineDragLeave() { const preview = document.getElementById('timeline-drag-preview'); if(preview) preview.style.display = 'none'; }

function handleTimelineDrop(e, minDateMs) {
    e.preventDefault(); handleTimelineDragLeave();
    const track = document.getElementById('timeline-track'); const rect = track.getBoundingClientRect();
    let x = e.clientX - rect.left; const daysOffset = Math.max(0, (x - 220) / appData.settings.tlPixelsPerDay);
    
    const droppedDate = new Date(minDateMs + (daysOffset * 86400000)); const tzDate = new Date(droppedDate.getTime() - (droppedDate.getTimezoneOffset() * 60000)); const dateStr = tzDate.toISOString().split('T')[0];
    const markerId = e.dataTransfer.getData('markerId');
    
    if(markerId === 'new') { openMarkerModal(null, dateStr); } 
    else if (markerId) {
        const m = appData.timelineMarkers.find(x => x.id === markerId);
        if(m) { m.date = dateStr; saveToLocal(); safeRenderTimeline(); }
    }
}

function openMarkerModal(id = null, initialDate = '') {
    document.getElementById('markerModal').classList.add('active');
    const mIdInput = document.getElementById('m_id'); const mNameInput = document.getElementById('m_name'); const mDateInput = document.getElementById('m_date'); const btnDelete = document.getElementById('btnDeleteMarker');
    
    if (id) {
        const m = appData.timelineMarkers.find(x => x.id === id);
        if(m) { document.getElementById('markerModalTitle').innerText = t('marker_title_edit'); mIdInput.value = m.id; mNameInput.value = m.name; mDateInput.value = m.date; btnDelete.style.display = 'block'; }
    } else {
        document.getElementById('markerModalTitle').innerText = t('marker_title_new'); mIdInput.value = ''; mNameInput.value = '';
        const todayStr = new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().split('T')[0];
        mDateInput.value = initialDate || todayStr; btnDelete.style.display = 'none';
    }
}

// MARKER ENTFERNEN
function closeMarkerModal() { document.getElementById('markerModal').classList.remove('active'); }

function saveMarker() {
    const id = document.getElementById('m_id').value; const name = document.getElementById('m_name').value.trim(); const date = document.getElementById('m_date').value;
    if (!name || !date) return showToast(_t('need_name_date'), 'error');
    
    if (id) { const m = appData.timelineMarkers.find(x => x.id === id); if(m) { m.name = name; m.date = date; } } 
    else { appData.timelineMarkers.push({ id: generateId(), name: name, date: date }); }
    
    saveToLocal(); closeMarkerModal(); safeRenderTimeline(); showToast(t('toast_saved'));
}

function deleteMarker() {
    const _snap = undoSemantic();
    const id = document.getElementById('m_id').value; appData.timelineMarkers = appData.timelineMarkers.filter(x => x.id !== id);
    saveToLocal(); closeMarkerModal(); safeRenderTimeline(); pmUndoToast(t('toast_deleted'), _snap);
}

function handleDependencyLinkClick(targetName) {
    switchView('dependencies');
    setTimeout(() => {
        const searchInput = document.getElementById('depSearchInput');
        if (searchInput) { 
            searchInput.value = targetName; 
            renderDependenciesView(document.getElementById('mainContainer')); 
        }
    }, 50);
}

/* Verlauf: Termin-Risiko als kleines Icon in der linken Namensspalte */
function tlRiskIcon(item) {
    try {
        let cat = null;
        if (item.type === 'task') cat = riskOfTask(item.d);
        else if (item.type === 'stack') cat = riskOfStack(item.d);
        else if (item.type === 'milestone') cat = riskOfItem(item.d, 'stack', (appData.projectStacks || []).find(s => s.id === item.stackId));
        else if (item.type === 'task-checklist') cat = riskOfItem(item.d, 'task', (appData.tasks || []).find(x => x.id === item.taskId));
        return riskChipHtml(cat, true);
    } catch (e) { return ''; }
}
function renderTimeline(c) {
    let sortHtml = getSortButtonsHTML(timelineSortKey, 'timelineSortKey');
    
    let html = `
    <style>
        .timeline-left-col { position: sticky; left: 0; z-index: 20; background-color: var(--surface-color) !important; width: 220px; min-width: 220px; flex-shrink: 0; border-right: 1px solid var(--border-color); height: 100%; box-sizing: border-box;}
        .timeline-header-col { position: sticky; left: 0; z-index: 35; background-color: var(--surface-color) !important; width: 220px; min-width: 220px; flex-shrink: 0; border-right: 1px solid var(--border-color); }
        
        .gantt-row { display: flex; align-items: center; border-bottom: 1px solid var(--border-color); height: 32px; background: var(--surface-color); transition: filter var(--m-base) var(--m-ease); position:relative;}
        .gantt-row:nth-child(even) { background-color: rgba(0,0,0,0.02); }
        .gantt-row:nth-child(even) .timeline-left-col { filter: brightness(0.97); }
        .gantt-row:hover { background-color: rgba(0,0,0,0.05); }
        .gantt-row:hover .timeline-left-col { filter: brightness(0.94); }
        
        [data-theme="dark"] .gantt-row:nth-child(even) { background-color: rgba(255,255,255,0.02); }
        [data-theme="dark"] .gantt-row:nth-child(even) .timeline-left-col { filter: brightness(1.03); }
        [data-theme="dark"] .gantt-row:hover { background-color: rgba(255,255,255,0.05); }
        [data-theme="dark"] .gantt-row:hover .timeline-left-col { filter: brightness(1.06); }

        .gantt-bar { position: absolute; height: 20px; top: 6px; border-radius: 6px; display: flex; align-items: center; color: white; font-size: 11px; font-weight: bold; padding: 0 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.15); overflow: hidden; transition: box-shadow var(--m-base) var(--m-ease), filter var(--m-base) var(--m-ease); cursor: pointer; white-space:nowrap; text-overflow:ellipsis;}
        .gantt-bar.is-diamond { border-radius: 50%; width: 20px; padding: 0; justify-content: center; transform: translateX(-10px); }
        .gantt-bar:hover { filter: brightness(1.1); box-shadow: 0 4px 8px rgba(0,0,0,0.2); z-index: 10; }
        
        .gantt-resize-handle { position: absolute; top: 0; bottom: 0; width: 10px; cursor: ew-resize; z-index: 5; opacity: 0; transition: opacity var(--m-base) var(--m-ease); background: rgba(255,255,255,0.3); }
        .gantt-resize-handle.start { left: 0; border-radius: 6px 0 0 6px; }
        .gantt-resize-handle.end { right: 0; border-radius: 0 6px 6px 0; }
        .gantt-move-handle { position: absolute; inset: 0 10px; cursor: grab; z-index: 4; }
        .gantt-bar:hover .gantt-resize-handle { opacity: 1; }

        .gantt-link-group { cursor: pointer; }
        .gantt-link-group .visible-line { transition: stroke-width var(--m-base) var(--m-ease), filter var(--m-base) var(--m-ease); }
        .gantt-link-group:hover .visible-line { stroke-width: 4px; filter: drop-shadow(0 2px 3px rgba(0,0,0,0.3)); stroke: var(--danger) !important; }
        .gantt-link-group:hover marker polygon { fill: var(--danger) !important; }
    </style>
    
    <div style="position: sticky; top: -20px; z-index: 50; background: var(--bg-color); padding: 5px 0; margin-bottom: 5px; display:flex; justify-content:space-between; flex-wrap:wrap; align-items:center;">
        <div style="flex:1;">${sortHtml}</div>
        
        <div style="display:flex; align-items:center; background:var(--surface-color); border:1px solid var(--border-color); border-radius:var(--radius); overflow:hidden; margin-bottom:10px; box-shadow: var(--shadow);">
            <button class="secondary" style="border:none; border-radius:0; height:36px; border-right:1px solid var(--border-color); font-size:12px; font-weight:bold; padding: 0 15px;" onclick="scrollToTodayTimeline()" title="${_t('gantt_jump_today')}"><i class="fas fa-bullseye" style="color:var(--primary-color);"></i> ${t('gantt_today')}</button>
            <button class="secondary icon-btn" style="border:none; border-radius:0; height:36px; width:40px; border-right:1px solid var(--border-color);" onclick="zoomTimeline(-1)" title="${_t('zoom_out')}"><i class="fas fa-minus"></i></button>
            <button class="secondary icon-btn" style="border:none; border-radius:0; height:36px; width:40px;" onclick="zoomTimeline(1)" title="${_t('zoom_in')}"><i class="fas fa-plus"></i></button>
        </div>
    </div>

    <div class="timeline-actions-header" style="background: var(--surface-color); padding: 5px 15px; border-radius: var(--radius); border: 1px solid var(--border-color); box-shadow: var(--shadow); display:flex; align-items:center; gap: 15px; margin-bottom: 10px;">
        <button draggable="true" ondragstart="event.dataTransfer.setData('markerId', 'new');" onclick="openMarkerModal()" class="secondary" title="${t('marker_hint')}" style="cursor:grab; padding: 4px 10px; font-size: 12px;">
            <i class="fas fa-map-marker-alt"></i> ${t('gantt_new_marker')}
        </button>
        <span style="font-size:11px; color:var(--text-muted); flex:1; min-width:200px;">${t('marker_hint')}</span>
    </div>`;

    let items = []; let unscheduledItems = [];
    const tasks = getFilteredTasks(); const stacks = getFilteredStacks(); const hideDone = appData.settings.globalHideCompleted;

    tasks.forEach(t_obj => {
        let taskMatchesUser = activeFilters.users.length === 0 || activeFilters.users.includes(t_obj.assigneeId || '');
        if(taskMatchesUser) {
            if(t_obj.startDate || t_obj.dueDate) { items.push({ type: 'task', d: t_obj, start: t_obj.startDate ? new Date(t_obj.startDate) : new Date(t_obj.dueDate), end: t_obj.dueDate ? new Date(t_obj.dueDate) : null, hasNoEnd: !t_obj.dueDate, hasNoStart: !t_obj.startDate }); } 
            else if (!t_obj.projectStackId) { unscheduledItems.push({ type: 'task', data: t_obj }); }
        }
    });
    
    stacks.forEach(s => {
        let stackMatchesUser = activeFilters.users.length === 0 || activeFilters.users.includes(s.assigneeId || '');
        if(stackMatchesUser) {
            if(s.startDate || s.dueDate) { items.push({ type: 'stack', d: s, start: s.startDate ? new Date(s.startDate) : new Date(s.dueDate), end: s.dueDate ? new Date(s.dueDate) : null, hasNoEnd: !s.dueDate, hasNoStart: !s.startDate }); } 
            else { unscheduledItems.push({ type: 'stack', data: s }); }
        }
    });

    stacks.forEach(s => { 
        if(s.checklist) s.checklist.forEach((m, idx) => { 
            let mMatchesUser = activeFilters.users.length === 0 || activeFilters.users.includes(m.assigneeId || '');
            if(hideDone && m.done) return;
            if(m.dueDate && mMatchesUser) items.push({ type: 'milestone', d: m, stackId: s.id, idx: idx, start: new Date(m.dueDate.split('T')[0]), end: new Date(m.dueDate.split('T')[0]), hasNoEnd: false, hasNoStart: false }); 
        }); 
    });

    tasks.forEach(t_obj => { 
        if(t_obj.checklist) t_obj.checklist.forEach((cl, idx) => { 
            let mMatchesUser = activeFilters.users.length === 0 || activeFilters.users.includes(cl.assigneeId || '');
            if(hideDone && cl.done) return;
            if(cl.dueDate && mMatchesUser) {
                const _cs = cl.startDate ? new Date(cl.startDate.split('T')[0]) : new Date(cl.dueDate.split('T')[0]);
                const _ce = new Date(cl.dueDate.split('T')[0]);
                items.push({ type: 'task-checklist', d: cl, taskId: t_obj.id, idx: idx, start: _cs, end: _ce, hasNoEnd: false, hasNoStart: false });
            }
        }); 
    });

    /* Abgeschlossene (herausgefilterte) Aufgaben: zukünftige, offene Checkpunkte trotzdem zeigen */
    if(hideDone) {
        const _todayIso = ttTodayIso();
        appData.tasks.forEach(t_obj => {
            if(!isTaskDone(t_obj)) return;
            let taskMatchesUser = activeFilters.users.length === 0 || activeFilters.users.includes(t_obj.assigneeId || '');
            if(!taskMatchesUser) return;
            const futureCps = (t_obj.checklist || []).map((cl, idx) => ({ cl, idx })).filter(x => !x.cl.done && (x.cl.dueDate || '').split('T')[0] >= _todayIso);
            if(!futureCps.length) return;
            /* Elternaufgabe als Zeile aufnehmen, damit die Checkpunkte darunter erscheinen (spannt über die Checkpunkt-Daten) */
            const cpDates = futureCps.map(x => new Date((x.cl.dueDate || '').split('T')[0]));
            const tStart = new Date(Math.min(...cpDates.map(d => d.getTime())));
            const tEnd = new Date(Math.max(...cpDates.map(d => d.getTime())));
            items.push({ type: 'task', d: t_obj, start: tStart, end: tEnd, _doneWithFutureCps: true });
            futureCps.forEach(({ cl, idx }) => {
                const clDate = (cl.dueDate || '').split('T')[0];
                const _cs2 = cl.startDate ? new Date(cl.startDate.split('T')[0]) : new Date(clDate);
                items.push({ type: 'task-checklist', d: cl, taskId: t_obj.id, idx: idx, start: _cs2, end: new Date(clDate) });
            });
        });
    }

    items = applySort(items, timelineSortKey); unscheduledItems = applySort(unscheduledItems, timelineSortKey);
    
    if(items.length === 0 && unscheduledItems.length === 0) {
        return c.innerHTML = html + `<p style="color:var(--text-muted)">${_t('gantt_empty')}</p>`;
    }

    let allDates = [];
    items.forEach(i => { if(i.start) allDates.push(i.start); if(i.end) allDates.push(i.end); });
    appData.timelineMarkers.forEach(m => { if(m.date) allDates.push(new Date(m.date)); });

    let minDate, maxDate;
    if(allDates.length > 0) { minDate = new Date(Math.min(...allDates)); maxDate = new Date(Math.max(...allDates)); } 
    else { minDate = new Date(); maxDate = new Date(minDate.getTime() + 30 * 24 * 60 * 60 * 1000); }
    if(minDate.getTime() === maxDate.getTime()) { maxDate = new Date(minDate.getTime() + 14 * 24 * 60 * 60 * 1000); }
    
    minDate = new Date(minDate.getTime() - (3 * 86400000)); maxDate = new Date(maxDate.getTime() + (3 * 86400000));
    const rawTotalDays = (maxDate - minDate) / (1000 * 60 * 60 * 24); const totalDays = Math.max(rawTotalDays, 1);
    const minDateMs = minDate.getTime(); 
    tlMinDateMs = minDateMs;

    const trackWidth = Math.max(800, totalDays * appData.settings.tlPixelsPerDay);

    let kwHtml = ''; let dayHtml = ''; let bgLinesHtml = ''; let absBandsHtml = '';
    const _absByDate = {};
    (appData.absences || []).forEach(a => { _absByDate[a.date] = a; });
    const todayDateObj = new Date(); todayDateObj.setHours(0,0,0,0); const currentKW = getISOWeek(todayDateObj); const currentKWYear = todayDateObj.getFullYear();
    let iterDate = new Date(minDate); iterDate.setHours(0,0,0,0);
    
    while(iterDate <= maxDate) {
        const ms = iterDate.getTime(); const xPos = ((ms - minDateMs) / 86400000) * appData.settings.tlPixelsPerDay; const dayOfWeek = iterDate.getDay();
        
        if (dayOfWeek === 1) { 
            const kw = getISOWeek(iterDate); const year = iterDate.getFullYear();
            const isCurrentKW = (kw === currentKW && (year === currentKWYear || year === currentKWYear -1 || year === currentKWYear + 1)); 
            const kwColor = isCurrentKW ? 'var(--primary-color)' : 'var(--text-muted)'; const kwBg = isCurrentKW ? 'var(--primary-lightest)' : 'transparent'; const kwFontWeight = isCurrentKW ? 'bold' : 'normal';
            kwHtml += `<div style="position:absolute; left:${xPos}px; top:0; padding-left:4px; font-size:10px; color:${kwColor}; background:${kwBg}; height:16px; border-left:1px solid var(--border-color); white-space:nowrap; z-index:5; font-weight:${kwFontWeight}; width:${7 * appData.settings.tlPixelsPerDay}px; display:flex; align-items:center;">${_t('cw')} ${kw}</div>`;
            bgLinesHtml += `<div style="position:absolute; left:${xPos}px; top:16px; bottom:0; width:1px; background:var(--border-color); z-index:0; pointer-events:none;"></div>`;
        }
        
        if (iterDate.getDate() === 1 || (totalDays < 60 && dayOfWeek === 1)) {
           dayHtml += `<div class="timeline-axis-tick" style="left:${xPos}px; bottom:0; height:4px; transform: translateX(-50%);"></div>`;
           dayHtml += `<div class="timeline-axis-label" style="left:${xPos}px; bottom:4px; font-size:9px; transform: translateX(-50%);">${iterDate.toLocaleDateString(ttLocale(), {day:'2-digit', month:'2-digit'})}</div>`;
        }
        const _iso = iterDate.getFullYear() + '-' + String(iterDate.getMonth()+1).padStart(2,'0') + '-' + String(iterDate.getDate()).padStart(2,'0');
        const _abs = _absByDate[_iso];
        if (_abs) {
            const _c = ttAbsColor(_abs.type);
            absBandsHtml += `<div class="gantt-abs-chip" title="${ttAbsLabel(_abs.type)}${_abs.note ? ' – ' + _abs.note.replace(/"/g,'&quot;') : ''}" onclick="switchView('time')" style="left:${xPos}px; width:${appData.settings.tlPixelsPerDay}px; --abs:${_c};"><i class="fas ${ttAbsIcon(_abs.type)}"></i></div>`;
        }
        iterDate.setDate(iterDate.getDate() + 1);
    }

    let markerPinsHtml = '';
    appData.timelineMarkers.forEach(m => {
        const mDate = new Date(m.date); const xPos = ((mDate - minDateMs) / 86400000) * appData.settings.tlPixelsPerDay;
        if(xPos >= 0 && xPos <= trackWidth) {
            markerPinsHtml += `<div class="timeline-marker" style="left:${xPos}px; top:2px; transform: translateX(-50%); z-index:40;" draggable="true" ondragstart="event.dataTransfer.setData('markerId', '${m.id}');" ondblclick="openMarkerModal('${m.id}')" title="${m.date} - ${m.name}">
                <i class="fas fa-map-marker-alt" style="color:var(--danger); font-size:12px; line-height:12px; filter:drop-shadow(0 1px 1px rgba(0,0,0,0.3));"></i>
                <div style="font-size:9px; line-height:11px; color:var(--danger); background:var(--surface-color); padding:1px 4px; border-radius:4px; border:1px solid var(--danger); margin-top:1px; font-weight:bold; white-space:nowrap;">${m.name}</div>
            </div>`;
        }
    });

    const todayXPos = ((todayDateObj - minDateMs) / 86400000) * appData.settings.tlPixelsPerDay; let todayLineHtml = '';
    if(todayXPos >= 0 && todayXPos <= trackWidth) { todayLineHtml = `<div class="timeline-today-line" style="left:${todayXPos}px; top:20px; bottom:0; z-index:10; width:2px; transform:translateX(-50%);"></div>`; }

    let itemPositions = {}; let renderedIds = []; let rowIndex = 0; let barsHtml = '';
    const ROW_HEIGHT = 32;

    const drawBar = (item, isIndented, color, clickFn, name, isDiamond=false, isComp=false) => {
        const startX = ((item.start - minDate) / 86400000) * appData.settings.tlPixelsPerDay;
        let width = 0; let barStyle = `background:${color};`;

        if (item.hasNoEnd) { width = trackWidth - startX; barStyle = `background: linear-gradient(to right, ${color} 0%, transparent 100%); border: 1px dashed ${color}; border-right: none; border-radius: 6px 0 0 6px; opacity: 0.7;`; } 
        else if (item.hasNoStart) { width = startX; barStyle = `background: linear-gradient(to left, ${color} 0%, transparent 100%); border: 1px dashed ${color}; border-left: none; border-radius: 0 6px 6px 0; opacity: 0.7;`; } 
        else { width = ((item.end - item.start) / 86400000) * appData.settings.tlPixelsPerDay; if(isDiamond || width < 4) width = 4; }

        const finalStartX = item.hasNoStart ? 0 : startX; 
        const entityId = item.d.id;   /* eindeutige Kennung des Elements (für Positionen) */
        const dragId = item.type === 'milestone' ? item.stackId : (item.type === 'task-checklist' ? item.taskId : item.d.id);   /* Eltern-ID fürs Ziehen */
        
        let dragHandles = '';
        let progressPct = 0;
        if(item.type === 'task') progressPct = getTaskProgress(item.d);
        else if(item.type === 'stack') progressPct = getStackProgress(item.d.id).tPct;
        else if(item.type === 'milestone' || item.type === 'task-checklist') progressPct = item.d.done ? 100 : 0;
        
        let progressOverlay = '';
        if(!isDiamond && progressPct > 0) {
            progressOverlay = `<div style="position:absolute; left:0; top:0; bottom:0; width:${progressPct}%; background:rgba(0,0,0,0.25); border-radius:inherit; pointer-events:none; border-right:1px solid rgba(255,255,255,0.4);"></div>`;
        }

        if(!isComp && !isDiamond) {
            dragHandles = `
                <div class="gantt-resize-handle start" onmousedown="startTimelineDrag(event, '${item.type}', '${dragId}', 'start', ${item.idx})" ontouchstart="startTimelineDrag(event, '${item.type}', '${dragId}', 'start', ${item.idx})"></div>
                <div class="gantt-move-handle" onmousedown="startTimelineDrag(event, '${item.type}', '${dragId}', 'move', ${item.idx})" ontouchstart="startTimelineDrag(event, '${item.type}', '${dragId}', 'move', ${item.idx})"></div>
                <div class="gantt-resize-handle end" onmousedown="startTimelineDrag(event, '${item.type}', '${dragId}', 'end', ${item.idx})" ontouchstart="startTimelineDrag(event, '${item.type}', '${dragId}', 'end', ${item.idx})"></div>
            `;
        } else if(!isComp && isDiamond) {
            dragHandles = `<div class="gantt-move-handle" style="inset:0;" onmousedown="startTimelineDrag(event, '${item.type}', '${dragId}', 'move', ${item.idx})" ontouchstart="startTimelineDrag(event, '${item.type}', '${dragId}', 'move', ${item.idx})"></div>`;
        }

        const yCenter = rowIndex * ROW_HEIGHT + (ROW_HEIGHT / 2);
        itemPositions[entityId] = { startX: finalStartX, endX: finalStartX + width, y: yCenter, color: color, name: (item.type==='task'?item.d.projectName : (item.type==='stack'?item.d.name : item.d.title)) };
        renderedIds.push(entityId);

        let paddingLeft = isIndented ? '35px' : '15px';
        let fontWeight = isIndented ? 'normal' : 'bold';
        let itemOpacity = isComp ? 'opacity:0.6; filter:grayscale(50%);' : '';

        let rowHtml = `<div class="gantt-row ${isComp?'is-completed':''}" style="${itemOpacity}; width: ${trackWidth + 220}px;">
            <div class="timeline-left-col" style="font-size:11px; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; padding-left:${paddingLeft}; padding-right:10px; cursor:pointer; font-weight:${fontWeight}; display:flex; align-items:center;" onclick="${clickFn}"><span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis;">${name}</span>${tlRiskIcon(item)}${item.type === 'task-checklist' && item.taskId ? clBookBtnHtml(item.taskId, item.d.id, 'cl-book-cal cl-book-xs') : ''}</div>
            <div style="flex:1; position:relative; height:100%; border-left:1px solid var(--border-color); overflow: hidden;">
                <div class="gantt-bar ${isDiamond?'is-diamond':''}" style="left:${finalStartX}px; width:${isDiamond?'20px':width+'px'}; ${barStyle}" title="${itemPositions[entityId].name} (${progressPct}%)" onclick="${clickFn}">
                    ${progressOverlay}${dragHandles}
                    ${!isDiamond && width > 40 ? `<span style="position:relative; z-index:10; pointer-events:none; font-size:10px;">${itemPositions[entityId].name}</span>` : ''}
                </div>
            </div>
        </div>`;
        
        rowIndex++;
        return rowHtml;
    };
    
    let stacksToRender = new Set();
    items.forEach(item => { if(item.type === 'stack') stacksToRender.add(item.d.id); if(item.type === 'task' && item.d.projectStackId) stacksToRender.add(item.d.projectStackId); });

    stacksToRender.forEach(stackId => {
        const stack = appData.projectStacks.find(s => s.id === stackId); if(!stack) return;
        const isstackComp = stack.status === 'completed'; const sPausedIcon = stack.status === 'paused' ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : '';
        
        let sItem = items.find(i => i.type === 'stack' && i.d.id === stackId);
        if(sItem) { barsHtml += drawBar(sItem, false, 'var(--primary-color)', `openStackModal('${stack.id}')`, `<i class="fas fa-folder" style="color:var(--primary-color); margin-right:5px;"></i> ${sPausedIcon}${stack.name}`, false, isstackComp); } 
        else { 
            let itemOpacity = isstackComp ? 'opacity:0.6; filter:grayscale(50%);' : '';
            barsHtml += `<div class="gantt-row ${isstackComp?'is-completed':''}" style="${itemOpacity}; width: ${trackWidth + 220}px;">
                <div class="timeline-left-col" style="font-size:11px; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; padding-left:15px; padding-right:10px; cursor:pointer; font-weight:bold; display:flex; align-items:center;" onclick="openStackModal('${stack.id}')"><i class="fas fa-folder" style="color:var(--primary-color); margin-right:5px;"></i> ${sPausedIcon}${stack.name}</div>
                <div style="flex:1; border-left:1px solid var(--border-color); overflow: hidden;"></div>
            </div>`;
            rowIndex++;
        }
        
        const sMiles = items.filter(i => i.type === 'milestone' && i.stackId === stack.id); 
        sMiles.forEach(m => { const mPausedIcon = stack.status === 'paused' && !m.d.done ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : ''; barsHtml += drawBar(m, true, 'var(--warning)', `openStackModal('${stack.id}')`, `<i class="fas fa-flag" style="color:var(--warning); margin-right:5px;"></i> ${mPausedIcon}${m.d.title}`, true, isstackComp || m.d.done); });
        
        const sTasks = items.filter(i => i.type === 'task' && i.d.projectStackId === stack.id); 
        sTasks.forEach(t_obj => { 
            let color = 'var(--text-muted)'; if(t_obj.d.stakeholderId) { const sh = appData.stakeholders.find(x => x.id === t_obj.d.stakeholderId); if(sh) color = sh.color; } 
            const tPausedIcon = t_obj.d.isPaused && !isTaskDone(t_obj.d) ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : '';
            barsHtml += drawBar(t_obj, true, color, `openModal('${t_obj.d.id}')`, `<i class="fas fa-tasks" style="color:${color}; margin-right:5px;"></i> ${tPausedIcon}${t_obj.d.projectName}`, false, isTaskDone(t_obj.d)); 

            const tCl = items.filter(i => i.type === 'task-checklist' && i.taskId === t_obj.d.id);
            tCl.forEach(cl => { barsHtml += drawBar(cl, true, color, `openTaskToCheckpoint('${t_obj.d.id}','${cl.d.id}')`, `<i class="fas fa-check-square" style="margin-left:15px; margin-right:5px; color:${color}"></i> ${cl.d.title}`, (cl.start && cl.end && cl.end - cl.start > 0) ? false : true, isTaskDone(t_obj.d) || cl.d.done); });
        });
    });

    items.forEach(item => {
        if(item.type === 'task' && !item.d.projectStackId) {
            let color = 'var(--text-muted)'; if(item.d.stakeholderId) { const sh = appData.stakeholders.find(x => x.id === item.d.stakeholderId); if(sh) color = sh.color; } 
            const tPausedIcon = item.d.isPaused && !isTaskDone(item.d) ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : '';
            barsHtml += drawBar(item, false, color, `openModal('${item.d.id}')`, `<i class="fas fa-file" style="color:${color}; margin-right:5px;"></i> ${tPausedIcon}${item.d.projectName}`, false, isTaskDone(item.d)); 
            const tCl = items.filter(i => i.type === 'task-checklist' && i.taskId === item.d.id);
            tCl.forEach(cl => { barsHtml += drawBar(cl, true, color, `openTaskToCheckpoint('${item.d.id}','${cl.d.id}')`, `<i class="fas fa-check-square" style="margin-left:15px; margin-right:5px; color:${color}"></i> ${cl.d.title}`, (cl.start && cl.end && cl.end - cl.start > 0) ? false : true, isTaskDone(item.d) || cl.d.done); });
        }
    });
    
    function getRenderedEdges(renderedIdsList) {
        let edges = [];
        let renderedSet = new Set(renderedIdsList);

        function getClosestRenderedAncestors(startId) {
            let visited = new Set();
            let queue = [startId];
            let found = new Set();

            while(queue.length > 0) {
                let curr = queue.shift();
                let preds = tempPredecessors[curr] || [];
                for(let p of preds) {
                    if(!visited.has(p)) {
                        visited.add(p);
                        if(renderedSet.has(p)) {
                            found.add(p);
                        } else {
                            queue.push(p); 
                        }
                    }
                }
            }
            return Array.from(found);
        }

        for(let id of renderedIdsList) {
            let ancestors = getClosestRenderedAncestors(id);
            for(let anc of ancestors) {
                edges.push({ from: anc, to: id });
            }
        }
        return edges;
    }

    const visibleEdges = getRenderedEdges(renderedIds);
    
    let defsHtml = ''; let pathsHtml = ''; let markerSet = new Set();
    visibleEdges.forEach(edge => {
        const p1 = itemPositions[edge.from]; const p2 = itemPositions[edge.to];
        if(!p1 || !p2) return;

        const cleanColor = (p1.color || '#ef4444').replace('#', '');
        if (!markerSet.has(cleanColor)) {
            defsHtml += `<marker id="arrow-${cleanColor}" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><polygon points="0 0, 6 3, 0 6" fill="#${cleanColor}"/></marker>`;
            markerSet.add(cleanColor);
        }

        const x1 = p1.endX;   // right edge of source bar
        const y1 = p1.y;
        const x2 = p2.startX; // left edge of target bar
        const y2 = p2.y;
        
        const gapX = Math.abs(x2 - x1);
        const controlDist = Math.max(30, gapX / 2);
        
        // If target is to the right: curve forward; if same or left: loop around
        const pathD = x2 >= x1
            ? `M ${x1} ${y1} C ${x1 + controlDist} ${y1}, ${x2 - controlDist} ${y2}, ${x2} ${y2}`
            : `M ${x1} ${y1} C ${x1 + controlDist} ${y1}, ${x2 - controlDist} ${y2}, ${x2} ${y2}`;

        const safeTargetName = p2.name.replace(/'/g, "\\'");
        pathsHtml += `
            <g class="gantt-link-group" onclick="handleDependencyLinkClick('${safeTargetName}')" title="${_t('gantt_link_title')}">
                <path class="visible-line" d="${pathD}" fill="none" stroke="#${cleanColor}" stroke-width="2" opacity="1" marker-end="url(#arrow-${cleanColor})" />
                <path class="hitbox" d="${pathD}" fill="none" stroke="transparent" stroke-width="15" />
            </g>
        `;
    });

    const totalHeight = rowIndex * ROW_HEIGHT;
    const svgLinesHtml = `<svg width="100%" height="100%" style="overflow:visible;">
        <defs>${defsHtml}</defs>
        <g style="pointer-events:all;">${pathsHtml}</g>
    </svg>`;

    html += `<div style="background:var(--surface-color); border-radius:var(--radius); border: 1px solid var(--border-color); overflow:hidden;">`;

    if(items.length > 0 || appData.timelineMarkers.length > 0) {
        html += `
            <div class="timeline-track-container" style="position: relative;">
                <div style="min-width: ${trackWidth + 220}px; position: relative;">
                    
                    ${absBandsHtml ? `<div class="gantt-abs-strip" style="display:flex; height:24px; position:relative; z-index:31; border-bottom:1px solid var(--border-color);"><div class="timeline-header-col" style="display:flex; align-items:center; padding:0 15px; font-size:9px; font-weight:600; letter-spacing:.08em; text-transform:uppercase; color:var(--text-muted);"><i class="fas fa-plane-departure" style="margin-right:5px;"></i>${_t('absence')}</div><div style="position:relative; width:${trackWidth}px; z-index:1;">${absBandsHtml}</div></div>` : ''}
                    <div style="display: flex; height: 35px; border-bottom: 1px solid var(--border-color); position: relative; z-index: 30; background: var(--surface-color);">
                        <div class="timeline-header-col" style="display: flex; align-items: flex-end; padding: 5px 15px; font-weight: bold; font-size:11px;">${_t('gantt_project_task')}</div>
                        <!-- eigener Stapelkontext (z-index:1): Marker bleiben beim Scrollen UNTER der klebenden Spaltenbeschriftung -->
                        <div style="position: relative; width: ${trackWidth}px; z-index: 1; overflow: hidden;">
                            ${kwHtml}
                            ${dayHtml}
                            ${markerPinsHtml}
                        </div>
                    </div>

                    <div style="position: absolute; top: 35px; bottom: 0; left: 220px; width: ${trackWidth}px; pointer-events: none; z-index: 1;">
                        ${bgLinesHtml}
                        ${todayLineHtml}
                    </div>

                    <div style="position: relative; z-index: 10;" id="timeline-track" ondragover="handleTimelineDragOver(event, ${minDateMs})" ondrop="handleTimelineDrop(event, ${minDateMs})" ondragleave="handleTimelineDragLeave()">
                        <div id="timeline-drag-preview"></div>
                        ${barsHtml}
                    </div>

                    <div style="position: absolute; top: 35px; left: 220px; width: ${trackWidth}px; height: ${totalHeight}px; z-index: 15; pointer-events: none;">
                        ${svgLinesHtml}
                    </div>

                </div>
            </div>`;
    }
    html += `</div>`;

    if(unscheduledItems.length > 0) {
        let unschHtml = `<div style="margin-top: 40px; max-width:900px; margin-left:auto; margin-right:auto; text-align:left;">
            <h3 style="border-bottom:2px solid var(--border-color); padding-bottom:5px; margin-bottom:15px; font-size:16px;">
                <i class="fas fa-inbox" style="color:var(--text-muted); "></i> ${_t('backlog')}
                <span style="font-size:11px; font-weight:normal; color:var(--text-muted); margin-left:10px;">${_t('backlog_tip')}</span>
            </h3><div style="display:flex; flex-wrap:wrap; gap:10px; justify-content: start;">`;
        
        unscheduledItems.forEach(item => {
            let icon = item.type === 'stack' ? 'fa-folder' : 'fa-tasks'; let title = item.type === 'stack' ? item.data.name : item.data.projectName;
            let fn = item.type === 'stack' ? `openStackModal('${item.data.id}')` : `openModal('${item.data.id}')`;
            let isComp = item.type === 'stack' ? item.data.status === 'completed' : isTaskDone(item.data); let isPaused = item.type === 'stack' ? item.data.status === 'paused' : (item.data.isPaused && !isComp);
            let pausedIcon = isPaused ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : ''; let opacity = isComp ? 'opacity:0.6;' : '';

            unschHtml += `<div class="cal-event" style="background:var(--surface-color); border:1px solid var(--border-color); padding:8px 15px; border-radius:20px; cursor:pointer; display:inline-flex; align-items:center; flex-direction:row; box-shadow:var(--shadow); transition:all var(--m-base) var(--m-ease); ${opacity}" onclick="${fn}" onmouseover="this.style.borderColor='var(--primary-color)'" onmouseout="this.style.borderColor='var(--border-color)'"><i class="fas ${icon}" style="color:var(--primary-color); margin-right:8px;"></i><span style="font-weight:bold; white-space:nowrap;">${pausedIcon}${title}</span></div>`;
        });
        unschHtml += `</div></div>`; html += unschHtml;
    }

    c.innerHTML = html;
    setTimeout(scrollToTodayTimeline, 50);
}
