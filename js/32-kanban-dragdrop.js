/* ProMan · Kanban Drag & Drop (Touch + Maus) */

/* ============================================================
   Kanban Drag & Drop – vollständiger Neuaufbau (Touch + Maus)
   Echtes „Sortable"-Verhalten: die gezogene Karte wird durch einen
   Platzhalter in exakt gleicher Größe ersetzt; die übrigen Karten
   rücken sichtbar weg. Die Zielposition wird über die Mittelpunkte
   der echten Karten bestimmt (nicht über elementFromPoint) – das
   verhindert jede Rückkopplung und damit das Zittern.
   Zwei Aufgaben übereinander -> Stack. Ablegen in „Abgeschlossen"
   -> Sonder-Feedback.
   ============================================================ */
(function () {
    const THRESHOLD = 6;
    let drag = null;   /* { taskId, srcCard, startX, startY, active, ghost, offX, offY, ph, mergeWith } */

    function pt(ev) { const t = ev.touches ? (ev.touches[0] || ev.changedTouches[0]) : ev; return { x: t.clientX, y: t.clientY }; }
    function colOf(el) { return el && el.closest ? el.closest('.kanban-column') : null; }

    function clearFeedback() {
        document.querySelectorAll('.kanban-column.wk-drop-target').forEach(el => el.classList.remove('wk-drop-target'));
        document.querySelectorAll('.kanban-column.drag-over-zone').forEach(el => el.classList.remove('drag-over-zone'));
        document.querySelectorAll('.task-card.wk-merge-target').forEach(el => el.classList.remove('wk-merge-target'));
    }

    function makePlaceholder(h) {
        const ph = document.createElement('div');
        ph.className = 'wk-placeholder';
        ph.style.height = h + 'px';
        return ph;
    }

    /* Zwei Aufgaben übereinander -> Stack bilden */
    function stackTasks(dragId, targetId) {
        const dragTask = appData.tasks.find(t => t.id === dragId);
        const targetTask = appData.tasks.find(t => t.id === targetId);
        if (!dragTask || !targetTask) return;
        let stackId = targetTask.projectStackId;
        if (!stackId) {
            stackId = generateId();
            const baseName = (targetTask.projectName || _t('new_stack'));
            appData.projectStacks.push({ id: stackId, name: baseName, status: 'active', checklist: [], startDate: '', dueDate: '', notes: '', history: '', assigneeId: '', stakeholderId: '', bucket: targetTask.bucket || '', predecessors: [] });
            targetTask.projectStackId = stackId;
        }
        dragTask.projectStackId = stackId;
        /* gleiche Spalte/Status beibehalten wie Zielaufgabe */
        saveToLocal();
        renderView();
        showToast(_t('stacks_grouped'));
    }

    function moveTask(taskId, newStatus, beforeId) {
        const task = appData.tasks.find(t => t.id === taskId);
        if (!task) return;
        if (task.status === newStatus) {
            if (beforeId === taskId) return;
            const from = appData.tasks.findIndex(t => t.id === taskId);
            if (from < 0) return;
            /* Kein Nachfolger = an die letzte Stelle der Spalte (vorher: Abbruch, Karte blieb stehen) */
            if (!beforeId) {
                const lastSame = appData.tasks.map(t => t.status === newStatus && t.id !== taskId).lastIndexOf(true);
                if (lastSame < from) return;   /* ist bereits die letzte Karte */
            }
            const [mv] = appData.tasks.splice(from, 1);
            const to = beforeId ? appData.tasks.findIndex(t => t.id === beforeId) : -1;
            appData.tasks.splice(to < 0 ? appData.tasks.length : to, 0, mv);
            saveToLocal(); renderView(); return;
        }
        if (newStatus === 'done' && isEntityLocked(taskId)) { showToast(_t('lock_task'), 'warning'); return; }
        checkTaskCompletion(taskId, newStatus);
        const oldStatus = task.status;
        task.status = newStatus;
        syncTaskPause(task, oldStatus);
        if (newStatus === 'done') {
            task.isPaused = false;
            if (!task.completedAt) { task.completedAt = Date.now(); triggerWorkflows('task_completed', { task }); }
        } else { delete task.completedAt; }
        triggerWorkflows('task_status_changed', { task, oldStatus, newStatus });
        if (beforeId && beforeId !== taskId) {
            const from = appData.tasks.findIndex(t => t.id === taskId);
            if (from > -1) { const [mv] = appData.tasks.splice(from, 1); const to = appData.tasks.findIndex(t => t.id === beforeId); appData.tasks.splice(to < 0 ? appData.tasks.length : to, 0, mv); }
        } else if (newStatus === 'done') {
            const i = appData.tasks.findIndex(t => t.id === taskId);
            if (i > -1) { const [mv] = appData.tasks.splice(i, 1); appData.tasks.unshift(mv); }
        } else {
            /* in eine andere Spalte ganz unten abgelegt → dort an die letzte Stelle */
            const i = appData.tasks.findIndex(t => t.id === taskId);
            if (i > -1) { const [mv] = appData.tasks.splice(i, 1); appData.tasks.push(mv); }
        }
        saveToLocal(); renderView();
    }

    function onDown(ev) {
        if (currentView !== 'kanban') return;
        if (ev.button !== undefined && ev.button !== 0) return;
        if (ev.target.closest('button, a, input, select, textarea')) return;
        const card = ev.target.closest('.task-card');
        if (!card) return;
        const id = card.dataset.id || card.dataset.taskId;
        if (!id) return;
        const p = pt(ev);
        const isTouch = ev.type === 'touchstart';
        drag = { taskId: id, srcCard: card, startX: p.x, startY: p.y, active: false, ghost: null, ph: null, mergeWith: null, touch: isTouch, armed: !isTouch, lpTimer: null };
        if (isTouch) {
            /* Erst nach Gedrückthalten „scharf" schalten – vorher gewinnt das Scrollen */
            drag.lpTimer = setTimeout(() => {
                if (!drag || drag.srcCard !== card) return;
                drag.armed = true;
                card.classList.add('wk-drag-armed');
                lpHaptic();
            }, LP_DELAY_MS);
        }
    }

    function activate() {
        const card = drag.srcCard;
        const r = card.getBoundingClientRect();
        /* Ghost, der dem Cursor folgt */
        const g = card.cloneNode(true);
        g.className += ' wk-drag-ghost';
        g.style.cssText += `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;pointer-events:none;z-index:9999;opacity:.95;transform-origin:50% 50%;`;
        document.body.appendChild(g);
        if (window.PM && PM.lift) PM.lift(g); else g.style.boxShadow = '0 16px 34px rgba(0,0,0,.28)';
        drag.ghost = g;
        drag.offX = drag.startX - r.left;
        drag.offY = drag.startY - r.top;
        /* Platzhalter an Stelle der Quellkarte, Quellkarte aus dem Fluss */
        drag.ph = makePlaceholder(r.height);
        card.parentNode.insertBefore(drag.ph, card);
        card.style.display = 'none';
        document.body.style.userSelect = 'none';
        document.body.classList.add('wk-dragging');
    }

    function onMove(ev) {
        if (!drag) return;
        const p = pt(ev);
        if (!drag.active) {
            if (drag.touch && !drag.armed) {
                /* Finger bewegt sich vor Ablauf der Haltezeit -> Scroll-Geste, Ziehen verwerfen */
                if (Math.abs(p.x - drag.startX) > LP_TOLERANCE || Math.abs(p.y - drag.startY) > LP_TOLERANCE) {
                    clearTimeout(drag.lpTimer); drag = null;
                }
                return;
            }
            if (!drag.touch && Math.abs(p.x - drag.startX) < THRESHOLD && Math.abs(p.y - drag.startY) < THRESHOLD) return;
            drag.active = true;
            drag.srcCard.classList.remove('wk-drag-armed');
            activate();
        }
        if (ev.cancelable) ev.preventDefault();
        drag.ghost.style.left = (p.x - drag.offX) + 'px';
        drag.ghost.style.top = (p.y - drag.offY) + 'px';

        /* Zielspalte bestimmen (Ghost kurz ausblenden, damit er nicht selbst getroffen wird) */
        drag.ghost.style.display = 'none';
        const under = document.elementFromPoint(p.x, p.y);
        drag.ghost.style.display = '';
        clearFeedback();
        const col = colOf(under);
        if (!col) { if (drag.ph) drag.ph.style.display = 'none'; return; }
        drag.ph.style.display = '';
        col.classList.add('wk-drop-target');

        /* „Abgeschlossen"-Spalte: Sonder-Feedback, kein Einsortieren */
        const isDone = col.classList.contains('done-column') || col.dataset.statusId === 'done';
        const srcStatus = (appData.tasks.find(t => t.id === drag.taskId) || {}).status;
        if (isDone && srcStatus !== 'done') {
            col.classList.add('drag-over-zone');
            if (drag.ph && drag.ph.parentNode) drag.ph.parentNode.removeChild(drag.ph);
            drag.mergeWith = null;
            return;
        }

        const host = col.querySelector('.kanban-cards') || col;
        /* Stack-Erkennung: Cursor im mittleren Drittel einer echten Karte */
        const overCard = under.closest ? under.closest('.task-card') : null;
        if (overCard && overCard !== drag.srcCard && overCard.style.display !== 'none' && uiAtLeast('medium')) {
            const rr = overCard.getBoundingClientRect();
            const rel = (p.y - rr.top) / rr.height;
            if (rel > 0.34 && rel < 0.66) {
                overCard.classList.add('wk-merge-target');
                drag.mergeWith = overCard.dataset.id || null;
                if (drag.ph && drag.ph.parentNode) drag.ph.parentNode.removeChild(drag.ph);
                return;
            }
        }
        drag.mergeWith = null;

        /* Einsortieren über Mittelpunkte der echten Karten (stabil, kein Zittern) */
        /* nur direkte Karten der Spalte (nicht die im Jahres-Akkordeon) */
        const cards = Array.from(host.querySelectorAll(':scope > .task-card')).filter(c => c !== drag.srcCard && c.style.display !== 'none');
        let before = null;
        for (const c of cards) {
            const rc = c.getBoundingClientRect();
            const top = (window.PM && PM.layoutTop) ? PM.layoutTop(c).y : rc.top;   /* ohne laufende Gleit-Animation */
            if (p.y < top + rc.height / 2) { before = c; break; }
        }
        if (drag.ph.parentNode !== host || drag.ph.nextElementSibling !== before) {
            if (window.PM && PM.glide && drag.ph.parentNode === host) PM.glide(host, () => host.insertBefore(drag.ph, before), k => k !== drag.ph);
            else host.insertBefore(drag.ph, before);
        }
    }

    function onUp(ev) {
        if (!drag) return;
        const d = drag; drag = null;
        clearTimeout(d.lpTimer);
        if (d.srcCard) d.srcCard.classList.remove('wk-drag-armed');
        document.body.style.userSelect = '';
        document.body.classList.remove('wk-dragging');
        if (!d.active) return;

        if (d.ghost) d.ghost.remove();
        d.srcCard.style.display = '';

        const p = pt(ev);
        d.ghost && (d.ghost.style.display = 'none');
        const under = document.elementFromPoint(p.x, p.y);
        const col = colOf(under);

        /* Zielposition aus Platzhalter ablesen, bevor er entfernt wird */
        let beforeId = null;
        if (d.ph && d.ph.parentNode) {
            const nx = d.ph.nextElementSibling;
            if (nx && nx.classList.contains('task-card')) beforeId = nx.dataset.id || null;
            d.ph.parentNode.removeChild(d.ph);
        }
        const mergeWith = d.mergeWith;
        clearFeedback();

        if (mergeWith && mergeWith !== d.taskId) { stackTasks(d.taskId, mergeWith); return; }
        if (col && col.dataset.statusId) moveTask(d.taskId, col.dataset.statusId, beforeId);
    }

    function cancel() {
        if (!drag) return;
        clearTimeout(drag.lpTimer);
        if (drag.srcCard) drag.srcCard.classList.remove('wk-drag-armed');
        if (drag.ghost) drag.ghost.remove();
        if (drag.srcCard) drag.srcCard.style.display = '';
        if (drag.ph && drag.ph.parentNode) drag.ph.parentNode.removeChild(drag.ph);
        drag = null; clearFeedback(); document.body.style.userSelect = ''; document.body.classList.remove('wk-dragging');
    }

    document.addEventListener('touchstart', onDown, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onUp);
    document.addEventListener('touchcancel', cancel);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    document.addEventListener('dragstart', (e) => { if (drag && drag.active) e.preventDefault(); }, true);
    document.addEventListener('contextmenu', (e) => { if (drag && drag.touch) e.preventDefault(); }, true);
})();
