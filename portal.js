'use strict';
/* Portal: Dieses Skript verbindet die Oberflaeche mit dem Programm, das im Browser laeuft (portal-kern.js).
   Alles, was die Oberflaeche sonst vom lokalen Server holt (/api/...), beantwortet hier das Programm selbst.
   Gespeichert wird auf diesem Geraet und - verschluesselt - in der Online-Ablage (portal-ablage.js). */

const PORTAL = (() => {
  const echt = window.fetch.bind(window);
  const stand = (document.currentScript && new URL(document.currentScript.src).search) || '';
  const kern = new Worker('portal-kern.js' + stand);
  let angaben = null;          // Online-Ablage: Adresse und Schluessel, beim Anmelden entstanden (portal-index.html)
  try { angaben = JSON.parse(localStorage.getItem('insoAblage') || 'null'); } catch (_) { /* nicht angemeldet */ }
  kern.postMessage({ art: 'start', ablage: angaben });
  const wartend = new Map();
  let nr = 0, fertig, kaputt;
  const bereit = new Promise((ok, nein) => { fertig = ok; kaputt = nein; });

  // ---- Ladeanzeige: beim ersten Besuch werden rund 30 MB geladen, danach kommt das meiste aus dem Zwischenspeicher
  const lade = () => document.getElementById('lade');
  const zeige = (text, fehler) => {
    const el = lade();
    if (!el) return;
    el.querySelector('.lade-text').textContent = text;
    el.classList.toggle('fehler', !!fehler);
  };

  kern.onmessage = (e) => {
    const m = e.data;
    if (m.art === 'stand') zeige(m.text);
    else if (m.art === 'bereit') fertig();
    else if (m.art === 'kaputt') { zeige('Das Programm konnte nicht gestartet werden: ' + m.text + ' Bitte die Seite neu laden.', true); kaputt(new Error(m.text)); }
    else if (m.art === 'antwort') { const ok = wartend.get(m.id); wartend.delete(m.id); if (ok) ok(m); }
    else if (m.art === 'ablage') ablageMeldung(m);
  };

  // ---- Online-Ablage: Anzeige unten links, Nachfragen nach Aenderungen anderer Geraete
  let offen = false, anzeige = null;          // offen: es gibt Aenderungen, die noch nicht in der Online-Ablage sind
  const geholtHoerer = [];
  function zeigeAblage(art, text, titel) {
    if (!angaben) return;
    if (!anzeige) {
      anzeige = document.createElement('div');
      anzeige.id = 'ablageStand';
      anzeige.setAttribute('role', 'status');
      document.body.appendChild(anzeige);
    }
    anzeige.className = art;
    anzeige.textContent = text;
    anzeige.title = titel || '';
  }
  function ablageMeldung(m) {
    if (m.zustand === 'abgemeldet') {          // das Passwort wurde geaendert: neu anmelden
      try { localStorage.removeItem('insoAblage'); } catch (_) { /* privater Modus */ }
      offen = false;
      location.reload();
    } else if (m.zustand === 'laeuft') zeigeAblage('laeuft', 'Wird online gespeichert …');
    else if (m.zustand === 'aktuell') { offen = false; zeigeAblage('aktuell', 'Online gespeichert', 'Alle Akten liegen verschlüsselt in der Online-Ablage und sind auf jedem Gerät da, auf dem Sie sich anmelden.'); }
    else if (m.zustand === 'aus') zeigeAblage('aus', 'Keine Verbindung zur Online-Ablage', 'Ihre Änderungen sind auf diesem Gerät gespeichert und werden übertragen, sobald die Verbindung wieder steht. (' + (m.text || '') + ')');
    else if (m.zustand === 'geholt') geholtHoerer.forEach((f) => f(m.pfade));
  }
  if (angaben) {
    const nachsehen = () => { if (document.visibilityState === 'visible') kern.postMessage({ art: 'abgleich' }); };
    setInterval(nachsehen, 45000);
    document.addEventListener('visibilitychange', nachsehen);
    window.addEventListener('online', nachsehen);
    window.addEventListener('beforeunload', (e) => { if (offen) { e.preventDefault(); e.returnValue = ''; } });
  }
  kern.onerror = (e) => { zeige('Das Programm konnte nicht gestartet werden. Bitte die Seite neu laden. (' + (e.message || 'Fehler beim Laden') + ')', true); kaputt(new Error(e.message)); };
  const sende = (nachricht) => new Promise((ok) => { const id = ++nr; wartend.set(id, ok); kern.postMessage(Object.assign({ id }, nachricht)); });

  // ---- Texterkennung fuer Scans und Fotos (tesseract.js, laeuft ebenfalls in diesem Browser)
  let leser = null;
  const PSM = '11';
  function leserStarten() {
    if (!leser) {
      leser = new Promise((ok, nein) => {
        const s = document.createElement('script');
        s.src = 'laufzeit/tesseract/tesseract.min.js';
        s.onload = ok; s.onerror = () => nein(new Error('Die Texterkennung konnte nicht geladen werden.'));
        document.head.appendChild(s);
      }).then(() => {
        const ort = new URL('laufzeit/tesseract', location.href).href;          // ohne Schraegstrich am Ende: die Bibliothek haengt selbst einen an
        return Tesseract.createWorker('deu', 1, { workerPath: ort + '/worker.min.js', corePath: ort, langPath: ort, gzip: true });
      }).then(async (w) => {
        // Seitenaufteilung selbst finden lassen: Briefe haben Spalten, Ausweise verstreute Felder. Die Zeilen bildet das Programm aus den Wortpositionen.
        await w.setParameters({ tessedit_pageseg_mode: PSM });
        return w;
      });
      leser.catch(() => { leser = null; });
    }
    return leser;
  }
  async function lies(png) {
    const w = await leserStarten();
    const { data } = await w.recognize(new Blob([png], { type: 'image/png' }), {}, { text: false, tsv: true });
    const woerter = [];
    for (const zeile of String(data.tsv || '').split('\n')) {
      const t = zeile.split('\t');                  // Ebene, Seite, Block, Absatz, Zeile, Wort, links, oben, Breite, Hoehe, Sicherheit, Text
      if (t[0] !== '5' || !t[11] || !t[11].trim() || +t[10] < 20) continue;
      const x = +t[6], y = +t[7];
      woerter.push([t[11].trim(), x, y, x + +t[8], y + +t[9]]);
    }
    return woerter;
  }

  // ---- eine Anfrage an das Programm. Braucht es dafuer gelesene Bilder, liest der Browser sie und fragt noch einmal.
  async function frage(methode, pfad, typ, koerper) {
    await bereit;
    for (let runde = 0; runde < 60; runde++) {
      const m = await sende({ art: 'anfrage', methode, pfad, typ, koerper });
      if (m.fehler) return antwortFehler(500, 'Im Programm ist ein Fehler aufgetreten: ' + m.fehler);
      if (!m.ocr) {
        const kopf = Object.assign({}, m.kopf);
        delete kopf['content-length']; delete kopf['set-cookie']; delete kopf.server; delete kopf.date;
        return new Response([204, 304].includes(m.status) ? null : m.daten, { status: m.status, headers: kopf });
      }
      const ergebnisse = {};
      try {
        for (const [kennung, png] of Object.entries(m.ocr)) ergebnisse[kennung] = await lies(png);
      } catch (f) {
        return antwortFehler(500, 'Die Texterkennung ist fehlgeschlagen: ' + f.message);
      }
      kern.postMessage({ art: 'ocr', ergebnisse });
    }
    return antwortFehler(500, 'Die Texterkennung kam zu keinem Ende.');
  }
  const antwortFehler = (status, text) => new Response(JSON.stringify({ fehler: text }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

  window.fetch = async (ziel, opt = {}) => {
    const adresse = typeof ziel === 'string' ? ziel : (ziel && ziel.url) || String(ziel);
    if (!adresse.startsWith('/api/')) return echt(ziel, opt);
    const methode = (opt.method || 'GET').toUpperCase();
    const kopf = opt.headers || {};
    let koerper = opt.body;
    if (typeof koerper === 'string') koerper = new TextEncoder().encode(koerper);
    else if (koerper instanceof Blob) koerper = new Uint8Array(await koerper.arrayBuffer());
    const pfad = new URL(adresse, 'http://127.0.0.1').href.slice('http://127.0.0.1'.length);       // sauber kodiert, ASCII
    await start.catch(() => {});          // erst die Uebernahme alter Akten abwarten; scheitert der Start, meldet es frage()
    const r = await frage(methode, pfad, kopf['Content-Type'] || kopf['content-type'] || '', koerper || null);
    if (angaben && methode !== 'GET' && r.ok) offen = true;          // bis die Online-Ablage den Stand hat (Meldung "aktuell")
    if (pfad === '/api/status' && r.ok) return new Response(JSON.stringify(Object.assign(await r.json(), { portal: true })), { headers: { 'Content-Type': 'application/json' } });
    return r;
  };

  // ---- Bilder, die das Programm liefert (Formularseiten, Seiten der Schreiben): <img data-api="/api/...">
  const bildLager = new Map();          // Pfad -> Blob-Adresse; Formularseiten und Belege aendern sich nicht
  async function bildSetzen(img) {
    const pfad = img.dataset.api;
    if (!pfad || img.dataset.apiDa === pfad) return;
    img.dataset.apiDa = pfad;
    let lager = bildLager.get(pfad);
    if (!lager) {
      lager = window.fetch(pfad).then(async (r) => (r.ok ? URL.createObjectURL(await r.blob()) : ''));
      bildLager.set(pfad, lager);
      lager.then((u) => { if (!u) bildLager.delete(pfad); });
    }
    const u = await lager;
    if (u && img.dataset.api === pfad) img.src = u;
  }
  const bilderSuchen = (knoten) => {
    if (knoten.nodeType !== 1) return;
    if (knoten.matches && knoten.matches('img[data-api]')) bildSetzen(knoten);
    if (knoten.querySelectorAll) knoten.querySelectorAll('img[data-api]').forEach(bildSetzen);
  };
  new MutationObserver((liste) => {
    for (const m of liste) {
      if (m.type === 'attributes') bildSetzen(m.target);
      else m.addedNodes.forEach(bilderSuchen);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-api'] });

  // ---- Links auf Dateien des Programms (Belege, Unterlagen): holen und in einem neuen Tab zeigen
  document.addEventListener('click', async (e) => {
    const l = e.target.closest ? e.target.closest('a[href^="/api/"]') : null;
    if (!l) return;
    e.preventDefault();
    const laden = l.hasAttribute('download');
    const fenster = laden ? null : window.open('', '_blank');          // gleich beim Klick oeffnen, sonst sperrt der Browser das neue Fenster
    try {
      const r = await window.fetch(l.getAttribute('href'));
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))).fehler) || 'Datei nicht gefunden');
      const u = URL.createObjectURL(await r.blob());
      if (fenster) fenster.location.href = u;
      else {
        const a = document.createElement('a');
        a.href = u;
        if (laden) a.download = l.getAttribute('download') || 'Datei'; else { a.target = '_blank'; a.rel = 'noopener'; }
        document.body.appendChild(a); a.click(); a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(u), 120000);
    } catch (f) {
      if (fenster) fenster.close();
      if (typeof toast === 'function') toast('Die Datei lässt sich nicht öffnen: ' + f.message, true);
    }
  }, true);

  // ---- Akten aus der frueheren Fassung dieser Seite (lagen im einfachen Browser-Speicher) einmalig uebernehmen
  async function alteAktenHolen() {
    let alt = null;
    try { alt = JSON.parse(localStorage.getItem('insoDemoStand') || 'null'); } catch (_) { /* nichts da */ }
    if (!alt || !Array.isArray(alt.akten)) return;
    const eigene = alt.akten.filter((a) => a && !String(a.notiz || '').startsWith('Erfundene Beispielakte'));
    for (const a of eigene) {
      const kopie = Object.assign({}, a);
      delete kopie.id;
      await frage('POST', '/api/akten', 'application/json', new TextEncoder().encode(JSON.stringify(kopie)));
    }
    try { localStorage.setItem('insoDemoStandAlt', JSON.stringify(alt)); localStorage.removeItem('insoDemoStand'); } catch (_) { /* privater Modus */ }
  }
  const start = bereit.then(alteAktenHolen).then(() => {
    const el = lade();
    if (el) el.remove();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});   // Browser bitten, den Speicher nicht von selbst zu leeren
  });
  start.catch(() => {});

  return {
    bereit: start,
    online: !!angaben,
    beiGeholt(f) { geholtHoerer.push(f); },          // f(pfade): ein anderes Geraet hat diese Dateien geaendert, sie sind jetzt hier
    abmelden() { try { localStorage.removeItem('insoAblage'); } catch (_) { /* privater Modus */ } offen = false; location.reload(); },
    async sichern() { await start; const m = await sende({ art: 'sichern' }); if (m.fehler) throw new Error(m.fehler); return new Blob([m.daten], { type: 'application/zip' }); },
    async einspielen(datei) { await start; const m = await sende({ art: 'einspielen', daten: await datei.arrayBuffer() }); if (m.fehler) throw new Error(m.fehler); return m.zahl; },
  };
})();
