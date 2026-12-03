/* ProMan · Kanban-Board und Aufgabenkarten */

// --- DRAG & DROP HELPERS ---
function handleCardDragOver(e, el, allowMerge) {
    e.preventDefault(); e.stopPropagation(); const rect = el.getBoundingClientRect(); const y = e.clientY - rect.top;
    if (allowMerge && y > rect.height * 0.25 && y < rect.height * 0.75) {
        if (!el.classList.contains('drag-over-merge')) el.classList.remove('drag-over-top', 'drag-over-bottom', 'drag-over');
        el.classList.remove('drag-over-top', 'drag-over-bottom'); el.classList.add('drag-over-merge');
        return;
    }
    /* Hysterese: erst umschalten, wenn der Cursor deutlich über die Mitte hinaus ist.
       Verhindert das Flackern zwischen oben/unten direkt an der Mittellinie. */
    const isTop = el.classList.contains('drag-over-top');
    const isBottom = el.classList.contains('drag-over-bottom');
    const upperTrip = rect.height * 0.42;
    const lowerTrip = rect.height * 0.58;
    let target;
    if (isTop && y < lowerTrip) target = 'drag-over-top';
    else if (isBottom && y > upperTrip) target = 'drag-over-bottom';
    else target = (y < rect.height / 2) ? 'drag-over-top' : 'drag-over-bottom';
    if ((target === 'drag-over-top' && isTop) || (target === 'drag-over-bottom' && isBottom)) return; /* keine Änderung */
    el.classList.remove('drag-over-top', 'drag-over-bottom', 'drag-over-merge', 'drag-over');
    el.classList.add(target);
}
function handleCardDragLeave(el) { el.classList.remove('drag-over-top', 'drag-over-bottom', 'drag-over-merge', 'drag-over'); }

function renderKanban(c) {
    const board = document.createElement('div'); board.className = 'kanban-board'; const tasks = getFilteredTasks();
    appData.statuses.forEach(col => {
        const colDiv = document.createElement('div');
        colDiv.className = 'kanban-column';
        colDiv.dataset.statusId = col.id;           
        const colTitle = statusTitle(col);
        const colCount = col.id === 'done' ? appData.tasks.filter(t_obj => isTaskDone(t_obj) && kanbanPassesUserFilters(t_obj)).length : tasks.filter(t_obj => t_obj.status === col.id).length;
        const _stColor = getStatusColor(col);
        colDiv.style.setProperty('--col-color', _stColor);
        const _dot = col.id === PAUSED_STATUS_ID ? `<i class="fas fa-pause kanban-col-pause" style="color:var(--warning)"></i>` : `<span class="kanban-col-dot" style="background:${_stColor}"></span>`;
        colDiv.innerHTML = `<div class="kanban-header">${_dot}<span>${colTitle}</span> <span class="badge" style="background:var(--border-color); color:var(--text-main)">${colCount}</span></div>`;
        const cardsDiv = document.createElement('div'); cardsDiv.className = 'kanban-cards';

        if (col.id === 'done') {
            colDiv.classList.add('done-column');
        }
        if (col.id === PAUSED_STATUS_ID) colDiv.classList.add('paused-column');

        colDiv.ondragover = (e) => {
            e.preventDefault(); 
            if (col.id === 'done') colDiv.classList.add('drag-over-zone');
        };
        colDiv.ondragleave = (e) => {
            if (col.id === 'done') colDiv.classList.remove('drag-over-zone');
        };
        colDiv.ondrop = (e) => {
            if (col.id === 'done') colDiv.classList.remove('drag-over-zone');
            if (e.target.closest('.task-card')) return;
            dropTaskToColumn(e, col.id);
        };

        // Spalte „Abgeschlossen" zeigt IMMER alle erledigten Aufgaben,
        // auch wenn der Filter „Abgeschlossene ausblenden" aktiv ist.
        let colTasks;
        if (col.id === 'done') {
            colTasks = appData.tasks.filter(t_obj => isTaskDone(t_obj) && kanbanPassesUserFilters(t_obj));
            colTasks.sort((a,b) => (b.completedAt || 0) - (a.completedAt || 0));
        } else {
            colTasks = tasks.filter(t_obj => t_obj.status === col.id);
        }
        if (col.id === 'done') {
            /* Jahresabschluss: Erledigtes aus Vorjahren pro Jahr zugeklappt unten in der Spalte */
            const ya = yaBuckets();
            colTasks.forEach(task => { const y = yaPastYear('task', task); if (y) ya.addEl(y, createTaskCard(task)); else cardsDiv.appendChild(createTaskCard(task)); });
            ya.years().forEach(y => { const b = ya.get(y); cardsDiv.appendChild(yaDetailsEl('kanban', y, yaLabelDone(b.n), b.els, 'ya-cards')); });
        } else {
            colTasks.forEach(task => { cardsDiv.appendChild(createTaskCard(task)); });
        }

        colDiv.appendChild(cardsDiv); board.appendChild(colDiv);
    });
    c.appendChild(board);
}

function createTaskCard(task) {
    const card = document.createElement('div'); const isCompleted = isTaskDone(task); const isPaused = task.isPaused;
    card.className = `task-card draggable-item ${isCompleted ? 'is-completed' : ''} `; 
    card.dataset.id = task.id; 
    /* Farbiger Randstreifen: Statusfarbe > Stakeholder-Farbe > Prioritätsfarbe */
    { let _strip = 'var(--border-color)';
      /* Statusfarbe hat höchste Priorität */
      if (task.status) { const _st = appData.statuses.find(s => s.id === task.status); if (_st && _st.color) _strip = _st.color; }
      else if (task.stakeholderId) { const _sh = appData.stakeholders.find(s => s.id === task.stakeholderId); if (_sh) _strip = _sh.color; }
      else if (task.priority === 'high') _strip = 'var(--danger)';
      else if (task.priority === 'medium') _strip = 'var(--primary-color)';
      else if (task.priority === 'low') _strip = 'var(--success)';
      card.style.setProperty('--card-strip', _strip); }
    /* Pausiert: Kennzeichnung per Pause-Icon am Titel (wie in Wissen/Notizen), keine dunklere Kachel */
    
    /* Kanban nutzt ausschliesslich den zeigerbasierten Mechanismus (Maus + Touch),
       damit das Verhalten auf allen Geraeten identisch ist. */
    card.draggable = false;
    card.ondblclick = () => openModal(task.id);
    
    card.ondragover = (e) => handleCardDragOver(e, card, !isCompleted); 
    card.ondragleave = () => handleCardDragLeave(card);
    card.ondrop = (e) => { 
        e.preventDefault(); e.stopPropagation(); 
        const insertAfter = card.classList.contains('drag-over-bottom'); 
        const isMerge = card.classList.contains('drag-over-merge'); 
        handleCardDragLeave(card);
        
        const draggedId = e.dataTransfer.getData('text/plain'); 
        const type = e.dataTransfer.getData('type'); 
        if(!draggedId || draggedId === task.id || type !== 'task') return;
        
        if (isMerge) { 
            openMergeModal(draggedId, task.id); 
        } else { 
            const draggedTask = appData.tasks.find(t_obj => t_obj.id === draggedId); 
            if(draggedTask) { 
                const newStatusId = task.status;
                if(draggedTask.status !== newStatusId) {
                    if(newStatusId === 'done' && isEntityLocked(draggedId)) {
                        showToast(_t('lock_task'), "warning");
                        return;
                    }
                    checkTaskCompletion(draggedId, newStatusId);
                    let oldStatus = draggedTask.status;
                    draggedTask.status = newStatusId;
                    if(newStatusId === 'done') {
                        draggedTask.isPaused = false;
                        if(!draggedTask.completedAt) {
                            draggedTask.completedAt = Date.now();
                            triggerWorkflows('task_completed', { task: draggedTask });
                        }
                    } else {
                        delete draggedTask.completedAt;
                    }
                    triggerWorkflows('task_status_changed', { task: draggedTask, oldStatus, newStatus: newStatusId });
                }
                moveItemInArray(appData.tasks, draggedId, task.id, insertAfter); 
                saveToLocal(true); 
                renderView(); 
            } 
        }
    };

    const prioLabels = { low: t('prio_low'), medium: t('prio_med'), high: t('prio_high') };
    let avatarHtml = getAvatarHtml(task.assigneeId, 'avatar-sm');
    const est = parseFloat(task.estimatedTime||0); const spent = parseFloat(task.spentTime||0); 
    let pct = est > 0 ? (spent / est) * 100 : (spent > 0 ? 100 : 0); const isOver = pct > 100; if(pct > 100) pct = 100;

    const lockedIcon = isEntityLocked(task.id) ? '<i class="fas fa-lock" style="color:var(--text-muted); font-size:10px; margin-right:4px;" title="' + _t('lock_title') + '"></i>' : '';

    let actionBtns = '';
    actionBtns += `<button class="secondary icon-btn wk-act wk-booktime" data-ui-min="medium" onclick="event.stopPropagation(); quickTrackTime('${task.id}')" title="${t('today_book_time')}" aria-label="${t('today_book_time')}"><i class="fas fa-stopwatch"></i></button>`;
    if(!isCompleted) {
        actionBtns += `<button class="secondary icon-btn wk-act wk-act-done" onclick="event.stopPropagation(); setTaskState('${task.id}', 'complete')" title="${t('btn_complete')}" aria-label="${t('btn_complete')}"><i class="fas fa-check"></i></button>`;
    } else { actionBtns += `<button class="secondary icon-btn wk-act" onclick="event.stopPropagation(); setTaskState('${task.id}', 'reopen')" title="${t('btn_reopen')}" aria-label="${t('btn_reopen')}"><i class="fas fa-rotate-left"></i></button>`; }

    /* Kartenaufbau (der frühere Kompaktmodus ist ohne Umschalter nicht mehr erreichbar) */
    // Standardansicht ohne Pausiert-Label
    const timeBarHtml = (parseFloat(est) > 0 || parseFloat(spent) > 0) ? `<div class="wk-effort" data-ui-min="medium"><div class="wk-effort-head"><span><i class="far fa-clock"></i> ${t('actual')} <b>${fmtH(spent)}</b></span><span>${t('target')} <b>${fmtH(est)}</b></span></div><div class="wk-effort-bar"><i class="${isOver?'over':''}" style="width:${Math.min(100,pct)}%"></i></div></div>` : '';
    // Abgeschlossene Aufgaben: nur der Aufgabenname
    if (isCompleted) {
        // Abgeschlossen: Name, Bucket, Stakeholder + nur zwei Aktionen (Wiedereröffnen, Zeit buchen)
        let doneSh = '';
        if (task.stakeholderId) { const sh = appData.stakeholders.find(x => x.id === task.stakeholderId); if (sh) doneSh = `<span class="wk-c-sh" style="--shc:${sh.color}"><i class="fas fa-user-tie"></i> ${escapeHtml(sh.name)}</span>`; }
        const doneBucket = task.bucket ? `<span class="wk-c-bucket"><i class="fas fa-box-open"></i> ${escapeHtml(task.bucket)}</span>` : '';
        const doneActions = `<button class="secondary icon-btn wk-act wk-booktime" data-ui-min="medium" onclick="event.stopPropagation(); quickTrackTime('${task.id}')" title="${t('today_book_time')}" aria-label="${t('today_book_time')}"><i class="fas fa-stopwatch"></i></button>`
            + `<button class="secondary icon-btn wk-act" onclick="event.stopPropagation(); setTaskState('${task.id}', 'reopen')" title="${t('btn_reopen')}" aria-label="${t('btn_reopen')}"><i class="fas fa-rotate-left"></i></button>`;
        card.innerHTML = `<div class="wk-card done">
            <div class="wk-card-done-main">
                <div class="task-title done" title="${task.projectName || ''}"><i class="fas fa-check-circle wk-done-ic"></i> ${escapeHtml(task.projectName || _t('unnamed'))}</div>
                <div class="wk-card-done-tags">${doneRatingHtml('task', task)}${doneBucket}${doneSh}</div>
            </div>
            <div class="wk-card-actions">${doneActions}</div>
        </div>`;
    } else {
        // Einheitliche Kachel für alle offenen Spalten
        let stackBadge = '';
        if (task.projectStackId) { const stack = appData.projectStacks.find(ps => ps.id === task.projectStackId); if (stack) stackBadge = `<span class="wk-c-stack" style="--sc:${stack.color || 'var(--text-muted)'}"><i class="fas fa-folder"></i> ${escapeHtml(stack.name)}</span>`; }
        let shBadge = '';
        if (task.stakeholderId) { const sh = appData.stakeholders.find(x => x.id === task.stakeholderId); if (sh) shBadge = `<span class="wk-c-sh" style="--shc:${sh.color}"><i class="fas fa-user-tie"></i> ${escapeHtml(sh.name)}</span>`; }
        const bucketBadge = task.bucket ? `<span class="wk-c-bucket"><i class="fas fa-box-open"></i> ${escapeHtml(task.bucket)}</span>` : '';
        const clDone = (task.checklist || []).filter(x => x.done).length, clTot = (task.checklist || []).length;
        const clInfo = clTot ? `<span class="wk-c-cl"><i class="fas fa-check-square"></i> ${clDone}/${clTot}</span>` : '';
        const filesInfo = (task.files && task.files.length) ? `<span class="wk-c-files" data-ui-min="medium"><i class="fas fa-paperclip"></i> ${task.files.length}</span>` : '';
        const dueInfo = task.dueDate ? `<span class="wk-c-due"><i class="far fa-calendar-alt"></i> ${fmtDate(task.dueDate)}</span>` : '';
        const riskInfo = (() => { try { return riskChipHtml(riskOfTask(task)); } catch (e) { return ''; } })();

        card.innerHTML = `<div class="wk-card">
            <div class="wk-card-top">
                <div class="wk-card-tags">${stackBadge}${shBadge}${bucketBadge}</div>
                <div class="wk-card-actions">${actionBtns}</div>
            </div>
            <div class="task-title">${lockedIcon}${(isPaused && !isCompleted) ? `<i class="fas fa-pause wk-paused-ic" style="color:var(--warning); margin-right:6px;" title="${_t('paused')}"></i>` : ''}${escapeHtml(task.projectName || _t('unnamed'))}</div>
            ${timeBarHtml}
            <div class="wk-card-foot">
                <div class="wk-card-foot-l">
                    <span class="badge ${task.priority}" data-ui-min="medium">${prioLabels[task.priority]}</span>
                    ${clInfo}${filesInfo}${dueInfo}
                </div>
                <div class="wk-card-foot-r" data-ui-min="medium">${avatarHtml}</div>
            </div>
            ${riskInfo ? `<div class="wk-card-risk" data-ui-min="medium">${riskInfo}</div>` : ''}
        </div>`;
    }
    return card;
}

function dropTaskToColumn(e, newStatus) { 
    e.preventDefault(); document.querySelectorAll('.drag-over-zone').forEach(el => el.classList.remove('drag-over-zone'));
    const id = e.dataTransfer.getData('text/plain'); const type = e.dataTransfer.getData('type'); if(type !== 'task') return;
    const task = appData.tasks.find(t_obj => t_obj.id === id); 
    if(task && task.status !== newStatus) { 
        if(newStatus === 'done' && isEntityLocked(id)) { showToast(_t('lock_task'), "warning"); return; }
        checkTaskCompletion(id, newStatus); let oldStatus = task.status; task.status = newStatus; syncTaskPause(task, oldStatus);
        if(newStatus === 'done') { task.isPaused = false; if(!task.completedAt) { task.completedAt = Date.now(); triggerWorkflows('task_completed', { task }); } } else { delete task.completedAt; }
        triggerWorkflows('task_status_changed', { task, oldStatus, newStatus: newStatus });
        if (newStatus === 'done') { const taskIndex = appData.tasks.findIndex(t => t.id === id); if(taskIndex > -1) { const [taskToMove] = appData.tasks.splice(taskIndex, 1); appData.tasks.unshift(taskToMove); } }
        saveToLocal(); 
        renderView();
    } 
}
