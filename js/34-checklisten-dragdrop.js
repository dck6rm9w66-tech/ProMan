/* ProMan · Checklistenpunkte Drag & Drop */

/* ============================================================
   Checklistenpunkte: Drag & Drop – vollständiger Neuaufbau
   Mit der Maus ist der GANZE Punkt greifbar (außer Eingabefeldern
   und Bedien-Icons); auf Touch startet das Ziehen am Griff (.cl-drag),
   damit der horizontale Wisch-zum-Löschen erhalten bleibt. Ein klar
   sichtbarer Platzhalter zeigt die Zielposition, die übrigen Punkte
   rücken animiert weg. Die Zielposition wird über die Mittelpunkte
   der echten Punkte bestimmt (stabil, kein Zittern).
   ============================================================ */
(function () {
    const THRESHOLD = 5;
    let cd = null;

    function pt(ev) { const t = ev.touches ? (ev.touches[0] || ev.changedTouches[0]) : ev; return { x: t.clientX, y: t.clientY }; }

    function startFrom(ev, isTouch) {
        if (ev.button !== undefined && ev.button !== 0) return null;
        /* Bedien-Elemente nie als Drag-Start werten */
        if (ev.target.closest('input, textarea, select, a, button, .cl-info-btn, .cl-done, .cl-assignee-pick, .cl-assignee-menu, .cl-delete-btn, .cl-deps-display, .cl-controls, .cl-meta')) return null;
        if (isTouch) {
            /* Auf Touch nur am Griff ziehen (sonst Konflikt mit Swipe-to-delete) */
            const handle = ev.target.closest ? ev.target.closest('.cl-drag') : null;
            if (!handle) return null;
            return handle.closest('.checklist-item');
        }
        /* Maus: ganzer Punkt greifbar */
        return ev.target.closest ? ev.target.closest('.checklist-item') : null;
    }

    function onDown(ev, isTouch) {
        const item = startFrom(ev, isTouch);
        if (!item) return;
        const container = item.parentNode;
        if (!container) return;
        const p = pt(ev);
        cd = { item, container, startX: p.x, startY: p.y, active: false, ghost: null, ph: null, isTouch };
    }

    function activate() {
        const item = cd.item;
        const r = item.getBoundingClientRect();
        const g = item.cloneNode(true);
        g.className += ' cl-drag-ghost';
        g.style.cssText += `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;pointer-events:none;z-index:99999;opacity:.95;box-shadow:0 16px 34px rgba(0,0,0,.30);border-radius:10px;background:var(--surface-color);`;
        document.body.appendChild(g);
        cd.ghost = g;
        cd.offX = cd.startX - r.left;
        cd.offY = cd.startY - r.top;
        cd.ph = document.createElement('div');
        cd.ph.className = 'cl-placeholder';
        cd.ph.style.height = r.height + 'px';
        item.parentNode.insertBefore(cd.ph, item);
        item.style.display = 'none';
        document.body.style.userSelect = 'none';
        document.body.classList.add('cl-dragging');
    }

    function onMove(ev) {
        if (!cd) return;
        const p = pt(ev);
        if (!cd.active) {
            const dx = Math.abs(p.x - cd.startX), dy = Math.abs(p.y - cd.startY);
            if (dx < THRESHOLD && dy < THRESHOLD) return;
            /* Auf Touch nur bei überwiegend vertikaler Bewegung starten (horizontale = Swipe) */
            if (cd.isTouch && dx > dy) { cd = null; return; }
            cd.active = true;
            activate();
        }
        if (ev.cancelable) ev.preventDefault();
        cd.ghost.style.left = (p.x - cd.offX) + 'px';
        cd.ghost.style.top = (p.y - cd.offY) + 'px';

        const items = Array.from(cd.container.querySelectorAll('.checklist-item')).filter(c => c !== cd.item && c.style.display !== 'none');
        let before = null;
        for (const c of items) {
            const rc = c.getBoundingClientRect();
            if (p.y < rc.top + rc.height / 2) { before = c; break; }
        }
        if (cd.ph.parentNode !== cd.container || cd.ph.nextElementSibling !== before) {
            cd.container.insertBefore(cd.ph, before);
        }
    }

    function finish() {
        if (!cd) return;
        const d = cd; cd = null;
        document.body.style.userSelect = '';
        document.body.classList.remove('cl-dragging');
        if (!d.active) return;
        if (d.ghost) d.ghost.remove();
        if (d.ph && d.ph.parentNode) { d.ph.parentNode.insertBefore(d.item, d.ph); d.ph.parentNode.removeChild(d.ph); }
        d.item.style.display = '';

        /* Array synchronisieren, falls Parent auflösbar (Notizen-/Milestones-Ansicht) */
        const first = d.container.querySelector('.checklist-item');
        const ptype = first ? first.getAttribute('data-parent-type') : null;
        const pid = first ? first.getAttribute('data-parent-id') : null;
        if (ptype && pid) {
            const parent = ptype === 'stack' ? appData.projectStacks.find(x => x.id === pid) : appData.tasks.find(x => x.id === pid);
            if (parent && Array.isArray(parent.checklist)) {
                const ids = Array.from(d.container.querySelectorAll('.checklist-item')).map(el => el.getAttribute('data-id'));
                const moved = ids.map(id => parent.checklist.find(c => c.id === id)).filter(Boolean);
                let n = 0;
                parent.checklist = parent.checklist.map(c => ids.includes(c.id) ? moved[n++] : c);
                saveToLocal(true);
                const mc = document.getElementById('mainContainer');
                if (currentView === 'notes' && mc) renderNotesView(mc);
                else if (mc && typeof renderChecklists === 'function') renderChecklists(mc);
            }
        }
        /* Im Modal genügt die geänderte DOM-Reihenfolge – sie wird beim Speichern gelesen. */
    }

    function cancel() {
        if (!cd) return;
        if (cd.ghost) cd.ghost.remove();
        if (cd.item) cd.item.style.display = '';
        if (cd.ph && cd.ph.parentNode) cd.ph.parentNode.removeChild(cd.ph);
        cd = null; document.body.style.userSelect = ''; document.body.classList.remove('cl-dragging');
    }

    document.addEventListener('mousedown', (e) => onDown(e, false));
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', finish);
    document.addEventListener('touchstart', (e) => onDown(e, true), { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', finish);
    document.addEventListener('touchcancel', cancel);
})();
