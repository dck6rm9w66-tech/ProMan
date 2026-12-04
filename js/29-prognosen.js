/* ProMan · Prognose-Widgets und Termin-Risiko */

/* ============================================================
   PROGNOSE-WIDGETS
   Alle Prognosen sind einfache, nachvollziehbare Hochrechnungen aus
   den eigenen Daten (Durchschnitt bzw. geglätteter Trend der letzten
   Wochen). Prognosewerte werden gestrichelt bzw. transparent gezeigt,
   eine senkrechte Linie markiert „Heute".
   ============================================================ */
const FC_BASIS_DAYS = 28;   /* Basis für Raten: letzte 4 Wochen */

function fcMonday(iso) { return ttShiftIso(iso, -((ttParse(iso).getDay() + 6) % 7)); }
/* Wochen-Raster ab der Woche von startIso (offset in Wochen), count Wochen */
function fcWeeks(startIso, offset, count) {
    const out = []; let s = ttShiftIso(fcMonday(startIso), offset * 7);
    /* Kurze Achsenbeschriftung: nur die erste Woche mit „KW", danach nur die Nummer (sonst überlappen die Labels) */
    for (let i = 0; i < count; i++) { const e = ttShiftIso(s, 6); out.push({ from: s, to: e, label: (i === 0 ? _t('hw_week_short') + ' ' : '') + hwIsoWeek(s), full: _t('hw_week_short') + ' ' + hwIsoWeek(s) + ' · ' + ttFmtDate(s) + ' – ' + ttFmtDate(e) }); s = ttShiftIso(s, 7); }
    return out;
}
function fcDaysBetween(a, b) { return Math.round((ttParse(b) - ttParse(a)) / 864e5); }
function fcWorkdays(fromIso, toIso) { let n = 0; for (let d = fromIso; d <= toIso; d = ttShiftIso(d, 1)) if (ttIsWorkDay(d)) n++; return n; }
/* Verfügbare Stunden eines Tages: Soll minus geplante Abwesenheit */
function fcCapacityOf(iso) { const info = ttDayInfo(iso); return Math.max(0, (info.target || 0) - (info.absHours || 0)); }
/* Geglätteter Trend (Holt, doppelte exponentielle Glättung) – robuster als eine Gerade durch wenige Punkte */
function fcHolt(values, steps, alpha = 0.5, beta = 0.3) {
    const v = values.map(x => x || 0);
    if (!v.length) return Array(steps).fill(0);
    let level = v[0], trend = v.length > 1 ? v[1] - v[0] : 0;
    for (let i = 1; i < v.length; i++) { const prev = level; level = alpha * v[i] + (1 - alpha) * (level + trend); trend = beta * (level - prev) + (1 - beta) * trend; }
    const out = []; for (let k = 1; k <= steps; k++) out.push(Math.max(0, level + trend * k * 0.5));   /* Trend gedämpft */
    return out;
}
function fcRemaining(tk) { const est = parseFloat(tk.estimatedTime) || 0; return est > 0 ? Math.max(0, est - getTaskTrackedHours(tk)) : null; }
function fcOpenTasks(c) {
    const ps = new Set((appData.projectStacks || []).filter(s => s.status === 'paused').map(s => s.id));
    return (appData.tasks || []).filter(tk => !isTaskDone(tk) && !tk.isPaused && !(tk.projectStackId && ps.has(tk.projectStackId)) && hwTaskPass(tk, c));
}
function fcBasisNote() { return _tf('hw_fc_basis', { n: Math.round(FC_BASIS_DAYS / 7) }); }
/* Ist- und Prognose-Serie an einem Index verbinden: Prognose beginnt mit dem letzten Ist-Wert */
function fcSplit(actual, forecast, todayIdx) {
    const ist = actual.map((v, i) => i <= todayIdx ? v : null);
    const fc = forecast.map((v, i) => i < todayIdx ? null : (i === todayIdx ? actual[todayIdx] : v));
    return { ist, fc };
}

/* 1 · Stundenprognose bis Monatsende */
function hwDataFcHours(c) {
    const today = ttTodayIso(); const now = ttParse(today);
    const from = ttIso(new Date(now.getFullYear(), now.getMonth(), 1)), to = ttIso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    const per = {}; hwLogs(c).forEach(x => { per[x.date] = (per[x.date] || 0) + x.h; });
    /* Rate: ⌀ gebuchte Stunden je Arbeitstag der letzten 20 Arbeitstage (ohne heute) */
    const wd = []; for (let d = ttShiftIso(today, -1), g = 0; wd.length < 20 && g < 70; d = ttShiftIso(d, -1), g++) if (ttIsWorkDay(d)) wd.push(per[d] || 0);
    const rate = wd.length ? wd.reduce((a, b) => a + b, 0) / wd.length : 0;
    const withSoll = !c.stack && !hwUserId(c);
    const labels = [], full = [], act = [], fcv = [], soll = [];
    let cum = 0, cumF = 0, cumS = 0, ti = 0;
    for (let d = from, i = 0; d <= to; d = ttShiftIso(d, 1), i++) {
        labels.push(String(ttParse(d).getDate())); full.push(ttFmtDate(d));
        if (withSoll) { cumS += ttDayInfo(d).target || 0; soll.push(Math.round(cumS * 100) / 100); }
        if (d <= today) { cum += per[d] || 0; cumF = cum; if (d === today) ti = i; }
        else if (ttIsWorkDay(d)) { const info = ttDayInfo(d); const f = info.target ? Math.max(0, 1 - (info.absHours || 0) / info.target) : 1; cumF += rate * f; }
        act.push(Math.round(cum * 100) / 100); fcv.push(Math.round(cumF * 100) / 100);
    }
    const sp = fcSplit(act, fcv, ti);
    const end = fcv[fcv.length - 1], sollEnd = withSoll ? soll[soll.length - 1] : 0;
    const series = [{ name: _t('hw_ist'), values: sp.ist, color: 'var(--hw-main)', legend: hwFmt(cum, 'h') },
                    { name: _t('hw_fc'), values: sp.fc, color: 'var(--hw-main)', dashed: true, ghost: true, bridge: ti, legend: hwFmt(end, 'h') }];
    if (withSoll) series.push({ name: _t('hw_soll'), values: soll, color: 'var(--text-muted)', dashed: true, ghost: true, legend: hwFmt(sollEnd, 'h') });
    return { kind: 'series', labels, full, series, unit: 'h', marker: ti, sub: _t('hw_fc_month_end') + ' · ⌀ ' + hwFmt(rate, 'h') + ' / ' + _t('hw_fc_workday'),
        kpi: { value: end, unit: 'h', label: _t('hw_fc_month_end'), detail: withSoll && sollEnd ? _t('hw_soll') + ': ' + hwFmt(sollEnd, 'h') + ' · ' + Math.round(end / sollEnd * 100) + ' %' : '⌀ ' + hwFmt(rate, 'h') + ' / ' + _t('hw_fc_workday'),
               tone: withSoll && sollEnd ? (end + 0.01 < sollEnd ? 'neg' : 'pos') : '' } };
}

/* 2 · Saldo-Prognose bis Ende Monat / Quartal / Jahr */
function hwDataFcSaldo(c) {
    const today = ttTodayIso();
    const grid = hwBins({ range: 'this_' + (c.horizon || 'month') });
    /* ⌀ Tagesdifferenz (gebucht + Abwesenheit − Ausgleich − Soll) der letzten 20 Arbeitstage */
    const deltas = []; for (let d = ttShiftIso(today, -1), g = 0; deltas.length < 20 && g < 70; d = ttShiftIso(d, -1), g++) {
        if (!ttIsWorkDay(d)) continue; const info = ttDayInfo(d); deltas.push((info.total || 0) - (info.compHours || 0) - (info.target || 0));
    }
    const avgD = deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : 0;
    const act = [], fcv = []; let cum = 0, cumF = 0, ti = -1; let d = grid.from;
    grid.bins.forEach((b, i) => {
        for (; d <= b.to; d = ttShiftIso(d, 1)) {
            if (d <= today) { const info = ttDayInfo(d); cum += (info.total || 0) - (info.compHours || 0) - (info.target || 0); cumF = cum; }
            else if (ttIsWorkDay(d)) cumF += avgD;
        }
        if (b.from <= today && b.to >= today) ti = i;
        act.push(Math.round(cum * 100) / 100); fcv.push(Math.round(cumF * 100) / 100);
    });
    if (ti < 0) ti = grid.bins.length - 1;
    const sp = fcSplit(act, fcv, ti);
    const end = fcv[fcv.length - 1];
    return { kind: 'series', labels: grid.bins.map(b => b.label), full: grid.bins.map(b => b.full), unit: 'sh', signed: true, marker: ti,
        series: [{ name: _t('hw_saldo'), values: sp.ist, color: 'var(--hw-main)', signColors: true, legend: hwFmt(cum, 'sh') },
                 { name: _t('hw_fc'), values: sp.fc, color: end < 0 ? 'var(--danger)' : 'var(--success)', dashed: true, ghost: true, bridge: ti, legend: hwFmt(end, 'sh') }],
        sub: _t('hw_fc_end_' + (c.horizon || 'month')) + ' · ⌀ ' + hwFmt(avgD, 'sh') + ' / ' + _t('hw_fc_workday'),
        kpi: { value: end, unit: 'sh', label: _t('hw_fc_end_' + (c.horizon || 'month')), detail: _t('hw_fc_now') + ': ' + hwFmt(cum, 'sh'), tone: end < -0.01 ? 'neg' : (end > 0.01 ? 'pos' : '') } };
}

/* ---- Gemeinsame Terminplanung für „Fertigstellung Aufgaben" und „Fertigstellung Stacks" ----
   Frühere Version: Tempo je Aufgabe = auf DIESE Aufgabe gebuchte Stunden der letzten 4 Wochen.
   Das war stark pessimistisch: Wer an 5 Aufgaben arbeitet, bucht auf jede nur einen Bruchteil,
   und eine Aufgabe, an der zuletzt kaum gearbeitet wurde, bekam ein winziges Tempo → riesige
   Restdauer (Restaufwand ÷ fast 0). Dazu wurde der Checklisten-Hochrechnungswert mit diesem
   kleinen Tempo kombiniert.
   Jetzt: Jede Person hat eine Tageskapazität (ihre Auslastung der letzten 20 Arbeitstage – gebuchte
   Stunden im Verhältnis zur anwesenden Soll-Zeit – mal Tagessoll, sonst das Tagessoll) und arbeitet ihre offenen Aufgaben nacheinander in
   Fälligkeitsreihenfolge ab – Tag für Tag, abzüglich geplanter Abwesenheiten, frühestens ab dem
   Startdatum. Die Fertigstellung einer Aufgabe ist der Tag, an dem ihr Restaufwand aufgebraucht
   ist; ein Stack ist fertig, wenn seine letzte Aufgabe fertig ist. */
/* ---- Arbeitszeit-Zeitachse für die Terminplanung ----
   Ein Arbeitstag läuft von Arbeitsbeginn bis Arbeitsende (Einstellungen), ohne Pause. Zeitpunkte sind
   [Datum, Minute]; Termine ohne Uhrzeit: Start = Arbeitsbeginn, Fälligkeit = Arbeitsende. */
function fcWorkWindow() {
    const st = appData.settings || {}; const tgt = ttTargetHours() || 8;
    let s = wtHM(st.workDayStart || '08:00'), e = wtHM(st.workDayEnd || '17:00');
    if (isNaN(s) || isNaN(e) || e <= s) { s = 480; e = s + Math.round(tgt * 60); }
    const br = wtBreakWindow(st);
    const segs = br && br.s < e && br.e > s ? [[s, Math.max(s, br.s)], [Math.min(e, br.e), e]].filter(x => x[1] > x[0]) : [[s, e]];
    /* Pause nur als Länge (ohne Uhrzeit): gleichmässig über den Tag verteilt */
    const span = segs.reduce((a, x) => a + x[1] - x[0], 0);
    const brLen = br ? 0 : Math.min(span, wtBreakMinutes(st));
    return { s, e, segs, f: span > 0 ? (span - brLen) / span : 1 };
}
/* Arbeitsminuten zwischen zwei Uhrzeiten desselben Tages */
function fcWorkMin(W, a, b) { let m = 0; W.segs.forEach(([x, y]) => { m += Math.max(0, Math.min(b, y) - Math.max(a, x)); }); return m * W.f; }
/* Uhrzeit, zu der ab `a` genau `need` Arbeitsminuten geleistet sind (höchstens Arbeitsende) */
function fcWallAfter(W, a, need) {
    for (const [x, y] of W.segs) {
        if (y <= a) continue; const from = Math.max(a, x); const avail = (y - from) * W.f;
        if (need <= avail + 1e-9) return from + need / W.f;
        need -= avail;
    }
    return W.e;
}
/* Datum + optionale Uhrzeit → [iso, Minute] */
function fcInstant(str, W, isDue) {
    const s = String(str || ''); const d = s.slice(0, 10); if (!d) return null;
    const m = /T(\d{1,2}):(\d{2})/.exec(s);
    return [d, m ? (+m[1]) * 60 + (+m[2]) : (isDue ? W.e : W.s)];
}
const fcBefore = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1] - 1e-6);
function fcNowMin() { const n = new Date(); return n.getHours() * 60 + n.getMinutes() + n.getSeconds() / 60; }

function fcSchedule() {
    const today = ttTodayIso(); const tgt = ttTargetHours() || 8;
    /* Tageskapazität je Person aus den eigenen Buchungen der letzten 20 Arbeitstage */
    const days20 = []; for (let d = ttShiftIso(today, -1), g = 0; days20.length < 20 && g < 70; d = ttShiftIso(d, -1), g++) if (ttIsWorkDay(d)) days20.push(d);
    const first = days20.length ? days20[days20.length - 1] : today;
    /* Nur Buchungen mit eingetragener Person: Wer Zeit auf fremde Aufgaben bucht, soll dadurch
       weder sich selbst Kapazität verlieren noch der zuständigen Person Kapazität zuschreiben */
    const bookedBy = {}, todayBy = {}, firstLogBy = {}, logDaysBy = {};
    (appData.timeLogs || []).forEach(l => {
        const u = l && l.userId; if (!u) return; const d = String(l.date || '').slice(0, 10); const h = parseFloat(l.hours) || 0;
        if (!firstLogBy[u] || d < firstLogBy[u]) firstLogBy[u] = d;
        if (d >= first && d < today) { bookedBy[u] = (bookedBy[u] || 0) + h; (logDaysBy[u] = logDaysBy[u] || new Set()).add(d); }
        if (d === today) todayBy[u] = (todayBy[u] || 0) + h;
    });
    /* Kapazität = Anteil des Solls, der zuletzt tatsächlich gebucht wurde (Auslastung) × Tagessoll.
       Bezugsgrösse ist nur die anwesende Soll-Zeit: Abwesenheiten und Tage vor der ersten Buchung bzw.
       vor „Prüfung ab" drücken die Kapazität nicht – künftige Abwesenheiten zieht die Planung ohnehin ab. */
    const trackFrom = String((appData.settings || {}).timeTrackFrom || '').slice(0, 10);
    const capOf = (u) => {
        if (!u || !bookedBy[u]) return tgt;
        let soll = 0, days = 0;
        days20.forEach(d => { if (d < (firstLogBy[u] || d) || (trackFrom && d < trackFrom)) return; const s = fcCapacityOf(d); if (s > 0) { soll += s; days++; } });
        if (days < 3 || soll <= 0) return tgt;   /* zu wenig Daten → Tagessoll */
        /* Nur wer regelmässig bucht (an mind. der Hälfte der Anwesenheitstage), erfasst seine Arbeit
           vollständig genug – sonst würde die Kapazität stark unterschätzt → Tagessoll */
        if ((logDaysBy[u] ? logDaysBy[u].size : 0) < days * 0.5) return tgt;
        const util = bookedBy[u] / soll;
        return util * tgt >= 0.5 ? Math.min(util, 1.25) * tgt : tgt;
    };
    const W = fcWorkWindow(); const nowMin = fcNowMin();
    /* Restaufwand je offener Aufgabe */
    const res = {}; const queues = {};
    fcOpenTasks({}).forEach(tk => {
        const tracked = getTaskTrackedHours(tk); const est = parseFloat(tk.estimatedTime) || 0;
        let rem = fcRemaining(tk), how = '', exhausted = false;
        if (rem !== null) how = hwFmt(rem, 'h') + ' ' + _t('hw_fc_rest');
        if (rem === null || rem <= 0.01) {
            exhausted = rem !== null;
            const cl = tk.checklist || []; const dn = cl.filter(x => x.done).length;
            if (cl.length && dn < cl.length && (tracked > 0 || est > 0)) {
                /* Checklisten-Fortschritt: Mit Schätzung bekommen die offenen Punkte ihren Anteil der
                   ursprünglichen Schätzung (eine Überschreitung bei erledigten Punkten wird nicht auf den
                   Rest hochgerechnet – Punkte sind selten gleich gross). Ohne Schätzung: bisheriger Aufwand
                   je erledigtem Punkt bzw. gebuchte Zeit gleichmässig auf alle Punkte. */
                const perItem = est > 0 ? est / cl.length : (dn > 0 ? tracked / dn : tracked / cl.length);
                rem = Math.max(0.5, perItem * (cl.length - dn));
                how = '≈ ' + hwFmt(rem, 'h') + ' ' + _t('hw_fc_rest') + ' (' + dn + '/' + cl.length + ')';
            } else if (exhausted) {
                rem = Math.max(0.5, est * 0.1);   /* Schätzung aufgebraucht, keine weitere Information: kleiner Rest */
                how = '≈ ' + hwFmt(rem, 'h') + ' ' + _t('hw_fc_rest');
            }
            if (exhausted) how += ' · ' + _t('hw_fc_est_reached');
        }
        if (rem === null) { res[tk.id] = { noBasis: true }; return; }
        const owner = tk.assigneeId || '_none';
        (queues[owner] = queues[owner] || []).push({ tk, rem, left: rem, how, start: String(tk.startDate || '').slice(0, 10), due: String(tk.dueDate || '').slice(0, 10),
            startAt: fcInstant(tk.startDate, W, false), dueAt: fcInstant(tk.dueDate, W, true), prio: ({ high: 0, medium: 1, low: 2 })[tk.priority] ?? 1 });
    });
    /* Je Person: alle offenen Aufgaben teilen sich ihre Kapazität und werden nacheinander abgearbeitet –
       früheste Fälligkeit zuerst (gleicher Termin: höhere Priorität, dann früherer Start, dann kleinerer
       Rest). Heute zählt nur die noch verbleibende Arbeitszeit ab jetzt, höchstens Tageskapazität minus
       heute schon Gebuchtes. Ein späterer Start (auch mit Uhrzeit) wird abgewartet. */
    Object.keys(queues).forEach(owner => {
        const q = queues[owner].sort((a, b) => {
            const da = a.dueAt || ['9999', 0], db = b.dueAt || ['9999', 0];
            return (fcBefore(da, db) ? -1 : fcBefore(db, da) ? 1 : 0) || a.prio - b.prio || (a.start || '').localeCompare(b.start || '') || a.rem - b.rem;
        });
        const cap = capOf(owner === '_none' ? '' : owner);
        const tgtH = tgt; const bookedToday = todayBy[owner] || 0;
        /* Produktive Stunden je Arbeitsstunde und Tagesbudget eines Tages */
        const dayRate = (d) => { const info = ttDayInfo(d); const absF = info.target ? Math.max(0, 1 - (info.absHours || 0) / info.target) : 1; return { rate: (cap / tgtH) * absF, budget: cap * absF - (d === today ? bookedToday : 0) }; };
        const rateCache = {}; const R = (d) => rateCache[d] || (rateCache[d] = dayRate(d));
        /* produktive Kapazität zwischen zwei Zeitpunkten (gleiche Regeln wie die Planung) */
        const prodBetween = (A, B) => {
            if (!fcBefore(A, B)) return 0; let sum = 0, d = A[0], g = 0;
            while (d <= B[0] && g++ < 800) {
                if (ttIsWorkDay(d) && d >= today) {
                    const r = R(d); let a = d === A[0] ? A[1] : W.s; if (d === today) a = Math.max(a, nowMin);
                    const b = d === B[0] ? B[1] : W.e;
                    if (b > a && r.rate > 0) sum += Math.min(Math.max(0, r.budget), fcWorkMin(W, a, b) / 60 * r.rate);
                }
                d = ttShiftIso(d, 1);
            }
            return sum;
        };
        let d = today, guard = 0;
        while (q.some(x => x.left > 0.001) && guard++ < 730) {
            if (ttIsWorkDay(d)) {
                const r = R(d); let budget = r.budget; let cur = d === today ? Math.max(W.s, nowMin) : W.s;
                while (budget > 0.001 && cur < W.e - 1e-6 && r.rate > 0) {
                    const x = q.find(y => y.left > 0.001 && (!y.startAt || !fcBefore([d, cur], y.startAt)));
                    if (!x) {   /* nichts startbereit: bis zum nächsten Start heute vorspulen */
                        const nxt = q.filter(y => y.left > 0.001 && y.startAt && y.startAt[0] === d && y.startAt[1] > cur).map(y => y.startAt[1]);
                        if (!nxt.length) break; cur = Math.min(...nxt); continue;
                    }
                    const can = Math.min(budget, fcWorkMin(W, cur, W.e) / 60 * r.rate);
                    if (can <= 0.001) break;
                    const take = Math.min(can, x.left);
                    cur = fcWallAfter(W, cur, take / r.rate * 60); x.left -= take; budget -= take;
                    if (x.left <= 0.001) { x.eta = d; x.etaMin = cur; }
                }
            }
            d = ttShiftIso(d, 1);
        }
        q.forEach(x => {
            const o = { eta: x.eta || null, etaMin: x.etaMin, rem: x.rem, how: x.how, cap, due: x.due };
            if (x.eta && x.dueAt) {
                /* Zeitfenster ab jetzt bzw. ab dem späteren Start bis zur Fälligkeit, gemessen in Kapazität */
                const now = [today, nowMin]; const from = x.startAt && fcBefore(now, x.startAt) ? x.startAt : now;
                const end = [x.eta, x.etaMin];
                o.late = fcBefore(x.dueAt, end);
                const avail = prodBetween(from, x.dueAt), used = prodBetween(from, end);
                o.ratio = avail > 0.001 ? used / avail : (o.late ? 2 : 1);
            }
            res[x.tk.id] = o;
        });
    });
    return res;
}
function fcLateColor(late) { return late === null ? '#64748B' : late > 0 ? 'var(--danger)' : late > -3 ? 'var(--warning)' : 'var(--success)'; }
function fcEtaDetail(eta, due, late, extra) {
    return _t('hw_fc_eta') + ' ' + ttFmtDate(eta) + (due ? ' · ' + _t('hw_fc_due') + ' ' + ttFmtDate(due) + (late > 0 ? ' (+' + late + ' ' + _t('hw_u_days') + ')' : '') : '') + (extra ? ' · ' + extra : '');
}

/* 3 · Fertigstellungsprognose der Projekt-Stacks: letzte Aufgabe des Stacks laut Terminplanung */
function hwDataFcStackFinish(c) {
    const today = ttTodayIso(); const since2 = ttShiftIso(today, -FC_BASIS_DAYS * 2);
    const u = hwUserId(c); const items = []; let noBasis = 0;
    const plan = fcSchedule();
    (appData.projectStacks || []).forEach(s => {
        if (s.status === 'completed' || s.status === 'paused') return;
        if (u && (s.assigneeId || '') !== u) return;
        const tasks = (appData.tasks || []).filter(tk => tk.projectStackId === s.id);
        const open = tasks.filter(tk => !isTaskDone(tk) && !tk.isPaused);
        if (!open.length) return;
        const planned = open.map(tk => plan[tk.id]).filter(p => p && p.eta);
        const missing = open.length - planned.length;
        let eta = null, basis = '';
        if (planned.length) {
            eta = planned.reduce((m, p) => p.eta > m ? p.eta : m, today);
            basis = hwFmt(planned.reduce((a, p) => a + p.rem, 0), 'h') + ' ' + _t('hw_fc_rest') + (missing ? ' · ' + _tf('hw_fc_unplanned_n', { n: missing }) : '');
        } else {
            /* keine Aufwände bekannt → Abschlusstempo des Stacks (Aufgaben je Arbeitstag, letzte 8 Wochen) */
            const doneRecent = tasks.filter(tk => isTaskDone(tk) && tk.completedAt && ttIso(new Date(tk.completedAt)) >= since2).length;
            const wd = Math.max(1, fcWorkdays(since2, today));
            if (doneRecent > 0) { eta = fcAddWorkdays(today, Math.ceil(open.length / (doneRecent / wd))); basis = _tf('hw_tasks_n', { n: open.length }) + ' ' + _t('hw_fc_rest'); }
        }
        if (!eta) { noBasis++; return; }
        const due = s.dueDate ? String(s.dueDate).slice(0, 10) : '';
        const late = due ? fcDaysBetween(due, eta) : null;
        items.push({ key: s.id, label: s.name || _t('unnamed'), value: Math.max(0, fcDaysBetween(today, eta)), color: fcLateColor(late), late, detail: fcEtaDetail(eta, due, late, basis) });
    });
    const lateN = items.filter(i => i.late > 0).length;
    const ds = hwFinishCat(items, c, { unit: 'd', noOthers: true, nonAdditive: true, valueLabel: _t('hw_fc_days_left') });
    ds.sub = (lateN ? _tf('hw_fc_late_n', { n: lateN }) : _tf('hw_fc_stacks_n', { n: items.length })) + ' · ' + _t('hw_fc_basis_cap');
    if (noBasis) ds.foot = '<i class="fas fa-circle-info"></i> ' + _tf('hw_fc_nobasis_n', { n: noBasis });
    ds.kpi = { value: lateN, unit: 'n', label: _t('hw_fc_late_label'), detail: _tf('hw_fc_stacks_n', { n: items.length }), tone: lateN ? 'neg' : 'pos' };
    return ds;
}

/* 3b · Fertigstellungsprognose der Aufgaben (Terminplanung siehe fcSchedule) */
function fcAddWorkdays(iso, n) { let d = iso, k = 0; if (n <= 0) return iso; while (k < n) { d = ttShiftIso(d, 1); if (ttIsWorkDay(d)) k++; } return d; }
function hwDataFcTaskFinish(c) {
    const today = ttTodayIso();
    const plan = fcSchedule();
    const items = []; let noBasis = 0;
    fcOpenTasks(c).forEach(tk => {
        const p = plan[tk.id];
        if (!p || p.noBasis || !p.eta) { noBasis++; return; }
        const late = p.due ? fcDaysBetween(p.due, p.eta) : null;
        items.push({ key: tk.id, label: tk.projectName || _t('unnamed'), value: Math.max(0, fcDaysBetween(today, p.eta)), color: fcLateColor(late), late,
            detail: fcEtaDetail(p.eta, p.due, late, p.how + ' · ' + hwFmt(p.cap, 'h') + ' / ' + _t('hw_fc_workday')) });
    });
    /* Verspätete zuerst (stärkste Verspätung oben), dann nach Restdauer */
    items.sort((a, b) => ((b.late > 0 ? b.late : -1e9) - (a.late > 0 ? a.late : -1e9)) || (b.value - a.value));
    const lateN = items.filter(i => i.late > 0).length;
    const ds = hwFinishCat(items, c, { unit: 'd', keepOrder: true, plainLabels: true, noOthers: true, nonAdditive: true, valueLabel: _t('hw_fc_days_left') });
    const lim = parseInt(c.limit, 10) || 0; if (lim > 0 && ds.items.length > lim) ds.items = ds.items.slice(0, lim);
    ds.sub = (lateN ? _tf('hw_fc_late_n', { n: lateN }) : _tf('hw_tasks_n', { n: items.length })) + ' · ' + _t('hw_fc_basis_cap');
    if (noBasis) ds.foot = '<i class="fas fa-circle-info"></i> ' + _tf('hw_fc_task_nobasis_n', { n: noBasis });
    ds.kpi = { value: lateN, unit: 'n', label: _t('hw_fc_late_label'), detail: _tf('hw_tasks_n', { n: items.length }), tone: lateN ? 'neg' : 'pos' };
    return ds;
}

/* 4 · Budget-Prognose (Verbrauch zum Zieltermin bei aktueller Verbrauchsrate) */
function hwDataFcBudget(c) {
    const today = ttTodayIso(); const since = ttShiftIso(today, -FC_BASIS_DAYS);
    const logs = (appData.timeLogs || []).filter(l => l && l.date >= since && l.date <= today && acLogVisible(l)).map(l => ({ l, task: ttTaskOrDeleted(l.taskId).task, h: parseFloat(l.hours) || 0 })).filter(x => x.task && x.h > 0);
    const rows = [];
    const add = (name, target, used, burnCost, due) => {
        const horizon = due && due > today ? due : ttShiftIso(today, 30);
        const proj = used + burnCost / FC_BASIS_DAYS * Math.max(0, fcDaysBetween(today, horizon));
        rows.push({ name, target, used, proj, horizon, noDue: !due });
    };
    (appData.projectStacks || []).forEach(s => {
        const tg = parseFloat(s.targetBudget) || 0; if (!(tg > 0) || s.status === 'completed') return;
        const burn = logs.filter(x => x.task.projectStackId === s.id).reduce((a, x) => a + hwLogValue(x, 'cost'), 0);
        add(s.name || _t('unnamed'), tg, getStackConsumedBudget(s), burn, s.dueDate ? String(s.dueDate).slice(0, 10) : '');
    });
    (appData.tasks || []).forEach(tk => {
        const tg = parseFloat(tk.targetBudget) || 0; if (!(tg > 0) || tk.projectStackId || isTaskDone(tk)) return;
        const burn = logs.filter(x => x.task.id === tk.id).reduce((a, x) => a + hwLogValue(x, 'cost'), 0);
        add(tk.projectName || _t('unnamed'), tg, getTaskConsumedBudget(tk), burn, tk.dueDate ? String(tk.dueDate).slice(0, 10) : '');
    });
    const items = rows.map((r, i) => { const p = r.proj / r.target * 100; return { key: 'f' + i, label: r.name, value: p, color: hwBudgetColor(p),
        detail: hwFmt(r.proj, 'cur') + ' / ' + hwFmt(r.target, 'cur') + ' · ' + (r.noDue ? _t('hw_fc_30d') : _t('hw_fc_until') + ' ' + ttFmtDate(r.horizon)) }; });
    const sumT = rows.reduce((s, r) => s + r.target, 0), sumP = rows.reduce((s, r) => s + r.proj, 0);
    const over = items.filter(i => i.value > 100).length;
    const ds = hwFinishCat(items, c, { unit: '%', ref: 100, valueLabel: _t('hw_fc') });
    ds.sub = (over ? _tf('hw_fc_over_n', { n: over }) : rows.length + ' ' + (rows.length === 1 ? _t('budgets_item') : _t('budgets_items'))) + ' · ' + fcBasisNote();
    ds.gauge = { value: sumT ? sumP / sumT * 100 : 0, max: 100, label: _t('hw_fc_budget_total'), detail: hwFmt(sumP, 'cur') + ' / ' + hwFmt(sumT, 'cur') };
    ds.kpi = { value: over, unit: 'n', label: _t('hw_fc_over_label'), detail: ds.gauge.detail, tone: over ? 'neg' : 'pos' };
    return ds;
}

/* 5 · Durchsatz-Prognose: erledigte Aufgaben je Woche, Trend für die nächsten Wochen */
function hwDataFcThroughput(c) {
    const today = ttTodayIso(); const PAST = 8, FUT = 6;
    const weeks = fcWeeks(today, -(PAST - 1), PAST + FUT);
    const ti = PAST - 1;
    const counts = weeks.map(() => 0);
    (appData.tasks || []).forEach(tk => { if (!isTaskDone(tk) || !tk.completedAt || !hwTaskPass(tk, c)) return; const i = hwBinIndex(weeks, ttIso(new Date(tk.completedAt))); if (i >= 0 && i <= ti) counts[i]++; });
    /* Trend aus den abgeschlossenen Wochen (laufende Woche ist noch unvollständig) */
    const fut = fcHolt(counts.slice(0, ti), FUT + 1);
    const act = counts.map((v, i) => i <= ti ? v : null);
    const fcv = counts.map((v, i) => i < ti ? null : (i === ti ? Math.max(v, Math.round(fut[0] * 10) / 10) : Math.round(fut[i - ti] * 10) / 10));
    const next4 = fcv.slice(ti + 1, ti + 5).reduce((a, b) => a + (b || 0), 0);
    const open = fcOpenTasks(c).length;
    const perW = next4 / 4;
    const weeksToClear = perW > 0.05 ? Math.ceil(open / perW) : null;
    return { kind: 'series', labels: weeks.map(w => w.label), full: weeks.map(w => w.full), unit: 'n', marker: ti,
        series: [{ name: _t('hw_tasks_done'), values: act, color: 'var(--hw-main)', legend: hwFmt(counts.reduce((a, b) => a + b, 0), 'n') },
                 { name: _t('hw_fc'), values: fcv, color: 'var(--hw-main)', dashed: true, ghost: true, bridge: -1, legend: '⌀ ' + hwFmt(perW, 'n') + ' / ' + _t('hw_per_week') }],
        sub: _tf('hw_fc_weeks_n', { n: FUT }) + ' · ' + _tf('hw_fc_basis', { n: PAST - 1 }),
        kpi: { value: next4, unit: 'n', label: _t('hw_fc_next4'), detail: weeksToClear !== null ? _tf('hw_fc_clear_in', { n: open, w: weeksToClear }) : '' } };
}

/* 6 · Backlog-Burndown: Restaufwand (geschätzt − gebucht) und Prognose, wann er abgearbeitet ist */
function hwDataFcBacklog(c) {
    const today = ttTodayIso(); const PAST = 6, MAXF = 26;
    const open = fcOpenTasks(c).filter(tk => fcRemaining(tk) !== null);
    const ids = new Set(open.map(tk => tk.id));
    const R = open.reduce((a, tk) => a + fcRemaining(tk), 0);
    const logs = (appData.timeLogs || []).filter(l => l && ids.has(l.taskId) && acLogVisible(l)).map(l => ({ d: String(l.date || '').slice(0, 10), h: parseFloat(l.hours) || 0 }));
    const since = ttShiftIso(today, -FC_BASIS_DAYS);
    const vel = logs.filter(x => x.d > since && x.d <= today).reduce((a, x) => a + x.h, 0) / (FC_BASIS_DAYS / 7);   /* Stunden je Woche */
    const weeksLeft = vel > 0.05 ? R / vel : null;
    const FUT = weeksLeft === null ? 8 : Math.min(MAXF, Math.max(2, Math.ceil(weeksLeft) + 1));
    const weeks = fcWeeks(today, -(PAST - 1), PAST + FUT); const ti = PAST - 1;
    /* Vergangenheit: heutiger Rest + seit Wochenende gebuchte Stunden */
    const act = weeks.map((w, i) => i < ti ? Math.round((R + logs.filter(x => x.d > w.to && x.d <= today).reduce((a, x) => a + x.h, 0)) * 10) / 10 : (i === ti ? Math.round(R * 10) / 10 : null));
    const fcv = weeks.map((w, i) => i < ti ? null : (vel > 0.05 ? Math.max(0, Math.round((R - vel * (i - ti)) * 10) / 10) : Math.round(R * 10) / 10));
    const zeroIso = weeksLeft !== null ? ttShiftIso(today, Math.ceil(weeksLeft * 7)) : '';
    return { kind: 'series', labels: weeks.map(w => w.label), full: weeks.map(w => w.full), unit: 'h', marker: ti,
        series: [{ name: _t('hw_fc_rest_effort'), values: act, color: 'var(--hw-main)', legend: hwFmt(R, 'h') },
                 { name: _t('hw_fc'), values: fcv, color: 'var(--hw-main)', dashed: true, ghost: true, bridge: ti, legend: vel > 0.05 ? '−' + hwFmt(vel, 'h') + ' / ' + _t('hw_per_week') : '–' }],
        sub: _tf('hw_tasks_n', { n: open.length }) + ' · ' + fcBasisNote(),
        kpi: weeksLeft !== null
            ? { value: Math.ceil(weeksLeft), unit: 'n', label: _t('hw_fc_weeks_to_zero'), detail: _t('hw_fc_eta') + ' ' + _t('hw_week_short') + ' ' + hwIsoWeek(zeroIso) + ' · ' + ttFmtDate(zeroIso) }
            : { value: R, unit: 'h', label: _t('hw_fc_rest_effort'), detail: _t('hw_fc_no_velocity') } };
}

/* 7 · Termin-Risiko: reicht die Kapazität bis zum Fälligkeitstag? (je Person nach Fälligkeit aufsummiert) */
/* Einstufung offener Aufgaben mit Termin – gemeinsam für das Widget „Termin-Risiko" und den Hub:
   ok / tight / risk / overdue / noest. Liefert die Listen je Stufe und eine Zuordnung Aufgabe → Stufe. */
function fcDeadlineRisk(c, planIn) {
    const today = ttTodayIso(); const tgt = ttTargetHours() || 8;
    const cats = { ok: [], tight: [], risk: [], overdue: [], noest: [] };
    /* Direkt aus der Terminplanung (fcSchedule) abgeleitet, damit Termin-Risiko und Fertigstellungs-
       prognose immer übereinstimmen: Anteil der verfügbaren Kapazität (Arbeitszeit ab jetzt bis zum Termin,
       inkl. Uhrzeit), der bis zur voraussichtlichen Fertigstellung verbraucht wird – ≤ 70 % Im Plan,
       ≤ 100 % Knapp, Fertigstellung nach dem Termin Gefährdet. Die Kapazität teilen sich alle offenen
       Aufgaben der Person; das Zeitfenster beginnt jetzt bzw. beim späteren Start. */
    const plan = planIn || fcSchedule();
    const W = fcWorkWindow(); const now = [today, fcNowMin()];
    fcOpenTasks(c).forEach(tk => {
        const due = String(tk.dueDate || '').slice(0, 10); if (!due) return;
        /* Überfällig: Termin vorbei – mit Uhrzeit sobald sie verstrichen ist, sonst ab dem Folgetag */
        const hasTime = /T\d{1,2}:\d{2}/.test(String(tk.dueDate));
        if (due < today || (hasTime && fcBefore(fcInstant(tk.dueDate, W, true), now))) { cats.overdue.push(tk); return; }
        const p = plan[tk.id];
        if (!p || p.noBasis || !p.eta) { cats.noest.push(tk); return; }
        if (p.late) { cats.risk.push(tk); return; }
        /* heute fällig = kein Puffer mehr → höchstens „Knapp" (erscheint im Hub unter „Fällig") */
        cats[(p.ratio ?? 1) <= 0.7 && due !== today ? 'ok' : 'tight'].push(tk);
    });
    const map = {}; Object.keys(cats).forEach(k => cats[k].forEach(tk => { map[tk.id] = k; }));
    return { cats, map };
}
const FC_RISK_DEFS = () => [['ok', _t('hw_fc_r_ok'), 'var(--success)', 'fa-circle-check'], ['tight', _t('hw_fc_r_tight'), 'var(--warning)', 'fa-gauge-high'], ['risk', _t('hw_fc_r_risk'), 'var(--danger)', 'fa-triangle-exclamation'],
                            ['overdue', _t('wf_f_overdue'), '#8E1B1B', 'fa-calendar-xmark'], ['noest', _t('hw_fc_r_noest'), HW_OTHER_COLOR, 'fa-circle-question']];
/* ---- Termin-Risiko für alle Ansichten (Liste, Kanban, Verlauf, Checklisten, Milestones, Hub) ----
   Einmal je Datenstand berechnet (saveToLocal leert den Zwischenspeicher). */
var _fcRiskCache = null;   /* var: saveToLocal kann schon beim Laden laufen */
function fcRiskCtx() {
    /* hängt von der Uhrzeit ab (verbleibende Arbeitszeit heute) → höchstens 5 Minuten wiederverwenden */
    if (_fcRiskCache && _fcRiskCache.day === ttTodayIso() && Date.now() - _fcRiskCache.at < 5 * 60 * 1000) return _fcRiskCache;
    const today = ttTodayIso();
    let plan = {}, risk = { cats: { ok: [], tight: [], risk: [], overdue: [], noest: [] }, map: {} };
    try { plan = fcSchedule(); risk = fcDeadlineRisk({}, plan); } catch (e) { console.warn('Termin-Risiko', e); }
    /* Stacks: überfällig, wenn der Zieltermin vorbei ist; sonst Vergleich der voraussichtlichen
       Fertigstellung (letzte Aufgabe laut Terminplanung) mit dem Zieltermin */
    const stack = {};
    (appData.projectStacks || []).forEach(s => {
        if (s.status === 'completed' || s.status === 'paused') return;
        const due = String(s.dueDate || '').slice(0, 10); if (!due) return;
        if (due < today) { stack[s.id] = 'overdue'; return; }
        const open = (appData.tasks || []).filter(tk => tk.projectStackId === s.id && !isTaskDone(tk) && !tk.isPaused);
        if (!open.length) { stack[s.id] = 'ok'; return; }
        const etas = open.map(tk => plan[tk.id]).filter(p => p && p.eta).map(p => p.eta);
        if (!etas.length) { stack[s.id] = 'noest'; return; }
        const eta = etas.reduce((m, x) => x > m ? x : m, today);
        const late = fcDaysBetween(due, eta);
        stack[s.id] = late > 0 ? 'risk' : late > -3 ? 'tight' : 'ok';
    });
    /* heute fällige Stacks sind höchstens „Knapp" */
    (appData.projectStacks || []).forEach(s => { if (stack[s.id] === 'ok' && String(s.dueDate || '').slice(0, 10) === today) stack[s.id] = 'tight'; });
    _fcRiskCache = { day: today, at: Date.now(), task: risk.map, cats: risk.cats, stack, plan };
    return _fcRiskCache;
}
function riskOfTask(tk) { if (!tk || isTaskDone(tk)) return null; return fcRiskCtx().task[tk.id] || null; }
function riskOfStack(s) { if (!s || s.status === 'completed') return null; return fcRiskCtx().stack[s.id] || null; }
/* Checklistenpunkt / Milestone:
   - Termin vorbei (mit Uhrzeit: sobald sie verstrichen ist) → Überfällig
   - heute fällig → mindestens „Knapp" (der Punkt steht im Hub unter „Fällig"), schlechteres Risiko
     des übergeordneten Elements (Gefährdet) bleibt erhalten
   - sonst Risiko des übergeordneten Elements */
const FC_RISK_SEVERITY = { ok: 0, noest: 0, tight: 1, risk: 2, overdue: 3 };
function riskOfItem(item, parentType, parent) {
    if (!item || item.done) return null;
    const today = ttTodayIso();
    const due = String(item.dueDate || '').slice(0, 10);
    if (due && due < today) return 'overdue';
    if (due === today && /T\d{1,2}:\d{2}/.test(String(item.dueDate)) && fcBefore(fcInstant(item.dueDate, fcWorkWindow(), true), [today, fcNowMin()])) return 'overdue';
    const pr = parentType === 'stack' ? riskOfStack(parent) : riskOfTask(parent);
    if (due === today) return pr && FC_RISK_SEVERITY[pr] > FC_RISK_SEVERITY.tight ? pr : 'tight';
    return pr;
}
/* Chip: compact = nur Icon (z. B. schmale Spalte im Verlauf) */
function riskChipHtml(cat, compact) {
    if (!cat) return '';
    const d = FC_RISK_DEFS().find(x => x[0] === cat); if (!d) return '';
    return `<span class="wk-c-risk r-${cat}${compact ? ' is-compact' : ''}" data-ui-min="medium" title="${_t('hw_w_fc_risk')}: ${d[1]}"><i class="fas ${d[3]}"></i>${compact ? '' : ' ' + d[1]}</span>`;
}

/* Aufgaben je Risikostufe als Liste (Widget-Ansicht „Liste" und Hub-Dialog) */
function fcRiskGroups(cats) {
    const plan = fcRiskCtx().plan;
    return FC_RISK_DEFS().map(d => ({ key: d[0], label: d[1], color: d[2], icon: d[3],
        items: (cats[d[0]] || []).slice().sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || ''))).map(tk => {
            const p = plan[tk.id]; const st = tk.projectStackId ? (appData.projectStacks || []).find(s => s.id === tk.projectStackId) : null;
            const due = String(tk.dueDate || '').slice(0, 10);
            const bits = [];
            if (due) bits.push(_t('hw_fc_due') + ' ' + ttFmtDate(due));
            if (p && p.eta && d[0] !== 'noest') bits.push(_t('hw_fc_eta') + ' ' + ttFmtDate(p.eta));
            if (p && p.rem !== undefined && !p.noBasis) bits.push(hwFmt(p.rem, 'h') + ' ' + _t('hw_fc_rest'));
            return { id: tk.id, label: tk.projectName || _t('unnamed'), stack: st ? st.name : '', detail: bits.join(' · '), assignee: tk.assigneeId || '' };
        }) }));
}
function fcRiskListHtml(groups, only, compact) {
    const gs = only ? groups.filter(g => g.key === only) : groups;
    const any = gs.some(g => g.items.length);
    if (!any) return compact ? hwEmpty() : `<div class="rk-empty"><i class="fas fa-circle-check"></i> ${_t('rk_none')}</div>`;
    return `<div class="rk-list${compact ? ' is-compact' : ''}">${gs.filter(g => g.items.length || only).map(g => `
        <div class="rk-grp r-${g.key}">
            <div class="rk-grp-h"><i class="fas ${g.icon}"></i><b>${escapeHtml(g.label)}</b><span class="wk-count">${g.items.length}</span></div>
            ${g.items.map(it => `<div role="button" tabindex="0" class="rk-row" onclick="fcRiskClose(); openModal('${it.id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}" title="${escapeHtml(it.label)}">
                <span class="rk-row-main"><b>${escapeHtml(it.label)}</b>${it.stack ? `<u><i class="fas fa-folder"></i> ${escapeHtml(it.stack)}</u>` : ''}</span>
                <span class="rk-row-meta">${escapeHtml(it.detail)}</span>
                ${it.assignee ? `<span class="rk-row-av">${getAvatarHtml(it.assignee, 'avatar-sm')}</span>` : ''}
            </div>`).join('')}
        </div>`).join('')}</div>`;
}
/* Hub: Klick auf eine Risiko-Kennzahl öffnet die Liste der betroffenen Aufgaben */
let _rkActive = 'ok';
function fcRiskOpen(cat) {
    _rkActive = cat || _rkActive;
    let ov = document.getElementById('riskModal');
    if (!ov) { ov = document.createElement('div'); ov.id = 'riskModal'; ov.className = 'modal-overlay'; document.body.appendChild(ov);
        ov.addEventListener('mousedown', (ev) => { if (ev.target === ov) fcRiskClose(); }); }
    const ctx = fcRiskCtx(); const groups = fcRiskGroups(ctx.cats);
    ov.innerHTML = `<div class="modal-content bottom-sheet-mobile rk-modal" role="dialog" aria-modal="true" aria-labelledby="rkTitle">
        <div class="modal-header"><h3 id="rkTitle">${_t('hw_w_fc_risk')}</h3>
            <button type="button" class="secondary icon-btn modal-close-btn" onclick="fcRiskClose()" title="${_t('close')}" aria-label="${_t('close')}"><i class="fas fa-xmark"></i></button></div>
        <div class="modal-body-simple rk-wrap"><div class="rk-tabs" role="tablist">${groups.map(g => `<button type="button" role="tab" aria-selected="${g.key === _rkActive}"  class="${g.key === _rkActive ? '' : 'secondary '}rk-tab r-${g.key}${g.key === _rkActive ? ' is-active' : ''}" onclick="fcRiskOpen('${g.key}')"><i class="fas ${g.icon}"></i> ${escapeHtml(g.label)} <span class="wk-count">${g.items.length}</span></button>`).join('')}</div>
        <p class="rk-hint">${_t('rk_hint_' + _rkActive)}</p>
        <div class="rk-body">${fcRiskListHtml(groups, _rkActive, false)}</div></div>
        <div class="modal-footer"><button type="button" onclick="fcRiskClose()">${_t('ui_done_btn')}</button></div>
    </div>`;
    ov.classList.add('active');
}
function fcRiskClose() { const ov = document.getElementById('riskModal'); if (ov) ov.classList.remove('active'); }

function hwDataFcDeadlineRisk(c) {
    const { cats } = fcDeadlineRisk(c);
    const defs = FC_RISK_DEFS();
    const names = (arr) => arr.slice(0, 3).map(tk => tk.projectName || _t('unnamed')).join(', ') + (arr.length > 3 ? ' …' : '');
    const items = defs.map(d => ({ key: d[0], label: d[1], color: d[2], value: cats[d[0]].length, detail: names(cats[d[0]]) }));
    const total = items.reduce((s, i) => s + i.value, 0);
    const bad = cats.risk.length + cats.overdue.length;
    return { kind: 'cat', items, total, unit: 'n', keepOrder: true, sub: _tf('hw_fc_with_due_n', { n: total }), groups: fcRiskGroups(cats),
        kpi: { value: bad, unit: 'n', label: _t('hw_fc_r_risk') + ' / ' + _t('wf_f_overdue'), detail: cats.risk.length ? names(cats.risk) : '', tone: bad ? 'neg' : 'pos' } };
}

/* 8 · Kapazitätsprognose: verfügbare Stunden vs. eingeplanter Restaufwand der nächsten Wochen */
function hwDataFcCapacity(c) {
    const today = ttTodayIso(); const FUT = 6;
    const weeks = fcWeeks(today, 0, FUT);
    const cap = weeks.map(w => { let s = 0; for (let d = w.from < today ? today : w.from; d <= w.to; d = ttShiftIso(d, 1)) s += fcCapacityOf(d); return Math.round(s * 10) / 10; });
    const plan = weeks.map(() => 0); let noDue = 0;
    fcOpenTasks(c).forEach(tk => {
        const rem = fcRemaining(tk); if (!rem) return;
        const due = String(tk.dueDate || '').slice(0, 10); if (!due) { noDue++; return; }
        const st = String(tk.startDate || '').slice(0, 10);
        const from = st && st > today ? st : today, to = due < from ? from : due;
        const days = []; for (let d = from; d <= to; d = ttShiftIso(d, 1)) if (ttIsWorkDay(d)) days.push(d);
        if (!days.length) days.push(to);
        const per = rem / days.length;
        days.forEach(d => { const i = hwBinIndex(weeks, d); if (i >= 0) plan[i] += per; });
    });
    const planR = plan.map(v => Math.round(v * 10) / 10);
    const sumP = planR.reduce((a, b) => a + b, 0), sumC = cap.reduce((a, b) => a + b, 0);
    const util = sumC ? sumP / sumC * 100 : 0;
    const overW = planR.filter((v, i) => v > cap[i] + 0.01).length;
    return { kind: 'series', labels: weeks.map(w => w.label), full: weeks.map(w => w.full), unit: 'h',
        series: [{ name: _t('hw_fc_planned'), values: planR, color: 'var(--hw-main)', legend: hwFmt(sumP, 'h') },
                 { name: _t('hw_fc_capacity'), values: cap, color: 'var(--text-muted)', dashed: true, ghost: true, legend: hwFmt(sumC, 'h') }],
        sub: _tf('hw_fc_weeks_n', { n: FUT }) + (overW ? ' · ' + _tf('hw_fc_overload_n', { n: overW }) : ''),
        foot: noDue ? '<i class="fas fa-circle-info"></i> ' + _tf('hw_fc_nodue_n', { n: noDue }) : '',
        kpi: { value: util, unit: '%', label: _t('hw_fc_util'), detail: hwFmt(sumP, 'h') + ' / ' + hwFmt(sumC, 'h'), tone: util > 100 ? 'neg' : '' } };
}
