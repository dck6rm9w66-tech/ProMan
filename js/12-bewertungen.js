/* ProMan · Bewertungen */

function getAvgRating(rating) {
    if(!rating) return 0; const vals = Object.values(rating).filter(v => v !== null && v !== undefined && v >= 0);
    if(vals.length === 0) return 0; return (vals.reduce((a,b)=>a+b,0) / vals.length).toFixed(1);
}

/* ============================================================
   REITER „BEWERTUNG" (Aufgaben- und Stack-Dialog)
   Gleiche Bedienung wie beim Abschluss: Gesamteindruck mit einem Tipp, Kategorien optional,
   dazu ein optionaler Kommentar. Oben die Zusammenfassung (Ø, Balken je Kategorie),
   darunter der Verlauf mit Kommentaren. Gespeichert wird mit „Speichern" im Dialog.
   ============================================================ */
let currentModalComment = '';
function rtLabels() { return { comm: t('rate_comm'), time: t('rate_time'), qual: t('rate_qual'), team: t('rate_team'), crea: t('rate_crea'), satis: t('rate_satis') }; }
/* Sterne als Anzeige mit Bruchteilen (z. B. 4,3) */
function rtStaticStars(val, cls = '') {
    const pct = Math.max(0, Math.min(100, (parseFloat(val) || 0) / 5 * 100));
    const row = '<i class="fas fa-star"></i>'.repeat(5);
    return `<span class="rt-sstars ${cls}" aria-label="${val} / 5"><span class="rt-sstars-bg">${row}</span><span class="rt-sstars-fg" style="width:${pct}%">${row}</span></span>`;
}
/* Sterne-Bewertung abgeschlossener Aufgaben/Stacks für Kacheln, Listen & Co.
   Bewertet: Sterne + Ø-Wert; unbewertet: dezenter „Bewerten"-Chip. Klick öffnet die Bewertung.
   mini = nur Stern + Wert (für enge Zeilen, z. B. Aufgaben innerhalb eines Stacks). */
function doneRatingHtml(type, ent, mini = false) {
    if (!ent || !acCan('ratings')) return '';
    const done = type === 'task' ? isTaskDone(ent) : ent.status === 'completed';
    if (!done) return '';
    const avg = parseFloat(getAvgRating(ent.rating)) || 0;
    const n = (ent.ratingHistory || []).length;
    const click = `event.stopPropagation(); openRatingModal('${type}','${ent.id}')`;
    if (avg > 0) {
        const tip = _tf('rate_chip_title', { v: rtFmt(avg), n: n || 1 });
        const inner = mini ? `<i class="fas fa-star"></i><span class="wk-rate-val">${rtFmt(avg)}</span>`
                           : `${rtStaticStars(avg, 'rt-sstars-sm')}<span class="wk-rate-val">${rtFmt(avg)}</span>`;
        return `<button type="button" class="secondary wk-rate-chip${mini ? ' mini' : ''}" onclick="${click}" ondragstart="event.preventDefault()" title="${tip}" aria-label="${tip}">${inner}</button>`;
    }
    const tip = _t('rate_chip_rate');
    return `<button type="button" class="secondary wk-rate-chip is-empty${mini ? ' mini' : ''}" onclick="${click}" title="${tip}" aria-label="${tip}"><i class="far fa-star"></i>${mini ? '' : `<span>${tip}</span>`}</button>`;
}
function rtFmt(v) { const n = parseFloat(v) || 0; try { return n.toLocaleString(ttLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }); } catch (e) { return n.toFixed(1); } }
function rtEntityFor(containerId) {
    const taskId = document.getElementById('taskId') ? document.getElementById('taskId').value : null;
    const stackId = document.getElementById('s_id') ? document.getElementById('s_id').value : null;
    if (containerId.startsWith('t_') && taskId) return appData.tasks.find(x => x.id === taskId) || null;
    if (containerId.startsWith('s_') && stackId) return appData.projectStacks.find(x => x.id === stackId) || null;
    return null;
}

function renderInteractiveRating(containerId, entityRating) {
    const container = document.getElementById(containerId);
    if(!container) return;
    currentModalRating = { comm: null, time: null, qual: null, team: null, crea: null, satis: null };
    currentModalComment = '';
    modalRatingChanged = false;
    const labels = rtLabels();

    const existingContainer = document.getElementById(containerId + '_existing');
    if (existingContainer) {
        const entity = rtEntityFor(containerId);
        let html = '';
        if (entity && entity.ratingCount > 0 && entity.rating) {
            const avg = getAvgRating(entity.rating);
            const bars = RATE_CATS.map(c => {
                const v = entity.rating[c];
                if (v === undefined || v === null) return '';
                return `<div class="rt-bar-row"><span class="rt-bar-lbl">${labels[c]}</span><span class="rt-bar"><span style="width:${Math.max(0, Math.min(100, v / 5 * 100))}%"></span></span><b class="rt-bar-val">${rtFmt(v)}</b></div>`;
            }).join('');
            html += `<div class="rt-summary">
                <div class="rt-score">
                    <div class="rt-avg">${rtFmt(avg)}</div>
                    ${rtStaticStars(avg, 'rt-sstars-md')}
                    <div class="rt-count">${_t('rating_based_on')} ${entity.ratingCount} ${entity.ratingCount > 1 ? _t('rating_many') : _t('rating_one')}</div>
                </div>
                <div class="rt-bars">${bars}</div>
            </div>`;
            if (entity.ratingHistory && entity.ratingHistory.length) {
                html += `<div class="rt-sec-h"><i class="fas fa-clock-rotate-left"></i> ${String(_t('rating_history')).replace(/:\s*$/, '')}</div><div class="rt-hist">`;
                entity.ratingHistory.slice().sort((x, y) => y.date - x.date).forEach(rh => {
                    const dateStr = new Date(rh.date).toLocaleString(ttLocale(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
                    const a1 = getAvgRating(rh.values);
                    const chips = RATE_CATS.filter(c => rh.values && rh.values[c] > 0).map(c => `<span class="rt-chip" title="${labels[c]}">${labels[c].split(/\s|&/)[0]} <b>${rh.values[c]}</b></span>`).join('');
                    html += `<div class="rt-h-item">
                        <div class="rt-h-top">
                            ${rtStaticStars(a1, 'rt-sstars-sm')}<b class="rt-h-avg">${rtFmt(a1)}</b>
                            <span class="rt-h-date">${dateStr}</span>
                            <button type="button" class="secondary icon-btn rt-h-del" onclick="deleteRating('${entity.id}', '${rh.id}', '${containerId}')" title="${_t('rating_delete_one')}" aria-label="${_t('rating_delete_one')}"><i class="fas fa-trash"></i></button>
                        </div>
                        ${rh.comment ? `<div class="rt-h-comment"><i class="fas fa-quote-left"></i> ${escapeHtml(rh.comment)}</div>` : ''}
                        ${chips ? `<div class="rt-h-chips">${chips}</div>` : ''}
                    </div>`;
                });
                html += `</div>`;
            }
        }
        existingContainer.innerHTML = html;
    }

    container.innerHTML = `<div class="rt-new">
        <div class="rt-sec-h"><i class="fas fa-plus"></i> ${String(_t('rating_new')).replace(/:\s*$/, '')}</div>
        <div class="rate-overall">
            <div class="rate-stars rate-stars-lg" id="${containerId}_ov" role="radiogroup"></div>
            <div class="rate-word" id="${containerId}_word"></div>
        </div>
        <button type="button" class="secondary rate-more" id="${containerId}_more" onclick="mrToggleDetails('${containerId}')" aria-expanded="false">
            <span>${_t('rate_details_toggle')}</span> <i class="fas fa-chevron-down"></i>
        </button>
        <div class="rate-details" id="${containerId}_det" hidden>
            ${RATE_CATS.map(c => `<div class="rate-row"><label>${labels[c]}</label><div class="rate-stars" id="${containerId}_st_${c}" role="radiogroup"></div></div>`).join('')}
        </div>
        <label class="rt-cmt-lbl" for="${containerId}_cmt">${_t('rate_comment')} <span>${_t('rate_optional')}</span></label>
        <textarea id="${containerId}_cmt" class="rt-cmt" rows="3" maxlength="1000" placeholder="${_t('rate_comment_ph')}" oninput="currentModalComment=this.value"></textarea>
        <div class="rt-hint" id="${containerId}_hint">${_t('rate_tab_hint')}</div>
    </div>`;
    mrDraw(containerId);
}
function mrStarsHtml(cid, key, val, big) {
    let h = '';
    for (let i = 1; i <= 5; i++) h += `<button type="button" class="secondary rate-star${val >= i ? ' on' : ''}" role="radio" aria-checked="${val === i}" aria-label="${i} / 5 – ${_t('rate_w' + i)}" title="${_t('rate_w' + i)}" onclick="${big ? `mrSetOverall('${cid}', ${i})` : `setModalRating('${cid}', '${key}', ${i})`}"><i class="fas fa-star"></i></button>`;
    if (!big) h += `<button type="button" class="secondary rate-clear${val > 0 ? '' : ' off'}" onclick="setModalRating('${cid}', '${key}', null)" title="${_t('rate_clear')}" aria-label="${_t('rate_clear')}"><i class="fas fa-xmark"></i></button>`;
    return h;
}
function mrOverall() {
    const v = RATE_CATS.map(c => currentModalRating[c]).filter(x => x !== null && x !== undefined && x > 0);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0;
}
function mrDraw(cid) {
    const ov = mrOverall();
    const o = document.getElementById(cid + '_ov'); if (o) o.innerHTML = mrStarsHtml(cid, '', ov, true);
    const w = document.getElementById(cid + '_word'); if (w) { w.textContent = ov ? _t('rate_w' + ov) : _t('rate_tap_hint'); w.classList.toggle('muted', !ov); }
    RATE_CATS.forEach(c => { const el = document.getElementById(`${cid}_st_${c}`); if (el) el.innerHTML = mrStarsHtml(cid, c, currentModalRating[c] || 0, false); });
    const hint = document.getElementById(cid + '_hint'); if (hint) hint.classList.toggle('on', ov > 0);
    if (hint) hint.textContent = ov > 0 ? _t('rate_tab_pending') : _t('rate_tab_hint');
}
function mrSetOverall(cid, val) { RATE_CATS.forEach(c => { currentModalRating[c] = val; }); modalRatingChanged = true; mrDraw(cid); }
function mrToggleDetails(cid) {
    const det = document.getElementById(cid + '_det'), mb = document.getElementById(cid + '_more'); if (!det) return;
    det.hidden = !det.hidden; if (mb) mb.setAttribute('aria-expanded', String(!det.hidden));
}
function setModalRating(containerId, cat, val) {
    currentModalRating[cat] = (val === null || val === undefined) ? null : val;
    modalRatingChanged = RATE_CATS.some(c => currentModalRating[c] > 0);
    mrDraw(containerId);
}

function recalculateEntityRating(entity) {
    if(!entity.ratingHistory || entity.ratingHistory.length === 0) {
        entity.rating = {}; entity.ratingCount = 0; return;
    }
    let sums = { comm:0, time:0, qual:0, team:0, crea:0, satis:0 };
    let counts = { comm:0, time:0, qual:0, team:0, crea:0, satis:0 };

    entity.ratingHistory.forEach(rh => {
        for(let k in rh.values) {
            if(rh.values[k] !== null && rh.values[k] !== undefined && rh.values[k] >= 0) {
                sums[k] += rh.values[k]; counts[k]++;
            }
        }
    });

    let newAvg = {};
    for(let k in sums) { if(counts[k] > 0) newAvg[k] = parseFloat((sums[k] / counts[k]).toFixed(1)); }
    entity.rating = newAvg; entity.ratingCount = entity.ratingHistory.length;
}

let _rtLastDeleted = null;
function deleteRating(entityId, ratingId, containerId) {
    let entity = appData.tasks.find(t => t.id === entityId) || appData.projectStacks.find(s => s.id === entityId);
    if(!entity || !entity.ratingHistory) return;
    const idx = entity.ratingHistory.findIndex(rh => rh.id === ratingId); if (idx < 0) return;
    const removed = entity.ratingHistory.splice(idx, 1)[0];
    _rtLastDeleted = { entityId, containerId, entry: removed };
    recalculateEntityRating(entity); saveToLocal(true);
    renderInteractiveRating(containerId, entity.rating); renderView();
    _rawToast(`${escapeHtml(_t('rating_deleted'))} <button type="button" class="secondary toast-undo" onclick="undoDeleteRating(this)">${_t('undo')}</button>`, 'success');
}
function undoDeleteRating(btn) {
    const d = _rtLastDeleted; if (!d) return;
    const entity = appData.tasks.find(t => t.id === d.entityId) || appData.projectStacks.find(s => s.id === d.entityId); if (!entity) return;
    if (!entity.ratingHistory) entity.ratingHistory = [];
    entity.ratingHistory.push(d.entry); _rtLastDeleted = null;
    recalculateEntityRating(entity); saveToLocal(true);
    if (document.getElementById(d.containerId)) renderInteractiveRating(d.containerId, entity.rating);
    renderView();
    const tst = btn && btn.closest('.toast'); if (tst) tst.remove();
}

function addRatingToEntity(entity, newRatingsObj, comment = '') {
    if(!entity.ratingHistory) entity.ratingHistory = [];
    const cats = ['comm', 'time', 'qual', 'team', 'crea', 'satis']; let hasValues = false;
    cats.forEach(c => { if(newRatingsObj[c] !== null && newRatingsObj[c] !== undefined && newRatingsObj[c] > 0) hasValues = true; });
    if(!hasValues) return;
    const entry = { id: generateId(), date: Date.now(), values: { ...newRatingsObj } };
    const cm = String(comment || '').trim(); if (cm) entry.comment = cm.slice(0, 1000);
    entity.ratingHistory.push(entry);
    recalculateEntityRating(entity);
}
/* Bewertung beim Abschluss (Aufgaben + Stacks), in allen Ansicht-Modi.
   Ein Tipp auf den Gesamteindruck setzt alle Kategorien; „Einzeln bewerten" klappt sie auf. */
const RATE_CATS = ['comm', 'time', 'qual', 'team', 'crea', 'satis'];
function openRatingModal(type, id) {
    if (!acCan('ratings')) return;
    const ent = type === 'task' ? (appData.tasks || []).find(x => x.id === id) : (appData.projectStacks || []).find(x => x.id === id);
    if (!ent) return;
    const m = document.getElementById('ratingModal'); if (!m) return;
    currentRatingEntity = { type, id }; currentRatings = { comm: null, time: null, qual: null, team: null, crea: null, satis: null };
    const nm = document.getElementById('rate_entity_name'); if (nm) nm.textContent = type === 'task' ? (ent.projectName || _t('unnamed')) : (ent.name || _t('unnamed'));
    const kd = document.getElementById('rate_entity_kind'); if (kd) kd.textContent = type === 'task' ? _t('rate_kind_task') : _t('rate_kind_stack');
    const det = document.getElementById('rate_details'); if (det) det.hidden = true;
    const mb = document.getElementById('rate_more_btn'); if (mb) mb.setAttribute('aria-expanded', 'false');
    const cmt = document.getElementById('rate_comment'); if (cmt) cmt.value = '';
    m.classList.add('active'); drawCompletionStars();
    setTimeout(() => { const f = m.querySelector('#stars_overall .rate-star'); if (f) try { f.focus({ preventScroll: true }); } catch (e) {} }, 60);
}
function toggleRateDetails() {
    const det = document.getElementById('rate_details'), mb = document.getElementById('rate_more_btn'); if (!det) return;
    det.hidden = !det.hidden; if (mb) mb.setAttribute('aria-expanded', String(!det.hidden));
}
function rateOverallValue() {
    const v = RATE_CATS.map(c => currentRatings[c]).filter(x => x !== null && x !== undefined && x > 0);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0;
}
function setOverallRating(val) { RATE_CATS.forEach(c => { currentRatings[c] = val; }); drawCompletionStars(); }
function rateStarsHtml(key, val, onPick, big) {
    let h = '';
    for (let i = 1; i <= 5; i++) h += `<button type="button" class="secondary rate-star${val >= i ? ' on' : ''}" role="radio" aria-checked="${val === i}" aria-label="${i} / 5 – ${_t('rate_w' + i)}" title="${_t('rate_w' + i)}" onclick="${onPick}(${key ? `'${key}', ` : ''}${i})"><i class="fas fa-star"></i></button>`;
    if (!big) h += `<button type="button" class="secondary rate-clear${val > 0 ? '' : ' off'}" onclick="${onPick}('${key}', null)" title="${_t('rate_clear')}" aria-label="${_t('rate_clear')}"><i class="fas fa-xmark"></i></button>`;
    return h;
}
function closeRatingModal() { document.getElementById('ratingModal').classList.remove('active'); currentRatingEntity = null; renderView(); }
function setStar(cat, val) { currentRatings[cat] = (val === null || val === undefined) ? null : val; drawCompletionStars(); }

function drawCompletionStars() {
    const ov = rateOverallValue();
    const oEl = document.getElementById('stars_overall');
    if (oEl) oEl.innerHTML = rateStarsHtml('', ov, 'setOverallRating', true);
    const w = document.getElementById('rate_word_overall');
    if (w) { w.textContent = ov ? _t('rate_w' + ov) : _t('rate_tap_hint'); w.classList.toggle('muted', !ov); }
    RATE_CATS.forEach(c => { const el = document.getElementById(`stars_${c}`); if (el) el.innerHTML = rateStarsHtml(c, currentRatings[c] || 0, 'setStar', false); });
    const sb = document.getElementById('rate_save_btn'); if (sb) sb.disabled = !RATE_CATS.some(c => currentRatings[c] > 0);
}
function saveRating() {
    if(!currentRatingEntity) return; const { type, id } = currentRatingEntity; let entity = type === 'task' ? appData.tasks.find(t => t.id === id) : appData.projectStacks.find(s => s.id === id);
    if(entity) { const _c = document.getElementById('rate_comment'); addRatingToEntity(entity, currentRatings, _c ? _c.value : ''); saveToLocal(); showToast(_t('rate_saved_toast')); }
    closeRatingModal();
}
