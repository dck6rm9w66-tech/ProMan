/* ProMan · Einstellungen: Allgemein, Benutzer, Status, Presets, Theme */

function toggleTheme() { 
    document.documentElement.setAttribute('data-theme', document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); 
    applyStoredThemeOnInit();
}

function changePrimaryColor(color) { 
    document.documentElement.style.setProperty('--primary-color', color); 
    /* Werkstatt-Gold nutzt den exakt gewünschten Hover-Ton */
    const hover = (color.toLowerCase() === '#cca300') ? '#856a23' : adjustColor(color, -20);
    document.documentElement.style.setProperty('--primary-hover', hover); 
    let rgb = hexToRgb(color);
    document.documentElement.style.setProperty('--primary-light', `rgba(${rgb}, 0.1)`);
    document.documentElement.style.setProperty('--primary-lightest', `rgba(${rgb}, 0.05)`);
    appData.customColor = color; 
}

// --- 5. SETTINGS & INLINE EDITING LOGIC ---
function switchSettingsTab(tabId, btn) {
    if(!btn) btn = document.querySelector(`button[onclick*="${tabId}"]`);
    document.querySelectorAll('#settingsModal .modal-tab-btn').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('#settingsModal .modal-tab-content').forEach(el => { el.style.display = 'none'; el.classList.remove('active'); });
    if(btn) btn.classList.add('active'); 
    const target = document.getElementById(tabId);
    if(target) { 
        target.classList.add('active'); 
        target.style.display = (tabId === 'set-theme') ? 'flex' : 'block'; 
    }
    /* Workflow-Tab: immer in der Listenansicht betreten und neu zeichnen */
}

/*
 * Normalisiert ein hochgeladenes Logo: skaliert es auf eine sinnvolle Groesse herunter
 * und wandelt es einheitlich in PNG um. Das ist noetig, weil
 *  - grosse JPGs als Base64 den localStorage sprengen (Speichern schlaegt fehl, Logo verschwindet),
 *  - die PDF-Einbettung ein einheitliches Format erwartet.
 * Transparenz bleibt erhalten, JPG-Fotos werden auf weissem Grund gerendert.
 */
function normalizeLogoDataUrl(dataUrl, isJpeg) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = function () {
            try {
                const maxW = 600, maxH = 300;
                let w = img.naturalWidth || img.width || 1;
                let h = img.naturalHeight || img.height || 1;
                const sc = Math.min(1, maxW / w, maxH / h);
                const cv = document.createElement('canvas');
                cv.width = Math.max(1, Math.round(w * sc));
                cv.height = Math.max(1, Math.round(h * sc));
                const ctx = cv.getContext('2d');
                if (isJpeg) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height); }
                ctx.drawImage(img, 0, 0, cv.width, cv.height);
                resolve(cv.toDataURL('image/png'));
            } catch (err) { resolve(dataUrl); }
        };
        img.onerror = () => reject(new Error('image decode failed'));
        img.src = dataUrl;
    });
}

function handleLogoUpload(e) {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = function (ev) {
        const isJpeg = /jpe?g/i.test(file.type || '') || /\.jpe?g$/i.test(file.name || '');
        normalizeLogoDataUrl(ev.target.result, isJpeg).then(function (clean) {
            appData.settings.companyLogo = clean;
            renderLogoPreview();
            try { saveToLocal(); showToast(t('logo_saved')); }
            catch (err) { showToast(t('logo_too_large'), 'error'); }
        }).catch(function () { showToast(t('logo_invalid'), 'error'); });
    };
    reader.readAsDataURL(file);
    e.target.value = '';   /* gleiche Datei erneut waehlbar */
}

function renderLogoPreview() {
    const container = document.getElementById('logo_preview_container');
    if (!container) return;                     /* Bereich (noch) nicht im DOM */
    if (appData.settings.companyLogo) {
        container.innerHTML = `<img src="${appData.settings.companyLogo}" style="max-height:60px; max-width:200px; border:1px solid var(--border-color); border-radius:4px; display:block;"><button class="secondary icon-btn" style="color:var(--danger); margin-top:5px;" onclick="appData.settings.companyLogo=null; renderLogoPreview(); saveToLocal();"><i class="fas fa-trash"></i> ${t('delete')}</button>`;
    } else {
        container.innerHTML = `<span style="font-size:11px; color:var(--text-muted);">${t('no_file_chosen')}</span>`;
    }
}

function openSettings() {
    try { renderOpenHelperSettings(); } catch (e) {}
    try { if (typeof renderAiPanel === 'function') renderAiPanel(); } catch (e) {} 
    try { if (typeof guideSyncSetting === 'function') guideSyncSetting(); } catch (e) {}
    document.getElementById('settingsModal').classList.add('active'); 
    try { pmUpdateInstallRow(); } catch (e) {}
    renderLogoPreview();
    document.getElementById('set_language').value = appData.settings.language || 'de';

    const _ch = appData.settings.notificationChannels || {};
    ['overdue','dueToday','reminder1','reminder2','system'].forEach(ev => {
        ['bell','toast','modal','push','email'].forEach(ch => {
            const el = document.getElementById(`nc_${ev}_${ch}`);
            if(el) el.checked = (_ch[ev] && _ch[ev][ch]) === true;
        });
    });
    document.getElementById('set_notif_email').value = appData.settings.notificationEmail || '';
    
    const _rem = appData.settings.reminders || [{active:false,value:1,unit:'days'},{active:false,value:1,unit:'days'}];
    if(_rem[0]){ document.getElementById('set_r1_active').checked = _rem[0].active; document.getElementById('set_r1_val').value = _rem[0].value; document.getElementById('set_r1_unit').value = _rem[0].unit; }
    if(_rem[1]){ document.getElementById('set_r2_active').checked = _rem[1].active; document.getElementById('set_r2_val').value = _rem[1].value; document.getElementById('set_r2_unit').value = _rem[1].unit; }

    const _sc = appData.settings.shortcuts || { newTask:'t', newStack:'s', search:'k' };
    document.getElementById('set_sc_newTask').value = (_sc.newTask || 't').toUpperCase();
    document.getElementById('set_sc_newStack').value = (_sc.newStack || 's').toUpperCase();
    document.getElementById('set_sc_search').value = (_sc.search || 'k').toUpperCase();

    const adComp = appData.settings.autoDelete || { unit:'never', value:30 };
    document.getElementById('set_ad_comp_unit').value = adComp.unit;
    document.getElementById('set_ad_comp_val').value = adComp.value;
    document.getElementById('set_ad_comp_val').style.display = adComp.unit === 'never' ? 'none' : 'block';

    const adTrash = appData.settings.trashAutoDelete || { unit:'never', value:30 };
    document.getElementById('set_ad_trash_unit').value = adTrash.unit;
    document.getElementById('set_ad_trash_val').value = adTrash.value;
    document.getElementById('set_ad_trash_val').style.display = adTrash.unit === 'never' ? 'none' : 'block';
    
    const wDays = appData.settings.workDays || [1, 2, 3, 4, 5];
    document.querySelectorAll('.workday-cb').forEach(cb => { cb.checked = wDays.includes(parseInt(cb.value)); });
    
    document.getElementById('set_wd_start').value = appData.settings.workDayStart || '08:00';
    document.getElementById('set_wd_end').value = appData.settings.workDayEnd || '17:00';

    { const st = appData.settings; const bf = document.getElementById('set_break_from'), bt = document.getElementById('set_break_to'), bm = document.getElementById('set_break_min');
      if (bf) bf.value = st.breakStart || ''; if (bt) bt.value = st.breakEnd || ''; if (bm) bm.value = Math.round(wtBreakMinutes(st)) || 0; wtUpdateSum(); }
    const _tfEl = document.getElementById('set_track_from');
    if(_tfEl) _tfEl.value = appData.settings.timeTrackFrom || '';

    const activeTabBtn = document.querySelector('#settingsModal .modal-tab-btn.active') || document.querySelector('#settingsModal .modal-tab-btn');
    if(activeTabBtn){ const oc = activeTabBtn.getAttribute('onclick') || ''; const tabIdMatch = oc.match(/'([^']+)'/); if(tabIdMatch) switchSettingsTab(tabIdMatch[1], activeTabBtn); }
    
    /* Workflow-Bereich immer frisch in der Listenansicht öffnen */
    window.wfEditorActive = false;
    renderSettings(); renderWorkflows();
}

function closeSettings() { 
    document.getElementById('settingsModal').classList.remove('active'); 
    
    const newLang = document.getElementById('set_language').value;
    let langChanged = false;
    if(appData.settings.language !== newLang) { appData.settings.language = newLang; langChanged = true; }

    if(!appData.settings.notificationChannels) appData.settings.notificationChannels = {};
    ['overdue','dueToday','reminder1','reminder2','system'].forEach(ev => {
        if(!appData.settings.notificationChannels[ev]) appData.settings.notificationChannels[ev] = {};
        ['bell','toast','modal','push','email'].forEach(ch => {
            const el = document.getElementById(`nc_${ev}_${ch}`);
            appData.settings.notificationChannels[ev][ch] = el ? el.checked : false;
        });
    });
    appData.settings.notificationEmail = (document.getElementById('set_notif_email').value || '').trim();

    const anyPushEnabled = ['overdue','dueToday','reminder1','reminder2','system'].some(ev => appData.settings.notificationChannels[ev] && appData.settings.notificationChannels[ev].push);
    if(anyPushEnabled) requestPushPermission();

    appData.settings.notifyOverdue   = appData.settings.notificationChannels.overdue.bell;
    appData.settings.notifyDueToday  = appData.settings.notificationChannels.dueToday.bell;
    appData.settings.pushNotifications  = ['overdue','dueToday','reminder1','reminder2'].some(ev => appData.settings.notificationChannels[ev].push);
    appData.settings.pushSystemMessages = appData.settings.notificationChannels.system.push;
    
    let wDays = [];
    document.querySelectorAll('.workday-cb').forEach(cb => { if(cb.checked) wDays.push(parseInt(cb.value)); });
    if(wDays.length === 0) wDays = [1, 2, 3, 4, 5]; 
    appData.settings.workDays = wDays;
    
    appData.settings.workDayStart = document.getElementById('set_wd_start').value || '08:00';
    appData.settings.workDayEnd = document.getElementById('set_wd_end').value || '17:00';

    { const st = appData.settings; const f = wtReadForm();
      st.breakStart = f.breakStart; st.breakEnd = f.breakEnd; st.breakMinutes = f.breakMinutes;
      st.targetHoursPerDay = ttTargetHours();   /* Altfeld synchron halten */ }
    const _tfSave = document.getElementById('set_track_from');
    if(_tfSave) appData.settings.timeTrackFrom = _tfSave.value || '';
    
    appData.settings.reminders[0] = { active: document.getElementById('set_r1_active').checked, value: document.getElementById('set_r1_val').value, unit: document.getElementById('set_r1_unit').value };
    appData.settings.reminders[1] = { active: document.getElementById('set_r2_active').checked, value: document.getElementById('set_r2_val').value, unit: document.getElementById('set_r2_unit').value };

    appData.settings.shortcuts.newTask = document.getElementById('set_sc_newTask').value.toLowerCase() || 'n';
    appData.settings.shortcuts.newStack = document.getElementById('set_sc_newStack').value.toLowerCase() || 'p';
    appData.settings.shortcuts.search = document.getElementById('set_sc_search').value.toLowerCase() || 'k';

    appData.settings.autoDelete = { unit: document.getElementById('set_ad_comp_unit').value, value: parseInt(document.getElementById('set_ad_comp_val').value) || 30 };
    appData.settings.trashAutoDelete = { unit: document.getElementById('set_ad_trash_unit').value, value: parseInt(document.getElementById('set_ad_trash_val').value) || 30 };

    saveToLocal(); updateShortcutUI(); renderSidebar(); 
    if(langChanged) { applyTranslations(); renderView(); showToast(t('toast_saved')); } else { renderView(); showToast(t('toast_saved')); }
}

function moveViewConfig(index, dir) {
    const arr = appData.settings.views;
    if (index + dir >= 0 && index + dir < arr.length) {
        const temp = arr[index]; arr[index] = arr[index + dir]; arr[index + dir] = temp; renderSettings();
    }
}
function toggleViewVisibility(id, isHidden) { const v = appData.settings.views.find(x => x.id === id); if(v) { v.hidden = isHidden; saveToLocal(); renderSettings(); } }

function editSetting(el, type, idOrOldName) {
    if(el.querySelector('input')) return; const oldText = el.innerText;
    el.innerHTML = `<input type="text" value="${oldText}" style="width:100%; padding:4px; margin:0; height:auto;" onblur="saveInlineSetting(this, '${type}', '${idOrOldName}', '${oldText}')" onkeypress="if(event.key==='Enter') this.blur()">`;
    el.querySelector('input').focus();
}
function saveInlineSetting(input, type, id, oldText) {
    const newVal = input.value.trim();
    if(!newVal || newVal === oldText) { renderSettings(); return; }
    if(type === 'status') { appData.statuses.find(s=>s.id===id).title = newVal; }
    if(type === 'sh') { appData.stakeholders.find(s=>s.id===id).name = newVal; }
    if(type === 'user') { appData.users.find(s=>s.id===id).name = newVal; }
    if(type === 'view') { appData.settings.views.find(v=>v.id===id).name = newVal; }
    if(type === 'bucket') {
        const idx = appData.buckets.indexOf(oldText); if(idx > -1) appData.buckets[idx] = newVal;
        appData.tasks.forEach(t_obj => { if(t_obj.bucket === oldText) t_obj.bucket = newVal; });
        appData.projectStacks.forEach(s => { if(s.bucket === oldText) s.bucket = newVal; });
        if(activeFilters.bucket.includes(oldText)) { activeFilters.bucket = activeFilters.bucket.filter(v => v !== oldText); activeFilters.bucket.push(newVal); }
    }
    saveToLocal(); renderSettings(); showToast(t('toast_saved'));
}
/* Optionale E-Mail-Adresse eines Stakeholders (für «E-Mail an Stakeholder» in Workflows und KI-Berichten) */
function updateShEmail(id, el) {
    const sh = appData.stakeholders.find(s => s.id === id); if (!sh) return;
    const v = String(el.value || '').trim();
    if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { el.classList.add('is-invalid'); showToast(_t('sh_email_bad'), 'warning'); return; }
    el.classList.remove('is-invalid'); el.value = v;
    if ((sh.email || '') === v) return;
    if (v) sh.email = v; else delete sh.email;
    saveToLocal(true); showToast(t('toast_saved'));
}
function updateShColor(id, color) { const sh = appData.stakeholders.find(s => s.id === id); if(sh) { sh.color = color; saveToLocal(); } }
function updateUserAvatar(id, val) { const u = appData.users.find(s => s.id === id); if(u) { u.avatar = val; saveToLocal(); renderSettings(); } }
/* Einstellungen: Arbeitszeit & Pause – Formular lesen, Länge ↔ von/bis abgleichen, Summe anzeigen */
function wtReadForm() {
    const v = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
    const bf = v('set_break_from'), bt = v('set_break_to');
    const len = parseFloat(v('set_break_min'));
    return { workDayStart: v('set_wd_start') || '08:00', workDayEnd: v('set_wd_end') || '17:00',
             breakStart: bf, breakEnd: bt, breakMinutes: (!isNaN(len) && len > 0) ? Math.round(len) : 0 };
}
function wtMinToHM(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function wtFormChanged(src) {
    const bf = document.getElementById('set_break_from'), bt = document.getElementById('set_break_to'), bm = document.getElementById('set_break_min');
    if (bf && bt && bm) {
        const a = wtHM(bf.value), b = wtHM(bt.value), len = parseFloat(bm.value);
        if ((src === 'from' || src === 'to') && !isNaN(a) && !isNaN(b) && b > a) bm.value = b - a;
        else if (src === 'from' && !isNaN(a) && isNaN(b) && len > 0) bt.value = wtMinToHM(a + len);
        else if (src === 'len' && !isNaN(a) && len > 0) bt.value = wtMinToHM(a + len);
        else if (src === 'len' && !(len > 0)) { bf.value = ''; bt.value = ''; }
    }
    wtUpdateSum();
}
function wtUpdateSum() {
    const el = document.getElementById('set_wt_sum'); if (!el) return;
    const f = wtReadForm();
    const tgt = wtTargetMinutes(f);
    const brk = wtBreakMinutes(f);
    const hrs = isNaN(tgt) || tgt <= 0 ? null : tgt / 60;
    el.classList.toggle('is-bad', hrs === null);
    el.innerHTML = hrs === null
        ? `<i class="fas fa-triangle-exclamation"></i> ${_t('wt_sum_bad')}`
        : `<span class="wt-sum-lbl">${_t('wt_sum_lbl')}</span><b>${ttNum(hrs)} h</b><span class="wt-sum-calc">${_tf(brk > 0 ? 'wt_sum_calc' : 'wt_sum_calc_nb', { a: f.workDayStart, b: f.workDayEnd, m: Math.round(brk) })}</span>`;
}
function changeCurrentUser(id) {
    if (acEnabled()) { const sel = document.getElementById('set_current_user'); if (sel) sel.value = acCurUid(); acOpenLock(id, { cancelable: true }); return; } appData.settings.currentUserId = id; saveToLocal(); showToast(t('toast_saved')); }

function renderSettings() {
    try { renderMyAccess(); const _sa = document.getElementById('set-access'); if (_sa && _sa.classList.contains('active')) renderAccessPanel(); } catch (e) {}
    let vHtml = `<tr><th width="40">${_t('set_views_show')}</th><th>${_t('set_views_name')}</th><th width="100">${_t('set_views_order')}</th></tr>`;
    const settingsViews = appData.settings.views.filter(v => v.id !== 'schedule' && v.id !== 'timeline');
    settingsViews.forEach((v, i) => {
        const isChecked = !v.hidden ? 'checked' : '';
        let viewName = v.name; const defaultMatch = defaultViews.find(dv => dv.id === v.id);
        if (defaultMatch && v.name === defaultMatch.name) viewName = t('view_' + v.id);
        
        vHtml += `<tr>
            <td style="text-align:center;"><input type="checkbox" ${isChecked} onchange="toggleViewVisibility('${v.id}', !this.checked)" style="margin:0; cursor:pointer;"></td>
            <td style="${v.hidden ? 'opacity:0.5;' : ''}" data-label="${_t('dl_sidebarname')}"><i class="fas ${v.icon}" style="margin-right:8px; color:var(--text-muted)"></i> <span class="editable-cell" ondblclick="editSetting(this, 'view', '${v.id}')" title="${_t('dblclick_rename')}">${viewName}</span></td>
            <td data-label="${_t('dl_reihenfolge')}">
                <button class="secondary icon-btn" onclick="moveViewConfig(${i}, -1)"><i class="fas fa-arrow-up"></i></button>
                <button class="secondary icon-btn" onclick="moveViewConfig(${i}, 1)"><i class="fas fa-arrow-down"></i></button>
            </td>
        </tr>`;
    });
    document.getElementById('settings_views_table').innerHTML = vHtml;

    // drag-and-drop Version der Status Spalten-Tabelle
    let stHtml = `<tr><th width="30"></th><th>${t('title')}</th><th width="50">${t('color')}</th><th width="60">${t('action')}</th></tr>`;
    appData.statuses.forEach((s, i) => { 
        const isDoneCol = s.id === 'done' || s.id === PAUSED_STATUS_ID;
        const titleStr = isDoneCol ? statusTitle(s) + ' (System)' : s.title;
        const editStr = isDoneCol ? `<span style="opacity:0.6">${titleStr}</span>` : `<span class="editable-cell" ondblclick="editSetting(this, 'status', '${s.id}')" title="${_t('dblclick_edit')}">${s.title}</span>`;
        const delBtn = isDoneCol ? '' : `<button class="secondary icon-btn" style="color:var(--danger); margin-left:auto;" onclick="deleteStatus('${s.id}')"><i class="fas fa-trash"></i></button>`;
        const colorCell = `<input type="color" value="${getStatusColor(s)}" onchange="updateStatusColor('${s.id}', this.value)" style="width:40px; height:30px; padding:0; cursor:pointer;" title="${_t('col_color_title')}">`;
        
        stHtml += `<tr class="draggable-item" draggable="true" ondragstart="event.dataTransfer.setData('text/plain', '${i}'); event.dataTransfer.setData('type', 'settings-status');" ondragover="handleCardDragOver(event, this, false)" ondragleave="handleCardDragLeave(this)" ondrop="handleSettingsStatusDrop(event, this, ${i})">
            <td data-label="${_t('dl_drag')}" style="vertical-align: middle; padding-left:10px;"><i class="fas fa-grip-vertical" style="color:var(--text-muted); cursor:grab;"></i></td>
            <td data-label="${_t('dl_titel')}" style="vertical-align: middle;">${editStr}</td>
            <td data-label="${_t('dl_farbe')}" style="vertical-align: middle;">${colorCell}</td>
            <td data-label="${_t('dl_aktion')}" style="flex-direction:row; vertical-align: middle;">${delBtn}</td>
        </tr>`; 
    });
    document.getElementById('settings_status_table').innerHTML = stHtml;
    
    let shHtml = `<tr><th>${t('name')}</th><th style="width:46%;">${_t('sh_email')}</th><th width="60">${t('color')}</th><th width="60">${t('action')}</th></tr>`;
    appData.stakeholders.forEach(sh => {
        shHtml += `<tr><td data-label="${_t('dl_name')}"><span class="editable-cell" ondblclick="editSetting(this, 'sh', '${sh.id}')">${sh.name}</span></td><td data-label="${_t('sh_email')}"><input type="email" class="sh-email" value="${escapeHtml(sh.email || '')}" placeholder="${escapeHtml(_t('sh_email_ph'))}" onchange="updateShEmail('${sh.id}', this)" style="margin:0; padding:4px 6px; font-size:12px; width:100%; min-width:0;"></td><td data-label="${_t('dl_farbe')}"><input type="color" value="${sh.color}" onchange="updateShColor('${sh.id}', this.value)" style="width:40px; height:30px; padding:0; cursor:pointer;"></td><td data-label="${_t('dl_aktion')}" style="flex-direction:row;"><button class="secondary icon-btn" style="color:var(--danger); margin-left:auto;" onclick="deleteStakeholder('${sh.id}')"><i class="fas fa-trash"></i></button></td></tr>`;
    });
    document.getElementById('settings_sh_table').innerHTML = shHtml;

    
    let bHtml = ''; appData.buckets.forEach((b, _bi) => { const _bc = getBucketColor(b); bHtml += `<span class="badge" style="display:inline-flex; align-items:center; gap:8px; background:var(--border-color); color:var(--text-main); font-size:13px; font-weight:normal; padding:6px 10px;"><input type="color" value="${_bc}" title="${_t('color_for')} ${b}" onchange="setBucketColor('${b.replace(/'/g,"\\'")}', this.value)" style="width:22px; height:22px; padding:0; border:1px solid var(--border-color); border-radius:5px; cursor:pointer; background:transparent;"><span class="editable-cell" ondblclick="editSetting(this, 'bucket', '${b}')">${b}</span> <i class="fas fa-times" style="margin-left:4px; cursor:pointer; color:var(--danger);" onclick="deleteBucket('${b}')"></i></span>`; });
    document.getElementById('settings_bucket_list').innerHTML = bHtml;


    let usrHtml = `<tr><th width="40">${t('image')}</th><th>${t('name')}</th><th>${t('avatar_url')}</th><th width="110">${t('hourly_rate_short')}</th><th width="60">${t('action')}</th></tr>`;
    appData.users.forEach(u => {
        const rate = (u.hourlyRate !== undefined && u.hourlyRate !== null && u.hourlyRate !== '') ? u.hourlyRate : '';
        usrHtml += `<tr><td data-label="${_t('dl_bild')}">${getAvatarHtml(u.id)}</td><td data-label="${_t('dl_name')}"><span class="editable-cell" ondblclick="editSetting(this, 'user', '${u.id}')">${u.name}</span></td>
            <td data-label="${_t('dl_url')}"><input type="text" value="${u.avatar}" onchange="updateUserAvatar('${u.id}', this.value)" style="margin:0; padding:4px; font-size:11px; width:100%;"></td>
            <td data-label="${t('hourly_rate_short')}"><input type="number" min="0" step="0.5" value="${rate}" placeholder="0.00" onchange="updateUserHourlyRate('${u.id}', this.value)" style="margin:0; padding:4px; font-size:11px; width:100%; text-align:right;"></td>
            <td data-label="${_t('dl_aktion')}" style="flex-direction:row;">${u.id !== appData.settings.currentUserId ? `<button class="secondary icon-btn" style="color:var(--danger); margin-left:auto;" onclick="deleteUser('${u.id}')"><i class="fas fa-trash"></i></button>` : ''}</td></tr>`;
    });
    document.getElementById('settings_users_table').innerHTML = usrHtml;

    const dhr = document.getElementById('set_default_hourly_rate');
    if (dhr) dhr.value = (appData.settings.defaultHourlyRate !== undefined && appData.settings.defaultHourlyRate !== null) ? appData.settings.defaultHourlyRate : '';

    const curSel = document.getElementById('set_currency');
    if (curSel) curSel.value = getGlobalCurrency();

    let curOpts = ''; appData.users.forEach(u => { curOpts += `<option value="${u.id}" ${u.id===appData.settings.currentUserId?'selected':''}>${u.name}</option>`; });
    document.getElementById('set_current_user').innerHTML = curOpts;
}
function getStatusColor(s) {
    if (s && s.color) return s.color;
    if (s && s.id === 'done') return '#1F9463';
    if (s && s.id === PAUSED_STATUS_ID) return '#8A939E';
    return '#333B44';
}
/* Kanban-Spalten bekommen zufällig unterschiedliche Farben. Grün bleibt „Abgeschlossen" vorbehalten;
   das frühere Einheitsgrau (#333B44) gilt als „keine Farbe gewählt" und wird ebenfalls ersetzt.
   Einmal vergeben, wird die Farbe gespeichert und ist über die Einstellungen änderbar. */
const STATUS_PALETTE = ['#0F5FDC', '#E8A317', '#7C6CE0', '#0E9BAA', '#D9342B', '#C2185B', '#B96A2B', '#5E7CE2', '#cca300', '#8E24AA', '#F4511E', '#3949AB', '#00838F', '#AD1457'];
const STATUS_DEFAULT_GREY = '#333b44';
function pickStatusColor(usedColors) {
    const used = (usedColors || []).map(c => String(c || '').toLowerCase());
    const free = STATUS_PALETTE.filter(c => !used.includes(c.toLowerCase()));
    const pool = free.length ? free : STATUS_PALETTE;
    return pool[Math.floor(Math.random() * pool.length)];
}
function ensureStatusColors() {
    let changed = false;
    const list = appData.statuses || [];
    const isUnset = (c) => !c || String(c).toLowerCase() === STATUS_DEFAULT_GREY;
    const used = list.filter(s => s.id !== 'done' && s.id !== PAUSED_STATUS_ID && !isUnset(s.color)).map(s => s.color);
    list.forEach(s => {
        if (s.id === 'done' || s.id === PAUSED_STATUS_ID || !isUnset(s.color)) return;
        s.color = pickStatusColor(used); used.push(s.color); changed = true;
    });
    return changed;
}
function updateStatusColor(id, color) {
    const s = appData.statuses.find(x => x.id === id);
    if (s) { s.color = color; saveToLocal(true); renderView(); }
}

function addStatus() { const n = document.getElementById('new_status_name').value.trim(); if(n) { appData.statuses.push({ id: generateId(), title: n, color: pickStatusColor(appData.statuses.map(s => s.color)) }); document.getElementById('new_status_name').value = ''; renderSettings(); } }
function deleteStatus(id) { if(id === 'done' || id === PAUSED_STATUS_ID) return showToast(_t('err_system_col'), 'error'); const _snap = undoSemantic(); const _st = appData.statuses.find(s => s.id === id); appData.statuses = appData.statuses.filter(s => s.id !== id); renderSettings(); pmUndoToast(_tf('status_deleted', { n: _st ? (_st.name || '') : '' }), _snap); }
function addStakeholder() { const n = document.getElementById('new_sh_name').value.trim();
    const mEl = document.getElementById('new_sh_email'), m = mEl ? mEl.value.trim() : '';
    if (n && m && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) { mEl.classList.add('is-invalid'); showToast(_t('sh_email_bad'), 'warning'); return; }
    /* Farbe wird wie bei Status/Buckets nicht vorab abgefragt: die nächste noch freie Palettenfarbe,
       änderbar über das Farbfeld in der Tabelle. */
    const used = (appData.stakeholders || []).map(x => String(x.color || '').toLowerCase());
    const c = colors16.find(col => !used.includes(col.toLowerCase())) || colors16[(appData.stakeholders || []).length % colors16.length];
    if(n) { const sh = { id: generateId(), name: n, color: c }; if (m) sh.email = m; appData.stakeholders.push(sh); document.getElementById('new_sh_name').value = ''; if (mEl) { mEl.value = ''; mEl.classList.remove('is-invalid'); } renderSettings(); } }
function deleteStakeholder(id) { const _snap = undoSemantic(); const _sh = appData.stakeholders.find(s => s.id === id); appData.stakeholders = appData.stakeholders.filter(s => s.id !== id); renderSettings(); pmUndoToast(_tf('sh_deleted', { n: _sh ? _sh.name : '' }), _snap); }
/* Bucket-Farben: benutzerdefiniert in appData.settings.bucketColors, sonst stabile Palette */
const BUCKET_PALETTE = ['#cca300', '#0F5FDC', '#1F9463', '#E8A317', '#7C6CE0', '#0E9BAA', '#D9342B', '#B96A2B', '#C2185B', '#5E7CE2'];
function getBucketColor(name) {
    if (!appData.settings) appData.settings = {};
    const map = appData.settings.bucketColors || {};
    if (map[name]) return map[name];
    const idx = (appData.buckets || []).indexOf(name);
    if (idx >= 0) return BUCKET_PALETTE[idx % BUCKET_PALETTE.length];
    let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffffffff;
    return BUCKET_PALETTE[Math.abs(h) % BUCKET_PALETTE.length];
}
function setBucketColor(name, color) {
    if (!appData.settings.bucketColors) appData.settings.bucketColors = {};
    appData.settings.bucketColors[name] = color;
    saveToLocal();
    showToast(t('toast_saved'));
}

function addBucket() { const n = document.getElementById('new_bucket_name').value.trim(); if(n && !appData.buckets.includes(n)) { appData.buckets.push(n); document.getElementById('new_bucket_name').value = ''; renderSettings(); } }
function deleteBucket(name) { const _snap = undoSemantic(); appData.buckets = appData.buckets.filter(b => b !== name); renderSettings(); pmUndoToast(_tf('bucket_deleted', { n: name }), _snap); }
function addUser() { const n = document.getElementById('new_user_name').value.trim(); const a = document.getElementById('new_user_avatar').value.trim(); const r = document.getElementById('new_user_rate') ? document.getElementById('new_user_rate').value : ''; if(n) { appData.users.push({ id: generateId(), name: n, avatar: a, hourlyRate: (r !== '' ? parseFloat(r) : null) }); document.getElementById('new_user_name').value = ''; document.getElementById('new_user_avatar').value = ''; if(document.getElementById('new_user_rate')) document.getElementById('new_user_rate').value = ''; renderSettings(); } }
function updateUserHourlyRate(id, val) { const u = appData.users.find(x => x.id === id); if(u) { u.hourlyRate = (val !== '' && !isNaN(parseFloat(val))) ? parseFloat(val) : null; saveToLocal(true); } }
function updateDefaultHourlyRate(val) { appData.settings.defaultHourlyRate = (val !== '' && !isNaN(parseFloat(val))) ? parseFloat(val) : null; saveToLocal(true); }
function deleteUser(id) { 
    if(id === appData.settings.currentUserId) return showToast(_t('err_own_profile'), 'error');
    const _snap = undoSemantic(); const _u = appData.users.find(u => u.id === id);
    appData.users = appData.users.filter(u => u.id !== id); 
    appData.tasks.forEach(t_obj => { if(t_obj.assigneeId === id) t_obj.assigneeId = ''; if(t_obj.checklist) t_obj.checklist.forEach(c => { if(c.assigneeId === id) c.assigneeId = ''; }); });
    appData.projectStacks.forEach(ps => { if(ps.assigneeId === id) ps.assigneeId = ''; if(ps.checklist) ps.checklist.forEach(c => { if(c.assigneeId === id) c.assigneeId = ''; }); });
    renderSettings(); pmUndoToast(_tf('user_deleted', { n: _u ? _u.name : '' }), _snap);
}

function handleSettingsStatusDrop(e, el, targetIdx) {
    e.preventDefault(); 
    handleCardDragLeave(el);
    const sourceIdx = parseInt(e.dataTransfer.getData('text/plain'));
    const type = e.dataTransfer.getData('type');
    if (type === 'settings-status' && !isNaN(sourceIdx) && sourceIdx !== targetIdx) {
        const item = appData.statuses.splice(sourceIdx, 1)[0];
        appData.statuses.splice(targetIdx, 0, item);
        saveToLocal(true); 
        renderSettings();
    }
}

// =========================================================================
// GESPEICHERTES THEME (aus früheren Versionen mit Theme-Editor) beim Start anwenden
// =========================================================================


function _presetList(kind) {
    return kind === 'stack' ? (appData.stackPresets = appData.stackPresets || []) : (appData.taskPresets = appData.taskPresets || []);
}

function renderPresetsPanel() {
    const box = document.getElementById('presets_container');
    if (!box) return;
    const section = (kind, title, icon) => {
        const list = _presetList(kind);
        let h = `<div class="preset-section">
            <div class="preset-sec-head"><h3><i class="fas ${icon}"></i> ${title}</h3>
                <button class="secondary" onclick="addPreset('${kind}')"><i class="fas fa-plus"></i> ${t('preset_new')}</button>
            </div>`;
        if (!list.length) {
            h += `<div class="preset-empty">${t('preset_none')}</div>`;
        } else {
            h += `<div class="preset-list">`;
            list.forEach(p => {
                h += `<div class="preset-card ${p.isDefault ? 'is-default' : ''}">
                    <div class="preset-card-top">
                        <input class="preset-name" value="${(p.name||'').replace(/"/g,'&quot;')}" onchange="renamePreset('${kind}','${p.id}', this.value)" placeholder="${t('preset_name_ph')}">
                        ${p.isDefault ? `<span class="preset-default-badge"><i class="fas fa-star"></i> ${t('preset_default')}</span>` : `<button class="preset-mini" onclick="setDefaultPreset('${kind}','${p.id}')" title="${t('preset_make_default')}"><i class="far fa-star"></i></button>`}
                        <button class="preset-mini danger" onclick="deletePreset('${kind}','${p.id}')" title="${t('delete')}"><i class="fas fa-trash"></i></button>
                    </div>
                    <div class="preset-fields">
                        <label>${t('bucket')}</label>
                        <select onchange="updatePresetField('${kind}','${p.id}','bucket',this.value)">
                            <option value="">${t('preset_keep')}</option>
                            ${appData.buckets.map(bk => `<option value="${bk}" ${p.bucket===bk?'selected':''}>${bk}</option>`).join('')}
                        </select>
                        <label>${t('priority')}</label>
                        <select onchange="updatePresetField('${kind}','${p.id}','priority',this.value)">
                            <option value="" ${!p.priority?'selected':''}>${t('preset_keep')}</option>
                            <option value="high" ${p.priority==='high'?'selected':''}>${t('prio_high')}</option>
                            <option value="medium" ${p.priority==='medium'?'selected':''}>${t('prio_med')}</option>
                            <option value="low" ${p.priority==='low'?'selected':''}>${t('prio_low')}</option>
                        </select>
                        <label>${t('no_stakeholder').replace('Kein ','').replace('No ','').replace('Aucune ','')||'Stakeholder'}</label>
                        <select onchange="updatePresetField('${kind}','${p.id}','stakeholderId',this.value)">
                            <option value="">${t('preset_keep')}</option>
                            ${appData.stakeholders.map(sh => `<option value="${sh.id}" ${p.stakeholderId===sh.id?'selected':''}>${sh.name}</option>`).join('')}
                        </select>
                        <label>${t('view_checklists')}</label>
                        <div class="preset-cl-list" data-kind="${kind}" data-pid="${p.id}">
                            ${_presetClNorm(p.checklist).map((ci, idx) => `<div class="preset-cl-row" data-idx="${idx}">
                                <i class="fas fa-grip-vertical preset-cl-drag" title="${_t('move')}"></i>
                                <input class="preset-cl-title" value="${(ci.title||'').replace(/"/g,'&quot;')}" placeholder="${t('preset_cl_item_ph')||'Checklistenpunkt'}" onchange="presetClSetTitle('${kind}','${p.id}',${idx},this.value)">
                                <input class="preset-cl-dur" type="number" min="0" step="0.25" value="${ci.duration ? Math.round((ci.duration/60)*100)/100 : ''}" placeholder="0" title="${t('preset_cl_time_title')||'Zeit in Stunden (optional)'}" onchange="presetClSetDuration('${kind}','${p.id}',${idx},this.value)">
                                <span class="preset-cl-unit">h</span>
                                <button class="preset-mini danger" onclick="presetClRemove('${kind}','${p.id}',${idx})" title="${t('delete')}"><i class="fas fa-times"></i></button>
                            </div>`).join('')}
                        </div>
                        <button class="preset-cl-add secondary" onclick="presetClAdd('${kind}','${p.id}')"><i class="fas fa-plus"></i> ${t('preset_cl_add')||'Punkt hinzufügen'}</button>
                        <label>${t('notes') || 'Notiz'}</label>
                        <textarea class="preset-note" rows="2" placeholder="${t('preset_note_ph')}" onchange="updatePresetField('${kind}','${p.id}','note',this.value)">${(p.note||'').replace(/</g,'&lt;')}</textarea>
                    </div>
                </div>`;
            });
            h += `</div>`;
        }
        h += `</div>`;
        return h;
    };
    box.innerHTML = section('task', t('preset_task_title'), 'fa-tasks') + section('stack', t('preset_stack_title'), 'fa-folder');
}

function addPreset(kind) {
    const list = _presetList(kind);
    const p = { id: 'pr_' + Date.now().toString(36) + Math.random().toString(36).slice(2,5),
                name: t('preset_untitled'), bucket: '', priority: '', stakeholderId: '', checklist: [], note: '',
                isDefault: list.length === 0 };
    list.push(p);
    saveToLocal(true);
    renderPresetsPanel();
}

function renamePreset(kind, id, val) {
    const p = _presetList(kind).find(x => x.id === id); if (!p) return;
    p.name = val.trim() || t('preset_untitled'); saveToLocal(true);
}

function updatePresetField(kind, id, field, val) {
    const p = _presetList(kind).find(x => x.id === id); if (!p) return;
    if (field === 'checklist') p.checklist = val.split('\n').map(s => s.trim()).filter(Boolean);
    else p[field] = val;
    saveToLocal(true);
}

/* Preset-Checklist normalisieren: Einträge dürfen Strings ODER {title, duration} sein.
   duration = Minuten (optional). */
function _presetClNorm(cl) {
    if (!Array.isArray(cl)) return [];
    return cl.map(it => {
        if (typeof it === 'string') return { title: it, duration: 0 };
        return { title: (it && it.title) || '', duration: (it && Number(it.duration)) || 0 };
    });
}
function presetClAdd(kind, id) {
    const p = _presetList(kind).find(x => x.id === id); if (!p) return;
    p.checklist = _presetClNorm(p.checklist);
    p.checklist.push({ title: '', duration: 0 });
    saveToLocal(true); renderPresetsPanel();
}
function presetClRemove(kind, id, idx) {
    const p = _presetList(kind).find(x => x.id === id); if (!p) return;
    p.checklist = _presetClNorm(p.checklist);
    p.checklist.splice(idx, 1);
    saveToLocal(true); renderPresetsPanel();
}
function presetClSetTitle(kind, id, idx, val) {
    const p = _presetList(kind).find(x => x.id === id); if (!p) return;
    p.checklist = _presetClNorm(p.checklist);
    if (p.checklist[idx]) p.checklist[idx].title = val;
    saveToLocal(true);
}
function presetClSetDuration(kind, id, idx, hoursVal) {
    const p = _presetList(kind).find(x => x.id === id); if (!p) return;
    p.checklist = _presetClNorm(p.checklist);
    const h = parseFloat(hoursVal); const min = (isNaN(h) || h < 0) ? 0 : Math.round(h * 60);
    if (p.checklist[idx]) p.checklist[idx].duration = min;
    saveToLocal(true);
}
/* Checklistenpunkt eines Presets an eine neue Position verschieben */
function presetClMove(kind, id, fromIdx, toIdx) {
    const p = _presetList(kind).find(x => x.id === id); if (!p) return;
    p.checklist = _presetClNorm(p.checklist);
    if (fromIdx < 0 || fromIdx >= p.checklist.length) return;
    let to = Math.max(0, Math.min(p.checklist.length - 1, toIdx));
    if (to === fromIdx) return;
    const [mv] = p.checklist.splice(fromIdx, 1);
    p.checklist.splice(to, 0, mv);
    saveToLocal(true); renderPresetsPanel();
}

function setDefaultPreset(kind, id) {
    _presetList(kind).forEach(p => p.isDefault = (p.id === id));
    saveToLocal(true);
    renderPresetsPanel();
}

function deletePreset(kind, id) {
    let list = _presetList(kind);
    const wasDefault = (list.find(x => x.id === id) || {}).isDefault;
    const idx = list.findIndex(x => x.id === id);
    if (idx > -1) list.splice(idx, 1);
    if (wasDefault && list.length) list[0].isDefault = true;
    saveToLocal(true);
    renderPresetsPanel();
}

/* Wendet die Standard-Vorlage auf ein frisch erstelltes Objekt an */
function populatePresetPicker(kind) {
    const list = _presetList(kind);
    const row = document.getElementById(kind === 'stack' ? 's_preset_row' : 't_preset_row');
    const sel = document.getElementById(kind === 'stack' ? 's_preset_select' : 't_preset_select');
    if (!row || !sel) return;
    if (!list.length) { row.style.display = 'none'; return; }
    row.style.display = 'block';
    sel.innerHTML = `<option value="">${t('preset_pick')}</option>` +
        list.map(p => `<option value="${p.id}">${(p.name || t('preset_untitled'))}${p.isDefault ? ' ★' : ''}</option>`).join('');
    sel.value = '';
}

function applyPresetToForm(kind, presetId) {
    if (!presetId) return;
    const p = _presetList(kind).find(x => x.id === presetId);
    if (!p) return;
    if (kind === 'task') {
        if (p.priority) { const el = document.getElementById('t_priority'); if (el) el.value = p.priority; }
        if (p.bucket) { const el = document.getElementById('t_bucket'); if (el) el.value = p.bucket; }
        if (p.stakeholderId) { const el = document.getElementById('t_stakeholder'); if (el) el.value = p.stakeholderId; }
        if (p.note) { const rte = document.getElementById('t_desc_rte'); if (rte) rte.innerHTML = p.note.replace(/\n/g, '<br>'); }
        if (p.checklist && p.checklist.length) {
            const container = document.getElementById('t_checklist_container');
            if (container) { container.innerHTML = ''; _presetClNorm(p.checklist).forEach(ci => { const nid = generateId(); renderTaskChecklistItem(container, ci.title, false, '', '', nid, '', ci.duration || null); }); }
        }
    } else {
        if (p.stakeholderId) { const el = document.getElementById('s_stakeholder'); if (el) el.value = p.stakeholderId; }
        if (p.bucket) { const el = document.getElementById('s_bucket'); if (el) el.value = p.bucket; }
        if (p.note) { const rte = document.getElementById('s_notes_rte'); if (rte) rte.innerHTML = p.note.replace(/\n/g, '<br>'); }
        if (p.checklist && p.checklist.length) {
            const scont = document.getElementById('s_checklist_container');
            if (scont) {
                scont.innerHTML = '';
                _presetClNorm(p.checklist).forEach(ci => {
                    const div = document.createElement('div'); div.className = 'checklist-item';
                    const nid = generateId(); div.setAttribute('data-id', nid);
                    div.innerHTML = buildChecklistItemHTML(ci.title, false, '', '', nid, '', ci.duration || null);
                    addModalClDragHandlers(div); scont.appendChild(div);
                });
            }
        }
    }
    showToast(t('preset_applied').replace('{n}', p.name || t('preset_untitled')), 'success');
}







function applyGlassVars(glass) {
    if(!glass) return;
    const root = document.documentElement;
    const blur    = (glass.blur    !== undefined) ? glass.blur    : 16;
    const opacity = (glass.opacity !== undefined) ? glass.opacity : 65;

    root.style.setProperty('--glass-blur-px', blur + 'px');
    root.style.setProperty('--glass-opacity',  (opacity / 100).toFixed(2));

    const isDark = root.getAttribute('data-theme') === 'dark';

    if(isDark) {
        root.style.setProperty('--glass-edge', 'inset 0 2px 0 rgba(255,255,255,0.22), inset 0 -1px 0 rgba(255,255,255,0.06), inset 2px 0 0 rgba(255,255,255,0.14), inset -1px 0 0 rgba(255,255,255,0.06)');
        root.style.setProperty('--glass-blur', `blur(${blur}px) saturate(180%) brightness(1.15)`);
    } else {
        root.style.setProperty('--glass-edge', 'inset 0 2px 0 rgba(255,255,255,0.92), inset 0 -1px 0 rgba(255,255,255,0.25), inset 2px 0 0 rgba(255,255,255,0.7), inset -1px 0 0 rgba(255,255,255,0.2)');
        root.style.setProperty('--glass-blur', `blur(${blur}px) saturate(180%) brightness(1.05)`);
    }
}

function applyThemeVars(theme) {
    const root = document.documentElement;
    const isDark = root.getAttribute('data-theme') === 'dark';
    const vars = isDark ? theme.dark : theme.light;

    if(vars) {
        if(!isDark) {
            if(vars.bg)      root.style.setProperty('--bg-color', vars.bg);
            if(vars.surface) root.style.setProperty('--surface-color', vars.surface);
            if(vars.text)    root.style.setProperty('--text-main', vars.text);
            if(vars.muted)   root.style.setProperty('--text-muted', vars.muted);
            if(vars.border)  root.style.setProperty('--border-color', vars.border);
            if(vars.success) root.style.setProperty('--success', vars.success);
            if(vars.warning) root.style.setProperty('--warning', vars.warning);
            if(vars.danger)  root.style.setProperty('--danger', vars.danger);
        } else {
            if(vars.bg)      root.style.setProperty('--bg-color', vars.bg);
            if(vars.surface) root.style.setProperty('--surface-color', vars.surface);
            if(vars.text)    root.style.setProperty('--text-main', vars.text);
            if(vars.muted)   root.style.setProperty('--text-muted', vars.muted);
            if(vars.border)  root.style.setProperty('--border-color', vars.border);
        }
        const primary = isDark ? (theme.dark?.primary || theme.light?.primary) : theme.light?.primary;
        if(primary) changePrimaryColor(primary);
    }

    // Always apply glass vars (mode-independent)
    if(theme.glass) applyGlassVars(theme.glass);
}








function applyStoredThemeOnInit() {
    if(appData.settings && appData.settings.customTheme) {
        applyThemeVars(appData.settings.customTheme);
    }
}
