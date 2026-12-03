/* ProMan · Wissen: Notizen, Checklisten, Milestones */

// NOTIZEN VIEW

// --- NOTIZEN SPEICHERN ---
function saveCurrentNoteState() {
    const activeRte = document.getElementById('active_note_rte');
    if (activeRte && activeNoteId) {
        const activeItem = [...appData.tasks, ...appData.projectStacks].find(x => x.id === activeNoteId);
        if (activeItem) {
             if (activeItem.projectName !== undefined) {
                 activeItem.description = activeRte.innerHTML;
             } else {
                 activeItem.notes = activeRte.innerHTML;
             }
             // Speichern ohne Neuladen (verhindert, dass der Cursor beim Tippen springt)
             recordEntityChanges();
             localStorage.setItem('proman_v2_data', JSON.stringify(appData));
        }
    }
}

// Wird aufgerufen, wenn der Texteditor den Fokus verliert (onblur)
function saveInlineNote(type, id, el) {
    saveCurrentNoteState();
}

function selectNoteItem(id) {
    saveCurrentNoteState();
    
    activeNoteId = id; 
    mobileNotesDetailActive = true; 
    renderView();
}

function closeNotesDetailMobile() { mobileNotesDetailActive = false; renderView(); }

function renderNotesView(c) {
    let items = [];
    getFilteredTasks().forEach(t_obj => items.push({ type: 'task', id: t_obj.id, name: t_obj.projectName, dueDate: t_obj.dueDate, priority: t_obj.priority||'medium', obj: t_obj }));
    getFilteredStacks().forEach(s => items.push({ type: 'stack', id: s.id, name: s.name, dueDate: s.dueDate, priority: 'medium', obj: s }));

    if (notessortKey === 'name') { items.sort((a,b) => a.name.localeCompare(b.name)); } 
    else if (notessortKey === 'dueDate') { items.sort((a,b) => { if(!a.dueDate && !b.dueDate) return 0; if(!a.dueDate) return 1; if(!b.dueDate) return -1; return new Date(a.dueDate) - new Date(b.dueDate); }); } 
    else if (notessortKey === 'priority') { const pMap = { high: 3, medium: 2, low: 1 }; items.sort((a,b) => (pMap[b.priority] || 0) - (pMap[a.priority] || 0)); } 
    else if (notessortKey === 'manual') { const order = appData.settings.noteOrder || []; items.sort((a,b) => { let idxA = order.indexOf(a.id); let idxB = order.indexOf(b.id); if(idxA === -1) idxA = 99999; if(idxB === -1) idxB = 99999; return idxA - idxB; }); }

    if(!activeNoteId && items.length > 0) activeNoteId = items[0].id; const activeItem = items.find(i => i.id === activeNoteId);

    let layoutClass = mobileNotesDetailActive ? 'notes-layout show-detail' : 'notes-layout';
    
    let html = `<div class="${layoutClass}">`;
    html += `<div id="notesLeftPane" class="notes-left-pane" onscroll="notesListScrollPos = this.scrollTop">
        <div style="display:flex; justify-content:flex-start; margin-bottom:15px; flex-wrap:wrap; gap:10px;">
            <button class="secondary ${notessortKey==='manual'?'active':''}" onclick="notessortKey='manual'; notesListScrollPos=0; renderView()"><i class="fas fa-hand-paper"></i> ${appData.settings.language === 'de' ? 'Manuell' : 'Manual'}</button>
            <button class="secondary ${notessortKey==='name'?'active':''}" onclick="notessortKey='name'; notesListScrollPos=0; renderView()"><i class="fas fa-sort-alpha-down"></i> ${t('name')}</button>
            <button class="secondary ${notessortKey==='dueDate'?'active':''}" onclick="notessortKey='dueDate'; notesListScrollPos=0; renderView()"><i class="far fa-calendar-alt"></i> ${t('due')}</button>
            <button class="secondary ${notessortKey==='priority'?'active':''}" onclick="notessortKey='priority'; notesListScrollPos=0; renderView()"><i class="fas fa-exclamation"></i> ${t('priority')}</button>
        </div>`;

    if(items.length === 0) { html += `<p style="color:var(--text-muted); text-align:center; font-size:12px; margin-top:20px;">${_t('notes_no_entries')}</p>`; } 
    else {
        const _yaN = yaBuckets();
        items.forEach(item => {
            const _yaStart = html.length, _yaY = yaPastYear(item.type, item.obj);
            const isTask = item.type === 'task'; const icon = isTask ? 'fa-tasks' : 'fa-folder'; const isActive = item.id === activeNoteId;
            const color = isTask ? 'var(--primary-color)' : 'var(--primary-color)'; const bg = isActive ? 'var(--primary-lightest)' : 'var(--surface-color)';
            const border = '';
            const isCompleted = isTask ? isTaskDone(item.obj) : (item.obj.status === 'completed'); const isPaused = isTask ? (item.obj.isPaused && !isCompleted) : (item.obj.status === 'paused');
            const compOpacity = isCompleted ? 'opacity:0.6;' : ''; const pausedIcon = isPaused ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;" title="' + _t('paused') + '"></i>' : '';
            
            html += `<div class="draggable-item wk-sstrip${isActive ? ' is-active' : ''}" draggable="${notessortKey === 'manual'}" ondragstart="event.dataTransfer.setData('text/plain', '${item.id}'); event.dataTransfer.setData('type', 'note-card');" ondrop="handleNoteCardDrop(event, this, '${item.id}')" ondragover="handleCardDragOver(event, this, false)" ondragleave="handleCardDragLeave(this)" onclick="selectNoteItem('${item.id}')" style="--card-strip:${entityStripColor(isTask ? 'task' : 'stack', item.obj)}; padding:10px; margin-bottom:6px; background:${bg}; ${border} border-radius:var(--radius); border-top:1px solid var(--border-color); border-right:1px solid var(--border-color); border-bottom:1px solid var(--border-color); cursor:pointer; display:flex; justify-content:space-between; align-items:center; ${compOpacity}">
                        <div style="font-weight:${isActive?'bold':'normal'}; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;" title="${item.name}"><i class="fas ${icon}" style="color:${color}; margin-right:8px;"></i>${pausedIcon}${item.name}</div>${doneRatingHtml(item.type === 'task' ? 'task' : 'stack', item.obj, true)}
                     </div>`;
            if (_yaY && !isActive) { _yaN.add(_yaY, html.slice(_yaStart)); html = html.slice(0, _yaStart); }
        });
        _yaN.years().forEach(y => { const b = _yaN.get(y); html += yaDetailsHtml('notes', y, yaLabelDone(b.n), b.html, 'ya-stack'); });
    }
    html += `</div><div class="notes-right-pane">`;
    
    if(!activeItem) { html += `<div style="margin:auto; color:var(--text-muted); display:flex; flex-direction:column; align-items:center;"><i class="fas fa-file-alt" style="font-size:48px; color:var(--border-color); margin-bottom:15px;"></i> ${_t('notes_pick_left')}</div>`; } 
    else {
        const isTask = activeItem.type === 'task'; const content = isTask ? (activeItem.obj.description || '') : (activeItem.obj.notes || '');
        const icon = isTask ? 'fa-tasks' : 'fa-folder'; const isCompleted = isTask ? isTaskDone(activeItem.obj) : (activeItem.obj.status === 'completed');
        const isPaused = isTask ? (activeItem.obj.isPaused && !isCompleted) : (activeItem.obj.status === 'paused'); const pausedIcon = isPaused ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:8px;" title="' + _t('paused') + '"></i>' : '';
        
        html += `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; border-bottom:1px solid var(--border-color); padding-bottom:15px; flex-wrap:wrap; gap:10px;">
                    <h2 style="margin:0; display:flex; align-items:center;">
                        <button class="secondary icon-btn notes-mobile-back" onclick="closeNotesDetailMobile()"><i class="fas fa-arrow-left"></i></button>
                        <i class="fas ${icon}" style="color:var(--primary-color); margin-right:10px;"></i> ${pausedIcon}${activeItem.name}
                        ${doneRatingHtml(isTask ? 'task' : 'stack', activeItem.obj)}
                    </h2>
                    <div style="display:flex; align-items:center; gap:15px;">
                        <span style="font-size:12px; color:var(--text-muted);"><i class="far fa-calendar-alt"></i> ${t('due')}: ${activeItem.dueDate ? fmtDate(activeItem.dueDate) : '–'}</span>
                        ${wkActsHtml(isTask ? 'task' : 'stack', activeItem.id)}
                        <button class="secondary icon-btn" onclick="${isTask?`openModal('${activeItem.id}')`:`openStackModal('${activeItem.id}')`}" title="${_t('open_whole_item')}"><i class="fas fa-external-link-alt"></i> ${t('open_details')}</button>
                    </div>
                 </div>`;
        
        html += `
        <div style="display:flex; flex-direction:column; flex:1; min-height: 400px;">
            <div class="rte-toolbar" style="margin-top:0; border-radius:var(--radius) var(--radius) 0 0;">
                <button class="secondary icon-btn" onmousedown="event.preventDefault();" onclick="document.execCommand('bold', false, null);"><i class="fas fa-bold"></i></button>
                <button class="secondary icon-btn" onmousedown="event.preventDefault();" onclick="document.execCommand('italic', false, null);"><i class="fas fa-italic"></i></button>
                <button class="secondary icon-btn" onmousedown="event.preventDefault();" onclick="document.execCommand('underline', false, null);"><i class="fas fa-underline"></i></button>
                <button class="secondary icon-btn" onmousedown="event.preventDefault();" onclick="document.execCommand('strikeThrough', false, null);" title="${_t('rte_strike')}"><i class="fas fa-strikethrough"></i></button>
                <button class="secondary icon-btn" onmousedown="event.preventDefault();" onclick="toggleRTEHighlight()"><i class="fas fa-highlighter"></i></button>
                <div style="min-width:1px; height:15px; background:var(--border-color); margin:0 5px;"></div>
                <button class="secondary icon-btn" onmousedown="event.preventDefault();" onclick="document.execCommand('insertUnorderedList', false, null);"><i class="fas fa-list-ul"></i></button>
                <button class="secondary icon-btn" onmousedown="event.preventDefault();" onclick="document.execCommand('insertOrderedList', false, null);"><i class="fas fa-list-ol"></i></button>
                
                <div class="dropdown click-only" style="margin:0;">
                    <button class="secondary icon-btn" onmousedown="event.preventDefault();" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'block' ? 'none' : 'block'" title="${_t('rte_table')}"><i class="fas fa-table"></i> <i class="fas fa-chevron-down" style="font-size:10px;"></i></button>
                    <div class="dropdown-content" style="width: 180px; padding:5px; z-index: 10001;" onclick="event.stopPropagation()">
                        <a onmousedown="event.preventDefault();" onclick="rtfTableAction('create'); this.parentNode.style.display='none';"><i class="fas fa-plus"></i> ${_t('rte_new_table')}</a>
                        <hr style="margin:5px 0; border-top:1px solid var(--border-color);">
                        <div style="font-size:10px; color:var(--text-muted); padding:2px 10px;">${_t('rte_rows')}</div>
                        <a onmousedown="event.preventDefault();" onclick="rtfTableAction('addRowAbove');"><i class="fas fa-arrow-up"></i> ${_t('rte_insert_before')}</a>
                        <a onmousedown="event.preventDefault();" onclick="rtfTableAction('addRowBelow');"><i class="fas fa-arrow-down"></i> ${_t('rte_insert_after')}</a>
                        <a onmousedown="event.preventDefault();" onclick="rtfTableAction('delRow');" style="color:var(--danger);"><i class="fas fa-trash"></i> ${_t('rte_del_row')}</a>
                        <hr style="margin:5px 0; border-top:1px solid var(--border-color);">
                        <div style="font-size:10px; color:var(--text-muted); padding:2px 10px;">${_t('rte_cols')}</div>
                        <a onmousedown="event.preventDefault();" onclick="rtfTableAction('addColLeft');"><i class="fas fa-arrow-left"></i> ${_t('rte_insert_before')}</a>
                        <a onmousedown="event.preventDefault();" onclick="rtfTableAction('addColRight');"><i class="fas fa-arrow-right"></i> ${_t('rte_insert_after')}</a>
                        <a onmousedown="event.preventDefault();" onclick="rtfTableAction('delCol');" style="color:var(--danger);"><i class="fas fa-trash"></i> ${_t('rte_del_col')}</a>
                        <hr style="margin:5px 0; border-top:1px solid var(--border-color);">
                        <a onmousedown="event.preventDefault();" onclick="rtfTableAction('toggleHeader');"><i class="fas fa-heading"></i> ${_t('rte_toggle_header')}</a>
                    </div>
                </div>

                <div style="min-width:1px; height:15px; background:var(--border-color); margin:0 5px;"></div>
                
                <div class="dropdown click-only" style="margin:0;">
                    <button class="secondary icon-btn" onmousedown="event.preventDefault();" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'block' ? 'none' : 'block'" title="${_t('rte_format')}"><i class="fas fa-paragraph"></i> <i class="fas fa-chevron-down" style="font-size:10px;"></i></button>
                    <div class="dropdown-content" style="width: 150px; padding:5px; z-index: 10001;" onclick="event.stopPropagation()">
                        <a onmousedown="event.preventDefault();" onclick="document.execCommand('formatBlock', false, 'H3'); this.parentNode.style.display='none';"><span style="font-size:16px; font-weight:bold;">Titel</span></a>
                        <a onmousedown="event.preventDefault();" onclick="document.execCommand('formatBlock', false, 'H4'); this.parentNode.style.display='none';"><span style="font-size:14px; font-weight:bold;">Überschrift</span></a>
                        <a onmousedown="event.preventDefault();" onclick="document.execCommand('formatBlock', false, 'P'); this.parentNode.style.display='none';"><span style="font-size:12px;">Standard-Text</span></a>
                    </div>
                </div>
                <button class="secondary icon-btn" onmousedown="event.preventDefault();" onclick="let url = prompt('Link URL:'); if(url) document.execCommand('createLink', false, url);"><i class="fas fa-link"></i></button>
            </div>
            <div id="active_note_rte" class="rte-content" contenteditable="true" onblur="saveInlineNote('${activeItem.type}', '${activeItem.id}', this)" style="border-top:none; border-radius:0 0 var(--radius) var(--radius); flex:1; min-height:300px; max-height:none; padding:20px;">${content}</div>
        </div>`;

        /* Checklistenpunkte in der Notizen-Ansicht entfernt — hier nur die Notiz anzeigen */
    }
    
    html += `</div></div>`; c.innerHTML = html;
    const leftPane = document.getElementById('notesLeftPane'); if (leftPane) leftPane.scrollTop = notesListScrollPos;
    updateDepDisplay();
}

// CHECKLISTEN VIEW
function renderChecklists(c, mode = 'checklists') {
    const _onlyStacks = (mode === 'milestones');
    let html = `<div style="max-width: 900px; margin: 0 auto;">`;
    html += `<div class="pm-toolbar" style="display:flex; justify-content:flex-start; margin-bottom:20px; flex-wrap:wrap; gap:10px;">
        <button class="secondary ${clSortKey==='none'?'active':''}" onclick="clSortKey='none'; renderView()"><i class="fas fa-list"></i> ${t('default')}</button>
        <button class="secondary ${clSortKey==='today'?'active':''}" onclick="clSortKey='today'; renderView()"><i class="fas fa-calendar-day"></i> ${t('today')}</button>
        <button class="secondary ${clSortKey==='dueDate'?'active':''}" onclick="clSortKey='dueDate'; renderView()"><i class="far fa-calendar-alt"></i> ${t('due_date')}</button>
        <button class="secondary ${clSortKey==='priority'?'active':''}" onclick="clSortKey='priority'; renderView()"><i class="fas fa-exclamation"></i> ${t('priority')}</button>
    </div>`;

    let hasItems = false;

    const renderGroup = (parentName, parentType, parentId, checklist, isCompleted, isPaused, stackName = null, priority = null, dueDate = null, assigneeId = null) => {
        const list = checklist || [];
        const _ent = parentType === 'stack' ? appData.projectStacks.find(x => x.id === parentId) : appData.tasks.find(x => x.id === parentId);
        const _all = (_ent && _ent.checklist) || [];
        const _users = activeFilters.users;
        const _doneList = clSortKey === 'today' ? list.filter(i => i.done) : _all.map((c, i) => ({ ...c, _origIdx: i }))
            .filter(c => c.done && (!_users.length || _users.includes((_ent.assigneeId) || '') || _users.includes(c.assigneeId || '')));
        const _openList = list.filter(i => !i.done);
        if (!_openList.length && !_doneList.length) return '';

        hasItems = true; let opacity = isCompleted ? '0.6' : '1'; let stackBadge = stackName ? `<span class="stack-badge" style="margin-left: 10px; font-size: 11px; margin-bottom:0;"><i class="fas fa-folder"></i> ${stackName}</span>` : '';
        const pausedIcon = isPaused ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:6px;" title="' + _t('paused') + '"></i>' : '';
        const lockedIcon = isEntityLocked(parentId) ? '<i class="fas fa-lock" style="color:var(--text-muted); font-size:12px; margin-right:6px;" title="' + _t('lock_title') + '"></i>' : '';

        let metaBadges = '';
        if (clSortKey === 'dueDate') {
            let dateStr = dueDate ? fmtDate(dueDate, false) : '–';
            if (dateStr === 'Invalid Date') dateStr = dueDate;
            metaBadges += `<span class="badge" style="background:var(--border-color); color:var(--text-main); margin-left: 10px; margin-bottom:0;"><i class="far fa-calendar-alt"></i> ${t('due_date')}: ${dateStr}</span>`;
        } else if (clSortKey === 'priority' && priority) {
            const pLabels = { low: t('prio_low'), medium: t('prio_med'), high: t('prio_high') };
            metaBadges += `<span class="badge ${priority}" style="margin-left: 10px; margin-bottom:0;">Prio: ${pLabels[priority] || t('prio_med')}</span>`;
        }

        let avatarHtml = getAvatarHtml(assigneeId, 'avatar-sm'); if(avatarHtml) avatarHtml = `<span style="margin-left:10px;">${avatarHtml}</span>`;

        const _grpEnt = parentType === 'stack' ? appData.projectStacks.find(x => x.id === parentId) : appData.tasks.find(x => x.id === parentId);
        let h = `<div class="wk-sstrip" style="--card-strip:${entityStripColor(parentType === 'stack' ? 'stack' : 'task', _grpEnt)}; background:var(--surface-color); padding:15px; border-radius:var(--radius); border:1px solid var(--border-color); margin-bottom:15px; opacity:${opacity};">
            <h4 style="margin-bottom:10px; display:flex; align-items:center; gap:8px; cursor:pointer; flex-wrap:wrap;" onclick="${parentType==='stack' ? `openStackModal('${parentId}')` : `openModal('${parentId}')`}" title="${t('task_edit')}">
                <i class="fas ${parentType === 'stack' ? 'fa-folder' : 'fa-tasks'}" style="color:var(--primary-color)"></i>
                <span class="cl-grp-title">${lockedIcon}${pausedIcon}${parentName} ${isCompleted ? '(' + t('col_completed') + ')' : ''}</span>
                ${isCompleted ? doneRatingHtml(parentType === 'stack' ? 'stack' : 'task', parentType === 'stack' ? appData.projectStacks.find(x => x.id === parentId) : appData.tasks.find(x => x.id === parentId)) : ''}
                ${stackBadge} ${metaBadges} ${avatarHtml} ${parentType === 'stack' ? riskChipHtml(riskOfStack(_grpEnt)) : riskChipHtml(riskOfTask(_grpEnt))}
                <span style="margin-left:auto;">${wkActsHtml(parentType === 'stack' ? 'stack' : 'task', parentId)}</span>
            </h4>${clProgressHtml(_all)}<div class="cl-open-list">`;
        
            const rowHtml = (item) => {
                let h = '';
                const originalIdx = item._origIdx; let d = '', time = '';
                /* Wie im Modal: Datum/Uhrzeit beziehen sich auf den START; ältere Punkte ohne Start nutzen das Fälligkeitsdatum */
                const _src = item.startDate || item.dueDate || '';
                if(_src) { if(_src.includes('T')) [d, time] = _src.split('T'); else d = _src; }
                if (item.allDay) time = '';
                const _durH = (parseInt(item.duration, 10) || 0) / 60;
                const _durVal = _durH > 0 ? (Math.round(_durH * 100) / 100) : '';
                let userOpts = `<option value="">${_t('user_ph')}</option>` + appData.users.map(u => `<option value="${u.id}" ${u.id===item.assigneeId?'selected':''}>${u.name}</option>`).join('');
                let lineThrough = item.done ? 'text-decoration:line-through; opacity:0.6;' : '';
                let clLocked = isEntityLocked(item.id) ? '<i class="fas fa-lock" style="color:var(--text-muted); font-size:10px; margin-right:4px;" title="' + _t('lock_title') + '"></i>' : '';

                h += `
                <div class="checklist-item draggable-item" draggable="false" data-parent-type="${parentType}" data-parent-id="${parentId}" data-id="${item.id}">
                    <div class="cl-swipe-container" tabindex="-1">
                        <div class="cl-main-row" style="${lineThrough}">
                            <i class="fas fa-grip-vertical cl-drag"></i>
                            <input type="checkbox" class="cl-done" ${item.done ? 'checked' : ''} onchange="updateGlobalCl('${parentType}', '${parentId}', ${originalIdx}, 'done', this.checked)">
                            <div style="display: flex; flex-direction: column; flex: 1; min-width: 0; justify-content: center;">
                                <div style="display: flex; align-items: center; width: 100%;">
                                    ${clLocked}<input type="text" class="cl-title" value="${escapeHtml(item.title)}" placeholder="..." onblur="updateGlobalCl('${parentType}', '${parentId}', ${originalIdx}, 'title', this.value)" onkeypress="if(event.key==='Enter') this.blur()">${riskOfItem(item, parentType, _grpEnt) === 'overdue' ? riskChipHtml('overdue', true) : ''}
                                    <button type="button" class="secondary icon-btn cl-info-btn" onclick="this.closest('.checklist-item').classList.toggle('show-details')" title="${_t('cl_more_title')}" aria-label="${_t('cl_more_title')}"><i class="fas fa-ellipsis-vertical"></i></button>
                                </div>
                            </div>
                        </div>
                        <div class="cl-controls">
                            ${getAvatarHtml(item.assigneeId, 'avatar-sm')}
                            <select class="cl-assignee" onchange="updateGlobalCl('${parentType}', '${parentId}', ${originalIdx}, 'assigneeId', this.value)">${userOpts}</select>
                            <span class="cl-datespan cl-startspan"><input type="date" class="cl-g-date cl-start-date" value="${d}" onchange="updateGlobalClSchedule('${parentType}', '${parentId}', ${originalIdx}, this)"><input type="time" class="cl-g-time cl-start-time" value="${time}" onchange="updateGlobalClSchedule('${parentType}', '${parentId}', ${originalIdx}, this)"></span>
                            <span class="cl-datespan cl-durspan" data-ui-min="medium"><span class="cl-datelbl">${_t('cl_time')}</span><input type="number" class="cl-g-dur cl-dur-hours" value="${_durVal}" min="0" max="999" step="0.25" title="${_t('cl_dur_title')}" onchange="updateGlobalClSchedule('${parentType}', '${parentId}', ${originalIdx}, this)"><span class="cl-durunit">${_t('u_h')}</span></span>
                            ${parentType === 'task' ? clBookBtnHtml(parentId, item.id, 'wk-act wk-act-sm') : ''}
                            <button class="secondary icon-btn cl-dep-btn" data-ui-min="pro" style="padding:4px; font-size:11px; margin-left:4px; color:var(--text-muted);" onclick="openDependencyModalForCl(this)" title="${_t('cl_deps_title')}"><i class="fas fa-link"></i></button>
                            <button class="secondary icon-btn cl-delete-btn" style="color:var(--danger); margin-left:10px;" onclick="deleteGlobalCl('${parentType}', '${parentId}', ${originalIdx})" title="${_t('delete')}"><i class="fas fa-trash"></i><span class="cl-del-lbl">${_t('delete')}</span></button>
                        </div>
                    </div>
                    <div class="cl-deps-display" data-ui-min="pro" style="padding: 0 35px 4px 35px; width: 100%; display: flex; flex-wrap: wrap; gap: 4px;"></div>
                </div>`;
                return h;
            };
        _openList.forEach(item => { h += rowHtml(item); });
        h += `</div><input type="text" class="cl-quickadd" placeholder="${_t(parentType === 'stack' ? 'cl_quick_ms' : 'cl_quick_cp')}" aria-label="${_t(parentType === 'stack' ? 'cl_quick_ms' : 'cl_quick_cp')}" data-parent-type="${parentType}" data-parent-id="${parentId}">`;
        if (_doneList.length) h += `<details class="cl-done-box" data-key="${parentId}" ${clOpenDone.has(parentId) ? 'open' : ''}><summary>${_t('cl_done_section')} (${_doneList.length})</summary><div>${_doneList.map(rowHtml).join('')}</div></details>`;
        return h + `</div>`;
    };

    const fStacks = _onlyStacks ? getFilteredStacks() : []; const fTasks = _onlyStacks ? [] : getFilteredTasks(); let renderItems = [];
    fStacks.forEach(s => { let clMapped = (s.checklist || []).map((c, i) => { let copy = {...c}; copy._origIdx = i; return copy; }); const isDone = s.status === 'completed'; renderItems.push({ type: 'stack', obj: s, name: s.name, id: s.id, dueDate: s.dueDate||'', priority: 'medium', cl: clMapped, isDone: isDone, isPaused: s.status === 'paused', stackName: null, assigneeId: s.assigneeId }); });
    fTasks.forEach(t_obj => {
        let sName = null; if(t_obj.projectStackId) { const stack = appData.projectStacks.find(x => x.id === t_obj.projectStackId); if(stack) sName = stack.name; }
        let clMapped = (t_obj.checklist || []).map((c, i) => { let copy = {...c}; copy._origIdx = i; return copy; }); const isDone = isTaskDone(t_obj);
        renderItems.push({ type: 'task', obj: t_obj, name: t_obj.projectName, id: t_obj.id, dueDate: t_obj.dueDate||'', priority: t_obj.priority||'medium', cl: clMapped, isDone: isDone, isPaused: t_obj.isPaused && !isDone, stackName: sName, assigneeId: t_obj.assigneeId });
    });

    if (appData.settings.globalHideCompleted) { renderItems = renderItems.filter(item => !item.isDone); renderItems.forEach(item => { item.cl = item.cl.filter(subItem => !subItem.done); }); }
    if (activeFilters.users.length > 0) { renderItems.forEach(item => { const taskMatches = activeFilters.users.includes(item.assigneeId || ''); if (!taskMatches) { item.cl = (item.cl || []).filter(subItem => activeFilters.users.includes(subItem.assigneeId || '')); } }); }

    if (clSortKey === 'today') {
        const todayStr = new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().split('T')[0];
        renderItems = renderItems.filter(item => {
            const itemDue = item.dueDate ? item.dueDate.split('T')[0] : null; const hasDueToday = itemDue === todayStr; const clDueToday = item.cl.some(c => c.dueDate && c.dueDate.split('T')[0] === todayStr);
            if(!hasDueToday && clDueToday) { item.cl = item.cl.filter(c => c.dueDate && c.dueDate.split('T')[0] === todayStr); return true; }
            return hasDueToday || clDueToday;
        });
    }

    if (clSortKey === 'dueDate' || clSortKey === 'today') { renderItems.sort((a,b) => { if(!a.dueDate && !b.dueDate) return 0; if(!a.dueDate) return 1; if(!b.dueDate) return -1; return new Date(a.dueDate) - new Date(b.dueDate); }); } 
    else if (clSortKey === 'priority') { const pMap = { high: 3, medium: 2, low: 1 }; renderItems.sort((a,b) => (pMap[b.priority] || 0) - (pMap[a.priority] || 0)); }

    const _yaC = yaBuckets();
    renderItems.forEach(item => {
        const g = renderGroup(item.name, item.type, item.id, item.cl, item.isDone, item.isPaused, item.stackName, item.priority, item.dueDate, item.assigneeId);
        const ent = item.type === 'stack' ? (appData.projectStacks || []).find(x => x.id === item.id) : (appData.tasks || []).find(x => x.id === item.id);
        const y = yaPastYear(item.type === 'stack' ? 'stack' : 'task', ent);
        if (y) _yaC.add(y, g); else html += g;
    });
    _yaC.years().forEach(y => { const b = _yaC.get(y); html += yaDetailsHtml(mode === 'milestones' ? 'milestones' : 'checklists', y, yaLabelDone(b.n), b.html, 'ya-stack'); });
    if(renderItems.length === 0 && !hasItems) { html += `<p style="color:var(--text-muted); margin-top:20px; text-align:center;">${_onlyStacks ? t('milestones_empty') : t('checklists_empty')}</p>`; }
    c.innerHTML = html + `</div>`;
    updateDepDisplay();
}

function updateGlobalCl(type, parentId, idx, field, val) {
    let parent = type === 'stack' ? appData.projectStacks.find(x => x.id === parentId) : appData.tasks.find(x => x.id === parentId);
    if(parent && parent.checklist && parent.checklist[idx]) { 
        if(field === 'done' && val === true && isEntityLocked(parent.checklist[idx].id)) {
            showToast(_t('lock_point'), "warning");
            if(currentView === 'notes') renderNotesView(document.getElementById('mainContainer')); else renderChecklists(document.getElementById('mainContainer'), currentView === 'milestones' ? 'milestones' : 'checklists');
            return;
        }
        const oldVal = parent.checklist[idx][field];
        if ((oldVal ?? (field === 'done' ? false : '')) === val) return;
        parent.checklist[idx][field] = val; 
        { const _cpTitle = parent.checklist[idx].title || ''; const _kind = type === 'stack' ? t('act_ms') : t('act_cp');
          if (field === 'done') logActivity(val ? 'fa-check' : 'fa-rotate-left', (val ? t('act_cp_done') : t('act_cp_reopened')).replace('{k}', _kind).replace('{n}', _cpTitle));
          else if (field === 'title') logActivity('fa-pen', t('act_cp_edited').replace('{k}', _kind).replace('{n}', val || _cpTitle));
          else logActivity('fa-pen', t('act_cp_edited').replace('{k}', _kind).replace('{n}', _cpTitle)); }

        if (field === 'done' && val === true && oldVal !== true) {
            const title = parent.checklist[idx].title;
            const msg = getHistoryTimestamp() + _tf(type === 'stack' ? 'hist_ms_done' : 'hist_cp_done', { n: title });
            if (type === 'task') {
                parent.notes = parent.notes ? parent.notes + '\n' + msg : msg;
            } else {
                parent.history = parent.history ? parent.history + '\n' + msg : msg;
            }
        }

        saveToLocal(true); if(field === 'done' && val === true) clDoneToast(type, parentId, parent.checklist[idx].id); 
        if(currentView === 'notes') renderNotesView(document.getElementById('mainContainer')); else renderChecklists(document.getElementById('mainContainer'), currentView === 'milestones' ? 'milestones' : 'checklists');
    }
}
/*
 * Übernimmt Datum, Uhrzeit und Dauer aus der Wissen-Ansicht – identisch zur Logik im Modal
 * (ohne Uhrzeit entsteht ein ganztägiger Termin gemäss der eingestellten Arbeitszeiten).
 */
function updateGlobalClSchedule(type, parentId, idx, srcEl) {
    const row = srcEl && srcEl.closest ? srcEl.closest('.cl-controls') : null;
    if (!row) return;
    const dateVal = (row.querySelector('.cl-g-date') || {}).value || '';
    const timeVal = (row.querySelector('.cl-g-time') || {}).value || '';
    const durHours = parseFloat((row.querySelector('.cl-g-dur') || {}).value || '0') || 0;

    const parent = type === 'stack' ? appData.projectStacks.find(x => x.id === parentId) : appData.tasks.find(x => x.id === parentId);
    if (!(parent && parent.checklist && parent.checklist[idx])) return;

    const sched = computeChecklistSchedule(dateVal, timeVal, Math.round(durHours * 60));
    const cl = parent.checklist[idx];
    cl.startDate = sched.startDate;
    cl.dueDate = sched.dueDate;
    cl.duration = sched.duration;
    cl.allDay = sched.allDay;

    checkWorkdayWarning(sched.dueDate, 'Checklistenpunkt');
    saveToLocal(true);
}

function addGlobalCl(type, parentId, title) {
    let parent = type === 'stack' ? appData.projectStacks.find(x => x.id === parentId) : appData.tasks.find(x => x.id === parentId);
    if(parent) {
        if(!parent.checklist) parent.checklist = []; parent.checklist.push({ id: generateId(), done: false, title: title || _t('new_point'), dueDate: '', assigneeId: '', predecessors: [] }); logActivity('fa-plus', t('act_cp_added').replace('{k}', type === 'stack' ? t('act_ms') : t('act_cp')).replace('{n}', parent.name || parent.projectName || '')); saveToLocal(true); 
        if(currentView === 'notes') renderNotesView(document.getElementById('mainContainer')); else renderChecklists(document.getElementById('mainContainer'), currentView === 'milestones' ? 'milestones' : 'checklists');
    }
}
/* Löschen ohne Rückfrage-Dialog, dafür mit „Rückgängig" im Hinweis (sicherer und schneller als confirm()) */
let _clLastDeleted = null;
function deleteGlobalCl(type, parentId, idx) {
    let parent = type === 'stack' ? appData.projectStacks.find(x => x.id === parentId) : appData.tasks.find(x => x.id === parentId);
    if(parent && parent.checklist) {
        const _item = parent.checklist[idx]; if (!_item) return;
        { const _dt = _item.title || ''; logActivity('fa-trash', t('act_cp_deleted').replace('{k}', type === 'stack' ? t('act_ms') : t('act_cp')).replace('{n}', _dt)); }
        parent.checklist.splice(idx, 1); saveToLocal(true); 
        _clLastDeleted = { type, parentId, idx, item: _item };
        if(currentView === 'notes') renderNotesView(document.getElementById('mainContainer')); else renderChecklists(document.getElementById('mainContainer'), currentView === 'milestones' ? 'milestones' : 'checklists');
        _rawToast(`${escapeHtml(_tf('cl_deleted_named', { n: _item.title || _t('unnamed') }))} <button type="button" class="secondary toast-undo" onclick="clUndoDelete(this)">${_t('undo')}</button>`, 'success');
    }
}
function clUndoDelete(btn) {
    const d = _clLastDeleted; if (!d) return;
    const parent = d.type === 'stack' ? appData.projectStacks.find(x => x.id === d.parentId) : appData.tasks.find(x => x.id === d.parentId);
    if (!parent) return;
    if (!Array.isArray(parent.checklist)) parent.checklist = [];
    parent.checklist.splice(Math.min(d.idx, parent.checklist.length), 0, d.item);
    _clLastDeleted = null; saveToLocal(true);
    if(currentView === 'notes') renderNotesView(document.getElementById('mainContainer')); else if (currentView === 'checklists' || currentView === 'milestones') renderChecklists(document.getElementById('mainContainer'), currentView); else renderView();
    const tst = btn && btn.closest('.toast'); if (tst) tst.remove();
    _rawToast(_t('cl_restored'));
}
