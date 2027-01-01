'use strict';
/* Upload-Link fuer Mandanten, Seite des Bueros (nur Fassung im Browser).

   Was der Mandant ueber seinen Link hochlaedt, liegt in einem eigenen Speicher der Online-Ablage (cloudflare/mandant.js) und
   nicht bei den Akten: Die haelt jedes Geraet vollstaendig vor, Handyfotos wuerden sie schnell fuellen. Alles ist dort
   verschluesselt. Oeffnen laesst es sich nur mit dem Schluessel des Links, und der steht allein in der Akte
   (unterlagen.py, link_<Kennung>.json).

   Dieses Skript legt Links an, holt die Liste der hochgeladenen Dateien, mischt sie unter die Unterlagen der Akte und
   entschluesselt eine Datei erst dann, wenn sie gebraucht wird (ansehen, auslesen). portal.js fragt hier zuerst nach:
   anfrage(...) beantwortet, was mit diesen Dateien zu tun hat, und gibt sonst null zurueck - dann antwortet das Programm.

   Die Verschluesselung muss genau zu web/mandant.html passen; geprueft wird beides mit pruefung/werkzeug/mandantenlink.mjs. */

window.mandantFern = (b) => {          // b: { ort, anmeldung, netz, programm, gesichert, neu } - siehe portal.js
  const C = crypto.subtle, kodiert = new TextEncoder(), lesbar = new TextDecoder();
  const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
  const TAGE = 14, NACHSEHEN = 45000, NACHSEHEN_OFFEN = 12000;
  const LESEN_MAX = 42e6;              // Bytes, die auf einmal an das Programm gehen
  const LAGER_MAX = 40e6;              // zuletzt geoeffnete Dateien bleiben bis zu dieser Menge im Arbeitsspeicher
  const ZEICHEN = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';          // ohne 0 O o 1 I l
  const TYPEN = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  const FERN = /^fern-([0-9a-f]{32})\.([a-z]{3,4})$/;

  const hex = (x) => [...new Uint8Array(x)].map((n) => n.toString(16).padStart(2, '0')).join('');
  const zufall = (n) => crypto.getRandomValues(new Uint8Array(n));
  const ausB64 = (t) => Uint8Array.from(atob(t), (z) => z.charCodeAt(0));
  function zuB64(x) {
    const aus = [];
    for (let i = 0; i < x.length; i += 24570) aus.push(btoa(String.fromCharCode.apply(null, x.subarray(i, i + 24570))));          // 24570 ist durch 3 teilbar
    return aus.join('');
  }
  const antwort = (status, daten) => new Response(JSON.stringify(daten), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  const sauber = (t, laenge) => String(t === undefined || t === null ? '' : t).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, laenge);
  const ortszeit = (ms) => { const d = new Date(ms), z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; };
  const seitenadresse = (geheim) => `${b.ort}/u/#${geheim}`;

  // ---------------------------------------------------------------- Stand
  let akten = new Map();               // Kennung des Links -> { akte, e: Eintrag mit Schluessel }
  let korb = [];                       // Links, deren Akte im Papierkorb liegt: [{ id, eintrag }]
  let hier = {};                       // was im Programm selbst liegt (im Buero eingelesene Unterlagen), je Akte
  let geladen = false;
  let stand = 0, links = new Map(), dateien = new Map(), grenze = 0;          // zuletzt gemeldet: Link -> Angaben, Link -> Dateien
  let geholt = 0, laeuft = null, fehler = '', abgemeldet = false;
  const klar = new Map();              // Datei -> entschluesselte Angaben
  const schluessel = new Map();        // Link -> privater Schluessel
  const lager = new Map();             // Datei -> Inhalt

  async function ruf(methode, pfad, d) {
    const halt = new AbortController(), frist = setTimeout(() => halt.abort(), 60000);
    let r;
    try {
      const kopf = { Authorization: 'Bearer ' + b.anmeldung };
      if (d) kopf['Content-Type'] = 'application/json';
      r = await b.netz(b.ort + '/ablage/mandant/' + pfad, { method: methode, cache: 'no-store', headers: kopf, body: d ? JSON.stringify(d) : undefined, signal: halt.signal });
    } catch (_) { throw new Error('Keine Verbindung zur Online-Ablage. Bitte gleich noch einmal versuchen.'); } finally { clearTimeout(frist); }
    if (r.ok) return r;
    if (r.status === 401) abgemeldet = true;          // das Passwort wurde geaendert; neu angemeldet wird ueber den Abgleich der Akten
    const j = await r.json().catch(() => ({}));
    throw Object.assign(new Error(j.fehler || 'Die Online-Ablage antwortet nicht (Fehler ' + r.status + ').'), { status: r.status });
  }

  // Eintraege (mit den Schluesseln) aus den Akten lesen
  async function eintraegeHolen() {
    const r = await b.programm('GET', '/api/unterlagen/fern');
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).fehler || 'Die Unterlagen lassen sich nicht lesen.');
    const j = await r.json();
    akten = new Map();
    for (const [akte, liste] of Object.entries(j.akten)) for (const e of liste) akten.set(e.id, { akte, e });
    korb = j.papierkorb;
    hier = j.hier;
    geladen = true;
    return j.hier;
  }

  // Nachsehen, was es Neues gibt. Die Ablage nennt immer alle Links, aber nur die Dateien der Links, an denen sich etwas geaendert hat.
  async function einmalNachsehen() {
    let neues = false;
    try {
      let j = await (await ruf('GET', 'liste?seit=' + stand)).json();
      if (!j.gleich && j.stand < stand) { stand = 0; dateien.clear(); j = await (await ruf('GET', 'liste?seit=0')).json(); }
      if (!j.gleich) {
        const je = new Map();
        for (const d of j.dateien) { if (!je.has(d.link)) je.set(d.link, []); je.get(d.link).push(d); }
        for (const l of j.links) if (l.stand > stand || !dateien.has(l.id)) dateien.set(l.id, je.get(l.id) || []);
        links = new Map(j.links.map((l) => [l.id, l]));
        for (const id of [...dateien.keys()]) if (!links.has(id)) dateien.delete(id);
        stand = j.stand; grenze = j.grenze; neues = true;
      }
      if (fehler) { fehler = ''; neues = true; }
      // Liegt die Akte im Papierkorb, soll ueber ihren Link niemand mehr etwas hochladen
      const zu = korb.map((k) => k.id).filter((id) => links.has(id) && !links.get(id).gesperrt);
      if (zu.length) { await ruf('POST', 'aendern', { links: zu.slice(0, 500), gesperrt: true }); zu.forEach((id) => { links.get(id).gesperrt = 1; }); }
    } catch (f) { if (!fehler) neues = true; fehler = f.message; }
    geholt = Date.now();
    return neues;
  }
  function nachsehen() {
    if (!laeuft) laeuft = einmalNachsehen().finally(() => { laeuft = null; });
    return laeuft;
  }
  async function frisch() { if (laeuft) await laeuft; await nachsehen(); }          // nach eigenen Aenderungen: der Stand von danach

  // ---------------------------------------------------------------- Verschluesselung (Gegenstueck zu web/mandant.html)
  async function ableiten(roh, wofuer) {
    const k = await C.importKey('raw', roh, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(await C.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: kodiert.encode(wofuer) }, k, 256));
  }
  const zaehlwert = (n) => { const x = new Uint8Array(12); new DataView(x.buffer).setUint32(8, n); return x; };
  async function dateiSchluessel(link, d) {
    if (!schluessel.has(link)) schluessel.set(link, C.importKey('jwk', akten.get(link).e.privat, ECDH, false, ['deriveBits']));
    const roh = ausB64(d.angaben);
    const offen = await C.importKey('raw', roh.subarray(0, 65), ECDH, false, []);
    const gemeinsam = new Uint8Array(await C.deriveBits({ name: 'ECDH', public: offen }, await schluessel.get(link), 256));
    return { k: await C.importKey('raw', await ableiten(gemeinsam, 'mandantenlink-datei'), 'AES-GCM', false, ['decrypt']), rest: roh.subarray(65) };
  }
  const auf = (k, d, n, was, daten) => C.decrypt({ name: 'AES-GCM', iv: zaehlwert(n), additionalData: kodiert.encode(`${d.id}|${was}|${d.teile}`) }, k, daten);

  // Name, Listenpunkt und Seite einer Datei. Die Angaben kommen vom Handy des Mandanten: nur uebernehmen, was die erwartete Form hat.
  async function angaben(link, d) {
    if (klar.has(d.id)) return klar.get(d.id);
    let erg;
    try {
      const { k, rest } = await dateiSchluessel(link, d);
      const a = JSON.parse(lesbar.decode(await auf(k, d, 0, 'angaben', rest)));
      const name = sauber(String(a.name || '').split(/[\\/]/).pop(), 120), endung = (/\.([A-Za-z]{3,4})$/.exec(name) || [])[1];
      const punkte = akten.get(link).e.punkte.length, ganz = (x, von, bis) => Number.isInteger(x) && x >= von && x <= bis;
      if (!endung || !TYPEN[endung.toLowerCase()]) throw new Error('Dateiart');
      erg = { name, endung: endung.toLowerCase(), groesse: ganz(a.groesse, 1, 26e6) ? a.groesse : d.groesse, punkt: ganz(a.punkt, 0, punkte - 1) ? a.punkt : -1,
        gruppe: /^[a-z0-9]{1,20}$/.test(a.gruppe || '') ? a.gruppe : d.id.slice(0, 20), seite: ganz(a.seite, 1, 400) ? a.seite : 1, gemischt: a.gemischt === true };
    } catch (_) { erg = { kaputt: true, name: 'Datei, die sich nicht öffnen lässt', endung: 'pdf', groesse: d.groesse, punkt: -1, gruppe: d.id.slice(0, 20), seite: 1, gemischt: false }; }
    klar.set(d.id, erg);
    return erg;
  }

  // Passt der Inhalt zur Endung? Was hier geoeffnet wird, kommt von ausserhalb des Bueros.
  function typPasst(endung, x) {
    const k = String.fromCharCode.apply(null, x.subarray(0, 1024));
    if (endung === 'pdf') return k.includes('%PDF-');
    if (endung === 'png') return k.startsWith('\x89PNG\r\n\x1a\n');
    if (endung === 'webp') return k.startsWith('RIFF') && k.slice(8, 12) === 'WEBP';
    return k.startsWith('\xff\xd8\xff');
  }
  function finde(name) {          // Dateiname der Oberflaeche -> { link, d }
    const id = (FERN.exec(name) || [])[1];
    for (const [link, liste] of dateien) { const d = akten.has(link) && liste.find((x) => x.id === id); if (d) return { link, d }; }
    throw Object.assign(new Error('Die Datei ist nicht mehr da.'), { status: 404 });
  }
  async function inhalt(name) {          // -> { daten, endung }
    const { link, d } = finde(name), a = await angaben(link, d);
    if (a.kaputt) throw new Error('Diese Datei lässt sich nicht öffnen.');
    if (lager.has(d.id)) { const x = lager.get(d.id); lager.delete(d.id); lager.set(d.id, x); return { daten: x, endung: a.endung }; }
    const { k } = await dateiSchluessel(link, d), teile = new Array(d.teile);
    let naechster = 0;
    const holer = async () => {
      while (naechster < d.teile) {
        const n = naechster++;
        const roh = await (await ruf('GET', `teil?link=${link}&datei=${d.id}&nr=${n}`)).arrayBuffer();
        try { teile[n] = new Uint8Array(await auf(k, d, n + 1, n, roh)); } catch (_) { throw new Error('Diese Datei lässt sich nicht öffnen.'); }
      }
    };
    await Promise.all([holer(), holer(), holer(), holer()]);
    const daten = new Uint8Array(teile.reduce((s, t) => s + t.length, 0));
    let ab = 0;
    for (const t of teile) { daten.set(t, ab); ab += t.length; }
    if (!typPasst(a.endung, daten)) throw new Error('Die Datei ist beschädigt oder kein Foto bzw. PDF.');
    lager.set(d.id, daten);
    let summe = [...lager.values()].reduce((s, x) => s + x.length, 0);
    for (const [id, x] of lager) { if (summe <= LAGER_MAX || id === d.id) break; lager.delete(id); summe -= x.length; }
    return { daten, endung: a.endung };
  }
  async function kleiner(x) {          // sehr viele Fotos auf einmal: etwas kleiner, damit sie zusammen gelesen werden koennen
    if (x.endung === 'pdf') return x;
    const bild = await createImageBitmap(new Blob([x.daten], { type: TYPEN[x.endung] })), c = document.createElement('canvas');
    const f = Math.min(1, 2200 / Math.max(bild.width, bild.height));
    c.width = Math.round(bild.width * f); c.height = Math.round(bild.height * f);
    c.getContext('2d').drawImage(bild, 0, 0, c.width, c.height);
    if (bild.close) bild.close();
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.7));
    return blob && blob.size < x.daten.length ? { daten: new Uint8Array(await blob.arrayBuffer()), endung: 'jpg' } : x;
  }

  // ---------------------------------------------------------------- Liste fuer die Oberflaeche
  async function liste() {
    const erg = await eintraegeHolen();          // gehoert nur diesem Aufruf: Zwei gleichzeitige wuerden sonst alles doppelt eintragen
    if ((akten.size || korb.length) && !abgemeldet) {
      const offen = location.hash.split('/')[3] === 'unterlagen';
      if (!geholt) await Promise.race([nachsehen(), new Promise((ok) => setTimeout(ok, 3000))]);          // beim Start gleich mit dem aktuellen Stand
      else if (Date.now() - geholt > (offen ? NACHSEHEN_OFFEN : NACHSEHEN)) nachsehen().then((neues) => { if (neues) b.neu(); });
    }
    const jetzt = Date.now();
    for (const [id, { akte, e }] of akten) {
      const l = links.get(id);
      if (!l && !fehler && geholt) continue;          // ein anderes Geraet hat den Link gerade entfernt
      const a = erg[akte] || (erg[akte] = { anforderungen: [], dateien: [] });
      if (!l) { a.unbekannt = true; continue; }          // es gibt einen Link, aber ohne Verbindung keine Auskunft dazu
      const meine = dateien.get(id) || [];
      a.anforderungen.push({ token: id, fern: true, adresse: seitenadresse(e.geheim), punkte: e.punkte, hinweis: e.hinweis, erstellt: e.erstellt, bis: ortszeit(l.bis).slice(0, 10),
        gesperrt: !!l.gesperrt, abgelaufen: l.bis < jetzt, anzahl: meine.length, groesse: l.groesse });
      for (const d of meine) {
        const x = await angaben(id, d);
        a.dateien.push(Object.assign({ datei: `fern-${d.id}.${x.endung}`, name: x.name, groesse: x.groesse, zeit: ortszeit(d.zeit), token: id, punkt: x.punkt, gruppe: x.gruppe, seite: x.seite, gesehen: !!d.gesehen, fern: true },
          x.gemischt ? { gemischt: true } : {}, d.gelesen ? { gelesen: true } : {}, x.kaputt ? { kaputt: true } : {}));
      }
    }
    for (const a of Object.values(erg)) {
      a.anforderungen.sort((x, y) => (x.erstellt < y.erstellt ? -1 : x.erstellt > y.erstellt ? 1 : 0));
      a.dateien.sort((x, y) => (x.zeit < y.zeit ? -1 : x.zeit > y.zeit ? 1 : 0));
    }
    if (akten.size || korb.length) {
      const weg = korb.filter((k) => links.has(k.id)), summe = (x) => x.reduce((s, l) => s + l.groesse, 0);
      erg._fern = { fehler, belegt: Math.round(summe([...links.values()]) / 1e5) * 1e5, grenze, korb: weg.length, korbGroesse: summe(weg.map((k) => links.get(k.id))) };
    }
    return antwort(200, erg);
  }

  // ---------------------------------------------------------------- Neuer Link
  function zufallswort(laenge) {
    const aus = [], grenzwert = 256 - (256 % ZEICHEN.length);
    while (aus.length < laenge) for (const x of zufall(64)) if (x < grenzwert && aus.length < laenge) aus.push(ZEICHEN[x % ZEICHEN.length]);
    return aus.join('');
  }
  async function anlegen(d) {
    const punkte = (Array.isArray(d.punkte) ? d.punkte : []).map((p) => sauber(p, 120)).filter(Boolean).slice(0, 40), hinweis = sauber(d.hinweis, 400), s = d.seite || {};
    if (!punkte.length && !hinweis) return antwort(400, { fehler: 'Bitte mindestens eine Unterlage auswählen oder einen Hinweis eintragen.' });
    const id = hex(zufall(16)), geheim = zufallswort(32), roh = kodiert.encode(geheim), iv = zufall(12);
    const paar = await C.generateKey(ECDH, true, ['deriveBits']);
    const privat = await C.exportKey('jwk', paar.privateKey), offen = new Uint8Array(await C.exportKey('raw', paar.publicKey));
    const anmeldung = hex(await ableiten(roh, 'mandantenlink-anmeldung'));          // der Server bekommt davon nur die Pruefsumme
    const k = await C.importKey('raw', await ableiten(roh, 'mandantenlink-seite'), 'AES-GCM', false, ['encrypt']);
    const seite = { schluessel: zuB64(offen), kanzlei: sauber(s.kanzlei, 160), telefon: sauber(s.telefon, 60), logo: /^data:image\/(png|jpeg);base64,/.test(s.logo || '') ? s.logo : '',
      punkte, hinweis, datenschutz: String(s.datenschutz || '').trim().slice(0, 12000) };
    const zu = new Uint8Array(await C.encrypt({ name: 'AES-GCM', iv }, k, kodiert.encode(JSON.stringify(seite)))), alles = new Uint8Array(12 + zu.length);
    alles.set(iv); alles.set(zu, 12);
    const bis = Date.now() + TAGE * 86400000;
    await ruf('POST', 'link', { id, anmeldung: hex(await C.digest('SHA-256', kodiert.encode(anmeldung))), seite: zuB64(alles), bis });
    const r = await b.programm('POST', '/api/unterlagen/fern', { akte: d.akte, id, geheim, privat, punkte, hinweis });
    if (!r.ok) { await ruf('POST', 'weg', { links: [id] }).catch(() => {}); return r; }
    // Ohne den Schluessel in der Akte koennte niemand oeffnen, was der Mandant hochlaedt: Der Link gilt erst als fertig, wenn die Akte
    // online gespeichert ist. Dauert das ungewoehnlich lange, geht es trotzdem weiter - gespeichert wird dann im Hintergrund.
    await b.gesichert(25000);
    await frisch();
    return antwort(201, { token: id, fern: true, adresse: seitenadresse(geheim), punkte, hinweis, erstellt: ortszeit(Date.now()), bis: ortszeit(bis).slice(0, 10), gesperrt: false, abgelaufen: false, anzahl: 0 });
  }

  // Link samt allem, was darueber kam, endgueltig entfernen
  async function linkGanzWeg(wo, ids) {
    for (let i = 0; i < ids.length; i += 40) await ruf('POST', 'weg', { links: ids.slice(i, i + 40) });
    for (const id of ids) { await b.programm('DELETE', `/api/unterlagen/fern/${wo(id)}/${id}`); schluessel.delete(id); }
    await eintraegeHolen();
    await frisch();
  }

  // ---------------------------------------------------------------- Anfragen der Oberflaeche
  async function beantworte(methode, pfad, koerper) {
    const [ort, suche] = pfad.split('?'), lies = () => JSON.parse(lesbar.decode(koerper || new Uint8Array())), gut = () => antwort(200, { ok: true });
    if (ort === '/api/unterlagen') return methode === 'GET' ? liste() : anlegen(lies());
    if (methode !== 'GET' && /^\/api\/(akten|papierkorb)\//.test(ort) && (methode === 'DELETE' || ort.endsWith('/zurueck'))) { geholt = Math.min(geholt, 1); return null; }          // gleich danach nachsehen
    const lesen = methode === 'POST' && ['/api/erkennung', '/api/ausweis', '/api/dokument'].includes(ort);
    if (!ort.startsWith('/api/unterlagen/') && !lesen) return null;
    if (!geladen) await eintraegeHolen();

    let m = /^\/api\/unterlagen\/link\/([0-9a-f]{32})(\/ganz|\/verlaengern)?$/.exec(ort);
    if (m && akten.has(m[1])) {
      const id = m[1];
      if (m[2] === '/ganz') await linkGanzWeg(() => akten.get(id).akte, [id]);
      else {
        await ruf('POST', 'aendern', m[2] ? { links: [id], gesperrt: false, bis: Date.now() + TAGE * 86400000 } : { links: [id], gesperrt: true });
        await frisch();
      }
      return gut();
    }
    if (ort === '/api/unterlagen/fern/aufraeumen' && methode === 'POST') {          // Uploads geloeschter Akten
      await eintraegeHolen();
      const wo = new Map(korb.map((k) => [k.id, k.eintrag]));
      await linkGanzWeg((id) => wo.get(id), [...wo.keys()]);
      return gut();
    }

    m = /^\/api\/unterlagen\/([a-f0-9]+)\/(gesehen|gelesen|weg)$/.exec(ort);
    if (m && methode === 'POST') {
      const [, akte, was] = m, d = lies(), meine = [...akten].filter(([, x]) => x.akte === akte).flatMap(([id]) => dateien.get(id) || []);
      const genannt = (d.dateien || []).filter((n) => FERN.test(n)).map((n) => FERN.exec(n)[1]);
      const fern = was === 'gesehen' ? meine.filter((x) => !x.gesehen) : meine.filter((x) => genannt.includes(x.id));
      const eigene = was === 'gesehen' ? ((hier[akte] || {}).dateien || []).some((x) => !x.fern && !x.gesehen) : (d.dateien || []).filter((n) => !FERN.test(n));
      if (fern.length) {
        const ids = fern.map((x) => x.id);
        if (was === 'weg') { await ruf('POST', 'weg', { dateien: ids }); ids.forEach((id) => { klar.delete(id); lager.delete(id); }); await frisch(); } else {
          await ruf('POST', 'merke', Object.assign({ dateien: ids, gesehen: true }, was === 'gelesen' ? { gelesen: true } : {}));
          fern.forEach((x) => { x.gesehen = 1; if (was === 'gelesen') x.gelesen = 1; });
        }
      }
      if (was === 'gesehen' ? eigene : eigene.length) return b.programm('POST', ort, was === 'gesehen' ? {} : { dateien: eigene });
      return gut();
    }

    m = /^\/api\/unterlagen\/([a-f0-9]+)\/(fern-[0-9a-f]{32}\.[a-z]{3,4})$/.exec(ort);
    if (m && methode === 'GET') {
      const x = await inhalt(m[2]);
      return new Response(x.daten, { status: 200, headers: { 'Content-Type': TYPEN[x.endung], 'Content-Disposition': 'inline' } });
    }
    if (m && methode === 'DELETE') return beantworte('POST', `/api/unterlagen/${m[1]}/weg`, kodiert.encode(JSON.stringify({ dateien: [m[2]] })));

    // Auslesen und gemeinsam ansehen: Das Programm bekommt die entschluesselten Dateien mit, gespeichert werden sie dort nicht
    let auftrag = null, ziel = pfad;
    m = /^\/api\/unterlagen\/([a-f0-9]+)\/zusammen$/.exec(ort);
    if (m && methode === 'GET') {
      auftrag = { akte: m[1], ausAkte: (new URLSearchParams(suche || '').get('dateien') || '').split(',') };
      ziel = '/api/unterlagen/zusammen';
    } else if (lesen && koerper && koerper.length < 100000) auftrag = lies();          // groesser: die Datei ist schon dabei
    if (!auftrag || !(auftrag.ausAkte || []).some((n) => FERN.test(n))) return null;
    const fern = auftrag.ausAkte.filter((n) => FERN.test(n));
    let stuecke = [];
    for (const n of fern) stuecke.push(Object.assign({ n }, await inhalt(n)));
    const summe = () => stuecke.reduce((s, x) => s + x.daten.length, 0);
    if (summe() > LESEN_MAX) { const neu = []; for (const x of stuecke) neu.push(Object.assign({ n: x.n }, await kleiner(x))); stuecke = neu; }
    if (summe() > LESEN_MAX) return antwort(413, { fehler: 'Das sind zu viele Seiten auf einmal. Bitte die Dateien einzeln öffnen.' });
    // Ein verkleinertes Foto ist immer ein JPG: dann auch den Namen anpassen, daran erkennt das Programm die Dateiart
    const heisst = new Map(stuecke.map((x) => [x.n, x.n.replace(/\.[a-z]+$/, '.' + x.endung)]));
    auftrag.ausAkte = auftrag.ausAkte.map((n) => heisst.get(n) || n);
    auftrag.dateien = stuecke.map((x) => ({ name: heisst.get(x.n), daten: zuB64(x.daten) }));
    return b.programm('POST', ziel, auftrag);
  }

  return {
    async anfrage(methode, pfad, koerper) {          // -> Response, oder null: darauf antwortet das Programm
      try { return await beantworte(methode, pfad, koerper); } catch (f) { return antwort(f.status >= 400 && f.status < 500 && f.status !== 401 ? f.status : 500, { fehler: f.message }); }
    },
  };
};
