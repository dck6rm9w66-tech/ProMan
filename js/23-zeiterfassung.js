/* ProMan · Zeiterfassung: Timer, Kalender, Abwesenheiten, Zeitraum-Filter, Jahresabschluss */

// KANBAN
/* ══════════════════════════════════════════════════════════════════
   JAHRESABSCHLUSS: Abgeschlossenes und Gebuchtes aus Vorjahren wird pro Jahr
   in einem Akkordeon gebündelt (Kanban „Abgeschlossen", Liste, Projekt-Stacks,
   Notizen, Checklisten, Meilensteine, Buchungs-Historie). Standard: zugeklappt;
   der Auf-/Zu-Zustand wird pro Ansicht und Jahr im Browser gemerkt.
   ══════════════════════════════════════════════════════════════════ */
const YA_STORE = 'proman_ya_open';
function yaCurYear() { return new Date().getFullYear(); }
function yaYearOfTs(ts) { const n = Number(ts); if (!n) return null; const y = new Date(n).getFullYear(); return isNaN(y) ? null : y; }
/* Jahr eines abgeschlossenen Eintrags, falls aus einem Vorjahr – sonst null */
function yaPastYear(type, ent) {
    if (!ent) return null;
    const done = type === 'stack' ? ent.status === 'completed' : isTaskDone(ent);
    if (!done) return null;
    const y = yaYearOfTs(ent.completedAt);
    return (y && y < yaCurYear()) ? y : null;
}
function yaLogPastYear(log) { const y = parseInt(String(log && log.date || '').slice(0, 4), 10); return (y && y < yaCurYear()) ? y : null; }
function yaOpenMap() { try { return JSON.parse(localStorage.getItem(YA_STORE) || '{}') || {}; } catch (e) { return {}; } }
function yaIsOpen(key) { return !!yaOpenMap()[key]; }
function yaSetOpen(key, on) { try { const m = yaOpenMap(); if (on) m[key] = 1; else delete m[key]; localStorage.setItem(YA_STORE, JSON.stringify(m)); } catch (e) {} }
function yaRemember(el) {
    if (!el || !el.dataset.ya) return;
    yaSetOpen(el.dataset.ya, el.open);
    if (el.open) el.querySelectorAll('.ya-body > *').forEach(x => { if (x.style.opacity === '0') { x.style.opacity = ''; x.style.transform = ''; } });
}
/* Sammelbehälter: Jahr → HTML/Elemente + Zähler */
function yaBuckets() {
    const m = new Map();
    return {
        add(year, html, n = 1, hours = 0) { const b = m.get(year) || { html: '', n: 0, hours: 0, els: [] }; b.html += html || ''; b.n += n; b.hours += hours; m.set(year, b); },
        addEl(year, el) { const b = m.get(year) || { html: '', n: 0, hours: 0, els: [] }; b.els.push(el); b.n += 1; m.set(year, b); },
        years() { return Array.from(m.keys()).sort((a, b) => b - a); },
        get(y) { return m.get(y); },
        size() { return m.size; }
    };
}
function yaSummaryInner(year, label) {
    return `<span class="ya-ic"><i class="fas fa-box-archive"></i></span><b class="ya-year">${year}</b><span class="ya-lbl">${label}</span><i class="fas fa-chevron-down ya-chev"></i>`;
}
/* Akkordeon für Listen/Kacheln (div-basiert) */
function yaDetailsHtml(scope, year, label, bodyHtml, bodyClass = '') {
    const key = scope + ':' + year;
    return `<details class="ya-acc" data-ya="${key}" ${yaIsOpen(key) ? 'open' : ''} ontoggle="yaRemember(this)"><summary class="ya-sum">${yaSummaryInner(year, label)}</summary><div class="ya-body ${bodyClass}">${bodyHtml}</div></details>`;
}
function yaDetailsEl(scope, year, label, els, bodyClass = '') {
    const wrap = document.createElement('div');
    wrap.innerHTML = yaDetailsHtml(scope, year, label, '', bodyClass);
    const det = wrap.firstElementChild; const body = det.querySelector('.ya-body');
    els.forEach(x => body.appendChild(x));
    return det;
}
/* Akkordeon für Tabellen: eigener <tbody> pro Jahr mit Kopfzeile */
function yaTbodyHtml(scope, year, label, colspan, rowsHtml) {
    const key = scope + ':' + year; const open = yaIsOpen(key);
    return `<tbody class="ya-tb${open ? ' open' : ''}" data-ya="${key}"><tr class="ya-head"><td colspan="${colspan}"><button type="button" class="secondary ya-sum ya-sum-btn" aria-expanded="${open}" onclick="yaToggleTb(this)">${yaSummaryInner(year, label)}</button></td></tr>${rowsHtml}</tbody>`;
}
function yaToggleTb(btn) {
    const tb = btn.closest('.ya-tb'); if (!tb) return;
    const on = !tb.classList.contains('open'); tb.classList.toggle('open', on); btn.setAttribute('aria-expanded', on);
    yaSetOpen(tb.dataset.ya, on);
}
function yaLabelDone(n) { return _tf(n === 1 ? 'ya_done_one' : 'ya_done_n', { n }); }

// TIME TRACKING (Multi-Timer)
function updateTimerDisplays() {
    let anyRunning = false; let globalHtml = ''; let mobileTimerHtml = '';
    
    for(let id in activeTimers) {
        const timer = activeTimers[id]; let ms = timer.accum; if(timer.running) { ms += Date.now() - timer.start; anyRunning = true; }
        let s = Math.floor(ms / 1000); let m = Math.floor(s / 60); let h = Math.floor(m / 60);
        let timeStr = [h, m%60, s%60].map(v => v.toString().padStart(2, '0')).join(':');
        
        if(currentView === 'time') { const el = document.getElementById(`timer_display_${id}`); if(el) el.innerText = timeStr; }
        if(timer.running) {
            let task = appData.tasks.find(t_obj => t_obj.id === id); 
            let tName = 'Unbekannt';
            if(task) {
                tName = task.projectName;
            } else {
                let delItem = appData.deletedItems.find(x => x.type === 'task' && x.data.id === id);
                if(delItem) tName = delItem.data.projectName;
            }
            
            globalHtml += `<div class="global-timer" onclick="goToTimeTracking()" style="cursor:pointer;" title="${_t('timer_goto')}"><i class="fas fa-circle"></i> ${timeStr} <span class="gt-task-name" style="font-weight:normal; max-width:100px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${tName}</span> <button class="icon-btn" style="background:transparent; border:none; padding:0; color:var(--danger);" onclick="event.stopPropagation(); stopTimer('${id}')" title="${_t('stop')}"><i class="fas fa-stop"></i></button></div>`;
            
            mobileTimerHtml += `<div style="background:var(--danger); color:white; padding:15px; border-radius:var(--radius); display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; cursor:pointer;" onclick="closeMobileMoreMenu(); goToTimeTracking()">
                <div style="overflow:hidden;">
                    <div style="font-weight:bold; font-size:20px; display:flex; align-items:center; gap:8px;"><i class="fas fa-circle" style="font-size:12px; animation:pulse 2s infinite;"></i> ${timeStr}</div>
                    <div style="font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; opacity:0.9;">${tName}</div>
                </div>
                <button class="icon-btn" style="background:white; color:var(--danger); border-radius:50%; width:44px; height:44px; display:flex; align-items:center; justify-content:center; box-shadow:0 4px 6px rgba(0,0,0,0.1);" onclick="event.stopPropagation(); stopTimer('${id}')"><i class="fas fa-stop" style="font-size:16px;"></i></button>
            </div>`;
        }
    }
    document.getElementById('global-timer-wrap').innerHTML = globalHtml;
    
    const mobileTimerContainer = document.getElementById('mobileActiveTimerContainer');
    if(mobileTimerContainer) mobileTimerContainer.innerHTML = mobileTimerHtml;
    
    const mobileMoreBtn = document.getElementById('bn_more_icon_wrapper');
    if (mobileMoreBtn) {
        if (anyRunning) mobileMoreBtn.classList.add('more-btn-timer-active');
        else mobileMoreBtn.classList.remove('more-btn-timer-active');
    }

    const nowMs = Date.now();
    if (nowMs - lastPushCheck > 10000) {
        lastPushCheck = nowMs;
        getNotifications();
    }
}

function addTimer() {
    const taskId = document.getElementById('new_timer_task').value; if(!taskId) return showToast(_t('need_task'), 'error');
    if(!activeTimers[taskId]) { activeTimers[taskId] = { taskId, running: false, start: 0, accum: 0, note: '' }; localStorage.setItem('proman_timers', JSON.stringify(activeTimers)); renderTimeTracking(document.getElementById('mainContainer')); showToast(_t('timer_added')); }
}

function startTimer(taskId) {
    for(let id in activeTimers) { if(id !== taskId && activeTimers[id].running) { activeTimers[id].accum += Date.now() - activeTimers[id].start; activeTimers[id].running = false; } }
    if(!activeTimers[taskId].running) { activeTimers[taskId].running = true; activeTimers[taskId].start = Date.now(); }
    localStorage.setItem('proman_timers', JSON.stringify(activeTimers)); if(currentView === 'time') renderTimeTracking(document.getElementById('mainContainer'));
}

function pauseTimer(taskId) {
    if(activeTimers[taskId].running) { activeTimers[taskId].accum += Date.now() - activeTimers[taskId].start; activeTimers[taskId].running = false; localStorage.setItem('proman_timers', JSON.stringify(activeTimers)); if(currentView === 'time') renderTimeTracking(document.getElementById('mainContainer')); }
}

function stopTimer(taskId) {
    pauseTimer(taskId); let ms = activeTimers[taskId].accum; let hours = ms / 3600000; let rH = Math.max(0.25, Math.ceil(hours * 4) / 4);
    const nInput = document.getElementById(`timer_note_${taskId}`); const note = nInput ? nInput.value.trim() : activeTimers[taskId].note;
    const date = new Date().toISOString().split('T')[0];
    appData.timeLogs.push({ id: generateId(), taskId, hours: rH, date, note, ts: Date.now(), userId: appData.settings.currentUserId || null });
    { const _tk = appData.tasks.find(x => x.id === taskId); logActivity('fa-stopwatch', t('act_time_booked').replace('{h}', ttNum(rH)).replace('{n}', _tk ? _tk.projectName : '')); }
    
    const task = appData.tasks.find(t_obj => t_obj.id === taskId);
    if(task) { 
        task.spentTime = (parseFloat(task.spentTime || 0) + rH).toFixed(2); 
        const logText = _tf('log_entry', { d: date, h: rH, n: note }).trim(); 
        task.notes = task.notes ? task.notes + '\n' + logText : logText; 
    }
    
    delete activeTimers[taskId]; localStorage.setItem('proman_timers', JSON.stringify(activeTimers)); saveToLocal(true); showToast(`Timer gestoppt. ${rH}h verbucht.`);
    if (currentView === 'time') renderTimeTracking(document.getElementById('mainContainer'));
}

function updateTimerNote(taskId, val) { if(activeTimers[taskId]) { activeTimers[taskId].note = val; localStorage.setItem('proman_timers', JSON.stringify(activeTimers)); } }

// --- 9b. ZEITKONTO: SOLL/IST-ABGLEICH & ABWESENHEITEN ---
const ABSENCE_TYPES = {
    vacation: { icon: 'fa-umbrella-beach', color: '#0ea5e9', key: 'abs_vacation' },
    sick:     { icon: 'fa-notes-medical',  color: '#a855f7', key: 'abs_sick'     },
    holiday:  { icon: 'fa-star',           color: '#14b8a6', key: 'abs_holiday'  },
    other:    { icon: 'fa-mug-hot',        color: '#64748b', key: 'abs_other'    }
};

let ttMonthOffset = 0;
let ttSelectedDays = [];
let ttSelectedDay = null;   /* zuletzt gewählter Einzeltag für die manuelle Erfassung */
let ttLastClickedDay = null;
let ttAbsScope = 'full';   /* 'full' | 'half' | 'hours' – Umfang in der Auswahl-Leiste */
let ttAbsScopeHours = '';

function ttEsc(str) { return String(str == null ? '' : str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function ttAbsLabel(type) { const cfg = ABSENCE_TYPES[type]; return cfg ? t(cfg.key) : type; }
function ttAbsColor(type) { const cfg = ABSENCE_TYPES[type]; return cfg ? cfg.color : 'var(--text-muted)'; }
function ttAbsIcon(type)  { const cfg = ABSENCE_TYPES[type]; return cfg ? cfg.icon : 'fa-calendar'; }

function ttIso(d) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function ttParse(iso) { const p = String(iso).split('-'); return new Date(parseInt(p[0]), parseInt(p[1])-1, parseInt(p[2])); }
function ttTodayIso() { return ttIso(new Date()); }
function ttLang() { return (appData.settings && appData.settings.language) ? appData.settings.language : 'de'; }
function ttLocale() { return { de: 'de-DE', en: 'en-GB', fr: 'fr-FR' }[ttLang()] || 'de-DE'; }
function ttFmtDate(iso) { return ttParse(iso).toLocaleDateString(ttLocale(), { day: '2-digit', month: '2-digit', year: 'numeric' }); }
function ttFmtShort(iso) { return ttParse(iso).toLocaleDateString(ttLocale(), { weekday: 'short', day: '2-digit', month: '2-digit' }); }
function ttNum(n) { const v = Math.round((parseFloat(n) || 0) * 100) / 100; return ttLang() === 'en' ? String(v) : String(v).replace('.', ','); }

/* ── Arbeitszeit & Pause ──────────────────────────────────────────────
   Soll pro Arbeitstag = Arbeitsende − Arbeitsbeginn − Pause.
   Pause: Uhrzeit von–bis (dann ergibt sich die Länge daraus) oder nur eine Länge in Minuten. */
function wtHM(s) { return /^\d{1,2}:\d{2}$/.test(s || '') ? timeToMinutes(s) : NaN; }
function wtBreakWindow(st) {
    st = st || appData.settings || {};
    const a = wtHM(st.breakStart), b = wtHM(st.breakEnd);
    return (!isNaN(a) && !isNaN(b) && b > a) ? { s: a, e: b } : null;
}
function wtBreakMinutes(st) {
    st = st || appData.settings || {};
    const w = wtBreakWindow(st);
    if (w) return w.e - w.s;
    const m = parseFloat(st.breakMinutes);
    return (!isNaN(m) && m > 0) ? m : 0;
}
function wtTargetMinutes(st) {
    st = st || appData.settings || {};
    const s = wtHM(st.workDayStart || '08:00'), e = wtHM(st.workDayEnd || '17:00');
    if (isNaN(s) || isNaN(e) || e <= s) return NaN;
    return (e - s) - wtBreakMinutes(st);
}
/* Bis zur Minute `nowMins` geleistete Arbeitszeit (ohne Pause), gedeckelt auf das Soll */
function wtWorkedMinutesUntil(nowMins, st) {
    st = st || appData.settings || {};
    const s = wtHM(st.workDayStart || '08:00'), e = wtHM(st.workDayEnd || '17:00');
    if (isNaN(s) || isNaN(e) || e <= s) return 0;
    const upTo = Math.max(s, Math.min(e, nowMins));
    let worked = upTo - s;
    const w = wtBreakWindow(st);
    if (w) worked -= Math.max(0, Math.min(upTo, w.e) - Math.max(s, w.s));
    const tgt = wtTargetMinutes(st);
    return Math.max(0, isNaN(tgt) ? worked : Math.min(tgt, worked));
}
function ttTargetHours() {
    const m = wtTargetMinutes();
    if (!isNaN(m) && m > 0) return m / 60;
    const v = parseFloat(appData.settings.targetHoursPerDay); return (isNaN(v) || v <= 0) ? 8 : v;
}
function ttIsWorkDay(iso) { const wd = appData.settings.workDays || [1,2,3,4,5]; return wd.includes(ttParse(iso).getDay()); }

function ttTrackFromIso() {
    if (appData.settings.timeTrackFrom) return appData.settings.timeTrackFrom;
    let earliest = null;
    (appData.timeLogs || []).forEach(l => { if (l.date && (!earliest || l.date < earliest)) earliest = l.date; });
    (appData.absences || []).forEach(a => { if (a.date && (!earliest || a.date < earliest)) earliest = a.date; });
    const limit = new Date(); limit.setDate(limit.getDate() - 365);
    const limitIso = ttIso(limit);
    if (!earliest || earliest < limitIso) earliest = limitIso;
    return earliest;
}

// Liefert Soll/Ist/Abwesenheit und den Buchungs-Status eines einzelnen Tages
function ttDayInfo(iso) {
    const target = ttIsWorkDay(iso) ? ttTargetHours() : 0;
    let booked = 0;
    (appData.timeLogs || []).forEach(l => { if (l.date === iso && acLogVisible(l)) booked += parseFloat(l.hours) || 0; });
    const abs = (appData.absences || []).filter(a => a.date === iso && acAbsVisible(a));
    let absHours = 0, compHours = 0;
    abs.forEach(a => { const h = parseFloat(a.hours) || 0; absHours += h; if (a.type === 'other') compHours += h; });
    const total = booked + absHours;   /* deckt das Tagessoll ab (Status / offene Tage) */
    const todayIso = ttTodayIso();
    let status;
    if (target === 0)                 status = total > 0 ? 'bonus' : 'free';
    else if (iso > todayIso)          status = 'future';
    else if (total + 0.001 >= target) status = 'ok';
    else if (iso === todayIso)        status = 'current';   // heute laeuft noch -> nicht als Fehler markieren
    else if (total > 0)               status = 'partial';
    else                              status = 'missing';
    return { iso, target, booked, absences: abs, absHours, compHours, total, missing: Math.max(0, target - total), status,
             fullAbsence: abs.length > 0 && target > 0 && absHours + 0.001 >= target };
}

function ttPeriodRange() {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() + ttMonthOffset, 1);
    const end = new Date(now.getFullYear(), now.getMonth() + ttMonthOffset + 1, 0);
    return { start, end };
}

function ttPeriodStats() {
    const { start, end } = ttPeriodRange();
    const todayIso = ttTodayIso();
    let sollTotal = 0, sollToDate = 0, booked = 0, absHours = 0, compHours = 0, istToDate = 0;
    const openDays = [], absList = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const info = ttDayInfo(ttIso(d));
        sollTotal += info.target;
        if (info.iso <= todayIso) {
            // Soll zaehlt fuer heute erst, sobald der Tag angefangen wurde zu buchen
            if (info.iso < todayIso || info.total > 0) sollToDate += info.target;
            /* Kompensation = Überzeit beziehen: der Tag gilt als abgedeckt, die Stunden werden aber
               nicht gutgeschrieben – dadurch sinkt der Saldo um genau diese Zeit. */
            istToDate += info.total - info.compHours;
        }
        booked += info.booked; absHours += info.absHours; compHours += info.compHours;
        if (info.status === 'missing' || info.status === 'partial') openDays.push(info);
        info.absences.forEach(a => absList.push(a));
    }
    return { sollTotal, sollToDate, booked, absHours, compHours, istToDate, saldo: istToDate - sollToDate, openDays, absList };
}

// Offene Tage ausserhalb des angezeigten Monats (damit nichts untergeht)
function ttOpenDaysOutside() {
    const { start, end } = ttPeriodRange();
    const fromIso = ttTrackFromIso();
    const todayIso = ttTodayIso();
    const startIso = ttIso(start), endIso = ttIso(end);
    const res = [];
    let d = ttParse(fromIso);
    const stop = ttParse(todayIso);
    while (d <= stop) {
        const iso = ttIso(d);
        if (iso < startIso || iso > endIso) {
            const info = ttDayInfo(iso);
            if (info.status === 'missing' || info.status === 'partial') res.push(info);
        }
        d.setDate(d.getDate() + 1);
    }
    return res;
}

// --- Aktionen ---
function ttSetAbsenceRaw(iso, type, hours, note, timeFrom, timeTo) {
    if (!appData.absences) appData.absences = [];
    const h = Math.round((parseFloat(hours) || 0) * 100) / 100;
    const target = ttIsWorkDay(iso) ? ttTargetHours() : 0;
    const isFull = target > 0 && h + 0.001 >= target;
    /* Ganzer Tag ersetzt alle Abwesenheiten dieses Tages. Eine Teil-Abwesenheit (z. B. 2 h Kompensation
       für einen Arzttermin) ersetzt nur einen früheren Eintrag derselben Art – ein halber Tag Krank und
       eine Stunde Kompensation am selben Tag bleiben so beide erhalten. */
    appData.absences = appData.absences.filter(a => a.date !== iso || (!isFull && a.type !== type));
    const entry = { id: generateId(), date: iso, type: type, hours: h, note: note || '', userId: appData.settings.currentUserId || null };
    if (!isFull && timeFrom && timeTo) { entry.from = timeFrom; entry.to = timeTo; }
    appData.absences.push(entry);
}
/* Zeitspanne einer Teil-Abwesenheit für die Anzeige, z. B. " · 15:00–17:00" */
function ttAbsRange(a) { return a && a.from && a.to ? ` · ${a.from}–${a.to}` : ''; }
function ttTimeToH(v) { const m = /^(\d{1,2}):(\d{2})$/.exec(v || ''); return m ? parseInt(m[1], 10) + parseInt(m[2], 10) / 60 : null; }

// 1-Klick-Buchung aus der Liste "Offene Tage": bucht genau die fehlende Zeit
function ttQuickAbsence(iso, type) {
    const info = ttDayInfo(iso);
    const hours = info.missing > 0 ? info.missing : ttTargetHours();
    ttSetAbsenceRaw(iso, type, hours);
    saveToLocal(true);
    showToast(`${ttAbsLabel(type)}: ${ttFmtDate(iso)} (${ttNum(hours)}h) ${t('tt_booked')}`);
    refreshTimeAccount();
}

function ttToggleDay(iso, ev) {
    if (ev) { ev.stopPropagation(); ev.preventDefault(); }
    if (ev && ev.shiftKey && ttLastClickedDay) {
        let a = ttLastClickedDay, b = iso;
        if (a > b) { const tmp = a; a = b; b = tmp; }
        let d = ttParse(a); const stop = ttParse(b);
        while (d <= stop) { const cur = ttIso(d); if (!ttSelectedDays.includes(cur)) ttSelectedDays.push(cur); d.setDate(d.getDate() + 1); }
    } else {
        const idx = ttSelectedDays.indexOf(iso);
        if (idx > -1) ttSelectedDays.splice(idx, 1); else ttSelectedDays.push(iso);
    }
    ttLastClickedDay = iso;
    ttSelectedDay = iso;
    refreshTimeAccount();
}

function ttSelectOpenDays() {
    const stats = ttPeriodStats();
    ttSelectedDays = stats.openDays.map(d => d.iso);
    if (ttSelectedDays.length === 0) showToast(t('tt_no_open'), 'success');
    refreshTimeAccount();
}

function ttClearSelection() { ttSelectedDays = []; ttLastClickedDay = null; refreshTimeAccount(); }
function ttSetAbsScope(v) { ttAbsScope = v; refreshTimeAccount(); if (v === 'hours') setTimeout(() => { const el = document.getElementById('tt_scope_hours'); if (el) el.focus(); }, 0); }
function ttSetAbsScopeHours(v) { ttAbsScopeHours = v; }

function ttApplySelection(type) {
    if (ttSelectedDays.length === 0) return;
    let hours = ttTargetHours();
    if (ttAbsScope === 'half') hours = ttTargetHours() / 2;
    if (ttAbsScope === 'hours') {
        hours = parseFloat(String(ttAbsScopeHours).replace(',', '.'));
        if (!(hours > 0)) return showToast(_t('tt_need_hours'), 'error');
    }
    let n = 0, skipped = 0;
    ttSelectedDays.forEach(iso => {
        if (!ttIsWorkDay(iso)) { skipped++; return; }
        ttSetAbsenceRaw(iso, type, hours); n++;
    });
    ttSelectedDays = []; ttAbsScope = 'full'; ttAbsScopeHours = '';
    saveToLocal(true);
    showToast(`${n} ${t('tt_days_booked')} (${ttAbsLabel(type)})${skipped ? ` – ${skipped} ${t('tt_skipped_free')}` : ''}`);
    refreshTimeAccount();
}

function ttRemoveSelection() {
    if (ttSelectedDays.length === 0) return;
    const before = (appData.absences || []).length;
    appData.absences = (appData.absences || []).filter(a => !ttSelectedDays.includes(a.date));
    const removed = before - appData.absences.length;
    ttSelectedDays = [];
    saveToLocal(true);
    showToast(removed > 0 ? `${removed} ${t('tt_abs_removed')}` : t('tt_nothing_removed'));
    refreshTimeAccount();
}

function ttDeleteAbsence(id) {
    appData.absences = (appData.absences || []).filter(a => a.id !== id);
    saveToLocal(true); showToast(t('toast_deleted')); refreshTimeAccount();
}

// Springt in die manuelle Erfassung und füllt Datum + fehlende Stunden vor
function ttBookTime(iso) {
    const info = ttDayInfo(iso);
    const dEl = document.getElementById('tt_date');
    const hEl = document.getElementById('tt_hours');
    if (dEl) dEl.value = iso;
    if (hEl) hEl.value = (info.missing > 0 ? info.missing : ttTargetHours()).toFixed(2);
    const box = document.getElementById('tt_manual_box');
    if (box) {
        box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        box.style.transition = 'box-shadow 0.3s';
        box.style.boxShadow = '0 0 0 2px var(--primary-color)';
        setTimeout(() => { box.style.boxShadow = ''; }, 1600);
    }
    const sel = document.getElementById('tt_task');
    if (sel) setTimeout(() => sel.focus(), 300);
}

function ttPrevMonth() { ttMonthOffset--; ttSelectedDays = []; refreshTimeAccount(); }
function ttNextMonth() { ttMonthOffset++; ttSelectedDays = []; refreshTimeAccount(); }
function ttGoToday()   { ttMonthOffset = 0; ttSelectedDays = []; refreshTimeAccount(); }
function ttGoToIso(iso) {
    const d = ttParse(iso); const now = new Date();
    ttMonthOffset = (d.getFullYear() - now.getFullYear()) * 12 + (d.getMonth() - now.getMonth());
    ttSelectedDays = []; refreshTimeAccount();
}

// --- Zeitraum-Modal (Urlaub am Stück) ---
function ttJumpToManual() {
    const chosen = (typeof ttSelectedDay !== 'undefined' && ttSelectedDay) ? ttSelectedDay : null;
    const dateEl = document.getElementById('tt_date');
    if (dateEl && chosen) dateEl.value = chosen;
    const box = document.getElementById('tt_manual_box');
    if (box) {
        box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        box.classList.add('tt-flash');
        setTimeout(function(){ box.classList.remove('tt-flash'); }, 1200);
        const firstField = document.getElementById('tt_hours') || document.getElementById('tt_task');
        if (firstField) setTimeout(function(){ firstField.focus(); }, 350);
    }
}

/* Umfang im Dialog umschalten und Stunden aus „ab … bis …" berechnen */
function ttAbsModalScope(v) {
    document.querySelectorAll('#abs_scope .tt-scope-btn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    document.getElementById('abs_scope').dataset.value = v;
    document.getElementById('abs_partial_row').hidden = v !== 'hours';
    if (v === 'hours') setTimeout(() => document.getElementById('abs_time_from').focus(), 0);
}
function ttAbsModalCalc() {
    const a = ttTimeToH(document.getElementById('abs_time_from').value);
    const b = ttTimeToH(document.getElementById('abs_time_to').value);
    if (a !== null && b !== null && b > a) document.getElementById('abs_hours').value = String(Math.round((b - a) * 100) / 100);
}
function ttOpenPartialComp() { ttOpenAbsenceRange('other', 'hours'); }

function ttOpenAbsenceRange(presetType, presetScope) {
    const today = ttTodayIso();
    let from = today, to = today;
    if (ttSelectedDays.length > 0) {
        const sorted = [...ttSelectedDays].sort();
        from = sorted[0]; to = sorted[sorted.length - 1];
    }
    document.getElementById('abs_from').value = from;
    document.getElementById('abs_to').value = to;
    document.getElementById('abs_type').value = presetType || 'vacation';
    document.getElementById('abs_note').value = '';
    document.getElementById('abs_hours').value = '';
    document.getElementById('abs_time_from').value = '';
    document.getElementById('abs_time_to').value = getWorkDayEnd();
    ttAbsModalScope(presetScope || 'full');
    document.getElementById('absenceModal').classList.add('active');
}
function ttCloseAbsenceRange() { document.getElementById('absenceModal').classList.remove('active'); }

function ttSaveAbsenceRange() {
    const from = document.getElementById('abs_from').value;
    const to   = document.getElementById('abs_to').value;
    const type = document.getElementById('abs_type').value;
    const scope = document.getElementById('abs_scope').dataset.value || 'full';
    const note = document.getElementById('abs_note').value.trim();
    if (!from || !to) return showToast(t('tt_need_dates'), 'error');
    if (to < from) return showToast(t('tt_range_invalid'), 'error');
    let hours = ttTargetHours(), tFrom = '', tTo = '';
    if (scope === 'half') hours = ttTargetHours() / 2;
    if (scope === 'hours') {
        tFrom = document.getElementById('abs_time_from').value; tTo = document.getElementById('abs_time_to').value;
        const a = ttTimeToH(tFrom), b = ttTimeToH(tTo);
        if (a !== null && b !== null && b <= a) return showToast(_t('tt_time_invalid'), 'error');
        hours = parseFloat(String(document.getElementById('abs_hours').value).replace(',', '.'));
        if (!(hours > 0)) return showToast(_t('tt_need_hours'), 'error');
        if (a === null || b === null) { tFrom = ''; tTo = ''; }
    }
    let n = 0, skipped = 0;
    let d = ttParse(from); const stop = ttParse(to);
    while (d <= stop) {
        const iso = ttIso(d);
        if (ttIsWorkDay(iso)) { ttSetAbsenceRaw(iso, type, hours, note, tFrom, tTo); n++; } else skipped++;
        d.setDate(d.getDate() + 1);
    }
    saveToLocal(true);
    ttCloseAbsenceRange();
    showToast(`${n} ${t('tt_days_booked')} (${ttAbsLabel(type)})${skipped ? ` – ${skipped} ${t('tt_skipped_free')}` : ''}`);
    if (currentView === 'time') renderTimeTracking(document.getElementById('mainContainer'));
}

// --- Rendering ---
function refreshTimeAccount() {
    const el = document.getElementById('tt_account_panel');
    if (el) el.innerHTML = renderTimeAccount();
}

function ttKpi(label, value, sub, color) {
    return `<div class="tt-kpi"><div class="tt-kpi-label">${label}</div><div class="tt-kpi-value" style="color:${color || 'var(--text-main)'}">${value}</div><div class="tt-kpi-sub">${sub || ''}</div></div>`;
}

function renderTimeAccount() {
    const { start, end } = ttPeriodRange();
    const stats = ttPeriodStats();
    const todayIso = ttTodayIso();
    const monthLabel = start.toLocaleDateString(ttLocale(), { month: 'long', year: 'numeric' });
    const wdNames = { de: ['Mo','Di','Mi','Do','Fr','Sa','So'], en: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], fr: ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'] }[ttLang()] || ['Mo','Di','Mi','Do','Fr','Sa','So'];

    // Kopf
    let html = `<div class="tt-panel">
        <div class="tt-head">
            <h3 style="margin:0; display:flex; align-items:center; gap:8px;"><i class="fas fa-calendar-check" style="color:var(--primary-color)"></i> ${t('tt_title')}</h3>
            <div class="tt-head-right">
                <div class="tt-navgroup">
                    <button class="secondary icon-btn" onclick="ttPrevMonth()" title="${t('tt_prev')}"><i class="fas fa-chevron-left"></i></button>
                    <span class="tt-month">${monthLabel}</span>
                    <button class="secondary icon-btn" onclick="ttNextMonth()" title="${t('tt_next')}"><i class="fas fa-chevron-right"></i></button>
                    <button class="secondary" onclick="ttGoToday()" style="font-size:12px; padding:6px 10px;">${t('today')}</button>
                </div>
                <span class="tt-head-cta">
                    <button class="secondary" onclick="ttOpenAbsenceRange('vacation')" style="font-size:13px;"><i class="fas fa-plus"></i> ${t('tt_add_absence')}</button>
                    <button class="secondary" onclick="ttOpenPartialComp()" style="font-size:13px;"><i class="fas fa-user-clock"></i> ${_t('tt_partial_comp')}</button>
                    <button onclick="ttJumpToManual()" style="font-size:13px;"><i class="fas fa-plus"></i> ${t('tt_add_time')}</button>
                </span>
            </div>
        </div>`;

    // KPIs
    const saldoColor = stats.saldo < -0.01 ? 'var(--danger)' : (stats.saldo > 0.01 ? 'var(--success)' : 'var(--text-main)');
    const openColor = stats.openDays.length > 0 ? 'var(--danger)' : 'var(--success)';
    html += `<div class="tt-kpis">
        ${ttKpi(t('tt_soll_todate'), ttNum(stats.sollToDate) + ' h', `${t('tt_month_total')}: ${ttNum(stats.sollTotal)} h`)}
        ${ttKpi(t('tt_booked_h'), ttNum(stats.booked) + ' h', t('tt_from_tasks'))}
        ${ttKpi(t('tt_absence_h'), ttNum(stats.absHours) + ' h', stats.compHours > 0 ? _tf('tt_comp_part', { n: ttNum(stats.compHours) }) : t('tt_absence_sub'))}
        ${ttKpi(t('tt_saldo'), (stats.saldo > 0 ? '+' : '') + ttNum(stats.saldo) + ' h', stats.compHours > 0 ? _t('tt_saldo_sub2') : t('tt_saldo_sub'), saldoColor)}
        ${ttKpi(t('tt_open_days'), String(stats.openDays.length), t('tt_open_days_sub'), openColor)}
    </div>`;

    // Hinweis auf offene Tage ausserhalb des Monats
    const outside = ttOpenDaysOutside();
    if (outside.length > 0) {
        const oldest = outside[0];
        html += `<div class="tt-alert">
            <i class="fas fa-exclamation-triangle"></i>
            <span>${outside.length} ${t('tt_open_outside')} – ${t('tt_oldest')}: <b>${ttFmtDate(oldest.iso)}</b></span>
            <button class="secondary" style="font-size:12px; padding:4px 10px; margin-left:auto;" onclick="ttGoToIso('${oldest.iso}')">${t('tt_jump_there')}</button>
        </div>`;
    }

    // Kalender
    html += `<div class="tt-cal-wrap"><div class="tt-cal-head">${wdNames.map(w => `<div>${w}</div>`).join('')}</div><div class="tt-cal">`;
    const firstCell = new Date(start);
    const shift = (firstCell.getDay() + 6) % 7; // Montag = 0
    firstCell.setDate(firstCell.getDate() - shift);
    const lastCell = new Date(end);
    lastCell.setDate(lastCell.getDate() + (7 - ((lastCell.getDay() + 6) % 7) - 1));

    for (let d = new Date(firstCell); d <= lastCell; d.setDate(d.getDate() + 1)) {
        const iso = ttIso(d);
        const inMonth = d.getMonth() === start.getMonth();
        if (!inMonth) { html += `<div class="tt-day out"><span class="tt-day-num">${d.getDate()}</span></div>`; continue; }
        const info = ttDayInfo(iso);
        const sel = ttSelectedDays.includes(iso) ? ' selected' : '';
        const isToday = iso === todayIso ? ' today' : '';
        const abs = info.absences[0];
        let cls = info.status, inner = '', style = '';
        const partIcon = abs && !info.fullAbsence ? `<i class="fas ${ttAbsIcon(abs.type)} tt-day-part" style="--tt-abs:${ttAbsColor(abs.type)}"></i>` : '';
        if (abs && info.fullAbsence) {
            cls = 'abs';
            style = `--tt-abs:${ttAbsColor(abs.type)};`;
            inner = `<i class="fas ${ttAbsIcon(abs.type)} tt-day-icon"></i><span class="tt-day-h">${info.booked > 0 ? ttNum(info.total) : ttNum(info.absHours)}h</span>`;
        } else if (info.status === 'free') {
            inner = `<span class="tt-day-h">–</span>`;
        } else if (info.status === 'future') {
            inner = `<span class="tt-day-h">${info.booked > 0 ? ttNum(info.booked) + 'h' : ''}</span>`;
        } else if (info.status === 'current') {
            inner = `<span class="tt-day-h">${ttNum(info.total)}/${ttNum(info.target)}h</span>`;
        } else {
            inner = `<span class="tt-day-h">${ttNum(info.total)}/${ttNum(info.target || info.booked)}h</span>`;
        }
        const title = `${ttFmtDate(iso)} — ${t('tt_booked_h')}: ${ttNum(info.booked)}h${info.absences.map(a => ` / ${ttAbsLabel(a.type)}: ${ttNum(a.hours)}h${a.from ? ` (${a.from}–${a.to})` : ''}`).join('')}${info.target ? ` / ${t('target')}: ${ttNum(info.target)}h` : ` (${t('tt_nonworkday')})`}`;
        html += `<div class="tt-day ${cls}${sel}${isToday}" style="${style}" title="${title}" onclick="ttToggleDay('${iso}', event)">
            ${partIcon}<span class="tt-day-num">${d.getDate()}</span>${inner}
        </div>`;
    }
    html += `</div></div>`;

    // Legende
    html += `<div class="tt-legend">
        <span><i class="tt-dot ok"></i> ${t('tt_leg_ok')}</span>
        <span><i class="tt-dot partial"></i> ${t('tt_leg_partial')}</span>
        <span><i class="tt-dot missing"></i> ${t('tt_leg_missing')}</span>
        <span><i class="tt-dot abs"></i> ${t('tt_leg_abs')}</span>
        <span><i class="tt-dot free"></i> ${t('tt_leg_free')}</span>
        <span style="margin-left:auto; color:var(--text-muted);">${t('tt_select_hint')}</span>
    </div>`;

    // Aktionsleiste bei Auswahl
    if (ttSelectedDays.length > 0) {
        html += `<div class="tt-actionbar">
            <div class="tt-actionbar-info"><i class="fas fa-check-circle"></i> <b>${ttSelectedDays.length}</b> ${t('tt_selected')}</div>
            <span class="tt-scope" role="group" aria-label="${_t('tt_scope')}">
                ${['full','half','hours'].map(v => `<button type="button" class="secondary tt-scope-btn" aria-pressed="${ttAbsScope === v}" onclick="ttSetAbsScope('${v}')">${({full:_t('tt_scope_full'),half:_t('tt_scope_half'),hours:_t('tt_scope_hours')})[v]}</button>`).join('')}
                ${ttAbsScope === 'hours' ? `<input type="number" id="tt_scope_hours" class="tt-scope-hours" min="0.25" step="0.25" placeholder="h" value="${ttEsc(ttAbsScopeHours)}" oninput="ttSetAbsScopeHours(this.value)" aria-label="${_t('tt_abs_hours_lbl')}"><span class="tt-scope-unit">${_t('tt_hours_per_day_short')}</span>` : ''}
            </span>
            ${Object.keys(ABSENCE_TYPES).map(k => `<button class="tt-abs-btn" style="--tt-abs:${ABSENCE_TYPES[k].color}" onclick="ttApplySelection('${k}')"><i class="fas ${ABSENCE_TYPES[k].icon}"></i> ${t(ABSENCE_TYPES[k].key)}</button>`).join('')}
            <button class="secondary" style="font-size:12px;" onclick="ttRemoveSelection()"><i class="fas fa-eraser"></i> ${t('tt_remove_abs')}</button>
            <button class="secondary" style="font-size:12px;" onclick="ttClearSelection()"><i class="fas fa-times"></i> ${t('cancel')}</button>
        </div>`;
    }

    // Detail der gewählten Tage: was wurde gebucht (inkl. Notizen)?
    if (ttSelectedDays.length > 0) {
        const sortedSel = ttSelectedDays.slice().sort();
        let anyEntry = false;
        let detailHtml = `<div class="tt-detail" data-pm-key="tt-detail"><h4><i class="fas fa-list-check"></i> ${t('tt_detail_title')} (${ttSelectedDays.length})</h4>`;
        sortedSel.forEach(iso => {
            const info = ttDayInfo(iso);
            const logs = (appData.timeLogs || []).filter(l => l.date === iso && acLogVisible(l));
            const abs = (appData.absences || []).filter(a => a.date === iso);
            if (!logs.length && !abs.length) return;
            anyEntry = true;
            detailHtml += `<div class="tt-detail-day">
                <div class="tt-detail-head"><b>${ttFmtShort(iso)}</b><span>${ttNum(info.total)} h</span></div>`;
            abs.forEach(a => {
                detailHtml += `<div class="tt-detail-row abs" style="--tt-abs:${ttAbsColor(a.type)}">
                    <i class="fas ${ttAbsIcon(a.type)}"></i>
                    <span class="tt-detail-main"><b>${ttAbsLabel(a.type)}${ttAbsRange(a)}</b>${a.note ? `<u>${ttEsc(a.note)}</u>` : ''}</span>
                    <span class="tt-detail-h">${ttNum(a.hours)} h</span>
                </div>`;
            });
            logs.forEach(l => {
                const task = (appData.tasks || []).find(x => x.id === l.taskId);
                const stack = task ? (appData.projectStacks || []).find(st => st.id === task.projectStackId) : null;
                detailHtml += `<div class="tt-detail-row">
                    <span class="tt-detail-h">${ttNum(l.hours)} h</span>
                    <span class="tt-detail-main"><b>${ttEsc(task ? task.projectName : t('tt_deleted_task'))}</b>${l.note ? `<u>${ttEsc(l.note)}</u>` : (stack ? `<u>${ttEsc(stack.name)}</u>` : '')}</span>
                    <button class="tt-detail-del" onclick="deleteTimeLog('${l.id}')" title="${t('delete')}"><i class="fas fa-times"></i></button>
                </div>`;
            });
            detailHtml += `</div>`;
        });
        detailHtml += `</div>`;
        if (anyEntry) html += detailHtml;
        else html += `<div class="tt-detail"><p class="tt-detail-empty"><i class="fas fa-circle-info"></i> ${t('tt_detail_empty')}</p></div>`;
    }

    // Offene Tage – 1-Klick-Buchung
    html += `<div class="tt-open">
        <div class="tt-open-head">
            <h4><i class="fas fa-triangle-exclamation" style="color:${stats.openDays.length ? 'var(--danger)' : 'var(--success)'}"></i> ${t('tt_open_list')} (${stats.openDays.length})</h4>
            ${stats.openDays.length > 0 ? `<button class="secondary" style="font-size:12px; padding:5px 10px;" onclick="ttSelectOpenDays()"><i class="fas fa-object-group"></i> ${t('tt_select_all_open')}</button>` : ''}
        </div>`;
    if (stats.openDays.length === 0) {
        html += `<div class="tt-empty"><i class="fas fa-circle-check" style="color:var(--success)"></i> ${t('tt_all_complete')}</div>`;
    } else {
        stats.openDays.slice().reverse().forEach(info => {
            html += `<div class="tt-open-row">
                <div class="tt-open-date"><b>${ttFmtShort(info.iso)}</b><span class="tt-open-missing">${t('tt_missing')}: ${ttNum(info.missing)}h ${t('tt_of')} ${ttNum(info.target)}h</span></div>
                <div class="tt-open-actions">
                    <button class="tt-mini" style="--tt-abs:var(--primary-color)" onclick="ttBookTime('${info.iso}')" title="${t('tt_book_task')}"><i class="fas fa-stopwatch"></i> <span>${t('tt_book_task')}</span></button>
                    ${['vacation','sick','holiday','other'].map(k => `<button class="tt-mini" style="--tt-abs:${ABSENCE_TYPES[k].color}" onclick="ttQuickAbsence('${info.iso}','${k}')" title="${t(ABSENCE_TYPES[k].key)}"><i class="fas ${ABSENCE_TYPES[k].icon}"></i> <span>${t(ABSENCE_TYPES[k].key)}</span></button>`).join('')}
                </div>
            </div>`;
        });
    }
    html += `</div>`;

    // Abwesenheiten des Monats
    if (stats.absList.length > 0) {
        html += `<div class="tt-abslist"><h4><i class="fas fa-plane-departure"></i> ${t('tt_abs_in_month')} (${stats.absList.length})</h4><div class="tt-abschips">`;
        stats.absList.sort((a, b) => a.date.localeCompare(b.date)).forEach(a => {
            html += `<span class="tt-chip" style="--tt-abs:${ttAbsColor(a.type)}" title="${ttEsc(a.note)}">
                <i class="fas ${ttAbsIcon(a.type)}"></i> ${ttFmtShort(a.date)} · ${ttNum(a.hours)}h${ttAbsRange(a)} · ${ttAbsLabel(a.type)}
                <button onclick="ttDeleteAbsence('${a.id}')" title="${t('delete')}"><i class="fas fa-times"></i></button>
            </span>`;
        });
        html += `</div></div>`;
    }

    html += `</div>`;
    return html;
}

/* ============================================================
   ZEITRAUM-FILTER (gilt für Zeiterfassung UND Budget)
   ============================================================ */
const TT_RANGE_PRESETS = ['all', 'this_month', 'last_month', 'last_30', 'this_quarter', 'this_year', 'last_year'];

function ttSaveRange() { try { localStorage.setItem('proman_tt_range', JSON.stringify(ttRange)); } catch (e) {} }

/* Liefert { from, to } als ISO-Datum (inklusive) oder null für „offen". Presets werden immer neu berechnet. */
function ttRangeBounds() {
    const now = new Date(); const y = now.getFullYear(), m = now.getMonth();
    const r = (a, b) => ({ from: a ? ttIso(a) : null, to: b ? ttIso(b) : null });
    switch (ttRange.preset) {
        case 'this_month':   return r(new Date(y, m, 1), new Date(y, m + 1, 0));
        case 'last_month':   return r(new Date(y, m - 1, 1), new Date(y, m, 0));
        case 'last_30':      return r(new Date(y, m, now.getDate() - 29), now);
        case 'this_quarter': { const q = Math.floor(m / 3) * 3; return r(new Date(y, q, 1), new Date(y, q + 3, 0)); }
        case 'this_year':    return r(new Date(y, 0, 1), new Date(y, 11, 31));
        case 'last_year':    return r(new Date(y - 1, 0, 1), new Date(y - 1, 11, 31));
        case 'custom': {
            let from = ttRange.from || null, to = ttRange.to || null;
            if (from && to && from > to) { const x = from; from = to; to = x; }
            return { from, to };
        }
        default: return { from: null, to: null };
    }
}
function ttRangeActive() { const b = ttRangeBounds(); return !!(b.from || b.to); }
function ttInRange(iso) {
    const b = ttRangeBounds();
    if (!b.from && !b.to) return true;
    if (!iso) return false;
    const d = String(iso).slice(0, 10);
    if (b.from && d < b.from) return false;
    if (b.to && d > b.to) return false;
    return true;
}
function ttRangeLogs() { return (appData.timeLogs || []).filter(l => l && ttInRange(l.date) && acLogVisible(l)); }
function ttRangeLabel() {
    const b = ttRangeBounds();
    if (!b.from && !b.to) return t('tr_all_time');
    if (b.from && b.to) return b.from === b.to ? ttFmtDate(b.from) : `${ttFmtDate(b.from)} – ${ttFmtDate(b.to)}`;
    return b.from ? `${t('tr_since')} ${ttFmtDate(b.from)}` : `${t('tr_until')} ${ttFmtDate(b.to)}`;
}

/* Aufgabe bzw. Stack nachschlagen – auch wenn sie im Papierkorb liegen. */
function ttTaskOrDeleted(taskId) {
    const task = (appData.tasks || []).find(x => x.id === taskId);
    if (task) return { task, deleted: false };
    const del = (appData.deletedItems || []).find(x => x.type === 'task' && x.data && x.data.id === taskId);
    return del ? { task: del.data, deleted: true } : { task: null, deleted: true };
}
function ttStackOrDeleted(stackId) {
    if (!stackId) return null;
    const s = (appData.projectStacks || []).find(x => x.id === stackId);
    if (s) return s;
    const del = (appData.deletedItems || []).find(x => x.type === 'stack' && x.data && x.data.id === stackId);
    return del ? del.data : null;
}

/* Stunden/Kosten einer Aufgabe bzw. eines Stacks im gewählten Zeitraum.
   Ohne Filter gelten die bisherigen Gesamtwerte (inkl. Ist-Aufwand als Ersatz). */
function getTaskHoursInRange(task) {
    if (!task) return 0;
    if (!ttRangeActive()) return getTaskTrackedHours(task);
    return ttRangeLogs().filter(l => l.taskId === task.id).reduce((s, l) => s + (parseFloat(l.hours) || 0), 0);
}
function getTaskCostInRange(task) {
    if (!task) return 0;
    if (!ttRangeActive()) return getTaskConsumedBudget(task);
    const stack = task.projectStackId ? appData.projectStacks.find(s => s.id === task.projectStackId) : null;
    return getTaskHoursInRange(task) * getEffectiveHourlyRate(null, task, stack);
}
function getStackCostInRange(stack) {
    if (!stack) return 0;
    return appData.tasks.filter(x => x.projectStackId === stack.id && !bxTaskExcluded(x)).reduce((s, x) => s + getTaskCostInRange(x), 0);
}

function ttRerender() { if (currentView === 'time') renderTimeTracking(document.getElementById('mainContainer')); }
/* Auf schmalen Bildschirmen den aktiven Zeitraum-Chip in die sichtbare Zone der Leiste schieben */
function ttRevealActiveRangeChip() {
    const row = document.querySelector('.tt-range-chips');
    const act = row && row.querySelector('[aria-pressed="true"]');
    if (!row || !act || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = Math.max(0, act.offsetLeft - row.offsetLeft - (row.clientWidth - act.offsetWidth) / 2);
}
function ttSetRangePreset(p) {
    ttRange.preset = TT_RANGE_PRESETS.includes(p) ? p : 'all';
    const b = ttRangeBounds();
    ttRange.from = b.from || ''; ttRange.to = b.to || '';
    ttRgExpanded = false; ttSaveRange(); ttRerender();
}
function ttSetRangeDate(which, val) {
    /* Beim Tippen liefert der Browser Zwischenstände wie 0002-…; erst ein vollständiges Jahr übernehmen. */
    if (val && parseInt(val.slice(0, 4), 10) < 1900) return;
    ttRange[which === 'to' ? 'to' : 'from'] = val || '';
    ttRange.preset = (ttRange.from || ttRange.to) ? 'custom' : 'all';
    ttRgExpanded = false; ttSaveRange(); ttRerender();
}

function buildTimeRangeBarHtml() {
    const b = ttRangeBounds();
    const active = !!(b.from || b.to);
    const chips = TT_RANGE_PRESETS.map(p =>
        `<button type="button" class="secondary tt-range-chip" aria-pressed="${ttRange.preset === p}" onclick="ttSetRangePreset('${p}')">${t('tr_' + p)}</button>`
    ).join('');
    return `<div class="tt-range" role="group" aria-label="${t('tr_title')}">
        <div class="tt-range-label"><i class="fas fa-calendar-days"></i> ${t('tr_title')}</div>
        <div class="tt-range-chips">${chips}</div>
        <div class="tt-range-dates">
            <label><span>${t('tr_from')}</span><input type="date" value="${b.from || ''}" onchange="ttSetRangeDate('from', this.value)" aria-label="${t('tr_from')}"></label>
            <span class="tt-range-sep">–</span>
            <label><span>${t('tr_to')}</span><input type="date" value="${b.to || ''}" onchange="ttSetRangeDate('to', this.value)" aria-label="${t('tr_to')}"></label>
            ${active ? `<button type="button" class="secondary tt-range-reset" onclick="ttSetRangePreset('all')" title="${t('tr_reset')}"><i class="fas fa-xmark"></i> <span>${t('tr_reset')}</span></button>` : ''}
        </div>
    </div>`;
}

/* Liste „Nach Projekt-Stack und Aufgabe": zunächst nur die ersten Einträge, Rest per Knopf */
const TT_RG_LIMIT = 3;
let ttRgExpanded = false;
function ttRgMoreLabel(hidden) {
    return ttRgExpanded
        ? `<i class="fas fa-chevron-up"></i> ${t('tr_show_less')}`
        : `<i class="fas fa-chevron-down"></i> ${t('tr_show_all').replace('{n}', hidden + TT_RG_LIMIT)} <span>(+${hidden})</span>`;
}
function ttToggleRgList() {
    ttRgExpanded = !ttRgExpanded;
    const list = document.getElementById('ttRgList');
    const btn = document.getElementById('ttRgMore');
    if (list) list.classList.toggle('expanded', ttRgExpanded);
    if (btn) {
        btn.setAttribute('aria-expanded', String(ttRgExpanded));
        btn.innerHTML = ttRgMoreLabel(parseInt(btn.dataset.hidden, 10) || 0);
        /* Beim Einklappen den Knopf im Blick behalten, statt ans Listenende zu springen */
        if (!ttRgExpanded && list) list.scrollIntoView({ block: 'nearest' });
    }
}

/* Auswertung der Zeiterfassung für den gewählten Zeitraum: Summen + Aufschlüsselung nach Stack und Aufgabe */
function renderTimeRangeReport() {
    const logs = ttRangeLogs();
    const cur = getGlobalCurrency();
    const groups = {};
    const taskKeys = new Set(), stackKeys = new Set();
    let totalH = 0, totalC = 0, anyNoRate = false;

    logs.forEach(l => {
        const { task, deleted } = ttTaskOrDeleted(l.taskId);
        const stack = task ? ttStackOrDeleted(task.projectStackId) : null;
        const h = parseFloat(l.hours) || 0;
        const rate = task ? getEffectiveHourlyRate(null, task, stack) : 0;
        const c = h * rate;
        if (rate <= 0 && h > 0) anyNoRate = true;
        const gKey = stack ? stack.id : '_none';
        if (!groups[gKey]) groups[gKey] = { key: gKey, name: stack ? (stack.name || t('unnamed')) : t('standalone_tasks'), isStack: !!stack, hours: 0, cost: 0, tasks: {} };
        const g = groups[gKey];
        const tKey = l.taskId || '_unknown';
        if (!g.tasks[tKey]) g.tasks[tKey] = { id: l.taskId, name: task ? (task.projectName || t('unnamed')) : t('tt_deleted_task'), deleted, done: task ? isTaskDone(task) : false, hours: 0, cost: 0, count: 0, first: l.date, last: l.date };
        const tk = g.tasks[tKey];
        tk.hours += h; tk.cost += c; tk.count++;
        if (l.date < tk.first) tk.first = l.date;
        if (l.date > tk.last) tk.last = l.date;
        g.hours += h; g.cost += c;
        totalH += h; totalC += c;
        taskKeys.add(tKey); if (stack) stackKeys.add(stack.id);
    });

    let html = `<div class="tt-panel tt-report">
        <div class="tt-head">
            <h3 style="margin:0; display:flex; align-items:center; gap:8px;"><i class="fas fa-chart-pie" style="color:var(--primary-color)"></i> ${t('tr_report_title')}</h3>
            <span class="tt-report-range">${ttRangeLabel()}</span>
        </div>`;

    if (logs.length === 0) {
        html += `<div class="tt-empty" style="flex-direction:column; align-items:flex-start; gap:4px;">
            <span><i class="fas fa-circle-info"></i> ${t('tr_empty')}</span>
            <span style="font-size:12px;">${t('tr_empty_hint')}</span>
        </div></div>`;
        return html;
    }

    html += `<div class="tt-kpis">
        ${ttKpi(t('tr_hours'), ttNum(totalH) + ' h', `${logs.length} ${t('tr_bookings')}`, 'var(--primary-color)')}
        ${acCan('wage') ? ttKpi(t('tr_costs'), totalC > 0 ? ttNum(totalC) + ' ' + cur : '–', anyNoRate ? t('tr_partly_no_rate') : t('tr_costs_sub')) : ''}
        ${ttKpi(t('tr_tasks'), String(taskKeys.size), t('tr_tasks_sub'))}
        ${ttKpi(t('tr_stacks'), String(stackKeys.size), t('tr_stacks_sub'))}
    </div>`;

    const sorted = Object.values(groups).sort((a, b) => b.hours - a.hours);
    const hiddenCount = Math.max(0, sorted.length - TT_RG_LIMIT);
    html += `<h4 class="tt-rg-title">${t('tr_by_stack')} <span>(${sorted.length})</span></h4><div class="tt-rg-list${ttRgExpanded ? ' expanded' : ''}" id="ttRgList">`;
    sorted.forEach((g, i) => {
        const share = totalH > 0 ? Math.round(g.hours / totalH * 100) : 0;
        const tasks = Object.values(g.tasks).sort((a, b) => b.hours - a.hours);
        html += `<details class="tt-rg${i >= TT_RG_LIMIT ? ' tt-rg-extra' : ''}">
            <summary>
                <i class="fas ${g.isStack ? 'fa-folder' : 'fa-tasks'} tt-rg-icon"></i>
                <span class="tt-rg-name">${ttEsc(g.name)}<small>${tasks.length} ${tasks.length === 1 ? t('task') : t('tr_tasks')}</small></span>
                <span class="tt-rg-bar" aria-hidden="true"><span style="width:${Math.max(2, share)}%"></span></span>
                <span class="tt-rg-num"><b>${ttNum(g.hours)} h</b>${g.cost > 0 && acCan('wage') ? `<small>${ttNum(g.cost)} ${cur}</small>` : ''}</span>
                <span class="tt-rg-share">${share}%</span>
            </summary>
            <div class="tt-rg-rows">`;
        tasks.forEach(tk => {
            const openable = tk.id && !tk.deleted;
            const period = tk.first === tk.last ? ttFmtDate(tk.first) : `${ttFmtDate(tk.first)} – ${ttFmtDate(tk.last)}`;
            html += `<div class="tt-rg-row${tk.done ? ' done' : ''}">
                <span class="tt-rg-task">
                    ${openable ? `<button type="button" class="secondary tt-rg-link" onclick="openModal('${tk.id}')">${ttEsc(tk.name)}</button>` : `<span>${ttEsc(tk.name)}</span>`}
                    ${tk.deleted ? `<span class="badge" style="background:var(--danger); color:#fff; font-size:10px; padding:1px 6px;">${t('tr_deleted')}</span>` : ''}
                    <small>${tk.count} ${tk.count === 1 ? t('tr_booking') : t('tr_bookings')} · ${period}</small>
                </span>
                <span class="tt-rg-num"><b>${ttNum(tk.hours)} h</b>${tk.cost > 0 && acCan('wage') ? `<small>${ttNum(tk.cost)} ${cur}</small>` : ''}</span>
            </div>`;
        });
        html += `</div></details>`;
    });
    html += `</div>`;
    if (hiddenCount > 0) {
        html += `<button type="button" class="secondary tt-rg-more" id="ttRgMore" aria-controls="ttRgList" aria-expanded="${ttRgExpanded}" data-hidden="${hiddenCount}" onclick="ttToggleRgList()">${ttRgMoreLabel(hiddenCount)}</button>`;
    }
    html += `</div>`;
    return html;
}

function switchTimeSubView(view) {
    timeSubView = view;
    if (currentView === 'time') renderTimeTracking(document.getElementById('mainContainer'));
    try { if (window.Shell) window.Shell.sync(); } catch (e) {}
}

/* Positioniert den gelben Magneten der lokalen Linsenschiene (Zeit-Unteransichten) */
function positionTimeLensMagnet() {
    const rail = document.getElementById('ttLensrail');
    if (!rail) return;
    const act = rail.querySelector('.wk-lens[aria-selected="true"]');
    const mag = document.getElementById('ttMagnet');
    if (!act || !mag) return;
    mag.style.width = act.offsetWidth + 'px';
    mag.style.transform = 'translateX(' + (act.offsetLeft - 5) + 'px)';
}

/* Linsenschiene (wk-lensrail) für die Unteransichten von „Zeit" */
function buildTimeSubTabsHtml() {
    const lenses = [
        { v: 'tracking', l: t('view_time'), i: 'fa-stopwatch' },
        { v: 'budgets',  l: t('time_budgets_tab'), i: 'fa-coins' }
    ].filter(l => l.v !== 'budgets' || (uiAtLeast('pro') && acBudgetViewAllowed()))
     .filter(l => l.v !== 'tracking' || acViewAllowed('time') && (!acEnabled() || acIsAdmin() || !acMe().views || acMe().views.includes('time')));
    if (lenses.length < 2) return '';
    return `<div class="wk-lensrail" id="ttLensrail" style="margin:0 0 20px;">
        <span class="wk-magnet" id="ttMagnet"></span>
        ${lenses.map(l => `<button class="wk-lens" role="tab" data-ttlens="${l.v}" aria-selected="${timeSubView === l.v}" onclick="switchTimeSubView('${l.v}')"><i class="fas ${l.i}"></i>${l.l}</button>`).join('')}
    </div>`;
}

function renderTimeTracking(c) {
    if (timeSubView === 'budgets' && (!uiAtLeast('pro') || !acBudgetViewAllowed())) timeSubView = 'tracking';
    /* nur Budget freigegeben, Zeiterfassung nicht → direkt Budget */
    if (timeSubView === 'tracking' && acEnabled() && !acIsAdmin() && acMe().views && !acMe().views.includes('time') && acBudgetViewAllowed() && uiAtLeast('pro')) timeSubView = 'budgets';
    const subTabsHtml = buildTimeSubTabsHtml();

    if (timeSubView === 'budgets') {
        c.innerHTML = subTabsHtml + buildTimeRangeBarHtml() + `<div id="tt_budgets_container"></div>`;
        renderBudgetsOverview(document.getElementById('tt_budgets_container'));
        requestAnimationFrame(() => { positionTimeLensMagnet(); ttRevealActiveRangeChip(); });
        return;
    }

    let taskOpts = `<option value="">-- ${t('select_task')} --</option>`; 
    appData.tasks.filter(t_obj => !isTaskDone(t_obj)).forEach(t_obj => { taskOpts += `<option value="${t_obj.id}">${t_obj.isPaused ? '⏸ ' : ''}${t_obj.projectName}</option>`; });
    
    const today = new Date().toISOString().split('T')[0]; 
    
    const getTaskOrDeleted = (taskId) => {
        let task = appData.tasks.find(x => x.id === taskId);
        if (task) return { task, deleted: false };
        let delItem = appData.deletedItems.find(x => x.type === 'task' && x.data.id === taskId);
        if (delItem) return { task: delItem.data, deleted: true };
        return { task: null, deleted: true };
    };

    const sortedLogs = ttRangeLogs().sort((a,b) => new Date(b.date) - new Date(a.date));
    const sortedLogsTotal = sortedLogs.reduce((sum, l) => sum + (parseFloat(l.hours) || 0), 0);

    /* Medium: Teil „Auswertung" ausgeblendet – nur Pro zeigt die Zeitraum-Auswertung */
    let html = subTabsHtml + buildTimeRangeBarHtml() + (uiAtLeast('pro') ? renderTimeRangeReport() : '') + `
    <div id="tt_account_panel">${renderTimeAccount()}</div>
    <div style="display:flex; gap:20px; flex-wrap:wrap; align-items:flex-start;">
        <div style="flex:1; min-width:300px; display:flex; flex-direction:column; gap:20px;">
            <div style="background:var(--surface-color); padding:20px; border-radius:var(--radius); border:1px solid var(--border-color); border-radius:var(--radius);">
                <h3 style="margin-bottom:15px; color:var(--text-main);"><i class="fas fa-stopwatch" style="color:var(--primary-color)"></i> ${_t('live_timer')}</h3>
                <div style="display:flex; gap:10px; margin-bottom:15px;"><select id="new_timer_task" style="flex:1">${taskOpts}</select><button onclick="addTimer()"><i class="fas fa-plus"></i></button></div>
                <div id="timers_container" style="display:flex; flex-direction:column; gap:10px;">`;
    for(let id in activeTimers) {
        const timer = activeTimers[id]; 
        const { task } = getTaskOrDeleted(id);
        const taskName = task ? task.projectName : 'Unbekannt';
        const isPaused = task && task.isPaused && !isTaskDone(task); const pausedIcon = isPaused ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;" title="' + _t('paused') + '"></i>' : '';
        let ms = timer.accum; if(timer.running) ms += Date.now() - timer.start; let s = Math.floor(ms / 1000); let m = Math.floor(s / 60); let h = Math.floor(m / 60);
        let timeStr = [h, m%60, s%60].map(v => v.toString().padStart(2, '0')).join(':');
        let playBtn = timer.running ? 'color:var(--primary-color)' : ''; let pauseBtn = !timer.running && timer.accum > 0 ? 'color:var(--primary-color)' : '';
        html += `<div style="display:flex; align-items:center; gap: 10px; background: var(--bg-color); padding: 10px; border-radius: var(--radius); border:1px solid var(--border-color); flex-wrap:wrap;">
            <div style="flex:1; min-width:100%; font-weight:bold; font-size:14px; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; margin-bottom:5px;" title="${taskName}">${pausedIcon}${taskName}</div>
            <input type="text" id="timer_note_${id}" value="${timer.note}" placeholder="${_t('timer_note_ph')}" style="flex:1; min-width:100px; margin:0; padding:6px; font-size:12px;" onchange="updateTimerNote('${id}', this.value)">
            <div id="timer_display_${id}" style="font-size: 18px; font-family: monospace; font-weight: bold; width: 85px; text-align:center;">${timeStr}</div>
            <div style="display:flex; gap:5px;">
                <button class="secondary icon-btn" style="font-size:14px; width:44px; height:44px; ${playBtn}" onclick="startTimer('${id}')"><i class="fas fa-play"></i></button>
                <button class="secondary icon-btn" style="font-size:14px; width:44px; height:44px; ${pauseBtn}" onclick="pauseTimer('${id}')"><i class="fas fa-pause"></i></button>
                <button class="secondary icon-btn" style="font-size:14px; width:44px; height:44px; color:var(--danger); border-color:var(--danger);" onclick="stopTimer('${id}')" title="${_t('stop')}"><i class="fas fa-stop"></i></button>
            </div>
        </div>`;
    }
    if(Object.keys(activeTimers).length === 0) html += `<div style="font-size:12px; color:var(--text-muted)">${_t('no_active_timers')}</div>`;
    html += `   </div><p style="font-size:11px; color:var(--text-muted); margin-top:15px;">${t('timer_hint')}</p></div>
            <div id="tt_manual_box" style="background:var(--surface-color); padding:20px; border-radius:var(--radius); border:1px solid var(--border-color);">
                <h3 style="margin-bottom:15px;">${t('time_manual')}</h3>
                <label>${t('task')}</label><select id="tt_task">${taskOpts}</select>
                <div class="onb-row2"><label>${t('date')}<input type="date" id="tt_date" value="${today}"></label><label>${t('hours')}<input type="number" id="tt_hours" step="0.25" min="0.25" value="0.25"></label></div>
                <label>${t('note_opt')}</label><input type="text" id="tt_note" placeholder="${t('what_done')}">
                <button style="margin-top:15px; width:100%; justify-content:center;" onclick="addManualTimeLog()"><i class="fas fa-save"></i> ${t('log_time')}</button>
            </div>
        </div>
        <div style="background:var(--surface-color); padding:20px; border-radius:var(--radius); border:1px solid var(--border-color); flex:2; min-width:300px; max-height:calc(100vh - 120px); overflow-y:auto;">
            <h3 style="margin-bottom:4px;">${t('booking_history')} <span style="font-weight:normal; color:var(--text-muted); font-size:13px;">(${sortedLogs.length})</span></h3>
            <div style="font-size:12px; color:var(--text-muted); margin-bottom:12px;"><i class="fas fa-calendar-days"></i> ${ttRangeLabel()} · ${t('tr_total')}: <b style="color:var(--text-main);">${ttNum(sortedLogsTotal)} h</b></div>
            <div style="overflow-x:auto;"><table class="data-table tt-log-table"><thead><tr><th class="tt-log-date">${t('date')}</th><th>${t('task')}</th><th>${t('duration')}</th><th>${_t('x_note')}</th><th width="80"></th></tr></thead><tbody>`;
    if(sortedLogs.length === 0) html += `<tr><td colspan="5">${ttRangeActive() ? t('tr_empty') : _t('tt_no_entries')}</td></tr>`;
    const _yaH = yaBuckets();
    sortedLogs.forEach((log) => {
        const _yaStart = html.length, _yaY = yaLogPastYear(log);
        const { task, deleted } = getTaskOrDeleted(log.taskId);
        const isPaused = task && task.isPaused && !isTaskDone(task); 
        const pausedIcon = isPaused && !deleted ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;" title="' + _t('paused') + '"></i>' : '';
        const taskName = task ? task.projectName : 'Unbekannt';
        const deletedPill = deleted ? `<span class="badge" style="background:var(--danger); color:white; font-size:10px; margin-left:8px; padding: 2px 6px;">${_t('tr_deleted')}</span>` : '';
        
        /* Klick auf den Eintrag öffnet die zugehörige Aufgabe (bzw. den Stack) */
        const _stk = !task ? (appData.projectStacks || []).find(s => s.id === log.taskId) : null;
        const openFn = (task && !deleted) ? `openModal('${task.id}')` : (_stk ? `openStackModal('${_stk.id}')` : '');
        const rowName = _stk ? _stk.name : taskName;
        html += `<tr${openFn ? ` class="tt-log-row" tabindex="0" role="button" title="${_t('tt_log_open')}" onclick="${openFn}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();${openFn}}"` : ''}><td class="tt-log-date" data-label="${_t('dl_datum')}">${log.date}</td><td data-label="${_t('dl_aufgabe')}"><b>${pausedIcon}${_stk ? '<i class="fas fa-layer-group" style="color:var(--text-muted); margin-right:5px;"></i>' + rowName : taskName}${_stk ? '' : deletedPill}</b></td><td data-label="${_t('dl_dauer')}"><span class="badge" style="background:rgba(0,0,0,0.05); color:var(--text-main); font-size:12px;">${parseFloat(log.hours).toFixed(2)}h</span></td><td data-label="${_t('dl_notiz')}">${log.note || '-'}</td><td style="flex-direction:row;"><button class="secondary icon-btn" onclick="event.stopPropagation(); openEditTimeLog('${log.id}')"><i class="fas fa-pen"></i></button> <button class="secondary icon-btn" style="color:var(--danger);" onclick="event.stopPropagation(); deleteTimeLog('${log.id}')"><i class="fas fa-trash"></i></button></td></tr>`;
        if (_yaY) { _yaH.add(_yaY, html.slice(_yaStart), 1, parseFloat(log.hours) || 0); html = html.slice(0, _yaStart); }
    });
    html += `</tbody>`;
    _yaH.years().forEach(y => { const b = _yaH.get(y); html += yaTbodyHtml('hist', y, _tf(b.n === 1 ? 'ya_logs_one' : 'ya_logs_n', { n: b.n, h: ttNum(b.hours) }), 5, b.html); });
    html += `</table></div></div></div>`;
    c.innerHTML = html; updateTimerDisplays(); requestAnimationFrame(() => { positionTimeLensMagnet(); ttRevealActiveRangeChip(); });
}

function addManualTimeLog() {
    const taskId = document.getElementById('tt_task').value; const hours = parseFloat(document.getElementById('tt_hours').value); const date = document.getElementById('tt_date').value; const note = document.getElementById('tt_note').value.trim();
    if(!taskId || !hours || !date) return showToast(_t('tt_need_fields'), 'error');
    
    appData.timeLogs.push({ id: generateId(), taskId, hours, date, note, ts: Date.now(), userId: appData.settings.currentUserId || null });
    { const _tk = appData.tasks.find(x => x.id === taskId); logActivity('fa-stopwatch', t('act_time_booked').replace('{h}', ttNum(hours)).replace('{n}', _tk ? _tk.projectName : '')); }
    const task = appData.tasks.find(t_obj => t_obj.id === taskId);
    if(task) { 
        task.spentTime = (parseFloat(task.spentTime || 0) + hours).toFixed(2); 
        const logText = _tf('log_entry', { d: date, h: hours, n: note }).trim(); 
        task.notes = task.notes ? task.notes + '\n' + logText : logText; 
    }
    saveToLocal(true); showToast(t('toast_saved'));
    
    if (currentView === 'time') {
        renderTimeTracking(document.getElementById('mainContainer'));
    }
}

function openEditTimeLog(id) {
    const log = appData.timeLogs.find(l => l.id === id); if(!log) return;
    document.getElementById('et_id').value = log.id; 
    let taskOpts = `<option value="">-- ${t('select_task')} --</option>`; 
    appData.tasks.filter(t_obj => !isTaskDone(t_obj) || t_obj.id === log.taskId).forEach(t_obj => { taskOpts += `<option value="${t_obj.id}">${t_obj.projectName}</option>`; });
    document.getElementById('et_task').innerHTML = taskOpts; document.getElementById('et_task').value = log.taskId || ''; document.getElementById('et_date').value = log.date; document.getElementById('et_hours').value = log.hours; document.getElementById('et_note').value = log.note || ''; document.getElementById('editTimeModal').classList.add('active');
}

function closeEditTimeModal() { document.getElementById('editTimeModal').classList.remove('active'); }

function saveEditedTimeLog() {
    const id = document.getElementById('et_id').value; const log = appData.timeLogs.find(l => l.id === id); if(!log) return;
    const oldTaskId = log.taskId; const oldHours = log.hours; const newTaskId = document.getElementById('et_task').value; const newHours = parseFloat(document.getElementById('et_hours').value) || 0; const newDate = document.getElementById('et_date').value; const newNote = document.getElementById('et_note').value;
    if (oldTaskId) { const oldTask = appData.tasks.find(t_obj => t_obj.id === oldTaskId); if (oldTask) oldTask.spentTime = Math.max(0, (parseFloat(oldTask.spentTime || 0) - oldHours)).toFixed(2); }
    if (newTaskId) { const newTask = appData.tasks.find(t_obj => t_obj.id === newTaskId); if (newTask) newTask.spentTime = (parseFloat(newTask.spentTime || 0) + newHours).toFixed(2); }
    log.taskId = newTaskId; log.hours = newHours; log.date = newDate; log.note = newNote;
    saveToLocal(true); closeEditTimeModal(); showToast(t('toast_saved'));
    
    if (currentView === 'time') {
        renderTimeTracking(document.getElementById('mainContainer'));
    }
}

function deleteTimeLog(id) {
    if(!confirm(t('delete') + '? ' + _t('tt_confirm_delete_log'))) return;
    const log = appData.timeLogs.find(l => l.id === id);
    if(log && log.taskId) { const t_obj = appData.tasks.find(x => x.id === log.taskId); if(t_obj) t_obj.spentTime = Math.max(0, parseFloat(t_obj.spentTime || 0) - log.hours).toFixed(2); }
    appData.timeLogs = appData.timeLogs.filter(l => l.id !== id); saveToLocal(true); showToast(t('toast_deleted'));
    
    if (currentView === 'time') {
        renderTimeTracking(document.getElementById('mainContainer'));
    }
}
