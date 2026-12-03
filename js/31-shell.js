/* ProMan · Shell: Wegführung über der App (Schiene, Linsen, Tableiste) */

/* ══════════════════════════════════════════════════════════════
   Neue Wegführung als Schicht über der bestehenden App (eigene IIFE)

   Ändert KEINE Zeichenlogik. Die Datei baut nur die Schiene, die
   Tableiste und die Linsenschiene und leitet Klicks an das
   vorhandene switchView() weiter. switchView() und applyTranslations()
   werden dafür umhüllt (Markierung __wk gegen doppeltes Einhängen);
   37-motion.js legt danach eine weitere Hülle für Animationen darum.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── Orte und ihre Linsen ─────────────────────────────────────
     Das Kanban-Board ist der meistgenutzte Ort und liegt deshalb
     direkt nach dem Hub auf oberster Ebene. Liste, Stacks, Kalender
     und Gantt sind weitere Formen derselben Aufgaben und liegen
     als Linsen unter „Arbeit".                                    */
  const PLACES = [
    { k: 'today', label: 'Hub', icon: 'fa-sun', lenses: [
        { v: 'today', l: 'Hub', i: 'fa-sun' }
    ]},
    { k: 'kanban', label: 'Kanban', icon: 'fa-columns', lenses: [
        { v: 'kanban', l: 'Board', i: 'fa-columns' }
    ]},
    { k: 'arbeit', label: 'Arbeit', icon: 'fa-briefcase', lenses: [
        { v: 'stacks',   l: 'Stacks',   i: 'fa-folder' },
        { v: 'list',     l: 'Liste',    i: 'fa-list' },
        { v: 'schedule', l: 'Kalender', i: 'fa-calendar-alt' },
        { v: 'timeline', l: 'Gantt',    i: 'fa-stream' }
    ]},
    { k: 'wissen', label: 'Wissen', icon: 'fa-sticky-note', lenses: [
        { v: 'notes',      l: 'Notizen',     i: 'fa-sticky-note' },
        { v: 'checklists', l: 'Checklisten', i: 'fa-check-square' },
        { v: 'milestones', l: 'Meilensteine',  i: 'fa-flag' }
    ]},
    { k: 'verwaltung', label: 'Verwaltung', icon: 'fa-building', lenses: [
        { v: 'stakeholder',  l: 'Stakeholder',    i: 'fa-users' },
        { v: 'buckets',      l: 'Buckets',        i: 'fa-box-open' },
        { v: 'dependencies', l: 'Abhängigkeiten', i: 'fa-project-diagram' },
        { v: 'workflows',    l: 'Workflows',      i: 'fa-bolt' }
    ]},
    { k: 'zeit', label: 'Zeit', icon: 'fa-stopwatch', lenses: [
        { v: 'time', l: 'Zeitkonto', i: 'fa-clock' }
    ]}
  ];

  /* Katalog aller frei belegbaren Ansichten inkl. Unteransichten (Zeit → Zeiterfassung | Budget).
     id = Schlüssel in appData.settings.customNav[].lenses */
  const LENS_CATALOG = [];
  PLACES.forEach(p => p.lenses.forEach(l => {
    if (l.v === 'time') {
      LENS_CATALOG.push({ id: 'time', v: 'time', sub: 'tracking', i: 'fa-stopwatch', l: 'Zeiterfassung', tk: 'view_time', group: p.k });
      LENS_CATALOG.push({ id: 'time:budgets', v: 'time', sub: 'budgets', i: 'fa-coins', l: 'Budget', tk: 'time_budgets_tab', group: p.k });
    } else LENS_CATALOG.push(Object.assign({ id: l.v, group: p.k }, l));
  }));
  const NAV_ICONS = ['fa-sun', 'fa-columns', 'fa-sticky-note', 'fa-building', 'fa-stopwatch', 'fa-folder', 'fa-sliders-h', 'fa-clock', 'fa-folder-open', 'fa-list', 'fa-calendar-alt', 'fa-stream',
    'fa-check-square', 'fa-flag', 'fa-users', 'fa-box-open', 'fa-project-diagram', 'fa-magic', 'fa-coins', 'fa-star', 'fa-briefcase', 'fa-bolt', 'fa-heart', 'fa-rocket', 'fa-chart-line', 'fa-layer-group'];

  /* Pro: eigene Belegung der Navigationsleiste (links am Desktop, unten am Handy) */
  function customNavActive() {
    try { return (typeof uiMode === 'function' && uiMode() === 'pro') && Array.isArray(appData.settings.customNav) && appData.settings.customNav.length > 0; } catch (e) { return false; }
  }
  function basePlaces() {
    if (!customNavActive()) return PLACES;
    return appData.settings.customNav.map(it => ({
      k: it.k, label: it.label || '', icon: it.icon || 'fa-circle', custom: true,
      lenses: (it.lenses || []).map(id => LENS_CATALOG.find(c => c.id === id)).filter(Boolean).map(c => Object.assign({}, c))
    }));
  }
  /* Ansicht-Modus (Basic/Medium/Pro) + Benutzerrechte: nur erlaubte Linsen, Orte ohne Linse entfallen */
  function modePlaces() {
    return basePlaces().map(p => Object.assign({}, p, { lenses: p.lenses.filter(l =>
                  ((typeof uiViewAllowed !== 'function') || uiViewAllowed(l.v)) &&
                  ((typeof acLensAllowed !== 'function') || acLensAllowed(l))) }))
                 .filter(p => p.lenses.length);
  }
  function curSub(view) { return (view === 'time' && typeof timeSubView !== 'undefined') ? timeSubView : ''; }
  function lensFor(p, view, sub) {
    if (!p) return null;
    return p.lenses.find(l => l.v === view && l.sub && l.sub === sub) || p.lenses.find(l => l.v === view && !l.sub) || p.lenses.find(l => l.v === view) || null;
  }
  function lensId(l) { return l ? (l.id || l.v) : ''; }
  function activateLens(l) {
    if (!l) return;
    if (l.v === 'time' && l.sub && typeof timeSubView !== 'undefined') timeSubView = l.sub;
    switchView(l.v);
  }
  function railItemsHtml() {
    return modePlaces().map(p => `<button class="wk-rail-item" data-wkplace="${p.k}">
          <i class="fas ${p.icon}"></i><small>${placeLabel(p)}</small></button>`).join('');
  }
  function tabItemsHtml() {
    return modePlaces().map(p => `<button class="wk-tab" data-wkplace="${p.k}">
        <span class="wk-tab-ind"></span><i class="fas ${p.icon}"></i><small>${placeLabel(p)}</small></button>`).join('');
  }
  /* Nach einem Moduswechsel: Schiene und Tableiste neu bestücken */
  function rebuildNav() {
    const rail = $('.wk-rail');
    if (rail) {
      rail.querySelectorAll('.wk-rail-item').forEach(b => b.remove());
      const logo = rail.querySelector('.wk-logo');
      if (logo) logo.insertAdjacentHTML('afterend', railItemsHtml());
    }
    const tb = $('.wk-tabbar'); if (tb) tb.innerHTML = tabItemsHtml();
    document.documentElement.classList.toggle('ui-single-place', modePlaces().length < 2);
    sync();
  }

  /* Rückweg: welche Ansicht gehört zu welchem Ort */
  const VIEW2PLACE = {};
  PLACES.forEach(p => p.lenses.forEach(l => { VIEW2PLACE[l.v] = p.k; }));
  VIEW2PLACE.planner = 'arbeit';

  const state = { place: 'today', lastLens: {} };
  PLACES.forEach(p => { state.lastLens[p.k] = p.lenses[0].v; });

  const $ = s => document.querySelector(s);

  /* Beschriftung: eigene Namen aus den Einstellungen haben Vorrang,
     sonst die Übersetzung, sonst der Rückfallwert aus dieser Datei. */
  function lensLabel(l) {
    if (l.tk) { try { const tr = t(l.tk); if (tr && tr !== l.tk) return tr; } catch (e) {} return l.l; }
    try {
      const v = (appData.settings.views || []).find(x => x.id === l.v);
      const def = (typeof defaultViews !== 'undefined') ? defaultViews.find(d => d.id === l.v) : null;
      if (v && def && v.name !== def.name) return v.name;
      const tr = t('view_' + l.v);
      if (tr && tr !== 'view_' + l.v) return tr;
    } catch (e) {}
    return l.l;
  }
  function placeLabel(p) {
    if (p.custom && p.label) return p.label;
    try { const tr = t('wk_place_' + p.k); if (tr && tr !== 'wk_place_' + p.k) return tr; } catch (e) {}
    const def = PLACES.find(x => x.k === p.k);
    return p.label || (def ? def.label : '');
  }

  /* ── Aufbau ─────────────────────────────────────────────────── */
  function build() {
    if ($('.wk-rail')) return;

    /* Schiene links (Tablet, Desktop) */
    const rail = document.createElement('nav');
    rail.className = 'wk-rail';
    rail.setAttribute('aria-label', 'Bereiche');
    rail.innerHTML =
      `<span class="wk-logo" aria-hidden="true">pm</span>` +
      railItemsHtml() +
      `<span class="wk-spacer"></span>
       <button class="wk-rail-new" id="wkRailNew" title="Neu anlegen" aria-label="Neu anlegen"><i class="fas fa-plus"></i></button>
       <button class="wk-rail-export" id="wkRailExport" title="Export & Backup" aria-label="Export & Backup"><i class="fas fa-file-export"></i></button>`;
    document.body.insertBefore(rail, document.body.firstChild);

    /* Linsenschiene unter der Kopfzeile */
    const lensrail = document.createElement('div');
    lensrail.className = 'wk-lensrail';
    lensrail.id = 'wkLensrail';
    lensrail.setAttribute('role', 'tablist');
    lensrail.setAttribute('aria-label', 'Darstellung');
    const container = $('#mainContainer');
    container.parentNode.insertBefore(lensrail, container);

    /* Tableiste unten (Telefon) */
    const tabbar = document.createElement('nav');
    tabbar.className = 'wk-tabbar';
    tabbar.setAttribute('aria-label', 'Bereiche');
    tabbar.innerHTML = tabItemsHtml();
    document.documentElement.classList.toggle('ui-single-place', modePlaces().length < 2);
    document.body.appendChild(tabbar);

    /* Namenskürzel in der Kopfzeile — öffnet die Einstellungen.
       Auf dem Telefon der einzige Weg dorthin, deshalb immer sichtbar. */
    const bar = document.querySelector('.topbar-actions');
    if (bar && !document.getElementById('wkUserChip')) {
      /* Telefon/Tablet: Darkmode, Export & Backup und Profil liegen gebuendelt
         im …-Menue ganz rechts. Auf dem Desktop bleibt das Profil-Kuerzel. */
      if (!document.getElementById('wkMoreChip')) {
        const more = document.createElement('button');
        more.className = 'wk-userchip wk-morechip';
        more.id = 'wkMoreChip';
        more.title = _t('ui_more');
        more.setAttribute('aria-label', _t('ui_more'));
        more.innerHTML = '<i class="fas fa-ellipsis-v"></i>';
        more.onclick = function (e) { e.stopPropagation(); if (typeof openTopMoreMenu === 'function') openTopMoreMenu(); };
        bar.appendChild(more);
      }
      const chip = document.createElement('button');
      chip.className = 'wk-userchip';
      chip.id = 'wkUserChip';
      chip.title = _t('profile_settings'); chip.setAttribute('data-i18n-title', 'profile_settings'); chip.setAttribute('data-i18n-aria', 'profile_settings');
      chip.setAttribute('aria-label', _t('profile_settings'));
      chip.onclick = function () { openSettings(); };
      bar.appendChild(chip);
    }

    /* Aktionsknopf: eine kurze Auswahl zwischen Aufgabe und Stapel */
    const fabMenu = document.createElement('div');
    fabMenu.className = 'wk-fab-menu';
    fabMenu.id = 'wkFabMenu';
    fabMenu.innerHTML =
      `<button class="wk-fab-opt" data-wknew="task"><i class="fas fa-tasks"></i><span>${labelNewTask()}</span></button>
       <button class="wk-fab-opt" data-wknew="stack"><i class="fas fa-folder-plus"></i><span>${labelNewStack()}</span></button>`;
    document.body.appendChild(fabMenu);

    const fabScrim = document.createElement('div');
    fabScrim.className = 'wk-fab-scrim';
    fabScrim.id = 'wkFabScrim';
    document.body.appendChild(fabScrim);

    /* Klicks auf Orte, Linsen und den Aktionsknopf */
    document.addEventListener('click', ev => {
      const b = ev.target.closest('[data-wkplace]');
      if (b) { closeFab(); goPlace(b.dataset.wkplace); return; }
      const l = ev.target.closest('[data-wklens]');
      if (l) { if (l.dataset.wklens === 'time' && l.dataset.wksub && typeof timeSubView !== 'undefined') timeSubView = l.dataset.wksub; switchView(l.dataset.wklens); return; }

      const fab = ev.target.closest('#wkFab, .mobile-fab, #wkRailNew');
      if (fab) {
        ev.preventDefault(); ev.stopPropagation();
        toggleFab(); return;
      }
      const opt = ev.target.closest('[data-wknew]');
      if (opt) {
        closeFab();
        if (opt.dataset.wknew === 'task') openModal(); else openStackModal();
        return;
      }
      if (!ev.target.closest('#wkFabMenu')) closeFab();
    });

    /* Zieh-Rückmeldung: hebt die gezogene Karte sichtbar ab,
       ohne in die vorhandenen Drag-Handler einzugreifen. */
    document.addEventListener('dragstart', ev => {
      const card = ev.target.closest && ev.target.closest('.task-card, .draggable-item');
      if (card) card.classList.add('dragging');
    }, true);
    document.addEventListener('dragend', ev => {
      document.querySelectorAll('.dragging').forEach(el => el.classList.remove('dragging'));
    }, true);

    /* Export-Menü aus der Kopfzeile ans untere Ende der Schiene versetzen */
    const exp = document.getElementById('exportDropdown');
    const railExport = document.getElementById('wkRailExport');
    if (exp && railExport) {
      const menu = exp.querySelector('.dropdown-content');
      if (menu) {
        menu.classList.add('wk-rail-menu');
        document.body.appendChild(menu);           /* aus dem Kopf lösen */
        exp.style.display = 'none';                 /* alten Auslöser verbergen */
        railExport.addEventListener('click', ev => {
          ev.stopPropagation();
          const open = menu.classList.toggle('wk-open');
          if (open) {
            const r = railExport.getBoundingClientRect();
            menu.style.left = (r.right + 8) + 'px';
            menu.style.bottom = (window.innerHeight - r.bottom) + 'px';
            menu.style.top = 'auto'; menu.style.right = 'auto';
          }
        });
        document.addEventListener('click', ev => {
          if (!ev.target.closest('.wk-rail-menu') && !ev.target.closest('#wkRailExport'))
            menu.classList.remove('wk-open');
        });
        /* nach Auswahl schliessen */
        menu.addEventListener('click', () => setTimeout(() => menu.classList.remove('wk-open'), 50));
      }
    }

    window.addEventListener('resize', moveMagnet);
  }

  function goPlace(key) {
    const p = modePlaces().find(x => x.k === key);
    if (!p) return;
    state.place = key;
    const last = state.lastLens[key];
    activateLens(p.lenses.find(l => lensId(l) === last) || p.lenses[0]);
  }
  /* Ort zur aktuellen Ansicht: der aktuelle Ort gewinnt, wenn er die Ansicht enthält
     (dieselbe Ansicht darf in mehreren Menüpunkten liegen) */
  function placeOf(view, sub) {
    const places = modePlaces();
    const cur = places.find(p => p.k === state.place);
    const exact = (p) => p.lenses.some(l => l.v === view && (!l.sub || l.sub === sub));
    if (cur && exact(cur)) return cur.k;
    const hit = places.find(exact) || places.find(p => p.lenses.some(l => l.v === view));
    return hit ? hit.k : (VIEW2PLACE[view] || state.place);
  }

  /* ── Abgleich nach jedem Ansichtswechsel ────────────────────── */
  function sync() {
    let view = (typeof currentView !== 'undefined') ? currentView : 'kanban';
    if (view === 'planner') view = (typeof plannerSubView !== 'undefined' ? plannerSubView : 'schedule');

    const sub = curSub(view);
    const place = placeOf(view, sub);
    state.place = place;

    document.querySelectorAll('[data-wkplace]').forEach(b => {
      const on = b.dataset.wkplace === place;
      on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    });

    const p = modePlaces().find(x => x.k === place);
    const act = lensFor(p, view, sub);
    if (act) state.lastLens[place] = lensId(act);
    /* Liegen Zeiterfassung und Budget als eigene Linsen im Menüpunkt, braucht die Zeit-Ansicht ihre eigenen Reiter nicht */
    document.documentElement.classList.toggle('wk-time-split', !!(p && p.lenses.some(l => l.v === 'time' && l.sub === 'budgets') && p.lenses.some(l => l.v === 'time' && l.sub !== 'budgets')));
    const rail = $('#wkLensrail');
    if (rail && p) {
      /* Eine einzelne Linse braucht keine Schiene */
      if (p.lenses.length < 2) { rail.hidden = true; rail.innerHTML = ''; }
      else {
        rail.hidden = false;
        rail.innerHTML = `<span class="wk-magnet" id="wkMagnet"></span>` + p.lenses.map(l =>
          `<button class="wk-lens" role="tab" data-wklens="${l.v}" data-wksub="${l.sub || ''}" aria-selected="${l === act}">
             <i class="fas ${l.i}"></i>${lensLabel(l)}</button>`).join('');
        requestAnimationFrame(moveMagnet);
      }
    }

    /* Benutzerzeichen in Schiene und Kopfzeile spiegeln */
    const src = $('#active_user_icon');
    const initials = (() => {
      try {
        const u = (appData.users || []).find(u => u.id === appData.settings.currentUserId);
        if (u && u.name) return u.name.trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
      } catch (e) {}
      const txt = src ? (src.textContent || '').trim() : '';
      return txt ? txt.slice(0, 2).toUpperCase() : 'PM';
    })();
    const railU = $('#wkRailUser'); if (railU) railU.textContent = initials;
    const chipU = $('#wkUserChip'); if (chipU) chipU.textContent = initials;
    /* rote Punkte: neu von Workflows betroffene Aufgaben/Stacks */
    try { if (typeof wfUpdateNavBadge === 'function') wfUpdateNavBadge(); } catch (e) {}
  }
  /* Für Hinweis-Punkte: In welchen Menüpunkten liegt eine Ansicht? */
  window.wkPlacesWithView = function (v) { try { return modePlaces().filter(p => p.lenses.some(l => l.v === v)).map(p => p.k); } catch (e) { return []; } };

  function moveMagnet() {
    const rail = $('#wkLensrail'); if (!rail || rail.hidden) return;
    const act = rail.querySelector('[aria-selected="true"]'), mag = $('#wkMagnet');
    if (!act || !mag) return;
    mag.style.width = act.offsetWidth + 'px';
    mag.style.transform = 'translateX(' + (act.offsetLeft - 5) + 'px)';
  }

  /* ── Magnetstreifen einfärben ────────────────────────────────
     Die Karten selbst werden weiterhin von createTaskCard()
     gebaut. Hier wird nur nachträglich die Streifenfarbe nach
     Status gesetzt — kein Eingriff in die Zeichenlogik.       */

  function paintCards() {
    if (typeof appData === 'undefined' || !appData.tasks) return;
    document.querySelectorAll('.task-card[data-id]').forEach(el => {
      const task = appData.tasks.find(x => x.id === el.dataset.id);
      if (!task) return;
      /* Statusfarbe dynamisch aus Einstellungen, mit Fallback auf Defaults */
      let c = 'var(--border-color)';
      if (task.status) {
        const st = appData.statuses.find(s => s.id === task.status);
        if (st && st.color) c = st.color;
        else {
          const defaults = { done:'#1F9463', inProgress:'#0F5FDC' };
          c = defaults[task.status] || 'var(--border-color)';
        }
      } else if (el.classList.contains('is-completed')) c = getStatusColor(appData.statuses.find(s => s.id === 'done'));
      el.style.setProperty('--card-strip', c);
    });
  }

  /* Nach jedem Neuzeichnen der Fläche nachfärben */
  function watch() {
    const c = document.getElementById('mainContainer');
    if (!c || !window.MutationObserver) return;
    let pending = null;
    new MutationObserver(() => {
      clearTimeout(pending);
      pending = setTimeout(paintCards, 30);
    }).observe(c, { childList: true, subtree: true });
  }

  /* Beschriftungen nach einem Sprachwechsel auffrischen */
  function relabel() {
    document.querySelectorAll('[data-wkplace] small').forEach(el => {
      const p = PLACES.find(x => x.k === el.closest('[data-wkplace]').dataset.wkplace);
      if (p) el.textContent = placeLabel(p);
    });
    /* Unterkategorien (Linsen) mitziehen */
    document.querySelectorAll('[data-wklens]').forEach(el => {
      const v = el.dataset.wklens;
      let lens = null;
      PLACES.forEach(p => p.lenses.forEach(l => { if (l.v === v) lens = l; }));
      if (!lens) return;
      const span = el.querySelector('span');
      if (span) span.textContent = lensLabel(lens);
      else {
        const icon = el.querySelector('i');
        el.innerHTML = (icon ? icon.outerHTML : '') + lensLabel(lens);
      }
    });
    /* „Neue Aufgabe“ / „Neuer Stack“ im +-Menü */
    const fabT = document.querySelector('[data-wknew="task"] span');
    if (fabT) fabT.textContent = labelNewTask();
    const fabS = document.querySelector('[data-wknew="stack"] span');
    if (fabS) fabS.textContent = labelNewStack();
    /* Titel der Schienen-Knöpfe */
    const railNew = document.getElementById('wkRailNew');
    if (railNew) { const lbl = t('wk_new_title'); if (lbl && lbl !== 'wk_new_title') { railNew.title = lbl; railNew.setAttribute('aria-label', lbl); } }
    try { if (typeof renderUiQuick === 'function') renderUiQuick(); } catch (e) {}
    sync();
  }

  /* ── switchView umhüllen, ohne es zu ersetzen ───────────────── */
  function hook() {
    if (typeof window.switchView !== 'function' || window.switchView.__wk) return false;
    const inner = window.switchView;
    const wrapped = function () {
      /* Ansicht-Modus: ausgeblendete Ansicht → nächstliegende erlaubte */
      if (arguments.length && typeof uiResolveView === 'function') {
        const target = uiResolveView(arguments[0]);
        if (target !== arguments[0]) { arguments[0] = target; }
      }
      const r = inner.apply(this, arguments);
      try { sync(); } catch (e) { console.warn('[shell] sync', e); }
      return r;
    };
    wrapped.__wk = true;
    window.switchView = wrapped;

    /* Sprachwechsel: applyTranslations() zeichnet die alte Sidebar neu,
       die neue Schiene muss mitziehen. */
    if (typeof window.applyTranslations === 'function' && !window.applyTranslations.__wk) {
      const innerT = window.applyTranslations;
      const wrappedT = function () {
        const r = innerT.apply(this, arguments);
        try { relabel(); } catch (e) { console.warn('[shell] relabel', e); }
        return r;
      };
      wrappedT.__wk = true;
      window.applyTranslations = wrappedT;
    }
    return true;
  }

  function start() {
    if (!document.getElementById('mainContainer')) { setTimeout(start, 60); return; }
    build();
    hook();
    watch();
    /* Heute ist die Startseite */
    try { switchView('today'); } catch (e) {}
    sync();
    paintCards();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 0));
  else setTimeout(start, 0);

  function labelNewTask() { try { const v = t('new_task'); if (v && v !== 'new_task') return v; } catch(e){} return _t('new_task'); }
  function labelNewStack() { try { const v = t('new_stack'); if (v && v !== 'new_stack') return v; } catch(e){} return _t('new_stack'); }

  function toggleFab() {
    const m = document.getElementById('wkFabMenu');
    if (!m) return;
    m.classList.contains('on') ? closeFab() : openFab();
  }
  function openFab() {
    document.getElementById('wkFabMenu').classList.add('on');
    document.getElementById('wkFabScrim').classList.add('on');
    const fab = document.querySelector('#wkFab, .mobile-fab');
    if (fab) fab.classList.add('wk-fab-open');
  }
  function closeFab() {
    const m = document.getElementById('wkFabMenu'); if (m) m.classList.remove('on');
    const sc = document.getElementById('wkFabScrim'); if (sc) sc.classList.remove('on');
    const fab = document.querySelector('#wkFab, .mobile-fab');
    if (fab) fab.classList.remove('wk-fab-open');
  }

  window.Shell = { sync, relabel, paintCards, goPlace, moveMagnet, rebuildNav, modePlaces, PLACES, LENS_CATALOG, NAV_ICONS, lensLabel, placeLabel, customNavActive };
})();
