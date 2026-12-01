/* ProMan · Build-Kennung */

/* ---- Build-Kennung: erlaubt zu prüfen, ob wirklich der neue Stand geladen ist ---- */
/* Die Kennung wird nicht mehr von Hand gepflegt, sondern aus dem Cache-Parameter gelesen,
   mit dem index.html dieses Skript lädt (js/…?v=…). So stimmt sie nach jedem Update automatisch. */
window.PROMAN_BUILD = (function () {
    const ver = (src) => { const m = /[?&]v=([^&#]+)/.exec(src || ''); return m ? decodeURIComponent(m[1]) : ''; };
    let v = '';
    try { v = ver(document.currentScript && document.currentScript.src); } catch (e) {}
    if (!v) { const s = Array.from(document.scripts).find(x => /(^|\/)js\/[\w-]+\.js(\?|$)/.test(x.getAttribute('src') || '')); if (s) v = ver(s.getAttribute('src')); }
    return v || 'dev';
})();
try { console.info('ProMan Build', window.PROMAN_BUILD); } catch(e) {}
document.addEventListener('DOMContentLoaded', () => {
    try {
        const tab = document.getElementById('set-general');
        if (tab && !document.getElementById('wkBuildTag')) {
            const tag = document.createElement('div');
            tag.id = 'wkBuildTag';
            tag.style.cssText = 'margin-top:14px;font-size:11px;color:var(--text-muted);font-family:var(--ff-data);';
            tag.textContent = 'Build ' + window.PROMAN_BUILD;
            /* Laden Stylesheet oder Übersetzungen einen anderen Stand (z. B. aus dem Browser-Cache),
               wird das zur Fehlersuche mit angezeigt */
            const verOf = (el, attr) => { const m = el && /[?&]v=([^&#]+)/.exec(el.getAttribute(attr) || ''); return m ? m[1] : ''; };
            const css = verOf(document.querySelector('link[href*="css/"]'), 'href');
            const i18 = verOf(Array.from(document.scripts).find(x => /i18n\.js/.test(x.getAttribute('src') || '')), 'src');
            const odd = [['CSS', css], ['i18n.js', i18]].filter(([, v]) => v && v !== window.PROMAN_BUILD);
            if (odd.length) tag.textContent += ' · ' + odd.map(([f, v]) => f + ' ' + v).join(' · ');
            tab.appendChild(tag);
        }
    } catch (e) {}
});
