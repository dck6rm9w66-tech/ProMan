/* ProMan · Admin-Modus und Benutzerrechte */

/* ══════════════════════════════════════════════════════════════════════════
   ADMIN-MODUS / BENUTZERRECHTE
   appData.access = {
     enabled: bool, version: 1,
     users: { <userId>: { role: 'admin'|'member', pin: '<sha256>'|null,
                          views: null | ['kanban','time:budgets',…],   // null = alle Ansichten
                          fields: { budget, wage, foreign, ratings } } } // false = ausgeblendet
   }
   Bewusst als reine Datenstruktur + reine Prüffunktion (acPolicy) gebaut: eine Server-Version
   kann dieselbe Struktur speichern und dieselben Regeln serverseitig durchsetzen.
   Im Browser allein ist es ein Schutz der Oberfläche (die Daten liegen lokal im Browser).
   ══════════════════════════════════════════════════════════════════════════ */
const AC_FIELDS = ['budget', 'wage', 'foreign', 'ratings'];
const AC_VIEW_IDS = ['today', 'kanban', 'stacks', 'list', 'schedule', 'timeline', 'notes', 'checklists', 'milestones', 'stakeholder', 'buckets', 'dependencies', 'time', 'time:budgets'];
const AC_MEMBER_DEFAULT_FIELDS = { budget: false, wage: false, foreign: false, ratings: true };
function acData() {
    if (!appData.access || typeof appData.access !== 'object') appData.access = { enabled: false, version: 1, users: {} };
    if (!appData.access.users || typeof appData.access.users !== 'object') appData.access.users = {};
    return appData.access;
}
function acEnabled() { try { return !!(appData && appData.access && appData.access.enabled); } catch (e) { return false; } }
function acCurUid() { return (appData && appData.settings) ? appData.settings.currentUserId : null; }
function acEntry(uid) {
    const a = acData();
    if (!a.users[uid]) a.users[uid] = { role: 'member', pin: null, views: null, fields: Object.assign({}, AC_MEMBER_DEFAULT_FIELDS) };
    const u = a.users[uid];
    if (!u.fields) u.fields = Object.assign({}, AC_MEMBER_DEFAULT_FIELDS);
    return u;
}
/* Reine Regel: was darf Benutzer uid? (auch serverseitig verwendbar) */
function acPolicy(access, uid) {
    const all = { admin: true, views: null, fields: { budget: true, wage: true, foreign: true, ratings: true } };
    if (!access || !access.enabled) return all;
    const u = (access.users || {})[uid];
    if (!u) return { admin: false, views: null, fields: Object.assign({}, AC_MEMBER_DEFAULT_FIELDS) };
    if (u.role === 'admin') return all;
    const f = Object.assign({}, AC_MEMBER_DEFAULT_FIELDS, u.fields || {});
    return { admin: false, views: Array.isArray(u.views) ? u.views.slice() : null, fields: f };
}
function acMe() { return acPolicy(appData && appData.access, acCurUid()); }
function acIsAdmin() { return acMe().admin; }
function acCan(field) { return acMe().fields[field] !== false; }
function acBudgetViewAllowed() { const p = acMe(); return p.fields.budget !== false && (!p.views || p.views.includes('time:budgets')); }
/* Ansicht erlaubt? (Zeit gilt als erlaubt, wenn Zeiterfassung ODER Budget freigegeben ist) */
function acViewAllowed(v) {
    if (!acEnabled()) return true;
    const p = acMe(); if (p.admin) return true;
    if (v === 'workflows') return false;   /* Workflows verwalten nur Admins (wie zuvor in den Einstellungen) */
    if (!p.views) return true;
    if (v === 'planner') return p.views.includes('schedule') || p.views.includes('timeline');
    if (v === 'time') return p.views.includes('time') || (p.views.includes('time:budgets') && p.fields.budget !== false);
    return p.views.includes(v);
}
function acLensAllowed(l) {
    if (!acEnabled()) return true;
    const p = acMe(); if (p.admin) return true;
    if (l.v === 'time' && l.sub === 'budgets') return acBudgetViewAllowed();
    if (l.v === 'time' && l.sub === 'tracking') return !p.views || p.views.includes('time');
    return acViewAllowed(l.v);
}
/* Zeitbuchung sichtbar? Fremde Buchungen nur mit Recht „foreign".
   Besitzer: log.userId, sonst die zuständige Person der Aufgabe; ohne Besitzer → sichtbar. */
function acLogOwner(l) {
    if (!l) return null;
    if (l.userId) return l.userId;
    const tk = (appData.tasks || []).find(x => x.id === l.taskId);
    return tk && tk.assigneeId ? tk.assigneeId : null;
}
function acLogVisible(l) {
    if (!acEnabled() || acCan('foreign')) return true;
    const o = acLogOwner(l); return !o || o === acCurUid();
}
function acAbsVisible(a) {
    if (!acEnabled() || acCan('foreign')) return true;
    return !a || !a.userId || a.userId === acCurUid();
}
/* Klassen auf <html>: steuern das Ausblenden per CSS ([data-ac~="budget"] usw.) */
function acApply() {
    const r = document.documentElement; const on = acEnabled(); const p = acMe();
    r.classList.toggle('ac-on', on);
    r.classList.toggle('ac-member', on && !p.admin);
    AC_FIELDS.forEach(f => r.classList.toggle('ac-no-' + f, on && p.fields[f] === false));
}
/* Daten für Weitergabe (Einzel-Export) um verborgene Felder bereinigen */
function acRedact(obj) {
    if (!acEnabled() || acIsAdmin() || !obj || typeof obj !== 'object') return obj;
    const o = JSON.parse(JSON.stringify(obj));
    const strip = (x) => {
        if (!x || typeof x !== 'object') return;
        if (!acCan('budget')) { delete x.targetBudget; }
        if (!acCan('wage')) { delete x.hourlyRate; delete x.rate; }
        if (!acCan('ratings')) { delete x.rating; delete x.ratingHistory; }
    };
    (Array.isArray(o) ? o : [o]).forEach(x => { strip(x); (x.checklist || []).forEach(strip); });
    return o;
}

/* ── PIN ─────────────────────────────────────────────────────────── */
async function acHashPin(uid, pin) {
    const txt = 'proman:' + uid + ':' + String(pin);
    try {
        if (window.crypto && crypto.subtle) {
            const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
            return 'sha256:' + Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
        }
    } catch (e) {}
    let h = 2166136261; for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 16777619); }
    return 'fnv:' + (h >>> 0).toString(16);
}
async function acCheckPin(uid, pin) {
    const u = acData().users[uid]; if (!u || !u.pin) return true;
    return (await acHashPin(uid, pin)) === u.pin;
}
function acHasPin(uid) { const u = acData().users[uid]; return !!(u && u.pin); }
const AC_SESSION_KEY = 'proman_ac_unlocked';
function acSessionUid() { try { return sessionStorage.getItem(AC_SESSION_KEY); } catch (e) { return null; } }
function acSetSession(uid) { try { if (uid) sessionStorage.setItem(AC_SESSION_KEY, uid); else sessionStorage.removeItem(AC_SESSION_KEY); } catch (e) {} }

/* ── Sperrbildschirm / Benutzer wechseln ─────────────────────────── */
let acLockPick = null;
function acNeedsUnlock() {
    if (!acEnabled()) return false;
    const uid = acCurUid();
    return acHasPin(uid) && acSessionUid() !== uid;
}
function acOpenLock(preselect, opts = {}) {
    let ov = document.getElementById('acLock');
    if (!ov) { ov = document.createElement('div'); ov.id = 'acLock'; ov.className = 'ac-lock'; document.body.appendChild(ov); }
    acLockPick = preselect || acCurUid();
    ov.dataset.cancel = opts.cancelable ? '1' : '';
    acRenderLock();
    ov.classList.add('open');
    setTimeout(() => { const i = document.getElementById('ac_pin'); if (i) try { i.focus(); } catch (e) {} }, 60);
}
function acCloseLock() { const ov = document.getElementById('acLock'); if (ov) ov.classList.remove('open'); }
function acRenderLock(msg) {
    const ov = document.getElementById('acLock'); if (!ov) return;
    const users = appData.users || [];
    const sel = users.find(u => u.id === acLockPick) || users[0];
    if (sel) acLockPick = sel.id;
    const needPin = sel && acHasPin(sel.id);
    const role = (id) => acPolicy(appData.access, id).admin ? _t('ac_role_admin') : _t('ac_role_member');
    ov.innerHTML = `<div class="ac-lock-card" role="dialog" aria-modal="true" aria-labelledby="acLockTitle">
        <span class="wk-logo ac-lock-logo" aria-hidden="true">pm</span>
        <h2 id="acLockTitle">${_t('ac_lock_title')}</h2>
        <p class="ac-lock-sub">${_t('ac_lock_sub')}</p>
        <div class="ac-lock-users" role="radiogroup" aria-label="${_t('ac_lock_who')}">
            ${users.map(u => `<button type="button" class="secondary ac-lock-user${u.id === acLockPick ? ' on' : ''}" role="radio" aria-checked="${u.id === acLockPick}" onclick="acLockPick='${u.id}'; acRenderLock()">
                ${getAvatarHtml(u.id, 'avatar-md', u.name)}<span><b>${escapeHtml(u.name)}</b><small>${role(u.id)}${acHasPin(u.id) ? ' · <i class="fas fa-lock"></i>' : ''}</small></span></button>`).join('')}
        </div>
        <form class="ac-lock-form" onsubmit="event.preventDefault(); acUnlock();">
            ${needPin ? `<input type="password" id="ac_pin" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="${_t('ac_pin_ph')}" aria-label="${_t('ac_pin_ph')}">` : `<p class="ac-lock-nopin"><i class="fas fa-lock-open"></i> ${_t('ac_no_pin')}</p>`}
            ${msg ? `<p class="ac-lock-err" role="alert"><i class="fas fa-triangle-exclamation"></i> ${msg}</p>` : ''}
            <button type="submit" class="ac-lock-go"><i class="fas fa-arrow-right-to-bracket"></i> ${_t('ac_unlock')}</button>
            ${ov.dataset.cancel ? `<button type="button" class="secondary ac-lock-cancel" onclick="acCloseLock()">${_t('cancel')}</button>` : ''}
        </form>
    </div>`;
}
async function acUnlock() {
    const uid = acLockPick; if (!uid) return;
    const pinEl = document.getElementById('ac_pin');
    if (acHasPin(uid)) {
        const ok = await acCheckPin(uid, pinEl ? pinEl.value : '');
        if (!ok) { acRenderLock(_t('ac_pin_wrong')); setTimeout(() => { const i = document.getElementById('ac_pin'); if (i) i.focus(); }, 30); return; }
    }
    const changed = uid !== acCurUid();
    appData.settings.currentUserId = uid;
    acSetSession(uid);
    saveToLocal(true);
    acCloseLock();
    acAfterUserChange(changed);
}
function acAfterUserChange(changed) {
    applyViewAccess();
    try { if (window.Shell) window.Shell.rebuildNav(); } catch (e) {}
    try { if (typeof renderSettings === 'function' && document.getElementById('settingsModal').classList.contains('active')) renderSettings(); } catch (e) {}
    try { if (typeof updateActiveUserIcon === 'function') updateActiveUserIcon(); } catch (e) {}
    if (!viewAllowed(currentView)) switchView(resolveAllowedView(currentView)); else renderView();
    if (changed) { const u = (appData.users || []).find(x => x.id === acCurUid()); showToast(_tf('ac_now_user', { n: u ? u.name : '' }), 'success'); }
}
function acLockNow() { acSetSession(null); acOpenLock(acCurUid()); }

/* ── Einstellungen › Rechte (Admin-Modus) ────────────────────────── */
let acPinEdit = null, acOpenUser = null;
function acViewLabel(id) {
    const c = window.Shell ? window.Shell.LENS_CATALOG.find(x => x.id === id) : null;
    return c ? window.Shell.lensLabel(c) : id;
}
function acViewGroups() {
    if (!window.Shell) return [];
    return window.Shell.PLACES.map(p => ({ name: window.Shell.placeLabel(p), items: window.Shell.LENS_CATALOG.filter(c => c.group === p.k) }));
}
const AC_FIELD_META = {
    budget:  { icon: 'fa-coins',        key: 'ac_f_budget' },
    wage:    { icon: 'fa-money-bill-wave', key: 'ac_f_wage' },
    foreign: { icon: 'fa-user-clock',   key: 'ac_f_foreign' },
    ratings: { icon: 'fa-star',         key: 'ac_f_ratings' }
};
function acAdmins() { const a = acData(); return (appData.users || []).filter(u => a.users[u.id] && a.users[u.id].role === 'admin'); }
function renderMyAccess() {
    const host = document.getElementById('set_my_access'); if (!host) return;
    const sel = document.getElementById('set_current_user');
    if (!acEnabled()) { host.innerHTML = ''; if (sel) sel.style.display = ''; return; }
    if (sel) sel.style.display = 'none';
    const me = (appData.users || []).find(u => u.id === acCurUid());
    const p = acMe();
    host.innerHTML = `<div class="ac-me">
        ${getAvatarHtml(acCurUid(), 'avatar-md', me ? me.name : '')}
        <div class="ac-me-txt"><b>${escapeHtml(me ? me.name : '')}</b><small>${p.admin ? _t('ac_role_admin') : _t('ac_role_member')} · ${acHasPin(acCurUid()) ? _t('ac_pin_set') : _t('ac_pin_none')}</small></div>
        <div class="ac-me-acts">
            <button type="button" class="secondary" onclick="acOpenLock(null, { cancelable: true })"><i class="fas fa-user-group"></i> ${_t('ac_switch_user')}</button>
            <button type="button" class="secondary" onclick="acPinEdit='${acCurUid()}'; renderMyAccess()"><i class="fas fa-key"></i> ${acHasPin(acCurUid()) ? _t('ac_pin_change') : _t('ac_pin_create')}</button>
            ${acHasPin(acCurUid()) ? `<button type="button" class="secondary" onclick="closeSettings(); acLockNow()"><i class="fas fa-lock"></i> ${_t('ac_lock_now')}</button>` : ''}
        </div>
        ${acPinEdit === acCurUid() ? acPinFormHtml(acCurUid(), 'renderMyAccess') : ''}
    </div>`;
}
function acPinFormHtml(uid, rerender) {
    return `<form class="ac-pin-form" onsubmit="event.preventDefault(); acSavePin('${uid}', '${rerender}')">
        <input type="password" id="ac_new_pin" inputmode="numeric" autocomplete="new-password" minlength="4" maxlength="12" placeholder="${_t('ac_pin_new_ph')}" aria-label="${_t('ac_pin_new_ph')}">
        <input type="password" id="ac_new_pin2" inputmode="numeric" autocomplete="new-password" minlength="4" maxlength="12" placeholder="${_t('ac_pin_rep_ph')}" aria-label="${_t('ac_pin_rep_ph')}">
        <button type="submit"><i class="fas fa-check"></i> ${_t('save')}</button>
        <button type="button" class="secondary" onclick="acPinEdit=null; ${rerender}()">${_t('cancel')}</button>
    </form>`;
}
async function acSavePin(uid, rerender) {
    const a = (document.getElementById('ac_new_pin') || {}).value || '', b = (document.getElementById('ac_new_pin2') || {}).value || '';
    if (!/^\d{4,12}$/.test(a)) return showToast(_t('ac_pin_rule'), 'error');
    if (a !== b) return showToast(_t('ac_pin_mismatch'), 'error');
    acEntry(uid).pin = await acHashPin(uid, a);
    if (uid === acCurUid()) acSetSession(uid);
    acPinEdit = null; saveToLocal(true); showToast(_t('ac_pin_saved'), 'success');
    if (typeof window[rerender] === 'function') window[rerender]();
}
function acRemovePin(uid) {
    const u = acData().users[uid]; if (!u) return;
    if (u.role === 'admin' && acEnabled()) return showToast(_t('ac_admin_needs_pin'), 'error');
    u.pin = null; saveToLocal(true); renderAccessPanel();
}
async function acEnable() {
    const a = (document.getElementById('ac_new_pin') || {}).value || '', b = (document.getElementById('ac_new_pin2') || {}).value || '';
    if (!/^\d{4,12}$/.test(a)) return showToast(_t('ac_pin_rule'), 'error');
    if (a !== b) return showToast(_t('ac_pin_mismatch'), 'error');
    const acc = acData(); const me = acCurUid();
    (appData.users || []).forEach(u => { acEntry(u.id); });
    const mine = acEntry(me); mine.role = 'admin'; mine.pin = await acHashPin(me, a);
    acc.enabled = true; acc.version = 1;
    acSetSession(me); saveToLocal(true); applyViewAccess();
    try { window.Shell.rebuildNav(); } catch (e) {}
    showToast(_t('ac_enabled'), 'success'); renderAccessPanel(); renderMyAccess();
}
function acDisable() {
    if (!confirm(_t('ac_disable_confirm'))) return;
    acData().enabled = false; acSetSession(null); saveToLocal(true); applyViewAccess();
    try { window.Shell.rebuildNav(); } catch (e) {}
    showToast(_t('ac_disabled')); renderAccessPanel(); renderMyAccess();
}
function acSetRole(uid, role) {
    const u = acEntry(uid);
    if (u.role === 'admin' && role !== 'admin' && acAdmins().length <= 1) return showToast(_t('ac_last_admin'), 'error');
    if (role === 'admin' && !u.pin) { acPinEdit = uid; acOpenUser = uid; renderAccessPanel(); return showToast(_t('ac_admin_needs_pin'), 'info'); }
    u.role = role; saveToLocal(true); applyViewAccess(); try { window.Shell.rebuildNav(); } catch (e) {} renderAccessPanel();
}
function acToggleView(uid, id) {
    const u = acEntry(uid);
    let v = Array.isArray(u.views) ? u.views.slice() : AC_VIEW_IDS.slice();
    v = v.includes(id) ? v.filter(x => x !== id) : v.concat(id);
    u.views = AC_VIEW_IDS.every(x => v.includes(x)) ? null : v;
    saveToLocal(true); renderAccessPanel();
}
function acSetAllViews(uid, on) { acEntry(uid).views = on ? null : []; saveToLocal(true); renderAccessPanel(); }
function acToggleField(uid, f) { const u = acEntry(uid); u.fields[f] = u.fields[f] === false; saveToLocal(true); renderAccessPanel(); }
function acToggleOpen(uid) { acOpenUser = acOpenUser === uid ? null : uid; acPinEdit = null; renderAccessPanel(); }
/* Server-Version: Rechte als JSON (ohne PINs – dort übernimmt die Anmeldung des Servers) */
function acExportPolicy() {
    const a = acData();
    const out = { schema: 'proman-access/1', exportedAt: new Date().toISOString(), enabled: !!a.enabled,
        fields: AC_FIELDS, views: AC_VIEW_IDS,
        users: (appData.users || []).map(u => { const e = a.users[u.id] || {}; return { id: u.id, name: u.name, role: e.role || 'member', views: Array.isArray(e.views) ? e.views : null, fields: Object.assign({}, AC_MEMBER_DEFAULT_FIELDS, e.fields || {}) }; }) };
    triggerDownloadJSON(out, 'proman_rechte.json');
}
function acImportPolicy(ev) {
    const f = ev.target.files && ev.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
        try {
            const d = JSON.parse(r.result);
            if (!d || d.schema !== 'proman-access/1' || !Array.isArray(d.users)) throw new Error('schema');
            let n = 0;
            d.users.forEach(x => { if (!(appData.users || []).some(u => u.id === x.id)) return; const u = acEntry(x.id);
                if (x.role === 'admin' || x.role === 'member') { if (x.role === 'admin' && !u.pin && x.id !== acCurUid()) { /* Admin ohne PIN bleibt Mitglied */ } else u.role = x.role; }
                u.views = Array.isArray(x.views) ? x.views.filter(v => AC_VIEW_IDS.includes(v)) : null;
                u.fields = Object.assign({}, AC_MEMBER_DEFAULT_FIELDS, x.fields || {}); n++; });
            if (!acAdmins().length) acEntry(acCurUid()).role = 'admin';
            saveToLocal(true); renderAccessPanel(); showToast(_tf('ac_import_done', { n }), 'success');
        } catch (e) { showToast(_t('ac_import_bad'), 'error'); }
        ev.target.value = '';
    };
    r.readAsText(f);
}
function renderAccessPanel() {
    const host = document.getElementById('ac_panel'); if (!host) return;
    const on = acEnabled();
    const me = (appData.users || []).find(u => u.id === acCurUid());
    let html = `<div class="ac-intro">
        <h4><i class="fas fa-user-shield"></i> ${_t('ac_title')}</h4>
        <p>${_t('ac_intro')}</p>
        <p class="ac-note"><i class="fas fa-circle-info"></i> ${_t('ac_local_note')}</p>
    </div>`;
    if (!on) {
        html += `<div class="ac-enable">
            <div><b>${_t('ac_off_title')}</b><p>${_tf('ac_off_text', { n: escapeHtml(me ? me.name : '') })}</p></div>
            <form class="ac-pin-form" onsubmit="event.preventDefault(); acEnable()">
                <input type="password" id="ac_new_pin" inputmode="numeric" autocomplete="new-password" minlength="4" maxlength="12" placeholder="${_t('ac_pin_admin_ph')}" aria-label="${_t('ac_pin_admin_ph')}">
                <input type="password" id="ac_new_pin2" inputmode="numeric" autocomplete="new-password" minlength="4" maxlength="12" placeholder="${_t('ac_pin_rep_ph')}" aria-label="${_t('ac_pin_rep_ph')}">
                <button type="submit"><i class="fas fa-shield-halved"></i> ${_t('ac_enable')}</button>
            </form>
        </div>`;
        host.innerHTML = html; return;
    }
    const groups = acViewGroups();
    html += `<div class="ac-users">`;
    (appData.users || []).forEach(u => {
        const e = acEntry(u.id), isAdmin = e.role === 'admin', open = acOpenUser === u.id;
        const pol = acPolicy(appData.access, u.id);
        const nViews = pol.views ? pol.views.length : AC_VIEW_IDS.length;
        const hidden = AC_FIELDS.filter(f => pol.fields[f] === false).map(f => _t(AC_FIELD_META[f].key));
        const summary = isAdmin ? _t('ac_sum_admin') : `${_tf('ac_sum_views', { n: nViews, m: AC_VIEW_IDS.length })}${hidden.length ? ' · ' + _tf('ac_sum_hidden', { f: hidden.join(', ') }) : ' · ' + _t('ac_sum_all_fields')}`;
        html += `<div class="ac-user${open ? ' open' : ''}${isAdmin ? ' is-admin' : ''}">
            <button type="button" class="secondary ac-user-head" onclick="acToggleOpen('${u.id}')" aria-expanded="${open}">
                ${getAvatarHtml(u.id, 'avatar-md', u.name)}
                <span class="ac-user-txt"><b>${escapeHtml(u.name)}${u.id === acCurUid() ? ` <em>${_t('ac_you')}</em>` : ''}</b><small>${summary}</small></span>
                <span class="ac-role-badge ${isAdmin ? 'admin' : ''}">${isAdmin ? _t('ac_role_admin') : _t('ac_role_member')}</span>
                <span class="ac-pin-badge ${e.pin ? 'on' : ''}" title="${e.pin ? _t('ac_pin_set') : _t('ac_pin_none')}"><i class="fas ${e.pin ? 'fa-lock' : 'fa-lock-open'}"></i></span>
                <i class="fas fa-chevron-down ac-chev"></i>
            </button>
            ${open ? `<div class="ac-user-body">
                <div class="ac-row">
                    <span class="ac-row-lbl">${_t('ac_role')}</span>
                    <div class="ac-seg" role="radiogroup">
                        <button type="button" class="secondary${isAdmin ? ' on' : ''}" role="radio" aria-checked="${isAdmin}" onclick="acSetRole('${u.id}','admin')"><i class="fas fa-crown"></i> ${_t('ac_role_admin')}</button>
                        <button type="button" class="secondary${!isAdmin ? ' on' : ''}" role="radio" aria-checked="${!isAdmin}" onclick="acSetRole('${u.id}','member')"><i class="fas fa-user"></i> ${_t('ac_role_member')}</button>
                    </div>
                </div>
                <div class="ac-row">
                    <span class="ac-row-lbl">PIN</span>
                    <div class="ac-pin-acts">
                        <span class="ac-pin-state">${e.pin ? `<i class="fas fa-lock"></i> ${_t('ac_pin_set')}` : `<i class="fas fa-lock-open"></i> ${_t('ac_pin_none')}`}</span>
                        <button type="button" class="secondary" onclick="acPinEdit='${u.id}'; renderAccessPanel()"><i class="fas fa-key"></i> ${e.pin ? _t('ac_pin_reset') : _t('ac_pin_create')}</button>
                        ${e.pin && !isAdmin ? `<button type="button" class="secondary ac-link" onclick="acRemovePin('${u.id}')">${_t('ac_pin_remove')}</button>` : ''}
                    </div>
                </div>
                ${acPinEdit === u.id ? acPinFormHtml(u.id, 'renderAccessPanel') : ''}
                ${isAdmin ? `<p class="ac-admin-all"><i class="fas fa-crown"></i> ${_t('ac_admin_all')}</p>` : `
                <div class="ac-block">
                    <div class="ac-block-head"><span class="ac-row-lbl">${_t('ac_views')}</span>
                        <span><button type="button" class="secondary ac-link" onclick="acSetAllViews('${u.id}', true)">${_t('ac_all')}</button> · <button type="button" class="secondary ac-link" onclick="acSetAllViews('${u.id}', false)">${_t('ac_none')}</button></span></div>
                    <div class="ac-view-groups">${groups.map(g => `<div class="ac-vg"><small>${escapeHtml(g.name)}</small><div class="ac-vg-items">${g.items.map(c => {
                        const allowed = !pol.views || pol.views.includes(c.id);
                        const blockedByField = c.id === 'time:budgets' && pol.fields.budget === false;
                        return `<button type="button" class="secondary ac-view${allowed && !blockedByField ? ' on' : ''}${blockedByField ? ' blocked' : ''}" aria-pressed="${allowed}" onclick="acToggleView('${u.id}','${c.id}')" ${blockedByField ? `title="${_t('ac_needs_budget')}"` : ''}><i class="fas ${c.i}"></i> ${escapeHtml(acViewLabel(c.id))}</button>`; }).join('')}</div></div>`).join('')}</div>
                </div>
                <div class="ac-block">
                    <span class="ac-row-lbl">${_t('ac_fields')}</span>
                    <div class="ac-fields">${AC_FIELDS.map(f => { const allowed = pol.fields[f] !== false; return `<label class="ac-field${allowed ? '' : ' off'}">
                        <span class="ac-field-ic"><i class="fas ${AC_FIELD_META[f].icon}"></i></span>
                        <span class="ac-field-txt"><b>${_t(AC_FIELD_META[f].key)}</b><small>${_t(AC_FIELD_META[f].key + '_d')}</small></span>
                        <input type="checkbox" class="bx-switch" ${allowed ? 'checked' : ''} onchange="acToggleField('${u.id}','${f}')" aria-label="${_t(AC_FIELD_META[f].key)}"></label>`; }).join('')}</div>
                </div>`}
            </div>` : ''}
        </div>`;
    });
    html += `</div>
    <div class="ac-server">
        <div><b><i class="fas fa-server"></i> ${_t('ac_server_title')}</b><p>${_t('ac_server_text')}</p></div>
        <div class="ac-server-acts">
            <button type="button" class="secondary" onclick="acExportPolicy()"><i class="fas fa-file-export"></i> ${_t('ac_export')}</button>
            <button type="button" class="secondary" onclick="document.getElementById('ac_import_file').click()"><i class="fas fa-file-import"></i> ${_t('ac_import')}</button>
            <input type="file" id="ac_import_file" accept=".json" style="display:none" onchange="acImportPolicy(event)">
        </div>
    </div>
    <div class="ac-off"><button type="button" class="secondary ac-link danger" onclick="acDisable()"><i class="fas fa-power-off"></i> ${_t('ac_disable')}</button></div>`;
    host.innerHTML = html;
}
