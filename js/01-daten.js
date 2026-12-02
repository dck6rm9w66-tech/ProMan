/* ProMan · Datenmodell, Standarddaten, Speichern, Status-Grundlagen */

/* Fester Status „Pausiert" – ganz oben, weil die Daten-Normalisierung beim Laden ihn schon braucht */
var PAUSED_STATUS_ID = 'paused';


// --- 1. STATE, DATA MODEL & INIT ---
const colors16 = ['#f44336', '#e91e63', '#9c27b0', '#673ab7', '#3f51b5', '#2196f3', '#03a9f4', '#00bcd4', '#009688', '#4caf50', '#8bc34a', '#cddc39', '#ffeb3b', '#ffc107', '#ff9800', '#ff5722'];

const defaultViews = [
    { id: 'today',        name: 'Heute',            icon: 'fa-sun',              hidden: true  },
    { id: 'kanban',       name: 'Kanban Board',     icon: 'fa-columns',          hidden: false },
    { id: 'stacks',       name: 'Projekt-Stacks',   icon: 'fa-folder-open',      hidden: false },
    { id: 'list',         name: 'Liste',             icon: 'fa-list',             hidden: false },
    { id: 'planner',      name: 'Planung',          icon: 'fa-calendar-alt',     hidden: false },
    { id: 'schedule',     name: 'Kalender',          icon: 'fa-calendar-alt',     hidden: true  },
    { id: 'timeline',     name: 'Gantt-Diagramm',   icon: 'fa-stream',           hidden: true  },
    { id: 'notes',        name: 'Notizen',           icon: 'fa-sticky-note',      hidden: false },
    { id: 'checklists',   name: 'Checklisten',       icon: 'fa-check-square',     hidden: false },
    { id: 'milestones',   name: 'Milestones',        icon: 'fa-flag',             hidden: false },
    { id: 'time',         name: 'Zeiterfassung',     icon: 'fa-clock',            hidden: false },
    { id: 'stakeholder',  name: 'Stakeholder',       icon: 'fa-users',            hidden: false },
    { id: 'buckets',      name: 'Buckets',           icon: 'fa-box-open',         hidden: false },
    { id: 'dependencies', name: 'Abhängigkeiten',   icon: 'fa-project-diagram',  hidden: false },
    { id: 'workflows',    name: 'Workflows',         icon: 'fa-magic',            hidden: false }
];

const sidebarGroups = [
    { id: 'main', label: 'Arbeit', collapsible: false, views: ['kanban', 'list', 'stacks', 'planner'] },
    { id: 'wissen', label: 'Ressourcen', collapsible: false, views: ['notes', 'checklists', 'time'] },
    { id: 'verwaltung', label: 'Verwaltung', collapsible: true, defaultOpen: false, views: ['stakeholder', 'buckets', 'dependencies', 'workflows'] }
];

let defaultData = {
    tasks: [], 
    stakeholders: [ { id: 'sh1', name: 'Design Team', color: '#ff4081' } ], 
    buckets: ['Allgemein', 'Konzept', 'Produktion', 'Marketing'],
    statuses: [ { id: 'todo', title: 'Zu erledigen' }, { id: 'inProgress', title: 'In Bearbeitung' }, { id: 'review', title: 'Prüfung' }, { id: 'done', title: 'Abgeschlossen' } ],
    defaultChecklist: ['Briefing', 'Entwurf', 'Freigabe'], 
    projectStacks: [], 
    deletedItems: [],
    customColor: '#cca300', 
    timeLogs: [],
    absences: [],
    users: [ { id: 'u1', name: 'Max Mustermann', avatar: '' } ],
    timelineMarkers: [],
    taskPresets: [],
    activityLog: [],
    stackPresets: [],
    settings: { 
        views: [...defaultViews],
        noteOrder: [],
        notifyOverdue: true, notifyDueToday: true, 
        reminders: [ { active: true, value: 2, unit: 'days' }, { active: false, value: 4, unit: 'hours' } ],
        shortcuts: { newTask: 'n', newStack: 'p', search: 'k' },
        autoDelete: { unit: 'days', value: 30 },
        trashAutoDelete: { unit: 'days', value: 30 },
        globalHideCompleted: true,
        monthlyBudget: null,
        budgetExclude: { task: [], stack: [], sh: [], bucket: [] },
        defaultHourlyRate: null,
        currency: 'EUR',
        globalHidePaused: false,
        currentUserId: 'u1',
        companyLogo: null,
        attachmentFolder: 'C:\\ProMan_Dateien\\',
        language: 'de',
        workflows: [],
        dismissedNotifs: [],
        pushNotifications: false,
        pushSystemMessages: false,
        pushedNotifs: [],
        aiEnabled: false,
        workDays: [1, 2, 3, 4, 5],
        targetHoursPerDay: 8,
        timeTrackFrom: '',
        tlPixelsPerDay: 30,
        workDayStart: '08:00',
        workDayEnd: '17:00',
        breakMinutes: 60,
        breakStart: '12:00',
        breakEnd: '13:00',
        notificationChannels: {
            overdue:   { bell: true,  toast: false, modal: false, push: false, email: false },
            dueToday:  { bell: true,  toast: false, modal: false, push: false, email: false },
            reminder1: { bell: true,  toast: false, modal: false, push: false, email: false },
            reminder2: { bell: true,  toast: false, modal: false, push: false, email: false },
            system:    { bell: false, toast: true,  modal: false, push: false, email: false }
        },
        notificationEmail: '',
        firedNotifChannels: [],
        customTheme: null
    }
};
let appData;

function isEntityCompleted(id) {
    let isComp = true; 
    const check = (item) => { 
        if(item.id === id) {
            if(item.projectName !== undefined) isComp = isTaskDone(item);
            else if(item.status !== undefined) isComp = item.status === 'completed';
            else isComp = item.done;
        }
    };
    appData.tasks.forEach(t => { check(t); if(t.checklist) t.checklist.forEach(check); });
    appData.projectStacks.forEach(s => { check(s); if(s.checklist) s.checklist.forEach(check); });
    return isComp;
}

function isEntityLocked(id) {
    const preds = tempPredecessors[id] || [];
    return preds.some(pId => !isEntityCompleted(pId));
}

function getEntityName(id) {
    let name = 'Unbekannt';
    const check = (item, parentName) => { if(item.id === id) name = parentName ? `${parentName} > ${item.name||item.projectName||item.title}` : (item.name||item.projectName||item.title); };
    appData.tasks.forEach(t => { check(t); if(t.checklist) t.checklist.forEach(c => check(c, t.projectName)); });
    appData.projectStacks.forEach(s => { check(s); if(s.checklist) s.checklist.forEach(c => check(c, s.name)); });
    return name;
}
function generateId() { return '_' + Math.random().toString(36).substr(2, 9); }

function saveToLocal(skipRender = false) { _fcRiskCache = null; try { ensureFixedStatuses(); migratePausedTasks(); } catch (e) {} recordEntityChanges(); try { undoNoteChange(); } catch (e) {} localStorage.setItem('proman_v2_data', JSON.stringify(appData)); if(!skipRender){ renderFilterChips(); renderView(); updateNotificationsBadge(); updateActiveUserIcon(); syncMobileFilterMenu(); } }

// AUTO-DELETE LOGIC
function performAutoDelete() {
    const ad = appData.settings.autoDelete; if(!ad || ad.unit === 'never') return;
    let multiplier = 1; if(ad.unit === 'days') multiplier = 86400000; if(ad.unit === 'weeks') multiplier = 604800000; if(ad.unit === 'months') multiplier = 2592000000; if(ad.unit === 'years') multiplier = 31536000000;
    const threshold = Date.now() - (ad.value * multiplier); const lastStatusId = appData.statuses.length > 0 ? appData.statuses[appData.statuses.length-1].id : null;
    let tasksDeleted = false; let stacksDeleted = false;

    appData.tasks = appData.tasks.filter(t_obj => {
        const isDone = t_obj.status === lastStatusId;
        if(isDone) {
            if(!t_obj.completedAt) { t_obj.completedAt = Date.now(); return true; }
            if(t_obj.completedAt < threshold) { appData.deletedItems.push({ type: 'task', data: t_obj, deletedAt: Date.now() }); tasksDeleted = true; return false; }
        }
        return true;
    });

    appData.projectStacks = appData.projectStacks.filter(s => {
        if(s.status === 'completed') {
            if(!s.completedAt) { s.completedAt = Date.now(); return true; }
            if(s.completedAt < threshold) { 
                appData.deletedItems.push({ type: 'stack', data: s, deletedAt: Date.now() });
                const childTasks = appData.tasks.filter(t_obj => t_obj.projectStackId === s.id);
                appData.tasks = appData.tasks.filter(t_obj => t_obj.projectStackId !== s.id);
                childTasks.forEach(ct => { appData.deletedItems.push({ type: 'task', data: ct, deletedAt: Date.now(), isChild: true }); });
                stacksDeleted = true; return false; 
            }
        }
        return true;
    });

    const td = appData.settings.trashAutoDelete;
    if(td && td.unit !== 'never') {
        let tMult = 1; if(td.unit === 'hours') tMult = 3600000; if(td.unit === 'days') tMult = 86400000;
        const trashThreshold = Date.now() - (td.value * tMult); const beforeLen = appData.deletedItems.length;
        appData.deletedItems = appData.deletedItems.filter(item => { return item.deletedAt >= trashThreshold; });
        if(beforeLen > appData.deletedItems.length) { tasksDeleted = true; }
    }

    if(tasksDeleted || stacksDeleted) { saveToLocal(true); console.log('ProMan: Automatische Löschung/Papierkorb-Bereinigung ausgeführt.'); }
}
