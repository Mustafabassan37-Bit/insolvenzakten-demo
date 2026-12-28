'use strict';
/*
 * Zuordnung: Aktendaten -> Felder der PDF-Vordrucke.
 *
 * Jede Funktion in Z.formulare bekommt die Akte (a), die Einstellungen (e) und die Arbeitsdaten x
 * (Feldliste des Vordrucks, Zusatzblatt, siehe zuordner) und liefert { Feldname: Wert }. Feldnamen sind
 * die Namen aus dem jeweiligen PDF bzw. aus felder/*.json (Stundungsantrag, Erklaerung). Die Felder des
 * Antrags fuer natuerliche Personen und des RSB-Antrags werden ueber Nummern angesprochen (vordruck_regel.js).
 * Es wird nur eingetragen, was sich aus der Akte ergibt. Alles andere bleibt leer und kann in der
 * Formularansicht von Hand ergaenzt werden. Was keinen Platz hat, kommt auf ein Zusatzblatt: Es geht nichts verloren.
 */
const Z = (() => {
  // ---------- Hilfen ----------
  const zahl = (v) => {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v).trim().replace(/[€\s]|EUR/gi, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = parseFloat(s);
    return isNaN(n) ? null : n;
  };
  const eur = (v) => {
    const n = zahl(v);
    return n === null ? '' : n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  const datum = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? `${m[3]}.${m[2]}.${m[1]}` : (iso || '');
  };
  const summe = (liste, f) => (liste || []).reduce((s, x) => s + (zahl(f(x)) || 0), 0);
  // Anteil als Prozentzahl und Centbetrag als Text
  const pz = (q) => (q * 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), cent = (n) => eur(n / 100) || '0,00';
  const zeile = (...teile) => teile.filter((t) => t !== undefined && t !== null && String(t).trim() !== '').join(', ');
  const voll = (p) => [p.vorname, p.name].filter(Boolean).join(' ');
  const plzOrt = (x) => [x.plz, x.ort].filter(Boolean).join(' ');
  // „PLZ und Ort“ in einem Feld: versteht auch „Ort 12345“, „Ort, 12345“ und „D-12345 Ort“. Ergebnis [PLZ, Ort]
  const plzUndOrt = (t) => {
    const s = String(t || '').trim().replace(/\s+/g, ' ').replace(/^(\d{2}) (\d{3})(?=,? ?\D)/, '$1$2');
    let m = /^(?:DE?[ -]*)?(\d{4,5})(?: ?, ?| |$)(\S.*)?$/i.exec(s);
    if (m) return [m[1], (m[2] || '').trim()];
    m = /^(\D.*?)(?: ?, ?| )\(?(?:DE?[ -]*)?(\d{4,5})\)?$/i.exec(s);
    return m ? [m[2], m[1]] : ['', s];
  };
  const plzOrtText = (t) => { const [p, o] = plzUndOrt(t); return p && o ? p + ' ' + o : String(t || '').trim(); };
  const glSumme = (g) => (zahl(g.haupt) || 0) + (zahl(g.zinsen) || 0) + (zahl(g.kosten) || 0);
  // leer angelegte Zeilen (weder Name noch Anschrift, Zeichen, Grund oder Betrag) zaehlen nicht als Glaeubiger
  const glListe = (a) => (a.glaeubiger || []).filter((g) => ['name', 'vertreter', 'strasse', 'ort', 'az', 'grund'].some((k) => String(g[k] || '').trim()) || glSumme(g));
  const glGesamt = (a) => summe(glListe(a), glSumme);
  // im Vordruck ist wenig Platz: vom Vertreter nur der Name, in der eigenen Liste die volle Angabe
  const glAnschrift = (g, voll) => zeile(g.name, g.strasse, plzOrt(g)) + (g.vertreter ? '; vertr. d. ' + (voll ? g.vertreter : ((g.vt && g.vt.name) || String(g.vertreter).split(',')[0])) : '');
  // Datum des Antrags: steht keines in der Akte, gilt der Tag, an dem das Formular erzeugt wird
  const heuteIso = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  // Steht das Büro als Verfahrensbevollmächtigter im Antrag? 'ganz' = für das Verfahren insgesamt, 'teil' = nur für den Teil laut Vollmacht, '' = nicht.
  // Ohne Auswahl in der Akte: ganz – oder nur der Teil, wenn das Anschreiben an das Gericht sagt, dass im Verfahren nicht vertreten wird (nurTeil)
  const vertretung = (a, nurTeil) => { const w = a.antrag.bevollmaechtigt; return w === 'nein' || w === false ? '' : (w === 'ja' ? 'ganz' : (w === 'teil' || nurTeil ? 'teil' : 'ganz')); };
  const antragTag = (a) => datum(a.antrag.datum || heuteIso());
  const ortDatum = (a) => zeile(a.antrag.ort || a.person.ort, antragTag(a));

  const FAMILIENSTAND = [['ledig', 'ledig'], ['verheiratet', 'verheiratet'], ['lebenspartnerschaft', 'eingetragene Lebenspartnerschaft'],
    ['lpbeendet', 'Lebenspartnerschaft beendet'], ['geschieden', 'geschieden'], ['getrennt', 'getrennt lebend'], ['verwitwet', 'verwitwet']];
  const LEISTUNGEN = [['rente', 'Gesetzliche Rente'], ['versorgung', 'Versorgungsbezüge'], ['betriebsrente', 'Betriebsrente'],
    ['fortlaufend', 'Sonstige fortlaufende Einkünfte aus früherem Arbeitsverhältnis'], ['privatrente', 'Rente aus privater Versicherung'],
    ['unterhalt', 'Unterhaltszahlungen'], ['alg1', 'Arbeitslosengeld (ALG I)'], ['alg2', 'Grundsicherungsgeld / Bürgergeld'],
    ['krankengeld', 'Krankengeld'], ['sozialhilfe', 'Sozialhilfe'], ['wohngeld', 'Wohngeld'], ['kindergeld', 'Kindergeld'],
    ['elterngeld', 'Elterngeld'], ['bu', 'Berufs- oder Erwerbsunfähigkeitsrente'], ['hinterbliebene', 'Hinterbliebenen-, Unfall-, Kriegsopferrente'],
    ['oeffentlich', 'Sonstige Leistungen aus öffentlichen Kassen'], ['miete', 'Vermietung und Verpachtung'], ['zinsen', 'Zinsen / sonstige laufende Einkünfte'],
    ['selbst', 'Selbständige Arbeit / Gewerbebetrieb']];
  const KONTOARTEN = [['giro', 'Girokonto'], ['festgeld', 'Termin-/Festgeld'], ['fremd', 'Fremdwährungskonto'], ['spar', 'Sparkonto'], ['bauspar', 'Raten-/Bausparvertrag'], ['sonstige', 'Sonstige Spareinlage'],
    ['fonds', 'Investmentfonds'], ['wertpapier', 'Sparbrief, Pfandbrief, Anleihe'], ['schuldbuch', 'Schuldbuchforderung'], ['wechsel', 'Wechselforderung'], ['scheck', 'Scheckforderung'],
    ['hypothek', 'Forderung aus Hypothek oder Grundschuld'], ['gesdarlehen', 'Gesellschafterdarlehen (gegeben)'], ['darlehen', 'Verliehenes Geld, andere Geldanlage']];
  const PAPIERE = ['fonds', 'wertpapier', 'schuldbuch'], GELDFORDERUNGEN = ['wechsel', 'scheck', 'hypothek', 'gesdarlehen', 'darlehen'];
  // Woraus sich die Eignung zur Bescheinigung ergibt (Anlage 2 der Verbraucherinsolvenz)
  const STELLEN = [['behoerde', 'behördlich anerkannte Stelle'], ['anwalt', 'Rechtsanwältin, Rechtsanwalt'], ['notar', 'Notarin, Notar'], ['steuer', 'Steuerberaterin, Steuerberater'], ['sonst', 'andere geeignete Person']];
  const GEGENSTAENDE = [['hausrat', 'Hausrat / Geräte'], ['wert', 'Wertgegenstand'], ['pkw', 'PKW'], ['lkw', 'LKW'], ['anhaenger', 'Wohnwagen / Anhänger'], ['motorrad', 'Motorrad / Moped'],
    ['maschine', 'Maschine / technische Anlage'], ['bga', 'Betriebs- und Geschäftsausstattung'], ['landmaschine', 'Land-/Forstmaschine'], ['waren', 'Warenvorrat'],
    ['immateriell', 'Patent, Lizenz, Domain (immateriell)'], ['baute', 'Bau auf fremdem Grundstück']];
  const FORDERUNGEN = [['lv', 'Kapital-Lebensversicherung'], ['rente', 'Private Rentenversicherung'], ['kv', 'Private Krankenversicherung'],
    ['versicherung', 'Sonstige Versicherung'], ['lohn', 'Rückständiges Arbeitseinkommen'], ['steuer', 'Steuererstattung'],
    ['sonstige', 'Sonstiger Zahlungsanspruch'], ['erbe', 'Anspruch aus Erbfall'], ['kunden', 'Außenstand (Lieferung / Leistung)']];
  const GL_KATEGORIEN = [['sonstige', 'Sonstiger Gläubiger'], ['finanz', 'Finanzverwaltung'], ['sozial', 'Sozialversicherungsträger'], ['altersversorgung', 'Betriebliche Altersversorgung']];
  const label = (liste, key) => (liste.find((x) => x[0] === key) || [key, key])[1];

  // Leistungen nach Art zusammenfassen: { art: { stelle, betrag } }
  // Angelegte, aber leer gelassene Zeilen einer Liste zählen nirgends mit. Als Angabe gilt, was vom Vorgabewert einer neuen Zeile abweicht; ein Haken allein reicht nicht.
  const VORGABE = { konten: { art: ['giro'] }, gegenstaende: { art: ['pkw', 'bga'] }, forderungen: { art: ['lv'] }, grundstuecke: { zwang: ['keine'] }, veraeusserungen: { person: ['ehegatte'] },
    leistungen: { art: ['alg2'] }, einnahmen: { art: ['nichtselbst'] }, unterhalt: { verhaeltnis: ['Kind'], art: ['natural'], einnahmen: ['nein'] } };
  const hatAngaben = (q, vorgabe) => Object.entries(q || {}).some(([k, w]) => w !== null && w !== undefined && typeof w !== 'boolean' && String(w).trim() !== '' && !((vorgabe || {})[k] || []).includes(w));
  const zeilen = (liste, name) => (liste || []).filter((q) => hatAngaben(q, VORGABE[name]));
  // die Akte ohne solche Zeilen: Damit arbeiten die Vordrucke
  const LISTEN = [['vermoegen', 'konten', 'gegenstaende', 'forderungen', 'kunden', 'auftraege', 'grundstuecke', 'sonstiges', 'anteile', 'schenkungen', 'veraeusserungen'], ['einkommen', 'leistungen'], ['wohnen', 'darlehen'], ['ehegatte', 'einnahmen'], ['firma', 'gesellschafter'], ['', 'unterhalt', 'verpflichtungen', 'besondereLasten']];
  function ohneLeere(a) {
    const r = Object.assign({}, a);
    LISTEN.forEach(([teil, ...namen]) => {
      const ziel = teil ? Object.assign({}, a[teil]) : r;
      namen.forEach((n) => { if (Array.isArray(ziel[n])) ziel[n] = zeilen(ziel[n], n); });
      if (teil && a[teil]) r[teil] = ziel;
    });
    return r;
  }
  const leistungen = (a) => {
    const r = {};
    zeilen(a.einkommen.leistungen, 'leistungen').forEach((l) => {
      if (!l.art) return;
      const x = r[l.art] || (r[l.art] = { stelle: [], betrag: 0, abzweigung: 0 });
      if (l.stelle) x.stelle.push(l.stelle);
      x.betrag += zahl(l.betrag) || 0; x.abzweigung += zahl(l.abzweigung) || 0;
    });
    return r;
  };
  const sammler = () => {
    const w = {};
    const set = (k, v) => { if (v !== undefined && v !== null && v !== '' && v !== false) w[String(k)] = v; };
    return { w, set };
  };

  // ---------- Platz in den Feldern der Vordrucke ----------
  // Zeichenbreiten der Helvetica in Tausendstel der Schriftgröße (Zeichen 32 bis 126, dazu Umlaute und Satzzeichen). Gerechnet wird
  // wie beim Erzeugen des PDFs (server.py, _passend): So steht schon hier fest, ob ein Text lesbar in sein Feld passt.
  const BREITEN = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
    556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  const BREITE_X = { 'Ä': 667, 'Ö': 778, 'Ü': 722, 'ß': 611, 'ç': 500, '„': 333, '“': 333, '”': 333, '’': 222, '‚': 222, '…': 1000, '·': 278, '×': 584, '²': 333, '³': 333, '°': 400 };
  const breite = (t, fs) => {
    let s = 0;
    for (const z of t) { const n = z.charCodeAt(0); s += n >= 32 && n < 127 ? BREITEN[n - 32] : (BREITE_X[z] || 556); }
    return s * fs / 1000;
  };
  const zeilenZahl = (text, b, fs) => {
    let n = 0;
    text.split('\n').forEach((absatz) => {
      let akt = '';
      n++;
      absatz.split(' ').forEach((wort) => {
        const test = (akt + ' ' + wort).trim();
        if (breite(test, fs) <= b) { akt = test; return; }
        if (akt) n++;
        while (breite(wort, fs) > b && wort.length > 1) {
          let k = wort.length - 1;
          while (k > 1 && breite(wort.slice(0, k), fs) > b) k--;
          wort = wort.slice(k); n++;
        }
        akt = wort;
      });
    });
    return n;
  };
  // Schriftgröße, mit der der Text in das Feld f passt; 0 = passt auch mit der kleinsten (5 Punkt) nicht
  const schriftFuer = (text, f, overlay) => {
    const b = f.r[2] - f.r[0] - (overlay ? 3 : 5), h = f.r[3] - f.r[1] - (overlay ? 0 : 2), worte = text.replace(/\n/g, ' ').split(' ').filter(Boolean);
    for (let fs = f.fs || 10; ; fs -= 0.5) {
      const z = zeilenZahl(text, b, fs);
      if (z * fs * 1.2 + (z > 1 ? 3 : 0) <= h + 1 && !(z > 1 && worte.some((q) => breite(q, fs) > b))) return fs;
      if (fs <= 5) return 0;
    }
  };
  const karten = new WeakMap();
  const feldKarte = (fm) => {
    if (!fm || !fm.felder) return new Map();
    if (!karten.has(fm)) karten.set(fm, new Map(fm.felder.map((f) => [f.n, f])));
    return karten.get(fm);
  };
  const LESBAR = 6.5;          // kleiner wird im PDF nichts gedruckt, was auch auf einem Zusatzblatt stehen kann

  // ---------- Werkzeug für die Zuordnung eines Vordrucks ----------
  // x: { fm: Feldliste des Vordrucks, zusatz: Abschnitte des Zusatzblatts, titel: Überschrift je Feld (falls sein Text dorthin muss), schrift: Schriftgröße je Feld,
  //      fehler: Verwechslungen von Text und Kästchen (nur für die Prüfung) }
  // nummern: Feldliste eines Vordrucks, dessen Felder über ihre Nummer angesprochen werden (vordruck_regel.js)
  function zuordner(x, nummern) {
    x = x || {};
    const { w, set } = sammler(), karte = feldKarte(x.fm), overlay = !!(x.fm && x.fm.overlay), titelVon = x.titel || {}, schrift = x.schrift || {}, ersatz = x.ersatz || (x.ersatz = {});
    const c = { w, set, zusatz: x.zusatz || [], fehler: x.fehler || [] };
    c.name = (k) => (nummern ? nummern.namen[k - 1] : String(k));
    c.feld = (k, v, titel) => {
      if (k === null || v === undefined || v === null || v === '' || v === false) return;
      const name = c.name(k), typ = nummern ? nummern.typ[k - 1] : (karte.size ? (karte.get(name) || {}).t : '');
      if (!name || (karte.size && !typ) || (typ && (v === true) === (typ === 'T' || typ === 'S'))) { c.fehler.push(`Feld ${k} (${typ || 'fehlt'}): ${v}`); return; }
      if (typeof v === 'object') { ersatz[name] = v; v = v.t; }          // Text mit einer kurzen Fassung (siehe glGrund)
      w[name] = typ === 'B' ? 'X' : (v === true ? true : String(v));
      if (titel) titelVon[name] = titel;
    };
    c.passt = (k, text, min) => { const f = karte.get(c.name(k)); return !f || schriftFuer(text, f, overlay) >= Math.min(min || LESBAR, f.fs || 10); };
    const alsText = (v) => (v === true ? 'ja' : (v === undefined || v === null || v === false ? '' : (typeof v === 'object' ? v.t : String(v))));
    // was im Vordruck keinen Platz hat, als Tabelle auf das Zusatzblatt
    const aufZusatz = (titel, rest, spalten, ab) => {
      const kt = spalten.findIndex((s) => s[2] === 'text'), kw = spalten.findIndex((s) => s[2] === 'wert'), gesamt = kw < 0 ? '' : eur(summe(rest, (e) => spalten[kw][1](e, 0)));
      c.zusatz.push({ titel, kopf: spalten.map((s) => s[0]), rechts: spalten.map((s, k) => (k === kw || /\bEUR\b/.test(s[0]) ? k : -1)).filter((k) => k >= 0), zeilen: rest.map((e, i) => spalten.map(([, wert]) => alsText(wert(e, ab + i)))),
        summe: gesamt && kt >= 0 && rest.length > 1 ? spalten.map((s, k) => (k === kt ? 'Summe' : (k === kw ? gesamt : ''))) : null });
    };
    // Tabelle im Vordruck, je Eintrag eine Zeile. Hat der Vordruck weniger Zeilen als die Akte Einträge, fällt nichts weg: Der Rest kommt
    // zusammen in die letzte Zeile (nur bei Bezeichnung und Wert) oder auf das Zusatzblatt, das hinten an den Vordruck gehängt wird.
    // plaetze: je Zeile die Felder in der Reihenfolge der Spalten; spalten: [Überschrift, Wert(Eintrag, i), 'nr' | 'text' | 'wert' | '']
    c.reihen = (titel, liste, plaetze, spalten, was) => {
      const n = plaetze.length, m = liste.length;
      const zeile1 = (e, i, z) => spalten.forEach(([kopf, wert], k) => c.feld(plaetze[z][k], wert(e, i), titel ? `${titel} – ${kopf}${n > 1 ? ` (Zeile ${i + 1})` : ''}` : ''));
      if (m <= n) { liste.forEach((e, i) => zeile1(e, i, i)); return; }
      for (let i = 0; i < n - 1; i++) zeile1(liste[i], i, i);
      const rest = liste.slice(n - 1), letzte = plaetze[n - 1], spalte = (art) => spalten.findIndex((s) => s[2] === art);
      const kn = spalte('nr'), kt = spalte('text'), kw = spalte('wert');
      if (kw >= 0) c.feld(letzte[kw], eur(summe(rest, (e) => spalten[kw][1](e, 0))));
      if (kn >= 0) {          // eigene Nummern (z. B. die des Grundstücks) stehen da, wie sie sind; sonst von – bis
        const nrn = rest.map((e, i) => String(spalten[kn][1](e, n - 1 + i))), zahlen = nrn.every((t) => /^\d+$/.test(t)), folge = zahlen && nrn.every((t, i) => !i || +t === +nrn[i - 1] + 1);
        const einzeln = nrn.join(', ');
        c.feld(letzte[kn], n === m ? nrn[0] : (folge ? `${nrn[0]}–${nrn[nrn.length - 1]}` : (zahlen ? (c.passt(letzte[kn], einzeln) ? einzeln : '') : `${n}–${m}`)));
      }
      if (kt >= 0 && kw >= 0 && spalten.every((s) => s[2])) {
        const posten = rest.map((e, i) => { const t = alsText(spalten[kt][1](e, n - 1 + i)), z = alsText(spalten[kw][1](e, n - 1 + i)); return t + (z ? ` – ${z} EUR` : ''); });
        const text = [posten.join('\n'), posten.join('; ')].find((t) => c.passt(letzte[kt], t));
        if (text) { c.feld(letzte[kt], text); return; }
      }
      c.feld(letzte[kt >= 0 ? kt : 0], `${n > 1 ? rest.length + ' weitere' : m} ${was || 'Einträge'}: siehe Zusatzblatt`);
      aufZusatz(titel, rest, spalten, n - 1);
    };
    // Abschnitt, in dem je Spalte ein hohes Feld alle Einträge aufnimmt: Die Zeilen der Spalten bleiben auf gleicher Höhe (umbrochene Texte schieben
    // die Beträge mit), alle Spalten bekommen dieselbe Schriftgröße. Was nicht hineinpasst, kommt mit seiner Summe auf das Zusatzblatt.
    // Spalte 'nr': Die erste Nummer ist über dem Feld vorgedruckt, das Feld beginnt also mit der zweiten Zeile.
    c.spalten = (titel, plaetze, liste, spalten, was) => {
      const m = liste.length;
      if (!m) return;
      const f = plaetze.map((k) => (k === null ? null : karte.get(c.name(k)))), kn = spalten.findIndex((s) => s[2] === 'nr'), kt = Math.max(0, spalten.findIndex((s) => s[2] === 'text')), kw = spalten.findIndex((s) => s[2] === 'wert');
      const zellen = liste.map((e, i) => spalten.map(([, wert]) => alsText(wert(e, i)))), text = spalten.map((_, k) => k).filter((k) => k !== kn && plaetze[k] !== null);
      if (!text.every((k) => f[k])) {          // ohne Feldliste: einfach untereinander
        text.forEach((k) => { if (zellen.some((z) => z[k])) c.feld(plaetze[k], zellen.map((z) => z[k] || '–').join('\n')); });
        return;
      }
      const b = (k) => f[k].r[2] - f[k].r[0] - 5, h = (k) => f[k].r[3] - f[k].r[1] - 2, hoch = Math.min(...text.map(h)), nrF = kn >= 0 ? f[kn] : null;
      const passen = (n, fs, hoehe) => n * fs * 1.2 + (n > 1 ? 3 : 0) <= hoehe + 1;
      const zeilen = (z, fs) => Math.max(1, ...text.map((k) => (z[k] ? zeilenZahl(z[k], b(k), fs) : 1)));
      const worte = (z, fs) => text.every((k) => z[k].split(/[ \n]/).every((q) => breite(q, fs) <= b(k)));
      const start = Math.min(...text.map((k) => f[k].fs || 10));
      const schreib = (eintraege, fs) => {
        const je = eintraege.map((z) => zeilen(z, fs));
        text.forEach((k) => {
          if (!eintraege.some((z) => z[k])) return;
          const t = eintraege.map((z, i) => z[k] + '\n'.repeat(je[i] - (z[k] ? zeilenZahl(z[k], b(k), fs) : 1))).join('\n').replace(/\n+$/, '');
          c.feld(plaetze[k], t, `${titel} – ${spalten[k][0]}`); schrift[c.name(plaetze[k])] = fs;
        });
        if (nrF) {
          const z = [];
          let ab = 0;
          eintraege.forEach((e, i) => { if (i && e[kn]) z[ab - 1] = breite(e[kn], fs) <= b(kn) ? e[kn] : e[kn].split('.').pop(); ab += je[i]; });
          if (z.length) { c.feld(plaetze[kn], Array.from(z, (t) => t || '').join('\n')); schrift[c.name(plaetze[kn])] = fs; }
        }
      };
      const geht = (eintraege, fs) => {
        const je = eintraege.map((z) => zeilen(z, fs)), alle = je.reduce((s, n) => s + n, 0);
        return passen(alle, fs, hoch) && (!nrF || eintraege.length < 2 || passen(alle - je[je.length - 1], fs, h(kn)));
      };
      for (let fs = start; fs >= LESBAR; fs -= 0.5) if (zellen.every((z) => worte(z, fs)) && geht(zellen, fs)) { schreib(zellen, fs); return; }
      if (m === 1) { text.forEach((k) => c.feld(plaetze[k], zellen[0][k], `${titel} – ${spalten[k][0]}`)); return; }          // ein langer Eintrag: kürzen übernimmt einpassen
      if (!passen(2, start, hoch)) { c.reihen(titel, liste, [plaetze.map((k, i) => (i === kn ? null : k))], spalten, was); return; }          // Feld mit nur einer Zeile
      const restZeile = (n) => spalten.map((s, k) => (k === kt ? (n && m - n === 1 ? '1 weiterer Eintrag' : `${n ? m - n + ' weitere' : m} ${was || 'Einträge'}`) + ': siehe Zusatzblatt' : (k === kw ? eur(summe(liste.slice(n), (e) => spalten[kw][1](e, 0))) : '')));
      let n = m - 1;
      while (n > 0 && !geht([...zellen.slice(0, n), restZeile(n)], LESBAR)) n--;
      schreib([...zellen.slice(0, n), restZeile(n)], LESBAR);
      aufZusatz(titel, liste.slice(n), spalten, n);
    };
    return c;
  }

  // ---------- Was mehrere Vordrucke brauchen ----------
  // Summe einer Liste; leer, wenn bei keinem Eintrag ein Betrag bekannt ist (sonst stünde dort 0,00)
  const summeWenn = (liste, f) => ((liste || []).some((q) => zahl(f(q)) !== null) ? summe(liste, f) : '');
  const unterhaltListe = (a) => (a.unterhaltKeine ? [] : zeilen(a.unterhalt, 'unterhalt'));
  // Zinsen und Tilgung der eigenen Wohnung gehören zu den Wohnkosten (siehe hausrate) und stehen hier nicht noch einmal
  const verpflichtungen = (a, nurEigene) => {
    const liste = zeilen(a.verpflichtungen), b = a.betrieb || {}, vorweg = [];
    if (nurEigene) return liste;
    // Miete der Geschäftsräume, solange es sie noch gibt - außer sie ist schon als Verpflichtung eingetragen
    if (a.verfahren !== 'verbraucher' && b.raeume === 'vorhanden' && ['miete', 'pacht'].includes(b.raeumeArt) && zahl(b.miete)
      && !liste.some((q) => /miete|pacht|leasing.*(halle|b(ü|ue)ro)/i.test(q.art) && (a.verfahren === 'kapital' || /gesch(ä|ae)ft|gewerbe|betrieb|laden|werkstatt|lager|halle|b(ü|ue)ro|praxis/i.test(q.art))))
      vorweg.push({ art: (b.raeumeArt === 'pacht' ? 'Pacht' : 'Miete') + ' der Geschäftsräume' + (String(b.vermieter || '').trim() ? ', ' + teile(b.vermieter)[0] : ''), betrag: b.miete });
    // „außergewöhnliche Belastungen“ fragt der Vordruck in derselben Tabelle ab
    const text = (q) => String(q.art || '').trim().toLowerCase(), lasten = a.verfahren === 'kapital' ? [] : zeilen(a.besondereLasten).filter((q) => !liste.some((r) => text(r) === text(q)));
    return vorweg.concat(liste, lasten);
  };
  const taetigkeitVon = (a) => { const p = a.person, ar = a.einkommen.arbeit; return p.taetigAls || (p.erwerbslos && !ar.firma && !zahl(ar.netto) ? '' : ar.taetigkeit); };
  // Angaben zur Arbeitsstelle ohne Betrag (Arbeitgeber, Anschrift, Personalnummer, Tätigkeit)
  const stelleDa = (a) => ['firma', 'strasse', 'hausnr', 'plz', 'ort', 'personalnr'].some((k) => String(a.einkommen.arbeit[k] || '').trim()) || (!a.person.erwerbslos && !!String(a.einkommen.arbeit.taetigkeit || '').trim());
  // In der eigenen Wohnung treten Zinsen und Tilgung an die Stelle der Kaltmiete (die Erklärung über die Verhältnisse hat dafür eigene Felder)
  const hausrate = (a) => (a.verfahren !== 'kapital' && a.wohnen.art === 'eigentum' ? zahl(a.wohnen.zinsen) || 0 : 0), kaltmiete = (a) => (zahl(a.wohnen.kalt) || 0) + hausrate(a);
  const wohnkosten = (a) => kaltmiete(a) + (zahl(a.wohnen.heizung) || 0) + (zahl(a.wohnen.neben) || 0);
  const hausHinweis = (a) => (hausrate(a) ? [{ art: `Zinsen und Tilgung für die eigene Wohnung (${eur(hausrate(a))} EUR) sind in den Wohnkosten enthalten` }] : []);
  // regelmäßige Verpflichtungen im Monat: Barunterhalt, eigener Anteil an den Wohnkosten, weitere Zahlungen
  const monatlicheLasten = (a) => summe(unterhaltListe(a), (u) => (u.art === 'bar' ? u.betrag : 0)) + (zahl(a.wohnen.selbst) || wohnkosten(a)) + summe(verpflichtungen(a), (q) => q.betrag);
  // Verbindlichkeiten aus Arbeitsverhältnissen: ausdrücklich beantwortet, sonst aus den Rückständen des Betriebs oder der Entscheidungshilfe
  const arbeitsverbindlich = (a) => {
    const b = a.betrieb || {}, o = a.einordnung || {};
    return (a.insolvenz || {}).arbeitsverbindlichkeiten || (b.lohn === 'ja' || b.sv === 'ja' ? 'ja' : '') || (b.lohn === 'keine' && b.sv === 'keine' ? 'nein' : '')
      || (o.selbst === 'frueher' ? o.arbeit || '' : (o.selbst === 'nie' ? 'nein' : ''));
  };
  const arbeitsBetrag = (a) => zahl((a.insolvenz || {}).arbeitsBetrag) || (a.betrieb.lohn === 'ja' ? zahl(a.betrieb.lohnRueckstand) || 0 : 0) + (a.betrieb.sv === 'ja' ? zahl(a.betrieb.svRueckstand) || 0 : 0);
  // „Name, Straße, Ort“ in Name und Anschrift teilen
  const teile = (t) => { const s = String(t || '').trim(), i = s.search(/[,\n]/); return i < 0 ? [s, ''] : [s.slice(0, i).trim(), s.slice(i + 1).replace(/^[\s,]+/, '')]; };
  // Außenstände: eigene Liste (Schuldner, Betrag, Fälligkeit ...) und ältere Einträge unter „Versicherungen, Forderungen“
  const aussenstaende = (a) => zeilen(a.vermoegen.kunden)
    .concat((a.vermoegen.forderungen || []).filter((q) => q.art === 'kunden').map((q) => ({ name: q.bez, betrag: q.wert })));
  const forderungenOhneKunden = (a) => (a.vermoegen.forderungen || []).filter((q) => q.art !== 'kunden');
  const auftraege = (a) => zeilen(a.vermoegen.auftraege);
  const anteile = (a) => zeilen(a.vermoegen.anteile);
  // Die Regelinsolvenz hat für Wertpapiere und verliehenes Geld kein eigenes Blatt: Papiere stehen dort bei den Beteiligungen (4 C), Geldforderungen bei den sonstigen Zahlungsansprüchen (4 I)
  function ohnePapiere(a) {
    const konten = a.vermoegen.konten || [], ist = (arten) => konten.filter((k) => arten.includes(k.art)), stand = (k) => (k.stichtag ? 'Stand ' + datum(k.stichtag) : ''), papiere = ist(PAPIERE), geld = ist(GELDFORDERUNGEN);
    if (!papiere.length && !geld.length) return a;
    return Object.assign({}, a, { vermoegen: Object.assign({}, a.vermoegen, { konten: konten.filter((k) => !papiere.includes(k) && !geld.includes(k)),
      anteile: (a.vermoegen.anteile || []).concat(papiere.map((k) => ({ form: label(KONTOARTEN, k.art), name: k.bank, register: zeile(k.nr, stand(k)), kurs: k.stand }))),
      forderungen: (a.vermoegen.forderungen || []).concat(geld.map((k) => ({ art: 'sonstige', bez: zeile(label(KONTOARTEN, k.art), k.bank, k.nr, stand(k)), wert: k.stand }))) }) });
  }
  const beteiligungText = (a) => [String(a.vermoegen.beteiligungen || '').trim(), ...anteile(a).map((q) => zeile(q.form, q.name, eur(q.kurs || q.nenn) ? eur(q.kurs || q.nenn) + ' EUR' : ''))].filter(Boolean).join('; ');
  const schenkungen = (a) => zeilen(a.vermoegen.schenkungen);
  const veraeusserungen = (a) => zeilen(a.vermoegen.veraeusserungen, 'veraeusserungen');
  // Art der Gesellschaft, an der eine Beteiligung besteht: die Vordrucke haben dafür getrennte Abschnitte
  const beteiligungsArt = (q) => { const t = zeile(q.form, q.name); return /genossenschaft|\be\.?g\.?(?![a-zäöü])/i.test(t) ? 'geno' : (/still/i.test(t) ? 'still' : (/\b(kg|ohg|gbr|partg|partnerschaft|kommandit\S*|bgb-gesellschaft)\b/i.test(t) && !/gmbh-anteil/i.test(t) ? 'person' : 'kapital')); };
  const beteiligungen = (a) => (String(a.vermoegen.beteiligungen || '').trim() ? [{ form: String(a.vermoegen.beteiligungen).trim() }] : []).concat(anteile(a));
  const NAHESTEHEND = [['ehegatte', 'Ehegatte/Lebenspartner'], ['lebensgefaehrte', 'Lebensgefährte (häusliche Gemeinschaft)'], ['kinder', 'Kinder, Enkel'], ['eltern', 'Eltern, Großeltern, Geschwister'],
    ['ehegatteDer', 'Ehegatte einer dieser Personen'], ['gesellschaft', 'Gesellschaft, an der eine nahestehende Person beteiligt ist'], ['sonstige', 'andere nahestehende Person']];
  // Grundstücke: Eigentum, Erbbaurecht, Recht an fremdem Grundstück (Nießbrauch, Wohnrecht, Dienstbarkeit) oder Bau auf fremdem Boden
  // Gegenstände, die für die Arbeit gebraucht werden (§ 811 ZPO): gruppen = [[Nummernkopf oder Abschnitt, Liste, Nummer?]] -> „2.1.1 (Pkw VW Golf)“
  const noetigText = (gruppen) => {
    const alle = gruppen.flatMap(([kopf, liste, nummer]) => liste.map((q, i) => ({ q, nr: nummer ? nummer(kopf, i, liste) : `${kopf}.${i + 1}` })).filter((e) => e.q.noetig));
    return alle.map((e) => (alle.length < 3 ? `${e.nr} (${String(e.q.bez || '').split(/[,;\n]/)[0].trim()})`.replace(' ()', '') : e.nr)).join(', ');
  };
  const ohneGericht = (t) => String(t || '').replace(/^\s*(Amtsgericht|AG)\s+/i, '').trim();
  const grundArt = (q) => { const t = String(q.art || '').toLowerCase(); return /erbbau/.test(t) ? 'erbbau' : (/vorkaufsrecht|vormerkung|reallast|dauerwohnrecht|dauernutzungsrecht/.test(t) ? 'sonstrecht' : /nie(ß|ss)brauch|wohn(ungs)?recht|leibgeding|altenteil|dienstbarkeit/.test(t) ? 'recht' : (/fremde?[nmr]?\s+(grund|boden)|gartenhaus|laube/.test(t) ? 'fremd' : 'eigentum')); };
  const abteilung = (q) => q.abt + (q.lfd ? ', Nr. ' + q.lfd : '');
  const grundbuch = (q) => zeile(q.grundbuchamt ? 'Amtsgericht ' + ohneGericht(q.grundbuchamt) : '', q.gemarkung, q.blatt ? 'Blatt ' + q.blatt : '');
  // Belastungen: die Gläubiger mit Grundschuld oder Hypothek; was beim Grundstück darüber hinaus als Belastung steht, bekommt eine eigene Zeile
  function belastungen(a) {
    const grund = a.vermoegen.grundstuecke || [], eins = grund.length === 1 ? grund[0] : null, je = grund.map((q, i) => ({ nr: String(i + 1), art: 'Grundpfandrechte', abt: 'III', wer: '', betrag: zahl(q.belastung) || 0, lage: q.lage || '' })).filter((q) => q.betrag);
    const sg = sicherungen(a).filter((s) => s.an === 'grundstueck').map((s) => ({ nr: eins ? '1' : '', art: wasMitTag(s), abt: 'III', lfd: String(s.g.sichNr || '').trim(), wer: s.wer, betrag: s.betrag, lage: eins ? eins.lage || '' : '' }))
      .sort((q, r) => (parseInt(q.lfd, 10) || 999) - (parseInt(r.lfd, 10) || 999));          // in der Reihenfolge der Abteilung III
    if (!sg.length) return je;
    const mehr = Math.round((summe(je, (q) => q.betrag) - summe(sg, (q) => q.betrag)) * 100) / 100;
    return mehr > 1 ? sg.concat({ nr: eins ? '1' : '', art: 'weitere eingetragene Belastungen', abt: 'III', wer: '', betrag: mehr, lage: eins ? eins.lage || '' : '' }) : sg;
  }
  // Betriebsvermögen: Einzelposten (als „betrieblich“ gekennzeichnet) und die Summen je Gruppe. Steht dasselbe an beiden Stellen, zählt es nur einmal:
  // Es gilt der höhere Betrag, und nur was die Einzelposten nicht erklären, erscheint als Sammelangabe.
  const BETRIEBSARTEN = ['maschine', 'bga', 'landmaschine', 'waren', 'immateriell'];
  const istBetrieblich = (a, q) => a.verfahren === 'kapital' || !!q.betrieb || BETRIEBSARTEN.includes(q.art);
  const GRUPPEN = { anlagen: ['maschine'], kfz: ['pkw', 'lkw', 'anhaenger', 'motorrad', 'landmaschine'], ausstattung: ['bga', 'hausrat', 'wert', 'baute'], waren: ['waren'] };
  const SAMMEL = { anlagen: 'Technische Anlagen, Maschinen', kfz: 'Fahrzeuge des Betriebs', ausstattung: 'Betriebs- und Geschäftsausstattung', waren: 'Warenvorräte, Rohstoffe' };
  function betriebsvermoegen(a) {
    const bv = a.vermoegen.betrieb || {}, geg = (a.vermoegen.gegenstaende || []).filter((q) => istBetrieblich(a, q)), r = {};
    Object.keys(GRUPPEN).forEach((k) => {
      const posten = geg.filter((q) => GRUPPEN[k].includes(q.art)), einzeln = summe(posten, (q) => q.wert), gesamt = zahl(bv[k]) || 0, offen = gesamt - einzeln > 0.004 ? gesamt - einzeln : 0;
      r[k] = { posten: offen ? posten.concat({ art: k, bez: (posten.length ? 'übrige ' : '') + SAMMEL[k] + ' (Sammelangabe)', wert: offen, sammel: true }) : posten, wert: gesamt || posten.some((q) => zahl(q.wert) !== null) ? Math.max(einzeln, gesamt) : '', bel: zahl(bv[k + 'Bel']) || 0, belFest: zahl(bv[k + 'Bel']) !== null };
    });
    const im = geg.filter((q) => q.art === 'immateriell');
    r.immateriell = { posten: im, wert: summeWenn(im, (q) => q.wert), bel: 0 };
    r.summe = summeWenn(Object.keys(GRUPPEN), (k) => r[k].wert);
    r.da = Object.keys(GRUPPEN).some((k) => r[k].posten.length > 0 || r[k].bel > 0);
    return r;
  }

  // ---------- Sicherheiten der Gläubiger ----------
  const SICHERHEITEN = [['vorbehalt', 'Eigentumsvorbehalt'], ['uebereignung', 'Sicherungsübereignung'], ['abtretung', 'Abtretung (Lohn, Forderungen, Versicherung)'], ['verpfaendung', 'Verpfändung'],
    ['pfaendung', 'Pfändung / Zwangsvollstreckung'], ['grundpfand', 'Grundschuld / Hypothek'], ['sonstige', 'Bürgschaft / sonstige Sicherheit']];
  const SICHER_AN = [['fahrzeug', 'Fahrzeug'], ['sache', 'Hausrat, Maschinen, andere Sachen'], ['waren', 'Waren, Vorräte'], ['lohn', 'Lohn, Gehalt, Rente'], ['forderung', 'Außenstände, Forderungen'],
    ['versicherung', 'Versicherung'], ['konto', 'Konto, Sparguthaben, Kaution'], ['grundstueck', 'Grundstück, Wohnung'], ['beteiligung', 'Beteiligung, Wertpapiere'], ['dritte', 'Sicherheit eines Dritten (z. B. Bürge)']];
  // Welcher Art ist die Sicherheit? Steht es nicht ausdrücklich in der Akte, wird es aus dem Text gelesen („Sicherungsübereignung Pkw“)
  function sicherheitArten(g) {
    const t = String(g.sicherheit || '').toLowerCase().trim();
    if (!t || /^(keine?r?|nein|ohne|nicht|ungesichert|unbesichert|-+|–|\/|x)(?![a-zäöüß])/.test(t)) return [];
    if (g.sichArt) return [g.sichArt];
    const r = [[/grundschuld|hypothek|grundpfand|sicherungshypothek/, 'grundpfand'], [/vorbehalt/, 'vorbehalt'], [/(ü|ue)bereign|sicherungseigentum/, 'uebereignung'], [/abtret|abgetreten|zession/, 'abtretung'],
      [/verpf(ä|ae)nd|pfandrecht/, 'verpfaendung'], [/(^|[^r])pf(ä|ae)ndung|gepf(ä|ae)ndet|vollstreck/, 'pfaendung'], [/b(ü|ue)rg/, 'sonstige']].filter(([m]) => m.test(t)).map(([, art]) => art);
    return r.length ? r : ['sonstige'];
  }
  function sicherheitAn(g) {
    const t = String(g.sicherheit || '').toLowerCase(), arten = sicherheitArten(g);
    if (!arten.length) return '';
    if (arten.includes('grundpfand')) return g.sichAn === 'dritte' ? 'dritte' : 'grundstueck';
    if (g.sichAn) return g.sichAn;
    if (arten.every((k) => k === 'sonstige') && /b(ü|ue)rg/.test(t)) return 'dritte';
    const m = [[/grundst(ü|ue)ck|eigentumswohnung|immobilie/, 'grundstueck'], [/versicherung|police/, 'versicherung'], [/lohn|gehalt|arbeitseinkommen|arbeitsentgelt|rente|bez(ü|ue)ge|einkommen/, 'lohn'],
      [/pkw|lkw|auto(?!mat)|fahrzeug|kfz|wagen|motorrad|anh(ä|ae)nger|transporter|roller/, 'fahrzeug'], [/konto|guthaben|sparbuch|bauspar|kaution/, 'konto'], [/anteil|aktie|depot|wertpapier/, 'beteiligung'],
      [/global|forderung|au(ß|ss)enst|zession|debitor/, 'forderung'], [/waren|vorr(ä|ae)te|warenlager/, 'waren']].find(([r]) => r.test(t));
    return m ? m[1] : (arten.some((k) => ['vorbehalt', 'uebereignung', 'verpfaendung', 'pfaendung'].includes(k)) ? 'sache' : (arten.includes('abtretung') ? 'forderung' : ''));
  }
  const hatSicherheit = (g) => sicherheitArten(g).length > 0;
  const sicherungen = (a) => glListe(a).map((g, i) => ({ g, nr: i + 1, arten: sicherheitArten(g), an: sicherheitAn(g), betrag: glSumme(g), was: String(g.sicherheit || '').trim() || label(SICHERHEITEN, g.sichArt),
    tag: datum(g.sichDatum), wer: zeile(g.name, g.strasse, plzOrt(g)) })).filter((s) => s.arten.length);
  const wasMitTag = (s) => s.was + (s.tag && !s.was.includes(s.tag) ? ' vom ' + s.tag : '');
  // Zwangssicherungshypothek (§ 867 ZPO): steht beim Grundstück und zugleich bei den Maßnahmen der Zwangsvollstreckung
  const istZwangshypothek = (s) => s.arten[0] === 'grundpfand' && /zwangs-?\s?(sicherungs)?-?hypothek|hypothek.*(zwang|§\s*867|vollstreck)|(zwang|vollstreck).*hypothek/i.test(s.was);
  const massnahmen = (sich) => sich.filter((s) => s.arten[0] === 'pfaendung' || istZwangshypothek(s));
  // Summe der Forderungen, für die ein Vermögenswert dieser Art als Sicherheit dient
  const gesichertAn = (a, ...an) => sicherungen(a).filter((s) => an.includes(s.an)).reduce((s, q) => s + q.betrag, 0);
  // Forderungsgrund mit Aktenzeichen; „nahestehende Person“, wo der Vordruck dafür kein Kästchen hat
  // Passt Grund und Aktenzeichen zusammen nicht lesbar in das Feld, nimmt einpassen die kurze Fassung k; das Zeichen steht dann auf dem Zusatzblatt (nr: Nummer des Gläubigers)
  const AZ_ART = /^\s*(az\b|nr\b|re\b|kd\b|bn\b|kredit|darlehen|vertrag|konto|kunden|rechnung|mandat|vorgang|akt|[a-zäöüß.]+[-\s]?(nr|nummer|zeichen|konto)\b)/i;
  const glGrund = (g, nahe, nr) => {
    const az = g.az && !String(g.grund || '').includes(g.az) ? (AZ_ART.test(g.az) ? '' : 'Az. ') + g.az : '', nah = nahe && g.nahestehend ? 'nahestehende Person (§ 138 InsO)' : '', t = zeile(g.grund, az, nah);
    return az && String(g.grund || '').trim() ? { t, k: zeile(g.grund, nah), az: [nr ? String(nr) : '', g.name || '', g.az] } : t;
  };
  const nachHoehe = (liste) => liste.slice().sort((q, r) => (zahl(r.haupt) || 0) - (zahl(q.haupt) || 0));

  // ---------- Namen und Tage ----------
  // „Rechtsanwältin Dr. Erika Beispiel“ -> Beruf, akademischer Grad, Vorname, Name (Anlage 1 der Verbraucherinsolvenz hat dafür getrennte Felder)
  function personTeile(t) {
    const r = { beruf: '', grad: '', vorname: '', name: '' };
    let s = String(t || '').trim(), m = /^((?:Rechtsanw(?:alt|ältin)|Fachanw\S+(?:\s+für\s+\S+)?|Steuerberater(?:in)?|Notar(?:in)?|Schuldnerberater(?:in)?|Insolvenzberater(?:in)?|Wirtschaftsprüfer(?:in)?|Assessor(?:in)?(?:\s+jur\.)?)(?:\s+(?:und|u\.|&)\s+(?:Rechtsanw|Fachanw|Steuerb|Notar|Mediator|Wirtschafts)\S*)?)\s+(\S.*)$/i.exec(s);
    if (m) { r.beruf = m[1]; s = m[2]; }
    m = /^((?:(?:Prof|Dr|Dipl|Mag|jur|rer|pol|h\.\s?c|LL\.\s?M|M\.\s?A|B\.\s?A)\.?(?:-\S+)?\s*)+)\s(\S.*)$/.exec(s);
    if (m) { r.grad = m[1].trim(); s = m[2]; }
    m = /^(.*\S)\s+((?:von|van|vom|zu|zur|de|der|den|ten|al|el)\s.*\S|\S+)$/i.exec(s);
    if (m) { r.vorname = m[1]; r.name = m[2]; } else r.name = s;
    return r;
  }
  const plusTage = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  // Fälligkeit jeden Monat am Tag des Planbeginns: „01. des Monats“
  const tagImMonat = (iso) => { const t = +String(iso || '').slice(8, 10) || 5; return t > 28 ? 'letzten Tag des Monats' : String(t).padStart(2, '0') + '. des Monats'; };

  // ---------- Außergerichtliche Einigung: Wie steht der Versuch? ----------
  // Der Plan gilt als gescheitert, sobald ein Gläubiger ablehnt oder die Frist ohne Antwort verstrichen ist. frist: Tag des Versands -> Fristende (sonst 3 Wochen)
  const PLAN_FRIST = 21;
  function einigungStand(a, heute, frist) {
    const gl = glListe(a), h = heute || heuteIso(), ist = (d) => /^\d{4}-\d{2}-\d{2}/.test(d || ''), betrag = (l) => l.reduce((s, g) => s + glSumme(g), 0);
    const ende = (g) => (frist ? frist(g.zweit) : plusTage(g.zweit.slice(0, 10), PLAN_FRIST));
    const raus = gl.filter((g) => g.zweit), ja = gl.filter((g) => g.planAntwort === 'ja'), nein = gl.filter((g) => g.planAntwort === 'nein'), stumm = gl.filter((g) => !g.planAntwort && ist(g.zweit));
    const fristen = stumm.map(ende), alle = gl.length > 0 && gl.every((g) => g.zweit || g.planAntwort), offen = gl.length - ja.length - nein.length - fristen.filter((t) => t < h).length;
    const laut = gl.length > 0 && (nein.length > 0 || (alle && !offen && ja.length < gl.length)), absagen = nein.map((g) => g.planAntwortAm).filter(ist), hand = (a.einigung && a.einigung.gescheitertAm) || '';
    const am = !laut ? '' : (offen ? absagen : absagen.concat(fristen)).sort().pop() || '';
    // laut: ergibt sich aus den Antworten; erfasst: Versand oder Antworten sind überhaupt eingetragen
    // still: Frist ohne Antwort abgelaufen, laeuft: Frist noch offen, ohne: Plan nicht versandt; mehrheit: nach Köpfen und Summen (§ 309 InsO)
    const summe = betrag(gl), jaSumme = betrag(ja);
    return { gl, raus, ja, nein, stumm, alle, offen, laut, gescheitert: laut || !!hand, erfasst: raus.length + ja.length + nein.length > 0, am: hand || am, vorschlag: am, summe, jaSumme, ende, betrag,
      still: stumm.filter((g) => ende(g) < h), laeuft: stumm.filter((g) => ende(g) >= h), ohne: gl.filter((g) => !g.planAntwort && !ist(g.zweit)), mehrheit: ja.length * 2 > gl.length && jaSumme * 2 > summe };
  }
  // Der Plan, wie er verschickt wurde (gespeichert beim Erzeugen der Zweitschreiben), gegen den Plan von heute: Was hat sich geändert?
  function planAenderungen(alt, pr) {
    if (!alt || !alt.art || !pr) return [];
    const art = { raten: 'Ratenplan', einmal: 'Einmalzahlung', null: 'Nullplan' }, geld = (x) => eur(x) || '0,00', l = [];
    if (alt.art !== pr.art) l.push(`${art[pr.art]} statt ${art[alt.art]}`);
    else if (pr.art === 'raten' && geld(alt.rate) !== geld(pr.rate)) l.push(`monatliche Gesamtrate ${geld(pr.rate)} EUR statt ${geld(alt.rate)} EUR`);
    else if (pr.art === 'einmal' && geld(alt.einmal) !== geld(pr.einmal)) l.push(`Einmalzahlung ${geld(pr.einmal)} EUR statt ${geld(alt.einmal)} EUR`);
    if (alt.art !== 'einmal' && pr.art !== 'einmal' && alt.laufzeit !== pr.laufzeit) l.push(`Laufzeit ${pr.laufzeit} statt ${alt.laufzeit} Monate`);
    if (alt.beginn && pr.beginn && alt.beginn !== pr.beginn) l.push(`Beginn am ${datum(pr.beginn)} statt am ${datum(alt.beginn)}`);
    if (alt.zahl !== pr.zeilen.length || alt.summe !== pr.summe) l.push(`Gesamtforderungen ${cent(pr.summe)} EUR (${pr.zeilen.length} Gläubiger) statt ${cent(alt.summe)} EUR (${alt.zahl} Gläubiger)`);
    return l;
  }
  const planUnterschied = (alt, pr) => { const l = planAenderungen(alt, pr); return l.length ? `Der gerichtliche Plan ist auf den aktuellen Stand gebracht: ${l.join('; ')}.` : ''; };
  // Tag des Plans, der dem Antrag beiliegt: die verschickte Fassung, sonst der erste Versand
  function planTag(a, st) {
    const raus = st.raus.map((q) => q.zweit).sort(), am = ((a.einigung || {}).plan || {}).am || '';
    return am && (raus.includes(am) || am < (raus[0] || '')) ? am : raus[0] || '';
  }
  // Anlage 2 A: Was von Hand eingetragen ist, geht vor; sonst ein Vorschlag aus den Antworten der Gläubiger. st: einigungStand, pr: Planrechnung
  function anlage2A(a, st, pr) {
    const ei = a.einigung || {}, gl = st.gl, da = (t) => String(t || '').trim(), nr = (g) => `Nr. ${gl.indexOf(g) + 1} (${g.name})`, v = { gruende: '', abweichung: '', abweichungText: '', aussicht: '', aussichtText: '' };
    if (st.gescheitert) {
      const gruende = new Map();          // gleiche Gründe zusammen: „Quote zu gering: Nr. 2 (…), Nr. 5 (…)“
      st.nein.forEach((g) => { const t = da(g.planGrund).replace(/[.;,\s]+$/, ''), k = t.toLowerCase(); if (t) (gruende.get(k) || gruende.set(k, { t, l: [] }).get(k)).l.push(g); });
      v.gruende = [...gruende.values()].map((x) => `${x.t}: ${x.l.map(nr).join(', ')}`).join('\n');
      if (!st.nein.length && st.still.length) v.gruende = `Kein Gläubiger hat den Plan ausdrücklich abgelehnt. ${st.still.length === 1 ? 'Ein Gläubiger hat' : st.still.length + ' Gläubiger haben'} innerhalb der Frist nicht geantwortet.`;
      if (st.erfasst && pr && pr.zeilen.length) { v.abweichungText = planUnterschied(ei.plan, pr); v.abweichung = v.abweichungText ? 'ja' : 'nein'; }
      // Aussichten: Mehrheit nach Köpfen und Summen erreicht oder nicht (§ 309 InsO). Hat niemand abgelehnt, bleibt die Wahl beim Büro – Schweigen gilt vor Gericht als Zustimmung (§ 307 Abs. 2 InsO)
      if (st.erfasst && (st.mehrheit || st.nein.length)) {
        const n = st.ja.length, anteil = st.summe ? ` mit ${eur(st.jaSumme) || '0,00'} EUR von ${eur(st.summe)} EUR (${pz(st.jaSumme / st.summe)} % der Summe)` : '';
        v.aussicht = st.mehrheit ? 'ja' : 'nein';
        v.aussichtText = (n ? `Dem Plan ${n === 1 ? 'hat' : 'haben'} ${st.mehrheit ? '' : 'nur '}${n} von ${gl.length} Gläubigern${anteil} zugestimmt` : 'Dem Plan hat kein Gläubiger zugestimmt')
          + (st.mehrheit ? '. Die fehlenden Zustimmungen kann das Gericht auf Antrag ersetzen (§ 309 InsO).'
            : `; ${st.nein.length === 1 ? 'ein Gläubiger hat' : st.nein.length + ' Gläubiger haben'} ihn abgelehnt. Die Mehrheit nach Köpfen und Summen, die eine Ersetzung der Zustimmungen durch das Gericht voraussetzt (§ 309 InsO), ist nicht erreicht.`);
      }
    }
    const abw = ei.abweichung || v.abweichung, aus = ei.aussicht || v.aussicht;
    return { vorschlag: v, gruende: da(ei.gruende) ? ei.gruende : v.gruende, abweichung: abw, abweichungText: abw === 'ja' ? (da(ei.abweichungText) ? ei.abweichungText : v.abweichungText) : '',
      aussicht: aus, aussichtText: da(ei.aussichtText) ? ei.aussichtText : (aus === v.aussicht ? v.aussichtText : '') };
  }

  // ============================================================
  // 1. Antrag auf Eroeffnung des Insolvenzverfahrens, natuerliche Person (Vordruck InsO 10, Stand 11/2026, 32 Seiten)
  //    Die Felder werden ueber ihre Nummer angesprochen (vordruck_regel.js): F(Nummer, Wert)
  // ============================================================
  const N1A = 12;          // Zeilen der Anlage 1 A
  function anlage1A(F, liste, ab) {
    liste.forEach((q, i) => { const f = 137 + 5 * i; const t = `Anlage 1 A, Gläubiger Nr. ${ab + i + 1}: `; F(f, String(ab + i + 1)); F(f + 1, glAnschrift(q), t + 'Name und Anschrift'); F(f + 2, glGrund(q, true, ab + i + 1), t + 'Forderungsgrund'); F(f + 3, eur(glSumme(q))); F(f + 4, hatSicherheit(q)); });
  }
  function antrag(a, e, x) {
    a = ohnePapiere(ohneLeere(a));
    const c = zuordner(x, REGEL_FELDER), F = c.feld, euro = (t) => (eur(t) ? eur(t) + ' EUR' : '');
    const p = a.person, an = a.antrag, ins = a.insolvenz, b = a.betrieb, g = a.gericht, v = a.vermoegen, ek = a.einkommen, fi = a.firma || {}, f = a.rsbFrueher || {};
    const kz = (x && x.buero) || e.kanzlei || {}, gl = glListe(a), od = ortDatum(a), uh = unterhaltListe(a), ar = ek.arbeit, wo = a.wohnen;
    const vollst = !!v.vollstaendig, alleNein = !!ek.vollstaendig, betriebVoll = !!b.vollstaendig;
    const hatBetrieb = !!(b.name || b.zweig || b.anschrift || b.besteht || b.hr);

    // ----- Seite 1 und 2: Antrag
    c.set('Z1 Gericht', zeile(ohneGericht(g.ort), g.strasse, g.plzOrt));          // dafuer hat der Vordruck kein Feld (server.py, ZUSATZ)
    F(1, p.name); F(2, p.vorname); F(3, p.strasse); F(4, plzOrt(p));
    F(an.rsb ? 6 : 5, true);
    if (an.rsb) {
      F(7, !!an.abtretung);
      if (f.gestellt === 'nein') F(8, true);
      if (f.gestellt === 'ja') {
        F(9, true); F(10, f.gestelltAngaben);
        if (f.ergebnis === 'erteilt') { F(11, true); F(12, f.ergebnisAngaben); }
        if (f.ergebnis === 'versagt') { F(13, true); F(14, f.ergebnisAngaben); if (f.versagungsgrund) F({ 5: 15, 6: 16, 7: 17, 8: 18, 9: 19, 10: 20 }[f.versagungsgrund], true); }
      }
      F(26, true);          // Versicherung der Angaben zu frueheren Antraegen (§ 287 Abs. 1 Satz 4 InsO)
    }
    F(21, !!an.stundung);
    if (an.unterlagen) { F(22, true); F(23, an.unterlagen, 'Antrag: weitere Unterlagen'); }
    if (vertretung(a) && (kz.name || kz.berater)) {
      F(25, true);
      F(24, [kz.berater || kz.name, kz.berater ? kz.name : '', zeile(kz.strasse, kz.plzOrt), zeile(kz.telefon ? 'Tel. ' + kz.telefon : '', kz.email)].filter(Boolean).join('\n'), 'Antrag: Verfahrensbevollmächtigte');
    }
    F(27, od);

    // ----- Seite 3: Fragebogen I, allgemeine Angaben
    F(29, p.name); F(30, p.vorname); F(31, p.geburtsname); F(32, p.fruehererName);
    F(33, [datum(p.geburtsdatum), p.geburtsort ? 'in ' + p.geburtsort : ''].filter(Boolean).join(' '));
    F(34, p.strasse); F(35, plzOrt(p)); F(36, zeile(p.telefon, p.mobil ? 'mobil ' + p.mobil : '')); F(37, p.telefax); F(38, p.email);
    const seit = datum(p.familienstandSeit);
    ({ ledig: () => F(40, true), verheiratet: () => { F(41, true); F(39, seit); }, geschieden: () => { F(44, true); F(42, seit); }, getrennt: () => { F(45, true); F(43, seit); },
      lebenspartnerschaft: () => { F(46, true); F(49, seit); }, lpbeendet: () => { F(46, true); F(49, seit ? 'beendet ' + seit : 'beendet'); }, verwitwet: () => { F(47, true); F(48, seit); } }[p.familienstand] || (() => {}))();
    if (uh.length) { F(51, true); F(50, String(uh.length)); } else if (a.unterhaltKeine) F(52, true);
    const beruf = taetigkeitVon(a), selbstDa = !!(p.selbstAls || p.selbstVon || p.selbstBis);
    // Läuft der Betrieb noch, ist die Selbständigkeit die jetzige Tätigkeit und keine ehemalige
    if (selbstDa && !p.selbstBis && (b.besteht === 'ja' || (a.einordnung || {}).selbst === 'jetzt' || ins.taetig === 'bin')) {
      const seitWann = p.selbstVon ? ', seit ' + datum(p.selbstVon) : '', neben = beruf && p.selbstAls && (ar.firma || zahl(ar.netto)) && !beruf.toLowerCase().includes(p.selbstAls.toLowerCase());
      const was = neben ? `${beruf}; selbständig als ${p.selbstAls}` : (beruf || p.selbstAls || 'selbständig');
      F(54, true); F(53, c.passt(53, was + seitWann) ? was + seitWann : was, 'Fragebogen I: zurzeit tätig als');
    } else {
      if (beruf) { F(54, true); F(53, beruf); }
      if (selbstDa) { F(56, true); F(55, p.selbstAls); F(57, datum(p.selbstVon)); F(58, datum(p.selbstBis)); }
    }
    F(59, !!p.erwerbslos);
    if (p.berufErlernt) { F(61, true); F(60, p.berufErlernt); }
    F(62, p.firma || [b.name, b.anschrift].filter(Boolean).join('\n'), 'Fragebogen I: Name und Anschrift der Firma');
    if (b.raeume === 'keine') { F(64, true); F(63, datum(b.raeumeSeit)); }
    if (b.raeume === 'vorhanden') F(65, true);

    // ----- Seite 4: Fragebogen II, Angaben zur Insolvenz
    if (ins.grund === 'zahlungsunfaehig') F(67, true);
    if (ins.grund === 'drohend') F(68, true);
    F(69, ins.ursachen, 'Fragebogen II: Ursachen der Insolvenz');
    const bereich = ins.bereich || b.zweig || p.selbstAls;
    F(70, bereich ? bereich + (ins.taetig === 'war' ? ' (frühere Tätigkeit)' : '') : '', 'Fragebogen II: Tätigkeitsbereich');
    F(71, zeile(ins.anwaltName, ins.anwaltAnschrift) || (ins.anwalt ? 'ja' : ''), 'Fragebogen II: anwaltlich vertreten durch');
    F(72, zeile(b.stbName, b.stbAnschrift, b.stbTelefon ? 'Tel. ' + b.stbTelefon : '') || (ins.steuerberater ? 'ja' : ''), 'Fragebogen II: steuerlich beraten durch');
    if (gl.length) { F(73, String(gl.length)); F(74, eur(glGesamt(a))); }
    const arb = arbeitsverbindlich(a);
    if (arb === 'ja') { F(76, true); F(75, eur(arbeitsBetrag(a) || '')); }
    if (arb === 'nein') F(77, true);

    // ----- Seite 5: Fragebogen III, (ehemaliger) Geschaeftsbetrieb (jede Angabe zaehlt, auch wenn der Name der Firma fehlt)
    if (b.hr === 'ja') { F(78, true); F(80, b.hrGericht); F(82, true); F(81, String(b.hrNr || '').replace(/^\s*HRA\s*/i, '')); }
    if (b.hr === 'nein') F(79, true);
    if (b.besteht === 'ja') F(83, true);
    if (b.besteht === 'nein') { F(85, true); F(84, datum(fi.eingestelltSeit || p.selbstBis)); }
    if (b.alter === 'unter8') F(88, true); else if (b.alter === 'ab8') F(89, true); else if (hatBetrieb && p.selbstVon) { F(87, true); F(86, 'gegründet am ' + datum(p.selbstVon)); }
    const ohneLeute = b.keineMitarbeiterSeit || (String(b.mitarbeiter).trim() === '0' && !zahl(b.azubis));
    if (ohneLeute) { F(93, true); F(92, datum(b.keineMitarbeiterSeit)); }
    else if (b.mitarbeiter || b.azubis) { F(91, true); F(90, zeile(b.mitarbeiter, zahl(b.azubis) ? b.azubis + ' Auszubildende' : '')); }
    if (b.sv === 'keine') F(94, true);
    if (b.sv === 'ja') { F(96, true); F(95, zeile(datum(b.svSeit), euro(b.svRueckstand), b.svBei), 'Fragebogen III: rückständige Sozialversicherungsbeiträge'); }
    if (b.lohn === 'keine') F(97, true);
    if (b.lohn === 'ja') { F(99, true); F(98, zeile(datum(b.lohnSeit), euro(b.lohnRueckstand), b.lohnFuer), 'Fragebogen III: Gehalts- und Lohnrückstände'); }
    if (b.raeume !== 'keine') {
      F(100, b.raeumeArt === 'eigentum'); F(101, b.raeumeArt === 'miete'); F(102, b.raeumeArt === 'pacht'); F(103, eur(b.miete));
      const [vn, va] = teile(b.vermieter);
      F(104, vn); F(105, va);
      F(106, fi.mietvertrag === 'laeuft');
      if (fi.mietvertrag === 'gekuendigt') { F(108, true); F(107, datum(fi.mietvertragZum)); }
      if (fi.mietvertrag === 'befristet') { F(110, true); F(109, datum(fi.mietvertragZum)); }
      F(111, fi.mietrueckstand === 'keine');
      if (fi.mietrueckstand === 'ja') { F(113, true); F(112, eur(fi.mietrueckstandBetrag)); }
      if (fi.mietsicherheit) { F(115, true); F(114, eur(fi.mietsicherheitBetrag)); }
      F(116, !!fi.pfandrecht);
    }

    // ----- Seite 6: Anlagen (die Kaestchen 117 bis 132 setzt blattwahl nach den benutzten Blaettern), Versicherung
    F(133, true); F(134, true); F(135, od);

    // ----- Seite 7: Anlage 1 A, Seiten 8 bis 10: Anlage 1 B
    if (an.verzeichnis !== '1B') {
      anlage1A(F, gl.slice(0, N1A), 0); F(197, od);
    } else {
      const nr = (q) => String(gl.indexOf(q) + 1), reihe = (ab, breit, n) => Array.from({ length: n }, (_, i) => Array.from({ length: breit }, (__, k) => ab + breit * i + k));
      const wer = ['Name und Anschrift des Gläubigers', (q) => glAnschrift(q), 'text'], wieviel = ['Forderung EUR', (q) => eur(glSumme(q)), 'wert'], kopf = ['Nr.', nr, 'nr'];
      const lang = [kopf, wer, ['Forderungsgrund', (q) => glGrund(q, true, nr(q)), ''], wieviel], sicher = ['gesichert', (q) => hatSicherheit(q), ''];
      c.reihen('', nachHoehe(gl).slice(0, 6), reihe(199, 5, 6), [...lang, sicher]);
      c.reihen('', nachHoehe(gl.filter(hatSicherheit)).slice(0, 6), reihe(229, 5, 6), [...lang, ['gesichert durch', (q) => q.sicherheit || label(SICHERHEITEN, q.sichArt), '']]);
      c.reihen('Anlage 1 B, III. Forderungen der Finanzverwaltung', gl.filter((q) => q.kategorie === 'finanz'), reihe(259, 4, 3), [kopf, wer, wieviel, sicher], 'Gläubiger');
      c.reihen('Anlage 1 B, IV. Forderungen der Sozialversicherungsträger', gl.filter((q) => q.kategorie === 'sozial'), reihe(271, 4, 7), [kopf, wer, wieviel, sicher], 'Gläubiger');
      c.reihen('Anlage 1 B, V. Forderungen aus betrieblicher Altersversorgung', gl.filter((q) => q.kategorie === 'altersversorgung'), reihe(299, 4, 3), [kopf, wer, wieviel, sicher], 'Gläubiger');
      c.reihen('Anlage 1 B, VI. Sonstige Gläubiger', gl.filter((q) => !q.kategorie || q.kategorie === 'sonstige'), reihe(311, 5, 14), [...lang, sicher], 'Gläubiger');
      F(381, od);
    }

    // ----- Seiten 11 und 12: Anlage 2, allgemeine geschaeftliche Angaben
    F(383, b.name, 'Anlage 2: Name der Firma'); F(384, b.anschrift, 'Anlage 2: Anschrift der Firma'); F(385, fi.weitereAnschriften, 'Anlage 2: weitere Geschäftsanschriften'); F(386, b.zweig, 'Anlage 2: Geschäftszweig');
    if (b.mitnutzer || b.mitnutzerTelefon) { F(388, true); const [mn, ma] = teile(b.mitnutzer); F(389, mn); F(390, ma); F(391, b.mitnutzerTelefon); } else if (betriebVoll) F(387, true);
    const kk = String(b.krankenkasse || ''), kassen = kk.split(/[;\n]/.test(kk) || /\d/.test(kk) ? /[;\n]/ : /,/).map((t) => t.trim()).filter(Boolean);
    kassen.slice(0, 4).forEach((t, i) => F(392 + i, i === 3 && kassen.length > 4 ? kassen.slice(3).join('; ') : t));
    F(396, fi.betriebsrat === 'nein');
    if (fi.betriebsrat === 'ja') { F(397, true); const [bn, ba] = teile(fi.betriebsratVorsitz); F(398, bn); F(399, ba); }
    F(400, fi.altersversorgung === 'nein'); F(401, fi.altersversorgung === 'ja');
    if (b.stbName || ins.steuerberater) { F(403, true); F(404, b.stbName); F(405, b.stbAnschrift); F(406, b.stbTelefon); } else if (betriebVoll) F(402, true);
    if (fi.buchhaltung === 'intern') { F(408, true); F(407, datum(fi.buchhaltungBis)); }
    if (fi.buchhaltung === 'extern') { F(409, true); F(410, datum(fi.buchhaltungBis)); }
    F(411, fi.est); F(412, fi.gewst); F(413, fi.ust); F(414, fi.ustva); F(415, fi.lsta); F(416, datum(fi.jahresabschluss));
    if (ins.anwalt || ins.anwaltName) { F(418, true); F(419, ins.anwaltName); F(420, ins.anwaltAnschrift); } else if (betriebVoll) F(417, true);
    const verfahren = String(b.verfahren || '').split('\n').map((t) => t.trim()).filter(Boolean);
    if (verfahren.length) c.reihen('Anlage 2: laufende Zivil- und Mahnverfahren', verfahren.map((bez) => ({ bez })), [[421], [422], [423]], [['Verfahren (Parteien, Gericht, Aktenzeichen)', (q) => q.bez, 'text']], 'Verfahren');
    else if (betriebVoll) F(421, 'keine');

    // ----- Seite 13: Anlage 3, Abtretungserklaerung
    if (an.rsb && an.abtretung) F(424, od);

    // ----- Seite 14: Anlage 4, Grundstuecke, Betriebsvermoegen
    const grund = v.grundstuecke || [], alle = (k) => grund.map(k).filter(Boolean).join('; ');
    const last = grund.length ? belastungen(a) : [], belastet = summe(last, (q) => q.betrag);
    if (grund.length) {
      F(428, true); F(427, (grund.length > 1 ? `${grund.length} Objekte (Ergänzungsblatt 4 B): ` : '') + (alle((q) => q.art) || (grund.length > 1 ? '' : 'Grundstück')), 'Anlage 4, Grundstücke: Art'); F(429, alle((q) => q.lage), 'Anlage 4, Grundstücke: Lage'); F(430, alle((q) => ohneGericht(q.grundbuchamt)), 'Anlage 4, Grundstücke: Grundbuchamt'); F(431, alle((q) => q.gemarkung), 'Anlage 4, Grundstücke: Gemarkung'); F(432, alle((q) => q.blatt), 'Anlage 4, Grundstücke: Grundbuchblatt');
      F(433, eur(summeWenn(grund, (q) => q.wert))); F(434, eur(belastet) || (vollst ? '0,00' : ''));
      const verst = grund.filter((q) => ['versteigerung', 'beides'].includes(q.zwang)), verw = grund.filter((q) => ['verwaltung', 'beides'].includes(q.zwang)), wo2 = (l) => [...new Set(l.map((q) => String(q.zwangGericht || '').trim()).filter(Boolean))].join('\n');
      if (verw.length) { F(436, true); F(437, wo2(verw)); }
      if (verst.length) { F(438, true); F(439, wo2(verst)); }
      if (!verw.length && !verst.length && vollst) F(435, true);
    } else if (vollst) F(426, true);
    const bv = betriebsvermoegen(a), privatKfz = (v.gegenstaende || []).some((q) => GRUPPEN.kfz.includes(q.art) && !istBetrieblich(a, q));
    [['anlagen', 440, gesichertAn(a, 'sache')], ['kfz', 442, privatKfz ? 0 : gesichertAn(a, 'fahrzeug')], ['ausstattung', 444, 0], ['waren', 446, gesichertAn(a, 'waren')]].forEach(([k, nr, gesichert]) => {
      if (bv[k].posten.length || bv[k].bel) { F(nr, eur(bv[k].wert)); F(nr + 1, eur(bv[k].belFest ? bv[k].bel : gesichert)); } else if (vollst && hatBetrieb) { F(nr, '0,00'); F(nr + 1, '0,00'); }
    });
    F(450, eur(v.kasse) || (vollst ? '0,00' : ''));

    // ----- Seite 15: Anlage 4, Konten, uebriges Vermoegen, Einkuenfte, Verbindlichkeiten
    c.reihen('Anlage 4: Bankguthaben', v.konten || [], [451, 454, 457, 460, 463].map((n) => [n, n + 1, n + 2]), [['Bank, Art des Kontos', (k) => [k.bank, zeile({ festgeld: 'Festgeld', bauspar: 'Bausparvertrag', sonstige: 'Spareinlage', fremd: 'Fremdwährung' }[k.art] || label(KONTOARTEN, k.art || 'giro'), k.stichtag ? 'Stand ' + datum(k.stichtag) : '')].filter(Boolean).join('\n'), 'text'],
      ['IBAN / Konto-Nr.', (k) => k.nr, ''], ['Kontostand EUR', (k) => eur(k.stand), 'wert']], 'Konten');
    const kunden = aussenstaende(a), auf = auftraege(a), ford = forderungenOhneKunden(a), privat = (v.gegenstaende || []).filter((q) => !istBetrieblich(a, q)), keine = vollst ? 'keine' : '', mitWert = (t, w) => t + (eur(w) ? ': ' + eur(w) + ' EUR' : '');
    F(466, beteiligungText(a) || keine, 'Anlage 4: Beteiligungen an Gesellschaften');
    F(467, kunden.length ? eur(summeWenn(kunden, (q) => q.betrag)) : (vollst ? '0,00' : '')); F(468, auf.length ? eur(summeWenn(auf, (q) => q.betrag)) : (vollst ? '0,00' : ''));
    F(469, bv.immateriell.posten.map((q) => mitWert(q.bez, q.wert)).join('; ') || keine, 'Anlage 4: Urheberrechte, immaterielle Vermögensgegenstände');
    F(470, [...(v.sonstiges || []).map((q) => mitWert(q.bez, q.wert)), privat.length ? mitWert('Hausrat, Wertgegenstände, Fahrzeuge (4 G)', summeWenn(privat, (q) => q.wert)) : '',
      ford.length ? mitWert('Versicherungen, Forderungen (4 I)', summeWenn(ford, (q) => q.wert)) : ''].filter(Boolean).join('; ') || keine, 'Anlage 4: Sonstiges Vermögen');
    const L = leistungen(a), mtl = [], jaehrlich = [];
    if (zahl(ar.netto)) mtl.push(['Arbeitseinkommen' + (ar.firma ? ' (' + ar.firma + ')' : ''), zahl(ar.netto), 'lohn']);
    [[ar.zulagen, 'Zulagen'], [ar.zusatz, 'Zusatzleistungen des Arbeitgebers'], [ar.nebenjob, 'Weitere Dienstverhältnisse, Aufträge']].forEach(([w1, t]) => { if (zahl(w1)) mtl.push([t, zahl(w1), 'lohn']); });
    LEISTUNGEN.forEach(([k, t]) => { if (L[k] && L[k].betrag) mtl.push([t, L[k].betrag, '']); });
    [[ar.weihnachtsgeld, 'Weihnachtsgeld (Betrag im Jahr)'], [ar.urlaubsgeld, 'Urlaubsgeld (Betrag im Jahr)'], [ar.tantiemen, 'Tantiemen, weitere Dienste (Betrag im Jahr)'], [ar.abfindung, 'Abfindung (einmalig)']].forEach(([w1, t]) => { if (zahl(w1)) jaehrlich.push([t, zahl(w1), 'lohn']); });
    const einkuenfte = (liste, plaetze) => {
      const z = liste.length > 4 ? [...liste.slice(0, 3), ['Weitere Einkünfte (siehe Ergänzungsblatt 4 F)', liste.slice(3).reduce((s, q) => s + q[1], 0), liste.slice(3).some((q) => q[2]) ? 'lohn' : '']] : liste;
      const wo = z.length < 3 ? [0, 2] : [0, 1, 2, 3];          // bis zu zwei Einkünfte: jede bekommt ihre eigenen Kästchen „nein / ja“
      z.forEach(([t, w1], i) => { const p = plaetze[wo[i]]; F(p[0], String(i + 1)); F(p[1], t); F(p[2], eur(w1)); });
      return z;
    };
    const lohnSicher = gesichertAn(a, 'lohn');
    [[einkuenfte(mtl, [[null, 471, 472], [474, 475, 476], [479, 480, 481], [483, 484, 485]]), [473, 478, 477], [482, 487, 486]], [einkuenfte(jaehrlich, [[null, 488, 489], [491, 492, 493], [496, 497, 498], [500, 501, 502]]), [490, 495, 494], [499, 504, 503]]]
      .forEach(([z, ...paare]) => paare.forEach(([nein, ja, betrag], i) => {
        const je = z.length < 3 ? 1 : 2, teil = z.slice(je * i, je * i + je);
        if (!teil.length) return;
        if (lohnSicher && teil.some((q) => q[2] === 'lohn')) { F(ja, true); F(betrag, eur(lohnSicher)); } else if (alleNein) F(nein, true);
      }));
    if (gl.length) F(505, eur(glGesamt(a)));
    F(506, eur(monatlicheLasten(a) || ''));

    // ----- Seite 16: 4 A, immaterielle Gegenstaende und Sachanlagen des Betriebs
    const sache = [['Nr.', (q, i) => String(i + 1), 'nr'], ['Bezeichnung', (q) => q.bez, 'text'], ['Wert EUR', (q) => eur(q.wert), 'wert']], art = (liste, ...arten) => liste.filter((q) => arten.includes(q.art));
    c.reihen('Ergänzungsblatt 4 A, I. Immaterielle Vermögensgegenstände', bv.immateriell.posten, [507, 510, 513, 516, 519, 522, 525].map((n) => [n, n + 1, n + 2]), sache, 'Gegenstände');
    c.reihen('Ergänzungsblatt 4 A, II. 1. Technische Anlagen und Maschinen', bv.anlagen.posten, [[null, 528, 529], [530, 531, 532], [533, 534, 535], [536, 537, 538], [540, 541, 539], [542, 543, 544]], sache, 'Gegenstände');
    const kfz = bv.kfz.posten, mitAnhaenger = art(kfz, 'lkw').concat(art(kfz, 'anhaenger').map((q) => Object.assign({}, q, { bez: 'Anhänger: ' + q.bez })));
    c.reihen('Ergänzungsblatt 4 A, II. 2. a) Pkw, Motorräder', art(kfz, 'pkw', 'motorrad').concat(kfz.filter((q) => q.sammel)), [[545, 546, 547]], sache, 'Fahrzeuge');
    c.reihen('Ergänzungsblatt 4 A, II. 2. b) Lkw, Anhänger', mitAnhaenger, [[548, 549, 550]], sache, 'Fahrzeuge');
    c.reihen('Ergänzungsblatt 4 A, II. 2. c) Land- und forstwirtschaftliche Maschinen', art(kfz, 'landmaschine'), [[551, 552, 553]], sache, 'Maschinen');
    c.reihen('Ergänzungsblatt 4 A, II. 3. Betriebs- und Geschäftsausstattung, Waren', bv.ausstattung.posten.concat(bv.waren.posten), [[554, 555, 556], [557, 558, 559]], sache, 'Gegenstände');

    // ----- Seite 17: 4 B, Grundstuecke
    const nrG = (q) => String(grund.indexOf(q) + 1), objekt = [['Nr.', nrG, 'nr'], ['Lage, Nutzungsart', (q) => zeile(q.lage, q.art), 'text'], ['Grundbuch', grundbuch, ''], ['Anteil', (q) => q.anteil, ''], ['Verkehrswert EUR', (q) => eur(q.wert), 'wert']], fuenf = (n) => [n, n + 1, n + 2, n + 3, n + 4];
    c.reihen('Ergänzungsblatt 4 B, I. Eigentum an Grundstücken und Eigentumswohnungen', grund.filter((q) => ['eigentum', 'erbbau'].includes(grundArt(q))), [560, 565, 570, 575].map(fuenf), objekt, 'Objekte');
    c.reihen('Ergänzungsblatt 4 B, I. Nießbrauchrechte', grund.filter((q) => ['recht', 'sonstrecht'].includes(grundArt(q))), [580, 585].map(fuenf), objekt, 'Rechte');
    c.reihen('Ergänzungsblatt 4 B, I. Bauten auf fremden Grundstücken', grund.filter((q) => grundArt(q) === 'fremd'), [[590, 591, 592, 593, 594]], objekt, 'Bauten');
    if (grund.length) {
      c.reihen('Ergänzungsblatt 4 B, II. Belastungen', last, [[595, 596, 597, 598, 599, 600], [601, 602, 603, 604, 605, 606], [607, 608, 609, 610, 611, 612], [615, 616, 613, 614, 617, 618]],
        [['Nr. zu I.', (q) => q.nr, ''], ['Art der Belastung', (q) => q.art, 'text'], ['Abteilung', (q) => q.abt, ''], ['lfd. Nr.', (q) => q.lfd || '', ''], ['Gläubiger', (q) => q.wer, ''], ['Belastung EUR', (q) => eur(q.betrag), 'wert']], 'Belastungen');
      c.reihen('Ergänzungsblatt 4 B: Zwangsversteigerung, Zwangsverwaltung', grund.filter((q) => q.zwang && q.zwang !== 'keine'), [[619, 620, 621, 622], [623, 624, 625, 626], [627, 628, 629, 630], [631, 632, 633, 634], [635, 638, 636, 637]],
        [['Nr. zu I.', nrG, ''], ['Amtsgericht, Geschäftszeichen', (q) => q.zwangGericht, 'text'], ['Zwangsversteigerung', (q) => ['versteigerung', 'beides'].includes(q.zwang), ''], ['Zwangsverwaltung', (q) => ['verwaltung', 'beides'].includes(q.zwang), '']], 'Verfahren');
    }

    // ----- Seite 18: 4 C, Beteiligungen
    c.reihen('Ergänzungsblatt 4 C: Beteiligungen', beteiligungen(a), [[639, 640, 644, 648, 641, 642, 643], [654, 655, 657, 661, 652, 656, 653], [665, 666, 670, 674, 667, 668, 669], [678, 679, 683, 687, 680, 681, 682], [693, 694, 696, 700, 691, 692, 695], [704, 705, 709, 713, 706, 707, 708], [717, 718, 722, 726, 719, 720, 721]],
      [['Nr.', (q, i) => String(i + 1), 'nr'], ['Beteiligungsform', (q) => q.form, 'text'], ['Name und Anschrift der Gesellschaft', (q) => q.name, ''], ['WKN, Depot bzw. Registergericht, Registernummer', (q) => q.register, ''], ['Nennbetrag EUR', (q) => eur(q.nenn), ''], ['Kurs-/Verkehrswert EUR', (q) => eur(q.kurs), 'wert'], ['fällige Gewinnansprüche EUR', (q) => eur(q.gewinn), '']], 'Beteiligungen');

    // ----- Seite 19: 4 D, Unterhalt, Wohnkosten, weitere Verpflichtungen
    c.reihen('Ergänzungsblatt 4 D: Unterhaltsberechtigte Personen', uh, [730, 740, 750, 760, 770].map((n) => [n, n + 1, n + 2, n + 3, n + 5, n + 8, n + 4, n + 6, n + 7, n + 9]),
      [['Nr.', (u, i) => String(i + 1), 'nr'], ['Name, Geburtsdatum, Anschrift', (u) => [u.name, u.geb ? 'geb. ' + datum(u.geb) : '', u.anschrift].filter(Boolean).join('\n'), 'text'], ['Verhältnis', (u) => u.verhaeltnis, ''], ['Naturalunterhalt', (u) => u.art === 'natural', ''], ['Barunterhalt', (u) => u.art === 'bar', ''],
        ['monatlich EUR', (u) => (u.art === 'bar' ? eur(u.betrag) : ''), ''], ['keine Einnahmen', (u) => u.einnahmen === 'nein', ''], ['eigene Einnahmen', (u) => u.einnahmen === 'ja', ''], ['Einnahmen EUR', (u) => (u.einnahmen === 'ja' ? eur(u.einnahmenBetrag) : ''), ''], ['nicht bekannt', (u) => u.einnahmen === 'unbekannt', '']], 'Personen');
    const nebenkosten = (zahl(wo.heizung) || 0) + (zahl(wo.neben) || 0), verpfl = verpflichtungen(a);
    F(780, wo.qm); F(781, eur(kaltmiete(a) || wo.kalt)); F(782, eur(nebenkosten || '')); F(783, eur(wohnkosten(a) || '')); F(784, eur(wo.selbst)); F(785, eur(wo.mitbewohner));
    if (hausrate(a) && verpfl.length > 2) c.zusatz.push({ titel: 'Ergänzungsblatt 4 D, 2. Wohnkosten', text: `Eigene Wohnung: In der Spalte „Kaltmiete“ stehen die Zinsen und die Tilgung des Darlehens (${eur(hausrate(a))} EUR im Monat).` });
    c.reihen('Ergänzungsblatt 4 D: Weitere regelmäßige Zahlungsverpflichtungen', verpfl.length < 3 ? verpfl.concat(hausHinweis(a)) : verpfl, [[786, 787, 788, 789], [793, 790, 791, 792], [794, 795, 796, 797]],
      [['Nr.', (q, i) => String(i + 1), 'nr'], ['Art der Verpflichtung', (q) => q.art + (zahl(q.rest) ? ` (Restschuld ${eur(q.rest)} EUR)` : ''), 'text'], ['monatlich EUR', (q) => eur(q.betrag), 'wert'], ['Mitverpflichtete zahlen EUR', (q) => eur(q.mit), '']], 'Verpflichtungen');

    // ----- Seite 20: 4 E, Schenkungen und Veraeusserungen
    const sch = schenkungen(a), ver = veraeusserungen(a);
    if (sch.length) {
      F(798, true);
      c.reihen('Ergänzungsblatt 4 E, 1. Schenkungen', sch, [[800, 799, 801, 802, 803], [804, 805, 806, 807, 808], [810, 809, 811, 812, 813], [815, 814, 816, 817, 818], [820, 819, 821, 822, 823]],
        [['Nr.', (q, i) => String(i + 1), 'nr'], ['Empfänger', (q) => q.empfaenger, 'text'], ['Datum', (q) => datum(q.datum), ''], ['Gegenstand', (q) => q.gegenstand, ''], ['Wert EUR', (q) => eur(q.wert), 'wert']], 'Schenkungen');
    }
    if (ver.length) {
      F(824, true);
      [['ehegatte', 825], ['lebensgefaehrte', 830], ['kinder', 835], ['eltern', 840], ['ehegatteDer', 845]].forEach(([k, n]) => {
        const l = ver.filter((q) => (q.person || 'ehegatte') === k);
        if (!l.length) return;
        F(n + 4, true); F(n, l.map((q) => String(ver.indexOf(q) + 1)).join('\n')); F(n + 1, l.map((q) => datum(q.datum) || '–').join('\n'));
        F(n + 2, l.map((q) => zeile(q.gegenstand, q.name ? 'an ' + q.name : '')).join('\n')); F(n + 3, l.map((q) => eur(q.wert) || '–').join('\n'));
      });
      const andere = ver.filter((q) => ['gesellschaft', 'sonstige'].includes(q.person));
      if (andere.length) c.zusatz.push({ titel: 'Ergänzungsblatt 4 E, 2. Veräußerungen an weitere nahestehende Personen', kopf: ['Nr.', 'Verhältnis', 'Name', 'Datum', 'Gegenstand', 'Wert EUR'], rechts: [5],
        zeilen: andere.map((q) => [String(ver.indexOf(q) + 1), label(NAHESTEHEND, q.person), q.name || '', datum(q.datum), q.gegenstand || '', eur(q.wert)]), summe: null });
    }

    // ----- Seiten 21 bis 25: 4 F, laufendes Einkommen
    const hatEinkommen = mtl.length > 0 || jaehrlich.length > 0 || Object.keys(L).length > 0 || stelleDa(a);
    if (hatEinkommen || alleNein) {
      F(850, ar.taetigkeit); F(851, ar.firma); F(853, [ar.strasse, ar.hausnr].filter(Boolean).join(' ')); F(854, plzOrt(ar)); F(855, ar.personalnr);
      const paar = (wert, nein, ja, feld, zusatz) => { if (zahl(wert)) { F(ja, true); F(feld, eur(wert) + (zusatz || '')); } else if (alleNein) F(nein, true); };
      paar(ar.netto, 856, 858, 857); paar(ar.zulagen, 859, 860, 861); paar(ar.zusatz, 862, 864, 863); paar(ar.weihnachtsgeld, 865, 867, 866, ' jährlich'); paar(ar.urlaubsgeld, 868, 870, 869, ' jährlich');
      paar(zahl(ar.nebenjob) || ar.tantiemen, 871, 873, 872); if (zahl(ar.tantiemen)) F(872, [eur(ar.nebenjob), eur(ar.tantiemen) + ' jährlich'].filter(Boolean).join(' + ')); paar(ar.abfindung, 874, 876, 875);
      F(877, !!ek.belegeLohn);
      const LL = Object.assign({}, L);          // Elterngeld hat keine eigene Zeile: sonstige Leistungen aus oeffentlichen Kassen
      if (LL.elterngeld) { const o = LL.oeffentlich || { stelle: [], betrag: 0 }; LL.oeffentlich = { stelle: o.stelle.concat('Elterngeld' + (LL.elterngeld.stelle.length ? ': ' + LL.elterngeld.stelle.join(', ') : '')), betrag: o.betrag + LL.elterngeld.betrag }; }
      [['rente', 878], ['versorgung', 882], ['betriebsrente', 886], ['fortlaufend', 890], ['privatrente', 894], ['unterhalt', 899], ['alg1', 903], ['alg2', 907], ['krankengeld', 911], ['sozialhilfe', 915], ['wohngeld', 919],
        ['kindergeld', 923], ['bu', 927], ['hinterbliebene', 931], ['oeffentlich', 935]].forEach(([k, n]) => {
        const q = LL[k];
        if (q) { F(n + 2, true); F(n + 1, eur(q.betrag || '') + (n <= 890 && q.betrag ? ' monatlich' : '')); F(n + 3, q.stelle.join('\n')); } else if (alleNein) F(n, true);
      });
      const renten = ['rente', 'versorgung', 'betriebsrente', 'fortlaufend', 'privatrente'];
      if (ek.belegeLeistungen) { F(898, renten.some((k) => L[k])); F(939, Object.keys(L).some((k) => !renten.concat('unterhalt', 'miete', 'zinsen', 'selbst').includes(k))); }
      const einzeln = (...arten) => (ek.leistungen || []).filter((l) => arten.includes(l.art));
      const objektMieter = (q) => String(q.stelle || '').split(/\s*;\s*/), mieten = einzeln('miete'), sonstige = einzeln('zinsen', 'selbst');
      if (mieten.length) F(941, true); else if (alleNein) F(940, true);
      c.reihen('Ergänzungsblatt 4 F: Vermietung und Verpachtung', mieten, [[942, 943, 945, 944], [948, 949, 950, 951], [954, 955, 956, 957], [960, 961, 963, 962], [966, 967, 969, 968]], [['Objekt', (q) => objektMieter(q)[0], 'text'], ['Mieter', (q) => objektMieter(q).slice(1).join('; '), ''], ['monatlich', () => true, ''], ['EUR', (q) => eur(q.betrag), 'wert']], 'Mietverhältnisse');
      if (sonstige.length) F(973, true); else if (alleNein) F(972, true);
      c.reihen('Ergänzungsblatt 4 F: Zinsen und sonstige laufende Einkünfte', sonstige, [[974, 975, 976, 977], [980, 981, 983, 982], [986, 987, 988, 989], [992, 993, 995, 994]],
        [['Art der Einkünfte', (q) => (q.art === 'selbst' ? 'Selbständige Arbeit, Gewerbebetrieb' : 'Zinsen, sonstige laufende Einkünfte'), ''], ['Zahlende Stelle', (q) => q.stelle, 'text'], ['monatlich', () => true, ''], ['EUR', (q) => eur(q.betrag), 'wert']], 'Einkünfte');
    }

    // ----- Seite 26: 4 G, Hausrat, Wertgegenstaende, private Fahrzeuge
    c.reihen('Ergänzungsblatt 4 G, I. Hausrat', art(privat, 'hausrat'), [[null, 998, 999], [1000, 1001, 1002], [1003, 1004, 1005], [1006, 1007, 1008]], sache, 'Gegenstände');
    c.reihen('Ergänzungsblatt 4 G, I. Sonstige Wertgegenstände', art(privat, 'wert'), [[null, 1009, 1010], [1011, 1012, 1013], [1014, 1015, 1016], [1017, 1018, 1019], [1020, 1021, 1022]], sache, 'Gegenstände');
    c.reihen('Ergänzungsblatt 4 G, I. Bauten auf fremden Grundstücken', art(privat, 'baute'), [[null, 1023, 1024]], sache, 'Bauten');
    [['pkw', 1025, 1026, 'Pkw'], ['lkw', 1027, 1028, 'Lkw'], ['anhaenger', 1030, 1029, 'Wohnwagen, Anhänger'], ['motorrad', 1031, 1032, 'Motorräder, Mopeds']].forEach(([k, t, w1, titel]) => c.reihen('Ergänzungsblatt 4 G, II. ' + titel, art(privat, k), [[null, t, w1]], sache, 'Fahrzeuge'));
    const reihe = (kopf, i) => `${kopf} Nr. ${i + 1}`, einzig = (kopf, i, l) => (l.length > 1 ? `${kopf} Nr. ${i + 1}` : kopf);          // die Fahrzeuge tragen im Vordruck keine Nummern
    const noetig = noetigText([['I. Hausrat', art(privat, 'hausrat'), reihe], ['I. Wertgegenstände', art(privat, 'wert'), reihe], ['I. Bauten', art(privat, 'baute'), reihe], ['II. PKW', art(privat, 'pkw'), einzig], ['II. LKW', art(privat, 'lkw'), einzig],
      ['II. Wohnwagen, Anhänger', art(privat, 'anhaenger'), einzig], ['II. Motorräder, Mopeds', art(privat, 'motorrad'), einzig], ['4 A', (v.gegenstaende || []).filter((q) => !privat.includes(q)), () => 'Blatt 4 A']]);
    if (noetig) { F(1036, true); F(1035, noetig, 'Ergänzungsblatt 4 G: zur Fortsetzung der Erwerbstätigkeit benötigt'); F(1037, v.benoetigtGrund, 'Ergänzungsblatt 4 G: Begründung, warum die Gegenstände benötigt werden'); }

    // ----- Seiten 27 und 28: 4 H, Sicherungsrechte Dritter und Zwangsvollstreckung
    const sich = sicherungen(a), mitArt = (...arten) => sich.filter((s) => arten.includes(s.arten[0])), s5 = [['Nr.', (s) => String(s.nr), 'nr'], ['Gegenstand', (s) => s.was, 'text'], ['Datum', (s) => s.tag, ''], ['Name und Anschrift des Gläubigers', (s) => s.wer, ''], ['Restschuld EUR', (s) => eur(s.betrag), 'wert']];
    c.reihen('Ergänzungsblatt 4 H, 1. Eigentumsvorbehalte, Sicherungsübereignungen', mitArt('vorbehalt', 'uebereignung'), [1038, 1043, 1048, 1053].map(fuenf), s5, 'Sicherheiten');
    c.reihen('Ergänzungsblatt 4 H, 2. Sicherungsabtretungen', mitArt('abtretung'), [[1058, 1059, 1060, 1061, 1062, 1063, 1064], [1065, 1066, 1067, 1068, 1069, 1070, 1071], [1073, 1074, 1075, 1076, 1072, 1077, 1078], [1079, 1080, 1081, 1082, 1083, 1084, 1085], [1087, 1088, 1086, 1089, 1090, 1091, 1092]],
      [...s5, ['offengelegt', (s) => !!s.g.sichOffen, ''], ['pfändbarer Teil wird abgeführt', (s) => !!s.g.sichAbgefuehrt, '']], 'Abtretungen');
    c.reihen('Ergänzungsblatt 4 H, 3. Freiwillige Verpfändungen', mitArt('verpfaendung'), [1093, 1098, 1103, 1108].map(fuenf), s5, 'Verpfändungen');
    c.reihen('Ergänzungsblatt 4 H, 4. Zwangsvollstreckungen und Pfändungen', massnahmen(sich), [[1113, 1114, 1115, 1116, 1117], [1118, 1119, 1120, 1121, 1122], [1123, 1124, 1125, 1126, 1127], [1128, 1129, 1130, 1131, 1132], [1133, 1135, 1134, 1136, 1137]], s5, 'Maßnahmen');
    weitereSicherheiten(c, 'Ergänzungsblatt 4 H', mitArt('sonstige').concat(mitArt('grundpfand').filter((s) => (!grund.length || s.an === 'dritte') && !istZwangshypothek(s))));          // Grundpfandrechte stehen in 4 B

    // ----- Seiten 29 und 30: 4 I, Forderungen, Versicherungen, Erbfaelle
    const zwei = [['Bezeichnung', (q) => q.bez, 'text'], ['Wert EUR', (q) => eur(q.wert), 'wert']];
    [['lv', 1140, [[1138, 1139]], 'I. Kapital-Lebensversicherungen', 'Verträge'], ['rente', 1143, [[1141, 1142]], 'I. Private Rentenversicherungen', 'Verträge'], ['kv', 1146, [[1144, 1145]], 'I. Private Krankenversicherungen', 'Verträge'], ['versicherung', 1148, [[1147, 1149]], 'I. Sonstige Versicherungen', 'Verträge'],
      ['lohn', 1163, [[1161, 1162]], 'III. Rückständiges Arbeitseinkommen', 'Ansprüche'], ['sonstige', 1169, [[1170, 1168], [1171, 1172], [1173, 1174], [1175, 1176], [1177, 1178], [1179, 1180], [1181, 1182], [1183, 1184], [1185, 1186]], 'V. Sonstige Zahlungsansprüche', 'Ansprüche'],
      ['erbe', 1189, [[1187, 1188], [1190, 1191], [1192, 1193]], 'VI. Rechte und Ansprüche aus Erbfällen', 'Ansprüche']].forEach(([k, kasten, plaetze, titel, was]) => {
      const l = art(ford, k);
      F(kasten, l.length > 0);
      c.reihen('Ergänzungsblatt 4 I, ' + titel, l, plaetze, zwei, was);
    });
    if (kunden.length) { F(1152, true); F(1150, `${kunden.length} ${kunden.length === 1 ? 'Außenstand' : 'Außenstände'}, einzeln aufgeführt in Anlage 5`); F(1151, eur(summeWenn(kunden, (q) => q.betrag))); }
    const st = art(ford, 'steuer');
    if (st.length) { const [amt, nr] = steuerTeile(st.map((q) => q.bez + (st.length > 1 && eur(q.wert) ? ` (${eur(q.wert)} EUR)` : '')).join('; ')); F(1165, amt, 'Ergänzungsblatt 4 I, IV. Steuererstattungsansprüche'); F(1167, zeile(nr, fi.est ? 'letzte Erklärung für ' + fi.est : '')); F(1164, !!fi.est); F(1166, eur(summeWenn(st, (q) => q.wert))); }

    // ----- Seite 31: Anlage 5, Aussenstaende; Seite 32: Anlage 6, Auftragsbestand
    c.reihen('Anlage 5: Außenstände', kunden, Array.from({ length: 11 }, (_, i) => [0, 1, 2, 3, 4, 5].map((k) => 1194 + 6 * i + k)),
      [['Nr.', (q, i) => String(i + 1), 'nr'], ['Name und Anschrift des Schuldners', (q) => q.name, 'text'], ['Hauptforderung EUR', (q) => eur(q.betrag), 'wert'], ['fällig seit', (q) => datum(q.faellig), ''], ['abgetreten / gepfändet EUR', (q) => eur(q.abgetreten), ''], ['tituliert', (q) => !!q.tituliert, '']], 'Außenstände');
    c.reihen('Anlage 6: Auftragsbestand', auf, Array.from({ length: 12 }, (_, i) => (i === 2 ? [1273, 1274, 1275, 1276, 1277, 1272] : [0, 1, 2, 3, 4, 5].map((k) => (i < 2 ? 1260 : 1266) + 6 * (i < 2 ? i : i - 1) + k))),
      [['Nr.', (q, i) => String(i + 1), 'nr'], ['Auftraggeber', (q) => q.auftraggeber, 'text'], ['Anschrift', (q) => q.anschrift, ''], ['Art des Auftrags', (q) => q.art, ''], ['Fälligkeit', (q) => datum(q.faellig), ''], ['Höhe EUR', (q) => eur(q.betrag), 'wert']], 'Aufträge');
    return c.w;
  }
  // Sicherheiten, fuer die kein Vordruck eine Tabelle hat (Buergschaft ...): auf das Zusatzblatt
  function weitereSicherheiten(c, blatt, liste) {
    if (!liste.length) return;
    c.zusatz.push({ titel: blatt + ': weitere Sicherheiten (z. B. Bürgschaften)', kopf: ['Nr.', 'Sicherheit', 'Datum', 'Gläubiger', 'Forderung EUR'], rechts: [4],
      zeilen: liste.map((s) => [String(s.nr), s.was, s.tag, s.wer, eur(s.betrag)]), summe: null });
  }
  // „Finanzamt Bochum, St.-Nr. 306/123/456, Erstattung 2025“ -> [Finanzamt und Erläuterung, Steuernummer]
  function steuerTeile(t) {
    const m = /[,;\s]*(?:steuer-?\s?n(?:umme|u)?r\.?|steuernummer|st\.?-?\s?nr\.?)\s*:?\s*(\d[\d\/ ]{6,}\d)/i.exec(String(t || ''));
    return m ? [String(t).replace(m[0], '').replace(/^[\s,;]+/, '').trim(), 'St.-Nr. ' + m[1].trim()] : [String(t || '').trim(), ''];
  }

  // ============================================================
  // 1b. Antrag auf Eroeffnung fuer juristische Personen (GmbH, UG ...; Vordruck InsO 12, Stand 11/2026, 26 Seiten)
  //     Antrag, Fragebogen, Anlagen 1A/1B, 2, 3, 4 (mit 4 A bis 4 I), 5, 6. Die Felder heissen im Vordruck wie ihre Nummer: F('17', Wert)
  // ============================================================
  const EIGENSCHAFT = [['gf', 'Geschäftsführer/in'], ['phg', 'persönlich haftende/r Gesellschafter/in'], ['vorstand', 'Vorstand'], ['liquidator', 'Liquidator/in']];
  const eigenschaftVon = (a) => {
    const f = a.firma || {}, t = f.eigenschaftText || label(EIGENSCHAFT, f.eigenschaft), g = a.person.geschlecht || { herr: 'm', frau: 'w' }[(a.gerichtBrief || {}).anrede];
    return g === 'm' ? t.replace('haftende/r', 'haftender').replace(/(er|or)\/in$/, '$1') : (g === 'w' ? t.replace('haftende/r', 'haftende').replace(/(er|or)\/in$/, '$1in') : t);
  };
  const N1A_JP = 10;          // Zeilen der Anlage 1 A
  // Spalten der Glaeubigertabellen: Nr., Glaeubiger, Grund, Hauptforderung, Zinsen, Zinsen bis, Kosten, gesicherter Betrag, Summe aller Hauptforderungen dieses Glaeubigers
  const jpSpalten = (gl) => [['Nr.', (q) => String(gl.indexOf(q) + 1), 'nr'], ['Name und Anschrift des Gläubigers', (q) => glAnschrift(q), 'text'], ['Forderungsgrund', (q) => glGrund(q, false, gl.indexOf(q) + 1), ''],
    ['Hauptforderung EUR', (q) => eur(q.haupt), 'wert'], ['Zinsen EUR', (q) => eur(q.zinsen), ''], ['Zinsen berechnet bis', (q) => (zahl(q.zinsen) ? datum(q.zinsenBis) : ''), ''], ['Kosten EUR', (q) => eur(q.kosten), ''],
    ['gesichert EUR', (q) => (hatSicherheit(q) ? eur(glSumme(q)) : ''), ''], ['Summe aller Hauptforderungen des Gläubigers EUR', (q) => eur(summe(gl.filter((r) => r === q || (kurzName(q.name) && kurzName(r.name) === kurzName(q.name))), (r) => r.haupt)), ''],
    ['tituliert', (q) => !!q.tituliert, '']];
  function anlage1AJp(F, gl, ab) {
    const spalten = jpSpalten(gl);
    gl.slice(ab, ab + N1A_JP).forEach((q, i) => spalten.forEach(([titel, wert], k) => F(k === 9 ? 'Kontrollkästchen' + (51 + i) : String(42 + 9 * i + k), wert(q), `Anlage 1A, Gläubiger Nr. ${ab + i + 1}: ${titel}`)));
  }
  // Kopfzeilen, die auf vielen Seiten wiederkehren („Datm“: Schreibweise im Vordruck, Anlage 3)
  const jpOrtTag = (a) => zeile(a.antrag.ort || (a.firma || {}).ort || a.person.ort, antragTag(a));
  function jpKopf(a, F) { F('Ort, Datum', jpOrtTag(a)); F('Ort, Datm', jpOrtTag(a)); F('der/des', (a.firma || {}).name); F('vom', antragTag(a)); }
  function antragJp(a, e, x) {
    a = ohneLeere(a);
    const c = zuordner(x), F = c.feld, K = (n) => 'Kontrollkästchen' + n, kreuz = (n, ja) => F(K(n), ja === undefined ? true : !!ja);
    const p = a.person, an = a.antrag, ins = a.insolvenz, b = a.betrieb, g = a.gericht, v = a.vermoegen, f = a.firma || {}, kz = (x && x.buero) || e.kanzlei || {}, gl = glListe(a);
    const sitz = f.sitz || f.ort, vollst = !!v.vollstaendig, euro = (t) => (eur(t) ? eur(t) + ' EUR' : '');
    const zwei = (n) => [String(n), String(n + 1)], drei = (n) => [String(n), String(n + 1), String(n + 2)], vier = (n) => [0, 1, 2, 3].map((i) => String(n + i));

    jpKopf(a, F);

    // ----- Seite 1: Antrag
    F('1', [ohneGericht(g.ort), g.strasse, g.plzOrt].filter((t) => String(t || '').trim()).join('\n'));
    F('2', eigenschaftVon(a)); F('3', f.name); F('4', sitz);
    kreuz(2, f.eigenschaft === 'gf'); kreuz('2a', f.eigenschaft === 'phg');
    if (an.unterlagen) { kreuz(3); F('5', an.unterlagen, 'Antrag: weitere Unterlagen'); }
    if (vertretung(a) && (kz.name || kz.berater)) {
      kreuz(4);
      F('6', [kz.berater || kz.name, zeile(kz.berater ? kz.name : '', kz.strasse, kz.plzOrt, kz.telefon ? 'Tel. ' + kz.telefon : '', kz.email)].filter(Boolean).join('\n'), 'Antrag: Verfahrensbevollmächtigte');
    }

    // ----- Seite 2: Fragebogen 1, allgemeine Angaben
    F('Text7', f.name); F('Text8', sitz); F('Text9', [f.strasse, plzOrt(f)].filter(Boolean).join('\n'));
    F('10', f.mobil); F('11', f.telefon); F('12', f.telefax); F('13', f.email);
    F('14', zeile(voll(p), eigenschaftVon(a))); F('15', zeile(p.strasse, plzOrt(p))); F('16', zeile(p.telefon, p.mobil ? 'mobil ' + p.mobil : '', p.email));
    if (f.hr === 'ja') {
      const nr = String(f.hrNr || '').replace(/^\s*HR[AB]\s*/i, '');
      kreuz(5); F('17', ohneGericht(f.hrGericht));
      if (f.hrArt === 'HRA') { kreuz(8); F('19', nr); } else if (f.hrArt === 'sonstige') { kreuz(9); F('20', f.hrNr); } else if (nr || f.hrArt === 'HRB') { kreuz(7); F('18', nr); }
    }
    if (f.hr === 'nein') kreuz(6);

    // ----- Seite 3: Fragebogen 2, Insolvenzgrund, Taetigkeit, Gruendung
    if (ins.grund === 'zahlungsunfaehig') kreuz(10);
    if (ins.grund === 'ueberschuldet') kreuz(12);
    if (ins.grund === 'beides') { kreuz(10); kreuz(11); kreuz(12); }
    if (ins.grund === 'drohend') kreuz(13);
    F('21', ins.bereich || b.zweig, 'Fragebogen 2: Tätigkeitsbereich'); F('22', zeile(ins.anwaltName, ins.anwaltAnschrift), 'Fragebogen 2: allgemein anwaltlich vertreten durch');
    F('23', zeile(b.stbName, b.stbAnschrift, b.stbTelefon ? 'Tel. ' + b.stbTelefon : ''), 'Fragebogen 2: allgemein steuerlich beraten durch'); F('24', f.gruender, 'Fragebogen 2: Gründungsgesellschafter');
    if (f.stammkapital === 'voll') { kreuz(14); kreuz(15); }
    if (f.stammkapital === 'teil') { kreuz(14); kreuz(16); F('25', euro(f.stammkapitalBetrag)); }

    // ----- Seite 4: Fragebogen 3, Geschaeftsbetrieb, Kennzahlen, Mitarbeiter
    if (b.besteht === 'ja') kreuz(17);
    if (b.besteht === 'nein') { kreuz(18); F('26', datum(f.eingestelltSeit)); }
    kreuz(19, f.kennMa50); kreuz(20, f.kennBilanz); kreuz(21, f.kennUmsatz);
    if (b.keineMitarbeiterSeit || String(b.mitarbeiter || '').trim() === '0') { kreuz(23); F('28', datum(b.keineMitarbeiterSeit)); }
    else {
      if (b.mitarbeiter) { kreuz(22); F('27', b.mitarbeiter); }
      if (b.azubis) { kreuz('22a'); F('27a', b.azubis); }
    }
    if (f.gekuendigt === 'nein') kreuz(25);
    if (f.gekuendigt === 'ja') { kreuz(24); kreuz(26); F('29', datum(f.gekuendigtZum)); }
    if (b.sv === 'keine') kreuz(27);
    if (b.sv === 'ja') { kreuz(28); F('30', eur(b.svRueckstand)); F('31', zeile(b.svBei, b.svSeit ? 'seit ' + datum(b.svSeit) : ''), 'Fragebogen 3: rückständige Sozialversicherungsbeiträge'); }
    if (b.lohn === 'keine') kreuz(29);
    if (b.lohn === 'ja') {
      kreuz(30); F('32', eur(b.lohnRueckstand));          // „für folgende Mitarbeiter (s. beigef. Anlage)“: dafür sieht der Vordruck ein eigenes Blatt vor
      const wer = zeile(b.lohnFuer, b.lohnSeit ? 'rückständig seit ' + datum(b.lohnSeit) : '');
      if (wer) c.zusatz.push({ titel: 'Fragebogen 3: Gehalts- und Lohnrückstände für folgende Mitarbeiter', text: wer });
    }

    // ----- Seite 5 und 6: Geschaeftsraeume, Versicherung (die Kaestchen 42 bis 50 setzt blattwahl nach den benutzten Blaettern)
    if (b.raeume === 'keine') { kreuz(31); F('35', datum(b.raeumeSeit)); }
    if (b.raeume === 'vorhanden') {
      kreuz(32); kreuz(33, b.raeumeArt === 'miete'); kreuz(34, b.raeumeArt === 'pacht'); F('36', eur(b.miete));
      if (b.vermieter) { kreuz(35); F('37', b.vermieter, 'Fragebogen 3: Vermieter der Geschäftsräume'); }
      kreuz(36, f.mietvertrag === 'laeuft');
      if (f.mietvertrag === 'gekuendigt') { kreuz(37); F('38', datum(f.mietvertragZum)); }
      if (f.mietvertrag === 'befristet') { kreuz(36); if (f.mietvertragZum) c.zusatz.push({ titel: 'Fragebogen 3: Miet- oder Pachtvertrag über die Geschäftsräume', text: 'Der Vertrag ist befristet bis ' + datum(f.mietvertragZum) + '.' }); }
      kreuz(38, f.mietrueckstand === 'keine');
      if (f.mietrueckstand === 'ja') { kreuz(39); F('39', eur(f.mietrueckstandBetrag)); }
      kreuz(40, f.mietsicherheit); kreuz(41, f.pfandrecht);
      if (f.mietsicherheit && zahl(f.mietsicherheitBetrag)) c.zusatz.push({ titel: 'Fragebogen 3: Mietsicherheit für die Geschäftsräume', text: 'Höhe der Mietsicherheit: ' + euro(f.mietsicherheitBetrag) });
    }
    kreuz('50a');

    // ----- Seite 7: Anlage 1A und Seiten 8 bis 11: Anlage 1B
    if (an.verzeichnis !== '1B') anlage1AJp(F, gl, 0);
    else {
      const sp = jpSpalten(gl), mitNahe = sp.concat([['nahestehende Person', (q) => !!q.nahestehend, '']]), neun = (ab) => Array.from({ length: 9 }, (_, i) => String(ab + i));
      const T1 = (listeAb, tit, nahe) => listeAb.map((ab, i) => (Array.isArray(ab) ? ab.map(String) : neun(ab)).concat(K(tit[i]), nahe ? K(nahe[i]) : []));
      c.reihen('', nachHoehe(gl).slice(0, 3), T1([[134, 135, 136, '136a', 137, 138, 139, 140, 141], 142, 151], [61, 62, 63]), sp);
      c.reihen('', nachHoehe(gl.filter(hatSicherheit)).slice(0, 3), T1([160, 169, 178], [64, 65, 66]), sp);
      c.reihen('Anlage 1B, 3. Forderungen der Finanzverwaltung', gl.filter((q) => q.kategorie === 'finanz'), T1([187, [196, '196a', 197, '197a', 198, 199, 200, 201, 202], 203, 212, 221], [67, 68, 69, 70, 71]), sp, 'Gläubiger');
      c.reihen('Anlage 1B, 4. Forderungen der Sozialversicherungsträger', gl.filter((q) => q.kategorie === 'sozial'), T1([230, 239, 248, 257, 266], [72, 73, 74, 75, 76]), sp, 'Gläubiger');
      c.reihen('Anlage 1B, 5. Forderungen aus betrieblicher Altersversorgung', gl.filter((q) => q.kategorie === 'altersversorgung'), T1([275, 284, 293, 302, 311, 320], [77, 78, 79, 80, 81, 82]), sp, 'Gläubiger');
      c.reihen('Anlage 1B, 6. Sonstige Gläubiger', gl.filter((q) => !q.kategorie || q.kategorie === 'sonstige'), T1([329, 338, 347, 356, 365, 374, 383, 392, 401, 410], [84, 86, 88, 90, 92, 94, 96, 98, 100, 102], [83, 85, 87, 89, 91, 93, 95, 97, 99, 101]), mitNahe, 'Gläubiger');
    }

    // ----- Seiten 12 und 13: Anlage 2, ergaenzende betriebliche Angaben
    F('419', f.weitereAnschriften, 'Anlage 2: sonstige Geschäftsanschriften');
    // Persönlich haften nur die Gesellschafter einer Personengesellschaft; die einer GmbH, UG oder AG stehen auf dem Zusatzblatt
    const ges = f.gesellschafter || [], haftend = f.eigenschaft === 'phg' || /\b(kg|ohg|gbr|partg(mbb)?|kgaa|kommandit\S*|offene handels\S*)\b/i.test(f.name || ''), gesS = [['Name', (q) => q.name, 'text'], ['Anschrift', (q) => q.anschrift, ''], ['Beteiligung', (q) => q.anteil, '']];
    if (haftend || !ges.length) c.reihen('Anlage 2: persönlich haftende Gesellschafter', ges.length || f.eigenschaft !== 'phg' || !voll(p) ? ges : [{ name: voll(p), anschrift: zeile(p.strasse, plzOrt(p)), anteil: '' }], [420, 423, 426, 429, 432].map(drei), gesS, 'Gesellschafter');
    else c.zusatz.push({ titel: 'Anlage 2: Gesellschafter (haften nicht persönlich)', kopf: gesS.map((s) => s[0]), rechts: [], zeilen: ges.map((q) => gesS.map(([, wert]) => String(wert(q) || ''))), summe: null });
    F('435', b.krankenkasse, 'Anlage 2: Träger der gesetzlichen Krankenversicherung');
    kreuz(103, f.betriebsrat === 'nein');
    if (f.betriebsrat === 'ja') { kreuz(104); F('435a', f.betriebsratVorsitz, 'Anlage 2: Vorsitz des Betriebsrats'); }
    kreuz(105, f.sozialplan === 'nein'); kreuz(106, f.sozialplan === 'ja'); kreuz(107, f.altersversorgung === 'nein'); kreuz(108, f.altersversorgung === 'ja');
    if (f.buchhaltung === 'intern') { kreuz(109); F('436', datum(f.buchhaltungBis)); }
    kreuz(110, f.buchhaltung === 'extern');
    F('437', f.kst); F('438', f.gewst); F('439', f.ust); F('440', f.ustva); F('441', f.lsta); F('442', datum(f.jahresabschluss));

    // ----- Seite 14: Anlage 3, Vermoegensuebersicht (sieben Zeilen: Ja, Wert, Sicherungsrechte nein / Hoehe, Nein)
    const ford = forderungenOhneKunden(a), kunden = aussenstaende(a), auf = auftraege(a), grund = v.grundstuecke || [], konten = v.konten || [], sonst = v.sonstiges || [], ant = anteile(a), bv = betriebsvermoegen(a), im = bv.immateriell.posten;
    const wert = (liste) => summeWenn(liste, (q) => q.wert), bvBel = [['anlagen', 'sache'], ['kfz', 'fahrzeug'], ['ausstattung'], ['waren', 'waren']].reduce((s, [k, an]) => s + (bv[k].belFest ? bv[k].bel : (an ? gesichertAn(a, an) : 0)), 0), frei = String(v.beteiligungen || '').trim();
    if (zahl(v.kasse) && konten.length) c.zusatz.push({ titel: 'Anlage 3, Nr. 1: Kassenbestand', text: `Im Gesamtbetrag ist der Kassenbestand von ${eur(v.kasse)} EUR enthalten.` });
    [[summeWenn([{ stand: v.kasse }, ...konten], (k) => k.stand), gesichertAn(a, 'konto', ...(ant.length || frei ? [] : ['beteiligung'])), !!zahl(v.kasse) || konten.length > 0],
      [bv.summe, bvBel, bv.da],
      [summeWenn(auf, (q) => q.betrag), 0, auf.length > 0],
      [summeWenn(kunden, (q) => q.betrag), summe(kunden, (q) => q.abgetreten) || gesichertAn(a, 'forderung'), kunden.length > 0],
      [summeWenn(ant, (q) => zahl(q.kurs) || q.nenn), gesichertAn(a, 'beteiligung'), ant.length > 0 || !!frei],
      [wert(grund), summe(belastungen(a), (q) => q.betrag), grund.length > 0],
      [wert([...sonst, ...ford, ...im]), gesichertAn(a, 'versicherung'), sonst.length > 0 || ford.length > 0 || im.length > 0],
    ].forEach(([betrag, belastet, da], i) => {
      if (da) {
        kreuz(112 + 3 * i); F(String(443 + 2 * i), eur(betrag));
        if (belastet) F(String(444 + 2 * i), eur(belastet)); else if (vollst) kreuz(113 + 3 * i);
      } else if (vollst) kreuz(114 + 3 * i);
    });

    // ----- Seite 16: 4 A, Konten (Bezeichnung, Stichtag, Guthaben)
    const konto = [['Bank, Konto-Nr.', (k) => zeile(k.bank, k.nr), 'text'], ['Stichtag', (k) => datum(k.stichtag), ''], ['Guthaben EUR', (k) => eur(k.stand), 'wert']], nachArt = (liste, ...arten) => liste.filter((q) => arten.includes(q.art));
    [['giro', [457, 460, 463], '1. Girokonten'], ['festgeld', [466, 469], '1. Termin- und Festgeldkonten'], ['fremd', [472], '1. Fremdwährungskonten'], ['spar', [475, 478, 481], '1. Sparkonten'], ['bauspar', [484, 487, 490], '1. Raten- und Bausparverträge'], ['sonstige', [493, 496], '1. Sonstige Spareinlagen'],
      ['fonds', [499, 502], '2. Investmentfondsanteile'], ['wertpapier', [505, 508], '2. Pfandbriefe, Sparbriefe, festverzinsliche Wertpapiere'], ['schuldbuch', [511, 514], '2. Schuldbuchforderungen'], ['wechsel', [517], '2. Wechselforderungen'], ['scheck', [520, 523], '2. Scheckforderungen'],
      ['hypothek', [526], '2. Forderungen aus Hypotheken oder Grundschulden'], ['gesdarlehen', [529], '2. Gesellschafterdarlehen'], ['darlehen', [532, 535, 538], '2. Sonstige Forderungen aus Darlehen oder ähnlichen Geldanlagen']]
      .forEach(([art, plaetze, titel]) => c.reihen('Ergänzungsblatt 4 A, ' + titel, konten.filter((k) => (k.art || 'giro') === art), plaetze.map(drei), konto, 'Konten'));

    // ----- Seite 17: 4 B, betriebliche Vermoegensgegenstaende und Fahrzeuge (jede Art hat nur wenige Zeilen: Der Rest kommt auf das Zusatzblatt)
    const sache = [['Bezeichnung', (q) => q.bez, 'text'], ['Wert EUR', (q) => eur(q.wert), 'wert']], kfz = bv.kfz.posten;
    const ausstattung = bv.anlagen.posten.concat(nachArt(bv.ausstattung.posten, 'bga', 'hausrat', 'ausstattung'), bv.waren.posten);
    [[ausstattung, [541, 543, 545, 547], '1. Einrichtung, Maschinen, Geräte, Waren', 'Gegenstände'], [nachArt(bv.ausstattung.posten, 'wert'), [549, 551, 553], '1. Sonstige Wertgegenstände', 'Gegenstände'], [nachArt(bv.ausstattung.posten, 'baute'), [555], '1. Bauten auf fremden Grundstücken', 'Bauten'],
      [kfz.filter((q) => q.art === 'pkw' || q.sammel), [557], '2. Personenkraftwagen', 'Fahrzeuge'], [nachArt(kfz, 'lkw'), [559], '2. Lastkraftwagen', 'Fahrzeuge'], [nachArt(kfz, 'anhaenger'), [561], '2. Wohnwagen, Anhänger', 'Fahrzeuge'],
      [nachArt(kfz, 'motorrad'), [563], '2. Motorräder, Mopeds', 'Fahrzeuge'], [nachArt(kfz, 'landmaschine'), [565], '2. Land- und forstwirtschaftliche Maschinen', 'Maschinen']]
      .forEach(([liste, plaetze, titel, was]) => c.reihen('Ergänzungsblatt 4 B, ' + titel, liste, plaetze.map(zwei), sache, was));

    // ----- Seite 18: 4 C, Forderungen
    const zweiS = [['Bezeichnung', (q) => q.bez, 'text'], ['Wert EUR', (q) => eur(q.wert), 'wert']];
    [['lv', [568, 570], '1. Kapital-Lebensversicherungen', 'Verträge'], ['rente', [572, 574], '1. Private Rentenversicherungen', 'Verträge'], ['kv', [576], '1. Private Krankenversicherungen', 'Verträge'], ['versicherung', [578, 580], '1. Sonstige Versicherungen', 'Verträge'],
      ['sonstige', [592, 594, 596], '4. Sonstige Zahlungsansprüche', 'Ansprüche']].forEach(([art, plaetze, titel, was]) => c.reihen('Ergänzungsblatt 4 C, ' + titel, nachArt(ford, art), plaetze.map(zwei), zweiS, was));
    c.reihen('Ergänzungsblatt 4 C, 5. Sonstige Forderungen', nachArt(ford, 'lohn', 'erbe').map((q) => ({ bez: zeile(label(FORDERUNGEN, q.art), q.bez), wert: q.wert })), [598, 600].map(zwei), zweiS, 'Forderungen');
    c.reihen('Ergänzungsblatt 4 C, 2. Forderungen aus Lieferungen und Leistungen', kunden, [582, 584, 586].map(zwei), [['Schuldner', (q) => zeile(q.name, q.grund, q.faellig ? 'fällig seit ' + datum(q.faellig) : ''), 'text'], ['Wert EUR', (q) => eur(q.betrag), 'wert']], 'Forderungen');
    const st = nachArt(ford, 'steuer');
    if (st.length) { const [amt, nr] = steuerTeile(st.map((q) => q.bez + (st.length > 1 && eur(q.wert) ? ` (${eur(q.wert)} EUR)` : '')).join('; ')); F('588', amt, 'Ergänzungsblatt 4 C, 3. Steuererstattung'); F('589', eur(wert(st))); F('590', nr.replace('St.-Nr. ', '')); F('591', f.kst || f.ust); }

    // ----- Seite 19: 4 D, Grundstuecke (Lage, Grundbuch, Anteil, Wert), Belastungen, Zwangsversteigerung
    const objekt = [['Lage, Nutzungsart', (q) => zeile(q.lage, q.art), 'text'], ['Grundbuch', (q) => grundbuch(q), ''], ['Anteil', (q) => q.anteil, ''], ['Verkehrswert EUR', (q) => eur(q.wert), 'wert']];
    c.reihen('Ergänzungsblatt 4 D, 1.1 Eigentum an Grundstücken und Eigentumswohnungen', grund.filter((q) => ['eigentum', 'fremd'].includes(grundArt(q))), [602, 606, 610].map(vier), objekt, 'Objekte');
    c.reihen('Ergänzungsblatt 4 D, 1.2 Erbbaurechte', grund.filter((q) => grundArt(q) === 'erbbau'), [614].map(vier), objekt, 'Rechte');
    c.reihen('Ergänzungsblatt 4 D, 1.3 Grunddienstbarkeiten, Nießbrauchrechte', grund.filter((q) => grundArt(q) === 'recht'), [618].map(vier), objekt, 'Rechte');
    c.reihen('Ergänzungsblatt 4 D, 1.4 Sonstige im Grundbuch eingetragene Rechte', grund.filter((q) => grundArt(q) === 'sonstrecht'), [622].map(vier), objekt, 'Rechte');
    c.reihen('Ergänzungsblatt 4 D, 2. Belastungen', belastungen(a), [626, 630, 634].map(vier), [['Art der Belastung', (q) => q.art + (grund.length > 1 && q.lage ? ' – ' + q.lage : ''), 'text'], ['Abteilung, lfd. Nr.', abteilung, ''], ['Gläubiger', (q) => q.wer, ''], ['Belastung EUR', (q) => eur(q.betrag), 'wert']], 'Belastungen');
    c.reihen('Ergänzungsblatt 4 D, 3. Zwangsversteigerung, Zwangsverwaltung', grund.filter((q) => q.zwang && q.zwang !== 'keine'), [['638', K(143), K(144)], ['639', K(145), K(146)], ['640', K(147), K(148)], ['641', K(149), K(150)]],
      [['Amtsgericht, Geschäftszeichen', (q) => zeile(q.zwangGericht, grund.length > 1 ? 'zu: ' + q.lage : ''), 'text'], ['Zwangsversteigerung', (q) => ['versteigerung', 'beides'].includes(q.zwang), ''], ['Zwangsverwaltung', (q) => ['verwaltung', 'beides'].includes(q.zwang), '']], 'Verfahren');

    // ----- Seiten 20 und 21: 4 E Beteiligungen, 4 F immaterielle Gegenstaende und sonstiges Vermoegen
    const bet = beteiligungen(a), form = beteiligungsArt;
    const beteiligt = [['Beteiligungsform, Gesellschaft, Register', (q) => [q.form, q.name, q.register].filter((t) => String(t || '').trim()).join('\n'), 'text'], ['Nennbetrag EUR', (q) => eur(q.nenn), ''], ['Kurs-/Verkehrswert EUR', (q) => eur(q.kurs), 'wert'], ['fällige Gewinnansprüche EUR', (q) => eur(q.gewinn), '']];
    c.reihen('Ergänzungsblatt 4 E, 1. Aktien, Kapitalgesellschaften', bet.filter((q) => form(q) === 'kapital'), [642, 646].map(vier), beteiligt, 'Beteiligungen');
    c.reihen('Ergänzungsblatt 4 E, 2. Personengesellschaften', bet.filter((q) => form(q) === 'person'), [650, 654].map(vier), beteiligt, 'Beteiligungen');
    c.reihen('Ergänzungsblatt 4 E, 3. Stille Beteiligungen', bet.filter((q) => form(q) === 'still'), [658].map(vier), beteiligt, 'Beteiligungen');
    c.reihen('Ergänzungsblatt 4 E, 4. Genossenschaften', bet.filter((q) => form(q) === 'geno'), [['662', '663', '664'], ['665', '666', '667']], [beteiligt[0], ['Geschäftsguthaben EUR', (q) => eur(q.kurs || q.nenn), 'wert'], beteiligt[3]], 'Beteiligungen');
    c.reihen('Ergänzungsblatt 4 F, 1. Immaterielle Vermögensgegenstände', im, [668, 670, 672].map(zwei), sache, 'Gegenstände');
    c.reihen('Ergänzungsblatt 4 F, 2. Sonstiges Vermögen', sonst, [674, 676, 678, 680].map(zwei), sache, 'Einträge');

    // ----- Seite 22: 4 G, Sicherungsrechte Dritter und Zwangsvollstreckung
    const sich = sicherungen(a), mitArt = (...arten) => sich.filter((s) => arten.includes(s.arten[0])), s4 = [['Gegenstand', (s) => s.was, 'text'], ['Datum', (s) => s.tag, ''], ['Name und Anschrift des Gläubigers', (s) => s.wer, ''], ['Restschuld EUR', (s) => eur(s.betrag), 'wert']];
    c.reihen('Ergänzungsblatt 4 G, 1. Eigentumsvorbehalte, Sicherungsübereignungen', mitArt('vorbehalt', 'uebereignung'), [682, 686].map(vier), s4, 'Sicherheiten');
    c.reihen('Ergänzungsblatt 4 G, 2. Sicherungsabtretungen', mitArt('abtretung'), [['690', '691', '692', '693', K(151), K(152)], ['694', '695', '696', '697', K(153), K(154)], ['698', '699', '700', '701', K(155), K(156)]],
      [...s4, ['offengelegt', (s) => !!s.g.sichOffen, ''], ['pfändbarer Teil wird abgeführt', (s) => !!s.g.sichAbgefuehrt, '']], 'Abtretungen');
    c.reihen('Ergänzungsblatt 4 G, 3. Freiwillige Verpfändungen', mitArt('verpfaendung'), [702, 706].map(vier), s4, 'Verpfändungen');
    c.reihen('Ergänzungsblatt 4 G, 4. Zwangsvollstreckungen und Pfändungen', massnahmen(sich), [710, 714, 718].map(vier), s4, 'Maßnahmen');
    weitereSicherheiten(c, 'Ergänzungsblatt 4 G', mitArt('sonstige').concat(mitArt('grundpfand').filter((s) => (!grund.length || s.an === 'dritte') && !istZwangshypothek(s))));          // Grundpfandrechte stehen in 4 D

    // ----- Seiten 23 und 24: 4 H Verpflichtungen, 4 I Schenkungen und Veraeusserungen
    c.reihen('Ergänzungsblatt 4 H: Regelmäßig wiederkehrende Verpflichtungen', verpflichtungen(a), [722, 725, 728].map(drei),
      [['Art der Verpflichtung', (q) => q.art + (zahl(q.rest) ? ` (Restschuld ${eur(q.rest)} EUR)` : ''), 'text'], ['monatlich EUR', (q) => eur(q.betrag), 'wert'], ['Mitverpflichtete zahlen EUR', (q) => eur(q.mit), '']], 'Verpflichtungen');
    const sch = schenkungen(a), ver = veraeusserungen(a), gabe = (kopf, wer) => [[kopf, wer, 'text'], ['Datum', (q) => datum(q.datum), ''], ['Gegenstand', (q) => q.gegenstand, ''], ['Wert EUR', (q) => eur(q.wert), 'wert']];
    kreuz(157, sch.length); c.reihen('Ergänzungsblatt 4 I, 1. Schenkungen', sch, [731, 735].map(vier), gabe('Empfänger', (q) => q.empfaenger), 'Schenkungen');
    kreuz(158, ver.length); c.reihen('Ergänzungsblatt 4 I, 2. Veräußerungen an nahestehende Personen', ver, [739, 743].map(vier), gabe('Nahestehende Person', (q) => zeile(q.name, label(NAHESTEHEND, q.person || 'sonstige'))), 'Veräußerungen');

    // ----- Seite 25: Anlage 5, Aussenstaende; Seite 26: Anlage 6, Auftragsbestand
    const offen = (q) => (zahl(q.betrag) || 0) + (zahl(q.zinsen) || 0) + (zahl(q.kosten) || 0);
    c.reihen('Anlage 5: Außenstände', kunden, Array.from({ length: 10 }, (_, i) => Array.from({ length: 10 }, (__, k) => String(747 + 10 * i + k)).concat(K(159 + i))),
      [['Nr.', (q, i) => String(i + 1), 'nr'], ['Schuldner', (q) => q.name, 'text'], ['Grund und Entstehung', (q) => q.grund, ''], ['Hauptforderung EUR', (q) => eur(q.betrag), 'wert'], ['fällig seit', (q) => datum(q.faellig), ''], ['Zinsen EUR', (q) => eur(q.zinsen), ''], ['berechnet bis', (q) => (zahl(q.zinsen) ? datum(q.zinsenBis) : ''), ''],
        ['Kosten EUR', (q) => eur(q.kosten), ''], ['abgetreten / gepfändet EUR', (q) => eur(q.abgetreten), ''], ['Differenz EUR', (q) => (zahl(q.betrag) === null ? '' : eur(offen(q) - (zahl(q.abgetreten) || 0))), ''], ['tituliert', (q) => !!q.tituliert, '']], 'Außenstände');
    c.reihen('Anlage 6: Auftragsbestand', auf, Array.from({ length: 10 }, (_, i) => Array.from({ length: 6 }, (__, k) => String(847 + 6 * i + k))),
      [['Nr.', (q, i) => String(i + 1), 'nr'], ['Auftraggeber', (q) => q.auftraggeber, 'text'], ['Anschrift', (q) => q.anschrift, ''], ['Art des Auftrags', (q) => q.art, ''], ['Fälligkeit', (q) => datum(q.faellig), ''], ['Höhe EUR', (q) => eur(q.betrag), 'wert']], 'Aufträge');
    return c.w;
  }

  // ============================================================
  // 2. Antrag auf Erteilung der Restschuldbefreiung (Vordruck InsO 2, Stand 1/2021)
  // ============================================================
  const RSB_FELDER = { typ: 'TTTTTTTTTCCTCTCTCCCCCCT', namen: ['Text1', 'Text2', 'Aktenzeichen des Insolvenzverfahrens', 'Familienname', 'Vornamen', 'Geburtsname', 'Geburtsdatum', 'Geburtsort', 'Wohnanschrift Straße Hausnummer Postleitzahl Ort',
    'bisher nicht gestellt habe nachfolgende b und c sind nicht auszufüllen', 'bereits gestellt habe am', 'Datum Az Gericht  b ist auszufüllen', 'erteilt wurde am', 'Datum Az Gericht  c ist nicht auszufüllen', 'versagt wurde am', 'Datum Az Gericht  c ist auszufüllen',
    'rechtskräftiger Verurteilung in dem Zeitraum zwischen Schlusstermin und Aufhebung des', 'vorsätzlicher oder grob fahrlässiger Verletzung der Auskunfts und Mitwirkungspflichten nach der', 'vorsätzlich oder grob fahrlässig unrichtiger oder unvollständiger Angaben in der nach',
    'Verletzung der Erwerbsobliegenheit ab Beginn der Abtretungsfrist bis zur Beendigung des', 'einer Obliegenheitsverletzung im Zeitraum zwischen Beendigung des Insolvenzverfahrens und', 'eines erst nach dem Schlusstermin oder nach Einstellung nach Anzeige der', '1'] };
  function rsb(a, e, x) {
    const c = zuordner(x, RSB_FELDER), F = c.feld, p = a.person, g = a.gericht, f = a.rsbFrueher || {};
    F(1, g.strasse); F(2, g.plzOrt || g.ort); F(3, g.az);
    F(4, p.name); F(5, p.vorname); F(6, p.geburtsname); F(7, datum(p.geburtsdatum)); F(8, p.geburtsort); F(9, [p.strasse, plzOrt(p)].filter(Boolean).join('\n'));
    if (f.gestellt === 'nein') F(10, true);
    if (f.gestellt === 'ja') {
      F(11, true); F(12, f.gestelltAngaben, 'Frühere Anträge auf Restschuldbefreiung: gestellt am');
      if (f.ergebnis === 'erteilt') { F(13, true); F(14, f.ergebnisAngaben, 'Frühere Anträge auf Restschuldbefreiung: erteilt am'); }
      if (f.ergebnis === 'versagt') { F(15, true); F(16, f.ergebnisAngaben, 'Frühere Anträge auf Restschuldbefreiung: versagt am'); if (f.versagungsgrund) F(12 + Number(f.versagungsgrund), true); }
    }
    F(23, ortDatum(a));
    return c.w;
  }
  const VERSAGUNGSGRUENDE = [['5', 'Verurteilung wegen Insolvenzstraftat (§ 297 InsO)'], ['6', 'Verletzung der Auskunfts-/Mitwirkungspflichten (§ 290 Abs. 1 Nr. 5)'],
    ['7', 'Unrichtige oder unvollständige Angaben (§ 290 Abs. 1 Nr. 6)'], ['8', 'Verletzung der Erwerbsobliegenheit (§ 290 Abs. 1 Nr. 7)'],
    ['9', 'Obliegenheitsverletzung in der Abtretungsfrist (§ 296)'], ['10', 'Nachträglich bekannt gewordener Versagungsgrund']];

  // ============================================================
  // 3. Antrag auf Verfahrenskostenstundung (gescannter Vordruck)
  // ============================================================
  const VERHEIRATET = ['verheiratet', 'getrennt', 'lebenspartnerschaft'];
  function vks(a, e, x) {
    const c = zuordner(x), F = c.feld, p = a.person, s = a.stundung, eh = a.ehegatte;
    F('aktenzeichen', a.gericht.az);
    F('name', p.name); F('vorname', p.vorname); F('strasse', p.strasse); F('plz_ort', plzOrt(p));
    F('cb_unterlagen', true);
    // der Vordruck kennt nur die beiden Ja-Kaestchen: ein ausdrueckliches Nein steht ausgeschrieben darueber (neben dem leeren Kaestchen saehe es aus wie ein nicht angekreuztes Nein)
    if (s.dritte === 'nein') F('dritte_nein', 'Nein, keine Übernahme durch Dritte');
    if (s.dritte === 'voll') { F('cb_dritte', true); F('cb_dritte_voll', true); }
    if (s.dritte === 'teil') { F('cb_dritte', true); F('cb_dritte_teil', true); F('dritte_betrag', eur(s.dritteBetrag)); }
    F('cb_verm_305', a.verfahren === 'verbraucher'); F('cb_verm_unterlagen', true);
    F('cb_rsb_beigefuegt', !!a.antrag.rsb);
    F('ort_datum', ortDatum(a));
    // Tag der Heirat: aus der Akte – oder so, wie er im Antrag von Hand in das Feld geschrieben wurde
    const ov = a.overrides || {}, vonHand = (ov.vinso || {})['Textfeld 40'] || (ov.antrag || {})[REGEL_FELDER.namen[38]] || (ov.antrag || {})[REGEL_FELDER.namen[48]] || '';
    const verheiratet = VERHEIRATET.includes(p.familienstand);
    if (verheiratet || eh.eheschliessung || (vonHand && !p.familienstand)) {
      F('ehe_datum', datum(eh.eheschliessung) || (verheiratet && p.familienstand !== 'getrennt' ? datum(p.familienstandSeit) : '') || String(vonHand).trim());
      F('ehe_trennung', datum(eh.trennung) || (p.familienstand === 'getrennt' ? datum(p.familienstandSeit) : ''));
      F('ehe_netto', eur(eh.netto) ? eur(eh.netto) + ' EUR' : '');
      F('ehe_vermoegen', eh.vermoegen, 'Zusatzerklärung: Vermögen des Ehegatten'); F('ehe_verpflichtungen', eh.verpflichtungen, 'Zusatzerklärung: monatliche Verpflichtungen des Ehegatten');
      F('ehe_verpfl_grund', eh.verpflGrund, 'Zusatzerklärung: Grund der Verpflichtungen'); F('ehe_schulden', eh.schulden, 'Zusatzerklärung: Schulden des Ehegatten'); F('ehe_schuldgrund', eh.schuldgrund, 'Zusatzerklärung: Schuldgrund');
      if (eh.eheSchulden === 'ganz') F('cb_schulden_ganz', true);
      if (eh.eheSchulden === 'teilweise') { F('cb_schulden_teilweise', true); F('schulden_lfd_nr', eh.eheSchuldenNr); }
      if (eh.eheSchulden === 'nicht') F('cb_schulden_nicht', true);
      F('umstaende', eh.umstaende, 'Zusatzerklärung: besondere Umstände');
      F('ort_datum2', ortDatum(a));
    }
    return c.w;
  }

  // ============================================================
  // 4. Erklaerung ueber die persoenlichen und wirtschaftlichen Verhaeltnisse (amtlicher Vordruck, Fassung 2026)
  // ============================================================
  // Einnahmen, nach denen der Vordruck einzeln fragt (E 1 für die Person selbst, E 3 für den Ehegatten); 'sonstige' gehört zu E 2 und E 4
  const EINNAHMEN = [['nichtselbst', 'Nichtselbständige Arbeit (brutto)'], ['selbst', 'Selbständige Arbeit / Gewerbebetrieb'], ['vermietung', 'Vermietung und Verpachtung'], ['kapital', 'Kapitalvermögen'],
    ['kindergeld', 'Kindergeld / Kinderzuschlag'], ['wohngeld', 'Wohngeld'], ['unterhalt', 'Unterhalt'], ['rente', 'Rente / Pension'], ['alg', 'Arbeitslosengeld'], ['alg2', 'Grundsicherungsgeld / Bürgergeld'],
    ['krankengeld', 'Krankengeld'], ['elterngeld', 'Elterngeld'], ['sonstige', 'Andere Einnahmen']];
  // Der Vordruck verlangt die Belege „in Kopie durchnummeriert“ und hat neben jeder Angabe ein Feld „Beleg Nummer“. Die Liste folgt der Reihenfolge des Vordrucks.
  // Ein Beleg kann mehrere Angaben nachweisen: Auf der Lohnabrechnung stehen auch die Abzüge und das Weihnachtsgeld.
  // w: ausgefüllte Felder, da: { Feld des Belegs: liegt bei? } -> [{ key, text, felder, aus: gewöhnlich kein Beleg, nr: 0 = liegt nicht bei }]
  const NACHWEIS = { nichtselbst: 'Lohn- oder Gehaltsabrechnungen', unterhalt: 'Nachweis über Unterhaltszahlungen', selbst: 'Gewinnermittlung, letzter Steuerbescheid', rente: 'Rentenbescheid', vermietung: 'Mietverträge der vermieteten Objekte',
    alg: 'Bescheid über Arbeitslosengeld', kapital: 'Bescheinigung über Kapitalerträge', alg2: 'Bescheid über Grundsicherungsgeld oder Bürgergeld mit Berechnungsbogen', kindergeld: 'Nachweis über Kindergeld', krankengeld: 'Bescheid über Krankengeld',
    wohngeld: 'Wohngeldbescheid', elterngeld: 'Elterngeldbescheid' };
  function belegListe(w, da) {
    const l = [], fertig = new Set(), ARTEN = Object.keys(NACHWEIS), EHE = ' (Ehegatte oder Lebenspartner)';
    const nimm = (text, felder, aus) => l.push({ key: felder[0], text: text.replace(/\n/g, '; ').replace(/: siehe Zusatzblatt$/, ' laut Zusatzblatt'), felder, aus: !!aus });
    const einnahme = (k, e, andere, abzug, wer, vorn) => {
      if (!w[`${e}_${k}_ja`] || fertig.has(e + k)) return;
      const felder = [...vorn, `${e}_${k}_beleg`];
      if (k === 'nichtselbst') {
        ['steuern', 'sv'].forEach((q) => { if (w[`${abzug}_${q}_betrag`]) felder.push(`${abzug}_${q}_beleg`); });
        [1, 2].forEach((i) => { if (/^(Weihnachtsgeld|Urlaubsgeld|Tantiemen|Abfindung)/.test(w[`${andere}_text${i}`] || '')) { felder.push(`${andere}_beleg${i}`); fertig.add(andere + i); } });
      }
      fertig.add(e + k); nimm(NACHWEIS[k] + wer, felder);
    };
    const uebrige = (e, wer) => [1, 2].forEach((i) => {
      const t = w[`${e}_text${i}`];
      if (t && !fertig.has(e + i)) nimm(`Nachweis über andere Einnahmen${wer}: ${t.replace(/^monatlich: /, '').replace(/\s*[\d.]+,\d\d EUR/g, '').split('; ').map((q) => q.split(',')[0].trim()).join(', ')}`, [`${e}_beleg${i}`]);
    });
    if (w.b1_ja) nimm('Zusage der Kostenübernahme', ['b1_beleg']);
    if (w.b2_ja) nimm('Schreiben der Rechtsschutzversicherung oder des Vereins', ['b2_beleg']);
    const ehe = ARTEN.find((k) => w[`e3_${k}_ja`]);          // die Verhältnisse des Ehegatten gehen dann aus E 3 hervor
    if (w.c_ja && !ehe) nimm('Erklärung über die Verhältnisse der unterhaltspflichtigen Person', ['c_beleg']);
    [1, 2, 3, 4, 5].forEach((i) => {
      const zahlt = w[`d${i}_betrag`], hat = w[`d${i}_ein_ja`], wer = ': ' + String(w[`d${i}_name`] || '').split(', ').slice(0, 2).join(', '), feld = `d${i}_beleg`;
      if (hat && !zahlt && ehe && !fertig.has('e3' + ehe) && /^(ehe|lebenspartner)/i.test(w[`d${i}_verh`] || '')) einnahme(ehe, 'e3', 'e4', 'f2', wer, [feld]);
      else if (zahlt || hat) nimm('Nachweis über ' + [zahlt && 'Unterhaltszahlungen', hat && 'Einnahmen'].filter(Boolean).join(' und ') + wer, [feld]);
    });
    ARTEN.forEach((k) => einnahme(k, 'e1', 'e2', 'f1', '', [])); uebrige('e2', '');
    ARTEN.forEach((k) => einnahme(k, 'e3', 'e4', 'f2', EHE, [])); uebrige('e4', ' des Ehegatten oder Lebenspartners');
    [['f1', ''], ['f2', EHE]].forEach(([f, wer]) => [['versicherung', 'Versicherungsschein, Beitragsrechnung'], ['fahrt', 'Nachweis der Fahrtkosten'], ['werbung', 'Nachweis der Werbungskosten']].forEach(([k, t]) => {
      if (w[`${f}_${k}`] || w[`${f}_${k}_betrag`]) nimm(t + (w[`${f}_${k}`] ? ': ' + w[`${f}_${k}`] : '') + wer, [`${f}_${k}_beleg`]);
    }));
    [['konten', 'Kontoauszüge'], ['grund', 'Grundbuchauszug, Nachweis des Verkehrswerts'], ['kfz', 'Zulassungsbescheinigung (Fahrzeugschein)'], ['bargeld', 'Nachweis zu Bargeld und Wertgegenständen', true], ['lv', 'Versicherungsschein, Mitteilung über den Rückkaufswert'],
      ['sonst', 'Nachweise zu den sonstigen Vermögenswerten']].forEach(([k, t, aus]) => { if (w[`g_${k}_ja`]) nimm(t, [`g_${k}_beleg`], aus); });
    if (w.h4_ja) nimm('Mietvertrag, letzte Nebenkosten- und Heizkostenabrechnung', ['h4_beleg', 'h1_beleg']);
    if (w.h5_ja) nimm('Abrechnung über Hausgeld, Heizung und Nebenkosten der eigenen Wohnung', ['h5_beleg', 'h1_beleg']);
    [['h6_1', 'Darlehensvertrag, Stand der Restschuld'], ['h6_2', 'Darlehensvertrag, Stand der Restschuld'], ['i1', 'Vertrag, Zahlungsnachweis'], ['i2', 'Vertrag, Zahlungsnachweis'], ['i3', 'Vertrag, Zahlungsnachweis'], ['j1', 'Nachweis der Belastung'], ['j2', 'Nachweis der Belastung']]
      .forEach(([k, t]) => { if (w[k + '_text']) nimm(`${t}: ${w[k + '_text']}`, [k + '_beleg']); });
    let n = 0;
    l.forEach((q) => { q.nr = (da || {})[q.key] ?? !q.aus ? ++n : 0; });
    return l;
  }
  function erklaerung(a, e, x) {
    a = ohneLeere(a);
    const c = zuordner(x), F = c.feld, p = a.person, g = a.gericht, v = a.vermoegen, ek = a.einkommen, ar = ek.arbeit, wo = a.wohnen, eh = a.ehegatte, s = a.stundung;
    const alleNein = !!ek.vollstaendig, vermNein = !!v.vollstaendig, L = leistungen(a), von = (...arten) => arten.reduce((r, k) => ({ da: r.da || !!L[k], betrag: r.betrag + (L[k] ? L[k].betrag : 0) }), { da: false, betrag: 0 });
    F('gericht', zeile(g.ort ? 'Amtsgericht ' + ohneGericht(g.ort) : '', g.az));
    F('a_name', zeile(p.name, p.vorname, p.geburtsname ? 'geb. ' + p.geburtsname : ''));
    F('a_beruf', taetigkeitVon(a) || (p.erwerbslos ? 'erwerbslos' : '') || p.berufErlernt);
    F('a_geburtsdatum', datum(p.geburtsdatum));
    F('a_familienstand', label(FAMILIENSTAND, p.familienstand).replace('eingetragene ', 'eingetr. '));
    F('a_anschrift', zeile(p.strasse, plzOrt(p))); F('a_telefon', p.mobil || p.telefon); F('a_vertreter', s.vertreter, 'A. Gesetzlicher Vertreter');

    // B: Rechtsschutzversicherung oder andere Stelle, die die Kosten traegt; C: Unterhaltsanspruch gegen andere
    if (s.dritte === 'nein') F('b1_nein', true);
    if (s.dritte === 'voll') { F('b1_ja', true); F('b1_text', 'Die Kosten werden in voller Höhe von einer dritten Person übernommen.'); }
    if (s.dritte === 'teil') { F('b1_ja', true); F('b1_text', `Eine dritte Person übernimmt einen Teil der Kosten${eur(s.dritteBetrag) ? ': ' + eur(s.dritteBetrag) + ' EUR' : ''}.`); }
    F('b2_nein', s.versicherung === 'nein'); if (s.versicherung === 'ja') { F('b2_ja', true); F('b2_text', s.versicherungText, 'B 2. Rechtsschutzversicherung, Mitgliedschaft in einem Verein'); }
    F('c_nein', s.unterhaltAnspruch === 'nein'); if (s.unterhaltAnspruch === 'ja') { F('c_ja', true); F('c_text', s.unterhaltAnspruchText, 'C. Unterhaltsanspruch gegenüber anderen Personen'); }

    // D: Angehoerige, denen Unterhalt gewaehrt wird
    c.reihen('D. Angehörige, denen Unterhalt gewährt wird', unterhaltListe(a), [1, 2, 3, 4, 5].map((i) => ['name', 'geb', 'verh', 'betrag', 'ein_nein', 'ein_ja', 'ein_betrag'].map((k) => `d${i}_${k}`)),
      [['Name, Anschrift', (u) => zeile(u.name, u.anschrift), 'text'], ['Geburtsdatum', (u) => datum(u.geb), ''], ['Verhältnis', (u) => u.verhaeltnis, ''], ['Monatsbetrag (nur Barunterhalt) EUR', (u) => (u.art === 'bar' ? eur(u.betrag) : ''), ''],
        ['keine eigenen Einnahmen', (u) => u.einnahmen === 'nein', ''], ['eigene Einnahmen', (u) => u.einnahmen === 'ja', ''], ['Einnahmen EUR', (u) => (u.einnahmen === 'ja' ? eur(u.einnahmenBetrag) : ''), '']], 'Personen');

    // E: Bruttoeinnahmen im Monat
    const lohn = zahl(ar.brutto) || ((zahl(ar.netto) || 0) + (zahl(ar.zulagen) || 0) + (zahl(ar.zusatz) || 0));
    const e1 = { nichtselbst: { da: !!lohn, betrag: lohn }, selbst: von('selbst'), vermietung: von('miete'), kapital: von('zinsen'), kindergeld: von('kindergeld'), wohngeld: von('wohngeld'), unterhalt: von('unterhalt'),
      rente: von('rente', 'versorgung', 'betriebsrente', 'privatrente', 'bu', 'hinterbliebene'), alg: von('alg1'), alg2: von('alg2'), krankengeld: von('krankengeld'), elterngeld: von('elterngeld') };
    const block = (nr, werte, nein) => EINNAHMEN.forEach(([k]) => {
      const q = werte[k];
      if (k === 'sonstige') return;
      if (q && q.da) { F(`${nr}_${k}_ja`, true); F(`${nr}_${k}_betrag`, eur(q.betrag || '')); } else if (nein) F(`${nr}_${k}_nein`, true);
    });
    block('e1', e1, alleNein);
    // andere Einnahmen: zwei Zeilen; sind es mehr, werden sie nach Zeitraum zusammengefasst
    const andere = (nr, liste, nein) => {
      if (!liste.length) { if (nein) F(nr + '_nein', true); return; }
      F(nr + '_ja', true);
      let z = liste.map(([t, b, zeit]) => [zeile(t, zeit), b]);
      if (liste.length > 2) {
        const gruppen = [liste.filter((q) => q[2] === 'monatlich'), liste.filter((q) => q[2] !== 'monatlich')].filter((l) => l.length);
        z = gruppen.map((l) => [(l[0][2] === 'monatlich' ? 'monatlich: ' : '') + l.map(([t, b, zeit]) => `${t}${zeit === 'monatlich' ? '' : ' ' + zeit}${b ? ` ${eur(b)} EUR` : ''}`).join('; '), l.reduce((r, q) => r + (zahl(q[1]) || 0), 0)]);
      }
      z.forEach(([t, b], i) => { F(`${nr}_text${i + 1}`, t, `${nr === 'e2' ? 'E 2. Andere Einnahmen' : 'E 4. Andere Einnahmen des Ehegatten oder Lebenspartners'} (Zeile ${i + 1})`); F(`${nr}_betrag${i + 1}`, eur(b || '')); });
    };
    const e2 = [];
    ['sozialhilfe', 'fortlaufend', 'oeffentlich'].forEach((k) => { if (L[k]) e2.push([zeile(label(LEISTUNGEN, k), L[k].stelle.join(', ')), L[k].betrag, 'monatlich']); });
    [[ar.nebenjob, 'Nebentätigkeit, weiteres Dienstverhältnis', 'monatlich'], [ar.weihnachtsgeld, 'Weihnachtsgeld', 'jährlich'], [ar.urlaubsgeld, 'Urlaubsgeld', 'jährlich'], [ar.tantiemen, 'Tantiemen, weitere Dienste', 'jährlich'], [ar.abfindung, 'Abfindung', 'einmalig']].forEach(([w, t, zeit]) => { if (zahl(w)) e2.push([t, zahl(w), zeit]); });
    andere('e2', e2, alleNein);
    // E 3 und E 4: Einnahmen des Ehegatten oder eingetragenen Lebenspartners
    if (VERHEIRATET.includes(p.familienstand)) {
      const liste = (eh.einnahmen || []).filter((q) => q.art), e3 = {}, e4 = [];
      liste.forEach((q) => { if (q.art === 'sonstige') e4.push([q.stelle || 'Sonstige Einnahmen', zahl(q.betrag) || 0, 'monatlich']); else { const r = e3[q.art] || (e3[q.art] = { da: true, betrag: 0 }); r.betrag += zahl(q.betrag) || 0; } });
      if (!liste.length && zahl(eh.netto)) e4.push(['Einkommen (netto)', zahl(eh.netto), 'monatlich']);          // nur der Gesamtbetrag bekannt
      block('e3', e3, !!eh.vollstaendig); andere('e4', e4, !!eh.vollstaendig);
    }
    if (String(ek.lebensunterhalt || '').trim()) c.zusatz.push({ titel: 'E 5. Bestreitung des Lebensunterhalts', text: String(ek.lebensunterhalt).trim() });

    // F: Abzuege im Monat
    const abzug = (nr, k, text, betrag, titel) => { if (zahl(betrag) || String(text || '').trim()) { F(`${nr}_${k}`, text, titel); F(`${nr}_${k}_betrag`, eur(betrag)); } };
    const STEUER = 'Lohnsteuer, Solidaritätszuschlag, Kirchensteuer', SV = 'Kranken-, Pflege-, Renten- und Arbeitslosenversicherung';
    if (zahl(ar.steuern)) abzug('f1', 'steuern', STEUER, ar.steuern);
    if (zahl(ar.sozial)) abzug('f1', 'sv', SV, ar.sozial);
    abzug('f1', 'versicherung', ar.versicherungText, ar.versicherungBetrag, 'F 1. Sonstige Versicherungen'); abzug('f1', 'fahrt', ar.fahrtText, ar.fahrtBetrag, 'F 1. Fahrt zur Arbeit'); abzug('f1', 'werbung', ar.werbungText, ar.werbungBetrag, 'F 1. Sonstige Werbungskosten');
    if (VERHEIRATET.includes(p.familienstand)) {
      if (zahl(eh.steuern)) abzug('f2', 'steuern', STEUER, eh.steuern);
      if (zahl(eh.sozial)) abzug('f2', 'sv', SV, eh.sozial);
      abzug('f2', 'versicherung', eh.versicherungText, eh.versicherungBetrag, 'F 2. Sonstige Versicherungen des Ehegatten'); abzug('f2', 'fahrt', eh.fahrtText, eh.fahrtBetrag, 'F 2. Fahrt des Ehegatten zur Arbeit'); abzug('f2', 'werbung', eh.werbungText, eh.werbungBetrag, 'F 2. Sonstige Werbungskosten des Ehegatten');
    }

    // G: Vermoegenswerte (je Frage ein Textfeld und ein Betragsfeld: mehrere Eintraege stehen mit Betrag im Text, daneben ihre Summe)
    const gut = (k, titel, liste) => {
      if (!liste.length) { if (vermNein) F(`g_${k}_nein`, true); return; }
      F(`g_${k}_ja`, true);
      c.reihen('G ' + titel, liste, [[`g_${k}_text`, `g_${k}_wert`]], [['Bezeichnung', (q) => q.bez, 'text'], ['Wert EUR', (q) => eur(q.wert), 'wert']], 'Einträge');
    };
    const geg = v.gegenstaende || [], ford = forderungenOhneKunden(a), bv = betriebsvermoegen(a), art = (liste, ...arten) => liste.filter((q) => arten.includes(q.art)), privat = geg.filter((q) => !istBetrieblich(a, q));
    // Bausparverträge und Wertpapiere nennt der Vordruck ausdrücklich unter 6, die übrigen Konten unter 1
    const alsGut = (k) => ({ bez: zeile(label(KONTOARTEN, k.art || 'giro'), k.bank, k.nr), wert: k.stand }), zuSechs = (k) => ['bauspar', ...PAPIERE, ...GELDFORDERUNGEN].includes(k.art);
    gut('konten', '1. Bank-, Giro-, Sparkonten', (v.konten || []).filter((k) => !zuSechs(k)).map(alsGut));
    gut('grund', '2. Grundeigentum', (v.grundstuecke || []).map((q) => ({ bez: zeile(q.art, q.lage, grundbuch(q), q.anteil ? 'Anteil ' + q.anteil : ''), wert: q.wert })));
    gut('kfz', '3. Kraftfahrzeuge', art(privat, 'pkw', 'lkw', 'anhaenger', 'motorrad').concat(bv.kfz.posten));
    gut('bargeld', '4. Bargeld, Wertgegenstände', (zahl(v.kasse) ? [{ bez: 'Bargeld', wert: v.kasse }] : []).concat(art(privat, 'wert')));
    gut('lv', '5. Lebens- oder Rentenversicherungen', art(ford, 'lv', 'rente').map((q) => ({ bez: zeile(label(FORDERUNGEN, q.art), q.bez), wert: q.wert })));
    gut('sonst', '6. Sonstige Vermögenswerte', (v.konten || []).filter(zuSechs).map(alsGut).concat(ford.filter((q) => !['lv', 'rente'].includes(q.art)).map((q) => ({ bez: zeile(label(FORDERUNGEN, q.art), q.bez), wert: q.wert })))
      .concat(aussenstaende(a).map((q) => ({ bez: zeile('Außenstand', q.name), wert: q.betrag })), beteiligungen(a).map((q) => ({ bez: zeile('Beteiligung', q.form, q.name), wert: q.kurs || q.nenn })),
        bv.anlagen.posten, bv.ausstattung.posten, bv.waren.posten, bv.immateriell.posten, art(privat, 'baute'), v.sonstiges || []));

    // H: Wohnkosten. 4 = Mieter, 5 = Eigentuemer, 6 = Darlehen fuer das eigene Haus
    const gesamt = wohnkosten(a), frei = wo.art === 'frei', mieter = wo.art === 'miete' || (!wo.art && !!zahl(wo.kalt)) || (frei && !!(gesamt || zahl(wo.selbst))), eigen = wo.art === 'eigentum';
    F('h_groesse', wo.qm); F('h_zimmer', wo.zimmer); F('h_personen', wo.personen);
    const kosten = (k, erst, summeAlle) => { F(k + '_ja', true); F(`${k}_${k === 'h4' ? 'miete' : 'zinsen'}`, eur(erst)); F(k + '_heizung', eur(wo.heizung)); F(k + '_neben', eur(wo.neben)); F(k + '_gesamt', eur(summeAlle || '')); F(k + '_selbst', eur(wo.selbst)); };
    if (mieter) { kosten('h4', wo.kalt || (frei ? 0 : ''), gesamt); F('h5_nein', true); }
    if (eigen) { F('h4_nein', true); kosten('h5', wo.zinsen, (zahl(wo.zinsen) || 0) + (zahl(wo.heizung) || 0) + (zahl(wo.neben) || 0)); }
    if (frei && !mieter) { F('h4_nein', true); F('h5_nein', true); }
    c.reihen('H 6. Darlehen für das Wohneigentum', wo.darlehen || [], [1, 2].map((i) => [`h6_${i}_text`, `h6_${i}_rest`, `h6_${i}_rate`]),
      [['Darlehensgeber, Verwendung', (q) => q.text, 'text'], ['Restschuld EUR', (q) => eur(q.rest), ''], ['Zahlung im Monat EUR', (q) => eur(q.rate), 'wert']], 'Darlehen');

    // I: sonstige Zahlungsverpflichtungen, J: besondere Belastungen
    c.reihen('I. Sonstige Zahlungsverpflichtungen', verpflichtungen(a, true), [1, 2, 3].map((i) => [`i${i}_text`, `i${i}_rest`, `i${i}_belastung`, `i${i}_selbst`]),
      [['Art der Verpflichtung', (q) => q.art, 'text'], ['Restschuld EUR', (q) => eur(q.rest), ''], ['monatlich EUR', (q) => eur(q.betrag), 'wert'], ['davon zahle ich EUR', (q) => (zahl(q.betrag) === null ? '' : eur((zahl(q.betrag) || 0) - (zahl(q.mit) || 0))), '']], 'Verpflichtungen');
    c.reihen('J. Besondere Belastungen', a.besondereLasten || [], [1, 2].map((i) => [`j${i}_text`, `j${i}_selbst`]), [['Art der Belastung', (q) => q.art, 'text'], ['monatlich EUR', (q) => eur(q.betrag), 'wert']], 'Belastungen');
    // Belege durchnummerieren: die Nummer neben jede Angabe, die der Beleg nachweist, ihre Anzahl unter K und das Verzeichnis auf das Zusatzblatt
    const belege = s.belegeNr ? belegListe(c.w, s.belegDa).filter((q) => q.nr) : [];
    belege.forEach((q) => q.felder.forEach((k) => F(k, String(q.nr))));
    if (belege.length) c.zusatz.push({ titel: 'Verzeichnis der beigefügten Belege', kopf: ['Beleg Nr.', 'Unterlage'], rechts: [], zeilen: belege.map((q) => [String(q.nr), q.text]), summe: null });
    F('k_belege', belege.length ? String(belege.length) : s.belege); F('k_ort_datum', ortDatum(a));
    return c.w;
  }

  // ============================================================
  // 5. Antrag Verbraucherinsolvenz (amtlicher Vordruck 1/2021): Hauptblatt und Anlagen 1 bis 7 C, 32 Seiten
  //    x = { fm: Felder des Vordrucks, plan: Rechnung des Schuldenbereinigungsplans, buero: Briefkopf der Akte }
  //    Kaestchen mit gleichem Namen tragen im Schluessel ihre Stelle: "Kontrollkästchen 23#2" (siehe server.py, gruppen)
  // ============================================================
  const VINSO_KOPF = [24, 69, 84, 97, 99, 151, 153, 196, 215, 234, 256, 272, 277, 347, 364, 394, 421, 634, 748, 1002, 1230, 1233], VINSO_TAG = [22, 98, 150, 152, 633];
  // Tabellen: die Felder einer Spalte tragen im Vordruck denselben Hinweistext; von oben nach unten ist das die Zeile
  const spalteVon = (fm, seiten, text, typ, x0, x1) => ((fm && fm.felder) || []).filter((q) => seiten.includes(q.p) && q.t === (typ || 'T') && q.l === text && (x0 === undefined || q.r[0] >= x0) && (x1 === undefined || q.r[0] < x1))
    .sort((q, r) => q.p - r.p || q.r[1] - r.r[1] || q.r[0] - r.r[0]).map((q) => q.n);
  function tabelle(c, fm, seiten, titel, spalten, zeilen, ab) {
    const sp = spalten.map(([text, , typ]) => spalteVon(fm, seiten, text, typ));
    zeilen.forEach((z, i) => spalten.forEach(([text, wertVon], k) => { if (sp[k][i] !== undefined) c.feld(sp[k][i], wertVon(z, ab + i), /^Name\/Kurz/.test(text) ? '-' : `${titel}, Nr. ${ab + i + 1}: ${text}`); }));
  }
  const glKurz = (q) => (q.name && q.ort ? { t: zeile(q.name, q.ort), k: String(q.name), az: [''] } : zeile(q.name, q.ort));          // passt der Ort nicht lesbar dazu, genügt der Name
  const FORDERUNG7 = [['Hauptforderung in Euro', (q) => eur(q.haupt)], ['Zinsen, Höhe in Euro', (q) => eur(q.zinsen)], ['Zinsen, berechnet zum (Datum)', (q) => (zahl(q.zinsen) ? datum(q.zinsenBis) : '')], ['Kosten in Euro', (q) => eur(q.kosten)]];
  // Anlage 6: Glaeubiger- und Forderungsverzeichnis
  const anlage6 = (c, fm, seiten, zeilen, ab, mitAz) => tabelle(c, fm, seiten, 'Anlage 6', [['lfd. Nr. des Gläubigers im SB-Plan AT', (q, i) => String(i + 1)], ['Name/Kurzbeschreibung des Gläubigers', glKurz], ...FORDERUNG7,
    ['Forderungsgrund', (q, i) => glGrund(q, false, mitAz ? i + 1 : 0)], ['Summe aller Forderungen des Gläubigers in Euro', (q) => eur(glSumme(q))], ['Nahestehende Person', (q) => !!q.nahestehend, 'C'], ['Forderung tituliert', (q) => !!q.tituliert, 'C']], zeilen, ab);
  // Anlage 7: Schuldenbereinigungsplan, Allgemeiner Teil. Je Glaeubiger zwei Spalten: links der Glaeubiger, rechts sein Vertreter
  function anlage7(c, fm, seiten, zeilen, ab, gesamt) {
    const links = (text) => spalteVon(fm, seiten, text, 'T', undefined, 200), rechts = (text) => spalteVon(fm, seiten, text, 'T', 200), nur26 = seiten.length === 1;
    const sp = { n: links('Name, Vorname bzw. Firma'), s: links('Straße, Hausnummer'), o: links('Postleitzahl, Ort'), z: links('Geschäftszeichen'), g: spalteVon(fm, seiten, 'gesetzlich vertreten durch'), vz: rechts('Geschäftszeichen'), vn: rechts('Name, Vorname bzw. Firma'), vs: rechts('Straße, Hausnummer'), vo: rechts('Postleitzahl, Ort'),
      su: spalteVon(fm, seiten, 'Summe aller Forderungen des Gläubigers in Euro'), an: spalteVon(fm, seiten, 'Anteil an der Gesamtverschuldung in Prozent'), nr: spalteVon(fm, [26], 'lfd. Nr.') };
    zeilen.forEach((q, i) => {
      const vt = q.vt || {}, t = `Anlage 7, Gläubiger Nr. ${ab + i + 1}: `, hatVt = !!(vt.name || vt.strasse);
      const [vn, va] = hatVt ? [vt.name, ''] : teile(q.vertreter);          // Vertreter nur als Text eingetragen: „Name, Straße, Ort“
      c.feld(sp.n[i], q.name, t + 'Name'); c.feld(sp.s[i], q.strasse, t + 'Straße'); c.feld(sp.o[i], plzOrt(q)); c.feld(sp.z[i], q.az, t + 'Geschäftszeichen');
      const [vs, vo] = hatVt ? [vt.strasse, plzOrt(vt)] : teile(va);
      c.feld(sp.vn[i], vn, t + 'Vertreter'); c.feld(sp.vs[i], vs); c.feld(sp.vo[i], vo); if (vn) c.feld(sp.vz[i], q.vertreterAz || q.az, t + 'Geschäftszeichen des Vertreters');
      c.feld(sp.g[i], q.gesetzlich, t + 'gesetzlich vertreten durch');
      c.feld(sp.su[i], eur(glSumme(q)));
      if (gesamt) c.feld(sp.an[i], pz(glSumme(q) / gesamt));
      const k = nur26 ? i : i - 3;          // die ersten drei Nummern sind vorgedruckt
      if (k >= 0) c.feld(sp.nr[k], String(ab + i + 1));
    });
  }
  // Anlage 7 A: Besonderer Teil, feste Raten oder Einmalzahlung (Seiten 27, 28) bzw. flexible Raten (Seiten 29, 30)
  const anlage7a = (c, fm, seiten, pr, zeilen, ab) => tabelle(c, fm, seiten, 'Anlage 7 A', [['lfd. Nr. des Gläubigers im SB-Plan AT', (z, i) => String(i + 1)], ['Name/Kurzbeschreibung des Gläubigers', (z) => glKurz(z.g)],
    ...FORDERUNG7.map(([text, wertVon]) => [text, (z) => wertVon(z.g)]), ...(pr.art === 'null' ? [['Anteil der Forderung am Zahlbetrag in Prozent', (z) => pz(z.anteil)]]
      : [['Höhe der festen Raten oder EInmalzahlung in Euro', (z) => cent(pr.art === 'raten' ? z.mtl : z.gesamt)], ['Summe aller Zahlungen auf die Forderung in Euro', (z) => cent(z.gesamt)],
        ['Regulierungsquote auf die Forderung in Euro', (z) => (z.forderung ? pz(z.gesamt / z.forderung) : '')]]),
    ['Forderung gesichert', (z) => hatSicherheit(z.g), 'C']], zeilen, ab);
  // Was der Plan bei Sicherheiten vorsieht (§ 305 Abs. 1 Nr. 4 InsO: Der Plan muss es regeln)
  const PLAN_SICHERHEITEN = [['unberuehrt', 'Die Sicherheiten bleiben unberührt'], ['ruhen', 'Sie ruhen während der Laufzeit und erlöschen mit Erfüllung des Plans'], ['frei', 'Die Gläubiger geben die Sicherheiten mit Annahme des Plans frei']];
  function planRegelungen(a) {
    const pl = a.plan || {}, sich = sicherungen(a), eigen = String(pl.regelungen || '').trim();
    const satz = { unberuehrt: 'Diese Sicherheiten werden durch den Schuldenbereinigungsplan nicht berührt. Zahlungen aus ihrer Verwertung werden auf die gesicherte Forderung angerechnet.',
      ruhen: 'Diese Sicherheiten ruhen während der Laufzeit des Plans; die Gläubiger machen sie nicht geltend, solange die Zahlungen des Plans geleistet werden. Mit vollständiger Erfüllung des Plans erlöschen sie.',
      frei: 'Die Gläubiger geben diese Sicherheiten mit Annahme des Plans frei.' }[pl.sicherheiten || 'unberuehrt'];
    return [sich.length ? 'Sicherheiten der Gläubiger:\n' + sich.map((s) => `Gläubiger Nr. ${s.nr} (${s.g.name}): ${wasMitTag(s)}`).join('\n') + '\n\n' + satz
      : 'Sicherheiten der Gläubiger (Sicherungsabtretungen, Bürgschaften, Pfandrechte) sind nicht bekannt.', eigen || 'Weitere ergänzende Regelungen werden nicht getroffen.'].join('\n\n');
  }
  // Der Plan in einem Satz, für das Feld „biete ich die folgende Regelung an“
  const planAngebot = (pr) => (pr.art === 'raten' ? `Zahlung von ${pr.laufzeit} festen Monatsraten; jede Rate wird nach dem Anteil der Forderungen auf die Gläubiger verteilt.`
    : (pr.art === 'einmal' ? 'Einmalzahlung; der Betrag wird nach dem Anteil der Forderungen auf die Gläubiger verteilt.'
      : `Die während der Laufzeit pfändbaren Teile des Einkommens werden nach dem Anteil der Forderungen auf die Gläubiger verteilt.${pr.pf > 0 ? '' : ' Zurzeit ist kein Betrag pfändbar (Nullplan).'}`));

  function vinso(a, e, x) {
    a = ohneLeere(a);
    x = x || {};
    const c = zuordner(x), set = c.feld, fm = x.fm, T = (n, wert, titel) => set('Textfeld ' + n, wert, titel), K = (n, i) => set('Kontrollkästchen ' + n + (i ? '#' + i : ''), true), TF = (...n) => n.map((k) => (k === null ? null : 'Textfeld ' + k));
    const p = a.person, an = a.antrag, g = a.gericht, v = a.vermoegen, ek = a.einkommen, ar = ek.arbeit, wo = a.wohnen, f = a.rsbFrueher || {}, o = a.einordnung || {}, ei = a.einigung || {};
    const kz = x.buero || e.kanzlei || {}, pr = x.plan || null, L = leistungen(a), vollst = !!v.vollstaendig, alleNein = !!ek.vollstaendig;
    const name = voll(p), gl = glListe(a), uh = unterhaltListe(a), od = ortDatum(a), tag = antragTag(a);
    const hausnr = (str) => { const m = /^(.*?)[\s,]+(\d+\s?[a-zA-Z]?(?:\s?[-\/]\s?\d+\s?[a-zA-Z]?)?)$/.exec(String(str || '').trim()); return m ? [m[1], m[2]] : [String(str || '').trim(), '']; };
    const vertreten = (kz.name || kz.berater) ? vertretung(a, x.nurTeil) : '', planArt = pr && pr.zeilen.length ? pr.art : '', berater = personTeile(kz.berater);

    // ----- Name im Kopf jeder Anlage, Ort und Datum
    VINSO_KOPF.forEach((n) => T(n, name)); VINSO_TAG.forEach((n) => T(n, od));

    // ----- Hauptblatt (die Kaestchen der Anlagen 3, 7 A und 7 C setzt blattwahl)
    T(1, name); T(2, p.strasse); T(3, plzOrt(p)); T(4, p.telefon || p.mobil);
    if (vertreten) T(5, zeile(kz.berater, kz.name));
    T(16, ohneGericht(g.ort));
    K(1, an.rsb ? 1 : 2);
    if (an.rsb) {
      if (f.gestellt === 'nein') K(2, 1);
      if (f.gestellt === 'ja') {
        K(2, 2); T(17, f.gestelltAngaben, 'Hauptblatt: früherer Antrag auf Restschuldbefreiung');
        if (f.ergebnis === 'erteilt') { K(3, 1); T(18, f.ergebnisAngaben, 'Hauptblatt: Restschuldbefreiung erteilt'); }
        if (f.ergebnis === 'versagt') { K(3, 2); T(19, f.ergebnisAngaben, 'Hauptblatt: Restschuldbefreiung versagt'); const grund = { 5: 4, 6: 5, 7: 6, 8: 7, 9: 10, 10: 11 }[f.versagungsgrund]; if (grund) K(grund); }
      }
      K(21);          // Versicherung der Angaben zu frueheren Antraegen (§ 287 Abs. 1 Satz 4 InsO)
    }
    if (an.unterlagen) {          // zwei Schreibzeilen
      const worte = String(an.unterlagen).trim().split(/\s+/);
      let n = worte.length;
      while (n > 1 && !c.passt('Textfeld 20', worte.slice(0, n).join(' '), 8)) n--;
      K(20); T(20, worte.slice(0, n).join(' ')); T(1269, worte.slice(n).join(' '), 'Hauptblatt: sonstige Anlagen');
    }

    // ----- Anlage 1: Personalbogen
    const [str, nr] = hausnr(p.strasse), anrede = (a.gerichtBrief || {}).anrede;
    T(25, p.name); T(26, p.titel); T(27, p.vorname); T(28, p.geburtsname); T(29, p.fruehererName); T(30, datum(p.geburtsdatum)); T(31, p.geburtsort);
    T(32, str); T(33, nr); T(34, p.plz); T(35, p.ort); T(36, p.telefon); T(37, p.mobil); T(38, p.telefax); T(39, p.email);
    const geschlecht = { m: 1, w: 2, d: 3 }[p.geschlecht] || { herr: 1, frau: 2 }[anrede];
    if (geschlecht) K(22, geschlecht);
    const seit = datum(p.familienstandSeit);
    ({ ledig: () => K(23, 1), verheiratet: () => { K(23, 2); T(40, seit || datum((a.ehegatte || {}).eheschliessung)); }, lebenspartnerschaft: () => { K(23, 3); T(41, seit); }, lpbeendet: () => { K(23, 7); T(42, seit); }, geschieden: () => { K(23, 4); T(43, seit); },
      getrennt: () => { K(23, 5); T(44, seit || datum((a.ehegatte || {}).trennung)); }, verwitwet: () => { K(23, 6); T(45, seit); } }[p.familienstand] || (() => {}))();
    const jahre = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''), h = (an.datum || heuteIso()).split('-').map(Number); return m ? h[0] - +m[1] - (h[1] < +m[2] || (h[1] === +m[2] && h[2] < +m[3]) ? 1 : 0) : null; };
    if (uh.length) { K(24, 2); T(46, String(uh.length)); if (uh.every((u) => jahre(u.geb) !== null)) T(47, String(uh.filter((u) => jahre(u.geb) < 18).length)); } else if (a.unterhaltKeine) K(24, 1);
    T(48, p.berufErlernt, 'Anlage 1: erlernter Beruf'); T(49, p.taetigAls || ar.taetigkeit, 'Anlage 1: zurzeit oder zuletzt tätig als');
    if (p.selbstAls || p.selbstVon || p.selbstBis) {
      // Der Vordruck fragt nur nach der Tätigkeit; der Zeitraum kommt dahinter, so genau, wie das kleine Feld es zulässt
      const ab = datum(p.selbstVon), bis = datum(p.selbstBis), wann = (n) => { const [x1, x2] = [ab, bis].map((t) => t.slice(n)); return x1 && x2 ? ` (${x1}${n === 6 ? '–' : ' bis '}${x2})` : (x1 ? ` (seit ${x1})` : (x2 ? ` (bis ${x2})` : '')); };
      K(25, 2); T('49a', [0, 3, 6].map((n) => p.selbstAls + wann(n)).map((t) => t.trim()).find((t) => c.passt('Textfeld 49a', t, 7)) || p.selbstAls, 'Anlage 1: ehemals selbständig als');
    } else if (o.selbst === 'frueher') K(25, 2); else if (o.selbst === 'nie') K(25, 1);
    const arb = arbeitsverbindlich(a);
    if (arb) K(26, arb === 'ja' ? 2 : 1);
    if (p.erwerbslos || p.erwerbslosArt) {
      const art = p.erwerbslosArt || (L.rente || L.versorgung || L.bu ? 'rentner' : (L.alg1 || L.alg2 ? 'arbeitslos' : '')), wann = datum(p.erwerbslosSeit);
      K(29);
      ({ rentner: () => { K(30, 1); T(51, wann); }, arbeitslos: () => { K(30, 2); T(52, wann); }, schueler: () => { K(30, 3); T(53, wann); }, hausmann: () => K(30, 4), sonstiges: () => { K(30, 5); T(54, p.erwerbslosText); } }[art] || (() => {}))();
    } else if (ar.firma || zahl(ar.netto) || ar.art) {
      K(27);
      const i = { arbeiter: 1, angestellt: 2, beamte: 3, aushilfe: 4, sonstiges: 5 }[ar.art];
      if (i) K(28, i);
      if (i === 5) T(50, ar.artText);
    }
    const [ks, kn] = hausnr(kz.strasse), [kp, ko] = plzUndOrt(kz.plzOrt);
    if (vertreten) {
      T(55, berater.name); T(56, berater.grad); T(57, berater.vorname); T(58, berater.beruf); T(59, kz.name); T(60, ks); T(61, kn); T(62, kp); T(63, ko); T(64, kz.telefon); T(65, kz.telefax); T(66, kz.email); T(67, a.az); T(68, kz.sachbearbeiter);
      K(vertreten === 'teil' ? '31s' : '31u'); if (an.vollmacht === 'anbei') K('31f'); if (an.vollmacht === 'nach') K('31j');
    }

    // ----- Anlage 2: Bescheinigung der geeigneten Person oder Stelle, Anlage 2 A: Gruende fuer das Scheitern
    const st = einigungStand(a, an.datum && an.datum > heuteIso() ? an.datum : '', x.frist), nummern = (l) => l.map((q) => `Nr. ${gl.indexOf(q) + 1} (${q.name})`).join(', ');
    T(83, zeile(ko, tag));          // Ort und Datum der Bescheinigung: Sitz der Stelle
    if (kz.name || kz.berater) {
      T(70, kz.name || kz.berater); T(71, ks); T(72, kn); T(73, kp); T(74, ko); T(75, kz.name ? kz.berater : '');
      const aner = kz.anerkennung || (kz.stelle === 'behoerde' && (e.kanzlei || {}).anerkennung) || {}, beruf = `${kz.berater || ''} ${kz.berater ? '' : kz.name || ''}`, erkannt = aner.behoerde || aner.az ? 'behoerde' : (/rechtsanw|fachanw/i.test(beruf) ? 'anwalt' : (/\bnotar/i.test(beruf) ? 'notar' : (/steuerberat/i.test(beruf) ? 'steuer' : (/anerkannt/i.test(kz.zusatz || '') ? 'behoerde' : ''))));
      const stelle = kz.stelle || erkannt;          // festgelegt in den Einstellungen, sonst aus Anerkennung und Beruf
      if (stelle === 'behoerde') { K(32, 1); T(76, aner.behoerde); T(77, datum(aner.datum)); T(78, aner.az); }
      else if (stelle) { K(32, 2); set('Kontrollkästchen 32a#' + { anwalt: 1, notar: 2, steuer: 3, sonst: 4 }[stelle], true); if (stelle === 'sonst') T(79, kz.stelleText, 'Anlage 2: Eignung der bescheinigenden Person'); }
    }
    const zweit = st.raus.map((q) => q.zweit).sort(), a2 = anlage2A(a, st, pr);
    if (zweit.length) {
      T(80, datum(planTag(a, st))); K(34);          // Tag des Plans, der dem Antrag beiliegt
      if (st.alle) K(33, 1); else { K(33, 2); T(81, 'Nicht übersandt an ' + nummern(st.ohne), 'Anlage 2: Gläubiger, denen der Plan nicht übersandt wurde'); }
    }
    T(82, datum(st.am));
    const vollstreckt = ['vollstreckung', 'vollstreckungAz', 'vollstreckungGericht'].some((k) => String(ei[k] || '').trim());
    if (st.laut || (st.gescheitert && !vollstreckt)) {
      K(35); if (st.erfasst) { T(85, String(st.ja.length)); T(86, String(gl.length)); T(87, eur(st.jaSumme) || '0,00'); T(88, eur(st.summe) || '0,00'); T(89, String(st.stumm.length)); T(90, String(gl.length)); }
    }
    T(91, a2.gruende, 'Anlage 2 A: Gründe für die Ablehnung des Plans');
    if (vollstreckt) { K(36); T(92, ei.vollstreckung, 'Anlage 2 A: Zwangsvollstreckung betrieben von'); T(93, ei.vollstreckungAz); T(94, ohneGericht(ei.vollstreckungGericht)); }
    if (a2.abweichung) { K(37, a2.abweichung === 'ja' ? 2 : 1); T(95, a2.abweichungText, 'Anlage 2 A: Unterschiede zum außergerichtlichen Plan'); }
    if (a2.aussicht) { K(38, a2.aussicht === 'ja' ? 1 : 2); T(96, a2.aussichtText, 'Anlage 2 A: Aussichten des gerichtlichen Verfahrens'); }

    // ----- Anlage 4: Vermoegensuebersicht. Je Zeile: vorhanden?, Wert, Sicherungsrechte Dritter; „nein“ nur, wenn die Angaben als vollstaendig bestaetigt sind
    const geg = v.gegenstaende || [], ford = v.forderungen || [], grund = v.grundstuecke || [], konten = v.konten || [], sonst = v.sonstiges || [], kunden = aussenstaende(a), bet = beteiligungen(a), offen = forderungenOhneKunden(a), auf = auftraege(a);
    const art = (liste, ...arten) => liste.filter((q) => arten.includes(q.art)), wert = (liste, feld) => summeWenn(liste, (q) => q[feld || 'wert']);
    const hausrat = art(geg, 'hausrat', 'maschine', 'bga', 'waren'), wertvoll = art(geg, 'wert'), fahrzeuge = art(geg, 'pkw', 'lkw', 'anhaenger', 'motorrad', 'landmaschine'), immateriell = art(geg, 'immateriell');
    const bauten = art(geg, 'baute').concat(grund.filter((q) => grundArt(q) === 'fremd').map((q) => ({ bez: zeile(q.art, q.lage), wert: q.wert }))), land = grund.filter((q) => grundArt(q) !== 'fremd'), last = land.length ? belastungen(a) : [];
    const zeile4 = (k, t, hat, betrag, fertig, sicher) => {
      if (hat) { K(k, 1); T(t, eur(betrag)); if (sicher) { set(`Kontrollkästchen ${k}a#2`, true); T(t + 1, eur(sicher)); } else if (fertig) set(`Kontrollkästchen ${k}a#1`, true); } else if (fertig) K(k, 2);
    };
    const imWert = [[40, 100, !!zahl(v.kasse), v.kasse, 0, zahl(v.kasse) === 0], [41, 102, konten.length > 0, wert(konten, 'stand'), gesichertAn(a, 'konto', ...(bet.length ? [] : ['beteiligung']))], [42, 104, hausrat.length + wertvoll.length > 0, wert(hausrat.concat(wertvoll)), gesichertAn(a, 'sache', 'waren')], [43, 106, bauten.length > 0, wert(bauten), 0],
      [44, 108, fahrzeuge.length > 0, wert(fahrzeuge), gesichertAn(a, 'fahrzeug')], [45, 110, offen.length + kunden.length > 0, wert(offen.concat(kunden.map((q) => ({ wert: q.betrag })))), gesichertAn(a, 'versicherung', 'forderung')], [46, 112, land.length > 0, wert(land), summe(last, (q) => q.betrag)],
      [47, 114, bet.length > 0, summeWenn(bet, (q) => q.kurs || q.nenn), gesichertAn(a, 'beteiligung')], [48, 116, immateriell.length > 0, wert(immateriell), 0], [49, 118, sonst.length + auf.length > 0, wert(sonst.concat(auf.map((q) => ({ wert: q.betrag })))), 0]];
    imWert.forEach(([k, t, hat, betrag, sicher, keines]) => zeile4(k, t, hat, betrag, vollst || keines, sicher));
    const lb = (...arten) => arten.reduce((s, k) => s + ((L[k] && L[k].betrag) || 0), 0), hatL = (...arten) => arten.some((k) => L[k]);
    const lohn = (zahl(ar.netto) || 0) + (zahl(ar.zulagen) || 0) + (zahl(ar.zusatz) || 0) + (zahl(ar.nebenjob) || 0), lohnSicher = gesichertAn(a, 'lohn');
    const RENTEN = ['rente', 'versorgung', 'betriebsrente', 'fortlaufend', 'bu', 'hinterbliebene'];
    [[50, 120, lohn > 0, lohn, lohnSicher], [51, 122, hatL('alg1', 'alg2'), lb('alg1', 'alg2'), 0], [52, 124, hatL('krankengeld'), lb('krankengeld'), 0], [53, 126, hatL(...RENTEN), lb(...RENTEN), lohn > 0 ? 0 : lohnSicher],
      [54, 128, hatL('privatrente'), lb('privatrente'), 0], [55, 130, hatL('sozialhilfe', 'kindergeld', 'elterngeld', 'wohngeld', 'oeffentlich'), lb('sozialhilfe', 'kindergeld', 'elterngeld', 'wohngeld', 'oeffentlich'), 0], [56, 132, hatL('unterhalt', 'selbst'), lb('unterhalt', 'selbst'), 0]]
      .forEach(([k, t, hat, betrag, sicher]) => zeile4(k, t, hat, betrag || '', alleNein, sicher));
    // Miete und Zinsen kennt die Uebersicht nur als Jahresbetrag (3.2 und 3.3), das Ergaenzungsblatt 5 G nennt den Monatsbetrag
    const jahr = (zahl(ar.weihnachtsgeld) || 0) + (zahl(ar.urlaubsgeld) || 0) + (zahl(ar.tantiemen) || 0) + (zahl(ar.abfindung) || 0);
    [[57, 134, jahr > 0, jahr], [58, 136, hatL('miete'), lb('miete') * 12], [59, 138, hatL('zinsen'), lb('zinsen') * 12], [60, 140, false, 0]].forEach(([k, t, hat, betrag]) => zeile4(k, t, hat, betrag || '', alleNein, 0));
    if (String(ek.lebensunterhalt || '').trim()) { K(61); T(142, ek.lebensunterhalt, 'Anlage 4: Bestreitung des notwendigen Lebensunterhalts'); }
    const natural = uh.filter((u) => u.art !== 'bar'), bar = uh.filter((u) => u.art === 'bar'), verpfl = verpflichtungen(a), miete = zahl(wo.selbst) || wohnkosten(a);
    if (uh.length) { K(62, 1); if (natural.length) { K(63); T(143, String(natural.length)); } if (bar.length) { K(64); T(144, String(bar.length)); T(145, eur(summe(bar, (u) => u.betrag))); } } else if (a.unterhaltKeine) K(62, 2);
    if (miete) { K(65, 1); T(146, eur(miete)); } else if (wo.art === 'frei') K(65, 2);
    if (verpfl.length) { K(66, 1); T(147, eur(summe(verpfl, (q) => q.betrag))); } else if (a.verpflichtungenKeine) K(66, 2);
    if (vollst && !imWert.some((z) => z[2])) K(67);          // Erklaerung zur Vermoegenslosigkeit
    const sch = schenkungen(a), ver = veraeusserungen(a);
    if (sch.length || v.schenkungJN === 'ja') { K(68, 2); T(148, eur(wert(sch))); } else if (v.schenkungJN === 'nein') K(68, 1);
    if (ver.length || v.veraeusserungJN === 'ja') { K(69, 2); T(149, eur(wert(ver))); } else if (v.veraeusserungJN === 'nein') K(69, 1);

    // ----- 5 A: Konten
    const kontoS = (kopf) => [['Nr.', (q, i) => `${kopf}.${i + 1}`, 'nr'], ['Bank, Konto-Nr.', (q) => zeile(q.bank, q.nr), 'text'], ['Stichtag', (q) => datum(q.stichtag), ''], ['Guthaben EUR', (q) => eur(q.stand), 'wert']];
    [['giro', '1.1', [1270, 154, 155, 156], 'Girokonten'], ['festgeld', '1.2', [1271, 157, 158, 159], 'Termin- oder Festgeldkonten'], ['fremd', '1.3', [null, 160, 161, 162], 'Fremdwährungskonten'], ['spar', '1.4', [1272, 163, 164, 165], 'Sparkonten'], ['bauspar', '1.5', [1273, 166, 167, 168], 'Raten- und Bausparverträge'], ['sonstige', '1.6', [1274, 169, 170, 171], 'Sonstige Spareinlagen'],
      ['fonds', '2.1', [1275, 172, 173, 174], 'Investmentfondsanteile'], ['wertpapier', '2.2', [1276, 175, 176, 177], 'Pfandbriefe, Sparbriefe, festverzinsliche Wertpapiere'], ['schuldbuch', '2.3', [1277, 178, 179, 180], 'Schuldbuchforderungen'], ['wechsel', '2.4', [null, 181, 182, 183], 'Wechselforderungen'],
      ['scheck', '2.5', [1278, 184, 185, 186], 'Scheckforderungen'], ['hypothek', '2.6', [null, 187, 188, 189], 'Forderungen aus Hypotheken oder Grundschulden'], ['gesdarlehen', '2.7', [null, 190, 191, 192], 'Gesellschafterdarlehen'], ['darlehen', '2.8', [1279, 193, 194, 195], 'Sonstige Forderungen aus Darlehen oder ähnlichen Geldanlagen']]
      .forEach(([k, kopf, plaetze, titel]) => c.spalten(`Ergänzungsblatt 5 A, ${kopf} ${titel}`, TF(...plaetze), konten.filter((q) => (q.art || 'giro') === k), kontoS(kopf), 'Konten'));
    // ----- 5 B: Hausrat, Wertgegenstaende, Fahrzeuge; 5 C: Forderungen; 5 F: immaterielle Rechte, sonstiges Vermoegen
    const zwei = (kopf) => [['Nr.', (q, i) => `${kopf}.${i + 1}`, 'nr'], ['Bezeichnung', (q) => q.bez, 'text'], ['Wert EUR', (q) => eur(q.wert), 'wert']], paar = (blatt, kopf, titel, plaetze, liste, was) => c.spalten(`Ergänzungsblatt ${blatt}, ${kopf} ${titel}`, TF(...plaetze), liste, zwei(kopf), was);
    paar('5 B', '1.1', 'Hausrat', [1280, 197, 198], hausrat, 'Gegenstände'); paar('5 B', '1.2', 'Sonstige Wertgegenstände', [1281, 199, 200], wertvoll, 'Gegenstände'); paar('5 B', '1.3', 'Bauten auf fremden Grundstücken', [1282, 201, 202], bauten, 'Bauten');
    paar('5 B', '2.1', 'Pkw', [1283, 203, 204], art(geg, 'pkw'), 'Fahrzeuge'); paar('5 B', '2.2', 'Lkw', [null, 205, 206], art(geg, 'lkw'), 'Fahrzeuge'); paar('5 B', '2.3', 'Wohnwagen, Anhänger', [null, 207, 208], art(geg, 'anhaenger'), 'Fahrzeuge');
    paar('5 B', '2.4', 'Motorräder, Mopeds', [1285, 209, 210], art(geg, 'motorrad'), 'Fahrzeuge'); paar('5 B', '2.5', 'Land- und forstwirtschaftliche Maschinen', [null, 211, 212], art(geg, 'landmaschine'), 'Maschinen');
    const noetig = noetigText([['1.1', hausrat], ['1.2', wertvoll], ['1.3', bauten], ['2.1', art(geg, 'pkw')], ['2.2', art(geg, 'lkw')], ['2.3', art(geg, 'anhaenger')], ['2.4', art(geg, 'motorrad')], ['2.5', art(geg, 'landmaschine')]]);
    if (noetig) { K(82); T(213, noetig, 'Ergänzungsblatt 5 B, 3. zur Fortsetzung der Erwerbstätigkeit benötigt'); T(214, v.benoetigtGrund, 'Ergänzungsblatt 5 B, 3. Begründung'); }
    [['lv', 216, 'Kapital-Lebensversicherungen'], ['rente', 218, 'Private Rentenversicherungen'], ['kv', 220, 'Private Krankenversicherungen'], ['versicherung', 222, 'Sonstige Versicherungen']].forEach(([k, n, titel]) => paar('5 C', '1.1', titel, [null, n, n + 1], art(ford, k), 'Verträge'));
    paar('5 C', '1.2', 'Rückständiges Arbeitseinkommen', [1286, 224, 225], art(ford, 'lohn'), 'Ansprüche');
    const steuer = art(ford, 'steuer');
    if (steuer.length) { const t = steuer.map((q) => (q.bez || '') + (steuer.length > 1 && eur(q.wert) ? ` (${eur(q.wert)} EUR)` : '')).filter(Boolean).join('; '), [amt, stNr] = steuerTeile(t); T(226, amt, 'Ergänzungsblatt 5 C, 1.3 Steuererstattungsansprüche'); T(227, stNr.replace('St.-Nr. ', '')); T(228, [...new Set(amt.match(/\b20\d\d\b/g) || [])].join(', ')); T(229, eur(wert(steuer))); }
    paar('5 C', '1.4', 'Sonstige Zahlungsansprüche', [1287, 230, 231], art(ford, 'sonstige').concat(kunden.map((q) => ({ bez: zeile(q.name, q.grund, q.faellig ? 'fällig seit ' + datum(q.faellig) : ''), wert: q.betrag }))), 'Ansprüche');
    paar('5 C', '2.', 'Rechte und Ansprüche aus Erbfällen', [null, 232, 233], art(ford, 'erbe'), 'Ansprüche');
    paar('5 F', '1', 'Immaterielle Vermögensgegenstände', [1295, 273, 274], immateriell, 'Gegenstände');
    paar('5 F', '2', 'Sonstiges Vermögen', [1296, 275, 276], sonst.concat(auf.map((q) => ({ bez: zeile('Auftrag', q.art, q.auftraggeber), wert: q.betrag }))), 'Einträge');
    // ----- 5 D: Grundstuecke, Belastungen, Zwangsversteigerung
    const nr5D = (q) => { const k = grundArt(q), i = land.filter((r) => grundArt(r) === k).indexOf(q); return i < 0 ? '' : `${{ eigentum: '1.1', erbbau: '1.2', recht: '1.3', sonstrecht: '1.4' }[k]}.${i + 1}`; };
    [['eigentum', '1.1', [1288, 235, 236, 237, 238], 'Eigentum an Grundstücken oder Eigentumswohnungen'], ['erbbau', '1.2', [1289, 239, 240, 241, 242], 'Erbbaurechte'], ['recht', '1.3', [1290, 243, 244, 245, 246], 'Grunddienstbarkeiten, Nießbrauch-, Wohnrechte'], ['sonstrecht', '1.4', [null, 247, 248, 249, 250], 'Sonstige im Grundbuch eingetragene Rechte']]
      .forEach(([k, kopf, plaetze, titel]) => c.spalten(`Ergänzungsblatt 5 D, ${kopf} ${titel}`, TF(...plaetze), land.filter((q) => grundArt(q) === k),
        [['Nr.', (q, i) => `${kopf}.${i + 1}`, 'nr'], ['Lage, Nutzungsart', (q) => zeile(q.lage, q.art), 'text'], ['Grundbuch', grundbuch, ''], ['Anteil', (q) => q.anteil, ''], ['Verkehrswert EUR', (q) => eur(q.wert), 'wert']], 'Objekte'));
    c.spalten('Ergänzungsblatt 5 D, 2. Belastungen', TF(1297, 251, 252, 253, 254), last, [['lfd. Nr. zu 1.', (q) => (q.nr ? nr5D(grund[q.nr - 1]) : ''), ''], ['Art der Belastung', (q) => q.art, 'text'], ['Abteilung, lfd. Nr.', abteilung, ''], ['Gläubiger', (q) => q.wer, ''], ['Belastung EUR', (q) => eur(q.betrag), 'wert']], 'Belastungen');
    c.reihen('Ergänzungsblatt 5 D, 3. Zwangsversteigerung, Zwangsverwaltung', land.filter((q) => q.zwang && q.zwang !== 'keine'), [[1239, 83, 84, 255], [1240, 85, 86, 1236], [1241, 87, 88, 1237], [1242, 89, 90, 1238]].map(([n, k1, k2, t]) => ['Textfeld ' + n, 'Kontrollkästchen ' + k1, 'Kontrollkästchen ' + k2, 'Textfeld ' + t]),
      [['lfd. Nr. zu 1.', nr5D, ''], ['Zwangsversteigerung', (q) => ['versteigerung', 'beides'].includes(q.zwang), ''], ['Zwangsverwaltung', (q) => ['verwaltung', 'beides'].includes(q.zwang), ''], ['Gericht, Geschäftszeichen', (q) => q.zwangGericht, 'text']], 'Verfahren');
    // ----- 5 E: Beteiligungen
    const anteilS = (kopf) => [['Nr.', (q, i) => `${kopf}.${i + 1}`, 'nr'], ['Beteiligungsform, Gesellschaft, Register', (q) => [q.form, q.name, q.register].filter((t) => String(t || '').trim()).join('\n'), 'text'], ['Nennbetrag EUR', (q) => eur(q.nenn), ''], ['Kurs-/Verkehrswert EUR', (q) => eur(q.kurs), 'wert'], ['fällige Gewinnansprüche EUR', (q) => eur(q.gewinn), '']];
    [['kapital', '1', [1291, 257, 258, 259, 260], 'Aktien, Beteiligungen an Kapitalgesellschaften'], ['person', '2', [1292, 261, 262, 263, 264], 'Beteiligungen an Personengesellschaften'], ['still', '3', [1293, 265, 266, 267, 268], 'Beteiligungen als stiller Gesellschafter']]
      .forEach(([k, kopf, plaetze, titel]) => c.spalten(`Ergänzungsblatt 5 E, ${kopf}. ${titel}`, TF(...plaetze), bet.filter((q) => beteiligungsArt(q) === k), anteilS(kopf), 'Beteiligungen'));
    c.spalten('Ergänzungsblatt 5 E, 4. Beteiligungen an Genossenschaften', TF(1294, 269, 270, 271), bet.filter((q) => beteiligungsArt(q) === 'geno'), [anteilS('4')[0], anteilS('4')[1], ['Geschäftsguthaben EUR', (q) => eur(q.kurs || q.nenn), 'wert'], anteilS('4')[4]], 'Beteiligungen');

    // ----- 5 G: laufendes Einkommen. Kaestchen: #1 = nein, #2 = ja
    if (lohn > 0 || jahr > 0 || zahl(ar.abzweigung) || stelleDa(a) || Object.keys(L).length || alleNein) {
      const [as, anr] = ar.hausnr ? [ar.strasse, ar.hausnr] : hausnr(ar.strasse);
      T(278, ar.taetigkeit, 'Ergänzungsblatt 5 G: Berufliche Tätigkeit'); T(279, ar.firma, 'Ergänzungsblatt 5 G: Name des Arbeitgebers'); T(280, as); T(281, anr); T(282, ar.plz); T(283, ar.ort); T(284, ar.personalnr);
      if (ek.belegeLohn) K(91);
      const jn = (k, t, betrag) => { if (zahl(betrag)) { K(k, 2); T(t, eur(betrag)); } else if (alleNein) K(k, 1); };
      jn(92, 286, ar.netto); T(285, eur(ar.abzweigung)); jn(93, 288, ar.zulagen); jn(94, 290, ar.zusatz); jn(95, 292, ar.weihnachtsgeld); jn(96, 294, ar.urlaubsgeld); jn(97, 296, ar.nebenjob); if (zahl(ar.tantiemen)) { delete c.w['Kontrollkästchen 97#1']; K(97, 2); T(298, eur(ar.tantiemen)); } jn(98, 300, ar.abfindung);
      const LL = Object.assign({}, L);          // Elterngeld hat keine eigene Zeile: sonstige Leistungen aus oeffentlichen Kassen
      if (LL.elterngeld) { const q = LL.oeffentlich || { stelle: [], betrag: 0, abzweigung: 0 }; LL.oeffentlich = { stelle: q.stelle.concat('Elterngeld' + (LL.elterngeld.stelle.length ? ': ' + LL.elterngeld.stelle.join(', ') : '')), betrag: q.betrag + LL.elterngeld.betrag, abzweigung: q.abzweigung + LL.elterngeld.abzweigung }; }
      // [Kaestchen, Feld fuer die auszahlende Stelle, Kaestchen „Bescheid beigefuegt“, Feld fuer den Betrag]
      const G5 = { rente: [99, 3011, 100, 302], versorgung: [101, 3012, 102, 304], betriebsrente: [103, 3013, 104, 306], fortlaufend: [105, 3014, 106, 308], privatrente: [107, 3015, 108, 310], unterhalt: [109, 311, 0, 313], alg1: [110, 314, 111, 316], alg2: [112, 317, 113, 319],
        krankengeld: [114, 320, 115, 322], sozialhilfe: [116, 323, 117, 325], wohngeld: [118, 326, 119, 328], kindergeld: [120, 329, 121, 331], bu: [122, 332, 123, 334], hinterbliebene: [124, 335, 125, 337], oeffentlich: [126, 338, 127, 340] };
      Object.keys(G5).forEach((k) => {
        const [k1, ts, kb, tb] = G5[k], q = LL[k];
        if (q) { K(k1, 2); T(ts, q.stelle.join('\n'), `Ergänzungsblatt 5 G: ${label(LEISTUNGEN, k)}, auszahlende Stelle`); T(tb, eur(q.betrag || '')); T(tb - 1, eur(q.abzweigung || '')); if (kb && ek.belegeLeistungen) K(kb); } else if (alleNein) K(k1, 1);
      });
      const laufend = (kasten, liste, plaetze, titel, text) => {
        if (liste.length) K(kasten, 2); else if (alleNein) K(kasten, 1);
        c.reihen('Ergänzungsblatt 5 G: ' + titel, liste, plaetze.map(([t, k, b]) => ['Textfeld ' + t, `Kontrollkästchen ${k}#1`, 'Textfeld ' + b, 'Textfeld ' + (b - 1)]), [['Bezeichnung', text, 'text'], ['monatlich', () => true, ''], ['EUR', (q) => eur(q.betrag), 'wert'], ['davon gepfändet oder abgetreten EUR', (q) => eur(q.abzweigung), '']], 'Einkünfte');
      };
      const einzeln = (...arten) => (ek.leistungen || []).filter((l) => arten.includes(l.art));
      laufend(128, einzeln('miete'), [[341, 129, 343], [1263, 130, 1265], [1266, 131, 1268]], 'Vermietung und Verpachtung', (q) => q.stelle);
      laufend(132, einzeln('zinsen', 'selbst'), [[344, 133, 346], [1243, 134, 1245], [1246, 135, 1248], [1249, 136, 1251], [1252, 137, 1254]], 'Zinsen, sonstige laufende Einkünfte', (q) => zeile(q.art === 'selbst' ? 'Selbständige Tätigkeit' : '', q.stelle) || 'Zinsen');
    }

    // ----- 5 H: Sicherungsrechte Dritter und Zwangsvollstreckung
    const sich = sicherungen(a), mitArt = (...arten) => sich.filter((s) => arten.includes(s.arten[0])), sichS = (kopf) => [['Nr.', (s, i) => `${kopf}.${i + 1}`, 'nr'], ['Gegenstand', (s) => s.was, 'text'], ['Datum', (s) => s.tag, ''], ['Name und Anschrift des Gläubigers', (s) => s.wer, ''], ['Restschuld EUR', (s) => eur(s.betrag), 'wert']];
    c.spalten('Ergänzungsblatt 5 H, 1. Eigentumsvorbehalte, Sicherungsübereignungen', TF(1298, 348, 349, 350, 351), mitArt('vorbehalt', 'uebereignung'), sichS('1'), 'Sicherheiten');
    c.reihen('Ergänzungsblatt 5 H, 2. Sicherungsabtretungen', mitArt('abtretung'), [[null, 352, 138, 353, 354, 355], [1299, 1255, 139, 1256, 1257, 1258], [1300, 1259, 140, 1260, 1261, 1262]].map(([n, t, k, d, wer, b]) => [n === null ? null : 'Textfeld ' + n, 'Textfeld ' + t, 'Textfeld ' + d, 'Textfeld ' + wer, 'Textfeld ' + b, 'Kontrollkästchen ' + k, `Kontrollkästchen ${k}a`]),
      [...sichS('2'), ['offengelegt', (s) => !!s.g.sichOffen, ''], ['pfändbarer Teil wird abgeführt', (s) => !!s.g.sichAbgefuehrt, '']], 'Abtretungen');
    c.spalten('Ergänzungsblatt 5 H, 3. Freiwillige Verpfändungen', TF(1301, 356, 357, 358, 359), mitArt('verpfaendung'), sichS('3'), 'Verpfändungen');
    c.spalten('Ergänzungsblatt 5 H, 4. Zwangsvollstreckungen und Pfändungen', TF(1302, 360, 361, 362, 363), massnahmen(sich), sichS('4'), 'Maßnahmen');
    weitereSicherheiten(c, 'Ergänzungsblatt 5 H', mitArt('sonstige').concat(mitArt('grundpfand').filter((s) => (!land.length || s.an === 'dritte') && !istZwangshypothek(s))));          // Grundpfandrechte stehen in 5 D

    // ----- 5 J: Unterhalt, Wohnkosten, weitere Verpflichtungen
    c.reihen('Ergänzungsblatt 5 J, 1. Unterhaltsberechtigte Personen', uh, [0, 1, 2, 3, 4].map((i) => [`Textfeld ${365 + 4 * i}`, `Textfeld ${366 + 4 * i}`, `Kontrollkästchen ${141 + 2 * i}#1`, `Kontrollkästchen ${141 + 2 * i}#2`, `Textfeld ${367 + 4 * i}`, `Kontrollkästchen ${142 + 2 * i}#1`, `Kontrollkästchen ${142 + 2 * i}#2`, `Textfeld ${368 + 4 * i}`, `Kontrollkästchen ${142 + 2 * i}#3`]),
      [['Name, Geburtsdatum, Anschrift', (u) => [u.name, u.geb ? 'geb. ' + datum(u.geb) : '', u.anschrift].filter(Boolean).join('\n'), 'text'], ['Verhältnis', (u) => u.verhaeltnis, ''], ['Naturalunterhalt', (u) => u.art === 'natural', ''], ['Barunterhalt', (u) => u.art === 'bar', ''], ['monatlich EUR', (u) => (u.art === 'bar' ? eur(u.betrag) : ''), ''],
        ['keine Einnahmen', (u) => u.einnahmen === 'nein', ''], ['eigene Einnahmen', (u) => u.einnahmen === 'ja', ''], ['Einnahmen EUR', (u) => (u.einnahmen === 'ja' ? eur(u.einnahmenBetrag) : ''), ''], ['nicht bekannt', (u) => u.einnahmen === 'unbekannt', '']], 'Personen');
    T(385, wo.qm); T(386, eur(kaltmiete(a) || wo.kalt)); T(387, eur((zahl(wo.heizung) || 0) + (zahl(wo.neben) || 0) || '')); T(388, eur(wohnkosten(a) || '')); T(389, eur(wo.selbst)); T(390, eur(wo.mitbewohner));
    c.spalten('Ergänzungsblatt 5 J, 3. Weitere regelmäßige Zahlungsverpflichtungen', TF(391, 392, 393), verpfl.concat(hausHinweis(a)), [['Art der Verpflichtung', (q) => q.art + (zahl(q.rest) ? ` (Restschuld ${eur(q.rest)} EUR)` : ''), 'text'], ['monatlich EUR', (q) => eur(q.betrag), 'wert'], ['Mitverpflichtete zahlen EUR', (q) => eur(q.mit), '']], 'Verpflichtungen');

    // ----- 5 K: Schenkungen und Veraeusserungen
    if (sch.length) { K(151); c.spalten('Ergänzungsblatt 5 K, 1. Schenkungen', TF(1303, 395, 396, 397, 398), sch, [['Nr.', (q, i) => `1.${i + 1}`, 'nr'], ['Empfänger', (q) => q.empfaenger, 'text'], ['Datum', (q) => datum(q.datum), ''], ['Gegenstand', (q) => q.gegenstand, ''], ['Wert EUR', (q) => eur(q.wert), 'wert']], 'Schenkungen'); }
    if (ver.length) {
      K(152);
      [['ehegatte', 153, 4010, 399], ['lebensgefaehrte', 154, 4011, 402], ['kinder', 155, 4012, 405], ['eltern', 156, 4013, 408], ['ehegatteDer', 157, 4014, 411], ['gesellschaft', 158, 4015, 414], ['sonstige', 159, 417, 418]].forEach(([k, kasten, tn, n], i) => {
        const l = ver.filter((q) => (q.person || 'sonstige') === k), namen = [...new Set(l.map((q) => String(q.name || '').trim()).filter(Boolean))];
        if (!l.length) return;
        K(kasten); T(tn, namen.join('\n'), `Ergänzungsblatt 5 K, 2.${i + 1} ${label(NAHESTEHEND, k)}: Name`);
        c.spalten(`Ergänzungsblatt 5 K, 2.${i + 1} Veräußerungen: ${label(NAHESTEHEND, k)}`, TF(n, n + 1, n + 2), l, [['Datum', (q) => datum(q.datum), ''], ['Gegenstand', (q) => zeile(q.gegenstand, namen.length > 1 && q.name ? 'an ' + q.name : ''), 'text'], ['Wert EUR', (q) => eur(q.wert), 'wert']], 'Veräußerungen');
      });
    }

    // ----- Anlage 6: Glaeubiger- und Forderungsverzeichnis; Anlage 7: Schuldenbereinigungsplan (weitere Glaeubiger: siehe mehrSeiten)
    anlage6(c, fm, [23, 24], gl.slice(0, VINSO_PLATZ.anlage6), 0, !planArt);          // mit Plan steht das Geschäftszeichen in Anlage 7
    T(635, name); T(636, p.strasse); T(637, plzOrt(p)); if (vertreten) T(638, zeile(kz.berater, kz.name), 'Anlage 7: Verfahrensbevollmächtigte');
    T(1231, tag); T(1232, planRegelungen(a), 'Anlage 7 B: Ergänzende Regelungen');
    if (String((a.plan || {}).erlaeuterung || '').trim()) { T(1234, tag); T(1235, a.plan.erlaeuterung, 'Anlage 7 C: Erläuterungen'); }
    if (planArt) {
      T(642, tag); anlage7(c, fm, [25, 26], gl.slice(0, VINSO_PLATZ.anlage7), 0, glGesamt(a));
      const seiten = planArt === 'null' ? [29, 30] : [27, 28];
      if (planArt === 'null') {
        T(1003, tag); T(1004, planAngebot(pr)); T(1005, cent(pr.summe)); T(1006, eur(pr.pf) || '0,00'); T(1305, String(pr.laufzeit)); K(361, 1); T(1007, tagImMonat(pr.beginn)); T(1009, datum(pr.beginn)); K(362);
      } else {
        T(749, tag); T(750, planAngebot(pr)); T(751, cent(pr.summe)); T(752, cent(pr.gesamt)); T(753, pz(pr.quote)); T(759, datum(pr.beginn));
        if (planArt === 'raten') { T(754, eur(pr.rate)); T(1304, String(pr.laufzeit)); K(336, 1); T(755, tagImMonat(pr.beginn)); } else { T(1304, '1'); K(336, 2); }
      }
      anlage7a(c, fm, seiten, pr, pr.zeilen.slice(0, VINSO_PLATZ.anlage7a), 0);
    }
    return c.w;
  }
  // Wie viele Glaeubiger der amtliche Vordruck fasst (Anlage 6 / Anlage 7 / Anlage 7 A); darueber wird die Folgeseite wiederholt
  const VINSO_PLATZ = { anlage6: 26, anlage7: 9, anlage7a: 22 };

  // ============================================================
  // Vollstaendige Glaeubigerliste als eigene Tabelle
  // ============================================================
  function glaeubigerliste(a, e) {
    const gl = glListe(a);
    const kz = (e && e.kanzlei) || {};
    return {
      titel: 'Gläubiger- und Forderungsverzeichnis',
      unter: [a.verfahren === 'kapital' && a.firma && a.firma.name ? zeile(a.firma.name, a.firma.strasse, plzOrt(a.firma))
        : zeile(voll(a.person), a.person.geburtsdatum ? 'geb. ' + datum(a.person.geburtsdatum) : '', a.person.strasse, plzOrt(a.person)),
        zeile(a.az ? 'Aktenzeichen ' + a.az : '', 'Stand ' + datum(a.antrag.datum || heuteIso()))],
      kopf: ['Nr.', 'Gläubiger, Anschrift', 'Aktenzeichen des Gläubigers', 'Forderungsgrund', 'Hauptforderung EUR', 'Zinsen EUR', 'Kosten EUR', 'Gesamt EUR', 'Titel', 'Sicherheit'],
      breiten: [3, 17, 10, 13, 9, 9, 7, 9, 4, 12],
      rechts: [4, 5, 6, 7],
      zeilen: gl.map((g, i) => [i + 1, glAnschrift(g, true), g.az || '', g.grund || '', eur(g.haupt), eur(g.zinsen) + (zahl(g.zinsen) && g.zinsenBis ? '\nbis ' + datum(g.zinsenBis) : ''), eur(g.kosten), eur(glSumme(g)), g.tituliert ? 'ja' : '', g.sicherheit || (g.sichArt ? label(SICHERHEITEN, g.sichArt) : '')]),
      summe: ['', `Summe (${gl.length} Gläubiger)`, '', '', eur(summe(gl, (g) => g.haupt)), eur(summe(gl, (g) => g.zinsen)), eur(summe(gl, (g) => g.kosten)), eur(glGesamt(a)), '', ''],
      fuss: zeile(kz.name, kz.strasse, kz.plzOrt),
    };
  }

  // Seitenbezeichnungen fuer die Formularansicht
  const SEITEN = {
    antrag: ['Antrag (1)', 'Antrag (2)', 'Fragebogen 1: Person', 'Fragebogen 2: Insolvenz', 'Fragebogen 3: Geschäftsbetrieb', 'Fragebogen 4: Anlagen, Versicherung',
      'Anlage 1 A: Gläubigerverzeichnis', 'Anlage 1 B: qualifiziertes Verzeichnis (1)', 'Anlage 1 B (2)', 'Anlage 1 B (3)', 'Anlage 2: Geschäftliche Angaben (1)', 'Anlage 2 (2)', 'Anlage 3: Abtretungserklärung',
      'Anlage 4: Vermögensübersicht (1)', 'Anlage 4 (2)', '4 A: Betriebliches Vermögen', '4 B: Grundstücke', '4 C: Beteiligungen', '4 D: Unterhalt, Wohnkosten, Verpflichtungen', '4 E: Schenkungen, Veräußerungen',
      '4 F: Einkommen (1)', '4 F: Einkommen (2)', '4 F: Einkommen (3)', '4 F: Einkommen (4)', '4 F: Einkommen (5)', '4 G: Hausrat, Fahrzeuge', '4 H: Sicherungsrechte (1)', '4 H: Sicherungsrechte (2)',
      '4 I: Forderungen, Versicherungen (1)', '4 I: Forderungen, Erbfälle (2)', 'Anlage 5: Außenstände', 'Anlage 6: Aufträge'],
    antragJp: ['Antrag', 'Fragebogen 1: Gesellschaft', 'Fragebogen 2: Insolvenz, Gründung', 'Fragebogen 3: Geschäftsbetrieb', 'Fragebogen 3–5: Räume, Verzeichnis, Anlagen',
      'Fragebogen 6: Versicherung', 'Anlage 1A: Gläubigerverzeichnis', 'Anlage 1B: qualifiziertes Verzeichnis (1)', 'Anlage 1B (2)', 'Anlage 1B (3)', 'Anlage 1B (4)',
      'Anlage 2: Betriebliche Angaben (1)', 'Anlage 2 (2)', 'Anlage 3: Vermögensübersicht', 'Anlage 4: Vermögensverzeichnis', '4 A: Konten, Wertpapiere',
      '4 B: Betriebliches Vermögen, Fahrzeuge', '4 C: Forderungen', '4 D: Grundstücke', '4 E: Beteiligungen', '4 F: Immaterielles, Sonstiges', '4 G: Sicherungsrechte',
      '4 H: Verpflichtungen', '4 I: Schenkungen, Veräußerungen', 'Anlage 5: Außenstände', 'Anlage 6: Auftragsbestand'],
    rsb: ['Antrag', 'Erklärungen'],
    vks: ['Antrag', 'Zusatzerklärung Verheiratete'],
    erklaerung: ['A–D: Person, Unterhalt', 'E: Einnahmen', 'F–G: Abzüge, Vermögen', 'H–K: Wohnen, Verpflichtungen'],
    vinso: ['Hauptblatt (1)', 'Hauptblatt (2)', 'Anlage 1: Personalbogen', 'Anlage 2: Bescheinigung der geeigneten Stelle', 'Anlage 2 A: Gründe für das Scheitern',
      'Anlage 3: Abtretungserklärung', 'Anlage 4: Vermögensübersicht (1)', 'Anlage 4 (2)', 'Anlage 5: Vermögensverzeichnis', '5 A: Konten, Wertpapiere', '5 B: Hausrat, Fahrzeuge',
      '5 C: Forderungen, Erbfälle', '5 D: Grundstücke', '5 E: Beteiligungen', '5 F: Sonstiges Vermögen', '5 G: Einkommen (1)', '5 G: Einkommen (2)', '5 G: Einkommen (3)',
      '5 H: Sicherungsrechte', '5 J: Verpflichtungen', '5 K: Schenkungen (1)', '5 K: Schenkungen (2)', 'Anlage 6: Gläubigerverzeichnis (1)', 'Anlage 6 (2)',
      'Anlage 7: Plan, Allgemeiner Teil (1)', 'Anlage 7 (2)', 'Anlage 7 A: feste Raten (1)', 'Anlage 7 A: feste Raten (2)', 'Anlage 7 A: flexible Raten (1)',
      'Anlage 7 A: flexible Raten (2)', 'Anlage 7 B: Ergänzende Regelungen', 'Anlage 7 C: Erläuterungen'],
  };

  // ============================================================
  // Blaetter der Vordrucke: Beigefuegt (und angekreuzt) wird nur, was gebraucht wird. Die amtlichen Vordrucke sehen das so vor
  // („Ich versichere, dass ich in den nicht beigefügten Ergänzungsblättern keine Angaben zu machen habe“).
  // immer: gehoert stets dazu; wenn: Bedingung aus der Akte; sonst zaehlt, ob auf dem Blatt etwas steht (aus der Akte oder von Hand).
  // kann: Folgeseiten, die nur mitgehen, wenn dort etwas steht (die Blaetter der Regelinsolvenz sind durchgezaehlt - „1/2“ - und bleiben vollstaendig).
  // kasten: Kaestchen, die das Blatt ankuendigen; teile: Das Blatt sammelt diese Ergaenzungsblaetter; teileKasten: Kaestchen, wenn eines davon beiliegt.
  // ============================================================
  const RN = (...n) => n.map((k) => REGEL_FELDER.namen[k - 1]), KJ = (...n) => n.map((k) => 'Kontrollkästchen' + k), KV = (...n) => n.map((k) => 'Kontrollkästchen ' + k);
  const ergaenzung = (liste, kasten) => liste.map(([id, titel, seiten, k]) => ({ id, titel: `Ergänzungsblatt ${id} (${titel})`, seiten, kasten: kasten(k), ergaenzung: true }));
  const BLAETTER = {
    antrag: [{ id: 'antrag', titel: 'Antrag', seiten: [1, 2], immer: true }, { id: 'frage', titel: 'Fragebogen', seiten: [3, 4, 5, 6], immer: true },
      { id: '1 A', titel: 'Anlage 1 A (Gläubigerverzeichnis)', seiten: [7], kasten: RN(117), wenn: (a) => a.antrag.verzeichnis !== '1B' }, { id: '1 B', titel: 'Anlage 1 B (qualifiziertes Gläubigerverzeichnis)', seiten: [8, 9, 10], kasten: RN(118), wenn: (a) => a.antrag.verzeichnis === '1B' },
      { id: '2', titel: 'Anlage 2 (Allgemeine geschäftliche Angaben)', seiten: [11, 12], kasten: RN(119) }, { id: '3', titel: 'Anlage 3 (Abtretungserklärung nach § 287 Abs. 2 InsO)', seiten: [13], kasten: RN(120), wenn: (a) => a.antrag.rsb && a.antrag.abtretung },
      { id: '4', titel: 'Anlage 4 (Vermögensübersicht)', seiten: [14, 15], kasten: RN(121), immer: true },
      ...ergaenzung([['4 A', 'Betriebliches Vermögen', [16], 122], ['4 B', 'Grundstücke', [17], 123], ['4 C', 'Beteiligungen', [18], 124], ['4 D', 'Unterhalt, Wohnkosten, Verpflichtungen', [19], 125], ['4 E', 'Schenkungen, Veräußerungen', [20], 126],
        ['4 F', 'Laufendes Einkommen', [21, 22, 23, 24, 25], 127], ['4 G', 'Hausrat, Wertgegenstände, Fahrzeuge', [26], 128], ['4 H', 'Sicherungsrechte Dritter', [27, 28], 129], ['4 I', 'Forderungen, Versicherungen, Erbfälle', [29, 30], 130]], (k) => RN(k)),
      { id: '5', titel: 'Anlage 5 (Außenstände)', seiten: [31], kasten: RN(131) }, { id: '6', titel: 'Anlage 6 (Auftragsbestand)', seiten: [32], kasten: RN(132) }],
    antragJp: [{ id: 'antrag', titel: 'Antrag', seiten: [1], immer: true }, { id: 'frage', titel: 'Fragebogen', seiten: [2, 3, 4, 5, 6], immer: true },
      { id: '1 A', titel: 'Anlage 1A (Gläubigerverzeichnis)', seiten: [7], kasten: KJ(42, 44), wenn: (a) => a.antrag.verzeichnis !== '1B' }, { id: '1 B', titel: 'Anlage 1B (qualifiziertes Gläubigerverzeichnis)', seiten: [8, 9, 10, 11], kasten: KJ(43, 45), wenn: (a) => a.antrag.verzeichnis === '1B' },
      { id: '2', titel: 'Anlage 2 (Ergänzende betriebliche Angaben)', seiten: [12, 13], kasten: KJ(46), immer: true }, { id: '3', titel: 'Anlage 3 (Vermögensübersicht)', seiten: [14], kasten: KJ(47), immer: true },
      { id: '4', titel: 'Anlage 4 (Vermögensverzeichnis)', seiten: [15], kasten: KJ(48), teile: ['4 A', '4 B', '4 C', '4 D', '4 E', '4 F', '4 G', '4 H', '4 I'], teileKasten: KJ(111) },
      ...ergaenzung([['4 A', 'Konten, Wertpapiere', [16], 133], ['4 B', 'Betriebliches Vermögen, Fahrzeuge', [17], 134], ['4 C', 'Forderungen, Versicherungen', [18], 135], ['4 D', 'Grundstücke', [19], 136], ['4 E', 'Beteiligungen', [20], 137],
        ['4 F', 'Immaterielles, sonstiges Vermögen', [21], 138], ['4 G', 'Sicherungsrechte Dritter', [22], 140], ['4 H', 'Verpflichtungen', [23], 141], ['4 I', 'Schenkungen, Veräußerungen', [24], 142]], (k) => KJ(k)),
      { id: '5', titel: 'Anlage 5 (Außenstände)', seiten: [25], kasten: KJ(49) }, { id: '6', titel: 'Anlage 6 (Auftragsbestand)', seiten: [26], kasten: KJ(50) }],
    vks: [{ id: 'antrag', titel: 'Antrag', seiten: [1], immer: true }, { id: 'zusatz', titel: 'Zusatzerklärung für Verheiratete', seiten: [2] }],
    vinso: [{ id: 'haupt', titel: 'Hauptblatt', seiten: [1, 2], immer: true }, { id: '1', titel: 'Anlage 1 (Personalbogen)', seiten: [3], immer: true }, { id: '2', titel: 'Anlage 2 (Bescheinigung über das Scheitern)', seiten: [4], immer: true },
      { id: '2 A', titel: 'Anlage 2 A (Gründe für das Scheitern)', seiten: [5], immer: true }, { id: '3', titel: 'Anlage 3 (Abtretungserklärung nach § 287 Abs. 2 InsO)', seiten: [6], kasten: KV(15), wenn: (a) => !!a.antrag.rsb && a.antrag.abtretung !== false },
      { id: '4', titel: 'Anlage 4 (Vermögensübersicht)', seiten: [7, 8], immer: true, teile: ['5 A', '5 B', '5 C', '5 D', '5 E', '5 F', '5 G', '5 H', '5 J', '5 K'], teileKasten: KV(39) },
      { id: '5', titel: 'Anlage 5 (Vermögensverzeichnis)', seiten: [9], immer: true, teile: ['5 A', '5 B', '5 C', '5 D', '5 E', '5 F', '5 G', '5 H', '5 J', '5 K'], teileKasten: KV(71) },
      ...ergaenzung([['5 A', 'Konten, Wertpapiere, Darlehen', [10], 72], ['5 B', 'Hausrat, Wertgegenstände, Fahrzeuge', [11], 73], ['5 C', 'Forderungen, Versicherungen, Erbfälle', [12], 74], ['5 D', 'Grundstücke', [13], 75], ['5 E', 'Beteiligungen', [14], 76],
        ['5 F', 'Immaterielles, sonstiges Vermögen', [15], 77], ['5 G', 'Laufendes Einkommen', [16, 17, 18], 78], ['5 H', 'Sicherungsrechte Dritter', [19], 79], ['5 J', 'Regelmäßige Verpflichtungen', [20], 80], ['5 K', 'Schenkungen, Veräußerungen', [21, 22], 81]], (k) => KV(k)),
      { id: '6', titel: 'Anlage 6 (Gläubiger- und Forderungsverzeichnis)', seiten: [23, 24], immer: true }, { id: '7', titel: 'Anlage 7 (Schuldenbereinigungsplan, Allgemeiner Teil)', seiten: [25, 26], kann: [26], immer: true },
      { id: '7 A fest', titel: 'Anlage 7 A (Plan mit festen Raten oder Einmalzahlung)', seiten: [27, 28], kann: [28], kasten: KV(16, 332), wenn: (a, x) => !!x.plan && x.plan.zeilen.length > 0 && x.plan.art !== 'null' },
      { id: '7 A flexibel', titel: 'Anlage 7 A (Plan mit flexiblen Raten)', seiten: [29, 30], kann: [30], kasten: KV(17, 333), wenn: (a, x) => !!x.plan && x.plan.zeilen.length > 0 && x.plan.art === 'null' },
      { id: '7 B', titel: 'Anlage 7 B (Ergänzende Regelungen)', seiten: [31], immer: true }, { id: '7 C', titel: 'Anlage 7 C (Erläuterungen zum Plan)', seiten: [32], kasten: KV(19, 335) }],
  };
  // Name, Ort und Datum im Kopf oder Fuss: machen ein Blatt nicht zu einem benutzten
  const KOPF = {
    antrag: new Set(RN(197, 381, 424, 28, 136, 198, 382, 425)), antragJp: new Set(['Ort, Datum', 'Ort, Datm', 'der/des', 'vom', 'Unterschrift']), vks: new Set(['ort_datum2']),
    vinso: new Set([...VINSO_KOPF, ...VINSO_TAG].map((n) => 'Textfeld ' + n)),
  };
  // -> { kreuze: { Kaestchen: true }, ohne: [Seiten, die wegbleiben], blaetter: [{ id, titel, seiten, benutzt }] }
  function blattwahl(fid, fm, a, auto, man, x) {
    const liste = BLAETTER[fid], r = { kreuze: {}, ohne: [], blaetter: [] }, m = man || {};
    if (!liste || !fm || !fm.felder) return r;
    const da = {}, steht = (v) => v === true || (typeof v === 'string' && v.trim() !== ''), kopf = KOPF[fid] || new Set(), kaesten = new Set(liste.flatMap((b) => [...(b.kasten || []), ...(b.teileKasten || [])]));
    const beschrieben = new Set(fm.felder.filter((f) => !kopf.has(f.n) && !kaesten.has(f.n) && steht(f.n in m ? m[f.n] : auto[f.n])).map((f) => f.p));
    const vonHand = (b) => (b.kasten || []).find((k) => k in m);          // Kaestchen von Hand gesetzt oder entfernt: das gilt
    const gebraucht = (b) => (vonHand(b) ? steht(m[vonHand(b)]) : !!(b.immer || (b.wenn && b.wenn(a, x || {})) || b.seiten.some((s) => beschrieben.has(s)) || (b.teile || []).some((id) => da[id])));
    liste.filter((b) => !b.teile).concat(liste.filter((b) => b.teile)).forEach((b) => { da[b.id] = gebraucht(b); });
    liste.forEach((b) => {
      if (da[b.id]) { (b.kasten || []).forEach((k) => { r.kreuze[k] = true; }); r.ohne.push(...(b.kann || []).filter((s) => !beschrieben.has(s))); } else r.ohne.push(...b.seiten);
      if ((b.teile || []).some((id) => da[id])) (b.teileKasten || []).forEach((k) => { r.kreuze[k] = true; });
      r.blaetter.push({ id: b.id, titel: b.titel, seiten: b.seiten, benutzt: da[b.id], ergaenzung: !!b.ergaenzung });
    });
    return r;
  }

  // ============================================================
  // Texte, die auch in kleiner Schrift nicht in ihr Feld passen: im Vordruck gekuerzt mit Hinweis, vollstaendig auf dem Zusatzblatt.
  // Eintraege mit dem Titel „-“ sind Kurzbezeichnungen, sie werden nur gekuerzt (die volle Angabe steht an anderer Stelle des Vordrucks).
  // ============================================================
  function einpassen(fid, fm, w, x) {
    const kurz = Object.assign({}, w), ersatz = x.ersatz || {}, zeichen = [];
    if (!fm || !fm.felder) return kurz;
    const kopf = KOPF[fid] || new Set(), seiten = SEITEN[fid] || [];
    fm.felder.forEach((f) => {
      const t = w[f.n];
      if (f.t !== 'T' || typeof t !== 'string' || t.length < 20 || kopf.has(f.n) || kurz[f.n] !== t) return;
      const fs = f.fs || 10, titel = x.titel[f.n], groesse = (s) => schriftFuer(s, f, fm.overlay), e = ersatz[f.n] && ersatz[f.n].t === t ? ersatz[f.n] : null;
      if (groesse(t) >= Math.min(e ? 7 : 6, fs - 1)) return;
      if (e && groesse(e.k) >= Math.min(6, fs - 1)) { kurz[f.n] = e.k; if (e.az[0]) zeichen.push(e.az); return; }          // ohne Aktenzeichen passt es
      const ganz = e ? e.k : t, ende = titel === '-' ? ' …' : ' … siehe Zusatzblatt', worte = ganz.split(/(?<=\s)/), passt = (s) => groesse(s) >= Math.min(LESBAR, fs), rumpf = (n) => worte.slice(0, n).join('').replace(/[\s,;:–-]+$/, '');
      let von = 0, bis = worte.length;
      while (von < bis) { const n = (von + bis + 1) >> 1; if (passt(rumpf(n) + ende)) von = n; else bis = n - 1; }
      kurz[f.n] = von ? rumpf(von) + ende : (titel === '-' ? ganz.slice(0, Math.max(8, Math.floor(ganz.length / 2))) + '…' : 'siehe Zusatzblatt');
      if (titel === '-') return;
      // mehrere Zeilen derselben Tabelle stehen unter einer Überschrift
      const kopfzeile = titel || [seiten[f.p - 1], f.l].filter(Boolean).join(' – '), m = /^(.*) \(Zeile (\d+)\)$/.exec(kopfzeile), da = m && x.zusatz.find((q) => q.titel === m[1] && typeof q.text === 'string');
      if (da) da.text += `\nZeile ${m[2]}: ${t}`; else x.zusatz.push(m ? { titel: m[1], text: `Zeile ${m[2]}: ${t}` } : { titel: kopfzeile, text: t });
    });
    if (zeichen.length) {          // je Gläubiger eine Zeile, auch wenn er in mehreren Tabellen steht
      const titel = 'Aktenzeichen der Gläubiger (zum Gläubigerverzeichnis)', da = x.zusatz.find((q) => q.titel === titel), zeilen = [...new Map(((da && da.zeilen) || []).concat(zeichen).map((q) => [q[0], q])).values()].sort((q, r) => q[0] - r[0]);
      if (da) da.zeilen = zeilen; else x.zusatz.push({ titel, kopf: ['Nr.', 'Gläubiger', 'Aktenzeichen'], rechts: [], zeilen, summe: null });
    }
    return kurz;
  }
  // Das Zusatzblatt wird auf dem Hauptblatt genannt: unter „Sonstige“ Anlagen oder „weiter werden folgende Unterlagen überreicht“.
  // Was dort von Hand geändert wurde, bleibt stehen.
  function nenneZusatzblatt(fid, kurz, x, man) {
    const ziel = { vinso: ['Kontrollkästchen 20', 'Textfeld 20', 'Textfeld 1269'], antrag: RN(22, 23), antragJp: ['Kontrollkästchen3', '5'] }[fid], m = man || {};
    if (!ziel || !x.zusatz.length) return;
    const [kasten, ...texte] = ziel;
    if (kasten in m || texte.some((k) => k in m) || texte.some((k) => /zusatzblatt/i.test(kurz[k] || ''))) return;
    const k = texte.find((n) => !kurz[n]) || texte[texte.length - 1];
    kurz[kasten] = true; kurz[k] = zeile(kurz[k], 'Zusatzblatt');
  }

  // ============================================================
  // Mehr Glaeubiger, als der Vordruck Zeilen hat: Die betreffende Seite wird wiederholt (server.py, _mehr_seiten)
  // anker: ein Feld der Seite, die wiederholt wird; seiten: je Wiederholung die Werte
  // ============================================================
  function mehrSeiten(a, e, fid, fm, x) {
    const gl = glListe(a), r = [], folge = (anker, ab, je, liste, bau, nummern) => {
      const seiten = [];
      for (let k = ab; k < liste.length; k += je) { const y = Object.assign({}, x, { fm, titel: {}, schrift: {}, ersatz: {} }), c = zuordner(y, nummern); bau(c, liste.slice(k, k + je), k); seiten.push(einpassen(fid, fm, c.w, y)); }
      if (seiten.length) r.push({ anker, seiten });
    };
    if (fid === 'antrag' && a.antrag.verzeichnis !== '1B') folge(REGEL_FELDER.namen[136], N1A, N1A, gl, (c, block, k) => { anlage1A(c.feld, block, k); c.feld(197, ortDatum(a)); }, REGEL_FELDER);
    if (fid === 'antragJp' && a.antrag.verzeichnis !== '1B') folge('42', N1A_JP, N1A_JP, gl, (c, block, k) => { anlage1AJp(c.feld, gl, k); jpKopf(a, c.feld); });
    if (fid === 'vinso') {
      folge('Textfeld 535', VINSO_PLATZ.anlage6, 12, gl, (c, block, k) => { anlage6(c, fm, [24], block, k, !(x.plan && x.plan.zeilen.length)); c.feld('Textfeld 633', ortDatum(a)); });
      if (x.plan && x.plan.zeilen.length) {
        folge('Textfeld 676', VINSO_PLATZ.anlage7, 6, gl, (c, block, k) => anlage7(c, fm, [26], block, k, glGesamt(a)));
        folge(x.plan.art === 'null' ? 'Textfeld 1060' : 'Textfeld 815', VINSO_PLATZ.anlage7a, 17, x.plan.zeilen, (c, block, k) => anlage7a(c, fm, [x.plan.art === 'null' ? 30 : 28], x.plan, block, k));
      }
    }
    return r;
  }

  // ============================================================
  // Akten aus der Zeit vor den Vordrucken 11/2026: Handeintraege in den Formularen auf die neuen Felder uebertragen.
  // Was sich nicht eindeutig zuordnen laesst, bleibt in overridesAlt erhalten und wird im Reiter Formulare angezeigt.
  // ============================================================
  const FASSUNG = 2;
  const ALT_REGEL = { 1: 'Z1 Gericht', 2: 1, 3: 2, 4: 3, 5: 4, 6: 23, 7: 24, 8: 24, 10: 31, 11: 32, 13: 33, 14: 36, 16: 36, 15: 37, 17: 38, 18: 39, 19: 49, 20: 42, 21: 43, 22: 48, 23: 50, 24: 60, 25: 53, 26: 55, 27: 57, 28: 58, 29: 62, 30: 69,
    'Z3 Bereich': 70, 'Z3 Anwalt': 71, 'Z3 Anwalt2': 71, 'Z3 Steuerberater': 72, 'Z3 Steuerberater2': 72, 31: 73, 32: 74, 33: 81, 34: 90, 35: 92, 41: 63, 42: 103, 43: 104, 'Ort, Datum': [27, 135, 197, 381, 424] };
  const ALT_HAKEN1 = { 1: 6, 2: 7, 3: 21, 4: 21, 5: 22, 6: 25 };          // „Kontrollkästchhen“: so geschrieben im alten Vordruck
  const ALT_HAKEN2 = { 7: 40, 8: 41, 9: 46, 10: 44, 11: 45, 12: 47, 13: 52, 14: 51, 15: 54, 16: 56, 17: 59, 18: 67, 19: 67, 20: 68, 26: 76, 27: 77, 28: 78, 29: 79, 30: 88, 31: 89, 32: 93, 36: 94, 37: 96, 38: 97, 39: 99, 40: 83, 41: 85, 42: 64, 43: 65, 44: 101, 45: 102,
    54: 117, 56: 117, 55: 118, 57: 118, 58: 119, 59: 120, 60: 133, 61: 134 };
  const ALT_JP = { 'Kontrollkästchen1': 'Kontrollkästchen2', 'Kontrollkästchen2': 'Kontrollkästchen2a', 7: 'Text7', 8: 'Text8', 9: 'Text9', 28: '27a', 29: '28', 30: '29', 31: '30', 32: '31', 33: '32', 34: null };
  const ALT_RSB = { Text1: 1, Text2: 2, Text3: 3, Text4: 4, Text5: 5, Text6: 6, Text7: 7, Text8: 8, Text9: 9, Text10: 12, Text11: 14, Text12: 16, Text13: 23,
    'Kontrollkästchen1': 10, 'Kontrollkästchen2': 11, 'Kontrollkästchen3': 13, 'Kontrollkästchen4': 15, 'Kontrollkästchen5': 17, 'Kontrollkästchen6': 18, 'Kontrollkästchen7': 19, 'Kontrollkästchen8': 20, 'Kontrollkästchen9': 21, 'Kontrollkästchen10': 22 };
  function migriere(a) {
    if (a && a.antrag && typeof a.antrag.bevollmaechtigt === 'boolean') a.antrag.bevollmaechtigt = a.antrag.bevollmaechtigt ? '' : 'nein';          // früher ein Kästchen, jetzt eine Auswahl
    if (!a || a.fassung >= FASSUNG) return a;
    const alt = a.overrides || {}, neu = {}, rest = {};
    const uebertrage = (fid, feldVon) => {
      Object.entries(alt[fid] || {}).forEach(([name, wert]) => {
        const ziel = feldVon(name);
        if (!ziel) { if (wert !== '' && wert !== false) (rest[fid] || (rest[fid] = {}))[name] = wert; return; }
        [].concat(ziel).forEach(([n, typ]) => {
          const w = neu[fid] || (neu[fid] = {}), v = typ === 'B' ? (wert ? 'X' : '') : wert;
          if ((typeof v === 'boolean') === (typ === 'T')) { if (v) (rest[fid] || (rest[fid] = {}))[name] = wert; return; }
          w[n] = typeof v === 'string' && typ === 'T' && w[n] ? w[n] + '\n' + v : v;
        });
      });
    };
    const nummer = (liste, k) => (k === undefined || k === null ? null : [].concat(k).map((n) => (typeof n === 'string' ? [n, 'T'] : [liste.namen[n - 1], liste.typ[n - 1]])));
    uebertrage('antrag', (n) => { const h1 = /^Kontrollkästchhen(\d+)$/.exec(n), h2 = /^Kontrollkästchen(\d+)$/.exec(n); return nummer(REGEL_FELDER, h1 ? ALT_HAKEN1[h1[1]] : (h2 ? ALT_HAKEN2[h2[1]] : ALT_REGEL[n])); });
    uebertrage('rsb', (n) => nummer(RSB_FELDER, ALT_RSB[n]));
    uebertrage('antragJp', (n) => { const z = n in ALT_JP ? ALT_JP[n] : n; return z === null ? null : [[z, /^Kontroll/.test(z) ? 'C' : 'T']]; });
    ['vks', 'erklaerung', 'vinso'].forEach((fid) => { if (alt[fid]) neu[fid] = alt[fid]; });          // Feldnamen sind gleich geblieben
    a.overrides = neu;
    if (Object.keys(rest).length) a.overridesAlt = rest;
    a.fassung = FASSUNG;
    return a;
  }

  // ------------------------------------------------------------ mehrere Schreiben zu einer Forderung
  const kurzNr = (t) => String(t || '').replace(/^\s*[a-zäöü]+-?\s?(nummer|nr\.?|zeichen|konto)\s*:?\s+(?=\S)/i, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const kurzName = (t) => String(t || '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9äöü]+/g, ' ').trim();
  const namePasst = (x, y) => { const n = kurzName(x), m = kurzName(y); return n.length >= 5 && m.length >= 5 && (n === m || n.includes(m) || m.includes(n)); };
  const vertreterName = (g) => kurzName((g.vt && g.vt.name) || String(g.vertreter || '').split(',')[0]);
  // Wie sicher gehören zwei Forderungen zusammen? Ab 60 gilt: dieselbe. 50: möglich, das entscheidet der Berater. 20: gleicher Gläubiger, aber wohl eine
  // andere Forderung. Im Zweifel bleiben es zwei Einträge: Eine doppelte Forderung fällt auf, eine verschluckte nicht.
  function gleicheForderung(x, y) {
    const seite = (g) => {
      const briefe = g.briefe || [], az = new Set([g.az, ...briefe.map((b) => (b.v || {}).az)].map(kurzNr).filter((n) => n.length >= 4));
      const entst = g.entstanden || '', tage = [entst, g.titelVom, ...briefe.map((b) => b.datum)].filter(Boolean).sort();
      return { az, nr: new Set([...az, ...(g.nummern || []), ...briefe.flatMap((b) => b.nummern || [])]), entst, erst: tage[0] || '',
        rechnungen: briefe.filter((b) => b.art === 'Rechnung' && b.datum).map((b) => b.datum) };
    };
    const a = seite(x), b = seite(y), name = namePasst(x.name, y.name), lang = (n) => name || n.length >= 7;
    // Widerspruch: zwei verschiedene Rechnungen, oder die eine entstand erst, als es die andere schon gab (60 Tage Spielraum für Fälligkeiten)
    const spaeter = (e, erst) => !!e && !!erst && (Date.parse(e) - Date.parse(erst)) / 864e5 > 60;
    const widerspruch = (a.rechnungen.length && b.rechnungen.length && !a.rechnungen.some((d) => b.rechnungen.includes(d))) || spaeter(a.entst, b.erst) || spaeter(b.entst, a.erst);
    const beideVertreten = !!vertreterName(x) && vertreterName(x) === vertreterName(y);
    let nr = [...a.az].find((n) => b.az.has(n) && lang(n));
    if (nr) return { punkte: widerspruch && !beideVertreten ? 50 : 100, nr };          // gleiche Kundennummer, aber verschiedene Rechnungen
    nr = [...a.az].find((n) => b.nr.has(n) && n.length >= 6 && lang(n)) || [...b.az].find((n) => a.nr.has(n) && n.length >= 6 && lang(n));
    if (nr) return { punkte: widerspruch ? 50 : 90, nr };
    if (!name) return { punkte: 0, nr: '' };
    nr = [...a.nr].find((n) => b.nr.has(n));
    if (nr) return { punkte: widerspruch ? 50 : 80, nr };
    if (widerspruch) return { punkte: 20, nr: '' };
    const hx = zahl(x.haupt) || 0, hy = zahl(y.haupt) || 0;
    if (!hx || !hy) return { punkte: 60, nr: '' };
    if (Math.abs(hx - hy) < 0.005) return { punkte: 70, nr: '' };
    return { punkte: a.az.size && b.az.size && vertreterName(x) === vertreterName(y) ? 20 : 50, nr: '' };
  }
  // Passende Forderung für ein neu gelesenes Schreiben -> { i, punkte, nr } (i = -1: keine)
  function findeForderung(gl, v, brief) {
    const b = alsBrief(v, brief), neu = Object.assign({}, v, { briefe: [b], entstanden: b.entstanden, titelVom: b.titelVom });
    let best = { i: -1, punkte: 0, nr: '' };
    gl.forEach((g, i) => { const t = gleicheForderung(g, neu); if (t.punkte > best.punkte) best = Object.assign({ i }, t); });
    return best;
  }
  const BRIEF_FELDER = ['name', 'vertreter', 'vt', 'strasse', 'plz', 'ort', 'email', 'az', 'grund', 'haupt', 'zinsen', 'zinsenBis', 'kosten', 'tituliert', 'kategorie'];
  const alsBrief = (v, brief, beleg) => {
    const b = brief || {}, werte = {};
    BRIEF_FELDER.forEach((k) => { if (v[k] !== undefined && v[k] !== '' && v[k] !== false) werte[k] = k === 'vt' ? Object.assign({}, v.vt) : v[k]; });
    return { beleg: beleg || '', datum: b.datum || '', art: b.art || '', entstanden: b.entstanden || '', titelVom: b.titelVom || '', mahnbescheid: b.mahnbescheid || '', zahlung: b.zahlung || '',
      nummern: (b.nummern || []).slice(0, 40), v: werte };
  };
  // nach Datum; ohne Briefdatum zählt der Tag des Einlesens (steht vorn im Dateinamen des Belegs)
  const briefTag = (b) => b.datum || String(b.beleg || '').replace(/^(\d{4})(\d{2})(\d{2})-.*$|^.*$/, (m, j, mo, t) => (j ? `${j}-${mo}-${t}` : ''));
  const ordneBriefe = (briefe) => briefe.map((b, i) => [b, i]).sort(([a, i], [b, j]) => briefTag(a).localeCompare(briefTag(b)) || i - j).map(([b]) => b);
  // Daten für die Verjährung aus einem Schreiben übernehmen: früheste Entstehung, erster Titel, letzte Zahlung
  function uebernimmDaten(g, b) {
    const frueher = (x, y) => (!x ? y : !y ? x : (x < y ? x : y));
    ['entstanden', 'titelVom', 'mahnbescheid'].forEach((k) => { g[k] = frueher(g[k], b[k]) || ''; });
    if ((b.zahlung || '') > (g.zahlung || '')) g.zahlung = b.zahlung;
  }

  // ------------------------------------------------------------ Verjährung: nur ein Hinweis, die Prüfung bleibt beim Berater
  // Quellen: §§ 195, 197, 199, 204, 212, 214, 217, 497 BGB; §§ 228–232 AO; § 25 SGB IV; §§ 50, 52 SGB X; § 34 OWiG (Stand 12/2026)
  const plusJahre = (iso, n) => {
    const [j, m, t] = iso.split('-').map(Number), d = new Date(Date.UTC(j + n, m - 1, t));
    if (d.getUTCMonth() !== m - 1) d.setUTCDate(0);          // 29. Februar
    return d.toISOString().slice(0, 10);
  };
  const plusMonate = (iso, n) => {
    const [j, m, t] = iso.split('-').map(Number), d = new Date(Date.UTC(j, m - 1 + n, 1));
    d.setUTCDate(Math.min(t, new Date(Date.UTC(j, m + n, 0)).getUTCDate()));
    return d.toISOString().slice(0, 10);
  };
  // -> { z: 'moeglich' | 'bald' | 'nein' | 'unklar', ende, regel, text: [Sätze], geschaetzt }
  function verjaehrung(g, heute) {
    const worte = `${g.name || ''} ${g.grund || ''}`.toLowerCase(), ist = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : '');
    const briefe = (g.briefe || []).map((b) => b.datum).filter(ist).sort();
    const erst = ist(g.entstanden), grenze = briefe[0] || '', zahlung = ist(g.zahlung), text = [];
    const fertig = (ende, regel, mehr = {}) => {
      const z = ende < heute ? 'moeglich' : (ende <= plusMonate(heute, 12) ? 'bald' : 'nein');
      return Object.assign({ z, ende, regel, text }, mehr);
    };
    const busse = /bußgeld|geldbuße|verwarnungsgeld/.test(worte);
    const sozial = /\b(bg|aok|bkk|ikk|dak|barmer|knappschaft)\b|berufsgenossenschaft|krankenkasse|jobcenter|agentur für arbeit|rentenversicherung|minijob/.test(worte) || g.kategorie === 'sozial';
    const steuer = !sozial && !busse && (g.kategorie === 'finanz' || /finanzamt|steuer(?!berat)|stadtkasse/.test(worte));
    const erstattung = /jobcenter|agentur für arbeit|erstattung|überzahl/.test(worte);

    if (g.tituliert && !steuer && !busse) {
      const regel = 'Titulierte Forderung: 30 Jahre ab Rechtskraft (§ 197 BGB)';
      if (!ist(g.titelVom)) return { z: 'unklar', ende: '', regel, text: ['Für die Frist wird das Datum des Titels gebraucht (Vollstreckungsbescheid, Urteil).'] };
      text.push('Zinsen, die erst nach dem Titel fällig wurden, verjähren schon in drei Jahren (§ 197 Abs. 2 BGB).');
      return fertig(plusJahre(zahlung > g.titelVom ? zahlung : g.titelVom, 30), regel);
    }
    const start = erst || grenze, geschaetzt = !erst && !!grenze;
    if (!start) return { z: 'unklar', ende: '', regel: '', text: ['Bitte eintragen, wann die Forderung entstanden ist (zum Beispiel das Rechnungsdatum).'] };
    if (geschaetzt) text.push(`Wann die Forderung entstanden ist, ist nicht eingetragen. Gerechnet wird mit dem ältesten Schreiben vom ${datum(grenze)}; die Frist kann schon früher abgelaufen sein.`);
    const jahresende = (iso, n) => `${+iso.slice(0, 4) + n}-12-31`;
    let erg;
    if (busse) {
      const n = (zahl(g.haupt) || 0) > 1000 ? 5 : 3;
      text.push('Maßgeblich ist die Rechtskraft des Bußgeldbescheids. Während einer bewilligten Ratenzahlung ruht die Frist.');
      erg = fertig(plusJahre(start, n), `Geldbuße: ${n} Jahre ab Rechtskraft (§ 34 OWiG)`);
    } else if (steuer) {
      const letzte = [start, briefe[briefe.length - 1] || '', zahlung].sort().pop();          // jede schriftliche Zahlungsaufforderung unterbricht
      text.push('Jede schriftliche Zahlungsaufforderung und jede Vollstreckung lässt die Frist neu beginnen (§ 231 AO). Gerechnet wird ab dem neuesten Schreiben.');
      erg = fertig(jahresende(letzte, 5), 'Steuern und Abgaben: 5 Jahre ab Jahresende (§§ 228, 229 AO)');
    } else {
      const n = sozial ? 4 : 3;
      let ende = jahresende(start, n);
      if (zahlung && zahlung <= ende) ende = [ende, plusJahre(zahlung, n)].sort().pop();
      else if (zahlung) text.push(`Die Zahlung vom ${datum(zahlung)} liegt nach dem Fristablauf. Ob sie als Anerkenntnis gilt, bitte prüfen.`);
      if (ist(g.mahnbescheid)) {
        if (g.mahnbescheid <= ende) {
          ende = [ende, plusMonate(ende, 6)].sort().pop();
          text.push(`Der Mahnbescheid vom ${datum(g.mahnbescheid)} hält die Frist an (§ 204 BGB), mindestens sechs Monate. Wie lange, hängt vom weiteren Verfahren ab.`);
        } else text.push(`Der Mahnbescheid vom ${datum(g.mahnbescheid)} kam erst nach dem Fristablauf.`);
      }
      const regel = sozial ? (erstattung ? 'Erstattung von Sozialleistungen: 4 Jahre ab Ende des Jahres, in dem der Bescheid bestandskräftig wurde (§ 50 SGB X)' : 'Sozialversicherungsbeiträge: 4 Jahre ab Jahresende (§ 25 SGB IV)')
        : 'Regelmäßige Frist: 3 Jahre ab Jahresende (§§ 195, 199 BGB)';
      if (sozial) text.push('Gibt es einen bestandskräftigen Bescheid zur Durchsetzung der Forderung, können 30 Jahre gelten (§ 52 SGB X).');
      if (!sozial && /darlehen|kredit|dispo|ratenkauf|finanzierung/.test(worte)) {
        text.push('Bei einem Verbraucherdarlehen steht die Frist ab Verzug bis zu zehn Jahre still (§ 497 Abs. 3 BGB).');
        erg = fertig(ende, regel);
        if (erg.z !== 'nein' && plusJahre(ende, 10) >= heute) erg = { z: 'unklar', ende: plusJahre(ende, 10), regel, text, wie: 'bis' };
        else erg.ende = ende;
      } else erg = fertig(ende, regel);
    }
    // Nur das älteste Schreiben bekannt: Daraus folgt, dass die Frist spätestens dann endet – nicht, dass sie noch läuft
    if (geschaetzt && erg.z !== 'moeglich' && !steuer) erg = Object.assign(erg, { z: 'unklar', wie: erg.wie || 'spaetestens' });
    erg.geschaetzt = geschaetzt;
    return erg;
  }

  return {
    zahl, eur, datum, summe, zeile, voll, plzOrt, plzUndOrt, plzOrtText, glSumme, glListe, glGesamt, label, ortDatum,
    eigenschaftVon, vertretung, FAMILIENSTAND, LEISTUNGEN, KONTOARTEN, GEGENSTAENDE, FORDERUNGEN, GL_KATEGORIEN, VERSAGUNGSGRUENDE, SEITEN, EIGENSCHAFT, SICHERHEITEN, SICHER_AN, STELLEN, NAHESTEHEND, EINNAHMEN, PLAN_SICHERHEITEN,
    formulare: { antrag, antragJp, rsb, vks, erklaerung, vinso }, VINSO_PLATZ, N1A, N1A_JP, BLAETTER, blattwahl, einpassen, nenneZusatzblatt, mehrSeiten, migriere, FASSUNG,
    glaeubigerliste, hatSicherheit, sicherungen, sicherheitArten, sicherheitAn, betriebsvermoegen, belastungen, einigungStand, anlage2A, planAenderungen, planTag, PLAN_FRIST, tagImMonat, personTeile, planRegelungen, unterhaltListe, wohnkosten, monatlicheLasten, arbeitsverbindlich,
    gleicheForderung, findeForderung, alsBrief, ordneBriefe, uebernimmDaten, verjaehrung, namePasst, belege: (a) => belegListe(erklaerung(Object.assign({}, a, { stundung: Object.assign({}, a.stundung, { belegeNr: false }) }), {}, {}), a.stundung.belegDa),
  };
})();
