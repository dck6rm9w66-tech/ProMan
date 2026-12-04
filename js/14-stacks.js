/* ProMan · Stacks: Dialog und Ansicht */

function switchStackTab(tabId, btn) {
    const modal = document.getElementById('stackModal');
    modal.querySelectorAll('.stack-tab-btn').forEach(el => el.classList.remove('active'));
    modal.querySelectorAll('.modal-tab-content').forEach(el => { el.style.display = 'none'; el.classList.remove('active'); });
    if(btn) btn.classList.add('active');
    const target = document.getElementById(tabId);
    if(target) { target.classList.add('active'); target.style.display = 'flex'; }
}

function openStackModal(id = null) {
    document.getElementById('stackModal').classList.add('active');
    // Reset to first tab
    switchStackTab('stab-general', document.querySelector('#stackModal .stack-tab-btn'));
    const container = document.getElementById('s_checklist_container'); container.innerHTML = '';
    const tasksContainer = document.getElementById('s_tasks_container'); tasksContainer.innerHTML = '';
    
    ['s_id','s_name','s_start_date','s_start_time','s_due_date','s_due_time', 's_history', 's_assignee', 's_stakeholder', 's_bucket', 's_target_budget'].forEach(elId => { const el = document.getElementById(elId); if(el) el.value = ''; });
    { const _sl = document.getElementById('s_currency_label'); if(_sl) _sl.textContent = getGlobalCurrency(); }
    { const _sbs = document.getElementById('s_budget_summary'); if(_sbs) { _sbs.style.display = 'none'; _sbs.innerHTML = ''; } }
    document.getElementById('s_notes_rte').innerHTML = '';
    document.getElementById('s_assignee').innerHTML = `<option value="" data-i18n="nobody">${t('nobody')}</option>` + appData.users.map(u => `<option value="${u.id}">${u.name}</option>`).join('');
    document.getElementById('s_stakeholder').innerHTML = `<option value="" data-i18n="no_stakeholder">${t('no_stakeholder')}</option>` + appData.stakeholders.map(sh => `<option value="${sh.id}">${sh.name}</option>`).join('');
    document.getElementById('s_bucket').innerHTML = `<option value="" data-i18n="no_bucket">${t('no_bucket')}</option>` + appData.buckets.map(b => `<option value="${b}">${b}</option>`).join('');
    { const _ss = document.getElementById('s_status');
      if (_ss) { const _cur = id ? ((appData.projectStacks.find(x => x.id === id) || {}).status || 'active') : 'active';
        _ss.innerHTML = [['active', t('stack_status_active')], ['paused', _t('status_paused')], ['completed', t('stack_status_completed')]]
            .map(([v, l]) => `<option value="${v}" ${v === _cur ? 'selected' : ''}>${l}</option>`).join(''); } }

    const actionsContainer = document.getElementById('stack_header_actions'); let actionsHtml = '';

    if (id) {
        document.getElementById('stackModalTitle').innerText = t('s_edit');   /* wird unten durch den Stack-Namen ersetzt */ { const _pr = document.getElementById('s_preset_row'); if(_pr) _pr.style.display='none'; }
        document.getElementById('btnDeleteStack').style.display = 'block'; document.getElementById('dropdownShareStack').style.display = 'block';
        { const _bat = document.getElementById('btnAddExistingTaskToStack'); if(_bat) _bat.style.display = 'inline-flex'; }
        const s = appData.projectStacks.find(x => x.id === id);
        
        let sStartDate = '', sStartTime = '';
        if(s.startDate) { if(s.startDate.includes('T')) [sStartDate, sStartTime] = s.startDate.split('T'); else sStartDate = s.startDate; }

        let sDueDate = '', sDueTime = '';
        if(s.dueDate) { if(s.dueDate.includes('T')) [sDueDate, sDueTime] = s.dueDate.split('T'); else sDueDate = s.dueDate; }

        document.getElementById('s_id').value = s.id; document.getElementById('s_name').value = s.name || ''; document.getElementById('stackModalTitle').innerText = s.name || t('s_edit'); 
        document.getElementById('s_start_date').value = sStartDate; document.getElementById('s_start_time').value = sStartTime;
        document.getElementById('s_due_date').value = sDueDate; document.getElementById('s_due_time').value = sDueTime;
        document.getElementById('s_notes_rte').innerHTML = s.notes || ''; document.getElementById('s_history').value = s.history || ''; document.getElementById('s_assignee').value = s.assigneeId || ''; document.getElementById('s_stakeholder').value = s.stakeholderId || ''; document.getElementById('s_bucket').value = s.bucket || '';
        document.getElementById('s_target_budget').value = s.targetBudget || ''; { const _sl = document.getElementById('s_currency_label'); if(_sl) _sl.textContent = getGlobalCurrency(); }
        { const _sbs = document.getElementById('s_budget_summary'); if(_sbs) { const _bh = buildBudgetSummaryHtml(s.targetBudget, getGlobalCurrency(), getStackConsumedBudget(s)); _sbs.innerHTML = _bh; _sbs.style.display = _bh ? 'block' : 'none'; } }
        
        const isCompleted = s.status === 'completed'; const isPaused = s.status === 'paused';
        if(!isCompleted) {
            actionsHtml += `<button class="secondary pm-complete-btn" onclick="setStackStatus('${s.id}', 'completed')"><i class="fas fa-check"></i> <span>${t('btn_complete')}</span></button>`;
        } else { actionsHtml += `<button class="secondary pm-complete-btn is-reopen" onclick="setStackStatus('${s.id}', 'active')"><i class="fas fa-rotate-left"></i> <span>${t('btn_reopen')}</span></button>`; }

        renderInteractiveRating('s_interactive_rating', s.rating);
        if(s.checklist) s.checklist.forEach(c => { 
            const div = document.createElement('div'); div.className = 'checklist-item'; 
            div.setAttribute('data-id', c.id);
            div.innerHTML = buildChecklistItemHTML(c.title, c.done, c.dueDate, c.assigneeId, c.id, c.startDate || '', (c.duration !== undefined ? c.duration : null), !!c.allDay); 
            addModalClDragHandlers(div); container.appendChild(div); 
        });
        
        renderStackTasksContainer(id);
        updateDepDisplay();
    } else {
        document.getElementById('stackModalTitle').innerText = t('s_new'); document.getElementById('btnDeleteStack').style.display = 'none'; document.getElementById('dropdownShareStack').style.display = 'none';
        { const _bat = document.getElementById('btnAddExistingTaskToStack'); if(_bat) _bat.style.display = 'none'; }
        renderInteractiveRating('s_interactive_rating', null); tasksContainer.innerHTML = `<span style="font-size:12px; color:var(--text-muted)">${_t('no_tasks_yet')}</span>`;
        document.getElementById('s_deps_display').innerHTML = _t('ui_no_deps');
        populatePresetPicker('stack');
        /* Standard-Voreinstellung (Preset) für neue Stacks anwenden */
        const _sp = (appData.stackPresets || []).find(p => p.isDefault);
        if (_sp) {
            const _ssh = document.getElementById('s_stakeholder'); if (_ssh && _sp.stakeholderId) _ssh.value = _sp.stakeholderId;
            const _sbk = document.getElementById('s_bucket'); if (_sbk && _sp.bucket) _sbk.value = _sp.bucket;
            if (_sp.note) { const _srte = document.getElementById('s_notes_rte'); if (_srte) _srte.innerHTML = _sp.note.replace(/\n/g, '<br>'); }
            if (_sp.checklist && _sp.checklist.length) {
                const _scont = document.getElementById('s_checklist_container');
                _presetClNorm(_sp.checklist).forEach(ci => {
                    const div = document.createElement('div'); div.className = 'checklist-item';
                    const nid = generateId(); div.setAttribute('data-id', nid);
                    div.innerHTML = buildChecklistItemHTML(ci.title, false, '', '', nid, '', ci.duration || null);
                    addModalClDragHandlers(div); _scont.appendChild(div);
                });
            }
        }
    }
    actionsContainer.innerHTML = actionsHtml;
}
/* Haelt den Modal-Titel mit dem eingegebenen Namen synchron, damit in jedem Tab
   sichtbar bleibt, welche Aufgabe bzw. welcher Stack bearbeitet wird. */
function syncModalTitle(titleElId, value, fallbackKey) {
    const el = document.getElementById(titleElId);
    if (!el) return;
    const v = (value || '').trim();
    el.innerText = v || t(fallbackKey);
}

function renderStackTasksContainer(stackId) {
    const tasksContainer = document.getElementById('s_tasks_container');
    if(!tasksContainer) return;
    tasksContainer.innerHTML = '';
    const sTasks = appData.tasks.filter(t_obj => t_obj.projectStackId === stackId);
    if(sTasks.length === 0) { tasksContainer.innerHTML = `<span style="font-size:12px; color:var(--text-muted)">${_t('no_tasks_assigned')}</span>`; return; }
    sTasks.forEach(t_obj => {
        const st = appData.statuses.find(x => x.id === t_obj.status); const progress = getTaskProgress(t_obj);
        const div = document.createElement('div'); div.style.cssText = "display:flex; justify-content:space-between; align-items:center; background:var(--bg-color); padding:8px 12px; border-radius:4px; font-size:13px; border:1px solid var(--border-color);";
        let tPausedIcon = t_obj.isPaused && !isTaskDone(t_obj) ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : '';
        if(isTaskDone(t_obj)) div.classList.add('is-completed');
        div.innerHTML = `<div style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-right:10px;"><b>${tPausedIcon}${t_obj.projectName}</b> <span style="color:var(--text-muted); font-size:11px;">(${st? (st.id==='done'?t('col_completed'):st.title) :''})</span></div><div style="width:100px; margin:0 15px; flex-shrink:0;">${generateProgressBarHTML(progress)}</div><div style="display:flex; gap:6px; flex-shrink:0;"><button class="secondary btn-sm" onclick="closeStackModal(); openModal('${t_obj.id}')"><i class="fas fa-external-link-alt"></i> ${_t('open')}</button><button class="secondary icon-btn" onclick="removeTaskFromStack('${t_obj.id}')" title="${t('s_remove_from_stack')}" aria-label="${t('s_remove_from_stack')}"><i class="fas fa-unlink"></i></button></div>`;
        tasksContainer.appendChild(div);
    });
}
function closeStackModal() { document.getElementById('stackModal').classList.remove('active'); }
function removeTaskFromStack(taskId) {
    const task = appData.tasks.find(t_obj => t_obj.id === taskId);
    if(!task) return;
    const stackId = task.projectStackId;
    task.projectStackId = '';
    saveToLocal();
    renderStackTasksContainer(stackId);
    showToast(t('s_task_removed_from_stack').replace('{n}', task.projectName || ''));
}

/* Bestehende aktive Aufgabe zu einem Stack hinzufügen (Tab "Aufgaben" im Stack-Modal) */
let addTaskToStackId = null;
function openAddTaskToStackModal() {
    const stackId = document.getElementById('s_id').value;
    if(!stackId) return;
    addTaskToStackId = stackId;
    const search = document.getElementById('addTaskToStackSearchInput'); if(search) search.value = '';
    document.getElementById('addTaskToStackModal').classList.add('active');
    renderAddTaskToStackList();
}
function closeAddTaskToStackModal() {
    document.getElementById('addTaskToStackModal').classList.remove('active');
}
function renderAddTaskToStackList() {
    const q = (document.getElementById('addTaskToStackSearchInput').value || '').toLowerCase();
    const container = document.getElementById('addTaskToStackListContainer');
    const candidates = appData.tasks.filter(t_obj => !isTaskDone(t_obj) && t_obj.projectStackId !== addTaskToStackId && (!q || (t_obj.projectName || '').toLowerCase().includes(q)));

    if(candidates.length === 0) { container.innerHTML = `<p style="font-size:12px; color:var(--text-muted); padding:10px;">${t('s_no_active_tasks')}</p>`; return; }

    let html = '';
    candidates.forEach(t_obj => {
        const stack = appData.projectStacks.find(x => x.id === t_obj.projectStackId);
        const pausedIcon = t_obj.isPaused ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : '';
        const contextLabel = stack ? `<i class="fas fa-folder"></i> ${escapeHtml(stack.name)}` : t('standalone_tasks');
        html += `<div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 10px; border-bottom:1px solid var(--border-color);">
            <div style="flex:1; overflow:hidden; min-width:0;">
                <div style="font-weight:bold; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"><i class="fas fa-tasks" style="color:var(--primary-color); margin-right:6px;"></i>${pausedIcon}${escapeHtml(t_obj.projectName)}</div>
                <div style="font-size:11px; color:var(--text-muted); margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${contextLabel}</div>
            </div>
            <button class="secondary icon-btn" style="flex-shrink:0;" onclick="addExistingTaskToStack('${t_obj.id}')" title="${t('add')}"><i class="fas fa-plus"></i></button>
        </div>`;
    });
    container.innerHTML = html;
}
function addExistingTaskToStack(taskId) {
    const task = appData.tasks.find(t_obj => t_obj.id === taskId);
    const stackId = addTaskToStackId;
    if(!task || !stackId) return;
    task.projectStackId = stackId;
    saveToLocal();
    renderAddTaskToStackList();
    renderStackTasksContainer(stackId);
    showToast(t('s_task_added_to_stack').replace('{n}', task.projectName || ''));
}
function addStackChecklistItem() { 
    const div = document.createElement('div'); div.className = 'checklist-item'; 
    const newId = generateId(); div.setAttribute('data-id', newId);
    div.innerHTML = buildChecklistItemHTML(_t('new_milestone'), false, '', '', newId); 
    addModalClDragHandlers(div); document.getElementById('s_checklist_container').appendChild(div); 
}
function saveStack() {
    try {
        const id = document.getElementById('s_id').value || generateId(); if(!document.getElementById('s_name').value.trim()) return showToast(_t('need_project_name'), "error");
        
        const existingStack = appData.projectStacks.find(x => x.id === id);
        
        const checklist = readChecklistFromModal('#s_checklist_container');

        // Diff Checklist für Historie
        let finalHistory = document.getElementById('s_history').value;
        if (existingStack && existingStack.checklist) {
            checklist.forEach(newItem => {
                if (newItem.done) {
                    const oldItem = existingStack.checklist.find(c => c.id === newItem.id);
                    if (oldItem && !oldItem.done) {
                        const msg = getHistoryTimestamp() + _tf('hist_ms_done', { n: newItem.title });
                        finalHistory = finalHistory ? finalHistory + '\n' + msg : msg;
                    }
                }
            });
        }

        const sData = { 
            id, name: document.getElementById('s_name').value, 
            startDate: getCombinedDateTime('s_start_date', 's_start_time'), 
            dueDate: getCombinedDateTime('s_due_date', 's_due_time'), 
            notes: document.getElementById('s_notes_rte').innerHTML, history: finalHistory, assigneeId: document.getElementById('s_assignee').value, stakeholderId: document.getElementById('s_stakeholder').value, bucket: document.getElementById('s_bucket').value, checklist: checklist, predecessors: tempPredecessors[id] || [],
            targetBudget: document.getElementById('s_target_budget').value !== '' ? parseFloat(document.getElementById('s_target_budget').value) : null
        };
        
        if(sData.startDate) checkWorkdayWarning(sData.startDate, sData.name);
        if(sData.dueDate) checkWorkdayWarning(sData.dueDate, sData.name);
        
        const idx = appData.projectStacks.findIndex(x => x.id === id);
        if (idx > -1) { 
            sData.status = appData.projectStacks[idx].status; sData.completedAt = appData.projectStacks[idx].completedAt; sData.ratingCount = appData.projectStacks[idx].ratingCount || 0; sData.rating = appData.projectStacks[idx].rating; sData.ratingHistory = appData.projectStacks[idx].ratingHistory || []; appData.projectStacks[idx] = sData; triggerWorkflows('stack_updated', { stack: sData });
        } else { 
            sData.status = 'active'; sData.ratingCount = 0; sData.ratingHistory = []; appData.projectStacks.push(sData); if(activeFilters.stack.length > 0) activeFilters.stack.push(id); triggerWorkflows('stack_created', { stack: sData });
        }
        /* Status aus dem Dialog (ersetzt den früheren Pause-Knopf) */
        { const _sel = document.getElementById('s_status'); const _new = _sel ? _sel.value : '';
          if (_new && _new !== sData.status) {
              const _st = appData.projectStacks.find(x => x.id === id) || sData; _st.status = _new;
              if (_new === 'paused') triggerWorkflows('stack_paused', { stack: _st });
              if (_new === 'active' && idx > -1) triggerWorkflows('stack_resumed', { stack: _st });
              if (_new === 'completed') setTimeout(() => openRatingModal('stack', id), 400);
              sData.status = _new;
          } }
        if(modalRatingChanged) { let targetEntity = appData.projectStacks.find(x => x.id === id); if(targetEntity) addRatingToEntity(targetEntity, currentModalRating, currentModalComment); }
        if(sData.status === 'completed' && !sData.completedAt) { sData.completedAt = Date.now(); triggerWorkflows('stack_completed', { stack: sData }); }
        if(sData.status !== 'completed') { delete sData.completedAt; }
        logActivity('fa-folder', (existingStack ? t('act_stack_edited') : t('act_stack_created')).replace('{n}', sData.name || ''));
        saveToLocal(); closeStackModal(); showToast(t('toast_saved'));
    } catch(e) {
        console.error(e); showToast(_t('err_save_stack') + ' ' + e.message, "error");
    }
}
function deleteCurrentStack() {
    const _snap = undoSemantic();
    const id = document.getElementById('s_id').value; const sIdx = appData.projectStacks.findIndex(s => s.id === id);
    if(sIdx > -1) {
        const stack = appData.projectStacks.splice(sIdx, 1)[0]; appData.deletedItems.push({ type: 'stack', data: stack, deletedAt: Date.now() });
        const tasksToMove = appData.tasks.filter(t_obj => t_obj.projectStackId === id); appData.tasks = appData.tasks.filter(t_obj => t_obj.projectStackId !== id);
        tasksToMove.forEach(t_obj => { appData.deletedItems.push({ type: 'task', data: t_obj, deletedAt: Date.now(), isChild: true }); });
    }
    saveToLocal(); closeStackModal(); pmUndoToast(_t('stack_trashed'), _snap);
}
function setStackStatus(id, newStatus) {
    if(newStatus !== 'active' && isEntityLocked(id)) { showToast(_t('lock_stack'), "warning"); return; }
    const stack = appData.projectStacks.find(s => s.id === id);
    if(stack) { 
        stack.status = newStatus; 
        if(newStatus === 'paused') triggerWorkflows('stack_paused', { stack });
        if(newStatus === 'active') triggerWorkflows('stack_resumed', { stack });
        if(newStatus === 'completed') { if(!stack.completedAt) { stack.completedAt = Date.now(); triggerWorkflows('stack_completed', { stack }); } } else { delete stack.completedAt; }
        { const _sm = { paused: ['fa-pause', t('act_stack_paused')], active: ['fa-play', t('act_stack_resumed')], completed: ['fa-check', t('act_stack_done')] };
          if(_sm[newStatus]) logActivity(_sm[newStatus][0], _sm[newStatus][1].replace('{n}', stack.name || '')); }
        saveToLocal(); if(document.getElementById('stackModal').classList.contains('active')) { openStackModal(id); } renderView();
        if(newStatus === 'completed') { showToast(_t('stack_completed_toast')); openRatingModal('stack', id); } 
    }
}

function renderStacks(c) {
    let html = getSortButtonsHTML(stackssortKey, 'stackssortKey');
    html += `<div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 20px;">`;
    
    let stacks = getFilteredStacks(); stacks = applySort(stacks, stackssortKey);
    if(stacks.length === 0) html += `<p>${_t('no_stacks_filter')}</p>`;
    
    const _yaSt = yaBuckets();
    stacks.forEach(stack => {
        const _yaStart = html.length, _yaY = yaPastYear('stack', stack);
        const sp = getStackProgress(stack.id); const isCompleted = stack.status === 'completed'; const isPaused = stack.status === 'paused';
        let badgeHtml = ''; if(isCompleted) badgeHtml = `<span class="badge low">${t('col_completed')}</span>`;
        const ratingHtml = doneRatingHtml('stack', stack);
        const lockedIcon = isEntityLocked(stack.id) ? '<i class="fas fa-lock" style="color:var(--text-muted); font-size:12px; margin-right:6px;" title="' + _t('lock_title') + '"></i>' : '';

        let btnHtml = '';
        if(!isCompleted) {
            btnHtml += `<button class="secondary icon-btn wk-act wk-act-done" onclick="event.stopPropagation(); setStackStatus('${stack.id}', 'completed')" title="${t('btn_complete')}" aria-label="${t('btn_complete')}"><i class="fas fa-check"></i></button>`;
        } else { btnHtml += `<button class="secondary icon-btn wk-act" onclick="event.stopPropagation(); setStackStatus('${stack.id}', 'active')" title="${t('btn_reopen')}" aria-label="${t('btn_reopen')}"><i class="fas fa-rotate-left"></i></button>`; }

        const sTasks = appData.tasks.filter(t_obj => t_obj.projectStackId === stack.id);
        const chartHtml = buildActivitySparklineHtml(new Set(sTasks.map(t_obj => t_obj.id)));

        let checklistHtml = '';
        if(stack.checklist && stack.checklist.length > 0) {
            let filteredCl = stack.checklist;
            if(appData.settings.globalHideCompleted) filteredCl = filteredCl.filter(c => !c.done);
            if (activeFilters.users.length > 0 && !activeFilters.users.includes(stack.assigneeId || '')) { filteredCl = filteredCl.filter(c => activeFilters.users.includes(c.assigneeId || '')); }

            if(filteredCl.length > 0) {
                checklistHtml += `<div style="margin-top:10px; font-size:13px; max-height:130px; overflow-y:auto; border-top:1px solid var(--border-color); padding-top:8px;" onclick="event.stopPropagation();"><div style="font-weight:bold; margin-bottom:6px; color:var(--text-main);"><i class="fas fa-flag" style="color:var(--primary-color)"></i> ${t('milestones')}</div>`;
                filteredCl.forEach((cl) => {
                    const idx = stack.checklist.indexOf(cl);
                    let clLocked = isEntityLocked(cl.id) ? '<i class="fas fa-lock" style="color:var(--text-muted); font-size:10px; margin-right:4px;" title="' + _t('lock_title') + '"></i>' : '';
                    checklistHtml += `<div style="display:flex; align-items:center; gap:8px; margin-bottom:4px; background:var(--bg-color); padding:4px 8px; border-radius:4px; border:1px solid var(--border-color); font-size:11px;">
                        <input type="checkbox" style="margin:0; width:auto; cursor:pointer;" ${cl.done ? 'checked' : ''} onchange="updateGlobalCl('stack', '${stack.id}', ${idx}, 'done', this.checked)">
                        ${clLocked}<span style="flex:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; ${cl.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}" title="${cl.title}">${cl.title}</span>
                        ${getAvatarHtml(cl.assigneeId, 'avatar-sm')}
                        ${cl.dueDate ? `<span style="font-size:9px; color:var(--text-muted);"><i class="far fa-calendar-alt"></i> ${fmtDate(cl.dueDate, false)}</span>` : ''}
                    </div>`;
                });
                checklistHtml += `</div>`;
            }
        }

        let tasksListHtml = '';
        if(sTasks.length > 0) {
            tasksListHtml += `<div style="margin-top:10px; font-size:13px; max-height:130px; overflow-y:auto; border-top:1px solid var(--border-color); padding-top:8px;"><div style="font-weight:bold; margin-bottom:6px; color:var(--text-main);"><i class="fas fa-tasks" style="color:var(--primary-color)"></i> ${t('tasks')}</div>`;
            let filteredTasks = sTasks;
            if(appData.settings.globalHideCompleted) filteredTasks = filteredTasks.filter(t_obj => !isTaskDone(t_obj));
            if(appData.settings.globalHidePaused) filteredTasks = filteredTasks.filter(t_obj => !(t_obj.isPaused && !isTaskDone(t_obj)));
            
            filteredTasks.forEach(t_obj => {
                const isTaskComp = isTaskDone(t_obj); const tProg = getTaskProgress(t_obj);
                let pausedIcon = t_obj.isPaused && !isTaskComp ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : '';
                let tLocked = isEntityLocked(t_obj.id) ? '<i class="fas fa-lock" style="color:var(--text-muted); font-size:10px; margin-right:4px;"></i>' : '';
                tasksListHtml += `<div class="wk-sstrip sm" style="--card-strip:${entityStripColor('task', t_obj)}; display:flex; align-items:center; justify-content:space-between; margin-bottom:4px; background:var(--bg-color); padding:5px 8px; border-radius:4px; border:1px solid var(--border-color); font-size:11px; cursor:pointer; ${isTaskComp?'opacity:0.6;':''}" onclick="event.stopPropagation(); openModal('${t_obj.id}')">
                    <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; flex:1;" title="${t_obj.projectName}">${isTaskComp?'<i class="fas fa-check" style="color:var(--success)"></i> ':''}${tLocked}${pausedIcon}${t_obj.projectName}</span>
                    <div style="display:flex; align-items:center; gap:6px; margin-left:10px; flex-shrink:0;">${doneRatingHtml('task', t_obj, true)}
                        <div style="width:40px; height:5px; background:var(--border-color); border-radius:3px; overflow:hidden;"><div style="width:${tProg}%; height:100%; background:var(--primary-color);"></div></div>
                        <span style="font-size:9px; color:var(--text-muted); min-width:24px; text-align:right;">${tProg}%</span>
                    </div>
                </div>`;
            });
            tasksListHtml += `</div>`;
        }

        let avatarHtml = getAvatarHtml(stack.assigneeId, 'avatar-sm'); if(avatarHtml) avatarHtml = `<div style="margin-top:5px; display:inline-flex;">${avatarHtml}</div>`;

        const pausedBg = 'var(--surface-color)';
        const pausedBorder = 'var(--border-color)';
        const stackPausedIcon = isPaused ? `<i class="fas fa-pause wk-paused-ic" style="color:var(--warning); margin-right:6px;" title="${_t('paused')}"></i>` : '';

        html += `<div class="draggable-item wk-sstrip ${isCompleted ? 'is-completed' : ''}" draggable="true" ondragstart="event.stopPropagation(); event.dataTransfer.setData('text/plain', '${stack.id}'); event.dataTransfer.setData('type', 'stack');" ondragover="handleCardDragOver(event, this, false)" ondragleave="handleCardDragLeave(this)" ondrop="handleStackDrop(event, this, '${stack.id}')" style="--card-strip:${entityStripColor('stack', stack)}; background:${pausedBg}; padding:20px; border-radius:var(--radius); border:1px solid ${pausedBorder}; display:flex; flex-direction:column; cursor:pointer; transition: transform var(--m-base) var(--m-ease), border-color var(--m-base) var(--m-ease); overflow:hidden;" onclick="openStackModal('${stack.id}')" onmouseover="this.style.borderColor='var(--primary-color)';" onmouseout="this.style.borderColor='${pausedBorder}';"
>            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:5px;"><div style="flex:1;">${badgeHtml}<h3 style="color:var(--primary-color); margin-top:5px; margin-bottom:5px; line-height:1.2;"><i class="fas fa-folder"></i> ${lockedIcon}${stackPausedIcon}${stack.name} ${ratingHtml}</h3>${avatarHtml}</div><div style="display:flex; gap:5px; margin-left:10px;">${btnHtml}</div></div>
            ${chartHtml}
            <div style="font-size:11px; color:var(--text-muted); margin-bottom:12px; display:flex; justify-content:space-between;"><span><i class="fas fa-play"></i> ${stack.startDate ? fmtDate(stack.startDate) : '–'}</span><span><i class="fas fa-flag-checkered"></i> ${stack.dueDate ? fmtDate(stack.dueDate) : '–'}</span></div>
            <div style="display:flex; gap:10px; margin-bottom:5px;"><div style="flex:1;"><div style="font-size:11px; font-weight:bold; margin-bottom:2px;">${t('tasks')}</div>${generateProgressBarHTML(sp.tPct)}</div><div style="flex:1;"><div style="font-size:11px; font-weight:bold; margin-bottom:2px;">${t('milestones')}</div>${generateProgressBarHTML(sp.mPct, false)}</div></div>
            ${checklistHtml}
            ${tasksListHtml}
        </div>`;
        if (_yaY) { _yaSt.add(_yaY, html.slice(_yaStart)); html = html.slice(0, _yaStart); }
    });
    _yaSt.years().forEach(y => { const b = _yaSt.get(y); html += `<div class="ya-span">${yaDetailsHtml('stacks', y, _tf(b.n === 1 ? 'ya_stacks_one' : 'ya_stacks_n', { n: b.n }), b.html, 'ya-grid')}</div>`; });
    c.innerHTML = html + `</div>`;
}

function handleStackDrop(e, el, targetId) {
    e.preventDefault(); e.stopPropagation(); const insertAfter = el.classList.contains('drag-over-bottom'); handleCardDragLeave(el);
    const draggedId = e.dataTransfer.getData('text/plain'); const type = e.dataTransfer.getData('type');
    if(type === 'stack' && draggedId && draggedId !== targetId) { moveItemInArray(appData.projectStacks, draggedId, targetId, insertAfter); saveToLocal(true); renderView(); }
}
