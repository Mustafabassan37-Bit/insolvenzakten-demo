'use strict';
/* Online-Ablage (laeuft im Portal-Kern): haelt den Datenordner des Programms mit der Ablage im Internet gleich
   (cloudflare/worker.js). Damit haengen die Akten an keinem einzelnen Geraet und an keinem Rechner im Buero.

   Vor dem Hochladen wird jede Datei hier im Browser verschluesselt (AES-256-GCM), auch ihr Name. Die Schluessel
   entstehen beim Anmelden aus dem Passwort (portal-index.html) und werden nie uebertragen. In der Ablage liegen
   nur unlesbare Daten.

   Abgleich je Datei: Die Ablage zaehlt fuer jede Datei einen Stand hoch. Dieses Geraet merkt sich, welchen Stand es
   zuletzt gesehen hat und wie die Datei da aussah (ablage-stand.json). Daraus ergibt sich, wer geaendert hat:
   nur dieses Geraet -> hochladen, nur ein anderes -> holen, beide -> die juengere Fassung gilt. */

const ABLAGE_ONLINE = (() => {
  const TEIL = 960000;                    // Zeichen je Teil, durch 4 teilbar (jedes Teil ist fuer sich gueltiges Base64)
  const AUSGENOMMEN = (p) => /\.tmp$/.test(p) || p === 'ki.json';
  const kodiert = new TextEncoder(), lesbar = new TextDecoder();

  let FS = null, datenOrt = '', standDatei = '', ort = '', anmeldung = '', kInhalt = null, kKennung = null;
  let aufGeraetSichern = null, melde = null, schluesselFertig = null;
  let aktiv = false, laeuft = null, nochmal = false, uhr = null;
  let stand = {}, verbunden = false;          // stand: Pfad -> { s: Stand in der Ablage, m: Aenderungszeit, g: Groesse, h: Pruefsumme }
  const kennungen = new Map();

  const ausHex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
  const zuHex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  function zuB64(bytes) {
    const aus = [];
    for (let i = 0; i < bytes.length; i += 24570) aus.push(btoa(String.fromCharCode.apply(null, bytes.subarray(i, i + 24570))));          // 24570 ist durch 3 teilbar
    return aus.join('');
  }
  function ausB64(text) {
    const roh = atob(text), b = new Uint8Array(roh.length);
    for (let i = 0; i < roh.length; i++) b[i] = roh.charCodeAt(i);
    return b;
  }

  async function verschluesseln(bytes) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kInhalt, bytes));
    const aus = new Uint8Array(12 + c.length);
    aus.set(iv); aus.set(c, 12);
    return aus;
  }
  const entschluesseln = async (bytes) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, kInhalt, bytes.subarray(12)));
  const pruefsumme = async (bytes) => zuHex(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 32);
  async function kennung(pfad) {          // unter dieser Kennung liegt die Datei in der Ablage - der Pfad selbst ist dort nicht zu lesen
    let k = kennungen.get(pfad);
    if (!k) { k = zuHex(await crypto.subtle.sign('HMAC', kKennung, kodiert.encode(pfad))).slice(0, 40); kennungen.set(pfad, k); }
    return k;
  }

  async function ruf(methode, pfad, koerper, typ) {
    const halt = new AbortController();
    const frist = setTimeout(() => halt.abort(), 90000);
    try {
      const kopf = { Authorization: 'Bearer ' + anmeldung };
      if (typ) kopf['Content-Type'] = typ;
      const r = await fetch(ort + pfad, { method: methode, cache: 'no-store', headers: kopf, body: koerper, signal: halt.signal });
      if (r.status === 401) throw Object.assign(new Error('Das Passwort gilt nicht mehr.'), { abgemeldet: true });
      return r;
    } finally { clearTimeout(frist); }
  }
  async function gut(r, was) {
    if (r.ok) return r;
    let text = '';
    try { text = (await r.json()).fehler || ''; } catch (_) { /* keine Auskunft */ }
    throw new Error(was + ': ' + (text || 'Fehler ' + r.status));
  }

  function dateien() {          // Pfad (ab dem Datenordner) -> { m, g }
    const aus = new Map();
    if (!FS.analyzePath(datenOrt).exists) return aus;
    (function geh(o, rel) {
      for (const n of FS.readdir(o)) {
        if (n === '.' || n === '..') continue;
        const st = FS.stat(o + '/' + n);
        if (FS.isDir(st.mode)) geh(o + '/' + n, rel + n + '/');
        else if (!AUSGENOMMEN(rel + n)) aus.set(rel + n, { m: st.mtime.getTime(), g: st.size });
      }
    })(datenOrt, '');
    return aus;
  }
  const sage = (zustand, mehr) => melde(Object.assign({ art: 'ablage', zustand }, mehr || {}));

  async function hochladen(p, vorher) {          // Ergebnis false: ein anderes Geraet war schneller, die naechste Runde entscheidet
    sage('laeuft');
    const voll = datenOrt + '/' + p, st = FS.stat(voll), bytes = FS.readFile(voll);
    const m = st.mtime.getTime(), g = st.size, h = await pruefsumme(bytes);
    const text = zuB64(await verschluesseln(bytes));
    const id = await kennung(p), fassung = zuHex(crypto.getRandomValues(new Uint8Array(16)));
    const teile = Math.max(1, Math.ceil(text.length / TEIL));
    for (let n = 0; n < teile; n++) {
      await gut(await ruf('PUT', `/ablage/teil?id=${id}&fassung=${fassung}&nr=${n}`, text.slice(n * TEIL, (n + 1) * TEIL), 'text/plain'), 'Hochladen');
    }
    const name = zuB64(await verschluesseln(kodiert.encode(JSON.stringify({ p, m }))));
    const r = await ruf('POST', '/ablage/fertig', JSON.stringify({ id, fassung, name, teile, groesse: bytes.length, vorher }), 'application/json');
    if (r.status === 409) return false;
    stand[p] = { s: (await (await gut(r, 'Hochladen')).json()).stand, m, g, h };
    return true;
  }

  async function holen(p, f) {
    sage('laeuft');
    const stuecke = [];
    let laenge = 0;
    for (let n = 0; n < f.teile; n++) {
      const r = await gut(await ruf('GET', `/ablage/teil?id=${f.id}&fassung=${f.fassung}&nr=${n}`), 'Holen');
      const b = ausB64(await r.text());
      stuecke.push(b); laenge += b.length;
    }
    const alles = new Uint8Array(laenge);
    let ab = 0;
    for (const b of stuecke) { alles.set(b, ab); ab += b.length; }
    const bytes = await entschluesseln(alles);
    const voll = datenOrt + '/' + p;
    FS.mkdirTree(voll.slice(0, voll.lastIndexOf('/')));
    FS.writeFile(voll, bytes);
    const st = FS.stat(voll);
    stand[p] = { s: f.stand, m: st.mtime.getTime(), g: st.size, h: await pruefsumme(bytes) };
  }

  async function nameLesen(f) {          // { p: Pfad, m: Aenderungszeit auf dem Geraet, das hochgeladen hat }
    const d = JSON.parse(lesbar.decode(await entschluesseln(ausB64(f.name))));
    const p = String(d.p || '');
    if (!p || p.startsWith('/') || p.includes('\\') || p.split('/').some((t) => !t || t === '.' || t === '..')) throw new Error('Unzulässiger Dateiname in der Ablage.');
    return { p, m: Number(d.m) || 0 };
  }

  /* Eine Runde Abgleich. Ergebnis: true, wenn ein anderes Geraet dazwischenkam und noch eine Runde noetig ist. */
  async function runde() {
    const fern = (await (await gut(await ruf('GET', '/ablage/liste'), 'Abgleich')).json()).dateien;
    const lokal = dateien();
    const zuPfad = new Map();
    for (const p of new Set([...lokal.keys(), ...Object.keys(stand)])) zuPfad.set(await kennung(p), p);
    const geholt = [], gesehen = new Set();
    let merken = false, dazwischen = false;
    const geaendert = async (p) => {          // hat dieses Geraet die Datei seit dem letzten Abgleich geaendert?
      const l = lokal.get(p), s = stand[p];
      if (!s) return true;
      if (l.m === s.m && l.g === s.g) return false;
      if (await pruefsumme(FS.readFile(datenOrt + '/' + p)) !== s.h) return true;
      s.m = l.m; s.g = l.g; merken = true;          // nur neu geschrieben, Inhalt gleich
      return false;
    };
    const hoch = async (p, vorher) => { if (await hochladen(p, vorher)) merken = true; else dazwischen = true; };

    for (const f of fern) {
      let p = zuPfad.get(f.id), name = null;
      if (!p) {
        if (f.weg) continue;
        name = await nameLesen(f); p = name.p;
        if (AUSGENOMMEN(p)) continue;
      }
      gesehen.add(p);
      const l = lokal.get(p), s = stand[p];

      if (f.weg) {                                   // ein Geraet hat die Datei geloescht
        if (l && s && !(await geaendert(p))) { FS.unlink(datenOrt + '/' + p); delete stand[p]; merken = true; geholt.push(p); }
        else if (l) await hoch(p, f.stand);          // hier inzwischen neu oder geaendert: bleibt
        else if (s) { delete stand[p]; merken = true; }
        continue;
      }
      if (s && s.s === f.stand) {                    // in der Ablage unveraendert
        if (!l) {                                    // hier geloescht
          const r = await ruf('POST', '/ablage/weg', JSON.stringify({ id: f.id, vorher: f.stand }), 'application/json');
          if (r.status === 409) dazwischen = true; else { await gut(r, 'Löschen'); delete stand[p]; merken = true; }
        } else if (await geaendert(p)) await hoch(p, f.stand);
        continue;
      }
      // in der Ablage neu oder von einem anderen Geraet geaendert
      if (l && (await geaendert(p))) {               // und hier auch: die juengere Fassung gilt
        name = name || await nameLesen(f);
        if (name.m === l.m && f.groesse === l.g) {   // dieselbe Datei (z. B. Abbruch nach dem Hochladen): nur merken
          stand[p] = { s: f.stand, m: l.m, g: l.g, h: await pruefsumme(FS.readFile(datenOrt + '/' + p)) }; merken = true;
          continue;
        }
        if (name.m < l.m) { await hoch(p, f.stand); continue; }
      }
      await holen(p, f); merken = true; geholt.push(p);
    }
    for (const p of lokal.keys()) if (!gesehen.has(p)) await hoch(p, 0);               // gibt es in der Ablage noch nicht
    for (const p of Object.keys(stand)) if (!gesehen.has(p) && !lokal.has(p)) { delete stand[p]; merken = true; }

    if (merken || !verbunden) {
      FS.writeFile(standDatei, JSON.stringify(stand));
      await aufGeraetSichern();
    }
    verbunden = true;
    if (geholt.length) sage('geholt', { pfade: geholt });
    return dazwischen;
  }

  async function los() {
    if (laeuft) { nochmal = true; return laeuft; }
    laeuft = (async () => {
      await schluesselFertig;
      let runden = 0;
      do {
        nochmal = false;
        try {
          if (await runde() && ++runden < 5) nochmal = true;
        } catch (f) {
          if (f.abgemeldet) { aktiv = false; sage('abgemeldet'); return; }
          sage('aus', { text: String((f && f.message) || f).slice(0, 200) });
          clearTimeout(uhr); uhr = setTimeout(los, 20000);          // spaeter von selbst noch einmal
          return;
        }
      } while (nochmal);
      sage('aktuell');
    })();
    try { await laeuft; } finally { laeuft = null; }
  }

  return {
    einrichten(fs, ordner, angaben, sichern, senden) {
      FS = fs; datenOrt = ordner + '/daten'; standDatei = ordner + '/ablage-stand.json';
      ort = angaben.o; anmeldung = angaben.a; aufGeraetSichern = sichern; melde = senden;
      schluesselFertig = Promise.all([
        crypto.subtle.importKey('raw', ausHex(angaben.i), 'AES-GCM', false, ['encrypt', 'decrypt']),
        crypto.subtle.importKey('raw', ausHex(angaben.k), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
      ]).then(([a, b]) => { kInhalt = a; kKennung = b; });
      try { stand = JSON.parse(FS.readFile(standDatei, { encoding: 'utf8' })); verbunden = true; } catch (_) { stand = {}; verbunden = false; }
      aktiv = true;
    },
    /* Erster Abgleich beim Start. Dauert er lange (viele Unterlagen auf einem neuen Geraet), geht das Programm nach
       zwei Minuten schon auf, der Rest kommt im Hintergrund nach. */
    erster() { return Promise.race([los(), new Promise((ok) => setTimeout(ok, 120000))]); },
    /* Anschrift-Suche: Anfrage des Programms an die Ablage, die den KI-Schluessel haelt. Das Programm (Python) kann
       nicht warten wie eine Seite, deshalb hier ausnahmsweise eine Anfrage, die den Kern anhaelt, bis die Antwort da ist.
       Ergebnis als Text: { status, text } - status 0 heisst keine Verbindung. */
    ki(methode, pfad, koerper) {
      if (!aktiv || !ort) return JSON.stringify({ status: 0 });
      try {
        const x = new XMLHttpRequest();
        x.open(methode, ort + pfad, false);
        x.setRequestHeader('Authorization', 'Bearer ' + anmeldung);
        if (koerper) x.setRequestHeader('Content-Type', 'application/json');
        // Eine abgeholte E-Mail kommt Byte fuer Byte als Text an (eingang.py): jedes Byte ein Zeichen
        if (pfad === '/ablage/eingang/hole') x.overrideMimeType('text/plain; charset=x-user-defined');
        x.send(koerper || null);
        return JSON.stringify({ status: x.status, text: x.responseText });
      } catch (_) { return JSON.stringify({ status: 0 }); }
    },
    anstossen(sofort) {
      if (!aktiv) return;
      if (laeuft) { nochmal = true; return; }
      clearTimeout(uhr); uhr = setTimeout(los, sofort ? 0 : 300);
    },
  };
})();
