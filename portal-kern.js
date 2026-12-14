'use strict';
/* Portal-Kern (Web Worker): hier laeuft das Programm selbst - derselbe Python-Code wie im installierten Programm,
   ausgefuehrt im Browser (Pyodide). Einen Rechner im Buero braucht es dafuer nicht.
   Gespeichert wird zweimal: sofort im Speicher dieses Browsers (IndexedDB) und gleich danach verschluesselt in der
   Online-Ablage (portal-ablage.js) - so sind die Akten auf jedem Geraet da, auf dem sich das Buero anmeldet.
   Die Seite (portal.js) schickt jede Anfrage der Oberflaeche hierher und bekommt die Antwort des Programms zurueck. */

importScripts('laufzeit/pyodide/pyodide.js', 'portal-ablage.js' + self.location.search);

const ABLAGE = '/programm/testzugang';        // Datenordner des Programms in der Betriebsart "Online-Testzugang"
let py = null, anfrage = null, ocrFertig = null, sichern = null, einspielen = null;
const melde = (text) => postMessage({ art: 'stand', text });

// Dateisystem <-> Speicher des Browsers. true: beim Start aus dem Speicher holen, false: Aenderungen hineinschreiben
const abgleich = (holen) => new Promise((ok, nein) => py.FS.syncfs(holen, (f) => (f ? nein(f) : ok())));

// Die Seite schickt als Erstes die Angaben zur Online-Ablage (Adresse und Schluessel) - oder nichts, wenn es keine gibt
let startAngaben;
const gestartet = new Promise((ok) => { startAngaben = ok; });

const bereit = (async () => {
  const angaben = await gestartet;
  melde('Programm wird geladen …');
  py = await loadPyodide({ indexURL: new URL('laufzeit/pyodide/', self.location.href).href });
  melde('PDF-Bibliothek wird geladen …');
  await py.loadPackage('pymupdf', { messageCallback: () => {}, errorCallback: () => {} });
  melde('Formulare werden geladen …');
  const antwort = await fetch('programm.zip' + self.location.search);
  if (!antwort.ok) throw new Error('programm.zip nicht gefunden');
  py.unpackArchive(await antwort.arrayBuffer(), 'zip', { extractDir: '/programm' });
  py.FS.mkdirTree(ABLAGE);
  py.FS.mount(py.FS.filesystems.IDBFS, {}, ABLAGE);
  melde('Ihre Akten werden geöffnet …');
  await abgleich(true);
  if (angaben) {
    melde('Ihre Akten werden aus der Online-Ablage geholt …');
    ABLAGE_ONLINE.einrichten(py.FS, ABLAGE, angaben, () => abgleich(false), postMessage);
    await ABLAGE_ONLINE.erster();          // ohne Verbindung geht es mit dem Stand dieses Geraets weiter, der Abgleich wird nachgeholt
  }
  // Mit Online-Ablage kann das Programm Anschriften im Internet nachschlagen lassen: Die Ablage haelt den KI-Schluessel
  // des Bueros und fuehrt die Suche aus (ki.py, FERN). Das Programm ruft dafuer KI_RUF.
  self.KI_RUF = (methode, pfad, koerper) => ABLAGE_ONLINE.ki(methode, pfad, koerper);
  self.ABLAGE_RUF = self.KI_RUF;          // derselbe Weg fuer die Suche nach dem zustaendigen Gericht (gericht.py)
  await py.runPythonAsync('import os, sys\n' + (angaben ? 'os.environ["INSO_KI_FERN"] = "1"\n' : '') + 'sys.path.insert(0, "/programm")\nimport portal');
  const portal = py.globals.get('portal');
  anfrage = portal.anfrage; ocrFertig = portal.ocr_fertig; sichern = portal.sichern; einspielen = portal.einspielen;
})();
bereit.then(() => postMessage({ art: 'bereit' }), (f) => postMessage({ art: 'kaputt', text: String((f && f.message) || f).slice(-400) }));

function eineAnfrage(m) {
  const erg = anfrage(m.methode, m.pfad, m.typ || '', new Uint8Array(m.koerper || 0));
  const [status, kopf, daten] = erg.toJs({ dict_converter: Object.fromEntries });
  erg.destroy();
  return { status, kopf, daten };
}

async function bearbeite(m) {
  await bereit;
  if (m.art === 'ocr') {                      // der Browser hat Bilder gelesen: Ergebnisse merken, die Anfrage kommt gleich noch einmal
    for (const [kennung, woerter] of Object.entries(m.ergebnisse)) ocrFertig(kennung, JSON.stringify(woerter));
    return;
  }
  try {
    if (m.art === 'anfrage') {
      const { status, kopf, daten } = eineAnfrage(m);
      if (status === 'ocr') return postMessage({ art: 'antwort', id: m.id, ocr: kopf });
      if (m.methode !== 'GET') { await abgleich(false); ABLAGE_ONLINE.anstossen(); }          // erst antworten, wenn die Aenderung auf dem Geraet gespeichert ist; die Online-Ablage folgt gleich danach
      const kopie = daten.slice();
      return postMessage({ art: 'antwort', id: m.id, status, kopf, daten: kopie }, [kopie.buffer]);
    }
    if (m.art === 'sichern') {
      const zip = sichern().toJs().slice();
      return postMessage({ art: 'antwort', id: m.id, daten: zip }, [zip.buffer]);
    }
    if (m.art === 'einspielen') {
      const zahl = einspielen(new Uint8Array(m.daten));
      await abgleich(false);
      ABLAGE_ONLINE.anstossen();
      return postMessage({ art: 'antwort', id: m.id, zahl });
    }
  } catch (f) {
    // von der Fehlermeldung des Programms nur die letzte Zeile, ohne den Namen der Fehlerart davor
    const zeile = String((f && f.message) || f).trim().split('\n').pop().replace(/^[\w.]+(Error|Exception): /, '');
    postMessage({ art: 'antwort', id: m.id, fehler: zeile.slice(-400) });
  }
}

// eine Anfrage nach der anderen: das Programm ist nicht fuer gleichzeitige Zugriffe im selben Speicher gebaut
let kette = Promise.resolve();
onmessage = (e) => {
  const m = e.data;
  if (m.art === 'start') return startAngaben(m.ablage || null);
  if (m.art === 'abgleich') return ABLAGE_ONLINE.anstossen(true);          // die Seite fragt regelmaessig nach Aenderungen anderer Geraete
  kette = kette.then(() => bearbeite(m));
};
