/* ProMan · Verwaltung: Stakeholder, Buckets, Gruppen-Ansichten, Wochenbalken */

// STACKS DASHBOARD
/**
 * Baut eine kleine Aktivitäts-Grafik (Zeiterfassung) für eine gegebene Menge von Aufgaben-IDs:
 * ein Balkendiagramm (Stunden pro Tag) mit einer Bezierkurve als Trendlinie darüber.
 * Aggregiert appData.timeLogs nach Datum und zeigt zusätzlich das Datum der ersten und letzten Messung an,
 * damit der abgedeckte Zeitraum klar erkennbar ist. Gibt '' zurück, wenn keine Zeiterfassung vorliegt.
 */
/**
 * Generischer Baustein für ein Balkendiagramm (Werte pro Datum) mit einer Bezierkurve als Trendlinie darüber.
 * `valueByDate` ist eine Map { 'YYYY-MM-DD': Zahl }. `titleAttr` ist der Tooltip-Text des Charts.
 * Gibt '' zurück, wenn keine Werte vorliegen.
 */
function buildBarCurveChartHtml(valueByDate, titleAttr, opts) {
    /* opts.events: { 'YYYY-MM-DD': [{ type, icon, text, time }] } – Tage mit Aktivitäten bekommen
       ebenfalls einen Slot (auch ohne gebuchte Zeit) und unter der Grafik ein Icon. */
    const evMap = (opts && opts.events) || {};
    const dates = Array.from(new Set([...Object.keys(valueByDate), ...Object.keys(evMap)])).sort((a, b) => new Date(a) - new Date(b));
    const N = dates.length;
    if (N === 0) return '';
    const maxV = Math.max(...Object.values(valueByDate), 0.1);
    const baseline = 35, scale = 28;

    /* Balken: jedes Datum bekommt einen eigenen, gleich breiten Slot, damit Balken und Kurve exakt übereinander liegen */
    const slotW = 100 / N;
    const barW = Math.min(slotW * 0.55, 12);
    let barsD = '';
    const points = [];
    dates.forEach((d, i) => {
        const v = valueByDate[d] || 0;
        if (v <= 0) return;   /* Tag nur mit Aktivitäten: kein Balken, kein Kurvenpunkt */
        const cx = (i + 0.5) * slotW;
        const h = (v / maxV) * scale;
        const y = baseline - h;
        barsD += `<rect x="${(cx - barW / 2).toFixed(2)}" y="${y.toFixed(2)}" width="${barW.toFixed(2)}" height="${h.toFixed(2)}" rx="1" fill="rgba(204,163,0,0.35)"></rect>`;
        points.push({ x: cx, y });
    });

    /* Bezierkurve als Trendlinie, liegt über den Balken */
    let pathD = '';
    if (!points.length) {
        pathD = '';
    } else if (points.length === 1) {
        pathD = `M ${(points[0].x - slotW / 2).toFixed(2)} ${points[0].y.toFixed(2)} L ${(points[0].x + slotW / 2).toFixed(2)} ${points[0].y.toFixed(2)}`;
    } else {
        pathD = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
        for (let i = 1; i < points.length - 1; i++) { const xc = (points[i].x + points[i + 1].x) / 2; const yc = (points[i].y + points[i + 1].y) / 2; pathD += ` Q ${points[i].x.toFixed(2)} ${points[i].y.toFixed(2)} ${xc.toFixed(2)} ${yc.toFixed(2)}`; }
        pathD += ` T ${points[points.length - 1].x.toFixed(2)} ${points[points.length - 1].y.toFixed(2)}`;
    }

    const rangeLabel = N === 1 ? ttFmtDate(dates[0]) : `${ttFmtDate(dates[0])} – ${ttFmtDate(dates[N - 1])}`;

    /* Optional: Kalenderwochen – aufeinanderfolgende Balken derselben ISO-Woche werden gruppiert,
       abwechselnd hinterlegt und unter der Grafik mit „KW nn" beschriftet. */
    let bandsD = '', weekRow = '';
    if (opts && opts.weeks) {
        const groups = [];
        dates.forEach((d, i) => {
            const dt = ttParse(d); const th = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 3 - (dt.getDay() + 6) % 7);
            const key = th.getFullYear() + '-' + hwIsoWeek(d);
            const g = groups[groups.length - 1];
            const v = valueByDate[d] || 0;
            if (g && g.key === key) { g.n++; g.h += v; g.to = d; }
            else groups.push({ key, wk: hwIsoWeek(d), yr: th.getFullYear(), start: i, n: 1, h: v, from: d, to: d });
        });
        const multiYear = groups.length > 1 && groups[0].yr !== groups[groups.length - 1].yr;
        groups.forEach((g, gi) => {
            const x = g.start * slotW, w = g.n * slotW;
            if (gi % 2 === 0) bandsD += `<rect x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="40" fill="currentColor" opacity="0.06"></rect>`;
            if (gi > 0) bandsD += `<line x1="${x.toFixed(2)}" y1="0" x2="${x.toFixed(2)}" y2="40" stroke="currentColor" stroke-width="0.4" stroke-dasharray="1.5 1.5" opacity="0.35" vector-effect="non-scaling-stroke"></line>`;
            const lbl = `${t('cw')} ${g.wk}${multiYear && (gi === 0 || groups[gi - 1].yr !== g.yr) ? ' · ' + g.yr : ''}`;
            const tip = `${t('cw')} ${g.wk} / ${g.yr}: ${ttNum(g.h)} h (${ttFmtDate(g.from)}${g.from !== g.to ? ' – ' + ttFmtDate(g.to) : ''})`;
            weekRow += `<span class="bc-wk${w < 9 ? ' is-tight' : ''}" style="left:${x.toFixed(2)}%; width:${w.toFixed(2)}%" title="${tip}"><b>${w < 9 ? g.wk : lbl}</b>${g.h > 0 ? `<u>${ttNum(g.h)} h</u>` : ''}</span>`;
        });
        weekRow = `<div class="bc-weeks">${weekRow}</div>`;
    }

    /* Aktivitäten-Zeile: je Tag ein Icon pro Aktivitätsart (untereinander, wichtigste oben),
       bei mehreren gleicher Art mit Zähler; Tooltip listet alle Einträge des Tages. */
    let evRow = '';
    if (Object.keys(evMap).length) {
        /* Icons dürfen sich nicht überdecken: jedes Icon kommt in die erste Zeile, in der es Abstand
           zum vorherigen Icon hat (bei vielen Buchungstagen liegen die Tage sehr eng beieinander). */
        const minGap = 19 / Math.max(200, (opts && opts.pxWidth) || 640) * 100;   /* Icon 16 px + Abstand, in % */
        const lanes = [];
        dates.forEach((d, i) => {
            const evs = evMap[d]; if (!evs || !evs.length) return;
            const x = (i + 0.5) * slotW;
            const tip = ttFmtDate(d) + '\n' + evs.map(e => (e.time ? e.time + '  ' : '') + e.text).join('\n');
            actDayKinds(evs).forEach(k => {
                let r = lanes.findIndex(lx => x - lx >= minGap); if (r < 0) { r = lanes.length; lanes.push(x); } else lanes[r] = x;
                evRow += `<span class="bc-ev bc-ev-${k.type}" style="left:${x.toFixed(2)}%; top:${r * 20}px" title="${ttEsc(tip)}">${k.more ? `<b>+${k.more}</b>` : `<i class="fas ${k.icon}"></i>`}${k.n > 1 ? `<sup>${k.n}</sup>` : ''}</span>`;
            });
        });
        evRow = `<div class="bc-evs" style="height:${Math.max(1, lanes.length) * 20}px">${evRow}</div>`;
    }
    return `<div style="margin-top:5px; margin-bottom:10px;">
        <div style="height:40px; width:100%; position:relative; overflow:hidden; border-bottom:1px solid var(--border-color); color:var(--text-muted);" title="${titleAttr || ''}"><svg viewBox="0 0 100 40" preserveAspectRatio="none" style="width:100%; height:100%;">${bandsD}${barsD}<path d="${pathD}" fill="none" stroke="#cca300" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
        ${evRow}
        ${weekRow}
        <div style="font-size:10px; color:var(--text-muted); text-align:right; margin-top:2px;">${rangeLabel}</div>
    </div>`;
}

/**
 * Baut eine kleine Aktivitäts-Grafik (Zeiterfassung) für eine gegebene Menge von Aufgaben-IDs:
 * ein Balkendiagramm (Stunden pro Tag) mit einer Bezierkurve als Trendlinie darüber.
 * Aggregiert appData.timeLogs nach Datum und zeigt zusätzlich das Datum der ersten und letzten Messung an,
 * damit der abgedeckte Zeitraum klar erkennbar ist. Gibt '' zurück, wenn keine Zeiterfassung vorliegt.
 */
/* Alle Aufgaben-IDs einer Gruppe (Stakeholder/Bucket) – bewusst UNGEFILTERT,
   damit abgeschlossene und pausierte Eintraege in den Auswertungen enthalten sind. */
function getGroupTaskIdsAll(groupKey, groupVal) {
    const ids = new Set();
    const val = (groupVal === undefined || groupVal === null) ? '' : String(groupVal);
    const stackIds = new Set();
    (appData.projectStacks || []).forEach(st => {
        if (String(st[groupKey] || '') === val) stackIds.add(st.id);
    });
    (appData.tasks || []).forEach(tk => {
        const own = String(tk[groupKey] || '') === val;
        if (own || (tk.projectStackId && stackIds.has(tk.projectStackId))) ids.add(tk.id);
    });
    return { taskIds: ids, stackIds };
}

/* Zaehlt abgeschlossene und pausierte Eintraege einer Gruppe (Aufgaben + Stacks). */
function getGroupHiddenCounts(groupKey, groupVal) {
    const { taskIds, stackIds } = getGroupTaskIdsAll(groupKey, groupVal);
    let doneCount = 0, pausedCount = 0, ratedCount = 0, ratingSum = 0;
    /* Bewertung: Ø über alle bewerteten abgeschlossenen Aufgaben und Stacks (jeder Eintrag zählt gleich) */
    const addRating = (ent) => { const a = parseFloat(getAvgRating(ent.rating)) || 0; if (a > 0) { ratedCount++; ratingSum += a; } };
    (appData.tasks || []).forEach(tk => {
        if (!taskIds.has(tk.id)) return;
        if (isTaskDone(tk)) { doneCount++; addRating(tk); }
        else if (tk.isPaused) pausedCount++;
    });
    (appData.projectStacks || []).forEach(st => {
        if (!stackIds.has(st.id)) return;
        if (st.status === 'completed') { doneCount++; addRating(st); }
        else if (st.status === 'paused') pausedCount++;
    });
    return { doneCount, pausedCount, ratedCount, ratingAvg: ratedCount ? ratingSum / ratedCount : 0 };
}

/* Verbuchte Stunden je Woche (letzte vier Wochen) fuer eine Menge von Aufgaben-IDs. */
function getWeeklyHours(taskIds) {
    const now = new Date();
    const startOfWeek = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const dow = (x.getDay() + 6) % 7; x.setDate(x.getDate() - dow); return x; };
    const weeks = [];
    for (let i = 3; i >= 0; i--) {
        const from = startOfWeek(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i * 7));
        const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6, 23, 59, 59);
        weeks.push({ from, to, hours: 0 });
    }
    (appData.timeLogs || []).forEach(l => {
        if (!l || !l.date || !taskIds.has(l.taskId)) return;
        const p = String(l.date).split('-');
        if (p.length !== 3) return;
        const d = new Date(parseInt(p[0]), parseInt(p[1]) - 1, parseInt(p[2]));
        weeks.forEach(w => { if (d >= w.from && d <= w.to) w.hours += (parseFloat(l.hours) || 0); });
    });
    return weeks;
}

/*
 * Balkendiagramm der verbuchten Stunden je Woche.
 * scaleMax: gemeinsamer Hoechstwert ueber ALLE Kacheln, damit die Balken
 * zwischen Stakeholdern bzw. Buckets direkt vergleichbar sind.
 */
function buildWeeklyHoursChartHtml(taskIds, scaleMax) {
    const weeks = getWeeklyHours(taskIds);
    const total = weeks.reduce((a, w) => a + w.hours, 0);
    const pad = n => String(n).padStart(2, '0');

    if (total <= 0) {
        return `<div class="wh-chart-wrap" style="margin:6px 0 12px;">
            <div class="wh-head" style="display:flex; justify-content:space-between; align-items:baseline; font-size:11px; color:var(--text-muted); margin-bottom:4px;"><span>${t('weekly_hours')}</span><b style="color:var(--text-main); font-size:12px;">0 h</b></div>
            <div style="font-size:11px; color:var(--text-muted); font-style:italic; padding:6px 0;">${t('weekly_hours_none')}</div>
        </div>`;
    }

    const max = Math.max(0.01, parseFloat(scaleMax) || 0, ...weeks.map(w => w.hours));
    /* Hoehen in Pixeln: prozentuale Hoehen in Flex-Spalten loesen Browser nicht zuverlaessig auf. */
    const TRACK = 44;
    const bars = weeks.map((w, i) => {
        const px = w.hours > 0 ? Math.max(3, Math.round((w.hours / max) * TRACK)) : 0;
        const isNow = i === weeks.length - 1;
        const label = isNow ? t('gantt_today') : `${pad(w.from.getDate())}.${pad(w.from.getMonth() + 1)}.`;
        return `<div class="wh-col" style="flex:1 1 0 !important; display:flex !important; flex-direction:column !important; align-items:center; gap:3px; min-width:0; height:auto !important;" title="${pad(w.from.getDate())}.${pad(w.from.getMonth()+1)}. – ${pad(w.to.getDate())}.${pad(w.to.getMonth()+1)}.: ${ttNum(w.hours)} h">
            <span class="wh-val" style="font-size:9.5px; color:var(--text-muted); height:12px; line-height:12px;">${w.hours > 0 ? ttNum(w.hours) : ''}</span>
            <div class="wh-bar" style="width:100% !important; height:${TRACK}px !important; min-height:${TRACK}px !important; max-height:${TRACK}px !important; flex:0 0 auto !important; background:var(--border-color); border-radius:4px; display:flex !important; align-items:flex-end !important; overflow:hidden;">
                <span class="wh-fill" style="display:block !important; width:100% !important; height:${px}px !important; background:#cca300 !important; opacity:${isNow ? '1' : '0.6'}; border-radius:4px; align-self:flex-end;"></span>
            </div>
            <u style="font-size:9.5px; color:var(--text-muted); text-decoration:none; white-space:nowrap;">${label}</u>
        </div>`;
    }).join('');

    return `<div class="wh-chart-wrap" style="margin:6px 0 12px;">
        <div class="wh-head" style="display:flex; justify-content:space-between; align-items:baseline; font-size:11px; color:var(--text-muted); margin-bottom:4px;"><span>${t('weekly_hours')}</span><b style="color:var(--text-main); font-size:12px;">${ttNum(total)} h</b></div>
        <div class="wh-chart" style="display:flex !important; align-items:flex-end !important; gap:8px; width:100%; height:auto !important;">${bars}</div>
    </div>`;
}

// STAKEHOLDER & BUCKETS VIEWS
function handleGroupItemDrop(e, el, targetId, targetType, groupKey, targetGroupVal) {
    e.preventDefault(); e.stopPropagation(); const insertAfter = el.classList.contains('drag-over-bottom'); const isMerge = el.classList.contains('drag-over-merge'); handleCardDragLeave(el);
    const draggedId = e.dataTransfer.getData('text/plain'); const draggedType = e.dataTransfer.getData('type');
    if(!draggedId || draggedId === targetId) return;

    if(isMerge && draggedType === 'task' && targetType === 'task') { openMergeModal(draggedId, targetId); return; }
    if(draggedType === 'task' && targetType === 'stack') {
        const task = appData.tasks.find(x => x.id === draggedId);
        if(task) { task.projectStackId = targetId; if(groupKey === 'stakeholderId') task.stakeholderId = targetGroupVal; if(groupKey === 'bucket') task.bucket = targetGroupVal; saveToLocal(); renderView(); }
        return;
    }
    
    const arrayToUse = draggedType === 'task' ? appData.tasks : appData.projectStacks; const item = arrayToUse.find(x => x.id === draggedId);
    if(item) {
        if(groupKey === 'stakeholderId') item.stakeholderId = targetGroupVal; if(groupKey === 'bucket') item.bucket = targetGroupVal;
        if (draggedType === 'task' && targetType === 'task') { const targetTask = appData.tasks.find(x => x.id === targetId); item.projectStackId = targetTask ? (targetTask.projectStackId || '') : ''; }
        if (draggedType === targetType) { moveItemInArray(arrayToUse, draggedId, targetId, insertAfter); }
        saveToLocal(); renderView();
    }
}

function handleGroupContainerDrop(e, groupKey, targetGroupVal) {
    e.preventDefault(); e.stopPropagation(); const draggedId = e.dataTransfer.getData('text/plain'); const draggedType = e.dataTransfer.getData('type'); if(!draggedId) return;
    const arrayToUse = draggedType === 'task' ? appData.tasks : appData.projectStacks; const item = arrayToUse.find(x => x.id === draggedId);
    if(item) {
        if(groupKey === 'stakeholderId') item.stakeholderId = targetGroupVal; if(groupKey === 'bucket') item.bucket = targetGroupVal;
        if(draggedType === 'task') item.projectStackId = '';
        const idx = arrayToUse.indexOf(item); arrayToUse.splice(idx, 1); arrayToUse.push(item);
        saveToLocal(); renderView();
    }
}

let _weeklyScaleMax = 0;   /* gemeinsame Skala der Wochenbalken ueber alle Kacheln */
function renderGroupedView(c, groupKey, itemsObj, unassignedLabel, showTimeStats=false) {
    let sortKey = groupKey === 'stakeholderId' ? stakeholderSortKey : bucketSortKey; let sortVarName = groupKey === 'stakeholderId' ? 'stakeholderSortKey' : 'bucketSortKey';
    let html = getSortButtonsHTML(sortKey, sortVarName);
    const itemsToGroup = [...getFilteredTasks().map(t_obj => ({...t_obj, _type: 'task'})), ...getFilteredStacks().map(s => ({...s, _type: 'stack'}))];
    const groups = itemsToGroup.reduce((acc, item) => { const kId = item[groupKey] || 'none'; if(!acc[kId]) acc[kId] = []; acc[kId].push(item); return acc; }, {});
    
    /* Gemeinsamer Hoechstwert fuer die Wochenbalken: so sind die Kacheln untereinander
       vergleichbar und nicht jede fuer sich auf 100% skaliert. */
    _weeklyScaleMax = 0;
    if (showTimeStats) {
        const groupVals = itemsObj.map(it => it.id).concat(['']);
        groupVals.forEach(gv => {
            const ids = getGroupTaskIdsAll(groupKey, gv).taskIds;
            getWeeklyHours(ids).forEach(w => { if (w.hours > _weeklyScaleMax) _weeklyScaleMax = w.hours; });
        });
    }

    html += `<div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(350px, 1fr)); gap: 20px;">`;
    itemsObj.forEach(item => { if(groups[item.id]) { html += buildGroupCard(item.name, item.color || 'var(--primary-color)', groups[item.id], showTimeStats, groupKey, item.id); delete groups[item.id]; } else { html += buildGroupCard(item.name, item.color || 'var(--primary-color)', [], showTimeStats, groupKey, item.id); } });
    if(groups['none']) { html += buildGroupCard(unassignedLabel, 'var(--text-muted)', groups['none'], showTimeStats, groupKey, ''); }
    c.innerHTML = html + `</div>`;
}

function buildGroupCard(name, color, arr, showTimeStats, groupKey, targetGroupVal) {
    let sortKey = groupKey === 'stakeholderId' ? stakeholderSortKey : bucketSortKey; arr = applySort(arr, sortKey);
    let totalEst = 0; let totalSpent = 0;
    const stackIdsInGroup = new Set();
    arr.forEach(item => { if(item._type === 'stack') stackIdsInGroup.add(item.id); if(item._type === 'task' && item.projectStackId) stackIdsInGroup.add(item.projectStackId); });
    const standaloneTasks = arr.filter(x => x._type === 'task' && !x.projectStackId);
    const groupTaskIds = new Set();

    /* Auswertungen beziehen bewusst ALLE Eintraege der Gruppe ein - auch abgeschlossene
       und pausierte -, unabhaengig von den aktiven Ausblende-Filtern. */
    let hiddenBadges = '';
    if(showTimeStats) {
        const all = getGroupTaskIdsAll(groupKey, targetGroupVal);
        all.taskIds.forEach(id => {
            const tx = appData.tasks.find(x => x.id === id);
            if(!tx) return;
            totalEst += parseFloat(tx.estimatedTime||0); totalSpent += parseFloat(tx.spentTime||0);
            groupTaskIds.add(tx.id);
        });
        const hc = getGroupHiddenCounts(groupKey, targetGroupVal);
        const badge = (n, label, col) => `<span style="display:inline-flex; align-items:center; gap:5px; background:color-mix(in srgb, ${col} 14%, var(--surface-color)); color:${col}; border:1px solid ${col}; border-radius:999px; padding:2px 9px; font-size:11px; font-weight:600;">${n} ${label}</span>`;
        const parts = [];
        /* Abgeschlossene immer zählen (nicht nur wenn ausgeblendet) – direkt daneben die Ø-Bewertung */
        if(hc.doneCount > 0) {
            const hid = appData.settings.globalHideCompleted;
            parts.push(`<span class="wk-grp-done"${hid ? ` title="${_t('grp_done_hidden')}"` : ''}><i class="fas ${hid ? 'fa-eye-slash' : 'fa-check'}"></i> ${hc.doneCount} ${t('hidden_done')}</span>`);
            if (!acCan('ratings')) { /* Bewertungen ausgeblendet */ }
            else if (hc.ratedCount > 0) {
                const tip = _tf('grp_rate_title', { v: rtFmt(hc.ratingAvg), n: hc.ratedCount, m: hc.doneCount });
                parts.push(`<span class="wk-grp-rate" title="${tip}" aria-label="${tip}">${rtStaticStars(hc.ratingAvg, 'rt-sstars-sm')}<b>${rtFmt(hc.ratingAvg)}</b><small>Ø · ${_tf('grp_rated', { n: hc.ratedCount })}</small></span>`);
            } else {
                parts.push(`<span class="wk-grp-rate is-empty" title="${_t('grp_rate_none')}"><i class="far fa-star"></i> ${_t('grp_rate_none')}</span>`);
            }
        }
        if(appData.settings.globalHidePaused && hc.pausedCount > 0) parts.push(badge(hc.pausedCount, t('hidden_paused'), 'var(--warning)'));
        if(parts.length) hiddenBadges = `<div style="display:flex; gap:6px; flex-wrap:wrap; margin:0 0 10px 0;">${parts.join('')}</div>`;
    }

    const chartHtml = showTimeStats ? buildActivitySparklineHtml(groupTaskIds) : '';
    const weeklyHtml = showTimeStats ? buildWeeklyHoursChartHtml(groupTaskIds, _weeklyScaleMax) : '';
    let headerExtra = showTimeStats ? `<div style="font-size:12px; margin-bottom:10px; color:var(--text-muted)">${t('time_effort')}: ${totalSpent.toFixed(2)}h ${t('actual')} / ${totalEst.toFixed(2)}h ${t('target')}</div>${hiddenBadges}${chartHtml}${weeklyHtml}` : '';
    let h = `<div style="background:var(--surface-color); padding:20px; border-radius:var(--radius); border:1px solid var(--border-color); border-top: 4px solid ${color}; min-height: 150px;" ondragover="event.preventDefault();" ondrop="handleGroupContainerDrop(event, '${groupKey}', '${targetGroupVal}')"><h3 style="margin-bottom:5px; padding-bottom:10px;">${name}</h3>${headerExtra}<div style="display:flex; flex-direction:column; gap:10px;">`;
    
    const renderedStackIds = new Set();
    arr.forEach(item => {
        if(item._type === 'stack') { if(!renderedStackIds.has(item.id)) { h += renderGroupedStack(item.id, showTimeStats, groupKey, targetGroupVal); renderedStackIds.add(item.id); } } 
        else if(item._type === 'task' && item.projectStackId) { if(!renderedStackIds.has(item.projectStackId)) { h += renderGroupedStack(item.projectStackId, showTimeStats, groupKey, targetGroupVal); renderedStackIds.add(item.projectStackId); } }
    });

    standaloneTasks.forEach(t_obj => { 
        const progress = getTaskProgress(t_obj); let timeBarHtml = ''; let actionBtns = ''; const isCompleted = isTaskDone(t_obj);
        const lockedIcon = isEntityLocked(t_obj.id) ? '<i class="fas fa-lock" style="color:var(--text-muted); font-size:10px; margin-right:4px;" title="' + _t('locked') + '"></i>' : '';

        actionBtns = wkActsHtml('task', t_obj.id);

        if(showTimeStats) {
            const est = parseFloat(t_obj.estimatedTime||0); const spent = parseFloat(t_obj.spentTime||0);
            let realPct = est > 0 ? (spent / est) * 100 : (spent > 0 ? 100 : 0); let pct = realPct > 100 ? 100 : realPct;
            timeBarHtml = `<div style="margin-top:8px;"><div style="font-size:10px; color:var(--text-muted); display:flex; justify-content:space-between;"><span>${t('actual')}: ${spent.toFixed(2)}h</span><span>${t('target')}: ${est.toFixed(2)}h</span></div><div class="time-pb-container"><div class="time-pb-spent ${realPct>100?'over':''}" style="width:${pct}%"></div></div></div>`;
        }
        let tPausedIcon = t_obj.isPaused && !isCompleted ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : '';
        h += `<div class="draggable-item wk-sstrip ${isTaskDone(t_obj)?'is-completed':''}" style="--card-strip:${entityStripColor('task', t_obj)}; padding:10px; background:var(--bg-color); border-radius:var(--radius); cursor:pointer; border:1px solid var(--border-color);" draggable="true" ondragstart="event.stopPropagation(); event.dataTransfer.setData('text/plain', '${t_obj.id}'); event.dataTransfer.setData('type', 'task');" ondragover="handleCardDragOver(event, this, true)" ondragleave="handleCardDragLeave(this)" ondrop="handleGroupItemDrop(event, this, '${t_obj.id}', 'task', '${groupKey}', '${targetGroupVal}')" onclick="openModal('${t_obj.id}')">
            <div style="display:flex; justify-content:space-between; margin-bottom:5px;"><b>${lockedIcon}${tPausedIcon}${t_obj.projectName} ${doneRatingHtml('task', t_obj)}</b><div style="display:flex; gap:5px; align-items:center;"><span style="font-size:12px; margin-right:5px;">${t_obj.dueDate||''}</span> ${actionBtns}</div></div>
            ${!showTimeStats ? generateProgressBarHTML(progress) + `<div style="font-size:10px;text-align:right; margin-top:2px;">${t('list_prog')}: ${progress}%</div>` : ''}${timeBarHtml}
        </div>`; 
    });
    return h + `</div></div>`;
}

function renderGroupedStack(sId, showTimeStats, groupKey, targetGroupVal) {
    const s = appData.projectStacks.find(x => x.id === sId); if(!s) return '';
    const allStackTasks = appData.tasks.filter(tx => tx.projectStackId === sId);
    let sEst = 0, sspent = 0; allStackTasks.forEach(tx => { sEst += parseFloat(tx.estimatedTime||0); sspent += parseFloat(tx.spentTime||0); });
    const sLockedIcon = isEntityLocked(sId) ? '<i class="fas fa-lock" style="color:var(--text-muted); font-size:12px; margin-right:6px;" title="' + _t('locked') + '"></i>' : '';

    let timeBarHtml = '';
    if(showTimeStats) {
        let realPct = sEst > 0 ? (sspent / sEst) * 100 : (sspent > 0 ? 100 : 0); let pct = realPct > 100 ? 100 : realPct;
        timeBarHtml = `<div style="margin-top:8px;"><div style="font-size:10px; color:var(--text-muted); display:flex; justify-content:space-between;"><span>${t('actual')}: ${sspent.toFixed(2)}h</span><span>${t('target')}: ${sEst.toFixed(2)}h</span></div><div class="time-pb-container"><div class="time-pb-spent ${realPct>100?'over':''}" style="width:${pct}%"></div></div></div>`;
    }

    let tasksHtml = '';
    if(allStackTasks.length > 0) {
        tasksHtml = `<div style="margin-top:8px; display:flex; flex-direction:column; gap:6px;">`;
        allStackTasks.forEach(tx => {
            let innerBarHtml = '';
            const txLocked = isEntityLocked(tx.id) ? '<i class="fas fa-lock" style="color:var(--text-muted); font-size:10px; margin-right:4px;"></i>' : '';
            if(showTimeStats) {
                const tEst = parseFloat(tx.estimatedTime||0); const tSpent = parseFloat(tx.spentTime||0); let tPct = tEst > 0 ? (tSpent / tEst) * 100 : (tSpent > 0 ? 100 : 0); const isOver = tPct > 100; if(tPct > 100) tPct = 100;
                innerBarHtml = `<div style="display:flex; align-items:center; gap:6px; flex-shrink: 0;"><span style="font-size:10px; color:var(--text-muted); white-space:nowrap;">${tSpent.toFixed(1)}/${tEst.toFixed(1)}h</span><div style="width: 40px; min-width: 40px; height: 5px; background: var(--border-color); border-radius: 3px; overflow: hidden; display: flex;"><div style="height: 100%; width: ${tPct}%; background: ${isOver ? 'var(--danger)' : 'var(--success)'};"></div></div></div>`;
            } else {
                const tProg = getTaskProgress(tx);
                innerBarHtml = `<div style="display:flex; align-items:center; gap:6px; flex-shrink: 0;"><span style="font-size:10px; color:var(--text-muted); white-space:nowrap;">${tProg}%</span><div style="width: 40px; min-width: 40px; height: 5px; background: var(--border-color); border-radius: 3px; overflow: hidden; display: flex;"><div style="height: 100%; width: ${tProg}%; background: var(--primary-color);"></div></div></div>`;
            }
            let tPausedIcon = tx.isPaused && !isTaskDone(tx) ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : '';
            tasksHtml += `<div class="draggable-item wk-sstrip sm" draggable="true" ondragstart="event.stopPropagation(); event.dataTransfer.setData('text/plain', '${tx.id}'); event.dataTransfer.setData('type', 'task');" ondragover="handleCardDragOver(event, this, true)" ondragleave="handleCardDragLeave(this)" ondrop="handleGroupItemDrop(event, this, '${tx.id}', 'task', '${groupKey}', '${targetGroupVal}')" style="--card-strip:${entityStripColor('task', tx)}; font-size:11px; background:var(--surface-color); padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); display:flex; justify-content:space-between; align-items:center; cursor:pointer;" onclick="event.stopPropagation(); openModal('${tx.id}')"><span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; flex:1; margin-right:10px; font-weight:500;" title="${tx.projectName}">${txLocked}${tPausedIcon}${tx.projectName}</span><div style="display:flex; align-items:center; gap:8px; flex-shrink: 0;">${doneRatingHtml('task', tx, true)}${innerBarHtml}${wkActsHtml('task', tx.id, true)}</div></div>`;
        });
        tasksHtml += `</div>`;
    }

    const sp = getStackProgress(s.id); const sPausedIcon = s.status === 'paused' ? '<i class="fas fa-pause" style="color:var(--warning); margin-right:4px;"></i>' : '';
    return `<div class="draggable-item wk-sstrip ${s.status==='completed'?'is-completed':''}" style="--card-strip:${entityStripColor('stack', s)}; padding:10px; background:var(--primary-lightest); border-radius:var(--radius); border:1px solid var(--border-color);" draggable="true" ondragstart="event.stopPropagation(); event.dataTransfer.setData('text/plain', '${s.id}'); event.dataTransfer.setData('type', 'stack');" ondragover="handleCardDragOver(event, this, false)" ondragleave="handleCardDragLeave(this)" ondrop="handleGroupItemDrop(event, this, '${s.id}', 'stack', '${groupKey}', '${targetGroupVal}')" onclick="openStackModal('${s.id}')"><div style="display:flex; justify-content:space-between; margin-bottom:5px; cursor:pointer;"><b><i class="fas fa-folder"></i> ${sLockedIcon}${sPausedIcon}${s.name} ${doneRatingHtml('stack', s)}</b><span style="display:flex; align-items:center; gap:6px;"><span style="font-size:12px;">${s.dueDate||''}</span>${wkActsHtml('stack', s.id, true)}</span></div>${!showTimeStats ? generateProgressBarHTML(sp.tPct, true) + `<div style="font-size:10px;text-align:right; margin-top:2px;">${t('list_prog')}: ${sp.tPct}%</div>` : timeBarHtml}${tasksHtml}</div>`;
}

function renderStakeholder(c) { renderGroupedView(c, 'stakeholderId', appData.stakeholders, t('none'), true); }
function renderBuckets(c) { const bObj = appData.buckets.map(b => ({id: b, name: b, color: getBucketColor(b)})); renderGroupedView(c, 'bucket', bObj, t('none'), true); }
