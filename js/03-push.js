/* ProMan · Push-Mitteilungen und App-Installation (PWA) */

// --- PUSH NOTIFICATION API ---
function requestPushPermission(cb) {
    if (!("Notification" in window)) return;
    if (Notification.permission === "granted") {
        if(cb) cb();
    } else if (Notification.permission !== "denied") {
        Notification.requestPermission().then(permission => {
            if (permission === "granted") {
                if(cb) cb();
            }
        });
    }
}

// --- MAIN DIALOG & GENERAL HELPER ---
function getCombinedDateTime(dateId, timeId) {
    const dVal = document.getElementById(dateId) ? document.getElementById(dateId).value : '';
    const tVal = document.getElementById(timeId) ? document.getElementById(timeId).value : '';
    let finalDate = dVal;
    if(tVal && !finalDate) finalDate = new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().split('T')[0];
    if(finalDate && tVal) return finalDate + 'T' + tVal;
    return finalDate || '';
}

/* ============================================================
   PUSH-MITTEILUNGEN
   Jede Mitteilung trägt das App-Icon (Logo „pm" der Navigation). Desktop-Browser zeigen
   Mitteilungen über `new Notification()`; Android und iOS (Home-Bildschirm-App) kennen nur
   registration.showNotification() des Service Workers – der wird dafür hier registriert.
   Ein Klick auf eine Mitteilung holt ProMan nach vorne und öffnet das betroffene Element.
   ============================================================ */
const PM_NOTIF_ICON = 'icons/icon-192.png';
const PM_NOTIF_BADGE = 'icons/badge-96.png';
let _pmSwReg = null;
function pmRegisterServiceWorker() {
    try {
        if (!('serviceWorker' in navigator)) return;
        /* Service Worker gibt es nur über https (z. B. GitHub Pages) oder localhost – nicht bei file:// */
        if (!(location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) return;
        navigator.serviceWorker.register('sw.js').then(reg => { _pmSwReg = reg; }).catch(err => console.warn('[push] Service Worker', err));
        navigator.serviceWorker.addEventListener('message', ev => {
            if (ev.data && ev.data.type === 'pm-notif-click') pmNotifAction(ev.data.data || {}, false);
        });
    } catch (e) { console.warn('[push]', e); }
}
function pmAbsUrl(p) { try { return new URL(p, document.baseURI).href; } catch (e) { return p; } }
/* options.data: { entity: 'task'|'stack'|'mail'|'bell', id } – bestimmt, was ein Klick öffnet */
function sendPushNotification(title, options = {}, onClick = null) {
    if (!("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    const opts = Object.assign({ icon: pmAbsUrl(PM_NOTIF_ICON), badge: pmAbsUrl(PM_NOTIF_BADGE), lang: ttLang ? ttLang() : 'de' }, options);
    if (!opts.data) opts.data = {};
    const viaWorker = () => {
        if (!('serviceWorker' in navigator)) return;
        const p = _pmSwReg ? Promise.resolve(_pmSwReg) : navigator.serviceWorker.getRegistration();
        p.then(reg => { if (reg) return reg.showNotification(title, opts); }).catch(err => console.warn('[push]', err));
    };
    let n = null;
    try { n = new Notification(title, opts); }
    catch (e) { viaWorker(); return; }   /* Android/iOS: „Illegal constructor" → Service Worker */
    n.onclick = () => {
        try { window.focus(); } catch (e) {}
        try { if (onClick) onClick(); else pmNotifAction(opts.data, true); } catch (e) { console.warn(e); }
        n.close();
    };
}
/* Reaktion auf einen Klick auf eine Mitteilung. direct = Klick kam direkt auf der Seite an
   (dann darf z. B. ein Mail-Entwurf sofort geöffnet werden). */
function pmNotifAction(data, direct) {
    if (!data) return;
    if (data.entity === 'task' && data.id && (appData.tasks || []).some(x => x.id === data.id)) return openModal(data.id);
    if (data.entity === 'stack' && data.id && (appData.projectStacks || []).some(x => x.id === data.id)) return openStackModal(data.id);
    if (data.entity === 'mail' && data.id && direct) return mailOutboxOpen(null, data.id);
    if (data.entity === 'mail' || data.entity === 'bell') return pmOpenBell();
}
function pmOpenBell() {
    const nd = document.getElementById('notifContainer'); if (!nd) return;
    renderNotificationDropdown();
    nd.style.display = 'block'; nd.dataset.pinned = '1';
}

/* ---------- Als App installieren (Chrome/Edge: Installations-Dialog, Safari: Hinweis) ---------- */
let _pmInstallPrompt = null;
function pmIsInstalled() {
    try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch (e) { return false; }
}
function pmUpdateInstallRow() {
    const row = document.getElementById('pmInstallRow'); if (!row) return;
    const btn = document.getElementById('pmInstallBtn'), hint = document.getElementById('pmInstallHint');
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isSafari = /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
    if (pmIsInstalled() || location.protocol === 'file:') { row.style.display = 'none'; return; }
    if (_pmInstallPrompt) { row.style.display = 'flex'; if (btn) btn.hidden = false; if (hint) hint.textContent = _t('set_install_hint'); return; }
    if (isIOS) { row.style.display = 'flex'; if (btn) btn.hidden = true; if (hint) hint.textContent = _t('set_install_ios'); return; }
    if (isSafari) { row.style.display = 'flex'; if (btn) btn.hidden = true; if (hint) hint.textContent = _t('set_install_mac'); return; }
    row.style.display = 'none';
}
function pmInstallApp() {
    if (!_pmInstallPrompt) return;
    const p = _pmInstallPrompt; _pmInstallPrompt = null;
    p.prompt();
    Promise.resolve(p.userChoice).finally(pmUpdateInstallRow);
}

function testPushNotification() {
    requestPushPermission(() => {
        sendPushNotification('ProMan', { body: _t('push_test_body'), tag: 'proman-test' });
        showToast(_t('test_notif_sent'), 'success');
    });
}
