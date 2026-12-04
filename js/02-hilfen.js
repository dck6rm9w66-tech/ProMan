/* ProMan · Allgemeine Helfer: Farben, Toasts, Arbeitstage, Avatare */

/* Klick auf eine Kachel öffnet ihr Modal – aber nicht, wenn auf ein eigenes Bedienelement darin geklickt
   wurde (Knopf, Link, Eingabe, klickbare Zeile/Chip) oder gerade Text markiert wird */
function tileClick(ev, fn) {
    try { const sel = window.getSelection && window.getSelection(); if (sel && String(sel).trim() && ev.currentTarget && ev.currentTarget.contains(sel.anchorNode)) return; } catch (e) {}
    const tile = ev && ev.currentTarget;
    const hit = ev && ev.target && ev.target.closest && ev.target.closest('button, a, input, select, textarea, label, [role="button"], [onclick]');
    if (hit && hit !== tile && (!tile || tile.contains(hit))) return;
    try { const sel = window.getSelection && window.getSelection(); if (sel) sel.removeAllRanges(); } catch (e) {}
    fn();
}

/* HTML-Sonderzeichen für die Ausgabe in innerHTML maskieren (& < > ") */
function escapeHtml(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

// --- MOBILE LANGES DRÜCKEN (Ziehen) ---
/* Touch: Ziehen erst nach kurzem Gedrückthalten. Bewegt sich der Finger vorher um mehr als
   LP_TOLERANCE px, ist es ein Scroll-Wisch und es wird nichts verschoben. Maus bleibt unverändert. */
const LP_DELAY_MS = 350;
const LP_TOLERANCE = 10;
function lpHaptic() { try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {} }
function getAvatarHtml(userId, sizeCls = 'avatar-md', titleStr = '') {
    if(!userId) return ''; const u = appData.users.find(x => x.id === userId); if(!u) return '';
    const finalTitle = titleStr ? `${titleStr} (${u.name})` : u.name;
    if(u.avatar) return `<div class="avatar-wrap ${sizeCls}" title="${finalTitle}"><img src="${u.avatar}"></div>`;
    const init = u.name.substring(0,2).toUpperCase(); return `<div class="avatar-wrap ${sizeCls}" title="${finalTitle}">${init}</div>`;
}

// --- 2. CORE, THEME & TOASTS ---
function hexToRgb(hex) {
    let c;
    if(/^#([A-Fa-f0-9]{3}){1,2}$/.test(hex)){ c= hex.substring(1).split(''); if(c.length== 3) c= [c[0], c[0], c[1], c[1], c[2], c[2]]; c= '0x'+c.join(''); return [(c>>16)&255, (c>>8)&255, c&255].join(','); }
    return '0, 112, 242'; 
}

function adjustColor(color, amount) { return '#' + color.replace(/^#/, '').replace(/../g, color => ('0'+Math.min(255, Math.max(0, parseInt(color, 16) + amount)).toString(16)).substr(-2)); }

function _rawToast(msg, type='success') {
    let icon = type === 'success' ? '<i class="fas fa-check-circle" style="color:var(--success)"></i>' : (type === 'error' ? '<i class="fas fa-exclamation-circle" style="color:var(--danger)"></i>' : (type === 'warning' ? '<i class="fas fa-exclamation-triangle" style="color:var(--warning)"></i>' : '<i class="fas fa-info-circle" style="color:var(--primary-color)"></i>'));
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div'); toast.className = `toast ${type}`; toast.innerHTML = `${icon} <span>${msg}</span>`;
    container.appendChild(toast);
    /* Hinweise mit „Rückgängig" bleiben länger stehen; Ein-/Ausblenden übernimmt die Motion-Engine */
    const stay = toast.querySelector('.toast-undo') ? 6000 : (toast.textContent.length > 70 ? 7000 : 3800);
    setTimeout(() => { if (window.PM && PM.toastOut) PM.toastOut(toast); else toast.remove(); }, stay);
}

function logActivity(icon, text) {
    if (!appData.activityLog) appData.activityLog = [];
    appData.activityLog.unshift({ icon: icon, text: text, ts: Date.now() });
    if (appData.activityLog.length > 40) appData.activityLog.length = 40;
}

function showToast(msg, type='success') {
    const sysChannels = (appData && appData.settings && appData.settings.notificationChannels && appData.settings.notificationChannels.system) || { toast: true };

    if(sysChannels.toast !== false) { _rawToast(msg, type); }
    if(sysChannels.push) { sendPushNotification('ProMan', { body: String(msg).replace(/<[^>]*>/g, '') }); }
    if(sysChannels.modal) { showNotifModal('ProMan', msg, type === 'error' ? 'danger' : type); }
    if(sysChannels.email && appData && appData.settings && appData.settings.notificationEmail) {
        triggerEmailNotif('ProMan Systemmeldung', msg);
    }
}


function moveItemInArray(arr, draggedId, targetId, insertAfter) {
    if (draggedId === targetId) return false;
    const draggedIdx = arr.findIndex(x => x.id === draggedId); if (draggedIdx === -1) return false;
    const item = arr.splice(draggedIdx, 1)[0];
    const targetIdx = arr.findIndex(x => x.id === targetId);
    if (targetIdx === -1) { arr.push(item); } else { arr.splice(targetIdx + (insertAfter ? 1 : 0), 0, item); }
    return true;
}

// --- ARBEITSTAGE & WARNUNGEN ---
function isWorkDay(dateString) {
    if(!dateString) return true; 
    const d = new Date(dateString);
    if(isNaN(d)) return true;
    const workDays = appData.settings.workDays || [1,2,3,4,5];
    return workDays.includes(d.getDay());
}

function checkWorkdayWarning(dateString, entityName) {
    if(!isWorkDay(dateString)) {
        showToast(_tf('warn_nonworkday', { n: entityName }), 'warning');
    }
}

/* Farbe des rechten Status-Streifens (wie Kanban/Hub) für Kacheln in Notizen, Stacks, Checklisten,
   Milestones, Stakeholder und Buckets. Aufgabe: Farbe ihrer Kanban-Spalte.
   Stack: Abgeschlossen = Farbe „Abgeschlossen", Pausiert = Farbe „Pausiert", aktiv = Stack-Farbe. */
function entityStripColor(type, ent) {
    if (!ent) return 'var(--border-color)';
    const stOf = (id) => (appData.statuses || []).find(s => s.id === id);
    if (type === 'task') {
        if (ent.isPaused && !isTaskDone(ent)) return getStatusColor(stOf(PAUSED_STATUS_ID) || { id: PAUSED_STATUS_ID });
        const st = stOf(ent.status);
        return st ? getStatusColor(st) : (ent.status === 'done' ? '#1F9463' : 'var(--border-color)');
    }
    if (ent.status === 'completed') return getStatusColor(stOf('done') || { id: 'done' });
    if (ent.status === 'paused') return getStatusColor(stOf(PAUSED_STATUS_ID) || { id: PAUSED_STATUS_ID });
    return ent.color || 'var(--primary-color)';
}

/* ---- Tooltips für reine Icon-Buttons ----
   Buttons, die nur aus einem Icon bestehen und weder title noch aria-label haben,
   bekommen automatisch eine übersetzte Beschriftung anhand des (ersten) Icons.
   Läuft gebündelt nach jeder DOM-Änderung; bei Sprachwechsel werden die
   automatisch gesetzten Beschriftungen (data-ib) aktualisiert. */
const ICON_BTN_LABELS = {
    'fa-trash': 'delete', 'fa-trash-alt': 'delete', 'fa-trash-can': 'delete',
    'fa-pen': 'ui_edit', 'fa-pencil-alt': 'ui_edit', 'fa-edit': 'ui_edit', 'fa-pen-to-square': 'ui_edit',
    'fa-times': 'close', 'fa-xmark': 'close', 'fa-arrow-left': 'ib_back',
    'fa-plus': 'add', 'fa-check': 'cl_done_title', 'fa-stopwatch': 'today_book_time',
    'fa-chevron-left': 'ib_prev', 'fa-chevron-right': 'ib_next',
    'fa-arrow-up': 'nv_up', 'fa-arrow-down': 'nv_down',
    'fa-play': 'ib_start', 'fa-pause': 'ib_pause', 'fa-stop': 'stop',
    'fa-bold': 'rte_bold', 'fa-italic': 'rte_italic', 'fa-underline': 'rte_underline', 'fa-strikethrough': 'rte_strike',
    'fa-highlighter': 'ib_highlight', 'fa-list-ul': 'rte_bullets', 'fa-list-ol': 'ib_ol', 'fa-link': 'rte_link',
    'fa-table': 'ib_table', 'fa-paragraph': 'ib_textfmt', 'fa-heading': 'rte_heading', 'fa-palette': 'ib_color',
    'fa-eraser': 'ib_clear_fmt', 'fa-align-left': 'ib_align',
    'fa-bars': 'ib_menu', 'fa-ellipsis-v': 'ib_more', 'fa-ellipsis-vertical': 'ib_more', 'fa-ellipsis-h': 'ib_more',
    'fa-paper-plane': 'ib_send', 'fa-copy': 'ib_copy', 'fa-clone': 'ib_copy', 'fa-share-alt': 'share', 'fa-share-nodes': 'share',
    'fa-download': 'fv_download', 'fa-upload': 'ib_upload', 'fa-paperclip': 'ib_attach',
    'fa-filter': 'ib_filter', 'fa-sort': 'ib_sort', 'fa-info-circle': 'ib_info', 'fa-sync': 'ib_refresh', 'fa-sync-alt': 'ib_refresh',
    'fa-cog': 'settings', 'fa-gear': 'settings', 'fa-search': 'search', 'fa-undo': 'undo', 'fa-redo': 'redo',
    'fa-chevron-down': 'ib_expand', 'fa-chevron-up': 'ib_collapse', 'fa-external-link-alt': 'open', 'fa-folder-open': 'open',
    'fa-bell': 'notif_title', 'fa-sliders-h': 'ib_options', 'fa-grip-vertical': 'move', 'fa-arrows-alt': 'move'
};
function iconBtnKey(el) {
    const ic = el.querySelector('i[class*="fa-"]');
    if (!ic) return null;
    for (const c of ic.classList) if (ICON_BTN_LABELS[c]) return ICON_BTN_LABELS[c];
    return null;
}
function labelIconButtons(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('[data-ib]').forEach(el => {
        const txt = t(el.dataset.ib);
        if (el.getAttribute('title') !== txt) { el.setAttribute('title', txt); el.setAttribute('aria-label', txt); }
    });
    scope.querySelectorAll('button:not([title]):not([aria-label]), [role="button"]:not([title]):not([aria-label])').forEach(el => {
        if (el.textContent.trim()) return;           /* hat sichtbaren Text → keine Beschriftung nötig */
        const key = iconBtnKey(el);
        if (!key) return;
        const txt = t(key);
        if (!txt || txt === key) return;
        el.dataset.ib = key; el.setAttribute('title', txt); el.setAttribute('aria-label', txt);
    });
}
(function initIconBtnLabels() {
    let queued = false;
    const run = () => { queued = false; try { labelIconButtons(document); } catch (e) { /* nie die App stören */ } };
    const queue = () => { if (!queued) { queued = true; (window.requestAnimationFrame || setTimeout)(run); } };
    const start = () => {
        run();
        try { new MutationObserver(queue).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* ---- Einheitliche Datums- und Stundenformate ----
   fmtDate('2026-10-04') → „04.10.2026“ (DE/FR) bzw. „04/10/2026“ (EN);
   mit Uhrzeit-Anteil (≠ 00:00) wird „, 14:30“ angehängt.
   fmtH(2.75) → „2,75 h“ (DE/FR) bzw. „2.75 h“ (EN). */
function pmLocale() {
    const l = (appData && appData.settings && appData.settings.language) || 'de';
    return { de: 'de-DE', en: 'en-GB', fr: 'fr-FR' }[l] || 'de-DE';
}
function fmtDate(v, withTime) {
    if (!v) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(v));
    if (!m) return String(v);
    let out = new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(pmLocale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
    if (withTime !== false && m[4] && !(m[4] === '00' && m[5] === '00')) out += ', ' + m[4] + ':' + m[5];
    return out;
}
function fmtNum(n, maxDec = 2) {
    const v = parseFloat(n) || 0;
    return v.toLocaleString(pmLocale(), { minimumFractionDigits: 0, maximumFractionDigits: maxDec });
}
function fmtH(n) { return fmtNum(n) + ' h'; }

/* ---- Escape schliesst den obersten offenen Dialog ----
   Wirkt wie ein Klick auf dessen ✕ (bzw. ← am Handy). */
document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
    const open = [...document.querySelectorAll('.modal-overlay.active')];
    if (!open.length) return;
    let top = null, topZ = -Infinity;
    open.forEach(el => { const z = parseInt(getComputedStyle(el).zIndex, 10) || 0; if (z >= topZ) { topZ = z; top = el; } });
    if (top && top.id === 'searchModal' && typeof closeSearchModal === 'function') { e.preventDefault(); closeSearchModal(); return; }
    const btn = top && top.querySelector('.modal-header .modal-close-btn');
    if (!btn) return;
    e.preventDefault();
    btn.click();
});
