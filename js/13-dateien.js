/* ProMan · Dateien und Anhänge */

/* ═══════════════════════════════════════════════════════════
   DATEIEN & ANHÄNGE (LOKAL)
   Die eigentlichen Dateiinhalte leben NUR in dieser Sitzung
   (im Arbeitsspeicher). In appData landet ausschliesslich der
   Pfad – daher enthalten Backup/JSON-Export niemals Binärdaten.
   ═══════════════════════════════════════════════════════════ */
const fileBlobCache = new Map();   /* pfad → { file, url } — bewusst NICHT Teil von appData */

function fileCacheKey(f) { return (f && (f.path || f.name)) ? String(f.path || f.name) : ''; }

function cacheFileBlob(key, file) {
    if (!key || !file) return;
    const old = fileBlobCache.get(key);
    if (old && old.url) { try { URL.revokeObjectURL(old.url); } catch (e) {} }
    fileBlobCache.set(key, { file, url: URL.createObjectURL(file) });
}
function getCachedFile(key) { return key ? fileBlobCache.get(key) : null; }
function isFileAvailable(f) { return !!getCachedFile(fileCacheKey(f)); }

function guessFileKind(nameOrPath, mime) {
    const m = (mime || '').toLowerCase();
    const ext = String(nameOrPath || '').split('.').pop().toLowerCase();
    if (m.startsWith('image/') || ['png','jpg','jpeg','gif','webp','bmp','svg','avif'].includes(ext)) return 'image';
    if (m === 'application/pdf' || ext === 'pdf') return 'pdf';
    if (m.startsWith('video/') || ['mp4','webm','ogv','mov'].includes(ext)) return 'video';
    if (m.startsWith('audio/') || ['mp3','wav','ogg','m4a'].includes(ext)) return 'audio';
    if (m.startsWith('text/') || ['txt','md','csv','json','log','xml','html','js','css'].includes(ext)) return 'text';
    return 'other';
}

/* ── In-App-Betrachter ───────────────────────────────────── */
let _fileViewerKey = null;

function openFileViewer(key, displayName, thumb) {
    const modal = document.getElementById('fileViewerModal');
    const titleEl = document.getElementById('fileViewerTitle');
    const body = document.getElementById('fileViewerBody');
    if (!modal || !body) return false;
    const cached = getCachedFile(key);
    /* Inhalt nicht greifbar: nur die gespeicherte Vorschau vergrössern – sonst gar kein Dialog */
    if (!cached && !thumb) return false;
    _fileViewerKey = key;
    titleEl.innerText = displayName || key;
    body.innerHTML = '';
    modal.classList.add('active');
    if (!cached) {
        const ab = document.getElementById('fvAiBtn'); if (ab) ab.hidden = true;
        body.style.display = 'flex';
        body.innerHTML = `<img src="${thumb}" alt="" class="att-big-thumb">`;
        return true;
    }

    body.style.display = 'flex';
    setTimeout(() => { if (typeof aiFileBtnSync === 'function') aiFileBtnSync(); }, 0);
    const kind = guessFileKind(key, cached.file.type);
    if (kind === 'image') {
        body.innerHTML = `<img src="${cached.url}" style="max-width:100%; max-height:100%; object-fit:contain; border-radius:6px;">`;
    } else if (kind === 'pdf') {
        body.style.display = 'block';
        body.innerHTML = `<iframe src="${cached.url}" style="width:100%; height:100%; border:none; background:#fff;"></iframe>`;
    } else if (kind === 'video') {
        body.innerHTML = `<video src="${cached.url}" controls style="max-width:100%; max-height:100%;"></video>`;
    } else if (kind === 'audio') {
        body.innerHTML = `<audio src="${cached.url}" controls style="width:90%;"></audio>`;
    } else if (kind === 'text') {
        cached.file.text().then(txt => {
            body.style.display = 'block';
            body.innerHTML = `<pre style="white-space:pre-wrap; word-break:break-word; font-family:var(--ff-data); font-size:12px; background:var(--surface-color); padding:15px; border-radius:6px; margin:0;">${escapeHtml(txt.slice(0, 200000))}</pre>`;
        }).catch(() => { body.innerHTML = `<p style="color:var(--text-muted);">${t('fv_cannot_display')}</p>`; });
    } else {
        body.innerHTML = `<div style="text-align:center; color:var(--text-muted);">
            <i class="fas fa-file" style="font-size:38px; opacity:0.35; margin-bottom:14px;"></i>
            <p style="font-size:13px; margin-bottom:14px;">${t('fv_cannot_display')}</p>
            <a class="secondary" style="display:inline-block; padding:8px 14px; border-radius:12px; border:1px solid var(--border-color); text-decoration:none; color:var(--text-main);" href="${cached.url}" download="${escapeHtml(cached.file.name)}"><i class="fas fa-download"></i> ${t('fv_download')}</a>
        </div>`;
    }
}

function closeFileViewer() {
    const modal = document.getElementById('fileViewerModal');
    if (modal) modal.classList.remove('active');
    const body = document.getElementById('fileViewerBody');
    if (body) body.innerHTML = '';   /* stoppt laufende Medien */
    _fileViewerKey = null;
}

/* ── Aufnahme für Export (Screenshots) ───────────────────── */
/* Liefert ein Array von DataURLs. PDFs werden seitenweise gerendert (alle Seiten). */
async function captureFileAsImages(key, maxPages = 50) {
    const cached = getCachedFile(key);
    if (!cached) return [];
    return captureFileObjectAsImages(cached.file, maxPages, cached.url);
}

/* Rendert eine Datei (Bild/PDF/Text) in ein oder mehrere PNG-DataURLs. PDFs seitenweise (alle Seiten). */
/* opts (optional, z. B. für den PDF-Export): maxDim (Bilder), pdfScale (PDF-Seiten), textScale (Text),
   type/quality (Ausgabeformat) – ohne opts wie bisher */
async function captureFileObjectAsImages(file, maxPages = 50, existingUrl = null, opts = {}) {
    const OUT_TYPE = opts.type || 'image/png', OUT_Q = opts.quality || 0.92;
    if (!file) return [];
    const kind = guessFileKind(file.name, file.type);
    let tempUrl = null;
    try {
        const url = existingUrl || (tempUrl = URL.createObjectURL(file));
        if (kind === 'image') {
            const dataUrl = await new Promise((res, rej) => {
                const img = new Image();
                img.onload = () => {
                    const cv = document.createElement('canvas');
                    const maxDim = opts.maxDim || 1600;
                    let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
                    const sc = Math.min(1, maxDim / Math.max(w, h));
                    cv.width = Math.max(1, Math.round(w * sc)); cv.height = Math.max(1, Math.round(h * sc));
                    const ctx = cv.getContext('2d');
                    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
                    ctx.drawImage(img, 0, 0, cv.width, cv.height);
                    res(cv.toDataURL(OUT_TYPE, OUT_Q));
                };
                img.onerror = rej;
                img.src = url;
            });
            return [dataUrl];
        }
        if (kind === 'pdf') {
            if (!window.pdfjsLib) return [];
            const buf = await file.arrayBuffer();
            const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
            const out = [];
            const pages = Math.min(pdf.numPages, maxPages);
            for (let p = 1; p <= pages; p++) {
                const page = await pdf.getPage(p);
                const viewport = page.getViewport({ scale: opts.pdfScale || 1.6 });
                const cv = document.createElement('canvas');
                cv.width = Math.ceil(viewport.width); cv.height = Math.ceil(viewport.height);
                const ctx = cv.getContext('2d');
                ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
                await page.render({ canvasContext: ctx, viewport }).promise;
                out.push(cv.toDataURL(OUT_TYPE, OUT_Q));
            }
            return out;
        }
        if (kind === 'text' && typeof html2canvas !== 'undefined') {
            const txt = (await file.text()).slice(0, 8000);
            const div = document.createElement('div');
            div.style.cssText = 'position:absolute; left:-9999px; top:0; width:760px; background:#fff; color:#000; padding:16px; font-family:monospace; font-size:12px; white-space:pre-wrap; word-break:break-word;';
            div.textContent = txt;
            document.body.appendChild(div);
            const cv = await html2canvas(div, { scale: opts.textScale || 2, backgroundColor: '#ffffff' });
            document.body.removeChild(div);
            return [cv.toDataURL(OUT_TYPE, OUT_Q)];
        }
    } catch (e) { console.warn('captureFileObjectAsImages failed', e); }
    finally { if (tempUrl) { try { URL.revokeObjectURL(tempUrl); } catch (e) {} } }
    return [];
}

/* Sammelt Screenshots aller verfügbaren Anhänge einer Aufgabe. */
async function captureTaskAttachments(task) {
    const out = [];
    for (const f of (task.files || [])) {
        const key = fileCacheKey(f);
        if (!key || !getCachedFile(key)) continue;
        const imgs = await captureFileAsImages(key);
        imgs.forEach((dataUrl, i) => out.push({ label: (f.name || f.path) + (imgs.length > 1 ? ` (${t('fv_page')} ${i + 1}/${imgs.length})` : ''), dataUrl }));
    }
    return out;
}

/* ═══════════════════════════════════════════════════════════
   VERKNÜPFUNGEN: Dateien, Ordner, Links – ein Button «Verknüpfen»
   Eintrag: { type:'path', kind:'file'|'folder'|'link', name, path,
              hid?, thumb?, size?, mime?, count? }
   • type bleibt 'path' → Exporte/Listen funktionieren unverändert.
   • hid verweist auf ein FileSystemHandle in IndexedDB (Chromium):
     So lassen sich Datei/Ordner auch nach dem Neuladen wieder öffnen.
   • thumb = kleine JPEG-Vorschau (max. 320 px), damit die Vorschau
     auch nach dem Neuladen sichtbar bleibt.
   ═══════════════════════════════════════════════════════════ */
const ATT_THUMB_MAX = 320;
const attFolderFiles = new Map();   /* hid/pfad → File[] (Ordner ohne Handle, nur Sitzung) */

/* ── IndexedDB für Datei-/Ordner-Handles ── */
function _fhDb() {
    return new Promise((res, rej) => {
        const r = indexedDB.open('proman-handles', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('h');
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
}
const fhMem = new Map();   /* Handles dieser Sitzung (auch falls IndexedDB nicht verfügbar ist) */
async function fhPut(id, h) {
    fhMem.set(id, h);
    try { const db = await _fhDb(); await new Promise((res, rej) => { const tx = db.transaction('h', 'readwrite'); tx.objectStore('h').put(h, id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } catch (e) {}
}
async function fhGet(id) {
    if (!id) return null;
    if (fhMem.has(id)) return fhMem.get(id);
    try { const db = await _fhDb(); return await new Promise(res => { const r = db.transaction('h').objectStore('h').get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch (e) { return null; }
}
async function fhEnsure(h) {
    if (!h) return false;
    try {
        if (h.queryPermission && (await h.queryPermission({ mode: 'read' })) === 'granted') return true;
        if (h.requestPermission) return (await h.requestPermission({ mode: 'read' })) === 'granted';
    } catch (e) {}
    return false;
}
const _attId = () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ── Einordnen von Text (Pfad, Ordner, Link) ── */
function attClassify(raw) {
    let v = String(raw || '').trim().replace(/^["'„“]+|["'“”]+$/g, '').trim();
    if (!v) return null;
    if (/^file:\/\//i.test(v)) { try { v = decodeURI(v.replace(/^file:\/\/\/?/i, '')); if (/^[a-z]:/i.test(v)) v = v.replace(/\//g, '\\'); } catch (e) {} }
    if (/^(https?:\/\/|www\.)/i.test(v) || /^mailto:/i.test(v)) {
        const url = /^www\./i.test(v) ? 'https://' + v : v;
        let name = url;
        try { const u = new URL(url); name = u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? decodeURIComponent(u.pathname).replace(/\/$/, '') : ''); } catch (e) {}
        if (attYouTubeId(url)) name = 'YouTube-Video';
        return { type: 'path', kind: 'link', name, path: url };
    }
    const trimmed = v.replace(/[\\/]+$/, '');
    const last = trimmed.split(/[\\/]/).pop() || trimmed;
    const isFolder = /[\\/]$/.test(v) || !/\.[a-z0-9]{1,6}$/i.test(last);
    return { type: 'path', kind: isFolder ? 'folder' : 'file', name: last, path: v };
}
function attKind(f) {
    if (f.kind) return f.kind;
    /* Ältere Einträge (vor v120) haben kein kind: aus dem Pfad ableiten */
    const c = attClassify(f.path || f.name);
    return c ? c.kind : 'file';
}
function attExt(f) { const n = String(f.name || f.path || ''); const m = n.match(/\.([a-z0-9]{1,6})$/i); return m ? m[1].toLowerCase() : ''; }
function attHasDup(path) { return currentTempFiles.some(x => x.path === path); }

/* ── Vorschaubild erzeugen (Bild, PDF Seite 1, Video-Standbild) ── */
async function attMakeThumb(file) {
    const kind = guessFileKind(file.name, file.type);
    const toJpeg = (src, w, h) => {
        const sc = Math.min(1, ATT_THUMB_MAX / Math.max(w, h));
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(w * sc)); cv.height = Math.max(1, Math.round(h * sc));
        const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(src, 0, 0, cv.width, cv.height);
        return cv.toDataURL('image/jpeg', 0.72);
    };
    const url = URL.createObjectURL(file);
    try {
        if (kind === 'image') {
            return await new Promise(res => { const img = new Image(); img.onload = () => { try { res(toJpeg(img, img.naturalWidth || 320, img.naturalHeight || 240)); } catch (e) { res(null); } }; img.onerror = () => res(null); img.src = url; });
        }
        if (kind === 'pdf' && window.pdfjsLib) {
            const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
            const page = await pdf.getPage(1);
            const vp0 = page.getViewport({ scale: 1 });
            const vp = page.getViewport({ scale: ATT_THUMB_MAX / Math.max(vp0.width, vp0.height) * 1.5 });
            const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
            const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
            await page.render({ canvasContext: ctx, viewport: vp }).promise;
            return toJpeg(cv, cv.width, cv.height);
        }
        if (kind === 'video') {
            return await new Promise(res => {
                const v = document.createElement('video'); v.muted = true; v.preload = 'metadata'; v.src = url;
                const done = r => { clearTimeout(to); res(r); };
                const to = setTimeout(() => done(null), 4000);
                v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 3); };
                v.onseeked = () => { try { done(toJpeg(v, v.videoWidth, v.videoHeight)); } catch (e) { done(null); } };
                v.onerror = () => done(null);
            });
        }
    } catch (e) { console.warn('attMakeThumb', e); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    return null;
}

/* ── Hinzufügen ── */
function attAddFile(file, handle) {
    let path = file.name;
    if (attHasDup(path)) { const base = path.replace(/(\.[^.]*)?$/, ''); const ext = path.slice(base.length); let n = 2; while (attHasDup(`${base} (${n})${ext}`)) n++; path = `${base} (${n})${ext}`; }
    const entry = { type: 'path', kind: 'file', name: file.name, path, size: file.size, mime: file.type || '' };
    cacheFileBlob(path, file);
    if (handle) { entry.hid = _attId(); fhPut(entry.hid, handle); }
    currentTempFiles.push(entry);
    attMakeThumb(file).then(th => { if (th) { entry.thumb = th; renderFileList(); } });
    return entry;
}
async function attAddFolder(dirHandle, filesFallback, nameFallback) {
    const entry = { type: 'path', kind: 'folder', name: dirHandle ? dirHandle.name : nameFallback, path: dirHandle ? dirHandle.name : nameFallback };
    if (attHasDup(entry.path)) { showToast(_t('att_dup')); return null; }
    entry.hid = _attId();
    if (dirHandle) { fhPut(entry.hid, dirHandle); try { let n = 0; for await (const _ of dirHandle.values()) { if (++n > 999) break; } entry.count = n; } catch (e) {} }
    else { attFolderFiles.set(entry.hid, filesFallback || []); entry.count = (filesFallback || []).length; }
    currentTempFiles.push(entry);
    return entry;
}
function attAddText(text) {
    const e = attClassify(text);
    if (!e) return false;
    if (attHasDup(e.path)) { showToast(_t('att_dup')); return false; }
    currentTempFiles.push(e);
    return true;
}
function attDone(n) {
    renderFileList();
    if (n) { if (n > 1) showToast(_tf('att_added', { n })); const list = document.getElementById('t_file_list'); const last = list && list.lastElementChild; if (last && typeof PM !== 'undefined' && PM.level && PM.level()) PM.run(last, { opacity: [0, 1], y: [4, 0] }, { duration: 0.2, ease: PM.EASE_OUT }); }
}

/* Button «Verknüpfen»: Text im Feld → verknüpfen, sonst Menü (Dateien / Ordner) */
function attLink(ev) {
    const inp = document.getElementById('t_filepath');
    const v = inp.value.trim();
    if (v) {
        const parts = v.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
        let n = 0; parts.forEach(p => { if (attAddText(p)) n++; });
        if (n) inp.value = '';
        attDone(n); attMenu(false);
        return;
    }
    attMenu();
}
function attMenu(force) {
    const m = document.getElementById('t_att_menu'); if (!m) return;
    const open = force === undefined ? m.hidden : force;
    m.hidden = !open;
    document.getElementById('t_att_btn')?.setAttribute('aria-expanded', open);
    if (open) {
        const sc = m.closest('.modal-tab-content, .modal-body') || document.body;
        const br = document.getElementById('t_att_btn').getBoundingClientRect(), cr = sc.getBoundingClientRect();
        m.classList.toggle('is-up', br.bottom + m.offsetHeight + 12 > Math.min(cr.bottom, window.innerHeight) && br.top - m.offsetHeight - 12 > cr.top);
        if (typeof PM !== 'undefined' && PM.level && PM.level()) PM.run(m, { opacity: [0, 1], y: [-4, 0], scale: [0.98, 1] }, { duration: 0.16, ease: PM.EASE_OUT });
        setTimeout(() => document.addEventListener('pointerdown', _attMenuAway, { capture: true }), 0);
    } else document.removeEventListener('pointerdown', _attMenuAway, { capture: true });
}
function _attMenuAway(e) { if (!e.target.closest('#t_att_menu, #t_att_btn')) attMenu(false); }

async function attPickFiles() {
    attMenu(false);
    if (window.showOpenFilePicker) {
        try {
            const hs = await window.showOpenFilePicker({ multiple: true });
            let n = 0; for (const h of hs) { attAddFile(await h.getFile(), h); n++; }
            attDone(n);
        } catch (e) { if (e && e.name !== 'AbortError') document.getElementById('t_files').click(); }
        return;
    }
    document.getElementById('t_files').click();
}
async function attPickFolder() {
    attMenu(false);
    if (window.showDirectoryPicker) {
        try { const h = await window.showDirectoryPicker({ mode: 'read' }); attDone((await attAddFolder(h)) ? 1 : 0); }
        catch (e) { if (e && e.name !== 'AbortError') document.getElementById('t_folder_in').click(); }
        return;
    }
    document.getElementById('t_folder_in').click();
}
function attFromInput(input) {
    const fs = Array.from(input.files || []); fs.forEach(f => attAddFile(f)); input.value = ''; attDone(fs.length);
}
async function attFromFolderInput(input) {
    const fs = Array.from(input.files || []); input.value = '';
    if (!fs.length) return;
    const name = (fs[0].webkitRelativePath || '').split('/')[0] || 'Ordner';
    attDone((await attAddFolder(null, fs, name)) ? 1 : 0);
}

/* Einfügen: Dateien aus der Zwischenablage (z. B. Screenshot) direkt verknüpfen */
function attPaste(e) {
    const fs = Array.from((e.clipboardData && e.clipboardData.files) || []);
    if (!fs.length) return;
    e.preventDefault();
    fs.forEach(f => { if (!f.name || f.name === 'image.png') { const d = new Date(), p2 = x => String(x).padStart(2, '0'); const ts = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}.${p2(d.getMinutes())}.${p2(d.getSeconds())}`; f = new File([f], `Screenshot ${ts}.png`, { type: f.type }); } attAddFile(f); });
    attDone(fs.length);
}

/* Ziehen & Ablegen: Dateien, Ordner (mit Handle, falls möglich) und Links */
function attInitDrop() {
    const zone = document.getElementById('t_att_sec');
    if (!zone || zone._attDrop) return; zone._attDrop = true;
    let depth = 0;
    const isFileDrag = e => Array.from(e.dataTransfer?.types || []).some(t => t === 'Files' || t === 'text/uri-list');
    zone.addEventListener('dragenter', e => { if (!isFileDrag(e)) return; e.preventDefault(); depth++; zone.classList.add('is-drop'); });
    zone.addEventListener('dragover', e => { if (!isFileDrag(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'link'; });
    zone.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; zone.classList.remove('is-drop'); } });
    zone.addEventListener('drop', async e => {
        if (!isFileDrag(e)) return;
        e.preventDefault(); depth = 0; zone.classList.remove('is-drop');
        const dt = e.dataTransfer;
        const items = Array.from(dt.items || []).filter(it => it.kind === 'file');
        /* Handles müssen synchron angefordert werden, bevor await kommt */
        const handleProms = items.map(it => it.getAsFileSystemHandle ? it.getAsFileSystemHandle().catch(() => null) : Promise.resolve(null));
        const filesSync = items.map(it => it.getAsFile());
        const uri = dt.getData('text/uri-list') || '';
        let n = 0;
        if (items.length) {
            const hs = await Promise.all(handleProms);
            for (let i = 0; i < items.length; i++) {
                const h = hs[i];
                if (h && h.kind === 'directory') { if (await attAddFolder(h)) n++; }
                else if (h && h.kind === 'file') { attAddFile(await h.getFile(), h); n++; }
                else if (filesSync[i]) { attAddFile(filesSync[i]); n++; }
            }
        } else if (uri) {
            uri.split(/\r?\n/).filter(l => l && !l.startsWith('#')).forEach(l => { if (attAddText(l)) n++; });
        }
        attDone(n);
    });
}

function removeFile(index) {
    const row = document.querySelector(`#t_file_list .att-item[data-i="${index}"]`);
    const go = () => { currentTempFiles.splice(index, 1); renderFileList(); };
    if (row && typeof PM !== 'undefined' && PM.level && PM.level() && PM.run) PM.run(row, { opacity: [1, 0], x: [0, 8] }, { duration: 0.14, ease: PM.EASE_IN, onDone: go });
    else go();
}

/* ── Darstellung ── */
const ATT_TYPES = {
    pdf: ['fa-file-pdf', 'k-pdf'], doc: ['fa-file-word', 'k-doc'], docx: ['fa-file-word', 'k-doc'], odt: ['fa-file-word', 'k-doc'], rtf: ['fa-file-word', 'k-doc'],
    xls: ['fa-file-excel', 'k-xls'], xlsx: ['fa-file-excel', 'k-xls'], xlsm: ['fa-file-excel', 'k-xls'], csv: ['fa-file-csv', 'k-xls'], ods: ['fa-file-excel', 'k-xls'],
    ppt: ['fa-file-powerpoint', 'k-ppt'], pptx: ['fa-file-powerpoint', 'k-ppt'], key: ['fa-file-powerpoint', 'k-ppt'],
    zip: ['fa-file-zipper', 'k-zip'], rar: ['fa-file-zipper', 'k-zip'], '7z': ['fa-file-zipper', 'k-zip'],
    msg: ['fa-envelope', 'k-mail'], eml: ['fa-envelope', 'k-mail'],
    dwg: ['fa-compass-drafting', 'k-cad'], dxf: ['fa-compass-drafting', 'k-cad'],
    ai: ['fa-pen-nib', 'k-img'], psd: ['fa-image', 'k-img'], indd: ['fa-book-open', 'k-ppt']
};
function attIcon(f) {
    const k = attKind(f);
    if (k === 'folder') return ['fa-folder', 'k-folder'];
    if (k === 'link') return ['fa-globe', 'k-link'];
    const ext = attExt(f);
    if (ATT_TYPES[ext]) return ATT_TYPES[ext];
    const g = guessFileKind(f.name || f.path, f.mime);
    return { image: ['fa-file-image', 'k-img'], video: ['fa-file-video', 'k-vid'], audio: ['fa-file-audio', 'k-vid'], text: ['fa-file-lines', 'k-txt'], pdf: ['fa-file-pdf', 'k-pdf'] }[g] || ['fa-file', 'k-txt'];
}
function attYouTubeId(url) { const m = String(url).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/i); return m ? m[1] : null; }
function attIsImageUrl(url) { return /^https?:\/\/[^?#]+\.(png|jpe?g|gif|webp|avif|svg)([?#].*)?$/i.test(url); }
function attLinkThumb(f) {
    const url = f.path; const yt = attYouTubeId(url);
    if (yt) return { src: `https://i.ytimg.com/vi/${yt}/mqdefault.jpg`, cover: true, play: true };
    if (attIsImageUrl(url)) return { src: url, cover: true };
    try { const u = new URL(url); if (/^https?:$/.test(u.protocol)) return { src: `${u.origin}/favicon.ico`, cover: false }; } catch (e) {}
    return null;
}
function attFmtSize(b) { if (!b && b !== 0) return ''; if (b < 1024) return b + ' B'; if (b < 1048576) return (b / 1024).toFixed(0) + ' KB'; return (b / 1048576).toFixed(b < 10485760 ? 1 : 0).replace('.', typeof getDecimalSep === 'function' ? getDecimalSep() : '.') + ' MB'; }

function attThumbHtml(f) {
    const [ico, cls] = attIcon(f);
    const k = attKind(f);
    const ext = k === 'file' ? attExt(f).toUpperCase() : '';
    const fallback = `<i class="fas ${ico}" aria-hidden="true"></i>${ext ? `<span class="att-ext">${escapeHtml(ext.slice(0, 4))}</span>` : ''}`;
    if (f.thumb) return { cls: cls + ' has-img', html: `<img src="${f.thumb}" alt="" loading="lazy">` };
    if (k === 'link') {
        const lt = attLinkThumb(f);
        if (lt && lt.cover) return { cls: cls + ' has-img', html: `<img src="${escapeHtml(lt.src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentElement.classList.remove('has-img'); this.outerHTML='<i class=&quot;fas fa-globe&quot;></i>'">${lt.play ? '<span class="att-play"><i class="fas fa-play"></i></span>' : ''}` };
        if (lt) return { cls, html: `<img class="att-fav" src="${escapeHtml(lt.src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<i class=&quot;fas fa-globe&quot;></i>'">` };
    }
    if (k === 'file') {
        const c = getCachedFile(fileCacheKey(f));
        if (c && guessFileKind(f.name || f.path, c.file.type) === 'image') return { cls: cls + ' has-img', html: `<img src="${c.url}" alt="" onerror="this.parentElement.classList.remove('has-img'); this.outerHTML='<i class=&quot;fas ${ico}&quot;></i>'">` };
    }
    return { cls, html: fallback };
}

function attSubLine(f) {
    const k = attKind(f);
    if (k === 'link') { try { return escapeHtml(new URL(f.path).hostname.replace(/^www\./, '')); } catch (e) { return escapeHtml(f.path); } }
    if (k === 'folder') {
        const bits = [escapeHtml(_t('att_folder'))];
        if (f.count != null) bits.push(escapeHtml(_tf('att_items', { n: f.count })));
        if (/[\\/]/.test(f.path)) bits.push(`<span class="att-path">${escapeHtml(f.path)}</span>`);
        return bits.join(' · ');
    }
    const bits = [];
    const ext = attExt(f); if (ext) bits.push(ext.toUpperCase());
    if (f.size != null) bits.push(attFmtSize(f.size));
    if (/[\\/]/.test(f.path)) bits.push(`<span class="att-path">${escapeHtml(f.path)}</span>`);
    return bits.join(' · ');
}

function renderFileList() {
    const container = document.getElementById('t_file_list'); if (!container) return;
    attInitDrop();
    const ph = document.getElementById('t_filepath');
    if (ph) ph.placeholder = _t(window.matchMedia && matchMedia('(max-width:1088px)').matches ? 'att_ph_m' : 'att_ph');
    let html = '';
    currentTempFiles.forEach((f, i) => {
        if (f.type === 'blob' || f.type === 'missing-blob') {
            html += `<div class="att-item is-broken" data-i="${i}"><span class="att-thumb k-pdf"><i class="fas fa-triangle-exclamation"></i></span>
                <div class="att-main"><div class="att-name">${escapeHtml(f.name || '')}</div><div class="att-sub">${escapeHtml(_t('file_outdated'))}</div></div>
                <div class="att-acts"><button class="secondary icon-btn att-del" onclick="removeFile(${i})" title="${escapeHtml(t('delete'))}" aria-label="${escapeHtml(t('delete'))}"><i class="fas fa-times"></i></button></div></div>`;
            return;
        }
        if (f.type !== 'path') return;
        const k = attKind(f);
        const th = attThumbHtml(f);
        const name = f.name || (String(f.path).split(/[\\/]/).filter(Boolean).pop()) || f.path;
        const live = k === 'link' || isFileAvailable(f) || !!f.hid;
        const canEnlarge = k === 'link' ? (!!attYouTubeId(f.path) || attIsImageUrl(f.path)) : (k === 'folder' ? !!f.hid : (!!f.thumb || isFileAvailable(f) || !!f.hid));
        const openT = attOpenTitle(k);
        const thumbT = canEnlarge ? _t(k === 'folder' ? 'att_show_content' : 'att_enlarge') : openT;
        html += `<div class="att-item k-${k}${live ? '' : ' is-offline'}" data-i="${i}">
            <button type="button" class="att-thumb ${th.cls}${canEnlarge ? '' : ' no-zoom'}" onclick="attOpen(${i})" title="${escapeHtml(thumbT)}" aria-label="${escapeHtml(thumbT)}">${th.html}</button>
            <div class="att-main" onclick="attOpenExt(${i})" title="${escapeHtml(openT + ': ' + f.path)}">
                <div class="att-name">${escapeHtml(name)}</div>
                <div class="att-sub">${attSubLine(f)}</div>
            </div>
            <div class="att-acts">
                <button class="secondary icon-btn att-act att-open" onclick="attOpenExt(${i})" title="${escapeHtml(openT)}" aria-label="${escapeHtml(openT)}"><i class="fas fa-arrow-up-right-from-square"></i></button>
                <button class="secondary icon-btn att-act" onclick="copyRawPath(currentTempFiles[${i}].path)" title="${escapeHtml(_t(k === 'link' ? 'att_copy_link' : 'copy_path'))}" aria-label="${escapeHtml(_t(k === 'link' ? 'att_copy_link' : 'copy_path'))}"><i class="fas fa-copy"></i></button>
                <button class="secondary icon-btn att-act att-del" onclick="removeFile(${i})" title="${escapeHtml(t('delete'))}" aria-label="${escapeHtml(t('delete'))}"><i class="fas fa-times"></i></button>
            </div>
        </div>`;
    });
    container.innerHTML = html;
    container.classList.toggle('is-empty', !html);
}

/* ── Öffnen / Vergrössern ── */
/* Vorschau vergrössern (Klick auf das Vorschaubild).
   Gibt es nichts zu vergrössern, verhält sich der Klick wie «Öffnen». */
async function attOpen(i) {
    const f = currentTempFiles[i]; if (!f) return;
    const k = attKind(f);
    const name = f.name || f.path;
    if (k === 'link') {
        const yt = attYouTubeId(f.path);
        if (yt) return attViewer(name, `<iframe src="https://www.youtube-nocookie.com/embed/${yt}?autoplay=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen style="width:100%; height:100%; border:0; border-radius:8px; background:#000;"></iframe>`, f);
        if (attIsImageUrl(f.path)) return attViewer(name, `<img src="${escapeHtml(f.path)}" referrerpolicy="no-referrer" style="max-width:100%; max-height:100%; object-fit:contain; border-radius:6px;">`, f);
        return attOpenExt(i);
    }
    if (k === 'folder') return (await attOpenFolder(f, true)) || attOpenExt(i);
    const key = fileCacheKey(f);
    await attGetFile(f);
    if (openFileViewer(key, name, f.thumb)) return;
    return attOpenExt(i);
}

/* ── «Öffnen»: Link, Datei oder Ordner im passenden Programm ── */
const ATT_OFFICE = { doc: 'ms-word', docx: 'ms-word', docm: 'ms-word', dot: 'ms-word', dotx: 'ms-word', rtf: 'ms-word',
    xls: 'ms-excel', xlsx: 'ms-excel', xlsm: 'ms-excel', xlsb: 'ms-excel', ppt: 'ms-powerpoint', pptx: 'ms-powerpoint', pptm: 'ms-powerpoint', ppsx: 'ms-powerpoint' };
function attIsAbs(p) { return /^[a-z]:[\\/]/i.test(p || '') || /^\\\\[^\\]/.test(p || '') || /^\/(Users|home|Volumes|mnt)\//.test(p || ''); }
function attFileUrl(p) {
    let x = String(p).replace(/\\/g, '/');
    const enc = v => encodeURI(v).replace(/#/g, '%23').replace(/\?/g, '%3F');
    if (x.startsWith('//')) return 'file:' + enc(x);
    if (/^[a-z]:/i.test(x)) x = '/' + x;
    return 'file://' + enc(x);
}
/* Datei-Inhalt holen: Sitzungs-Cache oder gemerktes Handle (fragt ggf. einmal nach Erlaubnis) */
async function attGetFile(f) {
    const key = fileCacheKey(f);
    const c = getCachedFile(key); if (c) return c.file;
    if (!f.hid) return null;
    const h = await fhGet(f.hid);
    if (!h || h.kind === 'directory' || !(await fhEnsure(h))) return null;
    try { const file = await h.getFile(); cacheFileBlob(key, file); renderFileList(); return file; } catch (e) { return null; }
}
function attOpenTitle(k) { return _t(k === 'folder' ? 'att_open_folder' : k === 'file' ? 'att_open_file' : 'att_open_link'); }
function attPathHint() { return _t(/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? 'att_hint_mac' : 'att_hint_win'); }

async function attOpenExt(i) {
    const f = currentTempFiles[i]; if (!f) return;
    const k = attKind(f);
    if (k === 'link') { window.open(f.path, '_blank', 'noopener'); return; }
    if (k === 'folder') {
        if (attIsAbs(f.path)) return attOpenLocal(f.path);
        if (await attOpenFolder(f)) return;
        return showToast(_t('att_na_folder'), 'warning');
    }
    const abs = attIsAbs(f.path), office = ATT_OFFICE[attExt(f)];
    /* Voller Pfad + Hilfsprogramm (oder App als Datei geöffnet): Original im passenden Programm */
    if (abs && (attHelperState() === 'on' || location.protocol === 'file:')) return attOpenLocal(f.path, office);
    const file = await attGetFile(f);
    if (file) {
        const url = URL.createObjectURL(file);
        const kind = guessFileKind(file.name, file.type);
        if (['image', 'pdf', 'video', 'audio', 'text'].includes(kind)) {
            const w = window.open(url, '_blank');
            if (!w) openFileViewer(fileCacheKey(f), f.name || f.path);
        } else {
            const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
            showToast(_t('att_downloaded'), 'info');
        }
        setTimeout(() => URL.revokeObjectURL(url), 120000);
        return;
    }
    if (abs) return attOpenLocal(f.path, office);
    showToast(_t('att_na_file'), 'warning');
}
/* ── Lokale Pfade öffnen ───────────────────────────────────
   Browser dürfen von einer Webseite aus keine lokalen Pfade öffnen.
   Lösung unter Windows: einmalig ein kleines Hilfsprogramm einrichten,
   das den Link «proman:open?…» an Windows weitergibt (wie ein Doppelklick).
   Sonst: Pfad kopieren + Hinweis (Win+R bzw. Finder ⌘⇧G). */
function attHelperState() { try { return localStorage.getItem('pm_open_helper') || ''; } catch (e) { return ''; } }
function attHelperSet(v) { try { v ? localStorage.setItem('pm_open_helper', v) : localStorage.removeItem('pm_open_helper'); } catch (e) {} if (typeof renderOpenHelperSettings === 'function') renderOpenHelperSettings(); }
function attIsWin() { return /Win/i.test(navigator.platform || navigator.userAgent || ''); }
function attHelperUrl(path, action) { return 'proman:' + (action || 'open') + '?' + encodeURIComponent(path).replace(/'/g, '%27').replace(/[()]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()); }
function attLaunch(url) { const a = document.createElement('a'); a.href = url; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove(); }

function attOpenLocal(path, officeApp) {
    const st = attHelperState();
    if (st === 'on') { attLaunch(attHelperUrl(path)); return; }
    if (location.protocol === 'file:') { window.open(attFileUrl(path), '_blank'); return; }
    if (attIsWin() && st !== 'off') return attHelperAsk(path, officeApp);
    if (officeApp) { attLaunch(`${officeApp}:ofe|u|${attFileUrl(path)}`); copyRawPath(path, _t('att_office_opening')); return; }
    copyRawPath(path, attPathHint());
}

/* Einmaliger Dialog: Hilfsprogramm einrichten */
let _attAskPath = null, _attAskOffice = null;
function attHelperAsk(path, officeApp) {
    _attAskPath = path; _attAskOffice = officeApp || null;
    let m = document.getElementById('openHelperModal');
    if (!m) {
        m = document.createElement('div');
        m.className = 'modal-overlay'; m.id = 'openHelperModal'; m.style.zIndex = '2300';
        m.onclick = e => { if (e.target === m) attHelperClose(); };
        document.body.appendChild(m);
    }
    m.innerHTML = `<div class="modal-content oh-modal" role="dialog" aria-modal="true">
        <div class="modal-header">
            <button class="secondary icon-btn modal-close-btn" onclick="attHelperClose()" title="${escapeHtml(t('close'))}" aria-label="${escapeHtml(t('close'))}"><i class="fas fa-arrow-left mc-back"></i><i class="fas fa-times mc-x"></i></button>
            <h3>${escapeHtml(_t('oh_title'))}</h3>
        </div>
        <div class="modal-body-simple oh-body">
            <p class="oh-lead">${escapeHtml(_t('oh_lead'))}</p>
            <ol class="oh-steps">
                <li><b>${escapeHtml(_t('oh_s1'))}</b><span>${escapeHtml(_t('oh_s1d'))}</span></li>
                <li><b>${escapeHtml(_t('oh_s2'))}</b><span>${escapeHtml(_t('oh_s2d'))}</span></li>
                <li><b>${escapeHtml(_t('oh_s3'))}</b><span>${escapeHtml(_t('oh_s3d'))}</span></li>
            </ol>
            <p class="oh-note"><i class="fas fa-shield-halved"></i> ${escapeHtml(_t('oh_safe'))}</p>
        </div>
        <div class="modal-footer oh-foot">
            <button class="secondary oh-skip" onclick="attHelperDecline()">${escapeHtml(_t('oh_copy_only'))}</button>
            <button class="secondary" onclick="attHelperDownload()"><i class="fas fa-download"></i> ${escapeHtml(_t('oh_download_short'))}</button>
            <button onclick="attHelperDone()"><i class="fas fa-check"></i> ${escapeHtml(_t('oh_done'))}</button>
        </div>
    </div>`;
    m.classList.add('active');
}
function attHelperClose() { const m = document.getElementById('openHelperModal'); if (m) m.classList.remove('active'); }
function attHelperDone() { attHelperSet('on'); attHelperClose(); if (_attAskPath) attLaunch(attHelperUrl(_attAskPath)); _attAskPath = null; }
function attHelperDecline() { attHelperSet('off'); attHelperClose(); if (_attAskPath) attOpenLocal(_attAskPath, _attAskOffice); _attAskPath = null; }

/* Skript, das Windows beim Klick auf «proman:open?…» ausführt.
   Öffnet nur vorhandene, vollständige Pfade; ausführbare Dateien werden
   nie gestartet, sondern nur im Explorer markiert. */
function attHelperPs1() {
    return [
        'param([string]$Url)',
        '# ProMan – lokale Dateien und Ordner öffnen (proman:open?…)',
        "$ErrorActionPreference = 'Stop'",
        'function Show-Msg([string]$m) {',
        "  try { Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.MessageBox]::Show($m, 'ProMan', 'OK', 'Warning') } catch {}",
        '}',
        'try {',
        "  if ($Url -notmatch '^proman:(//)?(?<a>open|reveal)/?\\??(?<q>.+)$') { Show-Msg 'Ungültiger ProMan-Link.'; exit 1 }",
        "  $a = $Matches['a']",
        "  $p = [Uri]::UnescapeDataString($Matches['q']).Trim().Trim('\"')",
        "  if ($p -notmatch '^(?:[A-Za-z]:\\\\|\\\\\\\\[^\\\\]+\\\\)') { Show-Msg ('Kein vollständiger Pfad:' + [Environment]::NewLine + $p); exit 1 }",
        "  if (-not (Test-Path -LiteralPath $p)) { Show-Msg ('Nicht gefunden:' + [Environment]::NewLine + $p); exit 1 }",
        '  $item = Get-Item -LiteralPath $p -Force',
        "  if ($item.PSIsContainer) { Start-Process -FilePath 'explorer.exe' -ArgumentList ('\"' + $item.FullName + '\"'); exit 0 }",
        "  $blocked = @('.exe','.com','.bat','.cmd','.ps1','.psm1','.psd1','.ps1xml','.psc1','.vbs','.vbe','.js','.jse','.wsf','.wsh','.ws','.msi','.msp','.mst','.scr','.hta','.cpl','.jar','.lnk','.reg','.url','.pif','.dll','.sys','.inf','.scf','.msc','.application','.appref-ms','.gadget','.chm','.vb','.settingcontent-ms','.library-ms','.iso','.img','.vhd','.vhdx','.appx','.msix','.appinstaller')",
        "  if ($a -eq 'reveal' -or $blocked -contains $item.Extension.ToLowerInvariant()) { Start-Process -FilePath 'explorer.exe' -ArgumentList ('/select,\"' + $item.FullName + '\"'); exit 0 }",
        '  Start-Process -FilePath $item.FullName',
        '} catch { Show-Msg (\'Konnte nicht geöffnet werden:\' + [Environment]::NewLine + $_.Exception.Message); exit 1 }',
        ''
    ].join('\r\n');
}
function attHelperCmd() {
    const b64 = btoa(unescape(encodeURIComponent(attHelperPs1())));
    return [
        '@echo off',
        'setlocal',
        'title ProMan - Lokales Oeffnen einrichten',
        'set "DIR=%LOCALAPPDATA%\\ProMan"',
        'if not exist "%DIR%" mkdir "%DIR%"',
        `powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}')); [IO.File]::WriteAllText($env:LOCALAPPDATA + '\\ProMan\\proman-open.ps1', $t, (New-Object Text.UTF8Encoding $true))"`,
        'if errorlevel 1 goto fail',
        'reg add "HKCU\\Software\\Classes\\proman" /ve /d "URL:ProMan Datei oeffnen" /f >nul || goto fail',
        'reg add "HKCU\\Software\\Classes\\proman" /v "URL Protocol" /d "" /f >nul || goto fail',
        'reg add "HKCU\\Software\\Classes\\proman\\shell\\open\\command" /ve /d "\\"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe\\" -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File \\"%DIR%\\proman-open.ps1\\" \\"%%1\\"" /f >nul || goto fail',
        'echo.',
        'echo   ProMan: Lokales Oeffnen ist eingerichtet.',
        'echo   Du kannst dieses Fenster schliessen und in ProMan auf "Datei oeffnen" klicken.',
        'echo   (Keine Administratorrechte noetig - gilt nur fuer dein Windows-Konto.)',
        'echo.',
        'pause',
        'exit /b 0',
        ':fail',
        'echo.',
        'echo   Einrichtung fehlgeschlagen. Eventuell blockiert eine Firmenrichtlinie PowerShell oder die Registry.',
        'echo.',
        'pause',
        'exit /b 1',
        ''
    ].join('\r\n');
}
function attHelperUninstallCmd() {
    return [
        '@echo off',
        'title ProMan - Lokales Oeffnen entfernen',
        'reg delete "HKCU\\Software\\Classes\\proman" /f >nul 2>&1',
        'if exist "%LOCALAPPDATA%\\ProMan\\proman-open.ps1" del "%LOCALAPPDATA%\\ProMan\\proman-open.ps1"',
        'echo.',
        'echo   ProMan: Lokales Oeffnen wurde entfernt.',
        'echo.',
        'pause',
        ''
    ].join('\r\n');
}
function _attDownloadText(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function attHelperDownload() { _attDownloadText('ProMan-Oeffnen-einrichten.cmd', attHelperCmd()); showToast(_t('oh_downloaded'), 'info'); }
function attHelperUninstall() { _attDownloadText('ProMan-Oeffnen-entfernen.cmd', attHelperUninstallCmd()); attHelperSet(''); }

/* Einstellungen → Allgemein: Abschnitt «Lokale Dateien öffnen» */
function renderOpenHelperSettings() {
    const box = document.getElementById('set_open_helper'); if (!box) return;
    const st = attHelperState();
    box.innerHTML = `<h4><i class="fas fa-folder-open"></i> <span>${escapeHtml(_t('oh_set_title'))}</span></h4>
        <p class="set-hint">${escapeHtml(_t(attIsWin() ? 'oh_set_desc' : 'oh_set_desc_other'))}</p>
        ${attIsWin() ? `<div class="oh-set-row">
            <span class="oh-state ${st === 'on' ? 'is-on' : ''}"><i class="fas ${st === 'on' ? 'fa-circle-check' : 'fa-circle-minus'}"></i> ${escapeHtml(_t(st === 'on' ? 'oh_state_on' : 'oh_state_off'))}</span>
            <span style="flex:1"></span>
            <button class="secondary btn-sm" onclick="attHelperDownload()"><i class="fas fa-download"></i> ${escapeHtml(_t('oh_download'))}</button>
            ${st === 'on'
                ? `<button class="secondary btn-sm" onclick="attHelperUninstall()">${escapeHtml(_t('oh_remove'))}</button>`
                : `<button class="secondary btn-sm" onclick="attHelperSet('on')"><i class="fas fa-check"></i> ${escapeHtml(_t('oh_done_short'))}</button>`}
        </div>` : ''}`;
}

function attViewer(title, html, f) {
    _fileViewerKey = f ? fileCacheKey(f) : null;
    const modal = document.getElementById('fileViewerModal'), body = document.getElementById('fileViewerBody');
    document.getElementById('fileViewerTitle').innerText = title;
    body.style.display = 'flex'; body.innerHTML = html;
    const ab = document.getElementById('fvAiBtn'); if (ab) ab.hidden = true;
    modal.classList.add('active');
}

async function attOpenFolder(f) {   /* true, wenn der Inhalt angezeigt wurde */
    let rows = null, dirH = null;
    if (f.hid) {
        dirH = await fhGet(f.hid);
        if (dirH && await fhEnsure(dirH)) {
            rows = [];
            try { for await (const [n, h] of dirH.entries()) { rows.push({ name: n, dir: h.kind === 'directory', h }); if (rows.length > 500) break; } } catch (e) { rows = null; }
        }
        if (!rows && attFolderFiles.has(f.hid)) {
            const top = new Map();
            attFolderFiles.get(f.hid).forEach(file => { const parts = (file.webkitRelativePath || file.name).split('/'); const n = parts[1] || parts[0]; if (!top.has(n)) top.set(n, { name: n, dir: parts.length > 2, file: parts.length > 2 ? null : file }); });
            rows = [...top.values()];
        }
    }
    const title = f.name || f.path;
    if (!rows) return false;
    rows.sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name, undefined, { numeric: true }));
    window._attFolderRows = rows; window._attFolderBase = f.path;
    if (f.count !== rows.length) { f.count = rows.length; renderFileList(); }
    const list = rows.length ? rows.map((r, j) => {
        const [ico, cls] = r.dir ? ['fa-folder', 'k-folder'] : attIcon({ name: r.name, path: r.name });
        return `<button type="button" class="att-fv-row" ${r.dir ? 'disabled' : `onclick="attOpenFolderFile(${j})"`}><span class="att-thumb sm ${cls}"><i class="fas ${ico}"></i></span><span>${escapeHtml(r.name)}</span></button>`;
    }).join('') : `<div class="att-fv-empty"><i class="fas fa-folder-open"></i><p>${escapeHtml(_t('att_empty_folder'))}</p></div>`;
    attViewer(title, `<div class="att-fv-list">${list}</div>`, f);
    document.getElementById('fileViewerBody').style.display = 'block';
    return true;
}
async function attOpenFolderFile(j) {
    const r = (window._attFolderRows || [])[j]; if (!r) return;
    let file = r.file;
    if (!file && r.h && r.h.getFile) { try { file = await r.h.getFile(); } catch (e) {} }
    if (!file) return;
    const key = (window._attFolderBase || '') + '/' + r.name;
    cacheFileBlob(key, file);
    openFileViewer(key, r.name);
}

function copyRawPath(path, msg) {
    const ok = () => showToast(msg || _t('path_copied'), msg ? 'info' : 'success');
    if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(path).then(ok).catch(() => fallback()); return; }
    fallback();
    function fallback() { const ti = document.createElement('textarea'); ti.value = path; ti.style.position = 'fixed'; ti.style.opacity = '0'; document.body.appendChild(ti); ti.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(ti); ok(); }
}
