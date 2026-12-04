/* ProMan · Navigation: Seitenleiste, Ansichtswechsel, Menüs, Navigations-Editor */

/* ══════════════════════════════════════════════════════════════════
   Pro: Navigationsleiste frei belegen (links am Desktop, unten am Handy)
   appData.settings.customNav = [{ k, label, icon, lenses: [lensId, …] }] – null = Standard
   ══════════════════════════════════════════════════════════════════ */
let nvIconOpen = -1;
function nvDefaultList() {
    return (window.Shell ? window.Shell.PLACES : []).map(p => ({ k: p.k, label: '', icon: p.icon, lenses: p.lenses.map(l => l.v) }));
}
function nvList() {
    const cn = appData.settings.customNav;
    return (Array.isArray(cn) && cn.length ? cn : nvDefaultList()).map(it => ({ k: it.k, label: it.label || '', icon: it.icon || 'fa-circle', lenses: (it.lenses || []).slice() }));
}
function nvCommit(list) {
    appData.settings.customNav = list;
    saveToLocal(true);
    try { if (window.Shell) { window.Shell.rebuildNav(); } } catch (e) {}
    renderNavEditor();
}
function nvLensById(id) { return (window.Shell ? window.Shell.LENS_CATALOG : []).find(c => c.id === id); }
function nvDefLabel(k) { const p = (window.Shell ? window.Shell.PLACES : []).find(x => x.k === k); return p ? window.Shell.placeLabel(p) : ''; }
function nvRename(i, v) { const l = nvList(); if (!l[i]) return; l[i].label = v.trim(); appData.settings.customNav = l; saveToLocal(true); try { window.Shell.rebuildNav(); } catch (e) {} }
function nvMove(i, d) { const l = nvList(); const j = i + d; if (!l[i] || j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; nvIconOpen = -1; nvCommit(l); }
function nvRemove(i) {
    const l = nvList(); if (l.length <= 1) return showToast(_t('nv_keep_one'), 'error');
    l.splice(i, 1); nvIconOpen = -1; nvCommit(l);
}
function nvAddItem() { const l = nvList(); l.push({ k: 'c_' + Math.random().toString(36).slice(2, 8), label: _t('nv_new_item'), icon: 'fa-star', lenses: [] }); nvIconOpen = -1; nvCommit(l); }
function nvSetIcon(i, ic) { const l = nvList(); if (!l[i]) return; l[i].icon = ic; nvIconOpen = -1; nvCommit(l); }
function nvToggleIcons(i) { nvIconOpen = nvIconOpen === i ? -1 : i; renderNavEditor(); }
function nvAddLens(i, id) { if (!id) return; const l = nvList(); if (!l[i]) return; if (!l[i].lenses.includes(id)) l[i].lenses.push(id); nvCommit(l); }
function nvLensMove(i, j, d) { const l = nvList(); const a = l[i] && l[i].lenses; if (!a) return; const k = j + d; if (k < 0 || k >= a.length) return; [a[j], a[k]] = [a[k], a[j]]; nvCommit(l); }
function nvLensRemove(i, j) { const l = nvList(); if (!l[i]) return; l[i].lenses.splice(j, 1); nvCommit(l); }
function nvReset() { appData.settings.customNav = null; nvIconOpen = -1; saveToLocal(true); try { window.Shell.rebuildNav(); } catch (e) {} renderNavEditor(); showToast(_t('nv_reset_done'), 'success'); }
function renderNavEditor() {
    const host = document.getElementById('set_nav_editor'); if (!host || !window.Shell) return;
    const list = nvList(), custom = window.Shell.customNavActive();
    const cat = window.Shell.LENS_CATALOG, lbl = window.Shell.lensLabel;
    const groups = window.Shell.PLACES.map(p => ({ k: p.k, name: window.Shell.placeLabel(p), items: cat.filter(c => c.group === p.k) }));
    const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const items = list.map((it, i) => {
        const chips = it.lenses.map((id, j) => { const c = nvLensById(id); if (!c) return ''; return `<span class="nv-chip"><i class="fas ${c.i}"></i><span>${esc(lbl(c))}</span>
            <button type="button" class="secondary nv-mini" onclick="nvLensMove(${i},${j},-1)" ${j === 0 ? 'disabled' : ''} title="${_t('nv_left')}" aria-label="${_t('nv_left')}"><i class="fas fa-chevron-left"></i></button>
            <button type="button" class="secondary nv-mini" onclick="nvLensMove(${i},${j},1)" ${j === it.lenses.length - 1 ? 'disabled' : ''} title="${_t('nv_right')}" aria-label="${_t('nv_right')}"><i class="fas fa-chevron-right"></i></button>
            <button type="button" class="secondary nv-mini nv-x" onclick="nvLensRemove(${i},${j})" title="${_t('nv_remove_view')}" aria-label="${_t('nv_remove_view')}"><i class="fas fa-xmark"></i></button></span>`; }).join('');
        const opts = groups.map(g => `<optgroup label="${esc(g.name)}">${g.items.map(c => `<option value="${c.id}" ${it.lenses.includes(c.id) ? 'disabled' : ''}>${esc(lbl(c))}</option>`).join('')}</optgroup>`).join('');
        return `<div class="nv-item${it.lenses.length ? '' : ' is-empty'}">
            <div class="nv-head">
                <button type="button" class="secondary nv-icon" onclick="nvToggleIcons(${i})" title="${_t('nv_icon')}" aria-label="${_t('nv_icon')}" aria-expanded="${nvIconOpen === i}"><i class="fas ${it.icon}"></i></button>
                <input type="text" class="nv-name" value="${esc(it.label)}" placeholder="${esc(nvDefLabel(it.k) || _t('nv_new_item'))}" maxlength="24" onchange="nvRename(${i}, this.value)" aria-label="${_t('nv_name')}">
                <div class="nv-acts">
                    <button type="button" class="secondary nv-mini" onclick="nvMove(${i},-1)" ${i === 0 ? 'disabled' : ''} title="${_t('nv_up')}" aria-label="${_t('nv_up')}"><i class="fas fa-arrow-up"></i></button>
                    <button type="button" class="secondary nv-mini" onclick="nvMove(${i},1)" ${i === list.length - 1 ? 'disabled' : ''} title="${_t('nv_down')}" aria-label="${_t('nv_down')}"><i class="fas fa-arrow-down"></i></button>
                    <button type="button" class="secondary nv-mini nv-x" onclick="nvRemove(${i})" title="${_t('nv_remove_item')}" aria-label="${_t('nv_remove_item')}"><i class="fas fa-trash"></i></button>
                </div>
            </div>
            ${nvIconOpen === i ? `<div class="nv-icons">${window.Shell.NAV_ICONS.map(ic => `<button type="button" class="secondary nv-icon-opt${ic === it.icon ? ' on' : ''}" onclick="nvSetIcon(${i},'${ic}')" aria-label="${ic}"><i class="fas ${ic}"></i></button>`).join('')}</div>` : ''}
            <div class="nv-lenses">${chips || `<span class="nv-empty">${_t('nv_no_views')}</span>`}
                <select class="nv-add" onchange="nvAddLens(${i}, this.value)" aria-label="${_t('nv_add_view')}"><option value="">+ ${_t('nv_add_view')}</option>${opts}</select>
            </div>
        </div>`;
    }).join('');
    const used = new Set(); list.forEach(it => it.lenses.forEach(id => used.add(id)));
    const unused = cat.filter(c => !used.has(c.id));
    host.innerHTML = `<div class="nv-section">
        <h4><i class="fas fa-bars-staggered"></i> <span>${_t('nv_title')}</span>${custom ? `<span class="nv-badge">${_t('nv_custom')}</span>` : ''}</h4>
        <p class="nv-hint">${_t('nv_hint')}</p>
        <div class="nv-list">${items}</div>
        ${unused.length ? `<p class="nv-unused"><i class="fas fa-eye-slash"></i> ${_tf('nv_unused', { v: unused.map(c => esc(lbl(c))).join(', ') })}</p>` : ''}
        ${list.filter(it => it.lenses.length).length > 5 ? `<p class="nv-unused"><i class="fas fa-mobile-screen"></i> ${_t('nv_many')}</p>` : ''}
        <div class="nv-foot">
            <button type="button" class="secondary" onclick="nvAddItem()"><i class="fas fa-plus"></i> ${_t('nv_add_item')}</button>
            ${custom ? `<button type="button" class="secondary nv-reset" onclick="nvReset()"><i class="fas fa-rotate-left"></i> ${_t('nv_reset')}</button>` : ''}
        </div>
    </div>`;
}

// --- MOBILE SPECIFIC MENUS & SEARCH LOGIC ---
function toggleNotifMenu(e) {
    if(window.innerWidth <= 1089) {
        e.preventDefault(); e.stopPropagation();
        const dd = document.getElementById('notifContainer');
        if(dd.style.display === 'block') { dd.style.display = 'none'; }
        else { dd.style.display = 'block'; renderNotificationDropdown(); }
    }
}

function closeMobileAddMenu() { document.getElementById('mobileAddMenu').classList.remove('active'); }

function openMobileMoreMenu() { document.getElementById('mobileMoreMenu').classList.add('active'); }
function closeMobileMoreMenu() { document.getElementById('mobileMoreMenu').classList.remove('active'); }

function openMobileFilterMenu() {
    const deskContent = document.getElementById('filterMenu').innerHTML;
    document.getElementById('mobileFilterContainer').innerHTML = deskContent;
    document.getElementById('mobileFilterMenu').classList.add('active');
}

/* …-Menue der Kopfzeile (Telefon/Tablet) */
function openTopMoreMenu() { const m = document.getElementById('topMoreMenu'); if (m) m.classList.add('active'); }
function closeTopMoreMenu() { const m = document.getElementById('topMoreMenu'); if (m) m.classList.remove('active'); }

function openMobileExportMenu() {
    /* Robust: über die stabile ID statt über das (durch i18n veränderbare) title-Attribut */
    const src = document.getElementById('desktopExportContent')
              || document.querySelector('.topbar .dropdown[title="Export & Backup"] .dropdown-content')
              || document.querySelector('#exportDropdown .dropdown-content');
    const container = document.getElementById('mobileExportContainer');
    if (!src || !container) { showToast(_t('export_menu_na'), 'error'); return; }
    container.innerHTML = src.innerHTML;
    document.getElementById('mobileExportMenu').classList.add('active');
}
function toggleSidebar() { document.getElementById('app-sidebar').classList.toggle('collapsed'); }

function updateShortcutUI() {
    const sc = appData.settings.shortcuts || { newTask: 'n', newStack: 'p', search: 'k' };
    const searchHint = `Strg+${sc.search.toUpperCase()}`;
    const searchInput = document.getElementById('globalSearchInput');
    if(searchInput) searchInput.placeholder = (window.matchMedia && matchMedia('(max-width:1088px)').matches) ? String(t('search')).replace(/[.…\s]+$/, '') + '…' : String(t('search')).replace(/[.…\s]+$/, '') + `…  (${searchHint})`;
}

// --- SIDEBAR RENDERING ---
function renderSidebar() {
    const sidebar = document.getElementById('app-sidebar');
    let html = `<div class="logo"><button class="secondary icon-btn sidebar-toggle-btn" onclick="toggleSidebar()" style="border:none; padding:0;"><i class="fas fa-bars"></i></button><span class="logo-text">ProMan</span></div>`;

    const effectiveActive = (id) => {
        if(id === 'planner') return currentView === 'planner' || currentView === 'schedule' || currentView === 'timeline';
        return currentView === id;
    };

    const getLabel = (v) => {
        const defaultMatch = defaultViews.find(dv => dv.id === v.id);
        if(defaultMatch && v.name === defaultMatch.name) { try { return t('view_' + v.id); } catch(e) {} }
        return v.name;
    };

    sidebarGroups.forEach((group, gi) => {
        if(group.collapsible) {
            html += `<hr class="nav-divider">
            <div class="nav-section-label" onclick="toggleNavGroup('${group.id}')">
                <span class="nav-text">${group.label}</span>
                <i class="fas fa-chevron-right nav-section-arrow ${sidebarMgmtOpen ? 'open' : ''}" id="navArrow_${group.id}"></i>
            </div>`;
        } else {
            if(gi > 0) html += `<hr class="nav-divider">`;
            html += `<div class="nav-section-label"><span class="nav-text">${group.label}</span></div>`;
        }

        const itemsstyle = group.collapsible
            ? `max-height:${sidebarMgmtOpen ? '400px' : '0'}px`
            : `max-height:400px`;
        html += `<div class="nav-group-items ${group.collapsible && !sidebarMgmtOpen ? 'collapsed' : ''}" id="navGroup_${group.id}" style="${itemsstyle}">`;

        group.views.forEach(vid => {
            const v = appData.settings.views.find(sv => sv.id === vid);
            if(!v) return;
            const isActive = effectiveActive(vid) ? 'active' : '';
            const label = getLabel(v);
            html += `<div class="nav-item ${isActive}" onclick="switchView('${v.id}', this)"><i class="fas ${v.icon}"></i> <span class="nav-text">${label}</span></div>`;
        });

        html += `</div>`;
    });

    html += `<div class="nav-spacer" style="flex:1"></div><div class="nav-item" onclick="openSettings()"><i class="fas fa-cog"></i> <span class="nav-text">${t('settings')}</span></div>`;
    sidebar.innerHTML = html;
}

function toggleNavGroup(groupId) {
    if(groupId === 'verwaltung') {
        sidebarMgmtOpen = !sidebarMgmtOpen;
        const group = document.getElementById('navGroup_verwaltung');
        const arrow = document.getElementById('navArrow_verwaltung');
        if(group) {
            group.classList.toggle('collapsed', !sidebarMgmtOpen);
            group.style.maxHeight = sidebarMgmtOpen ? '400px' : '0';
        }
        if(arrow) arrow.classList.toggle('open', sidebarMgmtOpen);
    }
}

function updateActiveUserIcon() {
    const container = document.getElementById('active_user_icon');
    if(container && appData.settings.currentUserId) { container.innerHTML = getAvatarHtml(appData.settings.currentUserId, 'avatar-md', 'Mein Profil'); }
}

// --- 9. VIEWS & RENDERING ---
function switchView(view, elTarget = null) {
    if (currentView === 'notes') {
        saveCurrentNoteState();
    }

    if(view === 'schedule' || view === 'timeline') { plannerSubView = view; }

    currentView = view; 
    document.querySelectorAll('.sidebar .nav-item').forEach(el => el.classList.remove('active')); 
    document.querySelectorAll('.bottom-nav-item').forEach(el => el.classList.remove('active'));
    
    if(elTarget) {
        elTarget.classList.add('active');
    } else {
        const links = document.querySelectorAll('.sidebar .nav-item, .bottom-nav-item');
        links.forEach(l => { if(l.getAttribute('onclick') && l.getAttribute('onclick').includes(`'${view}'`)) l.classList.add('active'); });
        if(!['kanban','list','planner','notes'].includes(view)) { const mb = document.getElementById('bn_more'); if(mb) mb.classList.add('active'); }
    }

    const mgmtViews = ['stakeholder','buckets','dependencies','workflows'];
    if(mgmtViews.includes(view) && !sidebarMgmtOpen) {
        sidebarMgmtOpen = true;
        renderSidebar();
        document.querySelectorAll('.sidebar .nav-item').forEach(l => {
            if(l.getAttribute('onclick') && l.getAttribute('onclick').includes(`'${view}'`)) l.classList.add('active');
        });
    }
    
    const viewObj = appData.settings.views.find(v => v.id === view); let vTitle = viewObj ? viewObj.name : 'ProMan';
    const defaultMatch = defaultViews.find(dv => dv.id === view); if (defaultMatch && vTitle === defaultMatch.name) { vTitle = t('view_' + view); }
    
    document.getElementById('viewTitle').innerText = vTitle; 
    
    renderView(); 
    if(currentView === 'time') updateTimerDisplays();
}

function renderView() {
    const c = document.getElementById('mainContainer'); c.innerHTML = '';
    if (currentView === 'today') renderToday(c);
    else if (currentView === 'kanban') renderKanban(c);
    else if (currentView === 'list') renderList(c);
    else if (currentView === 'notes') renderNotesView(c);
    else if (currentView === 'stakeholder') renderStakeholder(c);
    else if (currentView === 'buckets') renderBuckets(c);
    else if (currentView === 'planner') renderPlanner(c);
    else if (currentView === 'schedule') renderSchedule(c);
    else if (currentView === 'timeline') renderTimeline(c);
    else if (currentView === 'stacks') renderStacks(c);
    else if (currentView === 'checklists') renderChecklists(c, 'checklists');
    else if (currentView === 'milestones') renderChecklists(c, 'milestones');
    else if (currentView === 'time') renderTimeTracking(c);
    else if (currentView === 'dependencies') renderDependenciesView(c);
    else if (currentView === 'workflows') renderWorkflowsView(c);
    applyTranslations();
    if (currentView !== 'workflows') { try { wfUpdateNavBadge(); } catch (e) {} }
}

function renderPlanner(c) {
    const tabs = [
        { id: 'schedule', label: '<i class="fas fa-calendar-alt"></i> ' + _t('calendar') },
        { id: 'timeline', label: '<i class="fas fa-stream"></i> Gantt' }
    ];
    let tabHtml = `<div style="display:flex; gap:0; background:var(--surface-color); border:1px solid var(--border-color); border-radius:var(--radius); overflow:hidden; width:fit-content; margin-bottom:20px; flex-shrink:0;">`;
    tabs.forEach((tab, idx) => {
        const active = plannerSubView === tab.id;
        tabHtml += `<button onclick="switchPlannerTab('${tab.id}')" style="
            border:none; border-radius:0; padding:9px 22px; font-size:13px; font-weight:${active?'700':'500'};
            background:${active ? 'var(--primary-color)' : 'transparent'};
            color:${active ? '#fff' : 'var(--text-muted)'};
            cursor:pointer; display:flex; align-items:center; gap:7px; transition:all var(--m-base) var(--m-ease);
            border-right:${idx < tabs.length - 1 ? '1px solid var(--border-color)' : 'none'};
        ">${tab.label}</button>`;
    });
    tabHtml += `</div>`;

    c.innerHTML = tabHtml;
    const subContainer = document.createElement('div');
    subContainer.id = 'plannerSubContainer';
    subContainer.style.cssText = 'flex:1; display:flex; flex-direction:column; min-height:0;';
    c.appendChild(subContainer);
    if(plannerSubView === 'timeline') renderTimeline(subContainer);
    else renderSchedule(subContainer);

    c.style.display = 'flex';
    c.style.flexDirection = 'column';
}

function switchPlannerTab(subView) {
    plannerSubView = subView;
    renderPlanner(document.getElementById('mainContainer'));
}
