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
  let laeuft = false;          // erst nach dem Start; davor laedt sich die Seite bei einem Fehler selbst noch einmal (portal-index.html)
  const nochmal = () => !laeuft && !!window.startNochmal && window.startNochmal();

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
    else if (m.art === 'bereit') { laeuft = true; try { sessionStorage.removeItem('insoStart'); } catch (_) { /* privater Modus */ } fertig(); }
    else if (m.art === 'kaputt') { if (nochmal()) return; zeige('Das Programm konnte nicht gestartet werden: ' + m.text + ' Bitte die Seite neu laden.', true); kaputt(new Error(m.text)); }
    else if (m.art === 'antwort') { const ok = wartend.get(m.id); wartend.delete(m.id); if (ok) ok(m); }
    else if (m.art === 'ablage') ablageMeldung(m);
  };

  // ---- Online-Ablage: Anzeige unten links, Nachfragen nach Aenderungen anderer Geraete
  let offen = false, anzeige = null;          // offen: es gibt Aenderungen, die noch nicht in der Online-Ablage sind
  const geholtHoerer = [];
  let wartenAufAblage = [];
  // wartet, bis alles online gespeichert ist, hoechstens ms Millisekunden -> true, wenn es geklappt hat
  const gesichert = (ms) => new Promise((ok) => {
    const fertig = (gut) => { clearTimeout(uhr); ok(gut); }, uhr = setTimeout(() => ok(false), ms);
    wartenAufAblage.push(fertig);
  });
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
    if (m.zustand === 'aktuell' || m.zustand === 'aus') { const l = wartenAufAblage; wartenAufAblage = []; l.forEach((f) => f(m.zustand === 'aktuell')); }
    if (m.zustand === 'aktuell') { offen = false; zeigeAblage('aktuell', 'Online gespeichert', 'Alle Akten liegen verschlüsselt in der Online-Ablage und sind auf jedem Gerät da, auf dem Sie sich anmelden.'); }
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
  kern.onerror = (e) => { if (nochmal()) return; zeige('Das Programm konnte nicht gestartet werden. Bitte die Seite neu laden. (' + (e.message || 'Fehler beim Laden') + ')', true); kaputt(new Error(e.message)); };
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
  // Kaestchen- und Tabellenlinien (Vordrucke, Bescheide mit Tabellen) stoeren die Texterkennung: Woerter direkt neben
  // einer Linie werden uebersehen oder mit ihr verlesen. Lange duenne Striche werden deshalb vor dem Lesen entfernt.
  // Grauen oder ungleichmaessig hellen Hintergrund auf Weiss ziehen: In grau hinterlegten Tabellenfeldern (Bescheide) und auf
  // schattigen Fotos liest die Texterkennung sonst fast nichts. Der Hintergrund wird Kachel fuer Kachel geschaetzt.
  function hellerHintergrund(bild) {
    const B = bild.width, H = bild.height, p = bild.data, n = B * H;
    const K = Math.max(16, Math.round(Math.max(B, H) / 100)), nx = Math.ceil(B / K), ny = Math.ceil(H / K);
    const grau = new Uint8Array(n);
    for (let i = 0; i < n; i++) grau[i] = (p[4 * i] * 77 + p[4 * i + 1] * 150 + p[4 * i + 2] * 29) >> 8;
    const roh = new Float32Array(nx * ny), hg = new Float32Array(nx * ny), hist = new Uint32Array(64);
    for (let ty = 0; ty < ny; ty++) for (let tx = 0; tx < nx; tx++) {
      hist.fill(0);
      const y1 = Math.min(H, (ty + 1) * K), x1 = Math.min(B, (tx + 1) * K);
      let anzahl = 0;
      for (let y = ty * K; y < y1; y++) for (let x = tx * K; x < x1; x++) { hist[grau[y * B + x] >> 2]++; anzahl++; }
      let k = 63, summe = hist[63];
      while (k > 0 && summe < anzahl * 0.12) summe += hist[--k];          // das hellste Achtel der Kachel ist Papier
      roh[ty * nx + tx] = k * 4 + 2;
    }
    for (let ty = 0; ty < ny; ty++) for (let tx = 0; tx < nx; tx++) {          // glaetten
      let su = 0, z = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const yy = ty + a, xx = tx + b;
        if (yy >= 0 && yy < ny && xx >= 0 && xx < nx) { su += roh[yy * nx + xx]; z++; }
      }
      hg[ty * nx + tx] = su / z;
    }
    for (let y = 0; y < H; y++) {
      const fy = Math.min(ny - 1, Math.max(0, (y + 0.5) / K - 0.5)), ya = Math.floor(fy), yb = Math.min(ny - 1, ya + 1), wy = fy - ya;
      for (let x = 0; x < B; x++) {
        const fx = Math.min(nx - 1, Math.max(0, (x + 0.5) / K - 0.5)), xa = Math.floor(fx), xb = Math.min(nx - 1, xa + 1), wx = fx - xa;
        const h = (hg[ya * nx + xa] * (1 - wx) + hg[ya * nx + xb] * wx) * (1 - wy) + (hg[yb * nx + xa] * (1 - wx) + hg[yb * nx + xb] * wx) * wy;
        if (h < 90) continue;                         // dunkle Flaeche (helle Schrift auf dunklem Balken): so lassen
        const i = y * B + x, v = grau[i] / h;
        p[4 * i] = p[4 * i + 1] = p[4 * i + 2] = v <= 0.5 ? 0 : v >= 0.9 ? 255 : Math.round((v - 0.5) * 637.5);
      }
    }
  }
  function ohneLinien(bild) {
    const B = bild.width, H = bild.height, p = bild.data, n = B * H;
    const d = new Uint8Array(n);
    for (let i = 0; i < n; i++) d[i] = ((p[4 * i] * 77 + p[4 * i + 1] * 150 + p[4 * i + 2] * 29) >> 8) < 205 ? 1 : 0;
    const MIN = Math.round(Math.max(B, H) * 0.03), DICK = Math.max(5, Math.round(Math.max(B, H) * 0.003)), R = 3;
    const weg = new Uint8Array(n);
    const mitte = (a) => a.sort((x, y) => x - y)[a.length >> 1];
    let linien = 0;
    for (let y = 1; y < H - 1; y++) {               // waagerecht
      const z = y * B;
      let s = -1;
      for (let x = 0; x <= B; x++) {
        if (x < B && (d[z + x] || d[z - B + x] || d[z + B + x])) { if (s < 0) s = x; continue; }
        if (s >= 0 && x - s >= MIN) {
          const dicken = [];
          for (let k = 1; k <= 7; k++) {
            const c = s + Math.floor((x - s) * k / 8);
            let o = 0, u = 0;
            while (o < 40 && y - o - 1 >= 0 && d[(y - o - 1) * B + c]) o++;
            while (u < 40 && y + u + 1 < H && d[(y + u + 1) * B + c]) u++;
            dicken.push(o + u + d[z + c]);
          }
          if (mitte(dicken) <= DICK) { linien++; for (let k = s; k < x; k++) for (let r = -R; r <= R; r++) { const yy = y + r; if (yy >= 0 && yy < H) weg[yy * B + k] = 1; } }
        }
        s = -1;
      }
    }
    for (let x = 1; x < B - 1; x++) {               // senkrecht
      let s = -1;
      for (let y = 0; y <= H; y++) {
        if (y < H && (d[y * B + x] || d[y * B + x - 1] || d[y * B + x + 1])) { if (s < 0) s = y; continue; }
        if (s >= 0 && y - s >= MIN) {
          const dicken = [];
          for (let k = 1; k <= 7; k++) {
            const c = s + Math.floor((y - s) * k / 8);
            let l = 0, r = 0;
            while (l < 40 && x - l - 1 >= 0 && d[c * B + x - l - 1]) l++;
            while (r < 40 && x + r + 1 < B && d[c * B + x + r + 1]) r++;
            dicken.push(l + r + d[c * B + x]);
          }
          if (mitte(dicken) <= DICK) { linien++; for (let k = s; k < y; k++) for (let r = -R; r <= R; r++) { const xx = x + r; if (xx >= 0 && xx < B) weg[k * B + xx] = 1; } }
        }
        s = -1;
      }
    }
    if (linien) for (let i = 0; i < n; i++) if (weg[i] && d[i]) p[4 * i] = p[4 * i + 1] = p[4 * i + 2] = 255;
    return linien;
  }
  async function bildOhneLinien(png) {
    const roh = new Blob([png], { type: 'image/png' });
    try {
      const b = await createImageBitmap(roh);
      const c = document.createElement('canvas');
      c.width = b.width; c.height = b.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(b, 0, 0);
      if (b.close) b.close();
      const d = g.getImageData(0, 0, c.width, c.height);
      hellerHintergrund(d);
      ohneLinien(d);
      g.putImageData(d, 0, 0);
      return await new Promise((ok) => c.toBlob((x) => ok(x || roh), 'image/png'));
    } catch (_) { return roh; }                       // kein Canvas, Bild zu gross: dann eben mit Linien lesen
  }
  const MUELL = /^[|\[\]=_—~]+$/;                     // Reste von Linien, die als Zeichen gelesen wurden
  async function durchgang(w, bild, psm, mindestens = 20) {
    await w.setParameters({ tessedit_pageseg_mode: psm });
    const { data } = await w.recognize(bild, {}, { text: false, tsv: true });
    const woerter = [];
    for (const zeile of String(data.tsv || '').split('\n')) {
      const t = zeile.split('\t');                  // Ebene, Seite, Block, Absatz, Zeile, Wort, links, oben, Breite, Hoehe, Sicherheit, Text
      if (t[0] !== '5' || !t[11] || !t[11].trim() || +t[10] < mindestens || MUELL.test(t[11].trim())) continue;
      const x = +t[6], y = +t[7];
      woerter.push([t[11].trim(), x, y, x + +t[8], y + +t[9], +t[10]]);
    }
    return woerter;
  }
  // Vordrucke: zwei Lesedurchgaenge mit unterschiedlicher Seitenaufteilung - jeder uebersieht andere Woerter. (Bei Briefen
  // bringt der zweite Durchgang auch Stoerendes hinein, etwa das Logo oder Ziffern eines Frankieraufdrucks neben der Anschrift.) Der erste gilt;
  // aus dem zweiten kommt dazu, was an einer noch leeren Stelle steht, und ersetzt, was dort deutlich sicherer gelesen wurde.
  function vereint(a, b) {
    const aus = a.map((w) => w.slice());
    for (const w of b) {
      const fl = Math.max(1, (w[3] - w[1]) * (w[4] - w[2]));
      const treffer = [];
      for (let i = 0; i < aus.length; i++) {
        const v = aus[i];
        const bx = Math.min(w[3], v[3]) - Math.max(w[1], v[1]), by = Math.min(w[4], v[4]) - Math.max(w[2], v[2]);
        if (bx > 0 && by > 0 && bx * by > 0.3 * Math.min(fl, Math.max(1, (v[3] - v[1]) * (v[4] - v[2])))) treffer.push(i);
      }
      if (!treffer.length) { if (w[5] >= 30) aus.push(w.slice()); continue; }
      if (treffer.length === 1) {
        const v = aus[treffer[0]], verh = (w[3] - w[1]) / Math.max(1, v[3] - v[1]);
        if (w[5] > v[5] + 15 && verh > 0.75 && verh < 1.33) aus[treffer[0]] = w.slice();
      }
    }
    return aus.map((w) => w.slice(0, 5));
  }
  let lesefolge = Promise.resolve();                  // die Texterkennung liest ein Bild nach dem anderen
  function lies(png, art) {
    const zweimal = art === 'g';
    const lauf = lesefolge.then(async () => {
      const w = await leserStarten();
      if (art === 'k') {                              // vorbereitetes Blatt mit den Feldern eines Ausweises (ausweisbild.py): schon schwarz auf weiss, Zeile unter Zeile
        const woerter = await durchgang(w, new Blob([png], { type: 'image/png' }), '6', 0);
        await w.setParameters({ tessedit_pageseg_mode: PSM });
        return woerter.map((x) => x.slice(0, 5));
      }
      const bild = await bildOhneLinien(png);
      const erster = await durchgang(w, bild, PSM);
      let zweiter = [];
      if (!zweimal) return erster.map((x) => x.slice(0, 5));
      try { zweiter = await durchgang(w, bild, '3'); } catch (_) { /* dann gilt der erste Durchgang */ }
      await w.setParameters({ tessedit_pageseg_mode: PSM });
      return vereint(erster, zweiter);
    });
    lesefolge = lauf.catch(() => {});
    return lauf;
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
        for (const [kennung, png] of Object.entries(m.ocr)) ergebnisse[kennung] = await lies(png, kennung[0]);          // 'g': Vordruck, 'k': Ausweisfelder (portal.py)
      } catch (f) {
        return antwortFehler(500, 'Die Texterkennung ist fehlgeschlagen: ' + f.message);
      }
      kern.postMessage({ art: 'ocr', ergebnisse });
    }
    return antwortFehler(500, 'Die Texterkennung kam zu keinem Ende.');
  }
  const antwortFehler = (status, text) => new Response(JSON.stringify({ fehler: text }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

  // ---- Upload-Link fuer Mandanten: Was darueber ankommt, liegt in der Online-Ablage und nicht bei den Akten (portal-mandant.js)
  const programm = async (methode, pfad, d) => {
    const r = await frage(methode, pfad, 'application/json', d ? new TextEncoder().encode(JSON.stringify(d)) : null);
    if (methode !== 'GET' && r.ok) offen = true;
    return r;
  };
  const mandant = angaben && window.mandantFern && window.crypto && crypto.subtle
    ? window.mandantFern({ ort: angaben.o, anmeldung: angaben.a, netz: echt, programm, gesichert, neu: () => { if (typeof ulHolen === 'function') ulHolen(); } }) : null;

  window.fetch = async (ziel, opt = {}) => {
    const adresse = typeof ziel === 'string' ? ziel : (ziel && ziel.url) || String(ziel);
    if (!adresse.startsWith('/api/')) return echt(ziel, opt);
    const methode = (opt.method || 'GET').toUpperCase();
    const kopf = opt.headers || {};
    let koerper = opt.body;
    if (typeof koerper === 'string') koerper = new TextEncoder().encode(koerper);
    else if (koerper instanceof Blob) koerper = new Uint8Array(await koerper.arrayBuffer());
    const pfad = new URL(adresse, 'http://127.0.0.1').href.slice('http://127.0.0.1'.length);       // sauber kodiert, ASCII
    if (pfad.startsWith('/api/ausweis')) leserStarten().catch(() => {});       // Ausweisfotos brauchen immer die Texterkennung: schon laden, waehrend das Programm die Bilder vorbereitet
    await start.catch(() => {});          // erst die Uebernahme alter Akten abwarten; scheitert der Start, meldet es frage()
    const vonMandant = mandant && await mandant.anfrage(methode, pfad, koerper || null);
    if (vonMandant) return vonMandant;
    const r = await frage(methode, pfad, kopf['Content-Type'] || kopf['content-type'] || '', koerper || null);
    if (angaben && methode !== 'GET' && r.ok) offen = true;          // bis die Online-Ablage den Stand hat (Meldung "aktuell")
    if (pfad === '/api/status' && r.ok) return new Response(JSON.stringify(Object.assign(await r.json(), { portal: true, mandantenlink: !!mandant })), { headers: { 'Content-Type': 'application/json' } });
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
    try { if (fenster) fenster.document.body.textContent = 'Wird geöffnet …'; } catch (_) { /* dann bleibt das Fenster so lange leer */ }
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
