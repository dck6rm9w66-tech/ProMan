/* ProMan · Suche, Filter, Mehrfachauswahl, Sortierung */

// --- 3. FILTER & GLOBALE SUCHE ---
function openSearchModal() {
    document.getElementById('searchModal').classList.add('active');
    setTimeout(() => {
        document.getElementById('globalSearchInput').focus();
    }, 100);
}

function closeSearchModal() {
    document.getElementById('searchModal').classList.remove('active');
    document.getElementById('globalSearchInput').value = '';
    document.getElementById('globalSearchResults').innerHTML = '<div style="padding:40px 20px; text-align:center; color:var(--text-muted); font-size:14px;"><i class="fas fa-search" style="font-size:32px; opacity:0.3; margin-bottom:15px; display:block;"></i> ' + _t('search_hint_html') + '</div>';
}

function performGlobalSearch(q) {
    const container = document.getElementById('globalSearchResults');
    if (!q || q.trim().length < 2) {
        container.innerHTML = '<div style="padding:40px 20px; text-align:center; color:var(--text-muted); font-size:14px;"><i class="fas fa-search" style="font-size:32px; opacity:0.3; margin-bottom:15px; display:block;"></i> ' + _t('search_hint_html') + '</div>';
        return;
    }
    
    q = q.toLowerCase().trim();
    let results = [];
    
    const highlight = (text, query) => {
        if(!text) return '';
        let plain = String(text).replace(/<[^>]*>?/gm, '');
        const idx = plain.toLowerCase().indexOf(query);
        if(idx === -1) return plain.substring(0, 80) + (plain.length > 80 ? '...' : '');
        
        const start = Math.max(0, idx - 30);
        const end = Math.min(plain.length, idx + query.length + 30);
        let excerpt = plain.substring(start, end);
        if(start > 0) excerpt = '...' + excerpt;
        if(end < plain.length) excerpt = excerpt + '...';
        
        const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
        return excerpt.replace(regex, '<mark style="background:var(--primary-color); color:white; padding:0 2px; border-radius:2px;">$1</mark>');
    };

    appData.tasks.forEach(t => {
        if ((t.projectName || '').toLowerCase().includes(q)) {
            results.push({ type: 'task', id: t.id, title: t.projectName, matchType: _t('sr_task_name'), excerpt: highlight(t.projectName, q), icon: 'fa-tasks' });
        }
        if ((t.description || '').toLowerCase().includes(q)) {
            results.push({ type: 'task', id: t.id, title: t.projectName, matchType: _t('sr_note'), excerpt: highlight(t.description, q), icon: 'fa-sticky-note' });
        }
        if ((t.notes || '').toLowerCase().includes(q)) {
            results.push({ type: 'task', id: t.id, title: t.projectName, matchType: _t('sr_history'), excerpt: highlight(t.notes, q), icon: 'fa-history' });
        }
        if (t.checklist) {
            t.checklist.forEach(c => {
                if ((c.title || '').toLowerCase().includes(q)) {
                    results.push({ type: 'task', id: t.id, title: t.projectName, matchType: _t('sr_checklist'), excerpt: highlight(c.title, q), icon: 'fa-check-square' });
                }
            });
        }
    });

    appData.projectStacks.forEach(s => {
        if ((s.name || '').toLowerCase().includes(q)) {
            results.push({ type: 'stack', id: s.id, title: s.name, matchType: _t('sr_stack_name'), excerpt: highlight(s.name, q), icon: 'fa-folder' });
        }
        if ((s.notes || '').toLowerCase().includes(q)) {
            results.push({ type: 'stack', id: s.id, title: s.name, matchType: _t('sr_note'), excerpt: highlight(s.notes, q), icon: 'fa-sticky-note' });
        }
        if ((s.history || '').toLowerCase().includes(q)) {
            results.push({ type: 'stack', id: s.id, title: s.name, matchType: _t('sr_history'), excerpt: highlight(s.history, q), icon: 'fa-history' });
        }
        if (s.checklist) {
            s.checklist.forEach(c => {
                if ((c.title || '').toLowerCase().includes(q)) {
                    results.push({ type: 'stack', id: s.id, title: s.name, matchType: _t('sr_milestone'), excerpt: highlight(c.title, q), icon: 'fa-flag' });
                }
            });
        }
    });

    if (results.length === 0) {
        container.innerHTML = '<div style="padding:40px 20px; text-align:center; color:var(--text-muted); font-size:14px;">' + _t('sr_no_results') + '</div>';
        return;
    }

    let html = '<div style="display:flex; flex-direction:column;">';
    results.forEach(r => {
        const clickFn = r.type === 'task' ? `closeSearchModal(); openModal('${r.id}')` : `closeSearchModal(); openStackModal('${r.id}')`;
        html += `<div style="padding: 12px 15px; border-bottom: 1px solid var(--border-color); cursor: pointer; transition: all var(--m-base) var(--m-ease);" onmouseover="this.style.backgroundColor='var(--primary-lightest)'" onmouseout="this.style.backgroundColor='transparent'" onclick="${clickFn}">
            <div style="display:flex; justify-content:space-between; margin-bottom: 6px; align-items:center;">
                <b style="font-size:14px; color:var(--text-main);"><i class="fas ${r.icon}" style="color:var(--primary-color); margin-right:6px;"></i> ${r.title}</b>
                <span style="font-size:10px; background:var(--bg-color); border:1px solid var(--border-color); padding: 2px 6px; border-radius:10px; color:var(--text-muted);">${r.matchType}</span>
            </div>
            <div style="font-size:12px; color:var(--text-muted);">${r.excerpt}</div>
        </div>`;
    });
    html += '</div>';
    container.innerHTML = html;
}

function toggleFilterMenu(e) {
    e.stopPropagation(); const el = document.getElementById('filterMenu'); const btn = document.getElementById('mainFilterDropdown');
    if (el.style.display === 'none' || el.style.display === '') { el.style.display = 'flex'; btn.classList.add('open'); } 
    else { el.style.display = 'none'; btn.classList.remove('open'); }
}

/* …-Menue (Export & Backup) per Klick oeffnen – auf Touchgeraeten gibt es kein Hover. */
function toggleExportMenu(e) {
    e.stopPropagation();
    const dd = document.getElementById('exportDropdown');
    if (dd) dd.classList.toggle('open');
}

function closeAllMultiSelects(e) { 
    if(!e.target.closest('.ms-wrapper')) { document.querySelectorAll('.ms-dropdown').forEach(d => d.classList.remove('open')); } 
    if(!e.target.closest('#exportDropdown')) { const _ed = document.getElementById('exportDropdown'); if(_ed) _ed.classList.remove('open'); }
    if(!e.target.closest('.filter-dropdown-container') && !e.target.closest('#mobileFilterMenu')) {
        const fm = document.getElementById('filterMenu'); const btn = document.getElementById('mainFilterDropdown');
        if(fm) { fm.style.display = 'none'; } if(btn) { btn.classList.remove('open'); }
    }
    
    // BUGFIX für Mobile-Benachrichtigungen (Klicks auf Items schliessen das Menü nicht mehr vorzeitig ab)
    {
        const nd = document.getElementById('notifContainer');
        /* Mobil per Klick geöffnet – oder am Desktop per Klick auf eine Mitteilung aufgeklappt */
        if(nd && nd.style.display === 'block' && (window.innerWidth <= 1089 || nd.dataset.pinned)) {
            if(!e.target.closest('#notifContainer') && !e.target.closest('.dropdown')) {
                nd.style.display = ''; delete nd.dataset.pinned;
                if (window.innerWidth <= 1089) nd.style.display = 'none';
            }
        }
    }
}

function toggleMS(id, e) { 
    e.stopPropagation(); const el = document.getElementById(id); const isOpen = el.classList.contains('open'); 
    document.querySelectorAll('.ms-dropdown').forEach(d => d.classList.remove('open')); 
    if(!isOpen) el.classList.add('open'); 
}

/* Termin-Risiko-Stufen als Filteroptionen (gleiche Stufen, Farben und Icons wie im Widget) */
function riskFilterItems() {
    return FC_RISK_DEFS().map(d => ({ id: d[0], name: `<i class="fas ${d[3]}" style="color:${d[2]}; width:14px; text-align:center;"></i> ${d[1]}` }));
}

function buildMSHTML(filterKey, items, valField, nameField) {
    let h = `<div class="ms-actions"><span onclick="mssetAll('${filterKey}', true, event)">${_t('ms_all')}</span><span onclick="mssetAll('${filterKey}', false, event)">${_t('ms_none')}</span></div>`;
    items.forEach(i => {
        let val = valField ? i[valField] : i; let name = nameField ? i[nameField] : i;
        if (filterKey === 'status') { const _so = (appData.statuses || []).find(x => x.id === val); if (_so) name = statusTitle(_so); }
        const checked = (activeFilters[filterKey] || []).includes(val) ? 'checked' : '';
        h += `<label class="ms-option" onclick="event.stopPropagation()"><input type="checkbox" value="${val}" ${checked} onchange="msToggleItem('${filterKey}', this.value, this.checked)"> ${name}</label>`;
    });
    return h;
}

function initFilters() {
    const baseHtml = `
        <label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:bold; cursor:pointer; padding-bottom:5px;">
            <input type="checkbox" id="global_hide_comp_gen" ${appData.settings.globalHideCompleted ? 'checked' : ''} onchange="updateGlobalHideComp(this.checked)"> <span data-i18n="filter_hide_comp">${t('filter_hide_comp')}</span>
        </label>
        <label data-ui-min="medium" style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:bold; cursor:pointer; padding-bottom:10px; border-bottom:1px solid var(--border-color);">
            <input type="checkbox" id="global_hide_paused_gen" ${appData.settings.globalHidePaused ? 'checked' : ''} onchange="updateGlobalHidePaused(this.checked)"> <span data-i18n="filter_hide_paused">${t('filter_hide_paused')}</span>
        </label>
        <div style="font-size:12px; font-weight:bold; color:var(--text-muted); margin-top:5px; margin-bottom:5px;" data-i18n="filter_by">${t('filter_by')}</div>
        <div class="ms-wrapper" data-ui-min="medium"><div class="ms-btn" id="btn_ms_users" onclick="toggleMS('ms_users', event)"><span data-i18n="btn_users">${t('btn_users')}</span> <i class="fas fa-chevron-down"></i></div><div class="ms-dropdown" id="ms_users">${buildMSHTML('users', appData.users, 'id', 'name')}</div></div>
        <div class="ms-wrapper"><div class="ms-btn" id="btn_ms_stack" onclick="toggleMS('ms_stack', event)"><span data-i18n="btn_stacks">${t('btn_stacks')}</span> <i class="fas fa-chevron-down"></i></div><div class="ms-dropdown" id="ms_stack">${buildMSHTML('stack', appData.projectStacks, 'id', 'name')}</div></div>
        <div class="ms-wrapper"><div class="ms-btn" id="btn_ms_sh" onclick="toggleMS('ms_sh', event)"><span data-i18n="btn_sh">${t('btn_sh')}</span> <i class="fas fa-chevron-down"></i></div><div class="ms-dropdown" id="ms_sh">${buildMSHTML('sh', appData.stakeholders, 'id', 'name')}</div></div>
        <div class="ms-wrapper"><div class="ms-btn" id="btn_ms_bucket" onclick="toggleMS('ms_bucket', event)"><span data-i18n="btn_buckets">${t('btn_buckets')}</span> <i class="fas fa-chevron-down"></i></div><div class="ms-dropdown" id="ms_bucket">${buildMSHTML('bucket', appData.buckets, null, null)}</div></div>
        <div class="ms-wrapper"><div class="ms-btn" id="btn_ms_status" onclick="toggleMS('ms_status', event)"><span data-i18n="btn_status">${t('btn_status')}</span> <i class="fas fa-chevron-down"></i></div><div class="ms-dropdown" id="ms_status">${buildMSHTML('status', appData.statuses, 'id', 'title')}</div></div>
        <div class="ms-wrapper" data-ui-min="medium"><div class="ms-btn" id="btn_ms_risk" onclick="toggleMS('ms_risk', event)"><span data-i18n="btn_risk">${t('btn_risk')}</span> <i class="fas fa-chevron-down"></i></div><div class="ms-dropdown" id="ms_risk">${buildMSHTML('risk', riskFilterItems(), 'id', 'name')}</div></div>
    `;

    document.getElementById('desktopFilterContent').innerHTML = baseHtml;
    if(document.getElementById('mobileFilterContainer')) { document.getElementById('mobileFilterContainer').innerHTML = baseHtml.replace(/_gen/g, '_mobile_gen'); }
    
    ['users', 'stack', 'sh', 'bucket', 'status', 'risk'].forEach(key => {
        document.querySelectorAll(`#btn_ms_${key}`).forEach(btn => {
            if (activeFilters[key] && activeFilters[key].length > 0) btn.classList.add('active-filter'); else btn.classList.remove('active-filter');
        });
    });
    renderFilterChips();
}

function syncMobileFilterMenu() { if(document.getElementById('mobileFilterContainer') && document.getElementById('mobileFilterContainer').innerHTML !== '') { initFilters(); } }

function updateFilterBadge() {
    const totalFilters = activeFilters.users.length + activeFilters.stack.length + activeFilters.sh.length + activeFilters.bucket.length + activeFilters.status.length + (activeFilters.risk || []).length;
    const _anyFilter = (totalFilters > 0 || appData.settings.globalHideCompleted || appData.settings.globalHidePaused);
    const _fbtn = document.getElementById('mainFilterDropdown'); if(_fbtn) _fbtn.classList.toggle('has-active-filter', _anyFilter);
    const _fdot = document.getElementById('filterActiveDot'); if(_fdot) _fdot.style.display = _anyFilter ? 'block' : 'none';
}

function updateGlobalHideComp(isChecked) { appData.settings.globalHideCompleted = isChecked; saveToLocal(); updateFilterBadge(); }
function updateGlobalHidePaused(isChecked) { appData.settings.globalHidePaused = isChecked; saveToLocal(); updateFilterBadge(); }

function mssetAll(filterKey, checkAll, e) {
    e.stopPropagation(); let items = [];
    if(filterKey==='users') items = appData.users.map(x=>x.id);
    if(filterKey==='stack') items = appData.projectStacks.map(x=>x.id); 
    if(filterKey==='sh') items = appData.stakeholders.map(x=>x.id);
    if(filterKey==='bucket') items = appData.buckets; 
    if(filterKey==='status') items = appData.statuses.map(x=>x.id);
    if(filterKey==='risk') items = FC_RISK_DEFS().map(d => d[0]);
    activeFilters[filterKey] = checkAll ? items : []; saveToLocal(); initFilters(); 
}
function msToggleItem(filterKey, val, isChecked) {
    if(!activeFilters[filterKey]) activeFilters[filterKey] = [];
    if(isChecked && !activeFilters[filterKey].includes(val)) activeFilters[filterKey].push(val);
    else if(!isChecked) activeFilters[filterKey] = activeFilters[filterKey].filter(v => v !== val);
    saveToLocal(); initFilters();
}
function removeFilter(filterKey, val) { activeFilters[filterKey] = activeFilters[filterKey].filter(v => v !== val); saveToLocal(); initFilters(); }

function renderFilterChips() {
    const container = document.getElementById('activeFilterChips'); let html = '';
    activeFilters.users.forEach(v => { const o = appData.users.find(x=>x.id===v); if(o) html+=`<div class="chip">${_t('chip_user')} ${o.name} <i class="fas fa-times" onclick="removeFilter('users', '${v}')"></i></div>`; });
    activeFilters.stack.forEach(v => { const o = appData.projectStacks.find(x=>x.id===v); if(o) html+=`<div class="chip">${_t('chip_stack')} ${o.name} <i class="fas fa-times" onclick="removeFilter('stack', '${v}')"></i></div>`; });
    activeFilters.sh.forEach(v => { const o = appData.stakeholders.find(x=>x.id===v); if(o) html+=`<div class="chip">${_t('chip_sh')} ${o.name} <i class="fas fa-times" onclick="removeFilter('sh', '${v}')"></i></div>`; });
    activeFilters.bucket.forEach(v => { html+=`<div class="chip">${_t('chip_bucket')} ${v} <i class="fas fa-times" onclick="removeFilter('bucket', '${v}')"></i></div>`; });
    
    activeFilters.status.forEach(v => { 
        { const o = appData.statuses.find(x=>x.id===v); if(o) html+=`<div class="chip">${_t('chip_status')} ${statusTitle(o)} <i class="fas fa-times" onclick="removeFilter('status', '${v}')"></i></div>`; }
    });
    (activeFilters.risk || []).forEach(v => { const d = FC_RISK_DEFS().find(x => x[0] === v); if(d) html+=`<div class="chip" data-ui-min="medium">${_t('chip_risk')} ${d[1]} <i class="fas fa-times" onclick="removeFilter('risk', '${v}')"></i></div>`; });
    container.innerHTML = html;
    updateFilterBadge();
}

function getFilteredTasks() {
    const hideDone = appData.settings.globalHideCompleted; const hidePaused = appData.settings.globalHidePaused;
    return appData.tasks.filter(t_obj => {
        if(hideDone && isTaskDone(t_obj)) return false;
        if(hidePaused && t_obj.isPaused && !isTaskDone(t_obj)) return false;
        
        if(activeFilters.users.length > 0) { const matchUser = activeFilters.users.includes(t_obj.assigneeId || '') || (t_obj.checklist || []).some(c => activeFilters.users.includes(c.assigneeId || '')); if(!matchUser) return false; }
        if(activeFilters.stack.length > 0 && !activeFilters.stack.includes(t_obj.projectStackId || '')) return false;
        if(activeFilters.sh.length > 0 && !activeFilters.sh.includes(t_obj.stakeholderId || '')) return false;
        if(activeFilters.bucket.length > 0 && !activeFilters.bucket.includes(t_obj.bucket || '')) return false;
        
        if(activeFilters.status.length > 0) {
            let match = activeFilters.status.includes(t_obj.status);
            if (!match) return false;
        }
        if(activeFilters.risk && activeFilters.risk.length > 0 && !activeFilters.risk.includes(riskOfTask(t_obj))) return false;

        return true;
    });
}

function kanbanPassesUserFilters(t_obj) {
    /* wie getFilteredTasks, aber OHNE den „Abgeschlossene ausblenden"-Filter,
       damit die Spalte Abgeschlossen immer gefüllt ist. */
    if(activeFilters.users.length > 0) { const matchUser = activeFilters.users.includes(t_obj.assigneeId || '') || (Array.isArray(t_obj.assigneeIds) && t_obj.assigneeIds.some(id => activeFilters.users.includes(id))); if(!matchUser) return false; }
    if(activeFilters.stack.length > 0 && !activeFilters.stack.includes(t_obj.projectStackId || '')) return false;
    if(activeFilters.sh.length > 0 && !activeFilters.sh.includes(t_obj.stakeholderId || '')) return false;
    if(activeFilters.bucket.length > 0 && !activeFilters.bucket.includes(t_obj.bucket || '')) return false;
    return true;
}

function getFilteredStacks() { 
    const hideDone = appData.settings.globalHideCompleted; const hidePaused = appData.settings.globalHidePaused;
    
    return appData.projectStacks.filter(s => { 
        if(hideDone && s.status === 'completed') return false;
        if(hidePaused && s.status === 'paused') return false;
        
        if(activeFilters.users.length > 0) { const matchUser = activeFilters.users.includes(s.assigneeId || '') || (s.checklist || []).some(c => activeFilters.users.includes(c.assigneeId || '')); if(!matchUser) return false; }
        if(activeFilters.stack.length > 0 && !activeFilters.stack.includes(s.id)) return false; 
        if(activeFilters.sh.length > 0 && !activeFilters.sh.includes(s.stakeholderId || '')) return false;
        if(activeFilters.bucket.length > 0 && !activeFilters.bucket.includes(s.bucket || '')) return false;
        
        if(activeFilters.status.length > 0) {
            /* Nur „Pausiert" gewählt → auch bei Stacks nur pausierte zeigen */
            const wantsPaused = activeFilters.status.includes(PAUSED_STATUS_ID);
            if (wantsPaused && activeFilters.status.length === 1 && s.status !== 'paused') return false;
        }
        /* Termin-Risiko: Stack bleibt sichtbar, wenn er selbst, eine seiner Aufgaben oder ein Milestone
           die gewählte Stufe hat – sonst verschwänden passende Aufgaben in Liste und Gantt mit ihm */
        if(activeFilters.risk && activeFilters.risk.length > 0) {
            const rf = activeFilters.risk;
            const hit = rf.includes(riskOfStack(s))
                || appData.tasks.some(tk => tk.projectStackId === s.id && rf.includes(riskOfTask(tk)))
                || (s.checklist || []).some(ms => rf.includes(riskOfItem(ms, 'stack', s)));
            if (!hit) return false;
        }

        return true; 
    }); 
}

// --- GLOBAL SORT HELPER ---
function applySort(arr, sortKey) {
    if(sortKey === 'none') return arr;
    return arr.sort((a,b) => {
        let objA = a.d || a; let objB = b.d || b;
        let nameA = objA.projectName || objA.name || objA.title || ''; let nameB = objB.projectName || objB.name || objB.title || '';
        
        if (sortKey === 'name') { return nameA.localeCompare(nameB); } 
        else if (sortKey === 'dueDate') {
            if(!objA.dueDate && !objB.dueDate) return 0; if(!objA.dueDate) return 1; if(!objB.dueDate) return -1;
            return new Date(objA.dueDate) - new Date(objB.dueDate);
        } else if (sortKey === 'priority') {
            const pMap = { high: 3, medium: 2, low: 1 };
            let pA = objA.priority || 'medium'; let pB = objB.priority || 'medium';
            return (pMap[pB] || 0) - (pMap[pA] || 0); 
        }
        return 0;
    });
}

function getSortButtonsHTML(currentKey, jsVarName) {
    return `<div class="pm-toolbar" style="display:flex; justify-content:flex-start; margin-bottom:20px; flex-wrap:wrap; gap:10px;">
        <button class="secondary ${currentKey==='none'?'active':''}" onclick="${jsVarName}='none'; renderView()"><i class="fas fa-list"></i> ${t('default')}</button>
        <button class="secondary ${currentKey==='name'?'active':''}" onclick="${jsVarName}='name'; renderView()"><i class="fas fa-sort-alpha-down"></i> ${t('name')}</button>
        <button class="secondary ${currentKey==='dueDate'?'active':''}" onclick="${jsVarName}='dueDate'; renderView()"><i class="far fa-calendar-alt"></i> ${t('sort_due')}</button>
        <button class="secondary ${currentKey==='priority'?'active':''}" onclick="${jsVarName}='priority'; renderView()"><i class="fas fa-exclamation"></i> ${t('priority')}</button>
    </div>`;
}

// LIST
function toggleSort(key) { if(listSort.key === key) listSort.desc = !listSort.desc; else { listSort.key = key; listSort.desc = false; } renderView(); }
/* Termin-Risiko: kritischste Stufe zuerst; ohne Risiko (kein Termin / abgeschlossen) immer am Ende,
   gleiche Stufe nach Fälligkeit */
const RISK_SORT_RANK = { overdue: 0, risk: 1, tight: 2, ok: 3, noest: 4 };
function sortByRisk(arr, riskOf = riskOfTask) {
    const rank = (tk) => { const r = riskOf(tk); return r && r in RISK_SORT_RANK ? RISK_SORT_RANK[r] : null; };
    return arr.sort((a, b) => {
        const rA = rank(a), rB = rank(b);
        if (rA === null || rB === null) return rA === rB ? 0 : (rA === null ? 1 : -1);
        if (rA !== rB) return listSort.desc ? rB - rA : rA - rB;
        const dA = a.dueDate || '', dB = b.dueDate || '';
        return dA < dB ? -1 : dA > dB ? 1 : 0;
    });
}
function sortArray(arr) { if (listSort.key === 'risk') return sortByRisk(arr); return arr.sort((a,b) => { let vA = a[listSort.key] || ''; let vB = b[listSort.key] || ''; if(typeof vA === 'string') vA = vA.toLowerCase(); if(typeof vB === 'string') vB = vB.toLowerCase(); if(vA < vB) return listSort.desc ? 1 : -1; if(vA > vB) return listSort.desc ? -1 : 1; return 0; }); }
function getSortIcon(key) { return listSort.key === key ? (listSort.desc ? '<i class="fas fa-sort-down"></i>' : '<i class="fas fa-sort-up"></i>') : '<i class="fas fa-sort" style="color:var(--border-color)"></i>'; }
