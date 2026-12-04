/* ProMan · Hub (Heute) */

function renderToday(c) {
    const todayIso = ttTodayIso();
    const info = ttDayInfo(todayIso);

    /* Fällige Elemente aller Typen einsammeln: Aufgaben, Stacks, Meilensteine, Checkpunkte */
    const dueItems = [];
    /* Filter „Pausierte ausblenden": pausierte Aufgaben (auch in einem pausierten Stack) und Stacks
       samt ihren Checklistenpunkten bzw. Milestones erscheinen nicht als Kachel */
    const _hidePaused = !!appData.settings.globalHidePaused;
    const _pausedStackIds = new Set((appData.projectStacks || []).filter(s => s.status === 'paused').map(s => s.id));
    appData.tasks.forEach(t => {
        if (_hidePaused && !isTaskDone(t) && (t.isPaused || (t.projectStackId && _pausedStackIds.has(t.projectStackId)))) return;
        if (!isTaskDone(t)) { if (t.dueDate) dueItems.push({ kind: 'task', obj: t, dueDate: t.dueDate }); }
        (t.checklist || []).forEach(ci => {
            if (ci.dueDate && !ci.done) dueItems.push({ kind: 'checkpoint', obj: ci, parent: t, dueDate: ci.dueDate });
        });
    });
    appData.projectStacks.forEach(s => {
        if (_hidePaused && s.status === 'paused') return;
        if (s.status !== 'completed') { if (s.dueDate) dueItems.push({ kind: 'stack', obj: s, dueDate: s.dueDate }); }
        (s.checklist || []).forEach(ms => {
            if (ms.dueDate && !ms.done) dueItems.push({ kind: 'milestone', obj: ms, parent: s, dueDate: ms.dueDate });
        });
    });
    /* Geplante Abwesenheiten (Urlaub, Krank, Feiertag, Kompensation) als eigene Einträge */
    (appData.absences || []).forEach(a => {
        if (a.date) dueItems.push({ kind: 'absence', obj: a, dueDate: a.date });
    });
    const _dateOf = (it) => (it.dueDate || '').split('T')[0];

    const overdue = dueItems.filter(it => it.kind !== 'absence' && _dateOf(it) < todayIso)
                       .sort((a,b) => _dateOf(a).localeCompare(_dateOf(b)));
    const dueToday = dueItems.filter(it => it.kind !== 'absence' && _dateOf(it) === todayIso);
    /* Wochengrenzen für „Diese Woche" / „Nächste Woche" */
    const _todayD = ttParse(todayIso); const _dowT = (_todayD.getDay() + 6) % 7; /* Mo=0 */
    const endThisWeekIso = ttShiftIso(todayIso, 6 - _dowT);       /* bis Sonntag dieser Woche */
    const endNextWeekIso = ttShiftIso(endThisWeekIso, 7);        /* Sonntag nächster Woche */
    const soon = dueItems.filter(it => _dateOf(it) > todayIso && _dateOf(it) <= endThisWeekIso)
                    .sort((a,b) => _dateOf(a).localeCompare(_dateOf(b)));
    const nextWeek = dueItems.filter(it => _dateOf(it) > endThisWeekIso && _dateOf(it) <= endNextWeekIso)
                    .sort((a,b) => _dateOf(a).localeCompare(_dateOf(b)));
    const later = dueItems.filter(it => _dateOf(it) > endNextWeekIso)
                    .sort((a,b) => _dateOf(a).localeCompare(_dateOf(b)));

    const running = (typeof activeTimers === 'object' && activeTimers)
        ? Object.keys(activeTimers).map(id => appData.tasks.find(t => t.id === id)).filter(Boolean) : [];

    /* offene Buchungstage der letzten zwei Wochen */
    const openDays = [];
    for (let i = 14; i >= 1; i--) {
        const iso = ttShiftIso(todayIso, -i);
        const d = ttDayInfo(iso);
        if (d.status === 'missing' || d.status === 'partial') openDays.push(d);
    }

    const greeting = (() => {
        const h = new Date().getHours();
        if (h < 11) return t('today_morning');
        if (h < 17) return t('today_day');
        return t('today_evening');
    })();
    const userName = (() => {
        const u = (appData.users || []).find(u => u.id === appData.settings.currentUserId);
        return u ? u.name.split(' ')[0] : '';
    })();

    /* Kennzahlen für die grafische Übersicht */
    /* Ring „Wochenfortschritt": alle noch offenen Aufgaben + die in dieser Woche erledigten.
       Früher erledigte Aufgaben zählen nicht mehr mit, sonst wächst der Wert mit der Zeit gegen 100 %.
       Pausierte Aufgaben (selbst pausiert oder in einem pausierten Stack) zählen ebenfalls nicht mit. */
    const _pausedStacks = new Set((appData.projectStacks || []).filter(s => s.status === 'paused').map(s => s.id));
    const _wpPaused = (t) => !!t.isPaused || (t.projectStackId && _pausedStacks.has(t.projectStackId));
    const openAll = appData.tasks.filter(t => !isTaskDone(t) && !_wpPaused(t)).length;
    const _now = new Date(); const _dow = (_now.getDay() + 6) % 7;
    const weekStartIso = ttShiftIso(todayIso, -_dow);
    let doneThisWeek = 0;
    const weekStartMs = ttParse(weekStartIso).getTime();
    appData.tasks.forEach(t => { if (isTaskDone(t) && t.completedAt && t.completedAt >= weekStartMs) doneThisWeek++; });
    const weekLoad = openAll + doneThisWeek;
    const donePct = weekLoad ? Math.round(doneThisWeek / weekLoad * 100) : 0;
    let weekSoll = 0, weekIst = 0;
    for (let i = 0; i <= 6; i++) { const iso = ttShiftIso(weekStartIso, i); const di = ttDayInfo(iso); weekSoll += di.target; weekIst += di.total; }
    const weekPct = weekSoll ? Math.min(100, Math.round(weekIst / weekSoll * 100)) : 0;
    const openCount = overdue.length + dueToday.length + soon.length;
    /* Termin-Risiko (wie Widget „Termin-Risiko"): Im Plan / Knapp / Gefährdet / Überfällig */
    let _risk = { cats: { ok: [], tight: [], risk: [], overdue: [], noest: [] }, map: {} };
    try { const _rc = fcRiskCtx(); _risk = { cats: _rc.cats, map: _rc.task }; } catch (e) {}

    /* Bisher vergangene Arbeitszeit heute: vom Arbeitsbeginn bis jetzt, gedeckelt auf das Tagessoll. */
    const _target = info.target || ttTargetHours();
    /* vergangene Arbeitszeit seit Arbeitsbeginn – die Pause zählt nicht mit */
    let _elapsed = 0;
    const _nowMins = _now.getHours() * 60 + _now.getMinutes();
    if (info.target > 0) _elapsed = Math.min(_target, wtWorkedMinutesUntil(_nowMins) / 60);
    /* Schiene = gesamte Arbeitszeitspanne (z. B. 07:30–16:30 = 9 h), unabhängig von der Pause.
       Die Pause liegt als schraffierte Spanne an ihrer Uhrzeit im Balken. Gebuchte Zeit füllt die
       Arbeitszeit von links und überspringt dabei die Pause; „vergangen" ist die Uhrzeit seit Arbeitsbeginn. */
    const _ws = wtHM(getWorkDayStart()), _we = wtHM(getWorkDayEnd());
    const _spanOk = !isNaN(_ws) && !isNaN(_we) && _we > _ws;
    const _span = _spanOk ? (_we - _ws) : _target * 60;              /* Minuten */
    const _bw = _spanOk ? wtBreakWindow() : null;
    const _brk = _bw ? { s: Math.max(_ws, _bw.s), e: Math.min(_we, _bw.e) } : null;
    const _hasBrk = !!(_brk && _brk.e > _brk.s);
    const _pct = (m) => _span ? Math.max(0, Math.min(100, m / _span * 100)) : 0;
    /* gebuchte Minuten → Position auf der Uhr (Pause wird übersprungen) */
    const _clockPosOfWork = (min) => {
        if (!_hasBrk) return min;
        const before = _brk.s - _ws;
        return min <= before ? min : min + (_brk.e - _brk.s);
    };
    const _booked = info.total || 0;
    const _openToTarget = Math.max(0, _target - _booked);   /* noch offen bis zum Tagessoll */
    const _elapsedClock = _spanOk ? Math.max(0, Math.min(_span, _nowMins - _ws)) : _elapsed * 60;
    const _elapsedPct = info.target > 0 ? _pct(_elapsedClock) : 0;
    const _bookedPct = _pct(_clockPosOfWork(_booked * 60));
    const _inBreak = _hasBrk && _nowMins >= _brk.s && _nowMins < _brk.e;
    const _brkTitle = _hasBrk ? _tf('wt_break_mark', { a: wtMinToHM(_brk.s), b: wtMinToHM(_brk.e) }) : '';
    const _breakSpan = _hasBrk ? `<b class="wk-break-span${_inBreak ? ' is-now' : ''}" style="left:${_pct(_brk.s - _ws)}%; width:${_pct(_brk.e - _brk.s)}%" title="${_brkTitle}"></b>` : '';
    /* Markierung «Soll bis jetzt»: wie weit die heutige Soll-Arbeitszeit fortgeschritten ist */
    const _showNow = info.target > 0 && _spanOk && _nowMins > _ws && _nowMins < _we;
    const _ahead = _booked + 0.01 >= _elapsed;
    const _nowTitle = _tf('hub_now_mark', { h: ttNum(_elapsed), t: wtMinToHM(_nowMins) });
    const _brkMidPct = _hasBrk ? Math.max(22, Math.min(78, _pct((_brk.s + _brk.e) / 2 - _ws))) : -100;
    const _nowLbl = _showNow && _elapsedPct >= 8 && _elapsedPct <= 92;   /* Überlappung wird nach dem Rendern geprüft */
    const _nowMark = _showNow ? `<b class="wk-now-mark${_ahead ? ' is-ahead' : ''}" style="left:${_elapsedPct}%" title="${_nowTitle}" aria-label="${_nowTitle}"></b>` : '';
    const _trackScale = _spanOk ? `<div class="wk-track-scale"><span>${wtMinToHM(_ws)}</span>${_hasBrk ? `<span class="wk-track-scale-brk${_inBreak ? ' is-now' : ''}" style="left:${Math.max(22, Math.min(78, _pct((_brk.s + _brk.e) / 2 - _ws)))}%"><i class="fas fa-mug-hot"></i> ${wtMinToHM(_brk.s)}–${wtMinToHM(_brk.e)}</span>` : ''}${_nowLbl ? `<span class="wk-track-scale-now${_ahead ? ' is-ahead' : ''}" style="left:${_elapsedPct}%">${_tf('hub_now_short', { h: ttNum(_elapsed) })}</span>` : ''}<span>${wtMinToHM(_we)} · ${ttNum(_span / 60)} h</span></div>` : '';

    let html = `<div class="wk-today">`;

    /* Held: gebuchte Zeit als physische Schiene — volle Breite */
    /* Medium/Basic: Held ohne Kennzahlen-Ringe (wk-hero-stats) und Aktivitäts-Ticker, Hub ohne Widgets */
    const hubPro = uiAtLeast('pro');
    const ring = (p, label, sub, cls) => `<div class="wk-stat"><div class="wk-stat-ring ${cls||''}" style="--p:${p}"><span>${p}<u>%</u></span></div><div class="wk-stat-txt"><b>${label}</b><u>${sub}</u></div></div>`;
    html += `<section class="wk-hero compact${hubPro ? '' : ' wk-hero-lean'}">
        <div class="wk-hero-left">
            <span class="wk-hero-eyebrow">${greeting}${userName ? ', ' + escapeHtml(userName) : ''} · ${ttFmtFull(todayIso)}</span>
            <div class="wk-hero-num">${ttNum(info.total)}<small>${t('today_of')} ${ttNum(info.target || 0)} h</small></div>
            <div class="wk-hero-trackwrap">
            <div class="wk-hero-track" title="${_tf('hub_track_title', { a: ttNum(_booked), b: ttNum(_elapsed), c: ttNum(_target) })}${_hasBrk ? ' · ' + _brkTitle : ''}">
                <span class="wk-elapsed" style="width:${_elapsedPct}%"></span>
                <i class="wk-booked" style="width:${_bookedPct}%"></i>
                ${_breakSpan}
                <span class="wk-track-label">${_tf('hub_open_of', { a: ttNum(_openToTarget), b: ttNum(_target) })}</span>
            </div>
            ${_nowMark}
            ${_trackScale}
            </div>
            <p class="wk-hero-note">${info.missing > 0.01
                ? t('today_missing_pre') + ' ' + ttNum(info.missing) + ' ' + t('today_missing_post').replace('{n}', overdue.length + dueToday.length)
                : t('today_complete').replace('{n}', overdue.length + dueToday.length)}</p>
            <div class="wk-hero-acts">
                <button class="wk-hero-cta" onclick="goToTimeTracking()"><i class="fas fa-clock"></i> ${t('today_book_time')}</button>
            </div>
        </div>
        ${hubPro ? `<div class="wk-hero-stats">
            ${ring(weekPct, t('today_week_quota'), ttNum(weekIst) + ' / ' + ttNum(weekSoll) + ' h', weekPct>=100?'ok':'')}
            ${ring(donePct, t('today_week_progress'), _tf('today_week_progress_sub', { d: doneThisWeek, o: openAll }), 'accent')}
            <div class="wk-stat wide"><div class="wk-stat-nums wk-risk-nums">
                ${[['ok', 'hw_fc_r_ok'], ['tight', 'hw_fc_r_tight'], ['risk', 'hw_fc_r_risk'], ['overdue', 'wf_f_overdue'], ['noest', 'hw_fc_r_noest']].map(([k, lk]) =>
                    `<button type="button" class="secondary r-${k}" onclick="fcRiskOpen('${k}')" title="${t('rk_show')}: ${t(lk)}"><b>${_risk.cats[k].length}</b><u>${t(lk)}</u></button>`).join('')}
            </div></div>
        </div>
        <div class="wk-hero-ticker">
            <div class="wk-ticker-head"><i class="fas fa-wave-square"></i> ${t('today_activity')}</div>
            ${(appData.activityLog && appData.activityLog.length)
                ? `<ul class="wk-ticker-list">${appData.activityLog.slice(0, 6).map(a =>
                    `<li><span class="wk-ticker-ic"><i class="fas ${a.icon || 'fa-circle'}"></i></span><span class="wk-ticker-txt">${escapeHtml(a.text)}</span><time>${ttRelTime(a.ts)}</time></li>`
                  ).join('')}</ul>`
                : `<div class="wk-ticker-empty">${t('today_no_activity')}</div>`}
        </div>` : ''}
    </section>`;

    /* ── Schmale Leiste direkt unter dem Held: laufende Timer + nicht gebuchte Tage.
       Früher eine eigene rechte Spalte – die nahm der Aufgabenliste viel Breite weg. ── */
    let sideHtml = `<div class="wk-today-side wk-side-strip">`;
    if (running.length) {
        sideHtml += `<div class="wk-ss-group wk-ss-run">
            <span class="wk-ss-h"><i class="fas fa-stopwatch"></i>${t('today_running')}<span class="wk-count">${running.length}</span></span>
            <div class="wk-ss-items">${running.map(tk => `<button class="secondary wk-run-card wk-ss-run-card" onclick="goToTimeTracking()" title="${escapeHtml(tk.projectName)}">
                <span class="wk-run-dot"></span><span class="wk-run-name">${escapeHtml(tk.projectName)}</span></button>`).join('')}</div>
        </div>`;
    }
    sideHtml += `<div class="wk-ss-group wk-ss-open">
        <span class="wk-ss-h"><i class="fas fa-calendar-xmark"></i>${t('today_unbooked')}<span class="wk-count">${openDays.length}</span></span>`;
    if (openDays.length) {
        sideHtml += `<div class="wk-ss-items">` + openDays.slice(-5).reverse().map(d => {
            const miss = `${t('tt_missing')}: ${ttNum(d.missing)} h ${t('tt_of')} ${ttNum(d.target)} h`;
            return `<div class="wk-quickrow wk-ss-day">
                <span class="wk-qd wk-qd-link" role="button" tabindex="0" title="${ttFmtFull(d.iso)} · ${miss} – ${t('tt_hub_open_day')}" onclick="ttHubOpenDay('${d.iso}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();ttHubOpenDay('${d.iso}')}">${ttFmtShort(d.iso)}<u>−${ttNum(d.missing)} h</u></span>
                <span class="wk-qacts">
                    <button class="secondary wk-chip v" onclick="ttHeuteAbs('${d.iso}','vacation')" title="${t('abs_vacation')}" aria-label="${t('abs_vacation')}"><i class="fas fa-umbrella-beach"></i></button>
                    <button class="secondary wk-chip k" onclick="ttHeuteAbs('${d.iso}','sick')" title="${t('abs_sick')}" aria-label="${t('abs_sick')}"><i class="fas fa-notes-medical"></i></button>
                    <button class="secondary wk-chip t" onclick="ttHeuteBook('${d.iso}')" title="${t('tt_book_task')}" aria-label="${t('tt_book_task')}"><i class="fas fa-clock"></i></button>
                </span>
            </div>`; }).join('') + `</div>`;
    } else {
        sideHtml += `<span class="wk-ss-ok"><i class="fas fa-check-circle"></i>${t('today_all_booked')}</span>`;
    }
    sideHtml += `<button class="wk-linkbtn wk-ss-link" onclick="goToTimeTracking()">${t('view_time')}</button></div>`;
    sideHtml += `</div>`; /* /wk-today-side */
    html += sideHtml;

    /* Individuell konfigurierbare Widgets (siehe HUB-WIDGETS) */
    if (hubPro) html += hwRenderSection();

    /* Aufgaben über die volle Breite (Timer + offene Tage stehen oben in der Leiste) */
    html += `<div class="wk-today-grid">`;

    /* ── Hauptspalte ── */
    html += `<div class="wk-today-main">`;

    const urgent = overdue.concat(dueToday);
    html += `<div class="wk-strip-h"><b>${t('today_urgent')}</b><span class="wk-count">${urgent.length}</span><span class="wk-rule"></span>
        <button class="wk-linkbtn" onclick="switchView('kanban')">${t('today_all_tasks')}</button></div>`;
    if (urgent.length) {
        html += `<div class="wk-today-list" id="wkTodayUrgent"></div>`;
    } else {
        html += `<div class="wk-empty"><i class="fas fa-check-circle"></i><b>${t('today_none_urgent')}</b><span>${t('today_none_urgent_sub')}</span></div>`;
    }

    if (soon.length) {
        html += `<div class="wk-strip-h"><b>${t('today_this_week')}</b><span class="wk-count">${soon.length}</span><span class="wk-rule"></span></div>
        <div class="wk-today-list" id="wkTodaySoon"></div>`;
    }
    if (nextWeek.length) {
        html += `<div class="wk-strip-h"><b>${t('today_next_week')}</b><span class="wk-count">${nextWeek.length}</span><span class="wk-rule"></span></div>
        <div class="wk-today-list" id="wkTodayNext"></div>`;
    }
    if (later.length) {
        html += `<div class="wk-strip-h"><b>${t('today_later')}</b><span class="wk-count">${later.length}</span><span class="wk-rule"></span></div>
        <div class="wk-today-list" id="wkTodayLater"></div>`;
    }
    html += `</div>`; /* /wk-today-main */


    html += `</div>`; /* /wk-today-grid */

    html += `</div>`;
    c.innerHTML = html;
    hubNowLabelFit(c);

    /* Karten mit der bestehenden createTaskCard() füllen */
    const fill = (id, list) => {
        const box = document.getElementById(id);
        if (!box) return;
        list.forEach(it => {
            if (it.kind === 'task') { box.appendChild(createTaskCard(it.obj)); }
            else { box.appendChild(createTodayItemCard(it)); }
        });
    };
    fill('wkTodayUrgent', urgent);
    fill('wkTodaySoon', soon);
    fill('wkTodayNext', nextWeek);
    fill('wkTodayLater', later);
}

/* Mini-Karte für Stacks, Meilensteine und Checkpunkte in der Heute-Ansicht */
function createTodayItemCard(it) {
    const card = document.createElement('div');
    card.className = 'task-card wk-today-item';

    /* Abwesenheiten eigens darstellen */
    if (it.kind === 'absence') {
        const a = it.obj;
        const col = ttAbsColor(a.type);
        card.classList.add('wk-today-absence');
        card.style.setProperty('--card-strip', col);
        card.style.cursor = 'pointer';
        card.onclick = () => { try { goToTimeTracking(); } catch(e){} };
        const dueStr = (it.dueDate || '').split('T')[0];
        card.innerHTML = `<div class="wk-card">
            <div class="wk-card-top">
                <div class="wk-card-tags">
                    <span class="wk-c-kind" style="color:${col}"><i class="fas ${ttAbsIcon(a.type)}"></i> ${ttAbsLabel(a.type)}</span>
                </div>
            </div>
            ${a.note ? `<div class="task-title">${escapeHtml(a.note)}</div>` : ''}
            <div class="wk-card-foot">
                <div class="wk-card-foot-l"><span class="wk-c-due"><i class="far fa-calendar-alt"></i> ${fmtDate(dueStr)}</span></div>
                <div class="wk-card-foot-r"><span class="wk-c-hours">${ttNum(a.hours)} h</span></div>
            </div>
        </div>`;
        return card;
    }

    const parentId = it.parent ? it.parent.id : '';
    /* Streifenfarbe: Statusfarbe (dynamisch aus Einstellungen) */
    const taskStripColor = (tk) => {
        if (!tk || !tk.status) return 'var(--border-color)';
        const _st = appData.statuses.find(s => s.id === tk.status);
        if (_st && _st.color) return _st.color;
        /* Fallback auf Defaults */
        const defaults = { done:'#1F9463', inProgress:'#0F5FDC' };
        return defaults[tk.status] || 'var(--border-color)';
    };
    const meta = {
        stack:      { ic: 'fa-folder',       label: 'Stack',              strip: (it.obj && it.obj.color) ? it.obj.color : 'var(--primary-color)', click: () => openStackModal(it.obj.id) },
        milestone:  { ic: 'fa-flag',         label: t('milestones'),      strip: (it.parent && it.parent.color) ? it.parent.color : '#E8A317', click: () => openStackModal(parentId) },
        checkpoint: { ic: 'fa-check-square', label: t('view_checklists'), strip: taskStripColor(it.parent), click: () => openTaskToCheckpoint(parentId, it.obj.id) }
    }[it.kind];
    card.style.setProperty('--card-strip', meta.strip);
    if (it.kind === 'checkpoint') card.classList.add('wk-cp-striped');   /* schräges Muster überlagert den Streifen */
    card.style.cursor = 'pointer';
    card.onclick = () => { try { meta.click(); } catch (e) { console.error(e); } };
    const name = it.obj.name || it.obj.title || it.obj.projectName || _t('unnamed');
    const parentName = it.parent ? (it.parent.name || it.parent.projectName || '') : '';
    const dueStr = (it.dueDate || '').split('T')[0];
    let cpActions = '';
    if (it.kind === 'checkpoint' && it.parent) {
        const _idx = (it.parent.checklist || []).findIndex(c => c.id === it.obj.id);
        cpActions = `<div class="wk-card-actions">
            ${clBookBtnHtml(it.parent.id, it.obj.id, 'wk-act')}
            <button class="secondary icon-btn wk-act wk-act-done wk-cp-complete" onclick="event.stopPropagation(); updateGlobalCl('task','${it.parent.id}',${_idx},'done',true); renderView();" title="${t('mark_done')}" aria-label="${t('mark_done')}"><i class="fas fa-check"></i></button>
        </div>`;
    }
    const _riskChip = (() => { try { return riskChipHtml(it.kind === 'stack' ? riskOfStack(it.obj) : riskOfItem(it.obj, it.kind === 'milestone' ? 'stack' : 'task', it.parent)); } catch (e) { return ''; } })();
    card.innerHTML = `<div class="wk-card">
        <div class="wk-card-top">
            <div class="wk-card-tags">
                <span class="wk-c-kind"><i class="fas ${meta.ic}"></i> ${meta.label}</span>
                ${parentName ? `<span class="wk-c-parent">${escapeHtml(parentName)}</span>` : ''}
            </div>
            ${cpActions}
        </div>
        <div class="task-title">${escapeHtml(name)}</div>
        <div class="wk-card-foot">
            <div class="wk-card-foot-l"><span class="wk-c-due"><i class="far fa-calendar-alt"></i> ${fmtDate(dueStr)}</span></div>
        </div>
        ${_riskChip ? `<div class="wk-card-risk" data-ui-min="medium">${_riskChip}</div>` : ''}
    </div>`;
    return card;
}

/* kleine Helfer für die Heute-Ansicht */
function ttShiftIso(iso, days){ const d = ttParse(iso); d.setDate(d.getDate()+days); return ttIso(d); }
function ttRelTime(ts){
    if(!ts) return '';
    const diff = Date.now() - ts; const min = Math.floor(diff/60000);
    if(min < 1) return t('rel_now') || 'gerade eben';
    if(min < 60) return min + ' min';
    const h = Math.floor(min/60); if(h < 24) return h + ' h';
    const d = Math.floor(h/24); if(d < 7) return d + ' d';
    return new Date(ts).toLocaleDateString();
}
function ttFmtFull(iso){
    const d = ttParse(iso);
    const wd = { de:['So','Mo','Di','Mi','Do','Fr','Sa'], en:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], fr:['Dim','Lun','Mar','Mer','Jeu','Ven','Sam'] }[ttLang()] || ['So','Mo','Di','Mi','Do','Fr','Sa'];
    const mo = { de:['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'],
                 en:['January','February','March','April','May','June','July','August','September','October','November','December'],
                 fr:['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'] }[ttLang()]
              || ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
    return wd[d.getDay()] + ', ' + d.getDate() + '. ' + mo[d.getMonth()] + ' ' + d.getFullYear();
}
function ttHeuteAbs(iso, type){
    const info = ttDayInfo(iso);
    ttSetAbsenceRaw(iso, type, info.missing > 0 ? info.missing : (ttTargetHours() || 8));
    saveToLocal(true);
    showToast(ttAbsLabel(type) + ' · ' + ttFmtDate(iso));
    renderView();
}
/* Hub „Nicht gebucht": Klick auf einen Tag öffnet „Zeitkonto & offene Tage" im passenden
   Monat und wählt genau diesen Tag aus (wie ein Klick im Kalender). */
function ttHubOpenDay(iso) {
    timeSubView = 'tracking';
    const d = ttParse(iso), now = new Date();
    ttMonthOffset = (d.getFullYear() - now.getFullYear()) * 12 + (d.getMonth() - now.getMonth());
    ttSelectedDays = [iso]; ttSelectedDay = iso; ttLastClickedDay = iso;
    switchView('time');
    const focusDay = (tries) => {
        const cell = document.querySelector(`#tt_account_panel .tt-day[onclick*="'${iso}'"]`);
        if (!cell) { if (tries > 0) setTimeout(() => focusDay(tries - 1), 80); return; }
        if (!cell.classList.contains('selected')) { refreshTimeAccount(); }
        const c2 = document.querySelector(`#tt_account_panel .tt-day[onclick*="'${iso}'"]`) || cell;
        c2.scrollIntoView({ behavior: 'smooth', block: 'center' });
        c2.classList.add('tt-day-ping'); setTimeout(() => c2.classList.remove('tt-day-ping'), 1400);
        const dt = document.getElementById('tt_date'); if (dt) dt.value = iso;
    };
    setTimeout(() => focusDay(10), 60);
}

function ttHeuteBook(iso){
    timeSubView = 'tracking';
    switchView('time');
    setTimeout(() => {
        const d = document.getElementById('tt_date');
        if (d) d.value = iso;
        const box = document.getElementById('tt_manual_box');
        if (box) box.scrollIntoView({ behavior:'smooth', block:'center' });
    }, 120);
}

/* «Soll»-Beschriftung unter der Schiene ausblenden, wenn sie andere Beschriftungen überdeckt */
function hubNowLabelFit(root) {
    requestAnimationFrame(() => (root || document).querySelectorAll('.wk-track-scale-now').forEach(l => {
        const r = l.getBoundingClientRect();
        const hit = [...l.parentElement.children].some(o => { if (o === l) return false; const q = o.getBoundingClientRect(); return q.width && r.left < q.right + 6 && r.right > q.left - 6; });
        l.hidden = hit;
    }));
}
window.addEventListener('resize', () => hubNowLabelFit());
