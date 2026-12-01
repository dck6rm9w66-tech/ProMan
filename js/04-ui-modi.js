/* ProMan · Ansicht-Modi Basic · Medium · Pro */

/* ============================================================
   ANSICHT-MODI: Basic · Medium · Pro
   Basic  = nur das Kanban-Board; Aufgaben mit Checkliste, Start-/Fälligkeitsdatum,
            Stakeholder, Bucket und Notizen.
   Medium = zusätzlich Hub, Stacks, Liste, Kalender, Notizen, Checklisten und
            Zeiterfassung; Priorität, Zuständige, Aufwand, Wiederholung, Dateien, Vorlagen.
   Pro    = alles (bisherige Ansicht).
   Die Modi blenden nur aus – Daten bleiben vollständig erhalten. Elemente tragen
   data-ui-min="medium" bzw. "pro"; die Klasse ui-basic/ui-medium/ui-pro auf <html>
   blendet sie per CSS aus. Bestehende Installationen ohne Einstellung laufen als Pro.
   ============================================================ */
const UI_MODES = ['basic', 'medium', 'pro'];
const UI_MODE_VIEWS = {
    basic:  ['kanban', 'stacks'],
    medium: ['today', 'kanban', 'stacks', 'list', 'schedule', 'notes', 'checklists', 'time']
};
function uiMode() { const m = appData && appData.settings && appData.settings.uiMode; return UI_MODES.includes(m) ? m : 'pro'; }
function uiAtLeast(m) { return UI_MODES.indexOf(uiMode()) >= UI_MODES.indexOf(m); }
function uiViewAllowed(v) { const list = UI_MODE_VIEWS[uiMode()]; return (!list || list.includes(v)) && acViewAllowed(v); }

function uiDefaultView() { return uiMode() === 'basic' ? 'kanban' : 'today'; }
/* Nicht erlaubte Ansicht → nächstliegende erlaubte (z. B. Gantt → Kalender in Medium) */
function uiResolveView(v) {
    if (uiViewAllowed(v)) return v;
    if ((v === 'planner' || v === 'timeline') && uiViewAllowed('schedule')) return 'schedule';
    if (v === 'milestones' && uiViewAllowed('checklists')) return 'checklists';
    if (uiViewAllowed(uiDefaultView())) return uiDefaultView();
    /* Benutzerrechte: erste erlaubte Ansicht */
    const order = ['today', 'kanban', 'stacks', 'list', 'schedule', 'timeline', 'notes', 'checklists', 'milestones', 'stakeholder', 'buckets', 'dependencies', 'time'];
    return order.find(x => uiViewAllowed(x)) || 'kanban';
}
function applyUiMode() {
    const r = document.documentElement; const m = uiMode();
    UI_MODES.forEach(x => r.classList.toggle('ui-' + x, x === m));
    r.dataset.uiMode = m;
    try { renderUiQuick(); } catch (e) {}
    if ((!uiAtLeast('pro') || !acBudgetViewAllowed()) && typeof timeSubView !== 'undefined' && timeSubView === 'budgets') timeSubView = 'tracking';
    try { acApply(); } catch (e) {}
}
function setUiMode(m, opts = {}) {
    if (!UI_MODES.includes(m)) return;
    appData.settings.uiMode = m;
    if (m === 'basic' && typeof activeFilters !== 'undefined') {
        activeFilters.users = []; activeFilters.stack = []; activeFilters.risk = [];
        appData.settings.globalHidePaused = false;   /* „Pausiert" gibt es in Basic nicht als Option */
        try { initFilters(); renderFilterChips(); } catch (e) {}
    }
    saveToLocal(true);
    applyUiMode();
    try { if (window.Shell && window.Shell.rebuildNav) window.Shell.rebuildNav(); } catch (e) { console.warn('[ui-mode] nav', e); }
    /* Offener Einstellungs-Tab, der in diesem Modus ausgeblendet ist → ersten Tab zeigen */
    try {
        const act = document.querySelector('#settingsModal .modal-tab-btn.active');
        if (act && act.offsetParent === null) { const first = document.querySelector('#settingsModal .modal-tab-btn'); if (first) first.click(); }
    } catch (e) {}
    try { renderUiModeCards(); } catch (e) {}
    if (!uiViewAllowed(currentView)) switchView(uiResolveView(currentView));
    else { renderView(); try { if (window.Shell) window.Shell.sync(); } catch (e) {} }
    if (!opts.silent) showToast(_tf('ui_mode_set', { m: _t('ui_mode_' + m) }));
}
/* Auswahlkarten (Einstellungen, Onboarding). onPick: Name einer globalen Funktion. */
function uiModeCardsHtml(selected, onPick) {
    const ic = { basic: 'fa-seedling', medium: 'fa-layer-group', pro: 'fa-rocket' };
    return `<div class="ui-mode-cards" role="radiogroup" aria-label="${_t('ui_mode_title')}">${UI_MODES.map(m => `
        <button type="button" class="secondary ui-mode-card${m === selected ? ' on' : ''}" role="radio" aria-checked="${m === selected}" data-uimode="${m}" onclick="${onPick}('${m}', this)">
            <span class="ui-mode-ic"><i class="fas ${ic[m]}"></i></span>
            <span class="ui-mode-name">${_t('ui_mode_' + m)}${m === 'basic' ? ` <em>${_t('ui_mode_default')}</em>` : ''}</span>
            <span class="ui-mode-desc">${_t('ui_mode_' + m + '_desc')}</span>
            <span class="ui-mode-check"><i class="fas fa-check"></i></span>
        </button>`).join('')}</div>`;
}
function renderUiModeCards() {
    const host = document.getElementById('set_ui_mode_cards');
    if (host) host.innerHTML = uiModeCardsHtml(uiMode(), 'uiModePickSettings');
    try { renderNavEditor(); } catch (e) {}
}
function uiModePickSettings(m) { if (m !== uiMode()) setUiMode(m); }
/* Schnellwechsler oben in der Mitte der Kopfzeile: EIN unauffälliger Knopf.
   Jeder Klick schaltet weiter: Basic → Medium → Pro → Basic … */
function renderUiQuick() {
    const host = document.getElementById('uiQuick'); if (!host) return;
    const cur = uiMode(), lvl = UI_MODES.indexOf(cur);
    const next = UI_MODES[(lvl + 1) % UI_MODES.length];
    const tip = `${_t('ui_mode_title')}: ${_t('ui_mode_' + cur)} – ${_tf('ui_quick_next', { m: _t('ui_mode_' + next) })}`;
    const dots = UI_MODES.map((_, i) => `<i class="ui-quick-dot${i <= lvl ? ' on' : ''}"></i>`).join('');
    host.innerHTML = `<button type="button" class="ui-quick-btn" data-uiquick="${cur}" title="${tip}" aria-label="${tip}" onclick="uiQuickCycle()">
        <span class="ui-quick-dots" aria-hidden="true">${dots}</span><span class="ui-quick-lbl">${_t('ui_mode_' + cur)}</span></button>`;
}
function uiQuickCycle() {
    const next = UI_MODES[(UI_MODES.indexOf(uiMode()) + 1) % UI_MODES.length];
    setUiMode(next, { silent: true });
}
