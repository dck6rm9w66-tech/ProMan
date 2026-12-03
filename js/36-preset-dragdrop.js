/* ProMan · Preset-Checklistenpunkte verschieben */

/* ============================================================
   Preset-Checklistenpunkte: Verschieben per Griff (.preset-cl-drag)
   ============================================================ */
(function () {
    const THRESHOLD = 4;
    let pd = null;

    function pt(ev) { const t = ev.touches ? (ev.touches[0] || ev.changedTouches[0]) : ev; return { x: t.clientX, y: t.clientY }; }

    function onDown(ev) {
        const handle = ev.target.closest ? ev.target.closest('.preset-cl-drag') : null;
        if (!handle) return;
        const row = handle.closest('.preset-cl-row');
        const list = handle.closest('.preset-cl-list');
        if (!row || !list) return;
        const p = pt(ev);
        pd = { row, list, startY: p.y, active: false, ph: null, ghost: null };
        if (ev.cancelable) ev.preventDefault();
    }

    function activate() {
        const r = pd.row.getBoundingClientRect();
        const g = pd.row.cloneNode(true);
        g.className += ' preset-cl-ghost';
        g.style.cssText += `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;pointer-events:none;z-index:100001;opacity:.95;background:var(--surface-color);border-radius:8px;`;
        if (window.PM && PM.lift) PM.lift(g);
        document.body.appendChild(g);
        pd.ghost = g;
        pd.offY = pd.startY - r.top;
        pd.ph = document.createElement('div');
        pd.ph.className = 'preset-cl-ph';
        pd.ph.style.height = r.height + 'px';
        pd.row.parentNode.insertBefore(pd.ph, pd.row);
        pd.row.style.display = 'none';
        document.body.style.userSelect = 'none';
    }

    function onMove(ev) {
        if (!pd) return;
        const p = pt(ev);
        if (!pd.active) {
            if (Math.abs(p.y - pd.startY) < THRESHOLD) return;
            pd.active = true; activate();
        }
        if (ev.cancelable) ev.preventDefault();
        pd.ghost.style.top = (p.y - pd.offY) + 'px';
        const rows = Array.from(pd.list.querySelectorAll('.preset-cl-row')).filter(r => r !== pd.row && r.style.display !== 'none');
        let before = null;
        for (const r of rows) { const rc = r.getBoundingClientRect(); const top = (window.PM && PM.layoutTop) ? PM.layoutTop(r).y : rc.top; if (p.y < top + rc.height / 2) { before = r; break; } }
        if (pd.ph.parentNode !== pd.list || pd.ph.nextElementSibling !== before) { if (window.PM && PM.glide) PM.glide(pd.list, () => pd.list.insertBefore(pd.ph, before), k => k !== pd.ph); else pd.list.insertBefore(pd.ph, before); }
    }

    function finish() {
        if (!pd) return;
        const d = pd; pd = null;
        document.body.style.userSelect = '';
        if (!d.active) return;
        if (d.ghost) d.ghost.remove();
        /* Zielindex aus Platzhalter-Position ableiten */
        const fromIdx = parseInt(d.row.getAttribute('data-idx'), 10);
        let toIdx = 0;
        const kids = Array.from(d.list.children).filter(c => c.classList.contains('preset-cl-row') || c.classList.contains('preset-cl-ph'));
        toIdx = kids.indexOf(d.ph);
        if (d.ph && d.ph.parentNode) d.ph.parentNode.removeChild(d.ph);
        d.row.style.display = '';
        const kind = d.list.getAttribute('data-kind');
        const pid = d.list.getAttribute('data-pid');
        if (kind && pid && !isNaN(fromIdx) && toIdx >= 0) {
            /* Entfernt man das gezogene Element, verschiebt sich der Zielindex ggf. um 1 */
            if (toIdx > fromIdx) toIdx -= 1;
            presetClMove(kind, pid, fromIdx, toIdx);
        }
    }

    function cancel() {
        if (!pd) return;
        if (pd.ghost) pd.ghost.remove();
        if (pd.row) pd.row.style.display = '';
        if (pd.ph && pd.ph.parentNode) pd.ph.parentNode.removeChild(pd.ph);
        pd = null; document.body.style.userSelect = '';
    }

    document.addEventListener('mousedown', onDown);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', finish);
    document.addEventListener('touchstart', onDown, { passive: false });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', finish);
    document.addEventListener('touchcancel', cancel);
})();
