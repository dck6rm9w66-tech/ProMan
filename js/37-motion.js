/* ProMan · Bewegung (Motion) */

/* ============================================================
   BEWEGUNG — ein System für die ganze App  (Charakter: ruhig & präzise)
   ------------------------------------------------------------
   Motor: Motion (Nachfolger von Framer Motion, Vanilla-JS, window.Motion).
   Fehlt er, übernimmt ein Ersatz auf Basis der Web Animations API mit
   derselben Federkurve (CSS linear()).

   Gemeinsame Werte (auch als CSS-Variablen, siehe css/35-bewegung.css):
     Dauern   --m-fast 120 ms · --m-base 200 ms · --m-slow 380 ms
     Kurve    --m-ease  (schnell heraus, weich auslaufen)
     Feder    --m-spring / --m-spring-d  (fast ohne Nachschwingen)
   Federn in JS:  S.base · S.soft · S.snap  (siehe unten)

   Choreografie
   • Ansichtswechsel: Blöcke, dann Karten – kurz gestaffelt, 8–10 px Weg
   • Layout (wie Framer `layout`): verschobene Karten/Punkte gleiten
   • Neues erscheint mit kleiner Skalierung, Entferntes klappt zu
   • Dialoge: öffnen mit Feder, schliessen mit kurzem Ausblenden
   • Hinweise: gleiten herein und wieder hinaus
   • Menüs/Popover und Tab-Inhalte blenden auf (CSS, siehe 35-bewegung.css)
   • Diagramme wachsen, Linien zeichnen sich, Zahlen zählen hoch
   • Navigation: die aktive Markierung gleitet zum neuen Eintrag
   Es gibt bewusst keine Einstellung und keine Reaktion auf die
   Systemeinstellung „Bewegung reduzieren“.
   ============================================================ */
const PM = (function () {
    const getM = () => (window.Motion && typeof window.Motion.animate === 'function') ? window.Motion : null;
    /* Federn: ruhig & präzise – kurz, satt, kaum Nachschwingen */
    const SPRING = { visualDuration: 0.32, bounce: 0.1 };        /* Standard: Karten, Layout, Dialoge */
    const SPRING_SOFT = { visualDuration: 0.4, bounce: 0.04 };   /* grosse Flächen, Einblenden */
    const SPRING_POP = { visualDuration: 0.28, bounce: 0.16 };   /* kleine Elemente, Bestätigungen */
    const EASE_OUT = [0.2, 0.7, 0.2, 1];
    const EASE_IN = [0.4, 0, 1, 1];
    let depth = 0;
    let reveals = [];
    const TRANSFORM_KEYS = ['x', 'y', 'scale', 'scaleX', 'scaleY', 'rotate'];
    let SUPPORTS_LINEAR = false;
    try { SUPPORTS_LINEAR = !!(window.CSS && CSS.supports && CSS.supports('transition-timing-function', 'linear(0, 1)')); } catch (e) {}

    /* Immer volle Bewegung (2). 0 nur für automatische Tests (window.__pmOff = true). */
    function level() { return (typeof window !== 'undefined' && window.__pmOff) ? 0 : 2; }

    /* Gedämpfte Feder → CSS linear()-Kurve (für CSS-Übergänge und den Ersatz-Motor) */
    function springCurve(bounce, vd) {
        const z = Math.max(0.08, 1 - bounce), w = 2 * Math.PI / vd, wd = w * Math.sqrt(Math.max(1e-6, 1 - z * z));
        const D = Math.min(1.6, Math.log(400) / (z * w));
        const N = 36, pts = [];
        for (let i = 0; i <= N; i++) {
            const t = D * i / N;
            const v = i === N ? 1 : 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
            pts.push(+v.toFixed(4));
        }
        return { css: 'linear(' + pts.join(', ') + ')', dur: D };
    }

    function els(target) { return (target instanceof Element) ? [target] : Array.from(target || []); }
    function toFrames(kf) {
        const len = Math.max(...Object.values(kf).map(v => Array.isArray(v) ? v.length : 1));
        const out = [];
        for (let i = 0; i < len; i++) {
            const f = {}; let tr = '';
            Object.keys(kf).forEach(k => {
                const v = kf[k]; const val = Array.isArray(v) ? v[Math.min(i, v.length - 1)] : v;
                const px = typeof val === 'number' ? val + 'px' : val;
                if (k === 'x') tr += `translateX(${px}) `;
                else if (k === 'y') tr += `translateY(${px}) `;
                else if (k === 'scale' || k === 'scaleX' || k === 'scaleY') tr += `${k}(${val}) `;
                else if (k === 'rotate') tr += `rotate(${typeof val === 'number' ? val + 'deg' : val}) `;
                else f[k] = val;
            });
            if (tr) f.transform = tr.trim();
            out.push(f);
        }
        return out;
    }
    function applyFirst(el, kf) {
        const f = toFrames(kf)[0];
        Object.keys(f).forEach(k => { el.style[k] = String(f[k]); });
    }
    const cssProp = p => TRANSFORM_KEYS.includes(p) ? 'transform' : p;
    /* Inline-Werte, die die App selbst gesetzt hat, merken und danach wiederherstellen */
    function saveProps(el, kf) {
        const sv = el.__pmSaved || { willChange: el.style.willChange };
        Object.keys(kf).forEach(p => { const c = cssProp(p); if (!(c in sv)) sv[c] = c.startsWith('--') ? el.style.getPropertyValue(c) : el.style[c]; });
        el.__pmSaved = sv;
        el.__pmRuns = (el.__pmRuns || 0) + 1;
    }
    function clearProps(el) {
        const sv = el.__pmSaved || {};
        Object.keys(sv).forEach(c => { if (c.startsWith('--')) { if (sv[c]) el.style.setProperty(c, sv[c]); else el.style.removeProperty(c); } else el.style[c] = sv[c] || ''; });
        el.__pmSaved = null;
        el.__pmRuns = 0;
        el.classList.remove('pm-anim');
    }
    /* Ersatz-Motor (Web Animations API) */
    function waapi(el, kf, o) {
        const sp = o.spring ? springCurve(o.spring.bounce || 0.2, o.spring.visualDuration || 0.4) : null;
        const easing = sp ? (SUPPORTS_LINEAR ? sp.css : 'cubic-bezier(.34,1.3,.5,1)') : (o.ease ? 'cubic-bezier(' + o.ease.join(',') + ')' : 'cubic-bezier(.2,.8,.2,1)');
        const frames = toFrames(kf);
        const a = el.animate(frames, { duration: (sp ? sp.dur : (o.duration || 0.3)) * 1000, delay: (o.delay || 0) * 1000, easing, fill: 'both' });
        /* Endwerte erst festschreiben, dann die Animation lösen – sonst springt das
           Element für einen Frame auf den Startwert (unsichtbar) zurück = Aufblitzen */
        const last = frames[frames.length - 1];
        return { finished: a.finished.then(() => { Object.keys(last).forEach(k => { el.style[k] = String(last[k]); }); try { a.cancel(); } catch (e) {} }), stop: () => a.cancel() };
    }
    /* Ein Element animieren; danach werden die Inline-Werte wieder entfernt,
       damit die CSS-Zustände (Hover, aktive Klassen …) unverändert greifen. */
    function run(target, kf, o) {
        o = o || {};
        const list = els(target).filter(Boolean);
        if (!list.length) return null;
        const m = getM();
        const kf0 = kf;
        const ctls = list.map(el => {
            let kf = kf0;
            try {
                /* Einblenden nur bis zur eigentlichen Deckkraft des Elements (z. B. 55 % bei
                   pausierten/erledigten Karten) – sonst wird es kurz voll sichtbar und springt zurück */
                if (Array.isArray(kf.opacity) && kf.opacity[kf.opacity.length - 1] === 1 && !el.style.opacity) {
                    const co = parseFloat(getComputedStyle(el).opacity);
                    if (co < 0.995) { kf = Object.assign({}, kf, { opacity: kf.opacity.map((v, i, a) => i === a.length - 1 ? co : Math.min(v, co)) }); }
                }
                saveProps(el, kf);
                el.classList.add('pm-anim');
                /* Motion hält den Startzustand selbst (fill: both, erster Frame vor dem Zeichnen).
                   Eigene Inline-Startwerte nur für den Ersatz-Motor – unter Motion würden sie
                   durchscheinen, sobald dessen Deckkraft-Animation vor der Bewegung endet. */
                if (o.init === 'force' || (o.init && !m)) applyFirst(el, kf);
                let ctl;
                if (m) {
                    const opt = {};
                    if (o.spring) Object.assign(opt, { type: m.spring }, o.spring);
                    else { opt.duration = o.duration || 0.3; opt.ease = o.ease || EASE_OUT; }
                    if (o.delay) opt.delay = o.delay;
                    ctl = m.animate(el, kf, opt);
                } else ctl = waapi(el, kf, o);
                /* Aufräumen erst nach dem spätesten Ende aller Animationen dieses Elements.
                   Motion schreibt Endwerte einen Frame nach `finished`; unterbrochene
                   Animationen lösen nie auf – daher zusätzlich eine Zeit-Absicherung. */
                const est = o.spring ? (o.spring.visualDuration || 0.4) * 2.2 : (o.duration || 0.3);
                const endAt = performance.now() + ((o.delay || 0) + est) * 1000;
                el.__pmEnd = Math.max(el.__pmEnd || 0, endAt);
                let own = false;
                const finalize = () => {
                    if (!own) { own = true; if (o.onDone) { try { o.onDone(el); } catch (e) {} } }
                    if (performance.now() + 30 < (el.__pmEnd || 0)) return;
                    requestAnimationFrame(() => requestAnimationFrame(() => {
                        if (!el.__pmSaved || performance.now() + 30 < (el.__pmEnd || 0)) return;
                        el.__pmEnd = 0;
                        if (!o.keep) clearProps(el); else { el.__pmSaved = null; el.__pmRuns = 0; el.classList.remove('pm-anim'); }
                    }));
                };
                const fin = ctl && (ctl.finished || (ctl.then ? ctl : null));
                /* Endwerte sofort festschreiben: Motion übernimmt sie erst einen Frame später,
                   dazwischen würde der Startwert (z. B. Deckkraft 0) kurz aufblitzen */
                const commit = () => { if (el.__pmEnd && performance.now() + 30 < el.__pmEnd) return; try { const lf = toFrames(kf); const f = lf[lf.length - 1]; Object.keys(f).forEach(k => { el.style[k] = String(f[k]); }); } catch (e) {} };
                if (fin && fin.then) fin.then(() => { commit(); finalize(); }, finalize);
                setTimeout(finalize, endAt - performance.now() + 160);
                return ctl;
            } catch (e) { clearProps(el); return null; }
        });
        return ctls[0];
    }
    /* Zahl von 0 bis zum Zielwert hochzählen */
    function tween(from, to, dur, onUpdate, onDone) {
        const m = getM();
        try {
            if (m) { const c = m.animate(from, to, { duration: dur, ease: EASE_OUT, onUpdate }); (c.finished || c).then(onDone, onDone); return; }
        } catch (e) {}
        const t0 = performance.now();
        const step = (now) => {
            const p = Math.min(1, (now - t0) / (dur * 1000)); const e = 1 - Math.pow(1 - p, 4);
            onUpdate(from + (to - from) * e);
            if (p < 1) requestAnimationFrame(step); else onDone();
        };
        requestAnimationFrame(step);
    }

    function inViewport(r, pad) { pad = pad || 0; return r.bottom > -pad && r.top < window.innerHeight + pad && r.right > -pad && r.left < window.innerWidth + pad; }

    /* ---------- Schlüssel für Layout-Animationen ---------- */
    const KEY_SEL = '.task-card[data-id], .checklist-item[data-id], .hw-card[data-hw], .kanban-column[data-status-id], [data-pm-key]';
    const ITEM_SEL = '.task-card, .hw-card, .wk-graph-card, .kanban-column, .stack-card, .note-card, .tile, .tt-kpi, .wk-quickrow, .wk-empty, .wk-stat, .tt-day, .hw-add-tile';
    function keyOf(el) {
        const d = el.dataset;
        if (d.hw) return 'w:' + d.hw;
        if (d.statusId) return 'c:' + d.statusId;
        if (d.pmKey) return 'k:' + d.pmKey;
        return (el.classList.contains('task-card') ? 't:' : 'i:') + d.id;
    }
    function subSig() {
        return [typeof plannerSubView !== 'undefined' ? plannerSubView : '', typeof timeSubView !== 'undefined' ? timeSubView : ''].join('|');
    }
    /* Position im Layout – ohne die eigene laufende Transformation (Hover, Feder …).
       null, wenn das Element oder ein Vorfahre gerade animiert wird: dann ist die
       gemessene Lage nicht verlässlich und es wird weder verschoben noch eingeblendet. */
    function layoutRect(el) {
        if (el.closest('.pm-anim')) return null;
        const r = el.getBoundingClientRect();
        if (!r.width && !r.height) return null;
        const tf = el.style.transform || getComputedStyle(el).transform;
        if (!tf || tf === 'none' || typeof DOMMatrixReadOnly === 'undefined') return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
        let m; try { m = new DOMMatrixReadOnly(tf); } catch (e) { return null; }
        return { left: r.left - m.e, top: r.top - m.f, width: r.width, height: r.height, right: r.right - m.e, bottom: r.bottom - m.f };
    }
    function snap() {
        const s = { view: typeof currentView !== 'undefined' ? currentView : '', sub: subSig(), rects: new Map(), keys: new Set() };
        if (level() < 2) return s;
        const c = document.getElementById('mainContainer');
        if (c) {
            let n = 0;
            c.querySelectorAll(KEY_SEL).forEach(el => { const k = keyOf(el); s.keys.add(k); if (n++ > 500) return; const r = layoutRect(el); if (r) s.rects.set(k, r); });
        }
        return s;
    }

    /* ---------- Einblenden beim Ansichtswechsel ---------- */
    function blocks(c) {
        let root = c;
        for (let i = 0; i < 3 && root.children.length === 1; i++) root = root.children[0];
        return Array.from(root.children).filter(e => { const r = e.getBoundingClientRect(); return (r.width || r.height) && r.top < window.innerHeight + 40; }).slice(0, 14);
    }
    function enter(c) {
        const bl = blocks(c);
        bl.forEach((el, i) => run(el, { opacity: [0, 1], y: [10, 0] }, { spring: SPRING_SOFT, delay: Math.min(i, 8) * 0.035, init: true }));
        let vis = 0, rev = 0;
        c.querySelectorAll(ITEM_SEL).forEach(el => {
            if (bl.includes(el)) return;
            const r = el.getBoundingClientRect(); if (!r.width && !r.height) return;
            if (inViewport(r)) { if (vis < 36) { run(el, { opacity: [0, 1], y: [8, 0], scale: [0.985, 1] }, { spring: SPRING, delay: 0.06 + Math.min(vis, 24) * 0.018, init: true }); vis++; } }
            else if (rev < 150 && el.offsetParent !== null) { reveal(el); rev++; }
        });
        charts(c);
        counts(c);
    }
    /* whileInView: Element erscheint, sobald es ins Bild scrollt (einmalig) */
    function reveal(el) {
        const kf = { opacity: [0, 1], y: [12, 0] };
        if (el.style.transform || el.style.opacity) return;
        el.__pmSaved = { opacity: '', transform: '', willChange: el.style.willChange };
        applyFirst(el, kf);
        let stop = null, fired = false;
        const go = () => { if (fired) return; fired = true; if (stop) stop(); clearProps(el); run(el, kf, { spring: SPRING_SOFT, init: true }); charts(el); };
        const m = getM();
        try {
            if (m && m.inView) stop = m.inView(el, () => { go(); }, { amount: 0.12 });
            else { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) go(); }), { threshold: 0.12 }); io.observe(el); stop = () => io.disconnect(); }
        } catch (e) { clearProps(el); return; }
        reveals.push(() => { if (stop) stop(); if (!fired && el.isConnected) clearProps(el); });
    }
    function cleanupReveals() { const r = reveals; reveals = []; r.forEach(f => { try { f(); } catch (e) {} }); }

    /* ---------- Layout-Animation (FLIP) innerhalb derselben Ansicht ---------- */
    function flip(c, rects, keys) {
        if (!rects || !rects.size) return;
        const moves = [], fresh = [];
        c.querySelectorAll(KEY_SEL).forEach(el => {
            const r = layoutRect(el); if (!r) return;
            const k = keyOf(el);
            const o = rects.get(k);
            if (o) { const dx = o.left - r.left, dy = o.top - r.top; if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) moves.push({ el, dx, dy, r }); }
            /* nur wirklich neue Elemente einblenden – nicht solche, die vorher bloss nicht messbar waren */
            else if (!(keys && keys.has(k)) && inViewport(r) && fresh.length < 30) fresh.push(el);
        });
        /* Hat sich alles gleich verschoben (z. B. Scroll-Position), ist das keine Layout-Änderung */
        if (moves.length > 4) {
            const same = moves.filter(m => Math.abs(m.dy - moves[0].dy) < 2 && Math.abs(m.dx - moves[0].dx) < 2).length;
            if (same / moves.length > 0.8) return;
        }
        const delta = new Map();
        let n = 0;
        moves.forEach(mv => {
            if (n >= 80 || !inViewport(mv.r, 80)) return;
            /* Verschachtelte Elemente (Karte in Spalte) nur relativ zum Elternteil bewegen */
            let dx = mv.dx, dy = mv.dy;
            const parent = mv.el.parentElement && mv.el.parentElement.closest(KEY_SEL);
            if (parent && delta.has(parent)) { const p = delta.get(parent); dx -= p[0]; dy -= p[1]; }
            delta.set(mv.el, [mv.dx, mv.dy]);
            if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
            run(mv.el, { x: [dx, 0], y: [dy, 0] }, { spring: SPRING, init: true });
            n++;
        });
        fresh.forEach((el, i) => { run(el, { opacity: [0, 1], scale: [0.97, 1], y: [-4, 0] }, { spring: SPRING, delay: Math.min(i, 10) * 0.025, init: true }); charts(el); });
    }
    /* FLIP für eine direkte Umsortierung im DOM (z. B. Widgets ziehen) */
    function flipChildren(container, mutate, exclude) {
        if (level() < 2 || !container) { mutate(); return; }
        const kids = Array.from(container.children);
        const before = new Map(kids.map(k => [k, k.getBoundingClientRect()]));
        mutate();
        kids.forEach(k => {
            if (k === exclude) return;
            const o = before.get(k), r = k.getBoundingClientRect();
            const dx = o.left - r.left, dy = o.top - r.top;
            if (Math.abs(dx) > 1 || Math.abs(dy) > 1) run(k, { x: [dx, 0], y: [dy, 0] }, { spring: SPRING, init: true });
        });
    }

    /* ---------- Ziehen & Sortieren (Kanban, Checklisten, Vorlagen) ---------- */
    /* Gezogenes Abbild hebt sich an */
    function lift(g) {
        if (!g) return;
        if (!level()) { g.style.boxShadow = '0 16px 32px rgba(0,0,0,.2)'; return; }
        g.animate([{ transform: 'scale(1)', boxShadow: '0 0 0 rgba(0,0,0,0)' }, { transform: 'scale(1.02)', boxShadow: '0 16px 32px rgba(0,0,0,.2)' }],
            { duration: 200, easing: 'cubic-bezier(.2,.9,.3,1.03)', fill: 'forwards' });
    }
    function layoutTop(el) {
        const r = el.getBoundingClientRect(), tf = getComputedStyle(el).transform;
        if (!tf || tf === 'none' || typeof DOMMatrixReadOnly === 'undefined') return { x: r.left, y: r.top };
        const m = new DOMMatrixReadOnly(tf); return { x: r.left - m.m41, y: r.top - m.m42 };
    }
    /* Platzhalter wandert: die übrigen Elemente gleiten aus dem Weg */
    function glide(container, mutate, filter) {
        if (!container) { mutate(); return; }
        const kids = Array.from(container.children).filter(k => k.offsetParent !== null && (!filter || filter(k)));
        const before = level() ? new Map(kids.map(k => [k, layoutTop(k)])) : null;
        mutate();
        if (!before) return;
        kids.forEach(k => {
            if (!k.isConnected) return;
            const o = before.get(k), n = layoutTop(k);
            const dx = o.x - n.x, dy = o.y - n.y;
            if (Math.abs(dx) > 1 || Math.abs(dy) > 1) k.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.7,.2,1)' });
        });
    }

    /* ---------- Diagramme & Zahlen ---------- */
    function charts(root) {
        if (level() < 2 || !root || !root.querySelectorAll) return;
        const q = (s, max) => Array.from(root.querySelectorAll(s)).slice(0, max || 200);
        q('.wk-tr-fill, .hw-svg rect', 160).forEach((el, i) => {
            if (!(el instanceof SVGElement)) el.style.transformOrigin = '50% 100%';
            run(el, { scaleY: [0, 1] }, { spring: SPRING_SOFT, delay: 0.08 + (i % 24) * 0.018, init: true });
        });
        q('.wk-prio-track > i, .pb-fill, .wk-dist-seg, .hw-hbars .wk-prio-track i', 120).forEach((el, i) => {
            el.style.transformOrigin = '0 50%';
            run(el, { scaleX: [0, 1] }, { spring: SPRING_SOFT, delay: 0.08 + (i % 20) * 0.02, init: true });
        });
        q('.hw-pie-svg', 12).forEach(svg => run(svg, { opacity: [0, 1], rotate: [-24, 0], scale: [0.92, 1] }, { spring: SPRING_SOFT, delay: 0.06, init: true }));
        q('.hw-svg path', 80).forEach((p, i) => {
            if (p.closest('.hw-pie-svg') || p.classList.contains('hw-gauge-bg')) return;
            if (p.style.fill === 'none' && !p.style.strokeDasharray) draw(p, 0.12 + i * 0.05);
            else run(p, { opacity: [0, 1] }, { duration: 0.38, delay: 0.14, init: true });
        });
        q('.hw-svg circle', 160).forEach((el, i) => { if (el.closest('.hw-pie-svg')) return; run(el, { scale: [0, 1] }, { spring: SPRING, delay: 0.24 + Math.min(i, 60) * 0.006, init: true }); });
        q('.hw-svg polygon:not(.hw-web)', 12).forEach(el => run(el, { scale: [0.6, 1], opacity: [0, 1] }, { spring: SPRING_SOFT, delay: 0.12, init: true }));
        q('.hw-tile, .hw-hc:not(.pad), .hw-kpi-top li', 90).forEach((el, i) => run(el, { opacity: [0, 1], scale: [0.96, 1] }, { spring: SPRING, delay: 0.06 + Math.min(i, 45) * 0.01, init: true }));
        q('.wk-stat-ring', 6).forEach(ring => {
            const p = parseFloat(ring.style.getPropertyValue('--p')) || 0;
            if (!p) return;
            ring.style.setProperty('--p', 0);
            tween(0, p, 0.8, v => ring.style.setProperty('--p', v.toFixed(1)), () => ring.style.setProperty('--p', p));
        });
    }
    function draw(p, delay) {
        let len = 0; try { len = p.getTotalLength(); } catch (e) {}
        if (!len || len > 6000) return;
        p.style.strokeDasharray = len; p.style.strokeDashoffset = len;
        run(p, { strokeDashoffset: [len, 0] }, { duration: 0.7, ease: [0.45, 0, 0.2, 1], delay, keep: true, onDone: () => { p.style.strokeDasharray = ''; p.style.strokeDashoffset = ''; } });
    }
    const COUNT_SEL = '.wk-hero-num, .hw-kpi-num, .wk-stat-ring > span, .wk-stat-nums b, .tt-kpi-value, .hw-donut-num, .hw-gauge-num';
    function counts(root) {
        if (level() < 2) return;
        const lang = (typeof ttLang === 'function') ? ttLang() : 'de';
        const dec = lang === 'en' ? '.' : ',';
        const thou = lang === 'en' ? /\d,\d{3}(?!\d)/ : /\d[.   ']\d{3}(?!\d)/;
        Array.from(root.querySelectorAll(COUNT_SEL)).slice(0, 24).forEach(el => {
            if (!inViewport(el.getBoundingClientRect())) return;
            const tn = Array.from(el.childNodes).find(n => n.nodeType === 3 && /\d/.test(n.nodeValue));
            if (!tn) return;
            const orig = tn.nodeValue;
            if (thou.test(orig)) return;
            const mm = orig.match(/[+\-−]?\d+(?:[.,]\d+)?/); if (!mm) return;
            const tok = mm[0];
            const decimals = tok.includes(dec) ? tok.split(dec)[1].length : 0;
            const val = parseFloat(tok.replace('−', '-').replace(dec, '.'));
            if (!isFinite(val) || Math.abs(val) < 1 || Math.abs(val) > 99999) return;
            const fmt = v => { let s = v.toFixed(decimals); if (dec === ',') s = s.replace('.', ','); return (tok.startsWith('+') && v > 0 ? '+' : '') + s; };
            tn.nodeValue = orig.replace(tok, fmt(0));
            tween(0, val, 0.7, v => { tn.nodeValue = orig.replace(tok, fmt(v)); }, () => { tn.nodeValue = orig; });
        });
    }

    /* ---------- Navigation: gleitende Markierung (wie layoutId) ---------- */
    function slidePill(container, host, oldRect, cls) {
        if (!container || !host || !oldRect) return;
        const nr = host.getBoundingClientRect();
        if (!nr.width || (Math.abs(nr.top - oldRect.top) < 1 && Math.abs(nr.left - oldRect.left) < 1)) return;
        const cr = container.getBoundingClientRect();
        const pill = document.createElement('span');
        pill.className = 'pm-pill ' + (cls || '');
        Object.assign(pill.style, { left: (nr.left - cr.left + container.scrollLeft) + 'px', top: (nr.top - cr.top + container.scrollTop) + 'px', width: nr.width + 'px', height: nr.height + 'px' });
        container.appendChild(pill);
        const owner = host.closest('.wk-rail-item, .wk-tab') || host;
        let ended = false;
        owner.classList.add('pm-snap', 'pm-pill-host');
        requestAnimationFrame(() => requestAnimationFrame(() => { if (!ended) owner.classList.remove('pm-snap'); }));
        /* Icon/Text des Ziels bleibt hell, bis der gelbe Kasten es zur Hälfte überdeckt */
        const watch = () => {
            if (ended) return;
            const pr = pill.getBoundingClientRect(), hr = owner.getBoundingClientRect();
            const ov = Math.max(0, Math.min(pr.bottom, hr.bottom) - Math.max(pr.top, hr.top)) / (hr.height || 1)
                     * Math.max(0, Math.min(pr.right, hr.right) - Math.max(pr.left, hr.left)) / (hr.width || 1);
            if (ov >= 0.5) owner.classList.add('pm-arrived'); else requestAnimationFrame(watch);
        };
        requestAnimationFrame(watch);
        /* Übergabe ohne Lücke: zuerst bekommt der Eintrag seinen gelben Hintergrund OHNE
           CSS-Übergang zurück, erst dann verschwindet der gleitende Kasten. Sonst stand das
           dunkle Icon für ~0,16 s auf der dunklen Leiste (= kurz unsichtbar). */
        const end = () => {
            if (ended) return; ended = true;
            owner.classList.add('pm-snap');
            owner.classList.remove('pm-pill-host', 'pm-arrived');
            void owner.offsetWidth;
            pill.remove();
            requestAnimationFrame(() => requestAnimationFrame(() => owner.classList.remove('pm-snap')));
        };
        const ctl = run(pill, { x: [oldRect.left - nr.left, 0], y: [oldRect.top - nr.top, 0], scaleX: [oldRect.width / nr.width, 1], scaleY: [oldRect.height / nr.height, 1] }, { spring: SPRING, keep: true, init: 'force', onDone: end });
        if (!ctl) end();
        setTimeout(end, 1500);
    }
    /* Der gelbe Magnet der Ansichtsauswahl wird bei jedem Neuzeichnen neu erzeugt und
       rutschte dadurch jedes Mal von links herein. Das neue Element übernimmt hier sofort
       Lage und Breite des alten; die vorhandene CSS-Federung gleitet dann nur, wenn sich
       die Auswahl wirklich geändert hat. */
    function watchMagnets() {
        const last = {};
        const scan = (n, fn) => { if (n.nodeType !== 1) return; if (n.classList.contains('wk-magnet')) fn(n); else if (n.firstElementChild) n.querySelectorAll('.wk-magnet').forEach(fn); };
        const mo = new MutationObserver(list => {
            const added = [];
            list.forEach(r => {
                r.removedNodes.forEach(n => scan(n, m => { if (m.id && m.style.transform) last[m.id] = { t: m.style.transform, w: m.style.width }; }));
                r.addedNodes.forEach(n => scan(n, m => added.push(m)));
            });
            added.forEach(m => {
                const o = m.id && last[m.id];
                if (!o || m.style.transform) return;
                m.classList.add('pm-anim');
                m.style.transform = o.t; m.style.width = o.w;
                void getComputedStyle(m).transform; /* Startwert festschreiben */
                m.classList.remove('pm-anim');
            });
        });
        mo.observe(document.body, { childList: true, subtree: true });
    }
    /* Wechsel des aktiven Navigationseintrags sofort erkennen – noch bevor der Browser das
       nächste Bild zeichnet. Vorher startete die Markierung zwei Frames später; in dieser Lücke
       blendete der angeklickte Eintrag seinen gelben Hintergrund kurz ein und wieder aus
       (sichtbares Aufblitzen, besonders wenn der Zeiger auf dem Icon stehen bleibt). */
    function watchNavActive() {
        const mo = new MutationObserver(list => {
            if (level() < 2) return;
            const lost = new Map(), gained = new Map();
            list.forEach(r => {
                const el = r.target;
                const was = r.oldValue === 'page', is = el.getAttribute('aria-current') === 'page';
                if (was === is) return;
                const box = el.closest('.wk-rail, .wk-tabbar'); if (!box) return;
                (is ? gained : lost).set(box, el);
            });
            gained.forEach((el, box) => {
                const old = lost.get(box); if (!old) return;
                try {
                    if (box.classList.contains('wk-rail')) slidePill(box, el, old.getBoundingClientRect(), '');
                    else { const oi = old.querySelector('.wk-tab-ind'), ni = el.querySelector('.wk-tab-ind'); if (oi && ni) slidePill(box, ni, oi.getBoundingClientRect(), 'ind'); }
                } catch (e) { console.warn('[motion] nav', e); }
            });
        });
        mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-current'], attributeOldValue: true });
    }

    function after(s) {
        if (!level()) return;
        const c = document.getElementById('mainContainer');
        if (!c) return;
        cleanupReveals();
        const entering = s.view !== (typeof currentView !== 'undefined' ? currentView : '') || s.sub !== subSig();
        try { if (entering) enter(c); else flip(c, s.rects, s.keys); } catch (e) { console.warn('[motion]', e); }
    }

    /* ---------- Dialoge ---------- */
    const narrow = () => window.innerWidth <= 1088;
    function modalIn(ov) {
        if (!level()) return;
        const box = ov.querySelector('.modal-content'); if (!box) return;
        run(ov, { opacity: [0, 1] }, { duration: 0.18, ease: EASE_OUT, init: true });
        if (narrow() && box.classList.contains('bottom-sheet-mobile')) run(box, { y: ['100%', '0%'] }, { spring: SPRING_SOFT, init: true });
        else if (narrow()) run(box, { x: ['100%', '0%'] }, { spring: SPRING_SOFT, init: true });
        else run(box, { opacity: [0, 1], scale: [0.97, 1], y: [10, 0] }, { spring: SPRING, init: true });
        const body = box.querySelector('.modal-body-simple, .modal-body, .settings-body, .modal-scroll');
        if (body) Array.from(body.children).slice(0, 6).forEach((ch, i) => {
            const r = ch.getBoundingClientRect(); if (!r.height) return;
            run(ch, { opacity: [0, 1], y: [6, 0] }, { spring: SPRING_SOFT, delay: 0.04 + i * 0.02, init: true });
        });
    }
    /* Schliessen: Die App arbeitet sofort weiter (Klasse „active" ist weg, keine Klicks mehr);
       der Hintergrund blendet per CSS aus, der Dialog selbst geht kurz zurück – wie ein Exit. */
    function modalOut(ov) {
        if (!level() || !ov.isConnected) return;
        const box = ov.querySelector('.modal-content'); if (!box) return;
        const r = box.getBoundingClientRect(); if (!r.width || !r.height) return;
        if (narrow() && box.classList.contains('bottom-sheet-mobile')) run(box, { y: ['0%', '100%'] }, { duration: 0.22, ease: EASE_IN });
        else if (narrow()) run(box, { x: ['0%', '100%'] }, { duration: 0.22, ease: EASE_IN });
        else run(box, { opacity: [1, 0], scale: [1, 0.98], y: [0, 6] }, { duration: 0.16, ease: EASE_IN });
    }
    function watchModals() {
        const mo = new MutationObserver(list => {
            list.forEach(r => {
                const el = r.target;
                if (!el.classList || !el.classList.contains('modal-overlay')) return;
                const was = /(^|\s)active(\s|$)/.test(r.oldValue || '');
                const is = el.classList.contains('active');
                if (is && !was) modalIn(el);
                else if (!is && was) modalOut(el);
            });
        });
        mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    }

    /* ---------- Hinweise (Toasts) ---------- */
    function toastIn(toast) {
        toast.style.animation = 'none';
        run(toast, { opacity: [0, 1], x: [24, 0] }, { spring: SPRING, init: true });
        const ic = toast.querySelector(':scope > i');
        if (ic) run(ic, { scale: [0.5, 1], opacity: [0, 1] }, { spring: SPRING_POP, delay: 0.06, init: true });
    }
    /* Hinaus: zur Seite ausblenden, dann die Höhe schliessen – die übrigen rücken weich nach */
    function toastOut(toast) {
        if (!toast || !toast.isConnected || toast.__pmOut) return;
        toast.__pmOut = true;
        const rm = () => toast.remove();
        if (!level()) { rm(); return; }
        const h = toast.offsetHeight;
        const a = toast.animate([{ opacity: 1, transform: 'translateX(0)' }, { opacity: 0, transform: 'translateX(24px)' }], { duration: 160, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
        a.onfinish = () => {
            toast.style.overflow = 'hidden';
            const b = toast.animate([{ height: h + 'px', marginTop: getComputedStyle(toast).marginTop, marginBottom: getComputedStyle(toast).marginBottom, paddingTop: getComputedStyle(toast).paddingTop, paddingBottom: getComputedStyle(toast).paddingBottom },
                                     { height: '0px', marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px' }], { duration: 180, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' });
            b.onfinish = rm;
        };
        setTimeout(rm, 900);
    }
    function hookToast() {
        if (typeof window._rawToast !== 'function' || window._rawToast.__pm) return;
        const inner = window._rawToast;
        const wrapped = function () {
            const r = inner.apply(this, arguments);
            const box = document.getElementById('toast-container');
            const toast = box && box.lastElementChild;
            if (level() && toast) toastIn(toast);
            return r;
        };
        wrapped.__pm = true;
        window._rawToast = wrapped;
    }

    /* ---------- Einhängen ---------- */
    function hook() {
        const innerR = window.renderView, innerS = window.switchView;
        if (typeof innerR !== 'function' || innerR.__pm) return;
        const wR = function () {
            if (depth > 0 || !level()) return innerR.apply(this, arguments);
            const s = snap(); depth++;
            try { return innerR.apply(this, arguments); } finally { depth--; after(s); }
        };
        wR.__pm = true; window.renderView = wR;
        if (typeof innerS === 'function') {
            const wS = function () {
                if (depth > 0 || !level()) return innerS.apply(this, arguments);
                const s = snap(); depth++;
                try { return innerS.apply(this, arguments); } finally { depth--; after(s); }
            };
            wS.__pm = true; window.switchView = wS;
        }
    }
    function applyRootClass() {
        const on = level() > 0, root = document.documentElement;
        root.classList.toggle('pm-on', on);
        root.classList.toggle('pm-full', on);
        root.classList.toggle('pm-off', !on);
    }
    function init() {
        hook();
        hookToast();
        /* Federkurven als CSS-Variablen – dieselbe Feder wie in JS (für Hover/Press & Übergänge) */
        if (SUPPORTS_LINEAR) {
            const a = springCurve(SPRING.bounce, SPRING.visualDuration), b = springCurve(SPRING_SOFT.bounce, SPRING_SOFT.visualDuration);
            const st = document.documentElement.style;
            st.setProperty('--m-spring', a.css); st.setProperty('--m-spring-d', a.dur.toFixed(2) + 's');
            st.setProperty('--m-spring-soft', b.css); st.setProperty('--m-spring-soft-d', b.dur.toFixed(2) + 's');
        }
        /* Alte, nicht mehr verwendete Einstellung aus gespeicherten Daten entfernen */
        try { if (typeof appData !== 'undefined' && appData.settings && 'motion' in appData.settings) delete appData.settings.motion; } catch (e) {}
        const start = () => { applyRootClass(); watchModals(); watchMagnets(); watchNavActive(); };
        if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
    }
    init();

    /* Für andere Module: gemeinsame Federn und Kurven */
    const S = { base: SPRING, soft: SPRING_SOFT, snap: SPRING_POP };
    return { run, flipChildren, charts, level, applyRootClass, toastOut, lift, glide, layoutTop, S, EASE_OUT, EASE_IN, engine: () => getM() ? 'motion' : 'waapi' };
})();
