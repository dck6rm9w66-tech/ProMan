/* ProMan · Onboarding: Tour und Ersteinrichtung */

/* ============================================================
   ONBOARDING: Product-Tour + Ersteinrichtung
   Läuft nur beim ersten Start bzw. wenn noch keine Daten existieren.
   Jeder Eingabeschritt ist überspringbar.
   ============================================================ */
(function () {
    function shouldRun() {
        if (!appData || !appData.settings) return false;
        if (appData.settings.onboardingCompleted) return false;
        const noTasks = !appData.tasks || appData.tasks.length === 0;
        const noStacks = !appData.projectStacks || appData.projectStacks.length === 0;
        /* Der ausgelieferte Standard-Nutzer „Max Mustermann" zählt noch als leer. */
        const users = appData.users || [];
        const onlyDefaultUser = users.length === 0 || (users.length === 1 && (users[0].id === 'u1' || users[0].name === 'Max Mustermann'));
        return noTasks && noStacks && onlyDefaultUser;
    }

    const WEEK = [['1', 'wd_mo'], ['2', 'wd_di'], ['3', 'wd_mi'], ['4', 'wd_do'], ['5', 'wd_fr'], ['6', 'wd_sa'], ['0', 'wd_so']];

    /* ---------- Product-Tour-Folien ---------- */
    const tour = [
        { icon: 'fa-hand-sparkles', get title() { return _t('onb_tour1_t'); }, get text() { return _t('onb_tour1_x'); }, place: 'today' },
        { icon: 'fa-gauge-high', get title() { return _t('onb_tour2_t'); }, get text() { return _t('onb_tour2_x'); }, place: 'today' },
        { icon: 'fa-table-columns', get title() { return _t('onb_tour3_t'); }, get text() { return _t('onb_tour3_x'); }, place: 'arbeit' },
        { icon: 'fa-clock', get title() { return _t('onb_tour4_t'); }, get text() { return _t('onb_tour4_x'); }, place: 'zeit' },
        { icon: 'fa-project-diagram', get title() { return _t('onb_tour5_t'); }, get text() { return _t('onb_tour5_x'); }, place: 'verwaltung' }
    ];

    let ov, body, footer, stepIdx, tourIdx;
    const collected = {};

    function overlay() {
        ov = document.createElement('div');
        ov.className = 'onb-overlay';
        ov.innerHTML = `<div class="onb-card">
            <div class="onb-progress"><span class="onb-progress-fill"></span></div>
            <div class="onb-body"></div>
            <div class="onb-footer"></div>
        </div>`;
        document.body.appendChild(ov);
        body = ov.querySelector('.onb-body');
        footer = ov.querySelector('.onb-footer');
    }

    function setProgress(frac) {
        const f = ov.querySelector('.onb-progress-fill');
        if (f) f.style.width = Math.round(frac * 100) + '%';
    }

    /* ---------- Tour ---------- */
    function showTour() {
        const s = tour[tourIdx];
        setProgress((tourIdx + 1) / (tour.length + steps.length));
        /* Passenden Bereich im Hintergrund anwählen, damit der Nutzer sieht, wo er ihn findet */
        if (s.place && window.Shell && typeof window.Shell.goPlace === 'function') {
            try { window.Shell.goPlace(s.place); } catch (e) {}
        }
        /* Overlay während der Tour zur Seite rücken, damit der Bereich sichtbar bleibt */
        ov.classList.add('onb-touring');
        body.innerHTML = `<div class="onb-tour">
            <div class="onb-tour-ic"><i class="fas ${s.icon}"></i></div>
            <h2>${s.title}</h2>
            <p>${s.text}</p>
            ${tourIdx === 0 ? `<button class="onb-demo-btn" id="onbDemo"><i class="fas fa-wand-magic-sparkles"></i> ${_t('onb_demo_btn')}</button><div class="onb-demo-note">${_t('onb_demo_note')}</div>` : ''}
            <div class="onb-dots">${tour.map((_, i) => `<span class="${i === tourIdx ? 'on' : ''}"></span>`).join('')}</div>
        </div>`;
        footer.innerHTML = `
            <button class="onb-skip" id="onbSkipTour">${_t('onb_skip_tour')}</button>
            <div class="onb-nav">
                ${tourIdx > 0 ? `<button class="secondary" id="onbTourBack">${_t('onb_back')}</button>` : ''}
                <button id="onbTourNext">${tourIdx < tour.length - 1 ? _t('onb_next') : _t('onb_start_setup')}</button>
            </div>`;
        document.getElementById('onbSkipTour').onclick = startForm;
        document.getElementById('onbTourNext').onclick = () => { if (tourIdx < tour.length - 1) { tourIdx++; showTour(); } else startForm(); };
        const bk = document.getElementById('onbTourBack'); if (bk) bk.onclick = () => { tourIdx--; showTour(); };
        const demo = document.getElementById('onbDemo'); if (demo) demo.onclick = runDemo;
    }

    function runDemo() {
        /* Aus den Einstellungen mit bestehenden Daten gestartet? Dann Sicherung anbieten. */
        const hasData = (appData.tasks && appData.tasks.length) || (appData.projectStacks && appData.projectStacks.length);
        if (hasData) {
            const backup = confirm(_t('onb_backup_q'));
            if (backup) { try { exportJSON(); } catch (e) {} }
            if (!confirm(_t('onb_demo_q'))) return;
        }
        try { generateDemoData(); } catch (e) { console.error('Demo-Daten-Fehler', e); }
        appData.settings.onboardingCompleted = true;
        saveToLocal(true);
        /* Auch mit Demo-Daten zuerst den Ansicht-Modus wählen lassen (Standard: Basic) */
        if (ov) { showModeChoice(finishDemo); return; }
        finishDemo();
    }
    function finishDemo() {
        appData.settings.uiMode = collected.mode || appData.settings.uiMode || 'basic';
        saveToLocal(true);
        if (ov) ov.remove();
        enterChosenMode();
        try { showToast(_t('onb_demo_done')); } catch (e) {}
    }
    /* Gewählten Modus anwenden und in dessen Startansicht springen */
    function enterChosenMode() {
        try { applyUiMode(); } catch (e) {}
        try { if (window.Shell && window.Shell.rebuildNav) window.Shell.rebuildNav(); } catch (e) {}
        try { renderSidebar(); } catch (e) {}
        try { switchView(uiDefaultView()); } catch (e) { try { renderView(); } catch (e2) {} }
    }
    /* Auswahl Basic / Medium / Pro (eigene Seite nach den Demo-Daten) */
    function showModeChoice(done) {
        if (!collected.mode) collected.mode = 'basic';
        ov.classList.remove('onb-touring');
        setProgress(1);
        body.innerHTML = `<div class="onb-step">
            <div class="onb-step-ic"><i class="fas fa-sliders"></i></div>
            <h2>${_t('onb_s_mode_t')}</h2>
            <p class="onb-hint">${_t('onb_s_mode_h')}</p>
            <div class="onb-field">${uiModeCardsHtml(collected.mode, 'onbPickMode')}</div>
        </div>`;
        footer.innerHTML = `<span></span><div class="onb-nav"><button id="onbNext">${_t('onb_mode_go')}</button></div>`;
        document.getElementById('onbNext').onclick = done;
    }
    window.onbPickMode = function (m, btn) {
        collected.mode = m;
        const box = btn && btn.closest('.ui-mode-cards');
        if (box) box.querySelectorAll('.ui-mode-card').forEach(b => { const on = b.dataset.uimode === m; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    };

    /* ---------- Formular-Schritte ---------- */
    const steps = [
        {
            key: 'name', icon: 'fa-user', get title() { return _t('onb_s_name_t'); }, get hint() { return _t('onb_s_name_h'); },
            render: () => `<input type="text" id="onb_name" placeholder="${_t('onb_name_ph')}" value="${collected.name || ''}">`,
            save: () => { const v = (document.getElementById('onb_name').value || '').trim(); if (v) collected.name = v; }
        },
        {
            key: 'workdays', icon: 'fa-calendar-week', get title() { return _t('onb_s_days_t'); }, get hint() { return _t('onb_s_days_h'); },
            render: () => { const cur = collected.workDays || (appData.settings.workDays || [1, 2, 3, 4, 5]).map(String); return `<div class="onb-week">${WEEK.map(([v, l]) => `<button type="button" class="onb-day ${cur.includes(v) ? 'on' : ''}" data-d="${v}" onclick="this.classList.toggle('on')">${_t(l)}</button>`).join('')}</div>`; },
            save: () => { const days = Array.from(body.querySelectorAll('.onb-day.on')).map(b => b.dataset.d); collected.workDays = days; }
        },
        {
            key: 'hours', icon: 'fa-business-time', get title() { return _t('onb_s_hours_t'); }, get hint() { return _t('onb_s_hours_h'); },
            render: () => `<div class="onb-row2"><label>${_t('tr_from')}<input type="time" id="onb_from" value="${collected.from || appData.settings.workDayStart || '08:00'}"></label><label>${_t('tr_to')}<input type="time" id="onb_to" value="${collected.to || appData.settings.timeTrackTo || '17:00'}"></label></div>`,
            save: () => { collected.from = document.getElementById('onb_from').value; collected.to = document.getElementById('onb_to').value; }
        },
        {
            key: 'break', icon: 'fa-mug-hot', get title() { return _t('onb_s_break_t'); }, get hint() { return _t('onb_s_break_h'); },
            render: () => { const st = appData.settings; const bf = collected.breakStart != null ? collected.breakStart : (st.breakStart || '12:00'); const bt = collected.breakEnd != null ? collected.breakEnd : (st.breakEnd || '13:00');
                return `<div class="onb-row2"><label>${_t('tr_from')}<input type="time" id="onb_bfrom" value="${bf}"></label><label>${_t('tr_to')}<input type="time" id="onb_bto" value="${bt}"></label></div><p class="onb-break-sum" id="onb_bsum"></p>`; },
            after: () => { const upd = () => { const a = wtHM(document.getElementById('onb_bfrom').value), b = wtHM(document.getElementById('onb_bto').value); const s = wtHM(collected.from || appData.settings.workDayStart), e = wtHM(collected.to || appData.settings.workDayEnd); const brk = (!isNaN(a) && !isNaN(b) && b > a) ? b - a : 0; const tgt = (!isNaN(s) && !isNaN(e) && e > s) ? (e - s - brk) / 60 : null; const el = document.getElementById('onb_bsum'); if (el) el.innerHTML = tgt !== null && tgt > 0 ? _tf('onb_break_sum', { h: ttNum(tgt) }) : ''; }; ['onb_bfrom', 'onb_bto'].forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener('input', upd); }); upd(); },
            save: () => { collected.breakStart = document.getElementById('onb_bfrom').value || ''; collected.breakEnd = document.getElementById('onb_bto').value || ''; }
        },
        {
            key: 'email', icon: 'fa-envelope', get title() { return _t('onb_s_email_t'); }, get hint() { return _t('onb_s_email_h'); },
            render: () => `<input type="email" id="onb_email" placeholder="${_t('onb_email_ph')}" value="${collected.email || appData.settings.notificationEmail || ''}">`,
            save: () => { const v = (document.getElementById('onb_email').value || '').trim(); if (v) collected.email = v; }
        },
        {
            /* Währung für Budgets und Kosten */
            key: 'currency', icon: 'fa-coins', get title() { return _t('set_currency'); }, get hint() { return _t('set_currency_desc'); },
            render: () => {
                const cur = collected.currency || getGlobalCurrency();
                return `<div class="onb-week onb-cur">${['CHF', 'EUR', 'USD'].map(c => `<button type="button" class="onb-day ${c === cur ? 'on' : ''}" data-cur="${c}" onclick="this.parentNode.querySelectorAll('.onb-day').forEach(b => b.classList.toggle('on', b === this))">${c}</button>`).join('')}</div>`;
            },
            save: () => { const b = body.querySelector('.onb-cur .onb-day.on'); if (b) collected.currency = b.dataset.cur; }
        },
        {
            /* Firmenlogo für PDF-, Word- und Excel-Exporte (gleiche Aufbereitung wie in den Einstellungen) */
            key: 'logo', icon: 'fa-image', get title() { return _t('set_logo'); }, get hint() { return _t('set_logo_desc'); },
            render: () => `<input type="file" id="onb_logo_file" accept="image/*" style="display:none;">
                <button type="button" class="secondary" id="onb_logo_btn"><i class="fas fa-upload"></i> ${_t('set_logo_choose')}</button>
                <div class="onb-logo-prev" id="onb_logo_prev"></div>`,
            after: () => {
                const prev = document.getElementById('onb_logo_prev'), inp = document.getElementById('onb_logo_file');
                const current = () => (collected.logo !== undefined ? collected.logo : appData.settings.companyLogo);
                const paint = () => {
                    const src = current();
                    prev.innerHTML = src
                        ? `<img src="${src}" alt=""><button type="button" class="secondary icon-btn" id="onb_logo_del" style="color:var(--danger);"><i class="fas fa-trash"></i> ${_t('delete')}</button>`
                        : `<span>${_t('no_file_chosen')}</span>`;
                    const del = document.getElementById('onb_logo_del'); if (del) del.onclick = () => { collected.logo = null; paint(); };
                };
                document.getElementById('onb_logo_btn').onclick = () => inp.click();
                inp.onchange = (ev) => {
                    const file = ev.target.files[0]; if (!file) return;
                    const reader = new FileReader();
                    reader.onload = (r) => {
                        const isJpeg = /jpe?g/i.test(file.type || '') || /\.jpe?g$/i.test(file.name || '');
                        normalizeLogoDataUrl(r.target.result, isJpeg).then(clean => { collected.logo = clean; paint(); })
                            .catch(() => { try { showToast(_t('logo_invalid'), 'error'); } catch (e) {} });
                    };
                    reader.readAsDataURL(file);
                    inp.value = '';
                };
                paint();
            },
            save: () => {}
        },
        {
            key: 'columns', icon: 'fa-table-columns', get title() { return _t('onb_s_cols_t'); }, get hint() { return _t('onb_s_cols_h'); },
            render: () => { const cur = collected.columns || (appData.statuses || []).filter(s => s.id !== 'done' && s.id !== PAUSED_STATUS_ID).map(s => s.title); return `<textarea id="onb_cols" rows="4" placeholder="${_t('onb_cols_ph')}">${cur.join('\n')}</textarea><div class="onb-fixed-col"><i class="fas fa-lock"></i> ${_t('col_completed')} <span>${_t('onb_system_default')}</span></div>`; },
            save: () => { const lines = (document.getElementById('onb_cols').value || '').split('\n').map(s => s.trim()).filter(Boolean); if (lines.length) collected.columns = lines; }
        },
        {
            key: 'stakeholders', icon: 'fa-users', get title() { return _t('onb_s_sh_t'); }, get hint() { return _t('onb_s_sh_h'); },
            render: () => { const cur = collected.stakeholders || (appData.stakeholders || []).map(s => s.name); return `<textarea id="onb_sh" rows="4" placeholder="${_t('onb_sh_ph')}">${cur.join('\n')}</textarea>`; },
            save: () => { const lines = (document.getElementById('onb_sh').value || '').split('\n').map(s => s.trim()).filter(Boolean); collected.stakeholders = lines; }
        },
        {
            key: 'buckets', icon: 'fa-layer-group', get title() { return _t('onb_s_bk_t'); }, get hint() { return _t('onb_s_bk_h'); },
            render: () => { const cur = collected.buckets || (appData.buckets || []); return `<textarea id="onb_buckets" rows="4" placeholder="${_t('onb_bk_ph')}">${cur.join('\n')}</textarea>`; },
            save: () => { const lines = (document.getElementById('onb_buckets').value || '').split('\n').map(s => s.trim()).filter(Boolean); collected.buckets = lines; }
        },
        {
            /* Ansicht-Modus – Standard Basic, jederzeit in den Einstellungen änderbar */
            key: 'mode', icon: 'fa-sliders', get title() { return _t('onb_s_mode_t'); }, get hint() { return _t('onb_s_mode_h'); },
            render: () => uiModeCardsHtml(collected.mode || 'basic', 'onbPickMode'),
            save: () => {}
        }
    ];

    function showStep() {
        const s = steps[stepIdx];
        setProgress((tour.length + stepIdx + 1) / (tour.length + steps.length));
        body.innerHTML = `<div class="onb-step">
            <div class="onb-step-ic"><i class="fas ${s.icon}"></i></div>
            <h2>${s.title}</h2>
            <p class="onb-hint">${s.hint}</p>
            <div class="onb-field">${s.render()}</div>
        </div>`;
        if (s.after) s.after();
        footer.innerHTML = `
            <button class="onb-skip" id="onbSkipStep">${_t('onb_skip')}</button>
            <div class="onb-nav">
                ${stepIdx > 0 ? `<button class="secondary" id="onbBack">${_t('onb_back')}</button>` : ''}
                <button id="onbNext">${stepIdx < steps.length - 1 ? _t('onb_next') : _t('onb_finish')}</button>
            </div>`;
        document.getElementById('onbSkipStep').onclick = () => next(true);
        document.getElementById('onbNext').onclick = () => next(false);
        const bk = document.getElementById('onbBack'); if (bk) bk.onclick = () => { stepIdx--; showStep(); };
    }

    function next(skip) {
        const s = steps[stepIdx];
        if (!skip) { try { s.save(); } catch (e) {} }
        if (stepIdx < steps.length - 1) { stepIdx++; showStep(); }
        else finishAll();
    }

    function startForm() { if (ov) ov.classList.remove('onb-touring'); stepIdx = 0; showStep(); }

    function finishAll() {
        applyCollected();
        appData.settings.onboardingCompleted = true;
        try { saveToLocal(true); }
        catch (e) { appData.settings.companyLogo = null; try { saveToLocal(true); showToast(_t('logo_too_large'), 'error'); } catch (e2) {} }
        if (ov) ov.remove();
        enterChosenMode();
        try { showToast(_t('onb_done')); } catch (e) {}
    }

    function applyCollected() {
        const st = appData.settings;
        if (collected.name) {
            appData.users = appData.users || [];
            appData.users.push({ id: generateId(), name: collected.name, avatar: '' });
        }
        if (collected.workDays) st.workDays = collected.workDays.map(Number).filter(n => !isNaN(n));
        if (collected.from) st.workDayStart = collected.from;
        if (collected.to) st.workDayEnd = collected.to;
        if (collected.breakStart !== undefined) { st.breakStart = collected.breakStart; st.breakEnd = collected.breakEnd || ''; st.breakMinutes = wtBreakMinutes({ breakStart: st.breakStart, breakEnd: st.breakEnd, breakMinutes: 0 }); }
        st.targetHoursPerDay = ttTargetHours();
        if (collected.email) st.notificationEmail = collected.email;
        if (collected.currency) st.currency = collected.currency;
        if (collected.logo !== undefined) st.companyLogo = collected.logo;
        if (collected.columns) {
            const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || ('col_' + Math.random().toString(36).slice(2, 6));
            const used = { done: 1 };
            const prevCols = appData.statuses || [];
            const cols = collected.columns.filter(title => slug(title) !== 'done').map(title => { let id = slug(title); while (used[id]) id += '_'; used[id] = 1; const prev = prevCols.find(s => s.id === id || s.title === title); return prev && prev.color ? { id, title, color: prev.color } : { id, title }; });
            /* „Abgeschlossen" bleibt als fester System-Standard immer erhalten (ID 'done'). */
            const prevDone = (appData.statuses || []).find(s => s.id === 'done');
            cols.push(prevDone || { id: 'done', title: 'Abgeschlossen' });
            const prevPaused = (appData.statuses || []).find(s => s.id === PAUSED_STATUS_ID);
            appData.statuses = cols.filter(c => (c.title || '').trim().toLowerCase() !== String(_t('status_paused')).toLowerCase() || c.id === 'done');
            if (prevPaused) appData.statuses.unshift(prevPaused);
            ensureFixedStatuses();
            ensureStatusColors();
        }
        if (collected.stakeholders) {
            appData.stakeholders = appData.stakeholders || [];
            const palette = ['#cca300', '#0F5FDC', '#1F9463', '#E8A317', '#7C6CE0', '#0E9BAA'];
            collected.stakeholders.forEach((name, i) => { if (!appData.stakeholders.some(s => s.name === name)) appData.stakeholders.push({ id: generateId(), name, color: palette[i % palette.length] }); });
        }
        if (collected.buckets) appData.buckets = collected.buckets.slice();
        /* Nach dem Onboarding standardmässig Basic – ausser der User hat anders gewählt */
        st.uiMode = collected.mode || 'basic';
    }

    function begin() {
        if (!shouldRun()) return;
        overlay();
        tourIdx = 0;
        showTour();
    }

    /* ---------- Demo-Daten (Marketing-PM: Briefe & Papiertragetaschen) ---------- */
    function generateDemoData() {
        const today = new Date();
        const iso = (d) => ttIso(d);
        const shift = (days) => { const d = new Date(today); d.setDate(d.getDate() + days); return iso(d); };
        const uid = (appData.users[0] && appData.users[0].id) || 'u1';

        appData.buckets = ['Design', 'Druck', 'Logistik', 'Kundenbetreuung'];
        const palette = ['#cca300', '#0F5FDC', '#1F9463', '#E8A317', '#7C6CE0', '#0E9BAA'];
        appData.stakeholders = [
            { id: generateId(), name: 'Papierwerk Nord GmbH', color: palette[0] },
            { id: generateId(), name: 'Bäckerei-Kette Korn & Co.', color: palette[1] },
            { id: generateId(), name: 'Boutique Lindenhof', color: palette[2] },
            { id: generateId(), name: 'Geschäftsleitung intern', color: palette[3] }
        ];
        const shId = (i) => appData.stakeholders[i].id;

        appData.projectStacks = [];
        appData.tasks = [];
        appData.timeLogs = [];
        appData.absences = [];

        /* Projektdefinitionen: relative Tage (zu heute) für Start/Ende je Aufgabe */
        const defs = [
            {
                name: 'Kampagne Papiertragetaschen Frühjahr', bucket: 'Design', sh: 0, budget: 18000,
                tasks: [
                    { t: 'Designkonzept & Motive', s: -58, e: -44, cl: ['Briefing auswerten', 'Moodboard erstellen', 'Motive skizzieren'] },
                    { t: 'Kundenfreigabe Design', s: -44, e: -36, cl: ['Präsentation vorbereiten', 'Freigabe einholen'], dep: 0 },
                    { t: 'Druckvorstufe & Proof', s: -36, e: -24, cl: ['Reinzeichnung', 'Andruck prüfen', 'Farbprofil abstimmen'], dep: 1 },
                    { t: 'Produktion & Druck', s: -24, e: -6, cl: ['Papier bestellen', 'Auflage drucken', 'Qualitätskontrolle'], dep: 2 },
                    { t: 'Auslieferung & Nachbereitung', s: -6, e: 12, cl: ['Versand koordinieren', 'Kundenfeedback einholen'], dep: 3 }
                ]
            },
            {
                name: 'Briefbogen-Redesign Geschäftskunden', bucket: 'Design', sh: 1, budget: 9500,
                tasks: [
                    { t: 'Analyse Bestandsbriefbögen', s: -52, e: -42, cl: ['Vorlagen sammeln', 'Schwachstellen notieren'] },
                    { t: 'Neuentwurf Layout', s: -42, e: -28, cl: ['Typografie festlegen', 'Rasterentwurf', 'Varianten anlegen'], dep: 0 },
                    { t: 'Testdruck & Abstimmung', s: -28, e: -14, cl: ['Musterdruck', 'Korrekturschleife'], dep: 1 },
                    { t: 'Rollout aller Vorlagen', s: -14, e: 8, cl: ['Vorlagen finalisieren', 'Übergabe an Kunde'], dep: 2 }
                ]
            },
            {
                name: 'Messeauftritt Verpackungsmesse', bucket: 'Logistik', sh: 3, budget: 24000,
                tasks: [
                    { t: 'Standkonzept', s: -30, e: -18, cl: ['Fläche planen', 'Materialien wählen'] },
                    { t: 'Werbemittel produzieren', s: -18, e: -2, cl: ['Muster-Tragetaschen drucken', 'Flyer gestalten', 'Roll-ups bestellen'], dep: 0 },
                    { t: 'Messe-Durchführung', s: 14, e: 18, cl: ['Standaufbau', 'Betreuung', 'Leads erfassen'], dep: 1 }
                ]
            },
            {
                name: 'Sonderedition Boutique-Tüten', bucket: 'Druck', sh: 2, budget: 6000,
                tasks: [
                    { t: 'Materialmuster beschaffen', s: -20, e: -10, cl: ['Papiersorten anfragen', 'Haptik-Muster prüfen'] },
                    { t: 'Veredelung abstimmen', s: -10, e: 6, cl: ['Heissfolie testen', 'Prägung abstimmen'], dep: 0 },
                    { t: 'Kleinauflage drucken', s: 6, e: 24, cl: ['Freigabe einholen', 'Auflage produzieren'], dep: 1 }
                ]
            }
        ];

        const activeSpans = []; /* für Buchungsverlauf: {taskId, s, e} vergangener/aktueller Aufgaben */

        defs.forEach(def => {
            const stackId = generateId();
            appData.projectStacks.push({ id: stackId, name: def.name, status: 'active', checklist: [], startDate: shift(def.tasks[0].s), dueDate: shift(def.tasks[def.tasks.length - 1].e), notes: '', history: '', assigneeId: uid, stakeholderId: shId(def.sh), bucket: def.bucket, predecessors: [], targetBudget: def.budget || null });
            const taskIds = [];
            def.tasks.forEach(tk => {
                const id = generateId();
                const sIso = shift(tk.s), eIso = shift(tk.e);
                const done = tk.e < -1;                 /* abgeschlossen, wenn Ende in der Vergangenheit */
                const inProg = tk.s <= 0 && tk.e >= 0;   /* läuft gerade */
                const status = done ? 'done' : (inProg ? 'inProgress' : 'todo');
                const preds = (tk.dep != null && taskIds[tk.dep]) ? [taskIds[tk.dep]] : [];
                /* Checkpunkte: vereinzelt mit Datum und Stundenangabe, damit Kalender,
                   Gantt und Auswertungen realistische Werte zeigen. */
                const clSpan = Math.max(1, tk.e - tk.s);
                const checklist = tk.cl.map((title, ci) => {
                    const cdone = done || (inProg && ci === 0);
                    const item = { id: generateId(), title, done: cdone, predecessors: [], dueDate: '', startDate: '', duration: 0, assigneeId: uid };
                    /* ungefähr jeder zweite Checkpunkt bekommt einen Termin */
                    if (ci % 2 === 0) {
                        const offset = tk.s + Math.round((clSpan / Math.max(1, tk.cl.length)) * ci);
                        const cDate = shift(offset);
                        const withTime = (ci % 4 === 0);          /* mal mit, mal ohne Uhrzeit */
                        const durMin = [90, 120, 180, 240][ci % 4];
                        const sched = computeChecklistSchedule(cDate, withTime ? '09:00' : '', durMin);
                        item.startDate = sched.startDate;
                        item.dueDate = sched.dueDate;
                        item.duration = sched.duration;
                        item.allDay = sched.allDay;
                    } else if (ci === 1 && tk.cl.length > 2) {
                        /* nur vereinzelt eine Aufwandsschätzung ohne Termin */
                        item.duration = 120;
                    }
                    return item;
                });
                /* Checkpunkt-Ketten: der zweite Punkt hängt am ersten */
                if (checklist.length > 1) checklist[1].predecessors = [checklist[0].id];
                if (checklist.length > 2 && tk.dep != null) checklist[2].predecessors = [checklist[1].id];
                const task = { id, projectName: tk.t, status, bucket: def.bucket, priority: (tk.dep == null ? 'high' : 'medium'), checklist, predecessors: preds, files: [], startDate: sIso, dueDate: eIso, spentTime: '0', estimatedTime: String(6 + tk.cl.length * 2), projectStackId: stackId, stakeholderId: shId(def.sh), assigneeId: uid, targetBudget: (tk.dep == null ? 3500 : null) };
                if (done) task.completedAt = ttParse(eIso).getTime();
                appData.tasks.push(task);
                taskIds.push(id);
                if (tk.s <= 0) activeSpans.push({ taskId: id, s: Math.max(tk.s, -60), e: Math.min(tk.e, 0) });
            });
        });

        /* Abwesenheiten: eine Urlaubswoche + zwei Kranktage in der Vergangenheit */
        const absDays = [];
        for (let k = -40; k <= -36; k++) { const d = shift(k); if (ttIsWorkDay(d)) { appData.absences.push({ id: generateId(), date: d, type: 'vacation', hours: ttTargetHours(), note: 'Frühjahrsurlaub', userId: uid }); absDays.push(d); } }
        [-22, -21].forEach(k => { const d = shift(k); if (ttIsWorkDay(d)) { appData.absences.push({ id: generateId(), date: d, type: 'sick', hours: ttTargetHours(), note: 'Erkältung', userId: uid }); absDays.push(d); } });

        /* 100% Buchungsverlauf: jeden vergangenen Arbeitstag mit dem Tagessoll füllen */
        const target = ttTargetHours();
        for (let k = -60; k <= 0; k++) {
            const d = shift(k);
            if (!ttIsWorkDay(d)) continue;
            if (absDays.includes(d)) continue;
            const active = activeSpans.filter(sp => sp.s <= k && sp.e >= k);
            if (!active.length) continue;
            let remaining = target;
            /* gleichmäßig auf die aktiven Aufgaben verteilen, in 0,25-Schritten */
            const per = Math.max(0.25, Math.round((target / active.length) * 4) / 4);
            active.forEach((sp, i) => {
                let h = (i === active.length - 1) ? remaining : Math.min(per, remaining);
                h = Math.round(h * 4) / 4;
                if (h <= 0) return;
                remaining = Math.round((remaining - h) * 4) / 4;
                appData.timeLogs.push({ id: generateId(), taskId: sp.taskId, hours: h, date: d, note: '' });
            });
        }

        /* spentTime je Aufgabe aus den Buchungen aktualisieren */
        appData.tasks.forEach(tk => {
            const sum = appData.timeLogs.filter(l => l.taskId === tk.id).reduce((a, l) => a + (parseFloat(l.hours) || 0), 0);
            tk.spentTime = String(Math.round(sum * 100) / 100);
        });

        /* Jede Kanban-Spalte soll mindestens eine Aufgabe zeigen (auch z. B. "Prüfung"). */
        try {
            const cols = appData.statuses.map(st => st.id);
            cols.forEach(colId => {
                if (appData.tasks.some(tk => tk.status === colId)) return;
                /* eine noch offene Aufgabe aus der am staerksten besetzten Spalte umhaengen */
                const counts = {};
                appData.tasks.forEach(tk => { counts[tk.status] = (counts[tk.status] || 0) + 1; });
                const donor = appData.tasks
                    .filter(tk => tk.status !== colId && (counts[tk.status] || 0) > 1)
                    .sort((a, b) => (counts[b.status] || 0) - (counts[a.status] || 0))[0];
                if (donor) donor.status = colId;
            });
        } catch (e) { console.warn('Demo: Spaltenverteilung', e); }

        /* Stundensätze der Beteiligten (Basis für alle Budgetauswertungen) */
        if (appData.users[0]) appData.users[0].hourlyRate = 95;
        appData.users.slice(1).forEach((u, i) => { u.hourlyRate = [110, 85, 120][i % 3]; });
        appData.settings.defaultHourlyRate = 90;
        appData.settings.currency = appData.settings.currency || 'EUR';
        appData.settings.monthlyBudget = 12000;

        /* Eine projektübergreifende Abhängigkeit, damit die Abhängigkeits-Ansicht Ketten zeigt */
        try {
            const messe = appData.tasks.find(x => x.projectName === 'Werbemittel produzieren');
            const druck = appData.tasks.find(x => x.projectName === 'Produktion & Druck');
            if (messe && druck && !messe.predecessors.includes(druck.id)) messe.predecessors.push(druck.id);
        } catch (e) {}

        /* Einzelaufgabe ohne Stack – mit eigenem Budget */
        appData.tasks.push({
            id: generateId(), projectName: 'Jahresplanung Materialeinkauf', status: 'todo',
            bucket: 'Kundenbetreuung', priority: 'medium', projectStackId: '',
            stakeholderId: shId(3), assigneeId: uid,
            startDate: shift(3), dueDate: shift(21), spentTime: '0', estimatedTime: '16',
            targetBudget: 4200, predecessors: [], files: [],
            checklist: (function () {
                const a = { id: generateId(), title: 'Bedarf erheben', done: false, predecessors: [], assigneeId: uid };
                const sched = computeChecklistSchedule(shift(5), '09:00', 180);
                a.startDate = sched.startDate; a.dueDate = sched.dueDate; a.duration = sched.duration; a.allDay = sched.allDay;
                const b = { id: generateId(), title: 'Angebote vergleichen', done: false, predecessors: [a.id], assigneeId: uid, startDate: '', dueDate: '', duration: 240 };
                return [a, b];
            })()
        });
    }

    /* Nach dem ersten Rendern starten */
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(begin, 400));
    else setTimeout(begin, 400);

    /* Manueller Neustart (z. B. aus den Einstellungen) */
    window.startOnboarding = function () { if (!ov || !document.body.contains(ov)) { overlay(); } tourIdx = 0; showTour(); };
})();
