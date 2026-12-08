'use strict';
/* Online-Demo: Dieses Skript ersetzt den lokalen Server des Programms.
   Nichts wird uebertragen. Akten, Einstellungen, Upload-Links und die Liste der Unterlagen (nur Namen, nie Dateiinhalte)
   stehen im Speicher dieses Browsers (localStorage) und sind beim naechsten Oeffnen wieder da - bis "Beispieldaten
   zuruecksetzen" gedrueckt wird. Laesst der Browser das Speichern nicht zu (privater Modus), bleibt alles nur im
   Arbeitsspeicher; DEMO.merkt sagt der Oberflaeche, welcher Fall gilt. */

// Navigation ohne Adresszeile (die Demo laeuft eingebettet in einer fremden Seite)
const DEMO = (() => {
  let hash = '#/';
  const d = {
    beiWechsel: null,
    merkt: false,          // true: der Stand bleibt in diesem Browser erhalten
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
  const zwei = (n) => String(n).padStart(2, '0');
  const lokal = (d) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}T${zwei(d.getHours())}:${zwei(d.getMinutes())}:${zwei(d.getSeconds())}`;
  const jetzt = (vorSek = 0) => lokal(new Date(Date.now() - vorSek * 1000));
  const EINST = {
    kanzlei: { name: 'Kanzlei Morgenroth', berater: 'Rechtsanwalt Jonas Morgenroth', strasse: 'Musterstraße 12', plzOrt: '12345 Musterstadt',
      telefon: '0123 456 78 90', email: 'post@morgenroth.example' },
    standard: { gerichtOrt: 'Musterstadt', gerichtStrasse: 'Gerichtsstraße 1', gerichtPlzOrt: '12345 Musterstadt', ort: 'Musterstadt' },
  };
  const DB = {
    akten: [], nr: 0, schreiben: null, naechstes: 0, ausweis: null, muster: null, tk: 0,
    einst: JSON.parse(JSON.stringify(EINST)),
    unterlagen: {},        // akte -> { anforderungen: [], dateien: [] }
    ki: { bibliothek: true, schluessel: false, endung: '', unlesbar: false, recherche: false, lesen: false, rechercheAktiv: false, lesenAktiv: false,
      modell: 'claude-haiku-5-5', verbrauch: { anfragen: 0, suchen: 0, seit: '', usd: 0 } },
  };
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
  const nein = (text) => json({ fehler: text }, 400);
  const warte = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const neueId = () => 'demo' + String(++DB.nr).padStart(8, '0');
  const laden = async (name) => (await echt('daten/' + name)).json();

  // ---- Speicher des Browsers: verbindet diese Seite mit der Upload-Seite fuer Mandanten
  const merke = {
    lies(k, leer) { try { return JSON.parse(localStorage.getItem(k)) || leer; } catch (_) { return leer; } },
    schreib(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; /* privater Modus, Speicher voll */ } },
  };

  // ---- Stand der Demo: Akten, Unterlagen-Listen und Einstellungen bleiben in diesem Browser erhalten
  const STAND = 'insoDemoStand', FELDER = ['akten', 'unterlagen', 'einst', 'nr', 'tk', 'naechstes'];
  let zuletzt = '';
  function sichere() {
    const text = JSON.stringify({ v: 1, ...Object.fromEntries(FELDER.map((k) => [k, DB[k]])) });
    if (text === zuletzt) return;
    try { localStorage.setItem(STAND, text); zuletzt = text; DEMO.merkt = true; } catch (_) { DEMO.merkt = false; }
  }
  (() => {
    const alt = merke.lies(STAND, null);
    if (alt && alt.v === 1 && Array.isArray(alt.akten) && alt.akten.length) {
      for (const k of FELDER) if (alt[k] != null) DB[k] = alt[k];
      // nie eine Nummer zweimal vergeben, auch wenn der gemerkte Zaehler nicht passt
      DB.nr = Math.max(Number(DB.nr) || 0, ...DB.akten.map((a) => Number(String(a.id).replace(/\D/g, '')) || 0));
    } else {
      merke.schreib('insoDemoLinks', {});
      merke.schreib('insoDemoUploads', []);
    }
    sichere();
  })();

  // Erfundene Beispielschreiben: Ergebnis so, wie es die Erkennung des Programms geliefert hat
  async function beispielschreiben(name, hinweis) {
    if (!DB.schreiben) DB.schreiben = await laden('schreiben.json');
    const passend = DB.schreiben.find((s) => s.datei === name);
    const erg = JSON.parse(JSON.stringify(passend || DB.schreiben[DB.naechstes++ % DB.schreiben.length]));
    if (!passend && hinweis) erg.hinweise = [hinweis, ...(erg.hinweise || [])];
    return erg;
  }

  function ul(akte) { return (DB.unterlagen[akte] ??= { anforderungen: [], dateien: [] }); }
  function neuerLink(akte, punkte, hinweis, vorTagen = 0) {
    const token = 'demo' + String(++DB.tk).padStart(4, '0') + Math.random().toString(36).slice(2, 12);
    const bis = lokal(new Date(Date.now() + (14 - vorTagen) * 864e5)).slice(0, 10);
    const e = { token, punkte, hinweis, erstellt: jetzt(vorTagen * 86400), bis, gesperrt: false, abgelaufen: false, anzahl: 0 };
    ul(akte).anforderungen.push(e);
    const links = merke.lies('insoDemoLinks', {});
    links[token] = { punkte, hinweis, bis: bis.split('-').reverse().join('.'), kanzlei: DB.einst.kanzlei.name, telefon: DB.einst.kanzlei.telefon, gesperrt: false };
    merke.schreib('insoDemoLinks', links);
    return e;
  }
  // was auf der Upload-Seite im selben Browser "hochgeladen" wurde, erscheint hier in der Akte
  function holeUploads() {
    const neu = merke.lies('insoDemoUploads', []);
    if (!neu.length) return;
    merke.schreib('insoDemoUploads', []);
    for (const u of neu) {
      for (const akte of Object.keys(DB.unterlagen)) {
        const anf = DB.unterlagen[akte].anforderungen.find((x) => x.token === u.token);
        if (!anf) continue;
        anf.anzahl++;
        DB.unterlagen[akte].dateien.push({ datei: 'demo-' + (++DB.tk) + '.' + (String(u.name).split('.').pop() || 'pdf').toLowerCase(), name: u.name,
          groesse: u.groesse, zeit: jetzt(), token: u.token, gesehen: false });
      }
    }
  }

  // jede Anfrage an den nachgebildeten Server: danach den Stand merken (gleich und noch einmal, wenn die Antwort fertig ist -
  // das "gleich" faengt die letzte Aenderung beim Schliessen des Fensters ab)
  window.fetch = (ziel, opt = {}) => {
    if (!String(ziel).startsWith('/api/')) return echt(ziel, opt);
    const antwort = bediene(ziel, opt);
    sichere();
    return antwort.then((r) => { sichere(); return r; });
  };

  async function bediene(ziel, opt) {
    const url = String(ziel), art = (opt.method || 'GET').toUpperCase();
    const teile = url.split('/').slice(2).map(decodeURIComponent);          // z. B. ['akten', '<id>']
    const koerper = opt.body ? JSON.parse(opt.body) : null;

    if (teile[0] === 'status') {
      if (!DB.muster) DB.muster = await laden('muster.json');
      return json({ vorfuehrung: true, online: false, demo: true, schreiben: DB.muster.schreiben, ausweis: DB.muster.ausweis,
        dokumente: Object.fromEntries(Object.entries(DB.muster.dokumente).map(([k, v]) => [k, v.datei])) });
    }
    if (teile[0] === 'akten') {
      const alle = DB.akten;
      if (art === 'GET') return json(alle);
      if (art === 'POST') {
        const a = Object.assign(koerper, { id: neueId(), angelegt: jetzt(), geaendert: jetzt() });
        alle.push(a);
        return json(a, 201);
      }
      const i = alle.findIndex((a) => a.id === teile[1]);
      if (i < 0) return json({ fehler: 'Akte nicht gefunden' }, 404);
      if (art === 'PUT') {
        koerper.id = teile[1];
        koerper.geaendert = jetzt();
        DB.akten[i] = koerper;
        return json({ geaendert: koerper.geaendert });
      }
      if (art === 'DELETE') { DB.akten.splice(i, 1); delete DB.unterlagen[teile[1]]; return json({}); }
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
    if (teile[0] === 'vorfuehrung') {
      if (teile[1] === 'zuruecksetzen') {
        Object.assign(DB, { akten: [], unterlagen: {}, naechstes: 0, nr: 0, tk: 0, einst: JSON.parse(JSON.stringify(EINST)) });
        merke.schreib('insoDemoLinks', {});
        merke.schreib('insoDemoUploads', []);
        return json({ ok: true });
      }
      if (teile[1] === 'unterlagen') {
        // der (erfundene) Mandant hat seine Kontoauszuege schon ueber den Upload-Link geschickt
        if (!DB.muster) DB.muster = await laden('muster.json');
        const link = neuerLink(koerper.akte, ['Kontoauszüge der letzten 3 Monate', 'Gehaltsabrechnungen der letzten 3 Monate'], '', 4);
        DB.muster.unterlagen.forEach((d, k) => ul(koerper.akte).dateien.push(Object.assign({}, d, { zeit: jetzt(86400 + (3 - k) * 137), token: link.token, gesehen: false })));
        link.anzahl = DB.muster.unterlagen.length;
        return json({ ok: true });
      }
      if (teile[1] === 'schreiben') return echt('daten/muster.json');            // Inhalt egal: gelesen wird das vorbereitete Ergebnis
      if (teile[1] === 'ausweis') return echt('ausweis/' + teile[2]);
      if (teile[1] === 'dokument') {
        if (!DB.muster) DB.muster = await laden('muster.json');
        return echt('unterlagen/' + encodeURIComponent(DB.muster.dokumente[teile[2]].datei));
      }
    }
    if (teile[0] === 'unterlagen') {
      if (art === 'GET' && teile.length === 1) { holeUploads(); return json(DB.unterlagen); }
      if (art === 'POST' && teile.length === 1) {
        const punkte = (koerper.punkte || []).filter(Boolean), hinweis = String(koerper.hinweis || '').trim();
        if (!punkte.length && !hinweis) return nein('Bitte mindestens eine Unterlage auswählen oder einen Hinweis eintragen.');
        return json(neuerLink(koerper.akte, punkte, hinweis), 201);
      }
      if (art === 'POST' && teile[2] === 'gesehen') { ul(teile[1]).dateien.forEach((d) => { d.gesehen = true; }); return json({ ok: true }); }
      if (art === 'DELETE' && teile[1] === 'link') {
        Object.values(DB.unterlagen).forEach((u) => u.anforderungen.forEach((x) => { if (x.token === teile[2]) x.gesperrt = true; }));
        const links = merke.lies('insoDemoLinks', {});
        if (links[teile[2]]) { links[teile[2]].gesperrt = true; merke.schreib('insoDemoLinks', links); }
        return json({ ok: true });
      }
      if (art === 'DELETE') { const u = ul(teile[1]); u.dateien = u.dateien.filter((d) => d.datei !== teile[2]); return json({ ok: true }); }
      if (art === 'GET') return echt('unterlagen/' + teile[2]);
    }
    if (teile[0] === 'erkennung' && art === 'POST') {
      // Eine eigene Datei wird nicht gelesen und nicht uebertragen: gezeigt wird ein erfundenes Beispielschreiben.
      await warte(900);
      return json(await beispielschreiben(koerper.name, 'Online-Demo: Ihre Datei wurde nicht gelesen und nicht übertragen – gezeigt wird ein erfundenes Beispielschreiben. '
        + 'Im installierten Programm wird Ihre Datei auf dem eigenen Rechner gelesen.'));
    }
    if (teile[0] === 'ausweis' && art === 'POST') {
      // Ergebnis so, wie es die Erkennung des Programms fuer den erfundenen Musterausweis geliefert hat
      if (!DB.ausweis) DB.ausweis = await laden('ausweis.json');
      await warte(1100);
      const namen = (koerper.dateien || []).map((d) => String(d.name));
      const vorn = namen.some((n) => /Vorderseite/.test(n)), hinten = namen.some((n) => /Rueckseite/.test(n));
      const muster = namen.every((n) => /^Musterausweis_/.test(n));
      const erg = JSON.parse(JSON.stringify(muster && vorn !== hinten ? (vorn ? DB.ausweis.vorn : DB.ausweis.hinten) : DB.ausweis.beide));
      if (!muster) erg.hinweise.unshift('Online-Demo: Ihr Bild wurde nicht gelesen und nicht übertragen – gezeigt wird das Ergebnis des erfundenen Musterausweises. '
        + 'Im installierten Programm wird Ihr Foto auf dem eigenen Rechner gelesen.');
      return json(erg);
    }
    if (teile[0] === 'dokument' && art === 'POST') {
      // Ergebnis so, wie es die Erkennung des Programms fuer die erfundene Musterunterlage geliefert hat
      if (!DB.muster) DB.muster = await laden('muster.json');
      if (!DB.dokumente) DB.dokumente = await laden('dokumente.json');
      const erg = JSON.parse(JSON.stringify(DB.dokumente[koerper.art] || null)), muster = DB.muster.dokumente[koerper.art];
      if (!erg) return nein('Unbekannte Unterlage');
      await warte(1200);
      const seiten = koerper.dateien || [], b64 = String((seiten[0] || {}).daten || '');
      const groesse = b64.length * 3 / 4 - (b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0));
      if (!(seiten.length === 1 && groesse === muster.groesse)) {
        erg.hinweise.unshift('Online-Demo: Ihre Seiten wurden nicht gelesen und nicht übertragen – gezeigt und abgelegt wird die erfundene Musterunterlage. '
          + 'Im installierten Programm werden Ihre Seiten auf dem eigenen Rechner gelesen und als ein PDF bei der Akte abgelegt.');
      }
      const u = ul(koerper.akte);
      u.dateien = u.dateien.filter((d) => d.datei !== erg.datei);
      u.dateien.push({ datei: erg.datei, name: erg.name, groesse: muster.groesse, zeit: jetzt(), token: '', gesehen: true, buero: true, art: koerper.art, seiten: erg.seiten });
      return json(erg);
    }
    return nein('Online-Demo: Diese Datei entsteht nur im installierten Programm.');
  }
})();
