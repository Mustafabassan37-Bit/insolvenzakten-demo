'use strict';
/* Portal-Kern (Web Worker): hier laeuft das Programm selbst - derselbe Python-Code wie im installierten Programm,
   ausgefuehrt im Browser (Pyodide). Es gibt keinen Server: Akten, Belege und Unterlagen liegen im Speicher dieses
   Browsers (IndexedDB) und verlassen das Geraet nicht. Die Seite (portal.js) schickt jede Anfrage der Oberflaeche
   hierher und bekommt die Antwort des Programms zurueck. */

importScripts('laufzeit/pyodide/pyodide.js');

const ABLAGE = '/programm/testzugang';        // Datenordner des Programms in der Betriebsart "Online-Testzugang"
let py = null, anfrage = null, ocrFertig = null, sichern = null, einspielen = null;
const melde = (text) => postMessage({ art: 'stand', text });

// Dateisystem <-> Speicher des Browsers. true: beim Start aus dem Speicher holen, false: Aenderungen hineinschreiben
const abgleich = (holen) => new Promise((ok, nein) => py.FS.syncfs(holen, (f) => (f ? nein(f) : ok())));

const bereit = (async () => {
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
  await py.runPythonAsync('import sys\nsys.path.insert(0, "/programm")\nimport portal');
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
      if (m.methode !== 'GET') await abgleich(false);          // erst antworten, wenn die Aenderung wirklich gespeichert ist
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
onmessage = (e) => { kette = kette.then(() => bearbeite(e.data)); };
