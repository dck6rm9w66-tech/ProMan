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
    if(type === 'success') { setTimeout(() => toast.classList.add('success-flash'), 50); }
    setTimeout(() => { toast.style.animation = 'slideOut 0.35s ease-in forwards'; setTimeout(() => toast.remove(), 350); }, 3800);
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
