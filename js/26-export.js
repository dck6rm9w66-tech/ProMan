/* ProMan · Import und Export: JSON, Excel, Word, PDF, ICS */

// --- 10. EXPORT / IMPORT / TEILEN ---
function buildSharePackage(tasksToShare, stacksToShare) {
    let shareData = { isshared: true, tasks: [], stacks: [], users: [], stakeholders: [], buckets: [], statuses: [] };
    let uIds = new Set(), shIds = new Set(), buckets = new Set(), stackIds = new Set(), statusIds = new Set();

    const addTaskDependencies = (t_obj) => {
        if(t_obj.assigneeId) uIds.add(t_obj.assigneeId); if(t_obj.stakeholderId) shIds.add(t_obj.stakeholderId); if(t_obj.bucket) buckets.add(t_obj.bucket); if(t_obj.status) statusIds.add(t_obj.status); if(t_obj.projectStackId) stackIds.add(t_obj.projectStackId);
        if(t_obj.checklist) t_obj.checklist.forEach(c => { if(c.assigneeId) uIds.add(c.assigneeId); }); shareData.tasks.push(t_obj);
    };

    const addStackDependencies = (s) => {
        if(s.assigneeId) uIds.add(s.assigneeId); if(s.stakeholderId) shIds.add(s.stakeholderId); if(s.bucket) buckets.add(s.bucket);
        if(s.checklist) s.checklist.forEach(c => { if(c.assigneeId) uIds.add(c.assigneeId); });
        if(!shareData.stacks.find(ex => ex.id === s.id)) shareData.stacks.push(s);
    };

    tasksToShare.forEach(addTaskDependencies); stacksToShare.forEach(addStackDependencies);
    stackIds.forEach(id => { if(!shareData.stacks.find(s => s.id === id)) { const found = appData.projectStacks.find(s => s.id === id); if(found) addStackDependencies(found); } });
    uIds.forEach(id => { const u = appData.users.find(user => user.id === id); if(u) shareData.users.push(u); });
    shIds.forEach(id => { const sh = appData.stakeholders.find(s => s.id === id); if(sh) shareData.stakeholders.push(sh); });
    statusIds.forEach(id => { const st = appData.statuses.find(s => s.id === id); if(st) shareData.statuses.push(st); });
    buckets.forEach(b => shareData.buckets.push(b));
    shareData.tasks.forEach(t_obj => { if(t_obj.files) t_obj.files.forEach(f => { if(f.type === 'blob') { f.type = 'missing-blob'; delete f.data; } }); });

    return shareData;
}

function triggerDownloadJSON(obj, filename) {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(obj, null, 2)); 
    const dlAnchorElem = document.createElement('a'); dlAnchorElem.setAttribute("href", dataStr); dlAnchorElem.setAttribute("download", filename); dlAnchorElem.click(); 
}

function exportSharedData(tasksToShare, stacksToShare, filename = "proman_shared.json") {
    const shareData = buildSharePackage(acRedact(tasksToShare), acRedact(stacksToShare)); triggerDownloadJSON(shareData, filename); showToast(_t('share_created'));
}

function exportSingleTaskJSON() {
    const id = document.getElementById('taskId').value; const task = appData.tasks.find(t_obj => t_obj.id === id);
    if(task) exportSharedData([task], [], `proman_task_${task.projectName.replace(/\s+/g, '_')}.json`);
}

function exportSingleStackJSON() {
    const id = document.getElementById('s_id').value; const stack = appData.projectStacks.find(s => s.id === id);
    if(stack) exportSharedData([], [stack], `proman_stack_${stack.name.replace(/\s+/g, '_')}.json`);
}

function stripObsoleteThemeData(obj) {
    /* Nicht mehr genutzte Theme-Informationen aus Backups entfernen */
    if (!obj || typeof obj !== 'object') return obj;
    delete obj.customTheme; delete obj.dark; delete obj.glass; delete obj.theme; delete obj.customThemeVars;
    if (obj.settings && typeof obj.settings === 'object') {
        delete obj.settings.customTheme; delete obj.settings.dark; delete obj.settings.glass;
        delete obj.settings.theme; delete obj.settings.glassTheme;
    }
    return obj;
}

function exportJSON() { 
    if (acEnabled() && !acIsAdmin()) return showToast(_t('ac_admin_only'), 'error');
    let exportData = JSON.parse(JSON.stringify(appData));
    stripObsoleteThemeData(exportData);
    exportData.tasks.forEach(t_obj => { if(t_obj.files) t_obj.files.forEach(f => { if(f.type === 'blob') { f.type = 'missing-blob'; delete f.data; } }); });
    triggerDownloadJSON(exportData, "proman_backup.json");
}

function importJSON(event) { 
    if (acEnabled() && !acIsAdmin()) { try { event.target.value = ''; } catch (e) {} return showToast(_t('ac_admin_only'), 'error'); }
    const file = event.target.files[0]; if (!file) return; 
    const reader = new FileReader(); 
    reader.onload = function(e) { 
        try { 
            const imported = JSON.parse(e.target.result); 
            if (imported.isshared) {
                if(imported.users) { imported.users.forEach(iu => { let exUser = appData.users.find(u => u.id === iu.id); if(!exUser) appData.users.push(iu); else { exUser.name = iu.name; exUser.avatar = iu.avatar; } }); }
                if(imported.stakeholders) { imported.stakeholders.forEach(ish => { if(!appData.stakeholders.find(sh => sh.id === ish.id)) appData.stakeholders.push(ish); }); }
                if(imported.statuses) { imported.statuses.forEach(ist => { if(!appData.statuses.find(st => st.id === ist.id)) appData.statuses.push(ist); }); }
                if(imported.buckets) { imported.buckets.forEach(ib => { if(!appData.buckets.includes(ib)) appData.buckets.push(ib); }); }
                let mergedStacks = 0;
                if(imported.stacks) { imported.stacks.forEach(is => { const idx = appData.projectStacks.findIndex(s => s.id === is.id); if(idx > -1) appData.projectStacks[idx] = is; else appData.projectStacks.push(is); mergedStacks++; }); }
                let mergedTasks = 0;
                if(imported.tasks) { imported.tasks.forEach(it => { const idx = appData.tasks.findIndex(t_obj => t_obj.id === it.id); if(idx > -1) appData.tasks[idx] = it; else appData.tasks.push(it); mergedTasks++; }); }
                histResetSnapshot(); saveToLocal(true); showToast(_tf('share_imported', { t: mergedTasks, s: mergedStacks })); setTimeout(() => window.location.reload(), 1000);
            } else if(imported.tasks) { 
                stripObsoleteThemeData(imported);
                appData = imported; 
                if(!appData.settings.views) { appData.settings.views = [...defaultViews]; }
                if(!appData.settings.noteOrder) appData.settings.noteOrder = [];
                if(!appData.timeLogs) appData.timeLogs=[]; 
                histResetSnapshot(); saveToLocal(true); showToast(_t('backup_imported')); setTimeout(() => window.location.reload(), 1000);
            } 
        } catch(err) { showToast(_t('json_read_error'), 'error'); } 
    }; 
    reader.readAsText(file); event.target.value = '';
}

/* Brandingkopf für Excel-Exporte: Firmenname/Titel oberhalb der Tabelle.
   (Bilder kann die eingesetzte Excel-Bibliothek nicht einbetten – das Logo
    erscheint deshalb in PDF und Word, hier stattdessen die Textkennung.) */
function xlsxAddBrandHeader(worksheet, title) {
    try {
        const company = (appData.settings && appData.settings.companyName) ? appData.settings.companyName : '';
        const line = [company ? company + ' – ' + title : title];
        XLSX.utils.sheet_add_aoa(worksheet, [line, [new Date().toLocaleDateString(ttLocale())], []], { origin: 'A1' });
    } catch (e) { console.warn('Excel-Kopf konnte nicht gesetzt werden', e); }
    return worksheet;
}

/* Excel-Spaltenköpfe in der gewählten Sprache (Zeilen werden mit deutschen Schlüsseln aufgebaut). */
function xlLocalize(rows) {
    const M = { Projekt_Stack: 'x_stack', Aufgabenname: 'x_task_name', Stakeholder: 'x_stakeholder', Kategorie: 'x_category', Status: 'x_status',
        'Priorität': 'x_priority', Start: 'x_start', 'Fälligkeit': 'x_due', 'Aufwand_Geschätzt': 'x_effort_est', Aufwand_Bisher: 'x_effort_spent',
        Notizen: 'x_notes', Notiz: 'x_note', Uhrzeit: 'x_time_range', Datum: 'x_date', Aufgabe: 'x_task', Stunden: 'x_hours', Art: 'x_kind', Historie: 'x_history' };
    const prio = { high: _t('prio_high'), medium: _t('prio_med'), low: _t('prio_low') };
    return rows.map(r => { const o = {}; for (const k in r) { let v = r[k]; if (k === 'Priorität' && prio[v]) v = prio[v]; o[M[k] ? _t(M[k]) : k] = v; } return o; });
}

function exportExcel() {
    if(typeof XLSX === 'undefined') return showToast(_t('xlsx_loading'), 'error');
    const wsData = getFilteredTasks().map(t_obj => {
        const sh = appData.stakeholders.find(s => s.id === t_obj.stakeholderId); const st = appData.statuses.find(s => s.id === t_obj.status); const stack = appData.projectStacks.find(ps => ps.id === t_obj.projectStackId); const plainDesc = t_obj.description ? t_obj.description.replace(/<[^>]*>?/gm, '') : '';
        return { Projekt_Stack: stack ? stack.name : '-', Aufgabenname: t_obj.projectName, Stakeholder: sh ? sh.name : '-', Kategorie: t_obj.bucket, Status: st ? st.title : '-', Priorität: t_obj.priority, Start: t_obj.startDate, Fälligkeit: t_obj.dueDate, Aufwand_Geschätzt: t_obj.estimatedTime, Aufwand_Bisher: t_obj.spentTime, Notizen: plainDesc };
    });
    const worksheet = XLSX.utils.json_to_sheet(xlLocalize(wsData), { origin: "A4" }); xlsxAddBrandHeader(worksheet, _t('x_tasks')); const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, worksheet, _t('x_tasks')); XLSX.writeFile(workbook, _t('x_file_projects') + '.xlsx');
}

function exportSingleTaskExcel() {
    if(typeof XLSX === 'undefined') return showToast(_t('xlsx_loading'), 'error');
    const id = document.getElementById('taskId').value; const t_obj = appData.tasks.find(x => x.id === id); if(!t_obj) return;
    const sh = appData.stakeholders.find(s => s.id === t_obj.stakeholderId); const st = appData.statuses.find(s => s.id === t_obj.status); const stack = appData.projectStacks.find(ps => ps.id === t_obj.projectStackId); const plainDesc = t_obj.description ? t_obj.description.replace(/<[^>]*>?/gm, '') : '';
    const wsData = [{ Projekt_Stack: stack ? stack.name : '-', Aufgabenname: t_obj.projectName, Stakeholder: sh ? sh.name : '-', Kategorie: t_obj.bucket, Status: st ? st.title : '-', Priorität: t_obj.priority, Start: t_obj.startDate, Fälligkeit: t_obj.dueDate, Aufwand_Geschätzt: t_obj.estimatedTime, Aufwand_Bisher: t_obj.spentTime, Notizen: plainDesc }];
    const worksheet = XLSX.utils.json_to_sheet(xlLocalize(wsData), { origin: "A4" }); xlsxAddBrandHeader(worksheet, t_obj.projectName || _t('x_task')); const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, worksheet, _t('x_task')); XLSX.writeFile(workbook, `Aufgabe_${t_obj.projectName.replace(/\s+/g, '_')}.xlsx`);
}

function exportSingleStackExcel() {
    if(typeof XLSX === 'undefined') return showToast(_t('xlsx_loading'), 'error');
    const id = document.getElementById('s_id').value; const stack = appData.projectStacks.find(s => s.id === id); if(!stack) return;
    const tasks = appData.tasks.filter(t_obj => t_obj.projectStackId === id);
    const wsData = tasks.map(t_obj => {
        const sh = appData.stakeholders.find(s => s.id === t_obj.stakeholderId); const st = appData.statuses.find(s => s.id === t_obj.status);
        return { Aufgabenname: t_obj.projectName, Stakeholder: sh ? sh.name : '-', Kategorie: t_obj.bucket, Status: st ? st.title : '-', Priorität: t_obj.priority, Start: t_obj.startDate, Fälligkeit: t_obj.dueDate, Aufwand_Geschätzt: t_obj.estimatedTime, Aufwand_Bisher: t_obj.spentTime };
    });
    if(wsData.length === 0) wsData.push({ Notiz: _t('x_no_tasks_stack') });
    const worksheet = XLSX.utils.json_to_sheet(xlLocalize(wsData), { origin: "A4" }); xlsxAddBrandHeader(worksheet, stack.name || "Stack"); const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, worksheet, stack.name.substring(0, 31)); XLSX.writeFile(workbook, `Stack_${stack.name.replace(/\s+/g, '_')}.xlsx`);
}

function exportTimeExcel() {
    if(typeof XLSX === 'undefined') return showToast(_t('xlsx_loading'), 'error');
    const wsData = ttRangeLogs().slice().sort((a,b) => String(a.date).localeCompare(String(b.date))).map(log => {
        let task = appData.tasks.find(x => x.id === log.taskId);
        let deleted = false;
        if(!task) {
            let delItem = appData.deletedItems.find(x => x.type === 'task' && x.data.id === log.taskId);
            if(delItem) { task = delItem.data; deleted = true; }
        }
        const tName = task ? task.projectName + (deleted ? ' ' + _t('x_deleted') : '') : _t('x_unknown');
        return { Datum: log.date, Aufgabe: tName, Stunden: log.hours, Notiz: log.note };
    });
    const worksheet = XLSX.utils.json_to_sheet(xlLocalize(wsData)); const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, worksheet, _t('x_sheet_time'));
    const absData = (appData.absences || []).filter(a => ttInRange(a.date)).slice().sort((a,b) => a.date.localeCompare(b.date)).map(a => ({ Datum: a.date, Art: ttAbsLabel(a.type), Stunden: a.hours, Uhrzeit: a.from ? `${a.from}–${a.to}` : '', Notiz: a.note || '' }));
    if(absData.length > 0) { const wsAbs = XLSX.utils.json_to_sheet(xlLocalize(absData)); XLSX.utils.book_append_sheet(workbook, wsAbs, _t('x_sheet_abs')); }
    const _rb = ttRangeBounds();
    XLSX.writeFile(workbook, (_rb.from || _rb.to) ? `${_t('x_sheet_time')}_${_rb.from || 'start'}_${_rb.to || _t('x_today')}.xlsx` : _t('x_sheet_time') + '.xlsx');
}

function generateRichTextReport() {
    const viewObj = appData.settings.views.find(v => v.id === currentView); const viewName = viewObj ? viewObj.name : _t('x_export'); 
    const tasks = getFilteredTasks(); const stacks = getFilteredStacks();
    let html = `<div style="font-family: Helvetica, Arial, sans-serif; color: #333;"><h1 style="color: ${appData.customColor}; border-bottom: 2px solid ${appData.customColor}; padding-bottom: 5px; font-family: Helvetica, Arial, sans-serif;">${_t('x_export_head')} ${viewName}</h1><p style="font-family: Helvetica, Arial, sans-serif;"><em>${_t('x_created_on')} ${new Date().toLocaleDateString(ttLocale())}</em></p><br/>`;
    
    if(currentView === 'time') {
        html += `<p style="font-family: Helvetica, Arial, sans-serif;"><b>${t('tr_title')}:</b> ${ttRangeLabel()}</p>`;
        html += `<table style="width: 100%; border-collapse: collapse; font-family: Helvetica, Arial, sans-serif;" border="1" cellpadding="5"><tr style="background-color: #e5e7eb;"><th>${_t('x_date')}</th><th>${_t('x_task')}</th><th>${_t('x_duration_h')}</th><th>${_t('x_note')}</th></tr>`;
        ttRangeLogs().forEach(log => { 
            let task = appData.tasks.find(x => x.id === log.taskId);
            let deleted = false;
            if(!task) {
                let delItem = appData.deletedItems.find(x => x.type === 'task' && x.data.id === log.taskId);
                if(delItem) { task = delItem.data; deleted = true; }
            }
            const tName = task ? task.projectName : _t('x_unknown');
            const delTag = deleted ? ` <span style="color:red; font-size:10px;">${_t('x_deleted')}</span>` : '';
            html += `<tr><td>${log.date}</td><td><b>${tName}${delTag}</b></td><td>${log.hours}</td><td>${log.note||'-'}</td></tr>`; 
        });
        html += `</table>`;
    } else if(currentView === 'stacks' || currentView === 'list' || currentView === 'notes') {
        stacks.forEach(stack => {
            const sp = getStackProgress(stack.id);
            html += `<div style="margin-bottom: 20px; font-family: Helvetica, Arial, sans-serif;"><h2 style="background-color: #f3f4f6; padding: 10px; border-left: 5px solid ${appData.customColor}; margin-bottom: 5px; font-family: Helvetica, Arial, sans-serif;">📁 ${_t('x_stack_label')} ${stack.name}</h2><ul style="list-style-type: none; padding-left: 0; font-family: Helvetica, Arial, sans-serif;"><li><b>${_t('x_start')}:</b> ${stack.startDate||'-'} | <b>${_t('x_target')}:</b> ${stack.dueDate||'-'}</li><li><b>${_t('x_progress')}:</b> ${_tf('x_progress_line', { t: sp.tPct, m: sp.mPct })}</li></ul>${stack.notes ? `<div style="font-family: Helvetica, Arial, sans-serif; margin-bottom:10px;">${stack.notes}</div>` : ''}`;
            const sTasks = tasks.filter(t_obj => t_obj.projectStackId === stack.id);
            if(sTasks.length > 0) {
                html += `<table style="width: 100%; border-collapse: collapse; margin-top: 10px; font-family: Helvetica, Arial, sans-serif;" border="1" cellpadding="5"><tr style="background-color: #e5e7eb;"><th>${_t('x_task')}</th><th>${_t('x_stakeholder')}</th><th>${_t('x_status')}</th><th>${_t('x_due')}</th><th>${_t('x_progress')}</th></tr>`;
                sTasks.forEach(t_obj => { const st = appData.statuses.find(s => s.id === t_obj.status); const sh = appData.stakeholders.find(s => s.id === t_obj.stakeholderId); html += `<tr><td><b>${t_obj.projectName}</b></td><td>${sh ? sh.name : '-'}</td><td>${st ? st.title : '-'}</td><td>${t_obj.dueDate||'-'}</td><td>${getTaskProgress(t_obj)}%</td></tr>`; });
                html += `</table>`;
            }
            html += `</div><hr style="border:0; border-top:1px solid #ccc;" />`;
        });
        const standalone = tasks.filter(t_obj => !t_obj.projectStackId);
        if(standalone.length > 0) {
            html += `<h2 style="padding: 10px; margin-bottom: 5px; font-family: Helvetica, Arial, sans-serif;">📄 ${_t('x_single_tasks')}</h2><table style="width: 100%; border-collapse: collapse; font-family: Helvetica, Arial, sans-serif;" border="1" cellpadding="5"><tr style="background-color: #e5e7eb;"><th>${_t('x_task')}</th><th>${_t('x_status')}</th><th>${_t('x_due')}</th><th>${_t('x_progress')}</th></tr>`;
            standalone.forEach(t_obj => { const st = appData.statuses.find(s => s.id === t_obj.status); html += `<tr><td><b>${t_obj.projectName}</b></td><td>${st ? st.title : '-'}</td><td>${t_obj.dueDate||'-'}</td><td>${getTaskProgress(t_obj)}%</td></tr>`; }); html += `</table>`;
            if(currentView === 'notes') { standalone.forEach(t_obj => { if(t_obj.description) { html += `<div style="margin-top:15px;"><h4>${_t('x_notes_on')} ${t_obj.projectName}</h4><div>${t_obj.description}</div></div>`; } }); }
        }
    } else if (currentView === 'kanban') {
        appData.statuses.forEach(status => {
            const sTasks = tasks.filter(t_obj => t_obj.status === status.id);
            if(sTasks.length > 0) {
                html += `<h2 style="color: ${appData.customColor}; border-bottom: 1px solid #ccc; font-family: Helvetica, Arial, sans-serif;">${status.title} (${sTasks.length})</h2><ul style="font-family: Helvetica, Arial, sans-serif;">`;
                sTasks.forEach(t_obj => { const sh = appData.stakeholders.find(s => s.id === t_obj.stakeholderId); html += `<li style="margin-bottom:10px;"><b>${t_obj.projectName}</b> <span style="color: #666; font-size:12px;">(${_t('x_due_short')} ${t_obj.dueDate||'-'} | ${_t('col_prio_short')}: ${t_obj.priority})</span><br/>${_t('x_stakeholder')}: ${sh?sh.name:'-'} | ${_t('x_progress')}: ${getTaskProgress(t_obj)}%</li>`; }); html += `</ul>`;
            }
        });
    } else {
        html += `<table style="width: 100%; border-collapse: collapse; font-family: Helvetica, Arial, sans-serif;" border="1" cellpadding="5"><tr style="background-color: #e5e7eb;"><th>${_t('x_stack_slash')}</th><th>${_t('x_task')}</th><th>${_t('x_status')}</th><th>${_t('x_due')}</th></tr>`;
        tasks.forEach(t_obj => { const st = appData.statuses.find(s => s.id === t_obj.status); const stack = appData.projectStacks.find(ps => ps.id === t_obj.projectStackId); html += `<tr><td>${stack?stack.name:_t('x_single_task')}</td><td><b>${t_obj.projectName}</b></td><td>${st ? st.title : '-'}</td><td>${t_obj.dueDate||'-'}</td></tr>`; }); html += `</table>`;
    }
    return html + `</div>`;
}

/* Baut einen Anhang-Abschnitt mit Screenshots für den Word-Export. */
async function buildAttachmentsHtmlForWord(tasks) {
    let anyShots = '';
    for (const task of tasks) {
        const shots = await captureTaskAttachments(task);
        if (!shots.length) continue;
        anyShots += `<h3 style="font-family:Helvetica,Arial,sans-serif; margin-top:18px;">${escapeHtml(task.projectName || _t('x_task'))}</h3>`;
        shots.forEach(s => {
            anyShots += `<div style="margin-bottom:14px;"><div style="font-size:11px; color:#666; font-family:Helvetica,Arial,sans-serif; margin-bottom:4px;">${escapeHtml(s.label)}</div><img src="${s.dataUrl}" style="max-width:640px; border:1px solid #ccc;" /></div>`;
        });
    }
    if (!anyShots) return '';
    return `<h2 style="font-family:Helvetica,Arial,sans-serif; font-size:15pt; border-bottom:1.5pt solid #cccccc; padding-bottom:4pt; margin-top:26pt;">${t('pdfx_section_title')}</h2>${anyShots}`;
}

/* ── Bausteine für ein professionelles Word-Layout ───────────── */
function wordAccent() { return (appData.customColor || '#0070f2'); }

/* Farbige Pill wie in der Webapp – als Tabelle, damit Word sie zuverlässig rendert */
/* Ohne Rahmen: Word wandelt einen umrandeten Span, der allein in einer Zelle steht, teils in einen
   Absatzrahmen um – dann erscheint eine Linie in der Pill-Farbe am rechten Rand. Stattdessen helle
   Zeichenschattierung + farbige Schrift; das nachgestellte Leerzeichen verhindert die Umwandlung. */
function wordPill(text, color) {
    const c = color || '#6e7681';
    let bg = '#eef0f2';
    try { const t2 = pdfTint(pdfHexToRgb(c, [110, 118, 129]), 0.85); bg = '#' + t2.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''); } catch (e) {}
    return `<span style="background:${bg}; color:${c}; padding:1pt 6pt; font-size:8.5pt; font-weight:bold; white-space:nowrap;">&nbsp;${escapeHtml(text || '-')}&nbsp;</span>&nbsp;`;
}

function wordMetaTable(rows) {
    let h = `<table cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; margin:6pt 0 10pt 0; font-family:Helvetica,Arial,sans-serif;">`;
    rows.forEach(r => {
        h += `<tr>
            <td style="width:28%; padding:3pt 8pt 3pt 0; font-size:8.5pt; color:#6e7681; text-transform:uppercase; vertical-align:top;">${escapeHtml(r[0])}</td>
            <td style="padding:3pt 0; font-size:10pt; color:#22262b; vertical-align:top;">${r[2] ? r[1] : escapeHtml(r[1] || '-')}</td>
        </tr>`;
    });
    return h + `</table>`;
}

function wordSection(title) {
    return `<div style="font-family:Helvetica,Arial,sans-serif; font-size:9.5pt; font-weight:bold; color:#22262b; text-transform:uppercase; letter-spacing:0.4pt; margin:12pt 0 4pt 0; page-break-after:avoid; mso-pagination:widow-orphan;">${escapeHtml(title)}</div>`;
}

/* Checklistenpunkte / Milestones als saubere Liste mit Status und Zeitangaben */
function wordChecklist(items) {
    if (!items || !items.length) return '';
    let h = `<table cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; font-family:Helvetica,Arial,sans-serif; margin-bottom:4pt;">`;
    items.forEach(ci => {
        const meta = (typeof pdfChecklistMeta === 'function') ? pdfChecklistMeta(ci) : '';
        const done = !!ci.done;
        h += `<tr>
            <td style="width:14pt; padding:2pt 0; font-size:10pt; vertical-align:top; color:${done ? wordAccent() : '#9aa0a6'};">${done ? '&#9745;' : '&#9744;'}</td>
            <td style="padding:2pt 6pt 2pt 0; font-size:10pt; vertical-align:top; color:${done ? '#6e7681' : '#22262b'};">${escapeHtml(ci.title || '')}</td>
            <td style="padding:2pt 0; font-size:8.5pt; color:#6e7681; text-align:right; white-space:nowrap; vertical-align:top;">${escapeHtml(meta)}</td>
        </tr>`;
    });
    return h + `</table>`;
}

function wordFilesList(files) {
    if (!files || !files.length) return '';
    let h = `<table cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; font-family:Helvetica,Arial,sans-serif;">`;
    files.forEach(f => {
        const name = f.type === 'blob' ? f.name : f.path;
        h += `<tr><td style="padding:2pt 0; font-size:9.5pt; color:#22262b;">&#8226; ${escapeHtml(name || '')}</td></tr>`;
    });
    return h + `</table>`;
}

/* Kopfblock eines Projekt-Stacks: Eckdaten, Notizen und Milestones */
function wordStackBlock(stack) {
    const accent = wordAccent();
    const fmt = (iso) => (typeof pdfFormatDateTime === 'function') ? pdfFormatDateTime(iso) : (iso || '-');
    const assignee = (appData.users.find(u => u.id === stack.assigneeId) || {}).name || '-';
    let shName = '-';
    if (stack.stakeholderId) { const sh = appData.stakeholders.find(x => x.id === stack.stakeholderId); if (sh) shName = sh.name; }

    let h = `<div style="margin:0 0 18pt 0;">`;
    h += `<div style="font-family:Helvetica,Arial,sans-serif; font-size:9pt; color:#6e7681; text-transform:uppercase; letter-spacing:0.4pt;">${_t('x_stack')}</div>`;
    h += `<div style="font-family:Helvetica,Arial,sans-serif; font-size:13pt; font-weight:bold; color:#22262b;">${escapeHtml(stack.name || '-')}</div>`;
    h += wordMetaTable([
        [_t('x_stakeholder'), shName],
        [_t('x_assignee'), assignee],
        [_t('x_start'), fmt(stack.startDate)],
        [_t('x_target'), fmt(stack.dueDate)],
        [_t('x_tasks'), String(appData.tasks.filter(x => x.projectStackId === stack.id).length)]
    ]);
    if (stack.notes && String(stack.notes).trim() && stack.notes !== '<br>') {
        h += wordSection(t('sec_notes'));
        h += `<div style="font-family:Helvetica,Arial,sans-serif; font-size:10pt; color:#22262b;">${stack.notes}</div>`;
    }
    if (stack.checklist && stack.checklist.length) {
        h += wordSection(_t('x_milestones'));
        h += wordChecklist(stack.checklist);
    }
    return h + `</div>`;
}

/* Eine vollständige Aufgabenkarte inkl. Notizen, Checkliste, Dateien und Historie */
/* Abgerundeter Titelbalken für Word: Word selbst kennt kein border-radius, daher eine VML-Form
   (abgerundetes Rechteck mit Textfeld, wächst mit dem Text). Programme ohne VML (z. B. LibreOffice)
   zeigen denselben Balken als farbige Tabellenzelle. */
function wordTitlePill(title, sub, color) {
    const c = /^#[0-9a-f]{3,8}$/i.test(String(color || '')) ? color : wordAccent();
    const inner = `<table cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse;"><tr>
            <td style="font-family:Helvetica,Arial,sans-serif; font-size:12pt; font-weight:bold; color:#ffffff; vertical-align:middle; padding:0;">${escapeHtml(title)}</td>
            ${sub ? `<td style="font-family:Helvetica,Arial,sans-serif; font-size:8.5pt; color:#ffffff; text-align:right; vertical-align:middle; white-space:nowrap; padding:0 0 0 10pt;">${escapeHtml(sub)}</td>` : ''}
        </tr></table>`;
    return `<!--[if gte vml 1]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" arcsize="18%" fillcolor="${c}" stroked="f" style="width:481.9pt; height:28pt; mso-position-horizontal:left; mso-wrap-style:square; v-text-anchor:middle;"><v:textbox inset="12pt,5pt,12pt,5pt" style="mso-fit-shape-to-text:t">${inner}</v:textbox></v:roundrect><br style="mso-ignore:vglayout" clear="all"><![endif]--><!--[if !mso]><!--><table cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; margin:0 0 2pt 0;"><tr><td bgcolor="${c}" style="background:${c}; padding:6pt 12pt; border-radius:6pt;">${inner}</td></tr></table><!--<![endif]-->`;
}

function wordTaskBlock(task, actImg, noTitle) {
    const accent = wordAccent();
    let shName = '-', shColor = accent;
    if (task.stakeholderId) {
        const sh = appData.stakeholders.find(s => s.id === task.stakeholderId);
        if (sh) { shName = sh.name; shColor = sh.color || accent; }
    }
    const st = appData.statuses.find(s => s.id === task.status);
    const statusLabel = st ? (statusTitle(st)) : '-';
    const statusColor = (typeof getStatusColor === 'function') ? getStatusColor(st) : accent;
    const bucketColor = task.bucket && typeof getBucketColor === 'function' ? getBucketColor(task.bucket) : '#6e7681';
    const PRIO = { high: '#d9342b', medium: '#e8a317', low: '#1f9463' };
    const prioColor = PRIO[task.priority] || '#6e7681';
    const prioLabel = task.priority === 'high' ? t('prio_high') : (task.priority === 'medium' ? t('prio_med') : (task.priority === 'low' ? t('prio_low') : (task.priority || '-')));
    const assignee = (appData.users.find(u => u.id === task.assigneeId) || {}).name || '-';
    const fmt = (iso) => (typeof pdfFormatDateTime === 'function') ? pdfFormatDateTime(iso) : (iso || '-');

    let stackName = '';
    if (task.projectStackId) { const s = appData.projectStacks.find(x => x.id === task.projectStackId); if (s) stackName = s.name; }

    let h = `<div style="margin:0 0 18pt 0;">`;   /* ohne farbige Linie am linken Rand */
    /* Titel in einer abgerundeten Fläche in Stakeholder-Farbe (wie der Kartenkopf im PDF), Stack rechts */
    if (!noTitle) h += wordTitlePill(task.projectName || _t('x_unnamed_task'), stackName, task.stakeholderId ? shColor : accent);
    else if (stackName) h += `<div style="font-family:Helvetica,Arial,sans-serif; font-size:9pt; color:#6e7681; margin:0 0 2pt 0;">${escapeHtml(_t('x_stack'))}: ${escapeHtml(stackName)}</div>`;

    h += wordMetaTable([
        [_t('x_stakeholder'), wordPill(shName, shColor), true],
        [_t('x_status'), wordPill(statusLabel, statusColor), true],
        [_t('x_category'), wordPill(task.bucket || '-', bucketColor), true],
        [_t('x_priority'), wordPill(prioLabel, prioColor), true],
        [_t('x_assignee'), assignee],
        [_t('x_start'), fmt(task.startDate)],
        [_t('x_target'), fmt(task.dueDate)],
        [_t('x_effort'), `${task.spentTime || 0} / ${task.estimatedTime || 0} h`]
    ]);

    /* Aktivitätsverlauf (Zeiterfassung + Historie) als Bild; 17 cm = Satzspiegel A4 bei 2 cm Rand */
    if (actImg && actImg.url) {
        const wPx = 640, hPx = Math.round(actImg.h / actImg.w * wPx);
        /* Titel selbst in Grossbuchstaben setzen, damit „h" bei den Stunden klein bleibt */
        h += wordSection(t('activity_chart_title')).replace('text-transform:uppercase;', '').replace(/>([^<]*)<\/div>$/, (m0, txt) => `>${txt.toLocaleUpperCase()}${actImg.hasLogs ? ` <span style="color:#6e7681; font-weight:normal;">· ${ttNum(actImg.total)} h</span>` : ''}</div>`);
        h += `<p style="margin:0 0 6pt 0;"><img src="${actImg.url}" width="${wPx}" height="${hPx}" style="width:17cm; height:${(hPx / wPx * 17).toFixed(2)}cm;" /></p>`;
    }

    if (task.description && task.description.trim() && task.description !== '<br>') {
        h += wordSection(t('sec_notes'));
        h += `<div style="font-family:Helvetica,Arial,sans-serif; font-size:10pt; color:#22262b;">${task.description}</div>`;
    }
    if (task.checklist && task.checklist.length) {
        h += wordSection(t('sec_checklist'));
        h += wordChecklist(task.checklist);
    }
    if (task.files && task.files.length) {
        h += wordSection(t('sec_files'));
        h += wordFilesList(task.files);
    }
    if (task.notes && String(task.notes).trim()) {
        h += wordSection(t('sec_history'));
        h += `<div style="font-family:Helvetica,Arial,sans-serif; font-size:9.5pt; color:#6e7681; white-space:pre-wrap;">${escapeHtml(task.notes).replace(/\r?\n/g, '<br>')}</div>`;
    }
    return h + `</div>`;
}

/* Word-Export einer einzelnen Aufgabe (aus dem Aufgaben-Modal, Teilen > Word) */
function exportSingleTaskWord() {
    const id = document.getElementById('taskId').value;
    const t_obj = appData.tasks.find(x => x.id === id);
    if (!t_obj) return;
    return exportWord({ tasks: [t_obj], title: t_obj.projectName || _t('x_task'), filename: `${_t('x_task')}_${String(t_obj.projectName || _t('x_task')).replace(/\s+/g, '_')}.doc` });
}

/* Word-Export eines Projekt-Stacks inkl. seiner Aufgaben (Teilen > Word) */
function exportSingleStackWord() {
    const id = document.getElementById('s_id').value;
    const stack = appData.projectStacks.find(s => s.id === id);
    if (!stack) return;
    const tasks = appData.tasks.filter(t_obj => t_obj.projectStackId === id);
    return exportWord({ tasks, stack, title: stack.name || _t('x_stack'), filename: `Stack_${String(stack.name || 'Stack').replace(/\s+/g, '_')}.doc` });
}

async function exportWord(opts) {
    const accent = wordAccent();
    const logo = appData.settings.companyLogo;
    const company = appData.settings.companyName || '';
    const today = new Date().toLocaleDateString(ttLocale());
    const scoped = opts && Array.isArray(opts.tasks);

    /* Welche Aufgaben gehören in den Bericht? */
    let tasks = [];
    if (scoped) tasks = opts.tasks;
    else { try { tasks = (currentView === 'time') ? [] : getFilteredTasks(); } catch (e) { tasks = []; } }

    const docTitle = (opts && opts.title) ? opts.title
        : ((tasks.length === 1)
            ? (tasks[0].projectName || _t('x_task'))
            : `ProMan – ${t('view_' + currentView) !== 'view_' + currentView ? t('view_' + currentView) : currentView}`);

    /* Kopfbereich: Logo oben links, Titel daneben, dünne Trennlinie */
    let header = `<table cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; margin-bottom:6pt;"><tr>`;
    if (logo) {
        header += `<td style="width:3cm; vertical-align:middle; padding-right:10pt;"><img src="${logo}" width="85" style="max-width:3cm; width:3cm; height:auto;" /></td>`;
    }
    header += `<td style="vertical-align:middle;">
            <div style="font-family:Helvetica,Arial,sans-serif; font-size:18pt; font-weight:bold; color:#22262b;">${escapeHtml(docTitle)}</div>
            ${company ? `<div style="font-family:Helvetica,Arial,sans-serif; font-size:9.5pt; color:#6e7681; margin-top:2pt;">${escapeHtml(company)}</div>` : ''}
        </td>
        <td style="vertical-align:middle; text-align:right; font-family:Helvetica,Arial,sans-serif; font-size:9pt; color:#6e7681; white-space:nowrap;">${today}</td>
    </tr></table>
    <div style="border-bottom:2pt solid ${accent}; margin-bottom:16pt;"></div>`;

    /* Inhalt: bestehender Bericht + vollständige Aufgabendetails */
    let body = '';
    if (!scoped) { try { body = generateRichTextReport() || ''; } catch (e) { body = ''; } }
    else if (opts.stack) { body = wordStackBlock(opts.stack); }

    let details = '';
    if (tasks.length) {
        /* keine Überschrift „Details" mehr; bei einer einzelnen Aufgabe steht ihr Name schon im Dokumentkopf,
           daher entfällt dort der zweite Titel (Titelbalken) */
        const single = scoped && !opts.stack && tasks.length === 1 && String(docTitle) === String(tasks[0].projectName || _t('x_task'));
        /* Jede Aufgabe auf einer neuen Seite – ausser der ersten, wenn davor nur der Dokumentkopf steht */
        const PB = `<br clear="all" style="mso-special-character:line-break; page-break-before:always">`;
        let first = true;
        for (const tk of tasks) {
            let img = null;
            try { img = await taskActivityChartImage(tk); } catch (e) { console.warn('Aktivitätsverlauf für Word fehlgeschlagen', e); }
            if (!first || body) details += PB;
            first = false;
            details += wordTaskBlock(tk, img, single);
        }
    }

    let attachments = '';
    try {
        if (tasks.length) {
            showToast(_t('att_preparing'), 'info');
            attachments = await buildAttachmentsHtmlForWord(tasks);
        }
    } catch (e) { console.warn('Anhänge für Word-Export fehlgeschlagen', e); }

    /* Echte Word-Fusszeile auf jeder Seite: Titel links, „Done with ProMan" Mitte, Seitenzahl rechts (Feld PAGE / NUMPAGES).
       Die Fusszeilen-Vorlage steht in einer ausserhalb der Seite verschobenen Tabelle, damit Word sie nicht
       zusätzlich am Dokumentende anzeigt. */
    const fcell = 'font-family:Helvetica,Arial,sans-serif; font-size:8pt; color:#6e7681; border-top:1pt solid #cccccc; padding-top:4pt;';
    const footer = `<table id="pmFtrTbl" border="0" cellspacing="0" cellpadding="0"><tr><td>
        <div style="mso-element:footer" id="pmf1"><p class="MsoFooter" style="margin:0;"></p>
        <table cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse;"><tr>
            <td style="${fcell} width:40%; text-align:left;">${escapeHtml(docTitle)}</td>
            <td style="${fcell} width:20%; text-align:center; white-space:nowrap;">Done with ProMan</td>
            <td style="${fcell} width:40%; text-align:right;"><span style='mso-field-code:" PAGE "'>1</span> / <span style='mso-field-code:" NUMPAGES "'>1</span></td>
        </tr></table></div>
    </td></tr></table>`;

    const fullHtml = `<html xmlns:v='urn:schemas-microsoft-com:vml' xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
<head><meta charset='utf-8'>
<style>
  @page { size: A4; margin: 2cm; }
  @page PmSection { size: 595.3pt 841.9pt; margin: 2cm 2cm 2cm 2cm; mso-footer-margin: 1cm; mso-footer: pmf1; }
  div.PmSection { page: PmSection; }
  p.MsoFooter { margin:0; font-size:8pt; }
  table#pmFtrTbl { margin: 0 0 0 900in; width: 1px; height: 1px; overflow: hidden; }
  body { font-family: Helvetica, Arial, sans-serif; color:#22262b; font-size:10pt; }
  h2, h3 { font-family: Helvetica, Arial, sans-serif; color:#22262b; }
  table { border-collapse: collapse; }
  v\\:* { behavior:url(#default#VML); }
</style>
</head>
<body><div class="PmSection">${header}${body}${details}${attachments}${footer}</div></body></html>`;

    const blob = new Blob(['\ufeff', fullHtml], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (opts && opts.filename) ? opts.filename : `ProMan_Export_${currentView}.doc`;
    a.click();
}

function exportICS() {
    let icsLines = [ "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ProMan//DE" ];
    const formatDate = (dateStr, isAllDay = false, addDays = 0) => {
        if (!dateStr) return null; let d = new Date(dateStr); if (addDays !== 0) d.setDate(d.getDate() + addDays);
        if (isAllDay) { return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); } 
        else { return d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0') + 'T' + String(d.getUTCHours()).padStart(2, '0') + String(d.getUTCMinutes()).padStart(2, '0') + String(d.getUTCSeconds()).padStart(2, '0') + 'Z'; }
    };
    const escapeText = (text) => text ? text.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,") : "";
    const addEvent = (uid, title, startStr, endStr, desc, isTimed) => {
        if (!startStr && !endStr) return; const start = startStr || endStr; const end = endStr || startStr;
        icsLines.push("BEGIN:VEVENT", `UID:${uid}@proman`, `DTSTAMP:${formatDate(new Date().toISOString(), false)}`);
        if (!isTimed) { icsLines.push(`DTSTART;VALUE=DATE:${formatDate(start, true)}`, `DTEND;VALUE=DATE:${formatDate(end, true, 1)}`); } 
        else { icsLines.push(`DTSTART:${formatDate(start, false)}`); let endDate = new Date(end); if (start === end) endDate.setHours(endDate.getHours() + 1); icsLines.push(`DTEND:${formatDate(endDate.toISOString(), false)}`); }
        icsLines.push(`SUMMARY:${escapeText(title)}`, `DESCRIPTION:${escapeText(desc)}`, "END:VEVENT");
    };

    getFilteredTasks().forEach(t_obj => {
        let desc = []; let plainDesc = t_obj.description ? t_obj.description.replace(/<[^>]*>?/gm, '') : '';
        if(plainDesc) desc.push(`${_t('x_notes')}: ${plainDesc}`); if(t_obj.history) desc.push(`${_t('x_history')}: ${t_obj.history}`);
        if(t_obj.files && t_obj.files.length) { desc.push(`${_t('x_files')}:`); t_obj.files.forEach(f => desc.push(`- ${f.type === 'path' ? f.path : f.name}`)); }
        let descStr = desc.join('\n');
        if(t_obj.startDate || t_obj.dueDate) addEvent(`task-${t_obj.id}`, `${_t('x_task')}: ${t_obj.projectName}`, t_obj.startDate, t_obj.dueDate, descStr, false);
        if(t_obj.checklist) t_obj.checklist.forEach((cl, idx) => { if(cl.dueDate && !cl.done) addEvent(`cl-${t_obj.id}-${idx}`, `${_t('ics_checkpoint')}: ${cl.title} (${t_obj.projectName})`, cl.dueDate, cl.dueDate, descStr, cl.dueDate.includes('T')); });
    });

    getFilteredStacks().forEach(s => {
        let plainNotes = s.notes ? s.notes.replace(/<[^>]*>?/gm, '') : ''; let descStr = plainNotes ? `${_t('x_notes')}: ${plainNotes}` : '';
        if(s.startDate || s.dueDate) addEvent(`stack-${s.id}`, `${_t('ics_project')}: ${s.name}`, s.startDate, s.dueDate, descStr, false);
        if(s.checklist) s.checklist.forEach((m, idx) => { if(m.dueDate && !m.done) addEvent(`ms-${s.id}-${idx}`, `${_t('ics_milestone')}: ${m.title} (${s.name})`, m.dueDate, m.dueDate, descStr, m.dueDate.includes('T')); });
    });

    icsLines.push("END:VCALENDAR"); const blob = new Blob([icsLines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `ProMan_Kalender_${new Date().toISOString().split('T')[0]}.ics`; a.click(); URL.revokeObjectURL(url);
    showToast(t('toast_pdf').replace('PDF', _t('ics_calendar')));
}

/* Wandelt einen Hex-Farbwert in ein [r,g,b]-Array (mit Fallback). */
/*
 * Text für die PDF-Standardschrift (Helvetica, WinAnsi/cp1252) aufbereiten.
 * Enthält eine Zeile auch nur EIN Zeichen außerhalb dieses Zeichensatzes (z. B. „→" aus
 * „Status geändert: A → B", das schmale Leerzeichen in Uhrzeiten, Emojis), schreibt jsPDF
 * die ganze Zeile 16-bit-kodiert. Viele PDF-Betrachter zeigen dann zwischen allen Buchstaben
 * Abstände – die Zeile wirkt wie im Blocksatz auf die volle Breite gezogen.
 */
const PDF_CHAR_MAP = {
    '\u2192': '->', '\u2190': '<-', '\u2194': '<->', '\u21D2': '=>', '\u21D0': '<=', '\u2191': '^', '\u2193': 'v',
    '\u2713': 'OK', '\u2714': 'OK', '\u2611': '[x]', '\u2610': '[ ]', '\u2717': 'x', '\u2718': 'x',
    '\u2265': '>=', '\u2264': '<=', '\u2260': '!=', '\u2248': '~', '\u2212': '-', '\u2010': '-', '\u2011': '-', '\u2012': '\u2013', '\u2015': '\u2014',
    '\u2032': "'", '\u2033': '"', '\u2300': '\u00D8', '\u2605': '*', '\u2606': '*', '\u25CF': '\u2022', '\u25E6': '-', '\u2043': '-',
    '\u202F': ' ', '\u2009': ' ', '\u2007': ' ', '\u2002': ' ', '\u2003': ' ', '\u2004': ' ', '\u2005': ' ', '\u2006': ' ', '\u2008': ' ', '\u200A': ' ', '\u205F': ' ', '\u3000': ' ',
    '\u200B': '', '\u200C': '', '\u200D': '', '\u2060': '', '\uFEFF': '', '\uFE0F': '', '\uFE0E': '', '\r': ''
};
const PDF_CP1252_EXTRA = '\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178';
function pdfSafe(text) {
    if (text === null || text === undefined) return text;
    if (typeof text !== 'string') return text;
    let s = text.normalize ? text.normalize('NFC') : text;
    s = s.replace(/[\u2190-\u21FF\u2010-\u2012\u2015\u2032\u2033\u2043\u2212\u2248\u2260\u2264\u2265\u2300\u25CF\u25E6\u2605\u2606\u2610\u2611\u2713\u2714\u2717\u2718\u2000-\u200D\u202F\u205F\u2060\u3000\uFEFF\uFE0E\uFE0F\r]/g, ch => (ch in PDF_CHAR_MAP ? PDF_CHAR_MAP[ch] : (/[\u2000-\u200A]/.test(ch) ? ' ' : '')));
    /* Alles, was danach noch außerhalb von cp1252 liegt (Emojis, Symbole), entfernen –
       Leerzeichen nur dort zusammenziehen, wo tatsächlich etwas entfernt wurde */
    let out = '';
    for (const ch of s) {
        const c = ch.codePointAt(0);
        out += (c < 0x100 || PDF_CP1252_EXTRA.includes(ch)) ? ch : '\u0000';
    }
    if (out.indexOf('\u0000') < 0) return out;
    return out.split('\n').map(line => line.replace(/^ *\u0000+ */, '').replace(/ *\u0000+ */g, ' ').replace(/\u0000/g, '')).join('\n');
}

/*
 * Markierungen (Hintergrundfarbe an Inline-Elementen) für html2canvas aufbereiten:
 * html2canvas füllt bei einem Inline-Element, das über einen Zeilenumbruch läuft, das GANZE
 * umschließende Rechteck – dadurch wurden ganze Passagen gelb (und Text davor verdeckt).
 * Die Markierung wird deshalb in einzelne Wort-Abschnitte zerlegt, die jeweils auf einer
 * Zeile liegen und korrekt eingefärbt werden.
 */
function pdfSplitInlineHighlights(root) {
    const INLINE = /^(SPAN|MARK|FONT|B|STRONG|I|EM|U|S|STRIKE|DEL|INS|SUB|SUP|A|CODE|SMALL|BIG|Q|ABBR)$/;
    const bgOf = (el) => {
        const bg = (el.style && el.style.backgroundColor) || (el.getAttribute && el.getAttribute('bgcolor')) || '';
        if (bg && !/^(transparent|initial|inherit|unset|rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\))$/i.test(bg.trim())) return bg;
        if (el.tagName === 'MARK') return 'yellow';
        return '';
    };
    Array.from(root.querySelectorAll('*')).forEach(el => {
        if (!INLINE.test(el.tagName)) return;
        const color = bgOf(el);
        if (!color) return;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const texts = []; while (walker.nextNode()) texts.push(walker.currentNode);
        texts.forEach(tn => {
            const parts = tn.nodeValue.match(/\s+|\S+\s*/g);
            if (!parts || parts.length < 2) {
                /* einzelnes Wort: trotzdem eigener Abschnitt, damit die Farbe nicht vom Elternelement abhängt */
                if (!parts) return;
            }
            const frag = document.createDocumentFragment();
            parts.forEach(part => { const s = document.createElement('span'); s.style.backgroundColor = color; s.textContent = part; frag.appendChild(s); });
            tn.parentNode.replaceChild(frag, tn);
        });
        el.style.backgroundColor = 'transparent';
        if (el.tagName === 'MARK') el.style.background = 'transparent';
        if (el.removeAttribute) el.removeAttribute('bgcolor');
    });
}

function pdfHexToRgb(hex, fallback = [34, 38, 43]) {
    if (!hex || typeof hex !== 'string') return fallback;
    const h = hex.replace('#', '').trim();
    if (h.length !== 6) return fallback;
    const r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
    return (isNaN(r) || isNaN(g) || isNaN(b)) ? fallback : [r, g, b];
}
/* Mischt eine Farbe mit Weiss auf (0 = Original, 1 = weiss) – für dezente Flächen. */
function pdfTint(rgb, amount) {
    return rgb.map(c => Math.round(c + (255 - c) * amount));
}
/* "2026-09-05T09:00" -> "05.09.2026" / "09:00" */
function pdfSplitIso(iso) {
    if (!iso) return { date: '', time: '' };
    const [d, tm] = String(iso).split('T');
    const parts = String(d).split('-');
    const date = parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : d;
    return { date, time: tm ? tm.substring(0, 5) : '' };
}
function pdfFormatDateTime(iso) {
    const { date, time } = pdfSplitIso(iso);
    if (!date) return '-';
    return time ? `${date}, ${time}` : date;
}
/*
 * Meta-Text eines Checklistenpunkts / Meilensteins – identisch zur Darstellung
 * in der Webapp: Startdatum + Startzeit, Dauer und daraus errechnetes Ende.
 * (Früher wurde nur die Endzeit aus dueDate gezeigt, was nicht zur App passte.)
 */

function pdfChecklistMeta(cl) {
    /* Keine berechnete Zeitspanne mehr (z. B. „07:30–09:30"): Sie ging bei Punkten ohne
       Uhrzeit vom Arbeitsbeginn aus und stimmte so oft nicht. Angezeigt wird nur, was der
       User selbst festgelegt hat:
         Datum + Dauer             → „12.10.2026, 2 Std"
         Datum + Uhrzeit + Dauer   → „12.10.2026, 14:00, 2 Std"
         Datum ohne Uhrzeit/Dauer  → „23.10.2026, ganztägig"
       Ganztägig = keine Uhrzeit und keine eigene Dauer. Ohne Dauer füllt die App intern
       die Länge des Arbeitstags ein – diese Dauer gilt deshalb ebenfalls als ganztägig. */
    const meta = [];
    const s = pdfSplitIso(cl.startDate);
    const e = pdfSplitIso(cl.dueDate);
    const durMin = parseInt(cl.duration, 10) || 0;
    const fmtDur = mins => { const h = Math.floor(mins / 60), m = mins % 60; return h > 0 ? (m > 0 ? `${h} ${_t('u_h')} ${m} ${_t('u_min')}` : `${h} ${_t('u_h')}`) : `${m} ${_t('u_min')}`; };
    let dayMin = 0;
    try { dayMin = Math.max(0, _hhmmToMin(getWorkDayEnd()) - _hhmmToMin(getWorkDayStart())); } catch (err) {}
    const noTime = !!cl.allDay || !s.time;
    const wholeDay = noTime && (durMin <= 0 || (dayMin > 0 && durMin === dayMin));

    const parts = [];
    const date = s.date || e.date;
    if (date) parts.push(date);
    if (s.date && !cl.allDay && s.time) parts.push(s.time);
    if (date && wholeDay) parts.push(_t('pdf_all_day'));
    else if (durMin > 0) parts.push(fmtDur(durMin));
    if (parts.length) meta.push(parts.join(', '));

    if (cl.assigneeId) { const u = appData.users.find(x => x.id === cl.assigneeId); if (u) meta.push(u.name); }
    return meta.join(' · ');
}

/* ── Bilder im PDF ──────────────────────────────────────────────
   Alle Bilder werden als JPEG (Qualität hoch = 0.92) eingebettet und auf höchstens 300 Pixel pro Zoll
   bezogen auf ihre gedruckte Grösse verkleinert (nie vergrössert). Transparenz wird auf Weiss gelegt. */
const PDF_IMG_PPI = 300, PDF_JPEG_QUALITY = 0.92;
const pdfTargetPx = (mm) => Math.max(1, Math.round(mm / 25.4 * PDF_IMG_PPI));
function pdfLoadImage(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
async function pdfAddImageJpeg(doc, src, x, y, wMm, hMm) {
    try {
        const el = typeof src === 'string' ? await pdfLoadImage(src) : src;   /* Daten-URL oder Canvas */
        const sw = el.naturalWidth || el.width, sh = el.naturalHeight || el.height;
        const k = Math.min(1, pdfTargetPx(wMm) / sw, pdfTargetPx(hMm) / sh);
        let data;
        if (typeof src === 'string' && /^data:image\/jpe?g/i.test(src) && k >= 0.999) data = src;   /* passt schon → nicht neu kodieren */
        else {
            const tw = Math.max(1, Math.round(sw * k)), th = Math.max(1, Math.round(sh * k));
            const cv = document.createElement('canvas'); cv.width = tw; cv.height = th;
            const c = cv.getContext('2d'); c.fillStyle = '#ffffff'; c.fillRect(0, 0, tw, th);
            c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(el, 0, 0, tw, th);
            data = cv.toDataURL('image/jpeg', PDF_JPEG_QUALITY);
        }
        doc.addImage(data, 'JPEG', x, y, wMm, hMm);
    } catch (e) {
        console.warn('JPEG-Einbettung fehlgeschlagen – Bild wird als PNG eingebettet', e);
        doc.addImage(typeof src === 'string' ? src : src.toDataURL('image/png'), 'PNG', x, y, wMm, hMm);
    }
}

async function createPDF(tasksArray, docTitle, filename, stackObj = null, extraFiles = []) {
    if(typeof window.jspdf === 'undefined' || typeof html2canvas === 'undefined') { return showToast(_t('pdf_loading'), 'error'); }
    showToast(_t('pdf_generating'), 'info');
    const { jsPDF } = window.jspdf; const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });   /* compress: Text/Linien komprimiert */
    {
        const _text = doc.text.bind(doc), _split = doc.splitTextToSize.bind(doc), _width = doc.getTextWidth.bind(doc);
        doc.text = (txt, ...rest) => _text(Array.isArray(txt) ? txt.map(pdfSafe) : pdfSafe(txt), ...rest);
        doc.splitTextToSize = (txt, ...rest) => _split(pdfSafe(String(txt)), ...rest);
        doc.getTextWidth = (txt) => _width(pdfSafe(String(txt)));
    }
    const pageHeight = doc.internal.pageSize.height; const pageWidth = doc.internal.pageSize.width;
    const M = 14;                       /* Seitenrand */
    const contentWidth = pageWidth - (M * 2);
    const FOOTER_H = 14;                /* reservierter Fussbereich */
    const bottomLimit = pageHeight - FOOTER_H;

    /* ── Farbschema aus den Nutzereinstellungen ── */
    const ACCENT = pdfHexToRgb(appData.customColor, [0, 112, 242]);
    const INK = [34, 38, 43];           /* Haupttext (Graphit wie in der App) */
    const MUTED = [110, 118, 129];      /* Sekundärtext */
    const BORDER = [226, 229, 233];     /* Linien */
    const SOFT = pdfTint(ACCENT, 0.90); /* sehr helle Akzentfläche */

    const setInk = () => doc.setTextColor(INK[0], INK[1], INK[2]);
    const setMuted = () => doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);

    const PAGE_TOP = 20;                /* Startposition auf Folgeseiten */
    function ensureSpace(needed, y) {
        if (y + needed > bottomLimit) { doc.addPage(); return PAGE_TOP; }
        return y;
    }

    function printWrappedText(text, x, y, maxWidth, fontSize = 10, isBold = false) { 
        if(!text) return y; doc.setFontSize(fontSize); doc.setFont("helvetica", isBold ? "bold" : "normal"); 
        const lines = doc.splitTextToSize(String(text), maxWidth);
        const lh = fontSize > 10 ? 6.4 : 5;
        /* Passt der Block auf die aktuelle Seite → am Stück; sonst zeilenweise über Seiten fortsetzen
           (ein Block, der länger als eine Seite ist, lief früher unten aus der Seite heraus). */
        if (y + (lines.length * lh) <= bottomLimit) { doc.text(lines, x, y); return y + (lines.length * lh); }
        const tc = doc.getTextColor ? doc.getTextColor() : null;
        lines.forEach(line => {
            if (y + lh > bottomLimit) { doc.addPage(); y = PAGE_TOP; doc.setFontSize(fontSize); doc.setFont("helvetica", isBold ? "bold" : "normal"); if (tc) doc.setTextColor(tc); }
            doc.text(line, x, y); y += lh;
        });
        return y;
    }
    /* Geschätzte Höhe eines Textblocks (gleiche Umbruch-/Zeilenlogik wie printWrappedText) */
    function wrappedTextH(text, maxWidth, fontSize = 10) {
        if (!text) return 0; doc.setFontSize(fontSize); doc.setFont("helvetica", "normal");
        return doc.splitTextToSize(String(text), maxWidth).length * (fontSize > 10 ? 6.4 : 5);
    }

    /* Abschnittstitel – mit Abstand davor und nie allein am Seitenende:
       need = Höhe des folgenden Inhalts. Passt der ganze Abschnitt auf eine Seite, wird er
       zusammengehalten (bei Bedarf auf die nächste Seite); ist er länger als eine Seite,
       bleibt mindestens ein Anfang (ca. 18 mm) bei der Überschrift. */
    function sectionTitle(label, y, need = 0) {
        const HEAD = 5.5, GAP = 5;
        if (y > PAGE_TOP + 1) y += GAP;
        const keep = (need > 0 && need + HEAD <= bottomLimit - PAGE_TOP) ? need : Math.min(need || 14, 18);
        if (y + HEAD + keep > bottomLimit) { doc.addPage(); y = PAGE_TOP; }
        doc.setFontSize(10); doc.setFont("helvetica", "bold"); setInk();
        doc.text(String(label).toUpperCase(), M, y);
        return y + HEAD;
    }

    /* Zweispaltige Kennzahl-Zeile */
    function metaRow(l1, v1, l2, v2, y) {
        y = ensureSpace(7, y);
        const colW = contentWidth / 2;
        doc.setFontSize(8.5); doc.setFont("helvetica", "bold"); setMuted();
        doc.text(String(l1).toUpperCase(), M, y);
        if (l2) doc.text(String(l2).toUpperCase(), M + colW, y);
        doc.setFontSize(10); doc.setFont("helvetica", "normal"); setInk();
        doc.text(doc.splitTextToSize(String(v1 || '-'), colW - 6)[0] || '-', M, y + 4.6);
        if (l2) doc.text(doc.splitTextToSize(String(v2 || '-'), colW - 6)[0] || '-', M + colW, y + 4.6);
        return y + 10;
    }

    /* Farbige Pill-Bubble (wie die Chips in der Webapp): helle Tönung + farbiger Rand/Text */
    function drawPill(text, rgb, x, y, maxW) {
        const label = String(text || '-');
        doc.setFontSize(8.8); doc.setFont("helvetica", "bold");
        const padX = 2.6, h = 5.4;
        let txt = label;
        let tw = doc.getTextWidth ? doc.getTextWidth(txt) : (txt.length * 1.8);
        if (tw + padX * 2 > maxW) {
            /* Text kürzen, damit die Pille nicht über die Spalte hinausläuft */
            while (txt.length > 1 && (doc.getTextWidth ? doc.getTextWidth(txt + '…') : (txt.length + 1) * 1.8) + padX * 2 > maxW) txt = txt.slice(0, -1);
            txt += '…';
            tw = doc.getTextWidth ? doc.getTextWidth(txt) : (txt.length * 1.8);
        }
        const w = Math.min(maxW, tw + padX * 2);
        const fill = pdfTint(rgb, 0.82);
        doc.setFillColor(fill[0], fill[1], fill[2]);
        doc.setDrawColor(rgb[0], rgb[1], rgb[2]); doc.setLineWidth(0.25);
        doc.roundedRect(x, y - h + 1.5, w, h, h / 2, h / 2, 'FD');
        doc.setTextColor(rgb[0], rgb[1], rgb[2]);
        doc.text(txt, x + padX, y);
        setInk();
        return w;
    }

    /* Zweispaltige Zeile mit farbigen Pill-Bubbles */
    function metaRowPills(l1, v1, c1, l2, v2, c2, y) {
        y = ensureSpace(8, y);
        const colW = contentWidth / 2;
        doc.setFontSize(8.5); doc.setFont("helvetica", "bold"); setMuted();
        doc.text(String(l1).toUpperCase(), M, y);
        if (l2) doc.text(String(l2).toUpperCase(), M + colW, y);
        drawPill(v1, c1, M, y + 5.2, colW - 8);
        if (l2) drawPill(v2, c2, M + colW, y + 5.2, colW - 8);
        return y + 10.5;
    }

    /* Höhe eines Checklisten-Eintrags (gleiche Rechnung wie checklistRow) */
    function checklistRowH(cl, indent = 0) {
        const metaStr = pdfChecklistMeta(cl);
        doc.setFontSize(9.5); doc.setFont("helvetica", "normal");
        const titleW = contentWidth - indent - 8 - (metaStr ? 62 : 0);
        const lines = doc.splitTextToSize(String(cl.title || ''), Math.max(20, titleW));
        return Math.max(5.6, lines.length * 4.6) + 1.2;
    }
    const checklistH = (list, indent) => (list || []).reduce((a, cl) => a + checklistRowH(cl, indent), 0);

    /* Checklisten-/Milestone-Eintrag mit gezeichneter Checkbox */
    function checklistRow(cl, y, indent = 0) {
        const x = M + indent;
        const metaStr = pdfChecklistMeta(cl);
        doc.setFontSize(9.5); doc.setFont("helvetica", "normal");
        const titleW = contentWidth - indent - 8 - (metaStr ? 62 : 0);
        const lines = doc.splitTextToSize(String(cl.title || ''), Math.max(20, titleW));
        const rowH = Math.max(5.6, lines.length * 4.6);
        y = ensureSpace(rowH + 2, y);

        /* Checkbox */
        doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]); doc.setLineWidth(0.3);
        if (cl.done) {
            doc.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
            doc.roundedRect(x, y - 3.1, 3.6, 3.6, 0.6, 0.6, 'F');
            doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.45);
            doc.line(x + 0.9, y - 1.3, x + 1.6, y - 0.6);
            doc.line(x + 1.6, y - 0.6, x + 2.8, y - 2.3);
            doc.setLineWidth(0.3);
        } else {
            doc.roundedRect(x, y - 3.1, 3.6, 3.6, 0.6, 0.6, 'S');
        }

        if (cl.done) { setMuted(); } else { setInk(); }
        doc.text(lines, x + 6, y);
        if (metaStr) {
            doc.setFontSize(8); setMuted();
            doc.text(metaStr, pageWidth - M, y, { align: 'right' });
        }
        return y + rowH + 1.2;
    }

    async function renderRTFToPDF(htmlStr, x, y, maxWidth, title) {
        if(!htmlStr || htmlStr.trim()==='' || htmlStr==='<br>') return y;
        const tempDiv = document.createElement('div'); tempDiv.className = 'rte-content'; tempDiv.style.position = 'absolute'; tempDiv.style.left = '-9999px'; tempDiv.style.top = '0'; tempDiv.style.width = '700px'; tempDiv.style.background = '#ffffff'; tempDiv.style.color = '#000000'; tempDiv.style.padding = '10px'; tempDiv.style.boxSizing = 'border-box'; tempDiv.style.wordBreak = 'break-word'; tempDiv.style.maxHeight = 'none'; tempDiv.style.height = 'auto'; tempDiv.style.overflow = 'visible'; tempDiv.innerHTML = htmlStr; pdfSplitInlineHighlights(tempDiv); document.body.appendChild(tempDiv);
        try {
            /* so fein rendern, dass die gedruckte Breite 300 ppi erreicht (700 px Layoutbreite) */
            const canvas = await html2canvas(tempDiv, { scale: Math.max(2, pdfTargetPx(maxWidth) / 700), useCORS: true, windowWidth: 720 });
            if(document.body.contains(tempDiv)) document.body.removeChild(tempDiv);
            const pxPerMm = canvas.width / maxWidth;
            /* Überschrift erst jetzt setzen – die Höhe des Inhalts ist nun bekannt */
            if (title) y = sectionTitle(title, y, canvas.height / pxPerMm);
            else if (y + 12 > bottomLimit) { doc.addPage(); y = 20; }
            let srcY = 0; let destY = y; const totalSrcH = canvas.height;
            while (srcY < totalSrcH) {
                const availMm = bottomLimit - destY;
                if (availMm < 8) { doc.addPage(); destY = 20; continue; }
                let sliceSrcH = Math.min(totalSrcH - srcY, availMm * pxPerMm);
                const slice = document.createElement('canvas');
                slice.width = canvas.width; slice.height = Math.ceil(sliceSrcH);
                const sctx = slice.getContext('2d');
                sctx.fillStyle = '#ffffff'; sctx.fillRect(0, 0, slice.width, slice.height);
                sctx.drawImage(canvas, 0, srcY, canvas.width, sliceSrcH, 0, 0, canvas.width, sliceSrcH);
                const sliceMmH = sliceSrcH / pxPerMm;
                await pdfAddImageJpeg(doc, slice, x, destY, maxWidth, sliceMmH);
                srcY += sliceSrcH; destY += sliceMmH;
                if (srcY < totalSrcH) { doc.addPage(); destY = 20; }
            }
            return destY + 4;
        } catch(e) { if(document.body.contains(tempDiv)) document.body.removeChild(tempDiv); if (title) y = sectionTitle(title, y, 6); return printWrappedText(_t('pdf_rtf_error'), x, y, maxWidth); }
    }

    /* ── Kopfbereich: ohne Hintergrundfarbe, Titel in Schwarz ── */
    const bandH = 26;
    let titleX = M;
    if(appData.settings.companyLogo) {
        try {
            const imgProps = doc.getImageProperties(appData.settings.companyLogo);
            const logoH = 12; const logoW = (imgProps.width * logoH) / imgProps.height;
            await pdfAddImageJpeg(doc, appData.settings.companyLogo, M, (bandH - logoH) / 2, logoW, logoH);
            titleX = M + logoW + 6;
        } catch(e) { console.warn('Logo konnte nicht geladen werden', e); }
    }
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(16); doc.setFont("helvetica", "bold");
    /* Export einer einzelnen Aufgabe: Titel steht im farbigen Kartenkopf – oben neben dem Logo entfällt er */
    const singleTask = tasksArray.length === 1 && !stackObj && String(docTitle) === String(tasksArray[0].projectName || '');
    if (!singleTask) doc.text(doc.splitTextToSize(String(docTitle), pageWidth - titleX - M - 46)[0], titleX, 15);
    doc.setFontSize(8.5); doc.setFont("helvetica", "normal");
    setMuted();
    const companyName = (appData.settings && appData.settings.companyName) ? appData.settings.companyName : '';
    if (companyName) { if (singleTask) { doc.setFontSize(10.5); doc.setFont("helvetica", "bold"); setInk(); } doc.text(companyName, titleX, singleTask ? 15 : 20.5); doc.setFontSize(8.5); doc.setFont("helvetica", "normal"); setMuted(); }
    doc.text(new Date().toLocaleDateString(ttLocale()), pageWidth - M, 15, { align: 'right' });
    doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]); doc.setLineWidth(0.4);
    doc.line(M, bandH, pageWidth - M, bandH);

    let yPos = bandH + 12;
    setInk();

    /* ── Projekt-Stack-Kopf ── */
    if(stackObj) {
        const boxH = 15;
        doc.setFillColor(SOFT[0], SOFT[1], SOFT[2]);
        doc.roundedRect(M, yPos, contentWidth, boxH, 2, 2, 'F');
        doc.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
        doc.rect(M, yPos, 2.5, boxH, 'F');
        doc.setFontSize(8.5); doc.setFont("helvetica", "bold"); setMuted();
        doc.text(_t('x_stack').toUpperCase(), M + 7, yPos + 5.5);
        doc.setFontSize(13); doc.setFont("helvetica", "bold"); setInk();
        doc.text(doc.splitTextToSize(String(stackObj.name || '-'), contentWidth - 14)[0], M + 7, yPos + 11.5);
        yPos += boxH + 8;

        if(stackObj.startDate || stackObj.dueDate) {
            yPos = metaRow(_t('x_start'), pdfFormatDateTime(stackObj.startDate), _t('x_target'), pdfFormatDateTime(stackObj.dueDate), yPos);
        }
        if(stackObj.notes) { yPos = await renderRTFToPDF(stackObj.notes, M, yPos, contentWidth, _t('x_notes')); yPos += 2; }
        if(stackObj.checklist && stackObj.checklist.length > 0) {
            yPos = sectionTitle(_t('x_milestones'), yPos, checklistH(stackObj.checklist, 2));
            stackObj.checklist.forEach(cl => { yPos = checklistRow(cl, yPos, 2); });
            yPos += 3;
        }
        doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]); doc.setLineWidth(0.4);
        doc.line(M, yPos, pageWidth - M, yPos); yPos += 9;
    }

    if(tasksArray.length === 0) { doc.setFontSize(11); setMuted(); doc.text(_t('x_no_tasks'), M, yPos); }

    /* ── Aufgabenkarten ── */
    for (let index = 0; index < tasksArray.length; index++) {
        const task = tasksArray[index];
        /* Jede Aufgabe beginnt auf einer neuen Seite – ausser der ersten, wenn davor nur der Dokumentkopf steht */
        if (index > 0 || stackObj) { doc.addPage(); yPos = PAGE_TOP; }
        else yPos = ensureSpace(62, yPos);

        /* Akzentfarbe: Stakeholder-Farbe, sonst Nutzerfarbe */
        let cardColor = ACCENT; let shName = '-';
        if(task.stakeholderId) {
            const sh = appData.stakeholders.find(s => s.id === task.stakeholderId);
            if(sh) { shName = sh.name; cardColor = pdfHexToRgb(sh.color, ACCENT); }
        }

        /* Kopfzeile der Karte – immer, auch beim Export einer einzelnen Aufgabe (einheitliches Design) */
        {
            const headH = 11;
            doc.setFillColor(cardColor[0], cardColor[1], cardColor[2]);
            doc.roundedRect(M, yPos, contentWidth, headH, 1.8, 1.8, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFont("helvetica", "bold"); doc.setFontSize(11.5);
            let stackSuffix = '';
            if(!stackObj && task.projectStackId) { const stack = appData.projectStacks.find(ps => ps.id === task.projectStackId); if(stack) stackSuffix = stack.name; }
            const titleMax = contentWidth - 10 - (stackSuffix ? 52 : 0);
            doc.text(doc.splitTextToSize(String(task.projectName || _t('x_unnamed_task')), titleMax)[0], M + 5, yPos + 7.4);
            if(stackSuffix) {
                doc.setFontSize(8.5); doc.setFont("helvetica", "normal");
                doc.text(doc.splitTextToSize(stackSuffix, 48)[0], pageWidth - M - 5, yPos + 7.2, { align: 'right' });
            }
            yPos += headH + 7;
            setInk();
        }

        /* Kennzahlen */
        const st = appData.statuses.find(s => s.id === task.status);
        const statusLabel = st ? (statusTitle(st)) : '-';
        const statusColor = pdfHexToRgb(getStatusColor(st), [51, 59, 68]);
        const shColor = task.stakeholderId ? cardColor : [130, 138, 148];
        const bucketColor = task.bucket ? pdfHexToRgb(getBucketColor(task.bucket), ACCENT) : [130, 138, 148];
        const PRIO_COLORS = { high: [217, 52, 43], medium: [232, 163, 23], low: [31, 148, 99] };
        const prioColor = PRIO_COLORS[task.priority] || [130, 138, 148];
        const prioLabel = task.priority === 'high' ? t('prio_high') : (task.priority === 'medium' ? t('prio_med') : (task.priority === 'low' ? t('prio_low') : (task.priority || '-')));

        yPos = metaRowPills(_t('x_stakeholder'), shName, shColor, _t('x_status'), statusLabel, statusColor, yPos);
        yPos = metaRowPills(_t('x_category'), task.bucket || '-', bucketColor, _t('x_priority'), prioLabel, prioColor, yPos);
        yPos = metaRow(_t('x_start'), pdfFormatDateTime(task.startDate), _t('x_target'), pdfFormatDateTime(task.dueDate), yPos);
        yPos = metaRow(_t('x_effort'), `${task.spentTime || 0} / ${task.estimatedTime || 0} h`, _t('x_assignee'), (() => { const u = appData.users.find(x => x.id === task.assigneeId); return u ? u.name : '-'; })(), yPos);
        yPos += 1;

        /* Aktivitätsverlauf (Zeiterfassung + Historie) als Grafik */
        try {
            const img = await taskActivityChartImage(task, { scale: pdfTargetPx(contentWidth) / 1000 });
            if (img) {
                const hMm = img.h / img.w * contentWidth;
                yPos = sectionTitle(t('activity_chart_title'), yPos, hMm + 2);
                if (img.hasLogs) { doc.setFontSize(10); doc.setFont("helvetica", "bold"); setInk(); doc.text(ttNum(img.total) + ' h', pageWidth - M, yPos - 5.5, { align: 'right' }); }
                await pdfAddImageJpeg(doc, img.url, M, yPos - 1, contentWidth, hMm);
                yPos += hMm + 4;
            }
        } catch (e) { console.warn('Aktivitätsverlauf für PDF fehlgeschlagen', e); }

        if(task.description) { yPos = await renderRTFToPDF(task.description, M, yPos, contentWidth, _t('x_notes')); yPos += 2; }
        if(task.checklist && task.checklist.length > 0) {
            yPos = sectionTitle(_t('x_checklist'), yPos, checklistH(task.checklist, 2));
            task.checklist.forEach(cl => { yPos = checklistRow(cl, yPos, 2); });
            yPos += 3;
        }
        if(task.notes) { yPos = sectionTitle(_t('x_history'), yPos, wrappedTextH(task.notes, contentWidth, 9.5)); doc.setFontSize(9.5); setMuted(); yPos = printWrappedText(task.notes, M, yPos, contentWidth, 9.5, false); setInk(); yPos += 3; }
        if(task.files && task.files.length > 0) {
            yPos = sectionTitle(_t('x_files'), yPos, task.files.reduce((a, f) => a + wrappedTextH(`• ${f.type === 'blob' ? f.name : f.path}`, contentWidth - 4, 9), 0));
            doc.setFontSize(9); setMuted();
            task.files.forEach(f => { const fname = f.type === 'blob' ? f.name : f.path; yPos = printWrappedText(`• ${fname}`, M + 2, yPos, contentWidth - 4, 9, false); });
            setInk(); yPos += 3;
        }

        yPos += 6;
    }

    /* ── Vom Nutzer ausgewählte Anhänge (optional, aus dem Export-Dialog) ── */
    if (extraFiles && extraFiles.length > 0) {
        doc.addPage(); yPos = 20;
        yPos = sectionTitle(t('pdfx_section_title'), yPos); yPos += 2;

        for (const file of extraFiles) {
            /* Anhänge fein genug für 300 ppi erfassen (Druckbreite bis 18 cm) */
            const imgs = await captureFileObjectAsImages(file, 50, null, { maxDim: 3000, pdfScale: 3.6, textScale: 3, type: 'image/jpeg', quality: 0.95 });
            if (imgs.length === 0) {
                doc.setFontSize(9); setMuted();
                yPos = printWrappedText(`• ${file.name} (${t('pdfx_not_renderable')})`, M, yPos, contentWidth, 9, false);
                setInk();
                continue;
            }
            for (let i = 0; i < imgs.length; i++) {
                const dataUrl = imgs[i];
                try {
                    const props = doc.getImageProperties(dataUrl);
                    let imgW = contentWidth;
                    let imgH = (props.height * imgW) / props.width;
                    const label = file.name + (imgs.length > 1 ? ` (${t('fv_page')} ${i + 1}/${imgs.length})` : '');
                    const maxH = bottomLimit - 28;
                    if (imgH > maxH) { imgH = maxH; imgW = (props.width * imgH) / props.height; }
                    if (yPos + imgH + 12 > bottomLimit) { doc.addPage(); yPos = 20; }
                    doc.setFontSize(8.5); setMuted();
                    doc.text(label, M, yPos + 2); yPos += 5;
                    setInk();
                    doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]); doc.setLineWidth(0.3);
                    doc.rect(M, yPos, imgW, imgH, 'S');
                    await pdfAddImageJpeg(doc, dataUrl, M, yPos, imgW, imgH);
                    yPos += imgH + 8;
                } catch (e) { console.warn('Anhang konnte nicht eingebettet werden', e); }
            }
        }
    }

    /* ── Fusszeile auf allen Seiten ── */
    try {
        const total = typeof doc.getNumberOfPages === 'function' ? doc.getNumberOfPages() : (doc.internal.getNumberOfPages ? doc.internal.getNumberOfPages() : 1);
        for (let p = 1; p <= total; p++) {
            if (typeof doc.setPage === 'function') doc.setPage(p);
            doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]); doc.setLineWidth(0.3);
            doc.line(M, pageHeight - 10, pageWidth - M, pageHeight - 10);
            doc.setFontSize(8); doc.setFont("helvetica", "normal");
            doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
            doc.text(doc.splitTextToSize(String(docTitle), contentWidth / 2 - 22)[0] || '', M, pageHeight - 6);
            doc.text('Done with ProMan', pageWidth / 2, pageHeight - 6, { align: 'center' });
            doc.text(`${p} / ${total}`, pageWidth - M, pageHeight - 6, { align: 'right' });
        }
    } catch(e) { console.warn('Fusszeile konnte nicht gesetzt werden', e); }

    doc.save(filename); showToast(t('toast_pdf'));
}

/* ═══════════════════════════════════════════════════════════
   PDF-EXPORT-DIALOG: optional Bilder/PDFs mit anhängen
   ═══════════════════════════════════════════════════════════ */
let _pdfExportRunner = null;      /* (extraFiles) => Promise */
let pdfExportExtraFiles = [];     /* nur für diesen Dialog, nichts wird gespeichert */

function openPdfExportModal(runner) {
    _pdfExportRunner = runner;
    pdfExportExtraFiles = [];
    const inp = document.getElementById('pdfx_input'); if (inp) inp.value = '';
    renderPdfExportFileList();
    const m = document.getElementById('pdfExportModal'); if (m) m.classList.add('active');
}
function closePdfExportModal() {
    const m = document.getElementById('pdfExportModal'); if (m) m.classList.remove('active');
    pdfExportExtraFiles = [];
    _pdfExportRunner = null;
}
function addPdfExportFiles(input) {
    if (!input.files || !input.files.length) return;
    Array.from(input.files).forEach(f => pdfExportExtraFiles.push(f));
    input.value = '';
    renderPdfExportFileList();
}
function removePdfExportFile(i) { pdfExportExtraFiles.splice(i, 1); renderPdfExportFileList(); }
function renderPdfExportFileList() {
    const c = document.getElementById('pdfx_list'); if (!c) return;
    if (pdfExportExtraFiles.length === 0) {
        c.innerHTML = `<p style="font-size:12px; color:var(--text-muted); text-align:center; padding:14px 0;">${t('pdfx_none')}</p>`;
        return;
    }
    c.innerHTML = pdfExportExtraFiles.map((f, i) => {
        const kind = guessFileKind(f.name, f.type);
        const icon = kind === 'pdf' ? 'fa-file-pdf' : (kind === 'image' ? 'fa-file-image' : 'fa-file');
        const kb = Math.max(1, Math.round(f.size / 1024));
        return `<div style="display:flex; align-items:center; justify-content:space-between; gap:10px; background:var(--bg-color); border:1px solid var(--border-color); border-radius:6px; padding:8px 10px; margin-bottom:6px;">
            <span style="display:flex; align-items:center; gap:9px; min-width:0; font-size:13px;">
                <i class="fas ${icon}" style="color:var(--primary-color);"></i>
                <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(f.name)}</span>
                <span style="color:var(--text-muted); font-size:11px; flex-shrink:0;">${kb} KB</span>
            </span>
            <button class="secondary icon-btn" style="color:var(--danger); flex-shrink:0;" onclick="removePdfExportFile(${i})" title="${t('delete')}"><i class="fas fa-times"></i></button>
        </div>`;
    }).join('');
}
async function confirmPdfExport() {
    const runner = _pdfExportRunner;
    const files = pdfExportExtraFiles.slice();
    const m = document.getElementById('pdfExportModal'); if (m) m.classList.remove('active');
    _pdfExportRunner = null; pdfExportExtraFiles = [];
    if (typeof runner === 'function') { try { await runner(files); } catch (e) { console.warn(e); showToast(_t('pdf_export_failed'), 'error'); } }
}

function exportPDFGefiltert() {
    openPdfExportModal((extra) => createPDF(getFilteredTasks(), _t('pdf_filtered_title'), _t('pdf_filtered_file') + '.pdf', null, extra));
}
function exportSingleTaskPDF() {
    const id = document.getElementById('taskId').value; const t_obj = appData.tasks.find(x => x.id === id); if(!t_obj) return;
    openPdfExportModal((extra) => createPDF([t_obj], t_obj.projectName || _t('x_task'), `${_t('x_task')}_${t_obj.projectName.replace(/\s+/g, '_')}.pdf`, null, extra));
}
function exportSingleStackPDF() {
    const id = document.getElementById('s_id').value; const stack = appData.projectStacks.find(s => s.id === id); if(!stack) return;
    const tasks = appData.tasks.filter(t_obj => t_obj.projectStackId === id);
    openPdfExportModal((extra) => createPDF(tasks, _t('pdf_stack_overview'), `Stack_${stack.name.replace(/\s+/g, '_')}.pdf`, stack, extra));
}
