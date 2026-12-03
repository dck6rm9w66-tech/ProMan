/* ProMan · Änderungshistorie, Rückgängig/Wiederholen */

function getHistoryTimestamp() {
    const now = new Date();
    const dateStr = now.toLocaleDateString(ttLocale(), {day: '2-digit', month: '2-digit', year: 'numeric'});
    const timeStr = now.toLocaleTimeString(ttLocale(), {hour: '2-digit', minute: '2-digit'});
    return `[Note | ${dateStr}, ${timeStr}] `;
}
function handleHistoryFocus(el) { if(el.value.trim() === '') { el.value = getHistoryTimestamp(); } }
function handleHistoryKeydown(e, el) {
    if(e.key === 'Enter') {
        e.preventDefault(); const start = el.selectionStart; const end = el.selectionEnd; const ts = '\n' + getHistoryTimestamp();
        el.value = el.value.substring(0, start) + ts + el.value.substring(end); el.selectionStart = el.selectionEnd = start + ts.length;
    }
}

function formatTimeDiff(minutes) {
    if(minutes < 60) return `${minutes} ${_t('u_min')}`;
    if(minutes < 1440) { const h = Math.floor(minutes/60); const m = minutes % 60; return `${h} ${_t('u_hrs')} ${m > 0 ? m+' '+_t('u_min') : ''}`; }
    return `${Math.floor(minutes/1440)} ${_t('u_days')}`;
}
/* ============================================================
   ÄNDERUNGSHISTORIE (Status, Priorität, Start-/Fälligkeitsdatum)
   Statt jede einzelne Änderungsstelle (Dialog, Kanban-Ziehen, Gantt,
   Workflows, Pausieren, Hintergrundprüfung …) anzupassen, wird bei jedem
   Speichern der aktuelle Stand mit dem zuletzt bekannten verglichen.
   Abweichungen landen als Zeile in der Historie des Elements:
   Aufgaben -> Feld „notes" (im Dialog: Historie), Stacks -> Feld „history".
   ============================================================ */
let _histSnap = null;

function histField(kind) { return kind === 't' ? 'notes' : 'history'; }
function histSnapOf(e) {
    return { status: e.status || '', priority: e.priority || '', startDate: e.startDate || '', dueDate: e.dueDate || '', isPaused: !!e.isPaused };
}
function histBuildSnapshot() {
    const m = {};
    (appData.tasks || []).forEach(x => { if (x && x.id) m['t:' + x.id] = histSnapOf(x); });
    (appData.projectStacks || []).forEach(x => { if (x && x.id) m['s:' + x.id] = histSnapOf(x); });
    return m;
}
function histStatusLabel(kind, v) {
    if (!v) return '–';
    if (kind === 's') return ({ active: t('stack_status_active'), paused: t('status_paused'), completed: t('stack_status_completed') })[v] || v;
    if (v === 'done') return t('col_completed');
    const s = (appData.statuses || []).find(x => x.id === v);
    return s ? statusTitle(s) : v;
}
function histPrioLabel(v) { return ({ high: t('prio_high'), medium: t('prio_med'), low: t('prio_low') })[v] || v || '–'; }
function histDateLabel(v) {
    if (!v) return '–';
    const [d, tm] = String(v).split('T');
    const p = d.split('-');
    const ds = p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : d;
    return tm ? `${ds} ${tm.slice(0, 5)}` : ds;
}
function histAppendLine(e, kind, line) {
    const f = histField(kind);
    const msg = getHistoryTimestamp() + line;
    e[f] = e[f] ? e[f] + '\n' + msg : msg;
}
/* Für jede Neuzuweisung/jeden Import: aktuellen Stand übernehmen, ohne Einträge zu erzeugen */
function histResetSnapshot() { _histSnap = null; }

function recordEntityChanges() {
    try {
        if (!_histSnap) { _histSnap = histBuildSnapshot(); return; }
        const next = {};
        const handle = (kind, e) => {
            if (!e || !e.id) return;
            const key = kind + ':' + e.id;
            const cur = histSnapOf(e);
            next[key] = cur;
            const old = _histSnap[key];
            if (!old) return; /* neu angelegt – keine Änderung im eigentlichen Sinn */
            const fmt = (k, a, b) => t(k).replace('{a}', a).replace('{b}', b);
            if (old.status !== cur.status) histAppendLine(e, kind, fmt('hist_status', histStatusLabel(kind, old.status), histStatusLabel(kind, cur.status)));
            if (kind === 't' && old.isPaused !== cur.isPaused) histAppendLine(e, kind, cur.isPaused ? t('hist_paused') : t('hist_resumed'));
            if (old.priority !== cur.priority) histAppendLine(e, kind, fmt('hist_prio', histPrioLabel(old.priority), histPrioLabel(cur.priority)));
            if (old.startDate !== cur.startDate) histAppendLine(e, kind, fmt('hist_start', histDateLabel(old.startDate), histDateLabel(cur.startDate)));
            if (old.dueDate !== cur.dueDate) histAppendLine(e, kind, fmt('hist_due', histDateLabel(old.dueDate), histDateLabel(cur.dueDate)));
        };
        (appData.tasks || []).forEach(e => handle('t', e));
        (appData.projectStacks || []).forEach(e => handle('s', e));
        _histSnap = next;
    } catch (err) { console.error('Änderungshistorie fehlgeschlagen', err); }
}


/* ══════════════════════════════════════════════════════════════════
   RÜCKGÄNGIG (Strg/Cmd+Z) / WIEDERHOLEN (Strg+Y bzw. Strg+Umschalt+Z)
   Bis zu 20 Schritte. Jede gespeicherte Datenänderung wird ein Schritt; schnell aufeinander
   folgende Speichervorgänge (< 0,7 s, z. B. Drag & Drop mit Folgeänderungen) bilden einen Schritt.
   Nicht rückgängig gemacht werden technische Zustände (Benachrichtigungen, Workflow-Merkliste,
   aktiver Benutzer, Admin-Rechte, Ansicht-Modus) – sie bleiben beim Zurückgehen wie sie sind.
   ══════════════════════════════════════════════════════════════════ */
const UNDO_MAX = 20;
const UNDO_VOL_TOP = ['activityLog', 'mailOutbox', 'customBellNotifs', 'access'];
const UNDO_VOL_SET = ['wfBgState', 'dismissedNotifs', 'pushedNotifs', 'firedNotifChannels', 'snoozedNotifs', 'currentUserId', 'onboardingCompleted', 'uiMode', 'mailCatchupDone', 'pushNotifications', 'pushSystemMessages'];
let _undoStack = [], _redoStack = [], _undoBase = null, _undoOpen = false, _undoTimer = null, _undoSuspend = false;
function undoSemantic() {
    const top = appData, set = appData && appData.settings;
    try {
        return JSON.stringify(appData, function (k, v) {
            if (this === top && UNDO_VOL_TOP.includes(k)) return undefined;
            if (this === set && UNDO_VOL_SET.includes(k)) return undefined;
            return v;
        });
    } catch (e) { return null; }
}
function undoInit() { _undoBase = undoSemantic(); _undoStack = []; _redoStack = []; }
/* aus saveToLocal: Änderung gegenüber dem letzten Stand merken */
function undoNoteChange() {
    if (_undoSuspend || !appData) return;
    const sem = undoSemantic(); if (sem === null) return;
    if (_undoBase === null) { _undoBase = sem; return; }
    if (sem === _undoBase) return;
    if (!_undoOpen) {
        _undoStack.push(_undoBase);
        if (_undoStack.length > UNDO_MAX) _undoStack.shift();
        _redoStack = [];
        _undoOpen = true;
    }
    _undoBase = sem;
    clearTimeout(_undoTimer);
    _undoTimer = setTimeout(() => { _undoOpen = false; }, 700);
}
function undoApply(snapshot) {
    const next = JSON.parse(snapshot);
    UNDO_VOL_TOP.forEach(k => { if (appData[k] !== undefined) next[k] = appData[k]; else delete next[k]; });
    if (!next.settings) next.settings = {};
    UNDO_VOL_SET.forEach(k => { if (appData.settings && appData.settings[k] !== undefined) next.settings[k] = appData.settings[k]; });
    appData = next;
    _undoSuspend = true;
    try { saveToLocal(); } finally { _undoSuspend = false; }
    _undoBase = undoSemantic(); _undoOpen = false; clearTimeout(_undoTimer);
    try { _histSnap = histBuildSnapshot(); } catch (e) {}
    try { applyUiMode(); if (window.Shell) window.Shell.rebuildNav(); } catch (e) {}
}
function undoModalOpen() { return !!document.querySelector('.modal-overlay.active, .modal.active, #acLock.open'); }
function undoStep() {
    if (undoModalOpen()) return false;
    if (_undoOpen) { _undoOpen = false; clearTimeout(_undoTimer); }
    if (!_undoStack.length) { _rawToast(_t('undo_empty'), 'info'); return true; }
    _redoStack.push(_undoBase);
    undoApply(_undoStack.pop());
    _rawToast(`${_tf('undo_done', { n: _undoStack.length })} <button type="button" class="secondary toast-undo" onclick="redoStep(); this.closest('.toast') && this.closest('.toast').remove();">${_t('redo')}</button>`, 'success');
    return true;
}
function redoStep() {
    if (undoModalOpen()) return false;
    if (!_redoStack.length) { _rawToast(_t('redo_empty'), 'info'); return true; }
    _undoStack.push(_undoBase);
    if (_undoStack.length > UNDO_MAX) _undoStack.shift();
    undoApply(_redoStack.pop());
    _rawToast(_tf('redo_done', { n: _redoStack.length }), 'success');
    return true;
}

/* ---- Einheitliches Löschmuster ----
   Gelöscht wird sofort und ohne Rückfrage-Dialog; der Hinweis bietet „Rückgängig“.
   Aufruf: const snap = undoSemantic(); …löschen…; pmUndoToast(text, snap); */
let _pmDelSnap = null;
function pmUndoToast(msg, snap) {
    _pmDelSnap = snap || null;
    if (!_pmDelSnap) { _rawToast(escapeHtml(msg), 'success'); return; }
    _rawToast(`${escapeHtml(msg)} <button type="button" class="secondary toast-undo" onclick="pmUndoDelete(this)">${_t('undo')}</button>`, 'success');
}
function pmUndoDelete(btn) {
    const snap = _pmDelSnap; if (!snap) return;
    _pmDelSnap = null;
    const tst = btn && btn.closest('.toast'); if (tst) tst.remove();
    try { undoApply(snap); } catch (e) { return; }
    try { renderView(); } catch (e) {}
    try { if (document.querySelector('#settingsModal.active')) renderSettings(); } catch (e) {}
    try { if (typeof wfUpdateNavBadge === 'function') wfUpdateNavBadge(); } catch (e) {}
    _rawToast(_t('restored'), 'success');
}
