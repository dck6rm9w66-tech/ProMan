/* ProMan · Benachrichtigungen, Glocke, E-Mail-Ausgang, Papierkorb */

// --- NOTIFICATIONS & TRASH LOGIC ---
function getNotifications() {
    let notifs = []; const now = new Date(); const settings = appData.settings;
    if(!settings.dismissedNotifs) settings.dismissedNotifs = [];
    if(!settings.pushedNotifs) settings.pushedNotifs = [];
    if(!settings.snoozedNotifs) settings.snoozedNotifs = {};
    
    const addNotif = (nObj) => {
        if(!settings.dismissedNotifs.includes(nObj.notifId)) {
            const snoozedUntil = settings.snoozedNotifs[nObj.notifId];
            if(snoozedUntil && Date.now() < snoozedUntil) return; /* Erinnerung wurde per "In 30 Minuten erinnern" verschoben */

            const ch = (settings.notificationChannels || {})[nObj.eventKey] || { bell: true };

            if(ch.bell !== false) { notifs.push(nObj); }

            if(!settings.firedNotifChannels) settings.firedNotifChannels = [];
            if(!settings.firedNotifChannels.includes(nObj.notifId)) {
                settings.firedNotifChannels.push(nObj.notifId);

                if(ch.push) { sendPushNotification(nObj.title, { body: nObj.desc, tag: nObj.notifId, data: { entity: nObj.entity, id: nObj.id } }); }
                if(ch.toast) {
                    const tType = nObj.type === 'danger' ? 'error' : (nObj.type === 'warning' ? 'warning' : 'info');
                    _rawToast(`${nObj.title}: ${nObj.desc}`, tType);
                }
                if(ch.modal) {
                    showNotifModal(nObj.title, nObj.desc, nObj.type, nObj.notifId);
                }
                if(ch.email && settings.notificationEmail) { triggerEmailNotif(nObj.title, nObj.desc); }

                saveToLocal(true);
            }
        }
    };

    const checkEntity = (item, typeName, parentName = '', parentId = null) => {
        const _nch = settings.notificationChannels || {};
        const _overdueOn  = _nch.overdue   ? Object.values(_nch.overdue).some(Boolean)  : settings.notifyOverdue;
        const _todayOn    = _nch.dueToday  ? Object.values(_nch.dueToday).some(Boolean)  : settings.notifyDueToday;
        const _rem1On     = _nch.reminder1 ? Object.values(_nch.reminder1).some(Boolean) : true;
        const _rem2On     = _nch.reminder2 ? Object.values(_nch.reminder2).some(Boolean) : true;

        if(item.dueDate) {
            let isCompleted = false;
            if(typeName === 'task') isCompleted = isTaskDone(item);
            else if(typeName === 'stack') isCompleted = (item.status === 'completed');
            else isCompleted = item.done || (item.status === 'completed');

            if(!isCompleted) {
                let dStr = item.dueDate; if(dStr.length === 10) dStr += 'T23:59:59'; 
                const d = new Date(dStr); const diffMs = d - now; const diffMins = Math.floor(diffMs / 60000);
                const itemName = item.projectName || item.name || item.title || _t('unnamed');
                const displayTitle = parentName ? `${parentName} > ${itemName}` : itemName;
                const targetId = parentId || item.id; 

                if(_overdueOn && diffMins < 0) {
                    const nid = `overdue_${item.id}`;
                    addNotif({ type: 'danger', icon: 'fa-exclamation-triangle', title: `${_t('n_overdue')} ${displayTitle}`, desc: `${_t('n_was_due')} ${d.toLocaleDateString(ttLocale())}`, id: targetId, entity: (typeName === 'stack' || typeName === 'milestone' ? 'stack' : 'task'), notifId: nid, eventKey: 'overdue' });
                } else {
                    const issameDay = d.toDateString() === now.toDateString();
                    if(_todayOn && issameDay && diffMins >= 0) {
                        const nid = `today_${item.id}`;
                        addNotif({ type: 'warning', icon: 'fa-clock', title: `${_t('n_due_today')} ${displayTitle}`, desc: _t('n_due_today_desc'), id: targetId, entity: (typeName === 'stack' || typeName === 'milestone' ? 'stack' : 'task'), notifId: nid, eventKey: 'dueToday' });
                    } 
                    
                    settings.reminders.forEach((r, idx) => {
                        if(!r.active) return;
                        const remEnabled = idx === 0 ? _rem1On : _rem2On; if(!remEnabled) return;
                        let rMins = parseInt(r.value); if(r.unit === 'hours') rMins *= 60; if(r.unit === 'days') rMins *= 1440;
                        if(diffMins >= 0 && diffMins <= rMins) {
                            const nid = `rem_${item.id}_${idx}`; const existing = notifs.find(n => n.id === targetId && n.type === 'info' && n.notifId === nid);
                            if(!existing && !(issameDay && _todayOn)) {
                                addNotif({ type: 'info', icon: 'fa-bell', title: `${_t('n_reminder')} ${displayTitle}`, desc: `${_t('n_due_in')} ${formatTimeDiff(diffMins)}`, id: targetId, entity: (typeName === 'stack' || typeName === 'milestone' ? 'stack' : 'task'), notifId: nid, eventKey: idx === 0 ? 'reminder1' : 'reminder2' });
                            }
                        }
                    });
                }
            }
        }

        if(item.checklist && Array.isArray(item.checklist)) {
            item.checklist.forEach(cl => {
                let clTypeName = typeName === 'task' ? 'task-checklist' : 'milestone';
                let clParentName = item.projectName || item.name || _t('unnamed');
                let mockItem = {
                    id: cl.id,
                    dueDate: cl.dueDate,
                    title: cl.title,
                    done: cl.done
                };
                checkEntity(mockItem, clTypeName, clParentName, item.id);
            });
        }
    };

    appData.tasks.forEach(t_obj => checkEntity(t_obj, 'task'));
    appData.projectStacks.forEach(s => checkEntity(s, 'stack'));
    if(appData.timelineMarkers) { appData.timelineMarkers.forEach(m => { let fakeItem = { id: m.id, dueDate: m.date, name: m.name || 'Marker', status: 'active' }; checkEntity(fakeItem, 'marker'); }); }

    if(appData.deletedItems) {
        appData.deletedItems.forEach(item => {
            if(item.isChild) return; 
            const ad = appData.settings.trashAutoDelete; let timeLeftStr = "Bald";
            if(ad.unit !== 'never') {
                let multiplier = 1; if(ad.unit === 'hours') multiplier = 3600000; if(ad.unit === 'days') multiplier = 86400000;
                const expiresAt = item.deletedAt + (ad.value * multiplier); const msLeft = expiresAt - now.getTime();
                if(msLeft > 86400000) timeLeftStr = `${_t('n_left')} ${Math.ceil(msLeft/86400000)} ${_t('u_days')}`.trim();
                else if(msLeft > 0) timeLeftStr = `${_t('n_left')} ${Math.ceil(msLeft/3600000)} ${_t('u_hrs')}`.trim(); else timeLeftStr = _t('n_deleting');
            } else { timeLeftStr = _t('n_trash_forever'); }
            const nid = `trash_${item.data.id}`;
            addNotif({ type: 'trash', icon: 'fa-trash-restore', title: `${_t('n_trash')} ${item.type === 'stack' ? item.data.name : item.data.projectName}`, desc: `${_t('n_delete_in')} ${timeLeftStr}`, id: item.data.id, entity: item.type, notifId: nid, eventKey: 'trash' });
        });
    }

    /* E-Mail-Ausgang: immer in der Glocke, bis geöffnet oder verworfen */
    if(Array.isArray(appData.mailOutbox)) {
        appData.mailOutbox.forEach(m => notifs.push({ type: 'mail', icon: 'fa-envelope', title: _tf('mail_q_item', { s: m.subject }), desc: `${_t('mail_q_to')} ${m.to} · ${new Date(m.date).toLocaleString(ttLocale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`, id: m.id, entity: 'mail', notifId: 'mail_' + m.id }));
    }

    if(appData.customBellNotifs) {
        appData.customBellNotifs.forEach(cn => {
            const nid = `custom_bell_${cn.id}`;
            /* Aeltere Eintraege ohne entityId/entityType (vor diesem Update erzeugt) bleiben wie
               bisher unverlinkt ('custom'); neue zeigen direkt auf die betroffene Aufgabe/den Stack. */
            addNotif({ type: 'info', icon: 'fa-robot', title: cn.title, desc: cn.desc, id: cn.entityId || cn.id, entity: cn.entityType || 'custom', notifId: nid, eventKey: 'system' });
        });
    }

    return notifs;
}

function dismissNotification(e, notifId) {
    e.stopPropagation();
    if(!appData.settings.dismissedNotifs) appData.settings.dismissedNotifs = [];
    appData.settings.dismissedNotifs.push(notifId); saveToLocal(true); renderNotificationDropdown(); updateNotificationsBadge();
}

function updateNotificationsBadge() {
    const notifs = getNotifications(); const badge = document.getElementById('notifBadge');
    if(notifs.length > 0) { badge.style.display = 'block'; badge.innerText = notifs.length > 9 ? '9+' : notifs.length; } else { badge.style.display = 'none'; }
}

function renderNotificationDropdown() {
    const notifs = getNotifications(); const container = document.getElementById('notifContainer');
    let html = '', mailHtml = '';
    {
        notifs.forEach(n => {
            let color = n.type === 'danger' ? 'var(--danger)' : (n.type === 'warning' ? 'var(--warning)' : 'var(--primary-color)');
            let dismissBtn = `<button class="secondary icon-btn pm-ib-sm" style="margin-left:auto;" onclick="dismissNotification(event, '${n.notifId}')" title="${_t('n_hide')}"><i class="fas fa-times"></i></button>`;

            if(n.type === 'mail') {
                mailHtml += `<div class="notif-item notif-mail" onclick="mailOutboxOpen(event, '${n.id}')" title="${_t('mail_q_open')}" style="align-items:center;">
                    <div class="notif-icon" style="color:var(--primary-color)"><i class="fas ${n.icon}"></i></div>
                    <div class="notif-content" style="flex:1; min-width:0;"><h4>${escapeHtml(n.title)}</h4><p>${escapeHtml(n.desc)}</p></div>
                    <div style="display:flex; gap:5px; margin-left:10px; align-items:center;">
                        <button class="secondary icon-btn" onclick="mailOutboxOpen(event, '${n.id}')" title="${_t('mail_q_open')}"><i class="fas fa-envelope-open-text"></i></button>
                        <button class="secondary icon-btn" style="color:var(--text-muted); padding:2px 6px; font-size:12px;" onclick="mailOutboxDiscard(event, '${n.id}')" title="${_t('mail_q_discard')}"><i class="fas fa-times"></i></button>
                    </div>
                </div>`;
            } else if(n.type === 'trash') {
                html += `<div class="notif-item" style="cursor:default; align-items:center;">
                    <div class="notif-icon" style="color:var(--text-muted)"><i class="fas ${n.icon}"></i></div>
                    <div class="notif-content" style="flex:1;"><h4>${n.title}</h4><p>${n.desc}</p></div>
                    <div style="display:flex; gap:5px; margin-left:10px; align-items:center;">
                        <button class="secondary icon-btn" onclick="restoreDeletedItem(event, '${n.id}')" title="${_t('n_restore')}"><i class="fas fa-undo"></i></button>
                        <button class="secondary icon-btn" style="color:var(--danger);" onclick="hardDeleteDeletedItem(event, '${n.id}')" title="${_t('n_delete_forever')}"><i class="fas fa-trash"></i></button>
                        ${dismissBtn}
                    </div>
                </div>`;
            } else {
                let fnAttr = '';
                // NEU: Schließt das Notification-Menü bei Klick auf dem Handy
                let closeAction = "if(window.innerWidth <= 1089) document.getElementById('notifContainer').style.display='none';";
                
                if(n.entity === 'task') fnAttr = `onclick="${closeAction} openModal('${n.id}')"`;
                else if(n.entity === 'stack') fnAttr = `onclick="${closeAction} openStackModal('${n.id}')"`;
                else if(n.entity === 'custom') fnAttr = ''; 
                else fnAttr = `onclick="${closeAction} switchView('timeline')"`;

                html += `<div class="notif-item" ${fnAttr}><div class="notif-icon" style="color:${color}"><i class="fas ${n.icon}"></i></div><div class="notif-content" style="flex:1;"><h4>${n.title}</h4><p>${n.desc}</p></div>${dismissBtn}</div>`;
            }
        });
    }
    /* Eigener, immer sichtbarer Bereich „E-Mail-Ausgang" – sobald ein Workflow Mails versendet
       oder Mails warten. Vorher erschienen wartende Mails nur als gewöhnliche Einträge und der
       Ausgang selbst war nirgends zu sehen. */
    const mailCount = Array.isArray(appData.mailOutbox) ? appData.mailOutbox.length : 0;
    let section = '';
    if (mailCount > 0 || wfHasMailWorkflows()) {
        section = `<div class="notif-section">
            <div class="notif-section-h"><i class="fas fa-paper-plane"></i><span>${_t('mail_q_section')}</span>${mailCount ? `<b class="notif-section-n">${mailCount}</b>` : ''}
                ${mailCount > 1 ? `<button class="secondary notif-section-btn" onclick="mailOutboxDiscardAll(event)">${_t('mail_q_discard_all')}</button>` : ''}</div>
            ${mailHtml || `<div class="notif-section-empty">${_t('mail_q_empty')}</div>`}
        </div>`;
    }
    const allClear = `<div style="padding:20px; text-align:center; font-size:13px; color:var(--text-muted);"><i class="fas fa-check-circle" style="font-size:24px; color:var(--success); margin-bottom:10px; display:block;"></i> ${_t('n_all_clear_html')}</div>`;
    container.innerHTML = section + (html || (mailCount ? '' : allClear));
}
function wfHasMailWorkflows() {
    try { return wfAll().some(w => w.active && (w.actions || []).some(a => a.type === 'send_email')); } catch (e) { return false; }
}

function restoreDeletedItem(e, id) {
    if(e) e.stopPropagation(); const index = appData.deletedItems.findIndex(i => i.data.id === id);
    if(index > -1) {
        const item = appData.deletedItems.splice(index, 1)[0];
        if(item.type === 'task') appData.tasks.push(item.data);
        if(item.type === 'stack') {
            appData.projectStacks.push(item.data);
            for(let i = appData.deletedItems.length - 1; i >= 0; i--) {
                if(appData.deletedItems[i].type === 'task' && appData.deletedItems[i].data.projectStackId === id) { appData.tasks.push(appData.deletedItems.splice(i, 1)[0].data); }
            }
        }
        saveToLocal(true); renderNotificationDropdown(); showToast(_t('n_restored')); renderView();
    }
}

function hardDeleteDeletedItem(e, id) {
    if(e) e.stopPropagation();
    appData.deletedItems = appData.deletedItems.filter(i => { if(i.data.id === id) return false; if(i.type === 'task' && i.data.projectStackId === id) return false; return true; });
    saveToLocal(true); renderNotificationDropdown(); showToast(_t('n_deleted_forever'));
}

// --- NOTIFICATION MODAL ---
let _notifModalQueue = [];
let _notifModalOpen = false;

function showNotifModal(title, body, type, notifId = null) {
    _notifModalQueue.push({ title, body, type, notifId });
    if (!_notifModalOpen) _processNotifModalQueue();
}

let _currentNotifModalId = null;

function _processNotifModalQueue() {
    if (_notifModalQueue.length === 0) { _notifModalOpen = false; return; }
    _notifModalOpen = true;
    const { title, body, type, notifId } = _notifModalQueue.shift();
    _currentNotifModalId = notifId || null;
    const overlay = document.getElementById('notifModalOverlay');
    const card    = document.getElementById('notifModalCard');
    const iconEl  = document.getElementById('notifModalIcon');
    const titleEl = document.getElementById('notifModalTitle');
    const bodyEl  = document.getElementById('notifModalBody');
    const badge   = document.getElementById('notifModalQueueBadge');
    const snoozeBtn = document.getElementById('notifModalSnoozeBtn');

    card.className = 'notif-modal-card';
    let iconHtml = '<i class="fas fa-bell" style="color:var(--primary-color)"></i>';
    if (type === 'danger') { card.classList.add('danger-card'); iconHtml = '<i class="fas fa-exclamation-triangle" style="color:var(--danger)"></i>'; }
    else if (type === 'warning') { card.classList.add('warning-card'); iconHtml = '<i class="fas fa-clock" style="color:var(--warning)"></i>'; }

    iconEl.innerHTML  = iconHtml;
    titleEl.innerText = title;
    bodyEl.innerText  = body;
    badge.style.display = _notifModalQueue.length > 0 ? 'block' : 'none';
    badge.innerText = `+${_notifModalQueue.length}`;
    if (snoozeBtn) snoozeBtn.style.display = _currentNotifModalId ? '' : 'none';
    overlay.classList.add('active');
}

function snoozeNotifModal(minutes = 30) {
    if (_currentNotifModalId) {
        if (!appData.settings.snoozedNotifs) appData.settings.snoozedNotifs = {};
        appData.settings.snoozedNotifs[_currentNotifModalId] = Date.now() + minutes * 60000;
        if (Array.isArray(appData.settings.firedNotifChannels)) {
            appData.settings.firedNotifChannels = appData.settings.firedNotifChannels.filter(id => id !== _currentNotifModalId);
        }
        saveToLocal(true);
        const label = minutes >= 60
            ? ((minutes % 60 === 0) ? `${minutes / 60} ${minutes === 60 ? _t('snooze_hour') : _t('snooze_hours')}` : `${Math.floor(minutes / 60)} ${_t('u_h')} ${minutes % 60} ${_t('u_min')}`)
            : `${minutes} ${_t('snooze_minutes')}`;
        showToast(_tf('snooze_toast', { l: label }));
    }
    dismissNotifModal();
}

function dismissNotifModal() {
    document.getElementById('notifModalOverlay').classList.remove('active');
    setTimeout(_processNotifModalQueue, 200);
}

/* ============================================================
   E-MAIL-VERSAND & E-MAIL-AUSGANG
   ProMan hat keinen Mailserver: eine Mail ist ein vorausgefüllter Entwurf im
   Mailprogramm (mailto:). Browser öffnen so etwas aber NUR direkt nach einem Klick
   des Users – und auch dann nur EINEN Entwurf pro Klick. Mails aus der
   Hintergrundprüfung (alle 5 Min.) wurden deshalb bisher stillschweigend vom
   Popup-Blocker verschluckt, ebenso jede zweite Mail aus derselben Änderung.
   Solche Mails landen jetzt im E-Mail-Ausgang (Glocke) und öffnen sich dort per Klick.
   ============================================================ */
function mailOutbox() { if (!Array.isArray(appData.mailOutbox)) appData.mailOutbox = []; return appData.mailOutbox; }
function mailUri(m) { return `mailto:${encodeURIComponent(m.to)}?subject=${encodeURIComponent('[ProMan] ' + m.subject)}&body=${encodeURIComponent(m.body)}`; }
/* Öffnet den Entwurf, wenn der Browser es gerade erlaubt (frischer Klick). true = geöffnet. */
function mailTryOpen(m) {
    const ua = navigator.userActivation;
    if (ua && !ua.isActive) return false;           /* kein Klick → Browser würde blockieren */
    let w = null;
    try { w = window.open(mailUri(m), '_blank'); } catch (e) { w = null; }
    return !!w;
}
function triggerEmailNotif(subject, body, toEmail, queueIfBlocked = false, alwaysQueue = false) {
    const email = toEmail || appData.settings.notificationEmail || '';
    if (!email) return;
    const m = { id: generateId(), to: email, subject: String(subject || ''), body: String(body || ''), date: Date.now() };
    /* alwaysQueue: Mails, die erst nach einer Wartezeit entstehen (KI-Berichte). Der Browser lässt das
       Mailprogramm dann nicht mehr zuverlässig öffnen – ein «geöffnetes» leeres Fenster ginge verloren. */
    if (!alwaysQueue && mailTryOpen(m)) return;
    if (!queueIfBlocked) return;
    mailOutbox().push(m);
    if (mailOutbox().length > 50) mailOutbox().splice(0, mailOutbox().length - 50);
    mailOutboxAnnounce(m);
}
/* Hinweis gebündelt: mehrere Mails derselben Prüfung ergeben EINE Meldung */
let _mailAnnTimer = null, _mailAnnNew = [];
function mailOutboxAnnounce(m) {
    _mailAnnNew.push(m);
    clearTimeout(_mailAnnTimer);
    _mailAnnTimer = setTimeout(() => {
        const fresh = _mailAnnNew; _mailAnnNew = [];
        try { localStorage.setItem('proman_v2_data', JSON.stringify(appData)); } catch (e) {}
        try { updateNotificationsBadge(); const nc = document.getElementById('notifContainer'); if (nc && nc.style.display !== 'none' && nc.innerHTML) renderNotificationDropdown(); } catch (e) {}
        /* bewusst _rawToast: showToast könnte selbst wieder eine Mail auslösen */
        _rawToast(fresh.length === 1 ? _tf('mail_q_toast_one', { s: fresh[0].subject }) : _tf('mail_q_toast_n', { n: fresh.length }), 'info');
        /* Systembenachrichtigung (falls erlaubt): ein Klick darauf darf den Entwurf öffnen */
        try {
            const first = fresh[0];
            sendPushNotification(_t('mail_q_push_title'), { body: fresh.length === 1 ? first.subject : _tf('mail_q_toast_n', { n: fresh.length }), tag: 'proman-mail',
                data: fresh.length === 1 ? { entity: 'mail', id: first.id } : { entity: 'bell' } });
        } catch (e) {}
    }, 400);
}
function mailOutboxOpen(ev, id) {
    if (ev) ev.stopPropagation();
    const box = mailOutbox(); const i = box.findIndex(x => x.id === id); if (i < 0) return;
    const m = box[i];
    let w = null;
    try { w = window.open(mailUri(m), '_blank'); } catch (e) { w = null; }
    if (!w) { try { const a = document.createElement('a'); a.href = mailUri(m); a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); } catch (e) {} }
    box.splice(i, 1);
    saveToLocal(true); updateNotificationsBadge(); renderNotificationDropdown();
}
function mailOutboxDiscardAll(ev) {
    if (ev) ev.stopPropagation();
    appData.mailOutbox = [];
    saveToLocal(true); updateNotificationsBadge(); renderNotificationDropdown();
}
function mailOutboxDiscard(ev, id) {
    if (ev) ev.stopPropagation();
    appData.mailOutbox = mailOutbox().filter(x => x.id !== id);
    saveToLocal(true); updateNotificationsBadge(); renderNotificationDropdown();
}
