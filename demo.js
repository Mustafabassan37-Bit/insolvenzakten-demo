'use strict';
/* Online-Demo: Dieses Skript ersetzt den lokalen Server des Programms.
   Alle Daten sind erfunden und liegen nur im Arbeitsspeicher dieses Browserfensters. Nichts wird gespeichert oder uebertragen. */

// Navigation ohne Adresszeile (die Demo laeuft eingebettet in einer fremden Seite)
const DEMO = (() => {
  let hash = '#/';
  const d = {
    beiWechsel: null,
    get hash() { return hash; },
    set hash(h) {
      h = String(h || '#/');
      if (h === hash) return;
      hash = h;
      setTimeout(() => { if (d.beiWechsel) d.beiWechsel(); }, 0);
    },
  };
  return d;
})();

// Rueckfragen ("wirklich entfernen?") sind in eingebetteten Seiten gesperrt; in der Demo gilt jede als bestaetigt.
window.confirm = () => true;

(() => {
  const echt = window.fetch.bind(window);
  const jetzt = () => new Date().toISOString().slice(0, 19);
  const DB = {
    akten: null, nr: 0, schreiben: null, naechstes: 0,
    einst: {
      kanzlei: { name: 'Schuldnerberatung Beispiel e. V.', berater: 'Max Beispiel', strasse: 'Beratungsweg 3', plzOrt: '12345 Musterstadt',
        telefon: '01234 56789-0', email: 'beratung@example.org' },
      standard: { gerichtOrt: 'Musterstadt', gerichtStrasse: 'Gerichtsstraße 1', gerichtPlzOrt: '12345 Musterstadt', ort: 'Musterstadt' },
    },
    ki: { bibliothek: true, schluessel: false, endung: '', unlesbar: false, recherche: false, lesen: false, rechercheAktiv: false, lesenAktiv: false,
      modell: 'claude-haiku-5-5', verbrauch: { anfragen: 0, suchen: 0, seit: '', usd: 0 } },
  };
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
  const nein = (text) => json({ fehler: text }, 400);
  const warte = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const neueId = () => 'demo' + String(++DB.nr).padStart(8, '0');

  // Erfundene Beispielschreiben, reihum: Ergebnis so, wie es die Erkennung des Programms geliefert hat
  async function beispielschreiben(hinweis) {
    if (!DB.schreiben) DB.schreiben = await (await echt('daten/schreiben.json')).json();
    const erg = JSON.parse(JSON.stringify(DB.schreiben[DB.naechstes++ % DB.schreiben.length]));
    if (hinweis) erg.hinweise = [hinweis, ...(erg.hinweise || [])];
    return erg;
  }

  async function akten() {
    if (!DB.akten) {
      const a = beispielAkte();            // aus app.js: dieselbe erfundene Akte, die auch das Programm anlegt
      a.id = neueId();
      a.angelegt = a.geaendert = jetzt();
      // ein Schreiben liegt schon zum Pruefen bereit, damit die Pruefansicht sofort zu sehen ist
      a.eingang = [await beispielschreiben('Dieses eingescannte Schreiben hat das Programm per Texterkennung gelesen – bitte prüfen und übernehmen.')];
      DB.akten = [a];
    }
    return DB.akten;
  }

  window.fetch = async (ziel, opt = {}) => {
    const url = String(ziel), art = (opt.method || 'GET').toUpperCase();
    if (!url.startsWith('/api/')) return echt(ziel, opt);
    const teile = url.split('/').slice(2);                     // z. B. ['akten', '<id>']
    const koerper = opt.body ? JSON.parse(opt.body) : null;

    if (teile[0] === 'akten') {
      const alle = await akten();
      if (art === 'GET') return json(alle);
      if (art === 'POST') {
        const a = Object.assign(koerper, { id: neueId(), angelegt: jetzt(), geaendert: jetzt() });
        alle.unshift(a);
        return json(a);
      }
      const i = alle.findIndex((a) => a.id === teile[1]);
      if (i < 0) return json({ fehler: 'Akte nicht gefunden' }, 404);
      if (art === 'PUT') {
        koerper.id = teile[1];
        koerper.geaendert = jetzt();
        DB.akten[i] = koerper;
        return json({ geaendert: koerper.geaendert });
      }
      if (art === 'DELETE') { DB.akten.splice(i, 1); return json({}); }
    }
    if (teile[0] === 'einstellungen') {
      if (art === 'PUT') DB.einst = koerper;
      return json(DB.einst);
    }
    if (teile[0] === 'formulare' && teile.length === 1) return echt('daten/formulare.json');
    if (teile[0] === 'ki') {
      if (art === 'GET') return json(DB.ki);
      return nein('In der Online-Demo ist die KI-Unterstützung abgeschaltet. Im Programm tragen Sie hier Ihren eigenen Schlüssel ein.');
    }
    if (teile[0] === 'handy') {
      if (art === 'GET') return json(teile[1] ? { aktiv: false, laeuft: 0, anzahl: 0, wartend: [] } : { akten: [] });
      return nein('Online-Demo: Im installierten Programm erscheint hier ein QR-Code. Das Handy scannt ihn, fotografiert die Schreiben, und sie landen direkt in dieser Akte.');
    }
    if (teile[0] === 'erkennung' && art === 'POST') {
      // Die hochgeladene Datei wird nicht gelesen und nicht uebertragen: gezeigt wird ein erfundenes Beispielschreiben.
      await warte(900);
      return json(await beispielschreiben('Online-Demo: Ihre Datei wurde nicht gelesen und nicht übertragen – gezeigt wird ein erfundenes Beispielschreiben. '
        + 'Im installierten Programm wird Ihre Datei auf dem eigenen Rechner gelesen.'));
    }
    return nein('Diese Funktion gibt es nur im installierten Programm.');
  };
})();
