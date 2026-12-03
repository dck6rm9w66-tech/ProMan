/* ProMan · Listenansicht */

function toggleListCol(key, isChecked) { appData.settings.listColumns[key] = isChecked; saveToLocal(true); renderList(document.getElementById('mainContainer')); }

function renderList(c) {
    /* Absturzschutz: bei frisch angelegten Daten fehlt listColumns,
       weil die Nachrüstung nur beim Laden gespeicherter Stände greift. */
    if(!appData.settings.listColumns) appData.settings.listColumns = { assignee: true, stakeholder: true, bucket: false, status: true, priority: true, startDate: false, dueDate: true, recurrence: false, timeSpent: false, description: false, checklist: false, files: false, notes: false, progress: true };
    const cols = appData.settings.listColumns;
    if (cols.risk === undefined) cols.risk = true;   /* neue Spalte „Termin-Risiko" standardmässig sichtbar */
    try {
    let html = `
    <div style="margin-bottom: 15px; display: flex; justify-content: flex-end;">
        <div class="dropdown click-only">
            <button class="secondary" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'block' ? 'none' : 'block'"><i class="fas fa-columns"></i> ${t('col_adjust')}</button>
            <div class="dropdown-content" style="padding:15px; width:220px; right:0; max-height:400px; overflow-y:auto; display:none; z-index:1000;" onclick="event.stopPropagation()">
                <div style="font-size:11px; font-weight:bold; color:var(--text-muted); margin-bottom:10px; border-bottom:1px solid var(--border-color); padding-bottom:5px;">${t('master_data')}</div>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;"><input type="checkbox" ${cols.assignee?'checked':''} onchange="toggleListCol('assignee', this.checked)"> ${t('user')}</label>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;"><input type="checkbox" ${cols.stakeholder?'checked':''} onchange="toggleListCol('stakeholder', this.checked)"> ${_t('col_stakeholder')}</label>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;"><input type="checkbox" ${cols.bucket?'checked':''} onchange="toggleListCol('bucket', this.checked)"> ${_t('col_bucket_cat')}</label>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;"><input type="checkbox" ${cols.status?'checked':''} onchange="toggleListCol('status', this.checked)"> ${_t('wf_grp_status')}</label>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:15px; cursor:pointer;"><input type="checkbox" ${cols.priority?'checked':''} onchange="toggleListCol('priority', this.checked)"> ${_t('prio_title')}</label>
                
                <div style="font-size:11px; font-weight:bold; color:var(--text-muted); margin-bottom:10px; border-bottom:1px solid var(--border-color); padding-bottom:5px;">${t('planning')}</div>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;"><input type="checkbox" ${cols.startDate?'checked':''} onchange="toggleListCol('startDate', this.checked)"> ${t('start_date')}</label>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;"><input type="checkbox" ${cols.dueDate?'checked':''} onchange="toggleListCol('dueDate', this.checked)"> ${t('due_date')}</label>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;"><input type="checkbox" ${cols.risk?'checked':''} onchange="toggleListCol('risk', this.checked)"> ${_t('hw_w_fc_risk')}</label>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;"><input type="checkbox" ${cols.recurrence?'checked':''} onchange="toggleListCol('recurrence', this.checked)"> ${t('recurrence')}</label>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;"><input type="checkbox" ${cols.timeSpent?'checked':''} onchange="toggleListCol('timeSpent', this.checked)"> ${_t('col_time_bar')}</label>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:15px; cursor:pointer;"><input type="checkbox" ${cols.progress?'checked':''} onchange="toggleListCol('progress', this.checked)"> ${_t('col_progress_bar')}</label>

                <div style="font-size:11px; font-weight:bold; color:var(--text-muted); margin-bottom:10px; border-bottom:1px solid var(--border-color); padding-bottom:5px;">${t('details')}</div>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;"><input type="checkbox" ${cols.description?'checked':''} onchange="toggleListCol('description', this.checked)"> ${t('notes')}</label>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;"><input type="checkbox" ${cols.checklist?'checked':''} onchange="toggleListCol('checklist', this.checked)"> ${t('checklist')}</label>
                <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;"><input type="checkbox" ${cols.files?'checked':''} onchange="toggleListCol('files', this.checked)"> ${t('files')}</label>
                <label style="display:flex; align-items:center; gap:8px; cursor:pointer;"><input type="checkbox" ${cols.notes?'checked':''} onchange="toggleListCol('notes', this.checked)"> ${t('history')}</label>
            </div>
        </div>
    </div>
    <div style="overflow-x:auto; padding-bottom:150px;"><table class="data-table wk-list-table"><thead><tr>`;
    
    if(cols.assignee) html += `<th width="50"></th>`;
    html += `<th onclick="toggleSort('projectName')">${t('list_task_stack')} ${getSortIcon('projectName')}</th>`;
    if(cols.stakeholder) html += `<th onclick="toggleSort('stakeholderId')">${_t('col_stakeholder')} ${getSortIcon('stakeholderId')}</th>`;
    if(cols.bucket) html += `<th onclick="toggleSort('bucket')">${_t('col_bucket')} ${getSortIcon('bucket')}</th>`;
    if(cols.status) html += `<th onclick="toggleSort('status')">${_t('wf_grp_status')} ${getSortIcon('status')}</th>`;
    if(cols.priority) html += `<th onclick="toggleSort('priority')">${_t('col_prio_short')} ${getSortIcon('priority')}</th>`;
    if(cols.startDate) html += `<th onclick="toggleSort('startDate')">${t('start_date')} ${getSortIcon('startDate')}</th>`;
    if(cols.dueDate) html += `<th onclick="toggleSort('dueDate')">${t('due_date')} ${getSortIcon('dueDate')}</th>`;
    if(cols.risk) html += `<th onclick="toggleSort('risk')">${_t('hw_w_fc_risk')} ${getSortIcon('risk')}</th>`;
    if(cols.recurrence) html += `<th>${t('recurrence')}</th>`;
    if(cols.timeSpent) html += `<th width="150">${t('list_time')}</th>`;
    if(cols.progress) html += `<th width="150">${t('list_prog')}</th>`;
    if(cols.description) html += `<th>${t('notes')}</th>`;
    if(cols.checklist) html += `<th>${_t('sr_checklist')}</th>`;
    if(cols.files) html += `<th>${t('list_files')}</th>`;
    if(cols.notes) html += `<th>${t('history')}</th>`;
    html += `<th class="wk-list-acts-th" width="84"></th>`;   /* Zeit buchen · Abschliessen */
    
    html += `</tr></thead><tbody>`;
    
    let filteredTasks = getFilteredTasks(); const stacks = getFilteredStacks();
    if (listSort.key === 'risk') sortByRisk(stacks, riskOfStack);   /* Stacks ebenfalls nach ihrer Risikostufe */
    /* Abgeschlossene Aufgaben mit zukünftigen, offenen Checkpunkten trotz Filter aufnehmen */
    if(appData.settings.globalHideCompleted) {
        const _todayIso = ttTodayIso();
        const _extra = appData.tasks.filter(t_obj => isTaskDone(t_obj)
            && !filteredTasks.some(ft => ft.id === t_obj.id)
            && (t_obj.checklist || []).some(cl => !cl.done && (cl.dueDate || '').split('T')[0] >= _todayIso));
        if(_extra.length) filteredTasks = filteredTasks.concat(_extra);
    }
    let middleColSpan = 0; if(cols.stakeholder) middleColSpan++; if(cols.bucket) middleColSpan++; if(cols.status) middleColSpan++; if(cols.priority) middleColSpan++; if(cols.startDate) middleColSpan++; if(cols.dueDate) middleColSpan++; if(cols.risk) middleColSpan++; if(cols.recurrence) middleColSpan++;
    let endColSpan = 0; if(cols.timeSpent) endColSpan++; if(cols.progress) endColSpan++; if(cols.description) endColSpan++; if(cols.checklist) endColSpan++; if(cols.files) endColSpan++; if(cols.notes) endColSpan++;

    const _yaList = yaBuckets();
    stacks.forEach(stack => {
        const _yaStart = html.length, _yaY = yaPastYear('stack', stack);
        let sTasks = filteredTasks.filter(t_obj => t_obj.projectStackId === stack.id);
        const sp = getStackProgress(stack.id); const sh = appData.stakeholders.find(s => s.id === stack.stakeholderId);
        const shBadge = sh ? `<span class="stakeholder-badge" style="background:${sh.color}; margin-left:10px; margin-bottom:0;">${sh.name}</span>` : '';
        const bucketText = stack.bucket ? `<span class="badge" style="margin-left:10px; background:var(--border-color); color:var(--text-main); font-weight:normal;">${stack.bucket}</span>` : '';
        let badge = ''; if(stack.status==='completed') badge=`<span class="badge low" style="margin-left:5px;">${t('col_completed')}</span>`; 
        const lockedIcon = isEntityLocked(stack.id) ? '<i class="fas fa-lock" style="color:var(--text-muted); font-size:12px; margin-right:6px;" title="' + _t('lock_title') + '"></i>' : '';

        html += `<tr class="table-row-group clickable-row wk-list-stack ${stack.status==='completed' ? 'is-completed' : ''}" onclick="openStackModal('${stack.id}')">`;
        if(cols.assignee) html += `<td data-c="assignee" data-label="${_t('dl_assignee')}">${getAvatarHtml(stack.assigneeId, 'avatar-sm')}</td>`;
        
        let kwBadge = ''; if(stack.dueDate) { const kw = getISOWeek(new Date(stack.dueDate)); kwBadge = `<span style="font-size:10px; color:var(--primary-color); border:1px solid var(--primary-light); padding:1px 4px; border-radius:3px; margin-left:10px;">${_t('cw')} ${kw}</span>`; }

        html += `<td data-c="name" data-label="${_t('dl_projektstack')}" colspan="${middleColSpan + 1}"><b><i class="fas fa-folder" style="color:var(--primary-color)"></i> ${lockedIcon}${stack.status === 'paused' ? `<i class="fas fa-pause wk-paused-ic" style="color:var(--warning); margin-right:6px;" title="${_t('paused')}"></i>` : ''}${stack.name}</b> ${doneRatingHtml('stack', stack)} ${shBadge} ${bucketText} ${badge} <span style="font-size:12px; color:var(--text-muted); margin-left:10px;">${stack.startDate ? fmtDate(stack.startDate) + ' – ' : ''}${stack.dueDate ? fmtDate(stack.dueDate) : '–'} ${kwBadge}</span>${cols.risk ? ' ' + riskChipHtml(riskOfStack(stack)) : ''}</td>`;
        
        if(endColSpan > 0) {
            html += `<td data-c="overview" data-label="${_t('dl_uebersicht')}" colspan="${endColSpan}" style="padding: 5px 15px;">`;
            if(cols.progress) { html += `<div style="font-size:10px; color:var(--primary-color); font-weight:bold;">${t('tasks')} (${sp.tPct}%)</div>${generateProgressBarHTML(sp.tPct)}<div style="font-size:10px; color:var(--primary-color); font-weight:bold; margin-top:2px;">${t('milestones')} (${sp.mPct}%)</div>${generateProgressBarHTML(sp.mPct, false)}`; } 
            else { html += `<span style="font-size:11px; color:var(--text-muted);"><i>-</i></span>`; }
            html += `</td>`;
        }
        html += `<td data-c="acts" data-label="">${wkActsHtml('stack', stack.id)}</td>`;
        html += `</tr>`;
        if(sTasks.length > 0) sortArray(sTasks).forEach(task => { html += generateListRow(task, true); });
        if (_yaY) { _yaList.add(_yaY, html.slice(_yaStart)); html = html.slice(0, _yaStart); }
    });
    
    const _yaAllStandalone = sortArray(filteredTasks.filter(t_obj => !t_obj.projectStackId));
    _yaAllStandalone.filter(tk => yaPastYear('task', tk)).forEach(tk => _yaList.add(yaPastYear('task', tk), generateListRow(tk, false)));
    const standalone = _yaAllStandalone.filter(tk => !yaPastYear('task', tk));
    const _yaTotalCols = 1 + (cols.assignee?1:0) + middleColSpan + endColSpan + 1;
    if(standalone.length > 0) { 
        let totalCols = 1 + (cols.assignee?1:0) + middleColSpan + endColSpan + 1;
        html += `<tr class="table-row-group wk-list-group"><td data-c="group" data-label="${_t('dl_gruppierung')}" colspan="${totalCols}"><b><i class="fas fa-tasks"></i> ${t('standalone_tasks')}</b></td></tr>`; 
        standalone.forEach(task => { html += generateListRow(task, false); }); 
    }
    html += `</tbody>`;
    _yaList.years().forEach(y => { const b = _yaList.get(y); html += yaTbodyHtml('list', y, yaLabelDone(b.n), _yaTotalCols, b.html); });
    c.innerHTML = html + `</table></div>`;
    
    document.addEventListener('click', function closeListFilter(e) {
        if(!e.target.closest('.dropdown.click-only')) { const dd = document.querySelector('.dropdown.click-only .dropdown-content'); if(dd) dd.style.display = 'none'; document.removeEventListener('click', closeListFilter); }
    });
    } catch (err) {
        console.error('renderList error:', err);
        c.innerHTML = `<div style="padding:40px; text-align:center; color:var(--text-muted);"><i class="fas fa-triangle-exclamation" style="font-size:28px; color:var(--warning); display:block; margin-bottom:12px;"></i><b style="color:var(--text-main);">${_t('list_load_fail')}</b><div style="margin-top:6px; font-size:13px;">${(err && err.message) ? err.message : ''}</div><button style="margin-top:16px;" onclick="switchView(&#39;kanban&#39;)">Zur Kanban-Ansicht</button></div>`;
    }
}

function generateListRow(task, isIndented) {
    const cols = appData.settings.listColumns; const progress = getTaskProgress(task); const st = appData.statuses.find(s => s.id === task.status); const sh = appData.stakeholders.find(s => s.id === task.stakeholderId);
    let rHtml = `<tr class="clickable-row wk-list-task${isIndented ? ' in-stack' : ''} ${isTaskDone(task) ? 'is-completed' : ''}" onclick="openModal('${task.id}')">`;
    let indentStyle = isIndented && window.innerWidth > 768 ? 'padding-left:30px;' : '';
    
    if(cols.assignee) { rHtml += `<td data-c="assignee" data-label="${_t('dl_benutzer')}" style="${indentStyle}">${getAvatarHtml(task.assigneeId, 'avatar-sm')}</td>`; indentStyle = ''; }
    
    let pausedIcon = task.isPaused && !isTaskDone(task) ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;" title="' + _t('paused') + '"></i>' : '';
    const lockedIcon = isEntityLocked(task.id) ? '<i class="fas fa-lock" style="color:var(--text-muted); font-size:10px; margin-right:4px;" title="' + _t('locked') + '"></i>' : '';
    rHtml += `<td data-c="name" data-label="${_t('dl_aufgabenname')}" style="${indentStyle}"><b>${lockedIcon}${pausedIcon}${task.projectName}</b>${doneRatingHtml('task', task)}</td>`;
    
    if(cols.stakeholder) rHtml += `<td data-c="stakeholder"${sh ? '' : ' data-empty="1"'} data-label="${_t('dl_stakeholder')}">${sh ? `<span class="stakeholder-badge" style="background:${sh.color}; margin:0;">${sh.name}</span>` : '-'}</td>`;
    if(cols.bucket) rHtml += `<td data-c="bucket"${task.bucket ? '' : ' data-empty="1"'} data-label="${_t('dl_bucket')}"><span style="font-size:12px; color:var(--text-muted);">${task.bucket || '-'}</span></td>`;
    if(cols.status) rHtml += `<td data-c="status" data-label="${_t('dl_status')}">${st ? (statusTitle(st)) : '-'}</td>`;
    if(cols.priority) rHtml += `<td data-c="priority" data-label="${_t('dl_prioritaet')}">${({high:_t('prio_high'),medium:_t('prio_med'),low:_t('prio_low')})[task.priority] || task.priority}</td>`;
    if(cols.startDate) rHtml += `<td data-c="start"${task.startDate ? '' : ' data-empty="1"'} data-label="${_t('dl_startdatum')}"><span style="font-size:12px; color:var(--text-muted);"><i class="far fa-calendar"></i> ${task.startDate ? fmtDate(task.startDate) : '-'}</span></td>`;
    
    let kwBadge = ''; if(task.dueDate) { const kw = getISOWeek(new Date(task.dueDate)); kwBadge = `<div style="font-size:9px; color:var(--primary-color); border:1px solid var(--primary-light); padding:1px 3px; border-radius:3px; display:inline-block; margin-top:2px;">${_t('cw')} ${kw}</div>`; }
    if(cols.dueDate) rHtml += `<td data-c="due"${task.dueDate ? '' : ' data-empty="1"'} data-label="${_t('dl_faelligkeit')}"><span style="font-size:12px; display:block;"><i class="far fa-calendar-alt"></i> ${task.dueDate ? fmtDate(task.dueDate) : '-'}</span>${kwBadge}</td>`;
    if(cols.risk) { const _rk = riskOfTask(task); rHtml += `<td data-c="risk"${_rk ? '' : ' data-empty="1"'} data-label="${_t('hw_w_fc_risk')}">${_rk ? riskChipHtml(_rk) : '-'}</td>`; }
    
    if(cols.recurrence) { const recMap = {none: '-', daily: t('daily'), weekly: t('weekly'), monthly: t('monthly'), yearly: t('yearly'), custom: t('custom')}; rHtml += `<td data-c="rec"${(!task.recurrence || task.recurrence === 'none') ? ' data-empty="1"' : ''} data-label="${_t('dl_wiederholung')}"><span style="font-size:11px;">${recMap[task.recurrence] || '-'}</span></td>`; }

    if(cols.timeSpent) {
        const est = parseFloat(task.estimatedTime||0); const spent = parseFloat(task.spentTime||0);
        let pct = est > 0 ? (spent / est) * 100 : (spent > 0 ? 100 : 0); const isOver = pct > 100; if(pct > 100) pct = 100;
        rHtml += `<td data-c="time" data-label="${_t('dl_aufwand')}"><div style="font-size:10px; color:var(--text-muted); display:flex; justify-content:space-between; margin-bottom:2px;"><span>${fmtH(spent)}</span><span>${fmtH(est)}</span></div><div class="time-pb-container" style="margin-top:0;"><div class="time-pb-spent ${isOver?'over':''}" style="width:${pct}%"></div></div></td>`;
    }

    if(cols.progress) rHtml += `<td data-c="progress" data-label="${_t('dl_fortschritt')}"><div class="list-progress-cell" style="display:flex; align-items:center; gap:8px; width:100%; min-width:110px;"><span style="flex:1 1 auto; min-width:60px; display:block;">${generateProgressBarHTML(progress)}</span><small style="flex:0 0 auto; min-width:32px; text-align:right;">${progress}%</small></div></td>`;
    if(cols.description) { const desc = task.description ? (task.description.replace(/<[^>]*>?/gm, '').substring(0,50)+'...') : '-'; rHtml += `<td data-c="desc"${task.description && task.description.replace(/<[^>]*>?/gm, '').trim() ? '' : ' data-empty="1"'} data-label="${_t('dl_notizen')}"><span style="font-size:11px; color:var(--text-muted);">${desc}</span></td>`; }
    if(cols.checklist) { const cl = task.checklist || []; const clDone = cl.filter(c=>c.done).length;
        let cpExtra = '';
        /* Bei abgeschlossenen Aufgaben die offenen, zukünftigen Checkpunkte lesbar auflisten */
        if(isTaskDone(task)) {
            const _todayIso = ttTodayIso();
            const futureCps = cl.filter(c => !c.done && (c.dueDate || '').split('T')[0] >= _todayIso);
            if(futureCps.length) cpExtra = `<div style="margin-top:4px; display:flex; flex-direction:column; gap:2px;">` + futureCps.map(c => `<span style="font-size:11px; color:var(--text-main);"><i class="far fa-square" style="color:var(--primary-color); margin-right:4px;"></i>${escapeHtml ? escapeHtml(c.title) : c.title}${c.dueDate ? ` <span style="color:var(--text-muted);">(${(c.dueDate||'').split('T')[0]})</span>` : ''}</span>`).join('') + `</div>`;
        }
        rHtml += `<td data-c="checklist"${cl.length ? '' : ' data-empty="1"'} data-label="${_t('dl_checkliste')}"><span style="font-size:11px; color:var(--text-muted);"><i class="fas fa-check-square"></i> ${clDone}/${cl.length}</span>${cpExtra}</td>`; }
    if(cols.files) { const files = task.files || []; rHtml += `<td data-c="files"${files.length ? '' : ' data-empty="1"'} data-label="${_t('dl_dateien')}"><span style="font-size:11px; color:var(--text-muted);"><i class="fas fa-paperclip"></i> ${files.length}</span></td>`; }
    if(cols.notes) { const notes = task.notes ? (task.notes.length > 50 ? task.notes.substring(0,50)+'...' : task.notes) : '-'; rHtml += `<td data-c="history"${task.notes ? '' : ' data-empty="1"'} data-label="${_t('dl_historie')}"><span style="font-size:11px; color:var(--text-muted);" title="${task.notes}">${notes}</span></td>`; }
    
    rHtml += `<td data-c="acts" data-label="">${wkActsHtml('task', task.id)}</td>`;
    rHtml += `</tr>`; return rHtml;
}
