/* ProMan · Rich-Text-Editor */

function handleRTEBlur(el) { }

/* Erkennt eine gelbe Markierung unabhaengig von der Schreibweise des Browsers. */
function rteIsHighlightColor(v) {
    if (!v) return false;
    const c = String(v).replace(/\s+/g, '').toLowerCase();
    return c === 'yellow' || c === '#ffff00' || c === '#ff0' || c.startsWith('rgb(255,255,0') || c.startsWith('rgba(255,255,0');
}
function rteHasHighlight(el) {
    if (!el || el.nodeType !== 1) return false;
    return rteIsHighlightColor(el.style && el.style.backgroundColor) ||
           rteIsHighlightColor(el.getAttribute && el.getAttribute('bgcolor'));
}
/* Liegt das Element vollstaendig innerhalb der Auswahl? */
function rteIsFullySelected(el, range) {
    try {
        const r = document.createRange();
        r.selectNodeContents(el);
        return range.compareBoundaryPoints(Range.START_TO_START, r) <= 0 &&
               range.compareBoundaryPoints(Range.END_TO_END, r) >= 0;
    } catch (e) { return false; }
}

/*
 * Markierung an/aus.
 * queryCommandValue('backColor') liefert nur die Farbe am Anfang der Auswahl – bei einem
 * komplett markierten Absatz beginnt die Auswahl beim Block-Element ohne Hintergrund.
 * Deshalb wird der Inhalt der Auswahl im DOM geprueft. Entfernt wird primaer ueber
 * execCommand (das beherrscht Teil-Auswahlen sauber); zusaetzlich werden nur solche
 * Elemente bereinigt, die VOLLSTAENDIG in der Auswahl liegen.
 */
function toggleRTEHighlight() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    if (range.collapsed) return;   /* ohne Auswahl nichts faerben */

    const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentNode;
    /* Achtung: isContentEditable wird vererbt und waere auch fuer innere <span> true.
       Deshalb gezielt ueber das Attribut suchen. */
    const editor = startEl && startEl.closest ? startEl.closest('[contenteditable="true"],[contenteditable=""]') : null;

    let highlighted = false;
    const toClear = [];

    /* 1) Vorfahren innerhalb des Editors (deckt "ganzer Absatz markiert" ab) */
    let n = startEl;
    while (n && n.nodeType === 1 && n !== document.body) {
        if (rteHasHighlight(n)) { highlighted = true; if (rteIsFullySelected(n, range)) toClear.push(n); }
        if (editor && n === editor) break;
        n = n.parentNode;
    }

    /* 2) Elemente innerhalb der Auswahl */
    const scope = editor || document.body;
    if (scope.querySelectorAll) {
        scope.querySelectorAll('*').forEach(el => {
            if (!rteHasHighlight(el)) return;
            let hit = false;
            try { hit = range.intersectsNode ? range.intersectsNode(el) : false; } catch (e) { hit = false; }
            if (!hit) return;
            highlighted = true;
            if (rteIsFullySelected(el, range)) toClear.push(el);
        });
    }

    /* Ohne styleWithCSS faerben Browser bei backColor ganze Block-Elemente ein
       (bgcolor-Attribut am <p>/<div>) – dadurch wurden mehrere Absaetze markiert
       statt nur der Auswahl. Mit styleWithCSS entsteht ein <span> um die Auswahl. */
    let prevStyleWithCSS = null;
    try { prevStyleWithCSS = document.queryCommandState('styleWithCSS'); } catch (e) {}
    try { document.execCommand('styleWithCSS', false, true); } catch (e) {}

    if (highlighted) {
        document.execCommand('backColor', false, 'transparent');
        /* Von frueheren Markierungen koennen ganze Bloecke eingefaerbt sein
           (bgcolor bzw. background am <p>/<div>) – die hier mit aufraeumen. */
        const blockScope = editor || document.body;
        if (blockScope.querySelectorAll) {
            blockScope.querySelectorAll('p,div,li,td,th,h1,h2,h3,h4,h5,h6').forEach(el => {
                if (!rteHasHighlight(el)) return;
                let hit = false;
                try { hit = range.intersectsNode ? range.intersectsNode(el) : false; } catch (e) { hit = false; }
                if (!hit) return;
                if (el.style) el.style.backgroundColor = '';
                if (el.getAttribute && el.getAttribute('bgcolor')) el.removeAttribute('bgcolor');
            });
        }
        toClear.forEach(el => {
            if (!el || !el.parentNode) return;
            if (el.style) el.style.backgroundColor = '';
            if (el.getAttribute && el.getAttribute('bgcolor')) el.removeAttribute('bgcolor');
            const styleAttr = el.getAttribute ? (el.getAttribute('style') || '').trim() : 'x';
            if (el.tagName === 'SPAN' && !el.getAttribute('class') && styleAttr === '') {
                const parent = el.parentNode;
                while (el.firstChild) parent.insertBefore(el.firstChild, el);
                parent.removeChild(el);
            }
        });
    } else {
        document.execCommand('backColor', false, 'yellow');
    }

    if (prevStyleWithCSS !== null) { try { document.execCommand('styleWithCSS', false, prevStyleWithCSS); } catch (e) {} }
}

function rtfTableAction(action) {
    const sel = window.getSelection(); if (!sel.rangeCount) return;
    if (action === 'create') {
        const rows = prompt(_t('rte_rows_prompt'), "3"); if (!rows || isNaN(rows)) return;
        const cols = prompt(_t('rte_cols_prompt'), "3"); if (!cols || isNaN(cols)) return;
        let tableHtml = '<table style="width:100%; border-collapse:collapse; margin-bottom:10px;">';
        for (let r = 0; r < parseInt(rows); r++) {
            tableHtml += '<tr>';
            for (let c = 0; c < parseInt(cols); c++) {
                if (r === 0) tableHtml += '<th style="border:1px solid var(--border-color); padding:5px; background:rgba(0,0,0,0.05);">' + _t('rte_header_cell') + '</th>';
                else tableHtml += '<td style="border:1px solid var(--border-color); padding:5px;">' + _t('rte_cell') + '</td>';
            }
            tableHtml += '</tr>';
        }
        tableHtml += '</table><p><br></p>'; document.execCommand('insertHTML', false, tableHtml); return;
    }

    let node = sel.anchorNode; let td = null; let tr = null; let table = null;
    while (node && node.nodeType === 1 || node && node.nodeType === 3) {
        if (node.nodeType === 1) {
            if (node.tagName === 'TD' || node.tagName === 'TH') td = node;
            if (node.tagName === 'TR') tr = node;
            if (node.tagName === 'TABLE') { table = node; break; }
        }
        node = node.parentNode;
    }

    if (!table || !tr || !td) { showToast(t('toast_error'), "error"); return; }
    const cellIndex = td.cellIndex; const rowIndex = tr.rowIndex;

    if (action === 'addRowAbove') {
        const newRow = table.insertRow(rowIndex);
        for (let i = 0; i < tr.cells.length; i++) { let newCell = newRow.insertCell(i); newCell.innerHTML = 'Zelle'; newCell.style.cssText = 'border:1px solid var(--border-color); padding:5px;'; }
    } else if (action === 'addRowBelow') {
        const newRow = table.insertRow(rowIndex + 1);
        for (let i = 0; i < tr.cells.length; i++) { let newCell = newRow.insertCell(i); newCell.innerHTML = 'Zelle'; newCell.style.cssText = 'border:1px solid var(--border-color); padding:5px;'; }
    } else if (action === 'delRow') {
        table.deleteRow(rowIndex); if (table.rows.length === 0) table.remove();
    } else if (action === 'addColLeft') {
        for (let i = 0; i < table.rows.length; i++) { let newCell = table.rows[i].insertCell(cellIndex); newCell.innerHTML = 'Zelle'; newCell.style.cssText = 'border:1px solid var(--border-color); padding:5px;'; }
    } else if (action === 'addColRight') {
        for (let i = 0; i < table.rows.length; i++) { let newCell = table.rows[i].insertCell(cellIndex + 1); newCell.innerHTML = 'Zelle'; newCell.style.cssText = 'border:1px solid var(--border-color); padding:5px;'; }
    } else if (action === 'delCol') {
        for (let i = 0; i < table.rows.length; i++) { table.rows[i].deleteCell(cellIndex); }
        if (table.rows[0].cells.length === 0) table.remove();
    } else if (action === 'toggleHeader') {
        const firstRow = table.rows[0]; const isHeader = firstRow.cells[0].tagName === 'TH';
        for (let i = 0; i < firstRow.cells.length; i++) {
            const newCell = document.createElement(isHeader ? 'td' : 'th');
            newCell.innerHTML = firstRow.cells[i].innerHTML; newCell.style.cssText = firstRow.cells[i].style.cssText;
            if(!isHeader) newCell.style.background = 'rgba(0,0,0,0.05)'; else newCell.style.background = 'transparent';
            firstRow.replaceChild(newCell, firstRow.cells[i]);
        }
    }
}
