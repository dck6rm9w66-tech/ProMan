/* ProMan · Zustand beim Laden und Startsequenz (Reihenfolge wie bisher) */

window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); _pmInstallPrompt = ev; pmUpdateInstallRow(); });
window.addEventListener('appinstalled', () => { _pmInstallPrompt = null; pmUpdateInstallRow(); });
pmRegisterServiceWorker();

let loadedData = JSON.parse(localStorage.getItem('proman_v2_data'));

if(loadedData) {
    appData = loadedData;
    if(!appData.tasks) appData.tasks = [];
    if(!appData.projectStacks) appData.projectStacks = [];
    if(!appData.deletedItems) appData.deletedItems = [];
    if(!appData.stakeholders) appData.stakeholders = defaultData.stakeholders;
    if(!appData.buckets) appData.buckets = defaultData.buckets;
    if(!appData.statuses) appData.statuses = defaultData.statuses;
    if(!appData.defaultChecklist) appData.defaultChecklist = defaultData.defaultChecklist;
    if(!appData.timeLogs) appData.timeLogs = [];
    if(!appData.absences) appData.absences = [];
    if(!appData.timelineMarkers) appData.timelineMarkers = [];
    if(!appData.customColor) appData.customColor = defaultData.customColor;
    /* Einmalige Umstellung: altes Standard-Blau → Werkstatt-Gold */
    if(appData.customColor === '#0070f2') appData.customColor = '#cca300';
    if(!appData.taskPresets) appData.taskPresets = [];
    if(!appData.stackPresets) appData.stackPresets = [];
    if(!appData.activityLog) appData.activityLog = [];
    if(!appData.users || appData.users.length === 0) appData.users = defaultData.users;
    if(!appData.customBellNotifs) appData.customBellNotifs = [];
    
    if(!appData.settings) appData.settings = defaultData.settings;
    if(appData.settings.companyLogo === undefined) appData.settings.companyLogo = null;
    if(appData.settings.language === undefined) appData.settings.language = 'de';
    if(!appData.settings.workflows) appData.settings.workflows = [];
    if(!appData.settings.dismissedNotifs) appData.settings.dismissedNotifs = [];
    
    if(appData.settings.pushNotifications === undefined) appData.settings.pushNotifications = false;
    if(appData.settings.pushSystemMessages === undefined) appData.settings.pushSystemMessages = false;
    if(!appData.settings.pushedNotifs) appData.settings.pushedNotifs = [];
    if(appData.settings.aiEnabled === undefined) appData.settings.aiEnabled = false;
    if(!appData.settings.workDays || appData.settings.workDays.length === 0) appData.settings.workDays = [1, 2, 3, 4, 5];
    if(appData.settings.tlPixelsPerDay === undefined) appData.settings.tlPixelsPerDay = 30;
    if(appData.settings.targetHoursPerDay === undefined) appData.settings.targetHoursPerDay = 8;
    if(appData.settings.timeTrackFrom === undefined) appData.settings.timeTrackFrom = '';
    if(!appData.settings.workDayStart) appData.settings.workDayStart = '08:00';
    if(!appData.settings.workDayEnd) appData.settings.workDayEnd = '17:00';
    /* Ansicht-Modi (Basic/Medium/Pro) gibt es nicht mehr – alter Wert wird entfernt */
    delete appData.settings.uiMode;
    /* Einmalig: Ganztägige Punkte bekamen ohne eigene Stunden automatisch die Länge des Arbeitstags
       als Dauer (z. B. 9 h) – das zählte fälschlich zum Aufwand. Zurück auf «leer», Aufwand neu summieren. */
    if (!appData.settings.clDurFix1) {
        try {
            const _st = appData.settings, _toMin = v => { const [h, m] = String(v || '').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
            const _day = Math.max(0, _toMin(_st.workDayEnd) - _toMin(_st.workDayStart));
            const _fix = list => { let n = 0; (list || []).forEach(c => { if (c && c.allDay && _day > 0 && parseInt(c.duration, 10) === _day) { c.duration = 0; n++; } }); return n; };
            (appData.tasks || []).forEach(t => {
                if (!_fix(t.checklist)) return;
                /* Gesamtaufwand nur neu rechnen, wenn die eigene Schätzung (Basis) bekannt ist – wie beim Speichern im Dialog */
                if (t.estimatedTimeBase === undefined) return;
                const base = parseFloat(t.estimatedTimeBase) || 0;
                const after = (t.checklist || []).reduce((a, c) => a + (parseInt(c.duration, 10) || 0), 0);
                t.estimatedTime = (base || after) ? String(Number((base + after / 60).toFixed(2))) : '';
            });
            (appData.projectStacks || []).forEach(s => _fix(s.checklist));
        } catch (e) { console.warn('clDurFix1', e); }
        appData.settings.clDurFix1 = true;
    }
    /* Altlast: das Onboarding schrieb Uhrzeiten in timeTrackFrom/timeTrackTo, die Einstellungen
       nutzen timeTrackFrom aber als Datum („Prüfung ab"). Uhrzeiten → Arbeitsbeginn/-ende. */
    {
        const _st = appData.settings, _hm = /^\d{1,2}:\d{2}$/;
        if (_hm.test(_st.timeTrackFrom || '')) { if (_st.workDayStart === '08:00') _st.workDayStart = _st.timeTrackFrom; _st.timeTrackFrom = ''; }
        if (_hm.test(_st.timeTrackTo || '')) { if (_st.workDayEnd === '17:00') _st.workDayEnd = _st.timeTrackTo; delete _st.timeTrackTo; }
        /* Pause (neu): aus bisheriger Arbeitszeit minus Soll-Stunden ableiten, damit das Soll gleich bleibt */
        if (_st.breakMinutes === undefined) {
            const span = timeToMinutes(_st.workDayEnd) - timeToMinutes(_st.workDayStart);
            const tgt = parseFloat(_st.targetHoursPerDay);
            const diff = (!isNaN(span) && !isNaN(tgt) && tgt > 0) ? Math.round(span - tgt * 60) : 0;
            _st.breakMinutes = (diff > 0 && diff <= 240) ? diff : 0;
            if (_st.breakStart === undefined) _st.breakStart = '';
            if (_st.breakEnd === undefined) _st.breakEnd = '';
        }
    }

    if(!appData.settings.notificationChannels) {
        appData.settings.notificationChannels = JSON.parse(JSON.stringify(defaultData.settings.notificationChannels));
        if(appData.settings.pushNotifications) {
            ['overdue','dueToday','reminder1','reminder2'].forEach(k => { appData.settings.notificationChannels[k].push = true; });
        }
        if(appData.settings.pushSystemMessages) { appData.settings.notificationChannels.system.push = true; }
    }
    const _defCh = defaultData.settings.notificationChannels;
    Object.keys(_defCh).forEach(evKey => {
        if(!appData.settings.notificationChannels[evKey]) appData.settings.notificationChannels[evKey] = { ..._defCh[evKey] };
        Object.keys(_defCh[evKey]).forEach(chKey => {
            if(appData.settings.notificationChannels[evKey][chKey] === undefined) appData.settings.notificationChannels[evKey][chKey] = _defCh[evKey][chKey];
        });
    });
    if(appData.settings.notificationEmail === undefined) appData.settings.notificationEmail = '';
    if(!appData.settings.firedNotifChannels) appData.settings.firedNotifChannels = [];
    if(appData.settings.customTheme === undefined) appData.settings.customTheme = null;
    
    if(!appData.settings.views || appData.settings.views.length < defaultViews.length) {
        let currentViews = appData.settings.views || [];
        defaultViews.forEach(dv => { if(!currentViews.find(cv => cv.id === dv.id)) currentViews.push(dv); });
        appData.settings.views = currentViews;
    }
    appData.settings.views.forEach(v => { if(v.hidden === undefined) v.hidden = false; });

    if(!appData.statuses.find(s => s.id === 'done')) {
        if(appData.statuses.length > 0 && appData.statuses[appData.statuses.length-1].title.toLowerCase().includes('abgeschlossen')) {
            const oldId = appData.statuses[appData.statuses.length-1].id;
            appData.statuses[appData.statuses.length-1].id = 'done';
            appData.tasks.forEach(t_obj => { if(t_obj.status === oldId) t_obj.status = 'done'; });
        } else {
            appData.statuses.push({ id: 'done', title: 'Abgeschlossen' });
        }
    }
    ensureFixedStatuses(); migratePausedTasks();

    if(!appData.settings.noteOrder) appData.settings.noteOrder = [];
    if(!appData.settings.reminders || appData.settings.reminders.length < 2) appData.settings.reminders = defaultData.settings.reminders;
    if(!appData.settings.shortcuts) appData.settings.shortcuts = defaultData.settings.shortcuts;
    if(!appData.settings.autoDelete) appData.settings.autoDelete = defaultData.settings.autoDelete;
    if(!appData.settings.trashAutoDelete) appData.settings.trashAutoDelete = defaultData.settings.trashAutoDelete;
    if(appData.settings.globalHideCompleted === undefined) appData.settings.globalHideCompleted = defaultData.settings.globalHideCompleted;
    if(appData.settings.globalHidePaused === undefined) appData.settings.globalHidePaused = false;
    if(!appData.settings.currentUserId) appData.settings.currentUserId = appData.users[0].id;
    
    if(!appData.settings.listColumns) {
        appData.settings.listColumns = { assignee: true, stakeholder: true, bucket: false, status: true, priority: true, startDate: false, dueDate: true, recurrence: false, timeSpent: false, description: false, checklist: false, files: false, notes: false, progress: true };
    } else {
        const newCols = ['bucket', 'startDate', 'recurrence', 'timeSpent', 'description', 'checklist', 'files', 'notes'];
        newCols.forEach(col => { if(appData.settings.listColumns[col] === undefined) appData.settings.listColumns[col] = false; });
    }
} else {
    appData = defaultData;
}
initTempPredecessors();

let currentView = appData.settings.views.find(v => !v.hidden && v.id !== 'schedule' && v.id !== 'timeline')?.id || appData.settings.views[0].id;
if (!viewAllowed(currentView)) currentView = resolveAllowedView(currentView);
let plannerSubView = 'schedule';
let timeSubView = 'tracking';
let sidebarMgmtOpen = false;
applyViewAccess();
try { undoInit(); } catch (e) {}
/* Admin-Modus: beim Start PIN des aktiven Benutzers abfragen (einmal pro Browser-Tab) */
if (acNeedsUnlock()) { const _acLockStart = () => acOpenLock(acCurUid()); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _acLockStart); else setTimeout(_acLockStart, 0); }
let currentTempFiles = []; 

let listSort = { key: 'dueDate', desc: false };
let clSortKey = 'none'; 
let notessortKey = 'manual'; 
let stakeholderSortKey = 'none';
let bucketSortKey = 'none';
let timelineSortKey = 'none';
let stackssortKey = 'none';

let notesListScrollPos = 0; 
let activeNoteId = null; 
let mobileNotesDetailActive = false;

let activeFilters = { stack: [], sh: [], bucket: [], status: [], users: [], risk: [] };

let scheduleMode = 'week'; 
let scheduleCurrentDate = new Date();

let activeTimers = JSON.parse(localStorage.getItem('proman_timers')) || {};
let lastPushCheck = 0;
setInterval(updateTimerDisplays, 1000); 

let currentRatingEntity = null; 
let currentRatings = { comm: null, time: null, qual: null, team: null, crea: null, satis: null };
let currentModalRating = { comm: null, time: null, qual: null, team: null, crea: null, satis: null };
let modalRatingChanged = false;
document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = (e.key || '').toLowerCase();
    if (k !== 'z' && k !== 'y') return;
    const ae = document.activeElement;
    const tag = ae ? ae.tagName : '';
    /* in Textfeldern bleibt das normale Rückgängig des Browsers */
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (ae && ae.isContentEditable)) return;
    const redo = k === 'y' || (k === 'z' && e.shiftKey);
    const handled = redo ? redoStep() : undoStep();
    if (handled) e.preventDefault();
});

// --- KEYBOARD SHORTCUTS ---
document.addEventListener('keydown', function(e) {
    const sc = appData.settings.shortcuts || { newTask: 'n', newStack: 'p', search: 'k' };
    const key = e.key.toLowerCase(); const activeEl = document.activeElement ? document.activeElement.tagName : '';
    const isContentEditable = document.activeElement.hasAttribute('contenteditable');
    const isInput = activeEl === 'INPUT' || activeEl === 'TEXTAREA' || activeEl === 'SELECT' || isContentEditable;

    if((e.ctrlKey || e.metaKey) && key === sc.search.toLowerCase()) { 
        e.preventDefault(); openSearchModal(); 
    }
    if(!isInput && !e.ctrlKey && !e.metaKey) {
        if(key === sc.newTask.toLowerCase()) { e.preventDefault(); openModal(); }
        if(key === sc.newStack.toLowerCase()) { e.preventDefault(); openStackModal(); }
    }
});
window.depConnectMode = window.depConnectMode || false;
window.depTapSource = null;
let ttRange = (() => {
    try {
        const r = JSON.parse(localStorage.getItem('proman_tt_range') || 'null');
        if (r && typeof r.preset === 'string') return { preset: r.preset, from: r.from || '', to: r.to || '' };
    } catch (e) {}
    return { preset: 'all', from: '', to: '' };
})();

// INIT
if (ensureStatusColors()) { try { localStorage.setItem('proman_v2_data', JSON.stringify(appData)); } catch (e) {} }
histResetSnapshot(); recordEntityChanges();
performAutoDelete();
changePrimaryColor(appData.customColor);
applyStoredThemeOnInit();
initFilters(); 
renderSidebar();
updateNotificationsBadge(); 
updateShortcutUI(); 
updateActiveUserIcon(); 
renderView();
startWorkflowBackgroundCheck();
