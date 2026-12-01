/* ProMan · Abhängigkeiten: Dialog und Node-Graph */

// --- DEPENDENCIES (ABHÄNGIGKEITEN) TEMP STORE ---
let tempPredecessors = {};
function initTempPredecessors() {
    let modified = false;
    tempPredecessors = {};
    appData.tasks.forEach(t => {
        if(!t.predecessors) { t.predecessors = []; modified = true; }
        tempPredecessors[t.id] = [...t.predecessors];
        if(t.checklist) t.checklist.forEach(c => {
            if(!c.id) { c.id = generateId(); modified = true; }
            if(!c.predecessors) { c.predecessors = []; modified = true; }
            tempPredecessors[c.id] = [...c.predecessors];
        });
    });
    appData.projectStacks.forEach(s => {
        if(!s.predecessors) { s.predecessors = []; modified = true; }
        tempPredecessors[s.id] = [...s.predecessors];
        if(s.checklist) s.checklist.forEach(c => {
            if(!c.id) { c.id = generateId(); modified = true; }
            if(!c.predecessors) { c.predecessors = []; modified = true; }
            tempPredecessors[c.id] = [...c.predecessors];
        });
    });
    if(modified) saveToLocal(true); 
}

let currentDepTargetId = null;
function openDependencyModal(targetId, targetName) {
    currentDepTargetId = targetId;
    document.getElementById('depModalTitleText').innerText = `${_t('deps_for')} ${targetName}`;
    document.getElementById('depSearchInput').value = '';
    document.getElementById('dependencyModal').classList.add('active');
    renderDependencyList();
}

function openDependencyModalForCl(btn) {
    const item = btn.closest('.checklist-item');
    let id = item.getAttribute('data-id');
    if(!id) {
        id = generateId();
        item.setAttribute('data-id', id);
    }
    const title = item.querySelector('.cl-title').value || _t('unnamed');
    openDependencyModal(id, title);
}

function closeDependencyModal() {
    document.getElementById('dependencyModal').classList.remove('active');
    updateDepDisplay();
    renderView(); 
}

function renderDependencyList() {
    const q = document.getElementById('depSearchInput').value.toLowerCase();
    const container = document.getElementById('depListContainer');
    let html = '';
    
    const activePreds = tempPredecessors[currentDepTargetId] || [];
    
    const renderRow = (item, type, level, flatName = '') => {
        if(item.id === currentDepTargetId) return '';
        const name = flatName || (item.name || item.projectName || item.title || _t('unnamed'));
        if(q && !name.toLowerCase().includes(q)) return ''; 
        
        let icon = type === 'stack' ? 'fa-folder' : (type === 'task' ? 'fa-tasks' : (type==='milestone' ? 'fa-flag' : 'fa-check-square'));
        const checked = activePreds.includes(item.id) ? 'checked' : '';
        const isstack = type === 'stack';
        const bg = isstack && !q ? 'var(--primary-lightest)' : 'transparent';
        const paddingLeft = q ? 10 : 10 + (level * 20);
        
        return `<label style="display:flex; align-items:center; gap:10px; padding:8px 10px 8px ${paddingLeft}px; background:${bg}; border-bottom:1px solid var(--border-color); cursor:pointer; font-size:13px;">
            <input type="checkbox" style="margin:0; width:auto; cursor:pointer;" ${checked} onchange="toggleDependency('${currentDepTargetId}', '${item.id}', this.checked)">
            <i class="fas ${icon}" style="color:var(--primary-color); width:15px; text-align:center;"></i>
            <span style="flex:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; ${isstack&&!q?'font-weight:bold;':''}">${name}</span>
        </label>`;
    };

    const fStacks = getFilteredStacks();
    const fTasks = getFilteredTasks();

    if(q) {
        fStacks.forEach(s => {
            html += renderRow(s, 'stack', 0, s.name);
            if(s.checklist) {
                let cl = s.checklist;
                if(appData.settings.globalHideCompleted) cl = cl.filter(c => !c.done);
                cl.forEach(m => html += renderRow(m, 'milestone', 0, `${s.name} > ${m.title}`));
            }
        });
        fTasks.forEach(t => {
            html += renderRow(t, 'task', 0, t.projectName);
            if(t.checklist) {
                let cl = t.checklist;
                if(appData.settings.globalHideCompleted) cl = cl.filter(c => !c.done);
                cl.forEach(c => html += renderRow(c, 'task-checklist', 0, `${t.projectName} > ${c.title}`));
            }
        });
    } else {
        fStacks.forEach(s => {
            html += renderRow(s, 'stack', 0);
            if(s.checklist) {
                let cl = s.checklist;
                if(appData.settings.globalHideCompleted) cl = cl.filter(c => !c.done);
                cl.forEach(m => html += renderRow(m, 'milestone', 1));
            }
            
            const sTasks = fTasks.filter(t => t.projectStackId === s.id);
            sTasks.forEach(t => {
                html += renderRow(t, 'task', 1);
                if(t.checklist) {
                    let cl = t.checklist;
                    if(appData.settings.globalHideCompleted) cl = cl.filter(c => !c.done);
                    cl.forEach(c => html += renderRow(c, 'task-checklist', 2));
                }
            });
        });

        const standaloneTasks = fTasks.filter(t => !t.projectStackId);
        if(standaloneTasks.length > 0) html += `<div style="padding: 10px; font-weight:bold; font-size: 11px; color:var(--text-muted); background:var(--bg-color);">${_t('single_tasks_caps')}</div>`;
        standaloneTasks.forEach(t => {
            html += renderRow(t, 'task', 0);
            if(t.checklist) {
                let cl = t.checklist;
                if(appData.settings.globalHideCompleted) cl = cl.filter(c => !c.done);
                cl.forEach(c => html += renderRow(c, 'task-checklist', 1));
            }
        });
    }

    if(!html && q) html = '<p style="font-size:12px; color:var(--text-muted); padding:10px;">' + _t('dep_no_match') + '</p>';
    container.innerHTML = html;
}

function toggleDependency(targetId, predId, checked) {
    if(!tempPredecessors[targetId]) tempPredecessors[targetId] = [];
    if(checked) {
        if(!tempPredecessors[targetId].includes(predId)) tempPredecessors[targetId].push(predId);
    } else {
        tempPredecessors[targetId] = tempPredecessors[targetId].filter(id => id !== predId);
    }
    
    let found = false;
    const sync = (item) => { if(item.id === targetId) { item.predecessors = [...tempPredecessors[targetId]]; found = true; } };
    appData.tasks.forEach(t => { sync(t); if(t.checklist) t.checklist.forEach(sync); });
    appData.projectStacks.forEach(s => { sync(s); if(s.checklist) s.checklist.forEach(sync); });
    
    if(found) saveToLocal(true);
    updateDepDisplay();
    
    if(document.getElementById('dependencyModal').classList.contains('active') && currentDepTargetId === targetId) {
        renderDependencyList();
    }
    
    if(currentView === 'dependencies') renderDependenciesView(document.getElementById('mainContainer'));
}

function updateDepDisplay() {
    const tId = document.getElementById('taskId') ? document.getElementById('taskId').value : null;
    const sId = document.getElementById('s_id') ? document.getElementById('s_id').value : null;
    
    const renderPill = (id, parentId) => `<span class="dep-badge" style="white-space:nowrap; display:inline-flex; align-items:center; max-width:100%;"><i class="fas fa-link"></i> <span style="overflow:hidden; text-overflow:ellipsis;">${getEntityName(id)}</span> <span class="del-btn" style="flex-shrink:0;" onclick="toggleDependency('${parentId}', '${id}', false); event.stopPropagation();" title="${_t('remove')}"><i class="fas fa-times"></i></span></span>`;
    const renderClPill = (id, parentId) => `<span class="dep-badge dep-badge-cl" style="white-space:nowrap; display:inline-flex; align-items:center; max-width:100%;" title="${_t('dep_depends_on')} ${getEntityName(id)}"><i class="fas fa-arrow-left" style="font-size:9px; margin-right:4px; opacity:.7;"></i><span style="overflow:hidden; text-overflow:ellipsis;">${getEntityName(id)}</span> <span class="del-btn" style="flex-shrink:0;" onclick="toggleDependency('${parentId}', '${id}', false); event.stopPropagation();" title="${_t('remove')}"><i class="fas fa-times"></i></span></span>`;
    /* Nachfolger-Pille (Anzeige am Endpunkt): „Voraussetzung für …", nicht hier löschbar */
    const renderClSuccPill = (id) => `<span class="dep-badge dep-badge-cl dep-badge-succ" style="white-space:nowrap; display:inline-flex; align-items:center; max-width:100%; opacity:.85;" title="${_t('dep_prereq_for')} ${getEntityName(id)}"><i class="fas fa-arrow-right" style="font-size:9px; margin-right:4px; opacity:.7;"></i><span style="overflow:hidden; text-overflow:ellipsis;">${getEntityName(id)}</span></span>`;

    if(tId && document.getElementById('t_deps_display')) {
        const preds = tempPredecessors[tId] || [];
        document.getElementById('t_deps_display').innerHTML = preds.length > 0 ? preds.map(id => renderPill(id, tId)).join('') : _t('ui_no_deps');
    }
    if(sId && document.getElementById('s_deps_display')) {
        const preds = tempPredecessors[sId] || [];
        document.getElementById('s_deps_display').innerHTML = preds.length > 0 ? preds.map(id => renderPill(id, sId)).join('') : _t('ui_no_deps');
    }

    document.querySelectorAll('.checklist-item').forEach(item => {
        const id = item.getAttribute('data-id');
        const depContainer = item.querySelector('.cl-deps-display');
        if(id && depContainer) {
            const preds = tempPredecessors[id] || [];
            /* Nachfolger: alle Punkte/Entitäten, die diesen Punkt als Vorgänger führen.
               So ist die Abhängigkeit auch am Endpunkt sichtbar, nicht nur am Ausgangspunkt. */
            const succs = Object.keys(tempPredecessors).filter(k => (tempPredecessors[k] || []).includes(id));
            let html = '';
            if (preds.length > 0) html += preds.map(pId => renderClPill(pId, id)).join('');
            if (succs.length > 0) html += succs.map(sId => renderClSuccPill(sId)).join('');
            depContainer.innerHTML = html;
        }
    });
}

// DEPENDENCIES VIEW (NEW)
function renderDependenciesView(c) {
    if (typeof window.depLevels === 'undefined') window.depLevels = { stack: true, task: true, checklist: true };
    const L = window.depLevels;
    const hideDone = appData.settings && appData.settings.globalHideCompleted;

    /* ---- Alle Elemente als Knoten einsammeln (einheitliches .id / .predecessors Modell) ---- */
    const nodes = [];      /* {id, type, name, done, stackId, preds[]} */
    const byId = {};
    const addNode = (n) => { nodes.push(n); byId[n.id] = n; };

    appData.projectStacks.forEach(sk => {
        if (!L.stack) return;
        addNode({ id: sk.id, type: 'stack', name: sk.name || 'Stack', done: sk.status === 'completed', obj: sk,
                  color: sk.color || 'var(--text-muted)', stackId: sk.id, preds: (sk.predecessors || []).slice() });
    });
    appData.tasks.forEach(tk => {
        if (!L.task) return;
        if (hideDone && isTaskDone(tk)) return;
        addNode({ id: tk.id, type: 'task', name: tk.projectName || _t('task'), done: isTaskDone(tk), obj: tk,
                  stackId: tk.projectStackId || '', preds: (tk.predecessors || []).slice() });
        if (L.checklist && tk.checklist) {
            tk.checklist.forEach(ci => {
                if (!ci.id) return;
                if (hideDone && ci.done) return;
                addNode({ id: ci.id, type: 'checklist', name: ci.title || 'Punkt', done: !!ci.done, obj: ci,
                          stackId: tk.projectStackId || '', parentTask: tk.id, preds: (ci.predecessors || []).slice() });
            });
        }
    });
    /* Stack-Checklisten (Milestones) */
    appData.projectStacks.forEach(sk => {
        if (!L.stack || !L.checklist || !sk.checklist) return;
        sk.checklist.forEach(ci => {
            if (!ci.id) return;
            if (hideDone && ci.done) return;
            addNode({ id: ci.id, type: 'milestone', name: ci.title || _t('milestone'), done: !!ci.done, obj: ci,
                      stackId: sk.id, parentStack: sk.id, preds: (ci.predecessors || []).slice() });
        });
    });

    /* ---- Kopfzeile mit Ebenen-Schaltern ---- */
    let html = `<div class="dep-wrap">
        <div class="dep-toolbar">
            <div class="dep-title"><i class="fas fa-diagram-project"></i> ${t('view_dependencies')}</div>
            <div class="dep-legend">
                <span><i class="dep-lg-start">&gt;</i> ${t('dep_start')}</span>
                <span><i class="fas fa-lock dep-lg-lock"></i> ${t('dep_end')}</span>
                <span class="dep-hint"><i class="fas fa-hand-pointer"></i> ${t('dep_drag_hint2')}</span>
            </div>
            <div class="dep-levels">
                <button class="dep-lvl dep-connect-btn ${window.depConnectMode ? 'on' : ''}" onclick="depToggleConnectMode()"><i class="fas fa-link"></i> ${t('dep_connect_mode')}</button>
                <label class="dep-sort"><i class="fas fa-sort"></i>
                    <select onchange="depSetSort(this.value)">
                        <option value="manual" ${(window.depSortKey||'manual')==='manual'?'selected':''}>${t('sort_manual')}</option>
                        <option value="name" ${window.depSortKey==='name'?'selected':''}>${t('sort_name')}</option>
                        <option value="due" ${window.depSortKey==='due'?'selected':''}>${t('sort_due')}</option>
                        <option value="priority" ${window.depSortKey==='priority'?'selected':''}>${t('sort_priority')}</option>
                    </select>
                </label>
            </div>
        </div>`;

    if (!nodes.length) {
        html += `<div class="dep-empty"><i class="fas fa-diagram-project"></i><b>${t('dep_empty_title')}</b><span>${t('dep_empty_sub')}</span></div></div>`;
        c.innerHTML = html;
        return;
    }

    /* ---- Layout auf freier Fläche: Spalten nach Abhängigkeitstiefe (Längengrad), Zeilen frei ---- */
    const depthCache = {};
    const calcDepth = (id, seen) => {
        if (depthCache[id] !== undefined) return depthCache[id];
        seen = seen || new Set();
        if (seen.has(id)) return 0;
        seen.add(id);
        const n = byId[id];
        if (!n || !n.preds.length) return (depthCache[id] = 0);
        let mx = 0;
        n.preds.forEach(p => { if (byId[p]) mx = Math.max(mx, calcDepth(p, seen) + 1); });
        return (depthCache[id] = mx);
    };
    nodes.forEach(n => n.depth = calcDepth(n.id));

    /* Gruppen-Schlüssel je Knoten: Stack (Rahmen) und Aufgabe (Checkpunkte) */
    const groupKey = (n) => n.stackId || '_none';
    const subKey = (n) => (n.type === 'checklist' && n.parentTask) ? n.parentTask : (n.type === 'task' ? n.id : (n.type === 'milestone' && n.parentStack ? n.parentStack : '~'));
    const groupOrder = [];
    nodes.forEach(n => { const g = groupKey(n); if (!groupOrder.includes(g)) groupOrder.push(g); });
    const groupRank = {}; groupOrder.forEach((g, i) => groupRank[g] = i);

    /* nach Tiefe gruppieren */
    const cols = {};
    let maxDepth = 0;
    nodes.forEach(n => { (cols[n.depth] = cols[n.depth] || []).push(n); maxDepth = Math.max(maxDepth, n.depth); });

    /* Innerhalb jeder Spalte nach Stack-Gruppe, dann Aufgabe sortieren → optische Cluster */
    const typeRank = { stack: 0, milestone: 1, task: 2, checklist: 3 };
    const _sortKey = window.depSortKey || 'manual';
    const _prioRank = { high: 0, medium: 1, low: 2 };
    const sortCompare = (a, b) => {
        if (_sortKey === 'name') return String(a.name||'').localeCompare(String(b.name||''));
        if (_sortKey === 'due') { const ad = (a.obj && a.obj.dueDate) || '\uffff'; const bd = (b.obj && b.obj.dueDate) || '\uffff'; return String(ad).localeCompare(String(bd)); }
        if (_sortKey === 'priority') { const ap = _prioRank[a.obj && a.obj.priority] ?? 1; const bp = _prioRank[b.obj && b.obj.priority] ?? 1; return ap - bp; }
        return 0;   /* manual: Reihenfolge unverändert */
    };
    Object.keys(cols).forEach(d => {
        cols[d].sort((a, b) => {
            if (groupRank[groupKey(a)] !== groupRank[groupKey(b)]) return groupRank[groupKey(a)] - groupRank[groupKey(b)];
            /* Bei aktiver Sortierung innerhalb der Gruppe direkt danach sortieren (Checkpunkte bleiben durch subKey bei ihrer Aufgabe) */
            if (_sortKey !== 'manual') {
                const sa = subKey(a), sb = subKey(b);
                if (sa !== sb) { const c = sortCompare(a, b); if (c !== 0) return c; return String(sa).localeCompare(String(sb)); }
                if ((typeRank[a.type] || 9) !== (typeRank[b.type] || 9)) return (typeRank[a.type] || 9) - (typeRank[b.type] || 9);
                return sortCompare(a, b);
            }
            const sa = subKey(a), sb = subKey(b);
            if (sa !== sb) return String(sa).localeCompare(String(sb));
            return (typeRank[a.type] || 9) - (typeRank[b.type] || 9);
        });
    });

    const NODE_W = 200, NODE_H = 72, CP_H = 46, V_GAP_IN = 8, H_PAD = 40, V_PAD = 42;
    const GROUP_GAP_X = 90, GROUP_GAP_Y = 90;   /* große Abstände zwischen den Gruppen */
    const MAX_GROUP_COLS = 3;             /* höchstens 3 Gruppen nebeneinander */
    const nodeHeight = (n) => (n.type === 'checklist' ? CP_H : NODE_H);

    /* 1) Knoten in Blöcke einteilen.
          Regel: Ein Checklistenpunkt gehört IMMER in den Block seiner Elternaufgabe.
          Eine Aufgabe gehört in ihren Stack-Block, sonst in einen eigenen Block. */
    const nodeById = {};
    nodes.forEach(n => { nodeById[n.id] = n; });

    const blockKeyOf = (n) => {
        if (n.type === 'checklist' && n.parentTask) {
            const parent = nodeById[n.parentTask];
            if (parent) return blockKeyOf(parent);          /* Punkt folgt seiner Aufgabe */
            return '_orphan_' + n.id;
        }
        const g = groupKey(n);
        if (g && g !== '_none') return 'grp_' + g;          /* Stack-Gruppe */
        return '_solo_' + n.id;                             /* alleinstehend */
    };

    const blocksMap = {};
    const blockOrder = [];
    nodes.forEach(n => {
        const bk = blockKeyOf(n);
        if (!blocksMap[bk]) { blocksMap[bk] = []; blockOrder.push(bk); }
        blocksMap[bk].push(n);
    });

    /* Reihenfolge: erst die Stack-Gruppen in ihrer bekannten Ordnung, dann der Rest */
    const groupBlocks = [];
    const seen = new Set();
    groupOrder.forEach(g => {
        if (g === '_none') return;
        const bk = 'grp_' + g;
        if (blocksMap[bk] && !seen.has(bk)) { seen.add(bk); groupBlocks.push({ key: g, members: blocksMap[bk], standalone: false }); }
    });
    blockOrder.forEach(bk => {
        if (seen.has(bk)) return;
        seen.add(bk);
        groupBlocks.push({ key: bk, members: blocksMap[bk], standalone: bk.indexOf('grp_') !== 0 });
    });

    /* 2) Interne Anordnung je Block: EINE Spalte, eng untereinander in der Reihenfolge
          1. Stack (falls vorhanden), 2. Aufgabe, 3. alle zugehörigen Checklistenpunkte. */
    groupBlocks.forEach(blk => {
        const mem = blk.members;
        const stacksIn = mem.filter(n => n.type === 'stack');
        const milestonesIn = mem.filter(n => n.type === 'milestone');
        const tasksIn = mem.filter(n => n.type === 'task');
        const cpsIn = mem.filter(n => n.type === 'checklist');
        /* verwaiste Checkpunkte (Elternaufgabe nicht in dieser Gruppe) hinten anhängen */
        const taskIds = new Set(tasksIn.map(t => t.id));
        const orphanCps = cpsIn.filter(c => !c.parentTask || !taskIds.has(c.parentTask));

        const cmp = (a, b) => (_sortKey !== 'manual' ? sortCompare(a, b) : 0);
        stacksIn.sort(cmp); milestonesIn.sort(cmp); tasksIn.sort(cmp);

        const ordered = [];
        stacksIn.forEach(s => ordered.push(s));
        milestonesIn.forEach(m => ordered.push(m));
        tasksIn.forEach(tk => {
            ordered.push(tk);
            cpsIn.filter(c => c.parentTask === tk.id).sort(cmp).forEach(c => ordered.push(c));
        });
        orphanCps.sort(cmp).forEach(c => ordered.push(c));

        let yy = 0;
        ordered.forEach((n, i) => {
            /* etwas Luft vor einer Aufgabe mit Checkpunkten (Platz für Hülle + Label) */
            const hasCps = n.type === 'task' && cpsIn.some(c => c.parentTask === n.id);
            if (i > 0 && hasCps) yy += 20;
            n._lx = 0; n._ly = yy;
            yy += nodeHeight(n) + V_GAP_IN;
        });
        blk.w = NODE_W; blk.h = yy + 22;   /* etwas Platz für die Gruppen-Beschriftung */
    });

    /* 3) Blöcke im Raster anordnen: max. 3 Spalten, Zeilenhöhe = höchster Block der Zeile */
    let gx = 0, gy = 0, colIdx = 0, rowMaxH = 0;
    const LABEL_SP = 22;
    groupBlocks.forEach(blk => {
        if (colIdx >= MAX_GROUP_COLS) { colIdx = 0; gx = 0; gy += rowMaxH + GROUP_GAP_Y; rowMaxH = 0; }
        const ox = H_PAD + gx, oy = V_PAD + gy + LABEL_SP;
        blk.members.forEach(n => { n.x = ox + n._lx; n.y = oy + n._ly; });
        blk.ox = ox; blk.oy = V_PAD + gy;   /* für die Hülle inkl. Label */
        rowMaxH = Math.max(rowMaxH, blk.h + LABEL_SP);
        gx += blk.w + GROUP_GAP_X;
        colIdx += 1;
    });

    /* ---- Gruppen-Rahmen berechnen ---- */
    const HULL_PAD = 12;
    const hulls = [];
    const boundsOf = (list) => {
        let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
        list.forEach(n => { x1 = Math.min(x1, n.x); y1 = Math.min(y1, n.y); x2 = Math.max(x2, n.x + NODE_W); y2 = Math.max(y2, n.y + nodeHeight(n)); });
        return { x1, y1, x2, y2 };
    };
    groupOrder.forEach(g => {
        if (g === '_none') return;
        const members = nodes.filter(n => groupKey(n) === g);
        if (members.length < 2) return;
        const bk = appData.projectStacks.find(x => x.id === g);
        const b = boundsOf(members);
        hulls.push({ kind: 'stack', x: b.x1 - HULL_PAD, y: b.y1 - HULL_PAD - 16, w: (b.x2 - b.x1) + HULL_PAD * 2, h: (b.y2 - b.y1) + HULL_PAD * 2 + 16, name: bk ? bk.name : 'Stack', color: (bk && bk.color) ? bk.color : 'var(--primary-color)' });
    });
    const tasksWithCp = {};
    nodes.forEach(n => { if (n.type === 'checklist' && n.parentTask) (tasksWithCp[n.parentTask] = tasksWithCp[n.parentTask] || []).push(n); });
    Object.keys(tasksWithCp).forEach(tid => {
        const taskNode = byId[tid];
        if (!taskNode) return;
        const members = [taskNode].concat(tasksWithCp[tid]);
        const b = boundsOf(members);
        hulls.push({ kind: 'task', x: b.x1 - 8, y: b.y1 - 8, w: (b.x2 - b.x1) + 16, h: (b.y2 - b.y1) + 16, name: taskNode.name || '', color: 'var(--wk-graphite)' });
    });

    let canvasW = 0, canvasH = 0;
    nodes.forEach(n => { canvasW = Math.max(canvasW, n.x + NODE_W); canvasH = Math.max(canvasH, n.y + nodeHeight(n)); });
    hulls.forEach(hz => { canvasW = Math.max(canvasW, hz.x + hz.w); canvasH = Math.max(canvasH, hz.y + hz.h); });
    canvasW += H_PAD; canvasH += V_PAD;
    /* ---- Kanten (SVG) zeichnen: von Vorgänger (rechts) zu Abhängigem (links) ---- */
    let edges = '';
    /* Verbindungen innerhalb derselben Spalte (z. B. Checklistenpunkte derselben Aufgabe):
       Früher eine Kurve, die eng an den Karten vorbei bzw. dahinter verlief und kaum zu sehen war.
       Jetzt als eckige „Klammer" in einer eigenen Bahn rechts NEBEN dem Gruppenrahmen –
       mehrere Klammern bekommen versetzte Bahnen, damit sie sich nicht überdecken. */
    const LANE0 = 24, LANE_STEP = 11, LANE_MAX = 5, LOOP_R = 7;
    const loopEdges = [], plainEdges = [];
    nodes.forEach(n => {
        n.preds.forEach(pid => {
            const p = byId[pid];
            if (!p) return;
            (Math.abs(p.x - n.x) < 1 ? loopEdges : plainEdges).push({ p, n });
        });
    });
    const lanesByCol = {};
    loopEdges.map(ed => {
        ed.y1 = ed.p.y + nodeHeight(ed.p) / 2;
        ed.y2 = ed.n.y + nodeHeight(ed.n) / 2 + 9;          /* unterhalb des Ausgangs-Punkts der Zielkarte */
        ed.top = Math.min(ed.y1, ed.y2); ed.bot = Math.max(ed.y1, ed.y2);
        return ed;
    }).sort((a, b) => (a.bot - a.top) - (b.bot - b.top)).forEach(ed => {
        const colX = Math.max(ed.p.x, ed.n.x);
        const lanes = lanesByCol[colX] = lanesByCol[colX] || [];
        let li = 0;
        while (li < LANE_MAX && (lanes[li] || []).some(o => !(ed.bot + 4 < o.top || ed.top - 4 > o.bot))) li++;
        if (li >= LANE_MAX) li = LANE_MAX - 1;
        (lanes[li] = lanes[li] || []).push(ed);
        const xs = ed.p.x + NODE_W, xe = ed.n.x + NODE_W;
        const lx = colX + NODE_W + LANE0 + li * LANE_STEP;
        const dir = ed.y2 >= ed.y1 ? 1 : -1;
        const r = Math.min(LOOP_R, Math.abs(ed.y2 - ed.y1) / 2);
        const d = `M ${xs} ${ed.y1} H ${lx - r} Q ${lx} ${ed.y1} ${lx} ${ed.y1 + dir * r} V ${ed.y2 - dir * r} Q ${lx} ${ed.y2} ${lx - r} ${ed.y2} H ${xe + 2}`;
        edges += `<path class="dep-edge dep-edge-loop dep-edge-${ed.n.type}" data-from="${ed.p.id}" data-to="${ed.n.id}" d="${d}" marker-end="url(#depArrow)"></path>`;
        edges += `<circle class="dep-edge-dot" data-from="${ed.p.id}" data-to="${ed.n.id}" cx="${xs + 1}" cy="${ed.y1}" r="3.2"></circle>`;
    });
    plainEdges.forEach(({ p, n }) => {
        const x1 = p.x + NODE_W, y1 = p.y + nodeHeight(p) / 2;
        const x2 = n.x, y2 = n.y + nodeHeight(n) / 2;
        let d;
        if (x2 - x1 < 60) {
            /* Abhängiger liegt links vom Vorgänger (andere Spalte): weiter Bogen nach rechts */
            const bow = Math.max(70, Math.abs(y2 - y1) * 0.9);
            d = `M ${x1} ${y1} C ${x1 + bow} ${y1}, ${x2 - bow} ${y2}, ${x2} ${y2}`;
        } else {
            const mx = (x1 + x2) / 2;
            d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
        }
        edges += `<path class="dep-edge dep-edge-${n.type}" data-from="${p.id}" data-to="${n.id}" d="${d}" marker-end="url(#depArrow)"></path>`;
    });
    /* Platz für die Klammer-Bahnen der letzten Spalte */
    Object.keys(lanesByCol).forEach(cx => { canvasW = Math.max(canvasW, +cx + NODE_W + LANE0 + lanesByCol[cx].length * LANE_STEP + H_PAD); });

    const typeIcon = { stack: 'fa-folder', task: 'fa-tasks', checklist: 'fa-check-square', milestone: 'fa-flag' };

    /* ---- Knoten-Karten ---- */
    let nodeHtml = '';
    nodes.forEach(n => {
        const hasPreds = n.preds.filter(p => byId[p]).length > 0;
        const isDependedOn = nodes.some(o => o.preds.includes(n.id));
        const locked = (n.type === 'task' || n.type === 'stack') ? isEntityLocked(n.id) : false;
        const cls = ['dep-gnode', 'type-' + n.type, n.done ? 'done' : '', locked ? 'locked' : '',
                     !hasPreds ? 'is-start' : '', !isDependedOn ? 'is-end' : ''].filter(Boolean).join(' ');
        nodeHtml += `<div class="${cls} ${window.depConnectMode && window.depTapSource === n.id ? 'dep-tap-src' : ''}" style="left:${n.x}px; top:${n.y}px; width:${NODE_W}px; height:${nodeHeight(n)}px"
            data-depid="${n.id}" data-deptype="${n.type}" draggable="true"
            ondragstart="depDragStart(event,'${n.id}','${n.type}')" ondragend="depDragEnd(event)"
            ondragover="depDragOver(event)" ondragleave="depDragLeave(event)" ondrop="depDrop(event,'${n.id}','${n.type}')"
            onclick="depNodeClick(event,'${n.id}','${n.type}')" onmouseenter="depHi('${n.id}')" onmouseleave="depHi(null)">
            ${!hasPreds
                ? ``
                : `<span class="dep-gport in linked ${locked ? 'locked' : ''}" title="${t('dep_unlink_hint')}" onclick="event.stopPropagation(); depClearPreds('${n.id}')"><i class="fas fa-lock"></i></span>`}
            <span class="dep-gport out ${isDependedOn ? '' : 'end'}" title="${!isDependedOn ? t('dep_end') : ''}"></span>
            <div class="dep-gnode-ic"><i class="fas ${typeIcon[n.type]}"></i></div>
            <div class="dep-gnode-body">
                <span class="dep-gnode-name">${escapeHtml(n.name)}</span>
                <span class="dep-gnode-type">${n.type === 'stack' ? 'Stack' : (n.type === 'task' ? t('task_title') : t('view_checklists'))}</span>
            </div>
            ${n.done ? '<i class="fas fa-check-circle dep-gnode-done"></i>' : ''}
        </div>`;
    });

    html += `<div class="dep-canvas-wrap"><div class="dep-canvas" style="width:${canvasW}px; height:${canvasH}px">
        <svg class="dep-edges" width="${canvasW}" height="${canvasH}">
            <defs><marker id="depArrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth">
                <path d="M0,0 L8,3 L0,6 Z" fill="#ffc93c"></path></marker></defs>
            ${edges}
        </svg>
        ${hulls.map(hz => `<div class="dep-hull dep-hull-${hz.kind}" style="left:${hz.x}px; top:${hz.y}px; width:${hz.w}px; height:${hz.h}px; --hc:${hz.color}">${hz.name ? `<span class="dep-hull-label" title="${escapeHtml(hz.name)}"><i class='fas ${hz.kind === 'task' ? 'fa-tasks' : 'fa-folder'}'></i><span class="dep-hull-labeltxt">${escapeHtml(hz.name)}</span></span>` : ''}</div>`).join('')}
        ${nodeHtml}
    </div></div>`;

    html += `</div>`;
    c.innerHTML = html;
}

/* Fährt der Cursor über eine Karte, werden ihre Verbindungen hervorgehoben und der Rest gedimmt */
function depHi(id) {
    const cv = document.querySelector('.dep-canvas'); if (!cv) return;
    cv.querySelectorAll('.dep-edges .is-hi').forEach(el => el.classList.remove('is-hi'));
    cv.querySelectorAll('.dep-gnode.is-rel').forEach(el => el.classList.remove('is-rel'));
    if (!id) { cv.classList.remove('dep-hi-on'); return; }
    const rel = cv.querySelectorAll(`.dep-edges [data-from="${id}"], .dep-edges [data-to="${id}"]`);
    if (!rel.length) { cv.classList.remove('dep-hi-on'); return; }
    cv.classList.add('dep-hi-on');
    rel.forEach(el => {
        el.classList.add('is-hi');
        [el.getAttribute('data-from'), el.getAttribute('data-to')].forEach(nid => { const nd = cv.querySelector(`.dep-gnode[data-depid="${nid}"]`); if (nd) nd.classList.add('is-rel'); });
    });
}

let depDragSource = null;

/* Verbinden-Modus umschalten (v.a. für Touch-Geräte, wo Drag&Drop nicht greift) */
function depToggleConnectMode() {
    window.depConnectMode = !window.depConnectMode;
    window.depTapSource = null;
    document.body.classList.toggle('dep-connect-active', window.depConnectMode);
    if (window.depConnectMode) showToast(t('dep_connect_on'), 'info');
    renderView();
}

/* Klick/Tap auf einen Knoten: im Verbinden-Modus zwei-Schritt-Verknüpfung, sonst Modal öffnen */
function depNodeClick(ev, id, type) {
    if (window.depConnectMode) {
        ev.stopPropagation();
        ev.preventDefault();
        if (!window.depTapSource) {
            /* erster Tap = Quelle wählen */
            window.depTapSource = id;
            const el = ev.currentTarget;
            document.querySelectorAll('.dep-gnode.dep-tap-src').forEach(x => x.classList.remove('dep-tap-src'));
            if (el && el.classList) el.classList.add('dep-tap-src');
            showToast(t('dep_tap_target'), 'info');
            return;
        }
        if (window.depTapSource === id) {
            /* nochmal auf Quelle getippt = Auswahl aufheben */
            window.depTapSource = null;
            renderView();
            return;
        }
        /* zweiter Tap = Ziel → Verknüpfung anlegen (Ziel hängt von Quelle ab) */
        const srcId = window.depTapSource;
        window.depTapSource = null;
        depConnect(srcId, id);
        return;
    }
    /* Normaler Modus: Stack/Aufgabe öffnen; Checkpunkt → Elternaufgabe an der Stelle */
    if (type === 'stack') openStackModal(id);
    else if (type === 'task') openModal(id);
    else if (type === 'checklist') {
        /* Elternaufgabe des Checkpunkts finden */
        const parent = appData.tasks.find(tk => (tk.checklist || []).some(ci => ci.id === id));
        if (parent) openTaskToCheckpoint(parent.id, id);
    }
}

/* Verknüpfung zwischen zwei beliebigen Elementen herstellen (gemeinsame Logik für Drag & Tap) */
function depConnect(srcId, targetId) {
    if (!srcId || srcId === targetId) return;
    const target = depFindEntity(targetId);
    const source = depFindEntity(srcId);
    if (!target || !source) return;
    if (!target.obj.predecessors) target.obj.predecessors = [];
    if (target.obj.predecessors.includes(srcId)) { showToast(t('dep_exists'), 'info'); return; }
    if (depWouldCycle(targetId, srcId)) { showToast(t('dep_cycle'), 'warning'); return; }
    target.obj.predecessors.push(srcId);
    if (typeof tempPredecessors === 'object') tempPredecessors[targetId] = [...target.obj.predecessors];
    saveToLocal(true);
    showToast(t('dep_linked').replace('{a}', source.name || '').replace('{b}', target.name || ''), 'success');
    renderView();
}

function depDragStart(ev, id, type) {
    depDragSource = { id, type };
    ev.dataTransfer.effectAllowed = 'link';
    try { ev.dataTransfer.setData('text/plain', id); } catch(e) {}
    if (ev.currentTarget && ev.currentTarget.classList) ev.currentTarget.classList.add('dep-dragging');
    document.body.classList.add('dep-linking');
    ev.stopPropagation();
}

function depDragEnd(ev) {
    if (ev.currentTarget && ev.currentTarget.classList) ev.currentTarget.classList.remove('dep-dragging');
    document.body.classList.remove('dep-linking');
    document.querySelectorAll('.dep-drop-ok, .dep-drop-bad').forEach(e => e.classList.remove('dep-drop-ok','dep-drop-bad'));
    depDragSource = null;
}

function depDragOver(ev) {
    if (!depDragSource) return;
    const tgt = ev.currentTarget;
    const tId = tgt.getAttribute('data-depid');
    if (tId === depDragSource.id) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = 'link';
    if (!tgt.classList.contains('dep-drop-ok') && !tgt.classList.contains('dep-drop-bad'))
        tgt.classList.add('dep-drop-ok');
}

function depDragLeave(ev) {
    ev.currentTarget.classList.remove('dep-drop-ok','dep-drop-bad');
}

/* Element (Aufgabe, Stack, Checkliste, Meilenstein) anhand id finden */
function depFindEntity(id) {
    let tk = appData.tasks.find(x => x.id === id);
    if (tk) return { obj: tk, name: tk.projectName, kind: 'task' };
    let sk = appData.projectStacks.find(x => x.id === id);
    if (sk) return { obj: sk, name: sk.name, kind: 'stack' };
    for (const parent of appData.tasks) {
        if (parent.checklist) { const ci = parent.checklist.find(x => x.id === id); if (ci) return { obj: ci, name: ci.title, kind: 'checklist' }; }
    }
    for (const parent of appData.projectStacks) {
        if (parent.checklist) { const ci = parent.checklist.find(x => x.id === id); if (ci) return { obj: ci, name: ci.title, kind: 'milestone' }; }
    }
    return null;
}

/* Zyklusprüfung über das einheitliche predecessors-Modell */
function depWouldCycle(targetId, predId) {
    const visited = new Set();
    const walk = (cur) => {
        if (cur === targetId) return true;
        if (visited.has(cur)) return false;
        visited.add(cur);
        const e = depFindEntity(cur);
        if (!e || !e.obj.predecessors) return false;
        return e.obj.predecessors.some(walk);
    };
    return walk(predId);
}

function depDrop(ev, targetId, targetType) {
    ev.preventDefault();
    ev.stopPropagation();
    ev.currentTarget.classList.remove('dep-drop-ok','dep-drop-bad');
    document.body.classList.remove('dep-linking');
    const src = depDragSource;
    depDragSource = null;
    if (!src || src.id === targetId) return;
    depConnect(src.id, targetId);
}


function depClearPreds(id) {
    const e = depFindEntity(id);
    if (!e || !e.obj.predecessors || !e.obj.predecessors.length) return;
    if (!confirm(t('dep_unlink_confirm'))) return;
    e.obj.predecessors = [];
    if (typeof tempPredecessors === 'object') tempPredecessors[id] = [];
    saveToLocal(true);
    showToast(t('dep_unlinked'), 'success');
    renderView();
}

function depSetSort(key) {
    window.depSortKey = key || 'manual';
    renderView();
}
