/* ProMan · Checklistenpunkte Drag & Drop */

/* ============================================================
   Checklistenpunkte sortieren
   • Maus: der ganze Punkt ist greifbar (ausser Eingabefeldern, Chips und
     Bedien-Icons); der Griff erscheint beim Überfahren.
   • Touch: langes Antippen (≈ 0,38 s) hebt den Punkt an – kein Griff nötig.
     Bewegt sich der Finger vorher, bleibt es beim Scrollen bzw. beim
     Wischen (rechts = erledigt, links = löschen, siehe 38-checklisten.js).
   • Bewegung (Motion): der Punkt hebt sich leicht an, die übrigen Punkte
     gleiten aus dem Weg, beim Loslassen federt der Punkt an seinen Platz.
   • Erledigte Punkte (Gruppe „Erledigt") sind kein Ziel.
   ============================================================ */
(function () {
    const THRESHOLD = 5, LONGPRESS_MS = 380, TOUCH_SLOP = 8;
    const NO_START = 'textarea, select, a, button, .clr-check, .cl-done, .clr-chip, .cl-assignee-pick, .cl-assignee-menu, .cl-delete-btn, .cl-deps-display, .cl-quick';
    let cd = null;

    const lvl = () => { try { return (typeof PM !== 'undefined' && PM.level) ? PM.level() : 0; } catch (e) { return 0; } };
    function pt(ev) { const t = ev.touches ? (ev.touches[0] || ev.changedTouches[0]) : ev; return { x: t.clientX, y: t.clientY }; }
    /* Lage ohne laufende Verschiebe-Animation messen (sonst zittert die Zielbestimmung) */
    function layoutTop(el) {
        const r = el.getBoundingClientRect();
        const tf = getComputedStyle(el).transform;
        if (!tf || tf === 'none' || typeof DOMMatrixReadOnly === 'undefined') return { top: r.top, h: r.height };
        return { top: r.top - new DOMMatrixReadOnly(tf).m42, h: r.height };
    }

    function startFrom(ev, isTouch) {
        if (ev.button !== undefined && ev.button !== 0) return null;
        const item = ev.target.closest ? ev.target.closest('.checklist-item') : null;
        if (!item || item.classList.contains('cl-settled')) return null;
        if (ev.target.closest(NO_START)) return null;
        if (isTouch) {
            /* Neue Zeilen: langes Antippen überall (auch auf dem Titel); alte Zeilen nur am Griff */
            if (item.classList.contains('clr')) return item;
            return ev.target.closest('.cl-drag') ? item : null;
        }
        /* Maus: Texteingaben bleiben Texteingaben – gezogen wird über Griff und freie Flächen */
        if (ev.target.closest('input')) return null;
        return item;
    }

    function onDown(ev, isTouch) {
        const item = startFrom(ev, isTouch);
        if (!item) return;
        const container = item.parentNode;
        if (!container) return;
        const p = pt(ev);
        /* Maus: kein Fokus/keine Textauswahl beim Greifen (sonst springt der Scrollbereich) */
        if (!isTouch && ev.cancelable) ev.preventDefault();
        cd = { item, container, startX: p.x, startY: p.y, active: false, ghost: null, ph: null, isTouch, timer: null };
        if (isTouch) {
            cd.timer = setTimeout(() => {
                if (!cd || cd.active) return;
                cd.active = true;
                try { if (document.activeElement && item.contains(document.activeElement)) document.activeElement.blur(); } catch (e) {}
                try { window.getSelection().removeAllRanges(); } catch (e) {}
                if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {}
                activate();
            }, LONGPRESS_MS);
        }
    }

    function activate() {
        const item = cd.item;
        const r = item.getBoundingClientRect();
        const g = item.cloneNode(true);
        g.classList.add('cl-drag-ghost');
        g.style.cssText += `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;pointer-events:none;z-index:99999;border-radius:10px;background:var(--surface-color);transform-origin:50% 50%;`;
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
        /* Anheben */
        if (lvl() >= 1) {
            g.animate([{ transform: 'scale(1)', boxShadow: '0 0 0 rgba(0,0,0,0)' }, { transform: 'scale(1.02)', boxShadow: '0 16px 32px rgba(0,0,0,.2)' }],
                { duration: 200, easing: 'cubic-bezier(.2,.9,.3,1.03)', fill: 'forwards' });
        } else g.style.boxShadow = '0 16px 34px rgba(0,0,0,.25)';
    }

    function movePlaceholder(before) {
        const sibs = Array.from(cd.container.querySelectorAll(':scope > .checklist-item')).filter(c => c !== cd.item && c.style.display !== 'none' && !c.classList.contains('cl-settled'));
        const anim = lvl() >= 2;
        const rects = anim ? new Map(sibs.map(s => [s, layoutTop(s).top])) : null;
        cd.container.insertBefore(cd.ph, before);
        if (!anim) return;
        sibs.forEach(s => {
            const dy = rects.get(s) - layoutTop(s).top;
            if (Math.abs(dy) > 1) s.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.7,.2,1)' });
        });
    }

    function onMove(ev) {
        if (!cd) return;
        const p = pt(ev);
        if (!cd.active) {
            const dx = Math.abs(p.x - cd.startX), dy = Math.abs(p.y - cd.startY);
            if (cd.isTouch) {
                /* Vor dem langen Antippen bewegt → Scrollen oder Wischen, kein Sortieren */
                if (dx > TOUCH_SLOP || dy > TOUCH_SLOP) { clearTimeout(cd.timer); cd = null; }
                return;
            }
            if (dx < THRESHOLD && dy < THRESHOLD) return;
            cd.active = true;
            activate();
        }
        if (ev.cancelable) ev.preventDefault();
        cd.ghost.style.left = (p.x - cd.offX) + 'px';
        cd.ghost.style.top = (p.y - cd.offY) + 'px';

        const items = Array.from(cd.container.querySelectorAll(':scope > .checklist-item')).filter(c => c !== cd.item && c.style.display !== 'none' && !c.classList.contains('cl-settled'));
        let before = null;
        for (const c of items) {
            const L = layoutTop(c);
            if (p.y < L.top + L.h / 2) { before = c; break; }
        }
        if (cd.ph.parentNode !== cd.container || cd.ph.nextElementSibling !== before) movePlaceholder(before);
    }

    /* Reihenfolge übernehmen, ohne nicht angezeigte (gefilterte) Punkte zu verschieben */
    function syncOrder(container) {
        const rows = Array.from(container.querySelectorAll(':scope > .checklist-item'));
        const first = rows.find(r => r.getAttribute('data-parent-type'));
        if (!first) return false;
        const ptype = first.getAttribute('data-parent-type'), pid = first.getAttribute('data-parent-id');
        const parent = ptype === 'stack' ? appData.projectStacks.find(x => x.id === pid) : appData.tasks.find(x => x.id === pid);
        if (!parent || !Array.isArray(parent.checklist)) return false;
        const ids = rows.map(el => el.getAttribute('data-id'));
        const present = new Set(ids);
        const queue = ids.map(id => parent.checklist.find(c => c.id === id)).filter(Boolean);
        let qi = 0;
        parent.checklist = parent.checklist.map(c => present.has(c.id) ? queue[qi++] : c);
        saveToLocal(true);
        return true;
    }

    function finish() {
        if (!cd) return;
        const d = cd; cd = null;
        clearTimeout(d.timer);
        document.body.style.userSelect = '';
        document.body.classList.remove('cl-dragging');
        if (!d.active) return;
        const gr = d.ghost ? d.ghost.getBoundingClientRect() : null;
        if (d.ph && d.ph.parentNode) { d.ph.parentNode.insertBefore(d.item, d.ph); d.ph.parentNode.removeChild(d.ph); }
        d.item.style.display = '';
        if (d.ghost) d.ghost.remove();
        /* An den Platz federn */
        if (gr && lvl() >= 2 && typeof PM !== 'undefined') {
            const ir = d.item.getBoundingClientRect();
            try { PM.run(d.item, { x: [gr.left - ir.left, 0], y: [gr.top - ir.top, 0], scale: [1.02, 1] }, { spring: PM.S.base }); } catch (e) {}
        }
        /* Ansicht: Daten sofort übernehmen (Zeilen arbeiten mit IDs, kein Neuzeichnen nötig).
           Im Dialog genügt die DOM-Reihenfolge – sie wird beim Speichern gelesen. */
        syncOrder(d.container);
    }

    function cancel() {
        if (!cd) return;
        clearTimeout(cd.timer);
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
    /* Langes Antippen auf einem Punkt öffnet kein Kontextmenü */
    document.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('.checklist-item.clr .clr-fg') && (cd || document.body.classList.contains('cl-dragging'))) e.preventDefault(); });
})();
