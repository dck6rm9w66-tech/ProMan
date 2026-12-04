/* ProMan · Suche, Filter, Mehrfachauswahl, Sortierung */

// --- 3. FILTER & GLOBALE SUCHE ---
/* Globale Suche: gruppierte Treffer je Aufgabe/Stack, Bereichsfilter,
   Tastatursteuerung (↑ ↓ ↵), zuletzt gesuchte Begriffe, Sprung in den passenden Tab. */
const SRCH = { q: '', scope: 'all', active: -1, items: [], more: {}, timer: 0, data: null };
const SRCH_KINDS = {
    name:  { icon: 'fa-font',         scope: null    },
    cl:    { icon: 'fa-square-check', scope: 'cl'    },
    ms:    { icon: 'fa-flag',         scope: 'cl'    },
    note:  { icon: 'fa-note-sticky',  scope: 'notes' },
    hist:  { icon: 'fa-clock-rotate-left', scope: 'hist' }
};
const SRCH_SCOPES = ['all', 'tasks', 'stacks', 'cl', 'notes', 'hist'];
const SRCH_LIMIT = 6;

function _srchRecent() { try { return JSON.parse(localStorage.getItem('pm_search_recent') || '[]').slice(0, 5); } catch (e) { return []; } }
function _srchRemember(q) {
    q = (q || '').trim(); if (q.length < 2) return;
    try { const r = _srchRecent().filter(x => x.toLowerCase() !== q.toLowerCase()); r.unshift(q); localStorage.setItem('pm_search_recent', JSON.stringify(r.slice(0, 5))); } catch (e) {}
}

function openSearchModal() {
    const m = document.getElementById('searchModal');
    m.classList.add('active');
    const inp = document.getElementById('globalSearchInput');
    if (!inp.value) pmSearchRender(); 
    setTimeout(() => { inp.focus(); inp.select(); }, 60);
}

function closeSearchModal() {
    if (typeof aiAbort === 'function') aiAbort();
    document.getElementById('searchModal').classList.remove('active');
    const inp = document.getElementById('globalSearchInput');
    inp.value = ''; SRCH.q = ''; SRCH.data = null; SRCH.scope = 'all'; SRCH.more = {};
    const clr = document.querySelector('#searchModal .srch-clear'); if (clr) clr.hidden = true;
    clearTimeout(SRCH.timer);
    setTimeout(() => { if (!document.getElementById('searchModal').classList.contains('active')) pmSearchRender(); }, 250);
}

function pmSearchInput(v) {
    clearTimeout(SRCH.timer);
    const clr = document.querySelector('#searchModal .srch-clear'); if (clr) clr.hidden = !v;
    SRCH.timer = setTimeout(() => { SRCH.more = {}; performGlobalSearch(v); }, 110);
}
function pmSearchClear() {
    const inp = document.getElementById('globalSearchInput');
    inp.value = ''; pmSearchInput(''); clearTimeout(SRCH.timer); performGlobalSearch(''); inp.focus();
}
function pmSearchUse(q) { const inp = document.getElementById('globalSearchInput'); inp.value = q; pmSearchInput(q); clearTimeout(SRCH.timer); performGlobalSearch(q); inp.focus(); }
function pmSearchScope(sc) { SRCH.scope = sc; SRCH.more = {}; pmSearchRender(); document.getElementById('globalSearchInput').focus(); }
function pmSearchMore(grp) { SRCH.more[grp] = true; pmSearchRender(); }

/* Rückwärtskompatibel: wird auch von alten Aufrufern verwendet */
function performGlobalSearch(q) {
    SRCH.q = (q || '').trim();
    SRCH.data = SRCH.q.length >= 2 ? _srchCollect(SRCH.q) : null;
    pmSearchRender();
}

function _srchCollect(raw) {
    const terms = raw.toLowerCase().split(/\s+/).filter(Boolean);
    const plain = v => String(v == null ? '' : v).replace(/<[^>]*>?/gm, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    const hit = txt => { const l = txt.toLowerCase(); return terms.some(t => l.includes(t)); };
    const out = [];
    const consider = (type, obj, title, fields) => {
        const hay = (title + ' ' + fields.map(f => f.text).join(' ')).toLowerCase();
        if (!terms.every(t => hay.includes(t))) return;
        const matches = fields.filter(f => f.text && hit(f.text));
        const tl = title.toLowerCase();
        let score = 0;
        if (tl.includes(raw.toLowerCase())) score += 60;
        if (tl.startsWith(terms[0])) score += 30;
        score += terms.filter(t => tl.includes(t)).length * 15;
        score += Math.min(matches.length, 5) * 2;
        out.push({ type, id: obj.id, obj, title, matches, nameHit: terms.some(t => tl.includes(t)), score });
    };
    (appData.tasks || []).forEach(t => {
        const f = [];
        if (t.description) f.push({ kind: 'note', text: plain(t.description) });
        if (t.notes) f.push({ kind: 'hist', text: plain(t.notes) });
        (t.checklist || []).forEach(c => c && c.title && f.push({ kind: 'cl', text: plain(c.title), done: !!(c.done || c.completed || c.checked) }));
        consider('task', t, plain(t.projectName) || '—', f);
    });
    (appData.projectStacks || []).forEach(s => {
        const f = [];
        if (s.notes) f.push({ kind: 'note', text: plain(s.notes) });
        if (s.history) f.push({ kind: 'hist', text: plain(s.history) });
        (s.checklist || []).forEach(c => c && c.title && f.push({ kind: 'ms', text: plain(c.title), done: !!(c.done || c.completed || c.checked) }));
        consider('stack', s, plain(s.name) || '—', f);
    });
    out.sort((a, b) => (b.score - a.score) || ((a.type === 'task' && isTaskDone(a.obj)) - (b.type === 'task' && isTaskDone(b.obj))) || a.title.localeCompare(b.title));
    return { terms, results: out };
}

function _srchHl(text, terms, ctx) {
    let s = String(text || '');
    if (ctx) {
        const l = s.toLowerCase(); let idx = -1;
        terms.forEach(t => { const i = l.indexOf(t); if (i >= 0 && (idx < 0 || i < idx)) idx = i; });
        if (idx > ctx) { const cut = s.lastIndexOf(' ', idx - ctx + 10); s = '…' + s.slice(cut > 0 && cut < idx ? cut + 1 : idx - ctx); }
        if (s.length > ctx * 3.2) s = s.slice(0, Math.round(ctx * 3.2)).replace(/\s+\S*$/, '') + '…';
    }
    let h = escapeHtml(s);
    const re = terms.map(t => escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|');
    return re ? h.replace(new RegExp('(' + re + ')', 'gi'), '<mark class="srch-hl">$1</mark>') : h;
}

function _srchPasses(r, sc) {
    if (sc === 'all') return true;
    if (sc === 'tasks') return r.type === 'task';
    if (sc === 'stacks') return r.type === 'stack';
    return r.matches.some(m => SRCH_KINDS[m.kind].scope === sc);
}

function _srchMeta(r) {
    const bits = [];
    if (r.type === 'task') {
        const t = r.obj;
        const st = (appData.statuses || []).find(x => x.id === t.status);
        const stack = t.projectStackId && (appData.projectStacks || []).find(x => x.id === t.projectStackId);
        if (stack) bits.push(`<span class="srch-meta-i"><i class="fas fa-layer-group"></i>${escapeHtml(stack.name || '')}</span>`);
        if (st) bits.push(`<span class="srch-st${isTaskDone(t) ? ' is-done' : ''}">${escapeHtml(statusTitle(st))}</span>`);
        if (t.dueDate && typeof fmtDate === 'function') {
            const over = !isTaskDone(t) && new Date(t.dueDate) < new Date(new Date().toDateString());
            bits.push(`<span class="srch-meta-i${over ? ' is-over' : ''}"><i class="far fa-calendar"></i>${escapeHtml(fmtDate(t.dueDate))}</span>`);
        }
    } else {
        const n = (appData.tasks || []).filter(x => x.projectStackId === r.id).length;
        bits.push(`<span class="srch-meta-i"><i class="fas fa-list-check"></i>${n} ${escapeHtml(_t('tasks'))}</span>`);
    }
    return bits.join('');
}

function pmSearchRender() {
    const box = document.getElementById('globalSearchResults');
    const scopes = document.getElementById('srchScopes');
    const cnt = document.getElementById('srchCount');
    if (!box) return;
    SRCH.items = []; SRCH.active = -1;

    if (!SRCH.data) {
        scopes.hidden = true; if (cnt) cnt.textContent = '';
        const rec = _srchRecent();
        let h = '';
        if (SRCH.q.length === 1) { box.innerHTML = ''; return; }
        if (rec.length) {
            h += `<div class="srch-group"><div class="srch-gh"><span>${escapeHtml(_t('sr_recent'))}</span></div>`;
            rec.forEach(q => { h += `<div class="srch-row srch-recent" role="option" onclick="pmSearchUse(this.dataset.q)" data-q="${escapeHtml(q)}"><span class="srch-ico"><i class="fas fa-clock-rotate-left"></i></span><span class="srch-main"><span class="srch-title">${escapeHtml(q)}</span></span><i class="fas fa-arrow-turn-up srch-go"></i></div>`; });
            h += '</div>';
        }
        if (typeof aiOn === 'function' && aiOn()) {
            const act = (ico, k, fn) => `<div class="srch-row srch-recent srch-ai-act" role="option" onclick="closeSearchModal(); ${fn}"><span class="srch-ico is-ai"><i class="fas ${ico}"></i></span><span class="srch-main"><span class="srch-title">${escapeHtml(_t(k))}</span></span><i class="fas fa-arrow-right srch-go"></i></div>`;
            h += `<div class="srch-group"><div class="srch-gh"><span><i class="fas fa-wand-magic-sparkles"></i> ${escapeHtml(_t('ai_title'))}</span></div>${act('fa-comments', 'ai_a_ask', 'aiAskDialog()')}${act('fa-list-check', 'ai_a_tasks', 'aiTasksFromText()')}${act('fa-file-lines', 'ai_a_week', 'aiWeeklyReport()')}</div>`;
        }
        h += `<div class="srch-empty${(rec.length || (typeof aiOn === 'function' && aiOn())) ? ' is-compact' : ''}"><i class="fas fa-magnifying-glass"></i><p>${escapeHtml(_t('sr_hint'))}</p><small>${escapeHtml(_t('sr_tip'))}</small></div>`;
        box.innerHTML = h;
        SRCH.items = [...box.querySelectorAll('.srch-row')];
        return;
    }

    const { terms, results } = SRCH.data;
    // Bereichs-Chips mit Anzahl
    const counts = {}; SRCH_SCOPES.forEach(sc => counts[sc] = results.filter(r => _srchPasses(r, sc)).length);
    if (SRCH.scope !== 'all' && !counts[SRCH.scope]) SRCH.scope = 'all';
    scopes.hidden = !results.length;
    scopes.innerHTML = SRCH_SCOPES.filter(sc => sc === 'all' || counts[sc]).map(sc =>
        `<button type="button" role="tab" class="srch-chip${SRCH.scope === sc ? ' is-on' : ''}" aria-selected="${SRCH.scope === sc}" onclick="pmSearchScope('${sc}')">${escapeHtml(_t('sr_scope_' + sc))}<span>${counts[sc]}</span></button>`).join('');

    const list = results.filter(r => _srchPasses(r, SRCH.scope));
    const aiRow = (typeof aiOn === 'function' && aiOn() && SRCH.q.length >= 3)
        ? `<div class="srch-group srch-ai-group"><div class="srch-row srch-ai-row" role="option" onclick="pmSearchAsk(SRCH.q)">
            <span class="srch-ico is-ai"><i class="fas fa-wand-magic-sparkles"></i></span>
            <span class="srch-main"><span class="srch-title">${escapeHtml(_tf('ai_srch_ask', { q: SRCH.q }))}</span><span class="srch-meta">${escapeHtml(_t('ai_srch_ask_d'))}</span></span>
            <i class="fas fa-arrow-right srch-go"></i></div></div>` : '';
    const aiFirst = aiRow && typeof aiLooksLikeQuestion === 'function' && aiLooksLikeQuestion(SRCH.q);
    if (cnt) cnt.textContent = list.length ? (list.length === 1 ? _t('sr_count_one') : _tf('sr_count', { n: list.length })) : '';

    if (!list.length) {
        box.innerHTML = aiRow + `<div class="srch-empty is-none${aiRow ? ' is-compact' : ''}"><i class="fas fa-magnifying-glass-minus"></i><p>${escapeHtml(_tf('sr_none_title', { q: SRCH.q }))}</p><small>${escapeHtml(_t('sr_none_hint'))}</small></div>`;
        SRCH.items = [...box.querySelectorAll('.srch-row')]; if (SRCH.items.length) _srchSetActive(0, true);
        return;
    }

    const groups = [['task', 'sr_scope_tasks'], ['stack', 'sr_scope_stacks']];
    let h = '';
    groups.forEach(([type, key]) => {
        const g = list.filter(r => r.type === type);
        if (!g.length) return;
        const shown = SRCH.more[type] ? g : g.slice(0, SRCH_LIMIT);
        h += `<div class="srch-group"><div class="srch-gh"><span>${escapeHtml(_t(key))}</span><b>${g.length}</b></div>`;
        shown.forEach(r => {
            const ms = r.matches.filter(m => SRCH.scope === 'all' || SRCH.scope === 'tasks' || SRCH.scope === 'stacks' || SRCH_KINDS[m.kind].scope === SRCH.scope);
            const first = ms[0];
            const tab = first && !r.nameHit ? first.kind : (SRCH.scope !== 'all' && first ? first.kind : '');
            const done = r.type === 'task' && isTaskDone(r.obj);
            h += `<div class="srch-row${done ? ' is-done' : ''}" role="option" data-type="${r.type}" data-id="${escapeHtml(r.id)}" data-tab="${tab}" onclick="pmSearchOpen(this)">
                <span class="srch-ico ${r.type === 'stack' ? 'is-stack' : ''}"><i class="fas ${r.type === 'stack' ? 'fa-layer-group' : (done ? 'fa-circle-check' : 'fa-file-lines')}"></i></span>
                <span class="srch-main">
                    <span class="srch-top"><span class="srch-title">${_srchHl(r.title, terms)}</span></span>
                    <span class="srch-meta">${_srchMeta(r)}</span>`;
            ms.slice(0, 2).forEach(m => {
                const lbl = { cl: 'sr_checklist', ms: 'sr_milestone', note: 'sr_note', hist: 'sr_history' }[m.kind];
                h += `<span class="srch-hit"><i class="fas ${SRCH_KINDS[m.kind].icon}" title="${escapeHtml(_t(lbl))}"></i><em>${escapeHtml(_t(lbl))}</em><span class="srch-ex${m.done ? ' is-done' : ''}">${_srchHl(m.text, terms, 34)}</span></span>`;
            });
            if (ms.length > 2) h += `<span class="srch-hit srch-hit-more">+${ms.length - 2}</span>`;
            h += `</span><i class="fas fa-arrow-right srch-go"></i></div>`;
        });
        if (shown.length < g.length) h += `<button type="button" class="srch-more" onclick="pmSearchMore('${type}')">${escapeHtml(_tf('sr_more', { n: g.length - shown.length }))}</button>`;
        h += '</div>';
    });
    box.innerHTML = aiFirst ? aiRow + h : h + aiRow;
    box.scrollTop = 0;
    SRCH.items = [...box.querySelectorAll('.srch-row')];
    _srchSetActive(0, true);
    if (typeof PM !== 'undefined' && PM.level && PM.level() && PM.run) {
        SRCH.items.slice(0, 8).forEach((el, i) => PM.run(el, { opacity: [0, 1], y: [4, 0] }, { duration: 0.16, delay: i * 0.018, ease: PM.EASE_OUT }));
    }
}

function _srchSetActive(i, noScroll) {
    if (!SRCH.items.length) { SRCH.active = -1; return; }
    i = (i + SRCH.items.length) % SRCH.items.length;
    SRCH.items.forEach((el, k) => { el.classList.toggle('is-active', k === i); el.setAttribute('aria-selected', k === i); el.id = k === i ? 'srchActive' : ''; });
    SRCH.active = i;
    const inp = document.getElementById('globalSearchInput'); if (inp) inp.setAttribute('aria-activedescendant', 'srchActive');
    if (!noScroll) SRCH.items[i].scrollIntoView({ block: 'nearest' });
}

function pmSearchKey(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!SRCH.items.length) return;
        e.preventDefault();
        _srchSetActive(SRCH.active < 0 ? (e.key === 'ArrowDown' ? 0 : -1) : SRCH.active + (e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(SRCH.timer);
        const v = e.target.value.trim();
        if (v !== SRCH.q) { performGlobalSearch(v); return; }
        const el = SRCH.items[SRCH.active];
        if (el) el.click();
    }
}

function pmSearchOpen(el) {
    const { type, id, tab } = el.dataset;
    _srchRemember(SRCH.q);
    closeSearchModal();
    if (type === 'task') openModal(id); else openStackModal(id);
    const map = type === 'task'
        ? { cl: 'tab-detail', note: 'tab-detail', hist: 'tab-detail' }
        : { ms: 'stab-detail', note: 'stab-detail', hist: 'stab-tasks' };
    const target = map[tab];
    if (!target) return;
    setTimeout(() => {
        const fn = type === 'task' ? 'switchTaskTab' : 'switchStackTab';
        const btn = document.querySelector(`button[onclick*="${fn}('${target}'"]`);
        if (btn && btn.offsetParent !== null) btn.click();
    }, 30);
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
        <div class="form-label" style="margin-top:6px;" data-i18n="filter_by">${t('filter_by')}</div>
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
