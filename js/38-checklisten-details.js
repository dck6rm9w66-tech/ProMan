/* ProMan · Checklisten: ruhige Zeilen, Details als Seitenfeld (Desktop) bzw. Blatt von unten (Mobil) */
Object.assign(i18n.de, { cl_details: 'Details', cl_quick_cp: 'Neuer Punkt, Enter fügt hinzu', cl_quick_ms: 'Neuer Meilenstein, Enter fügt hinzu', cl_done_section: 'Erledigt', cl_progress: '{d} von {n} erledigt', cl_nodate: 'Ohne Datum', cl_overdue: 'Überfällig', cl_f_who: 'Zuständig', cl_f_date: 'Start' });
Object.assign(i18n.en, { cl_details: 'Details', cl_quick_cp: 'New item, press Enter to add', cl_quick_ms: 'New milestone, press Enter to add', cl_done_section: 'Done', cl_progress: '{d} of {n} done', cl_nodate: 'No date', cl_overdue: 'Overdue', cl_f_who: 'Assignee', cl_f_date: 'Start' });
Object.assign(i18n.fr, { cl_details: 'Détails', cl_quick_cp: 'Nouveau point, Entrée pour ajouter', cl_quick_ms: 'Nouveau jalon, Entrée pour ajouter', cl_done_section: 'Terminé', cl_progress: '{d} sur {n} terminés', cl_nodate: 'Sans date', cl_overdue: 'En retard', cl_f_who: 'Responsable', cl_f_date: 'Début' });

var clOpenId = null;              /* offener Punkt, übersteht das Neuzeichnen */
var clOpenDone = new Set();       /* aufgeklappte „Erledigt"-Abschnitte */

function clProgressHtml(all) {
    const n = all.length, d = all.filter(c => c.done).length;
    return `<div class="cl-progress"><span>${_tf('cl_progress', { d, n })}</span><div><i style="width:${n ? Math.round(d / n * 100) : 0}%"></i></div></div>`;
}

(function () {
    function meta(row) {
        const el = row.querySelector('.cl-meta'); if (!el) return;
        const d = row.querySelector('.cl-start-date')?.value || '', h = row.querySelector('.cl-dur-hours')?.value || '';
        const now = new Date(), today = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        const late = d && d < today && !row.querySelector('.cl-done').checked;
        const date = !d ? _t('cl_nodate') : d === today ? _t('today') : d.split('-').reverse().join('.');
        const text = (late ? _t('cl_overdue') + ' · ' : '') + date + (+h ? ' · ' + h + ' ' + _t('u_h') : '');
        if (el.textContent !== text) el.textContent = text;
        el.classList.toggle('late', !!late);
        row.classList.toggle('is-done', row.querySelector('.cl-done').checked);
    }
    function setOpen(row) {
        clOpenId = row && row.dataset.parentId ? row.dataset.id : null;
        document.querySelectorAll('.checklist-item.show-details').forEach(r => { if (r !== row) r.classList.remove('show-details'); });
        if (row) row.classList.add('show-details');
    }
    function decorate(row) {
        if (row.dataset.clReady || row.classList.contains('cl-drag-ghost')) return;
        const title = row.querySelector('.cl-title'), controls = row.querySelector('.cl-controls');
        if (!title || !controls) return;
        row.dataset.clReady = '1';
        const column = title.parentNode.parentNode;
        const m = document.createElement('button'); m.type = 'button'; m.className = 'cl-meta secondary icon-btn'; column.appendChild(m);
        const info = row.querySelector('.cl-info-btn');
        info.removeAttribute('onclick');
        const toggle = e => { e.preventDefault(); e.stopPropagation(); setOpen(row.classList.contains('show-details') ? null : row); };
        info.addEventListener('click', toggle); m.addEventListener('click', toggle);
        const head = document.createElement('div'); head.className = 'cl-panel-head';
        head.innerHTML = `<strong>${_t('cl_details')}</strong><button type="button" class="secondary icon-btn cl-panel-close" aria-label="${_t('close')}"><i class="fas fa-xmark"></i></button>`;
        head.querySelector('button').addEventListener('click', e => { e.preventDefault(); setOpen(null); });
        controls.prepend(head);
        [['.cl-assignee-pick, select.cl-assignee', 'cl_f_who'], ['.cl-startspan', 'cl_f_date']].forEach(([sel, key]) => {
            const f = controls.querySelector(sel); if (!f) return;
            const l = document.createElement('span'); l.className = 'cl-flabel'; l.textContent = _t(key); f.before(l);
        });
        row.addEventListener('input', () => meta(row)); row.addEventListener('change', () => meta(row));
        meta(row);
        /* nur die Ansicht stellt den offenen Punkt wieder her, nie ein frisch geöffneter Dialog */
        if (row.dataset.id === clOpenId && row.dataset.parentId) row.classList.add('show-details');
        row.querySelector('.cl-delete-btn')?.addEventListener('click', () => { clOpenId = null; }, true);
    }
    const scan = () => document.querySelectorAll('.checklist-item:not([data-cl-ready])').forEach(decorate);
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
    scan();

    /* Dialog öffnen/schliessen: kein Detailfeld dahinter offen lassen */
    document.querySelectorAll('.modal, #taskModal, #stackModal').forEach(m =>
        new MutationObserver(() => setOpen(null)).observe(m, { attributes: true, attributeFilter: ['class'] }));
    if (typeof window.switchView === 'function') {
        const go = window.switchView;
        window.switchView = function () { setOpen(null); return go.apply(this, arguments); };
    }
    document.addEventListener('keydown', e => {
        const add = e.target.closest && e.target.closest('.cl-quickadd');
        if (add && e.key === 'Enter' && !e.isComposing && add.value.trim()) {
            const { parentType, parentId } = add.dataset;
            addGlobalCl(parentType, parentId, add.value.trim());
            document.querySelector(`.cl-quickadd[data-parent-id="${parentId}"]`)?.focus();
            return;
        }
        if (e.key === 'Escape' && document.querySelector('.checklist-item.show-details')) { e.stopImmediatePropagation(); e.preventDefault(); setOpen(null); }
    }, true);
    document.addEventListener('toggle', e => {
        const b = e.target; if (!b.classList || !b.classList.contains('cl-done-box')) return;
        b.open ? clOpenDone.add(b.dataset.key) : clOpenDone.delete(b.dataset.key);
    }, true);
})();

function clDoneToast(type, parentId, itemId) {
    _rawToast(`${escapeHtml(_t('checked_off'))} <button type="button" class="secondary toast-undo">${_t('undo')}</button>`, 'success');
    const btn = Array.from(document.querySelectorAll('.toast-undo')).pop(); if (!btn) return;
    btn.onclick = () => {
        const p = (type === 'stack' ? appData.projectStacks : appData.tasks).find(x => x.id === parentId);
        const i = p ? p.checklist.findIndex(c => c.id === itemId) : -1;
        if (i >= 0) updateGlobalCl(type, parentId, i, 'done', false);
        btn.closest('.toast')?.remove();
    };
}

function clRemoveFromModal(el) {
    const row = el.closest('.checklist-item'), box = row.parentNode, next = row.nextSibling;
    const name = row.querySelector('.cl-title').value || _t('unnamed');
    row.classList.remove('show-details'); clOpenId = null; row.remove(); clSumDuration();
    _rawToast(`${escapeHtml(_tf('cl_deleted_named', { n: name }))} <button type="button" class="secondary toast-undo">${_t('undo')}</button>`, 'success');
    const btn = Array.from(document.querySelectorAll('.toast-undo')).pop(); if (!btn) return;
    btn.onclick = () => {
        /* nur zurücklegen, solange derselbe Dialog noch offen ist */
        if (box.isConnected && box.offsetParent !== null) { box.insertBefore(row, next && next.parentNode === box ? next : null); clSumDuration(); }
        btn.closest('.toast')?.remove();
    };
}
