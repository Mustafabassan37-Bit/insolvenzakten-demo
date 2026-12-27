'use strict';
/*
 * Zuordnung: Aktendaten -> Felder der PDF-Vordrucke.
 *
 * Jede Funktion in Z.formulare bekommt die Akte (a) und die Einstellungen (e)
 * und liefert { Feldname: Wert }. Feldnamen sind die Namen aus dem jeweiligen PDF
 * (Hauptantrag, RSB-Antrag) bzw. aus felder/*.json (gescannte Vordrucke).
 * Es wird nur eingetragen, was sich aus der Akte ergibt. Alles andere bleibt leer
 * und kann in der Formularansicht von Hand ergaenzt werden.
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
  const zeile = (...teile) => teile.filter((t) => t !== undefined && t !== null && String(t).trim() !== '').join(', ');
  const voll = (p) => [p.vorname, p.name].filter(Boolean).join(' ');
  const plzOrt = (x) => [x.plz, x.ort].filter(Boolean).join(' ');
  const glSumme = (g) => (zahl(g.haupt) || 0) + (zahl(g.zinsen) || 0) + (zahl(g.kosten) || 0);
  // leer angelegte Zeilen (weder Name noch Betrag) zaehlen nicht als Glaeubiger
  const glListe = (a) => (a.glaeubiger || []).filter((g) => (g.name || '').trim() || glSumme(g));
  const glGesamt = (a) => summe(glListe(a), glSumme);
  // im Vordruck ist wenig Platz: vom Vertreter nur der Name, in der eigenen Liste die volle Angabe
  const glAnschrift = (g, voll) => zeile(g.name, g.strasse, plzOrt(g)) + (g.vertreter ? '; vertr. d. ' + (voll ? g.vertreter : ((g.vt && g.vt.name) || String(g.vertreter).split(',')[0])) : '');
  // Datum des Antrags: steht keines in der Akte, gilt der Tag, an dem das Formular erzeugt wird
  const heuteIso = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const antragTag = (a) => datum(a.antrag.datum || heuteIso());
  const ortDatum = (a) => zeile(a.antrag.ort || a.person.ort, antragTag(a));

  const FAMILIENSTAND = [['ledig', 'ledig'], ['verheiratet', 'verheiratet'], ['lebenspartnerschaft', 'eingetragene Lebenspartnerschaft'],
    ['geschieden', 'geschieden'], ['getrennt', 'getrennt lebend'], ['verwitwet', 'verwitwet']];
  const LEISTUNGEN = [['rente', 'Gesetzliche Rente'], ['versorgung', 'Versorgungsbezüge'], ['betriebsrente', 'Betriebsrente'],
    ['fortlaufend', 'Sonstige fortlaufende Einkünfte aus früherem Arbeitsverhältnis'], ['privatrente', 'Rente aus privater Versicherung'],
    ['unterhalt', 'Unterhaltszahlungen'], ['alg1', 'Arbeitslosengeld (ALG I)'], ['alg2', 'Bürgergeld / Grundsicherung'],
    ['krankengeld', 'Krankengeld'], ['sozialhilfe', 'Sozialhilfe'], ['wohngeld', 'Wohngeld'], ['kindergeld', 'Kindergeld'],
    ['elterngeld', 'Elterngeld'], ['bu', 'Berufs- oder Erwerbsunfähigkeitsrente'], ['hinterbliebene', 'Hinterbliebenen-, Unfall-, Kriegsopferrente'],
    ['oeffentlich', 'Sonstige Leistungen aus öffentlichen Kassen'], ['miete', 'Vermietung und Verpachtung'], ['zinsen', 'Zinsen / sonstige laufende Einkünfte']];
  const KONTOARTEN = [['giro', 'Girokonto'], ['festgeld', 'Termin-/Festgeld'], ['spar', 'Sparkonto'], ['bauspar', 'Raten-/Bausparvertrag'], ['sonstige', 'Sonstige Spareinlage']];
  const GEGENSTAENDE = [['hausrat', 'Hausrat / Geräte'], ['wert', 'Wertgegenstand'], ['pkw', 'PKW'], ['lkw', 'LKW'], ['anhaenger', 'Wohnwagen / Anhänger'], ['motorrad', 'Motorrad / Moped']];
  const FORDERUNGEN = [['lv', 'Kapital-Lebensversicherung'], ['rente', 'Private Rentenversicherung'], ['kv', 'Private Krankenversicherung'],
    ['versicherung', 'Sonstige Versicherung'], ['lohn', 'Rückständiges Arbeitseinkommen'], ['steuer', 'Steuererstattung'],
    ['sonstige', 'Sonstiger Zahlungsanspruch'], ['erbe', 'Anspruch aus Erbfall'], ['kunden', 'Außenstand (Lieferung / Leistung)']];
  const GL_KATEGORIEN = [['sonstige', 'Sonstiger Gläubiger'], ['finanz', 'Finanzverwaltung'], ['sozial', 'Sozialversicherungsträger'], ['altersversorgung', 'Betriebliche Altersversorgung']];
  const label = (liste, key) => (liste.find((x) => x[0] === key) || [key, key])[1];

  // Leistungen nach Art zusammenfassen: { art: { stelle, betrag } }
  const leistungen = (a) => {
    const r = {};
    (a.einkommen.leistungen || []).forEach((l) => {
      if (!l.art || (zahl(l.betrag) === null && !l.stelle)) return;
      const x = r[l.art] || (r[l.art] = { stelle: [], betrag: 0 });
      if (l.stelle) x.stelle.push(l.stelle);
      x.betrag += zahl(l.betrag) || 0;
    });
    return r;
  };
  const sammler = () => {
    const w = {};
    const set = (k, v) => { if (v !== undefined && v !== null && v !== '' && v !== false) w[String(k)] = v; };
    return { w, set };
  };

  // ============================================================
  // 1. Antrag auf Eroeffnung des Insolvenzverfahrens (32 Seiten)
  // ============================================================
  function antrag(a, e) {
    const { w, set } = sammler();
    const p = a.person, an = a.antrag, ins = a.insolvenz, b = a.betrieb, g = a.gericht, v = a.vermoegen, ek = a.einkommen;
    const K = (n) => 'Kontrollkästchen' + n;
    const K1 = (n) => 'Kontrollkästchhen' + n;        // Seite 1: Schreibweise im Vordruck
    const kz = e.kanzlei || {};
    const name = voll(p);
    const gl = glListe(a);

    // ----- Kopfzeilen, die auf vielen Seiten wiederkehren
    set('Ort, Datum', ortDatum(a));
    set('ort_datum', ortDatum(a));
    set('des/der', name);
    set('antragsteller', name);
    set('vom', antragTag(a));

    // ----- Seite 1: Antrag
    set('1', g.ort);
    set('2', p.name); set('3', p.vorname); set('4', p.strasse); set('5', plzOrt(p));
    set(K1(1), an.rsb); set(K1(2), an.rsb && an.abtretung);
    set(K1(3), an.stundung); set(K1(4), an.stundung);
    if (an.unterlagen) { set(K1(5), true); set('6', an.unterlagen); }
    if (an.bevollmaechtigt && (kz.name || kz.berater)) {
      set(K1(6), true);
      set('7', kz.berater || kz.name);
      set('8', zeile(kz.berater ? kz.name : '', kz.strasse, kz.plzOrt, kz.telefon ? 'Tel. ' + kz.telefon : '', kz.email));
    }

    // ----- Seite 2: Fragebogen, allgemeine Angaben
    set('9', p.name && p.vorname ? `${p.name}, ${p.vorname}` : name);
    set('10', p.geburtsname); set('11', p.fruehererName);
    set('12', [p.strasse, plzOrt(p)].filter(Boolean).join('\n'));
    set('13', zeile(datum(p.geburtsdatum), p.geburtsort ? 'in ' + p.geburtsort : ''));
    set('14', p.telefon); set('15', p.telefax); set('16', p.mobil); set('17', p.email);
    const seit = datum(p.familienstandSeit);
    ({ ledig: () => set(K(7), true),
      verheiratet: () => { set(K(8), true); set('18', seit); },
      lebenspartnerschaft: () => { set(K(9), true); set('19', seit); },
      geschieden: () => { set(K(10), true); set('20', seit); },
      getrennt: () => { set(K(11), true); set('21', seit); },
      verwitwet: () => { set(K(12), true); set('22', seit); } }[p.familienstand] || (() => {}))();
    const uh = a.unterhalt || [];
    if (uh.length) { set(K(14), true); set('23', String(uh.length)); } else if (a.unterhaltKeine) set(K(13), true);
    set('24', p.berufErlernt);
    if (p.taetigAls) { set(K(15), true); set('25', p.taetigAls); }
    if (p.selbstAls) { set(K(16), true); set('26', p.selbstAls); set('27', datum(p.selbstVon)); set('28', datum(p.selbstBis)); }
    set(K(17), p.erwerbslos);
    set('29', p.firma || zeile(b.name, b.anschrift));

    // ----- Seite 3: Angaben zur Insolvenz
    if (ins.grund === 'zahlungsunfaehig') { set(K(18), true); set(K(19), true); }
    if (ins.grund === 'drohend') { set(K(18), true); set(K(20), true); }
    set('30', ins.ursachen);
    if (ins.taetig === 'bin') { set(K(21), true); set(K(22), true); }
    if (ins.taetig === 'war') { set(K(21), true); set(K(23), true); }
    // Fuer die folgenden Angaben hat der Vordruck keine eigenen Felder: Zusatzfelder (server.py, ZUSATZ)
    set('Z3 Bereich', ins.bereich || b.zweig);
    const stbZeile = zeile(b.stbAnschrift, b.stbTelefon ? 'Tel. ' + b.stbTelefon : '');
    if (ins.anwalt || ins.anwaltName) { set(K(24), true); set('Z3 Anwalt', ins.anwaltName); set('Z3 Anwalt 2', ins.anwaltAnschrift); }
    if (ins.steuerberater || b.stbName) { set(K(25), true); set('Z3 Steuerberater', b.stbName); set('Z3 Steuerberater 2', stbZeile); }
    if (gl.length) { set('31', String(gl.length)); set('32', eur(glGesamt(a))); }
    if (ins.arbeitsverbindlichkeiten === 'ja') set(K(26), true);
    if (ins.arbeitsverbindlichkeiten === 'nein') set(K(27), true);

    // ----- Seite 4: (ehemaliger) Geschaeftsbetrieb
    if (b.hr === 'ja') { set(K(28), true); set('33', b.hrNr); }
    if (b.hr === 'nein') set(K(29), true);
    if (b.alter === 'unter8') set(K(30), true);
    if (b.alter === 'ab8') set(K(31), true);
    set('34', b.mitarbeiter);
    if (b.keineMitarbeiterSeit) { set(K(32), true); set('35', datum(b.keineMitarbeiterSeit)); }
    if (b.sv === 'keine') set(K(36), true);
    if (b.sv === 'ja') { set(K(37), true); set('37', eur(b.svRueckstand)); set('38', b.svBei); }
    if (b.lohn === 'keine') set(K(38), true);
    if (b.lohn === 'ja') { set(K(39), true); set('39', eur(b.lohnRueckstand)); set('40', b.lohnFuer); }
    if (b.besteht === 'ja') set(K(40), true);
    if (b.besteht === 'nein') set(K(41), true);
    if (b.raeume === 'keine') { set(K(42), true); set('41', datum(b.raeumeSeit)); }
    if (b.raeume === 'vorhanden') set(K(43), true);
    if (b.raeumeArt === 'miete') set(K(44), true);
    if (b.raeumeArt === 'pacht') set(K(45), true);
    set('42', eur(b.miete));
    if (b.vermieter) { set(K(46), true); set('43', b.vermieter); }

    // ----- Seite 5: Glaeubigerverzeichnis und Anlagen
    const qualifiziert = an.verzeichnis === '1B';
    if (gl.length) { set(K(qualifiziert ? 55 : 54), true); set(K(qualifiziert ? 57 : 56), true); }
    const hatBetrieb = !!(b.name || b.zweig || b.anschrift);
    set(K(58), hatBetrieb);
    set(K(59), an.rsb && an.abtretung);
    set(K(60), true); set(K(61), true);

    // ----- Seite 6: Anlage 1A, einfaches Glaeubigerverzeichnis (10 Zeilen)
    const spalte = (basis, x, nr, tit, nahe) => {
      set(basis, String(nr)); set(basis + 1, glAnschrift(x)); set(basis + 2, x.grund);
      set(basis + 3, eur(x.haupt)); set(basis + 4, eur(x.zinsen)); set(basis + 5, zahl(x.zinsen) ? datum(x.zinsenBis) : '');
      set(basis + 6, eur(x.kosten)); set(basis + 7, x.sicherheit); set(basis + 8, eur(x.haupt));
      if (tit) set(K(tit), x.tituliert);
      if (nahe) set(K(nahe), x.nahestehend);
    };
    if (!qualifiziert) {
      const TIT = [65, 67, 69, 72, 74, 76, 78, 80, 82, 84], NAH = [64, 66, 68, 70, 73, 75, 77, 79, 81, 83];
      gl.slice(0, 10).forEach((x, i) => spalte(46 + 9 * i, x, i + 1, TIT[i], NAH[i]));
    } else {
      // ----- Seiten 7-10: Anlage 1B, qualifiziertes Verzeichnis
      const nr = (x) => gl.indexOf(x) + 1;
      const nachHoehe = (liste) => liste.slice().sort((x, y) => (zahl(y.haupt) || 0) - (zahl(x.haupt) || 0));
      const block = (liste, basen, tit, nahe) => liste.slice(0, basen.length)
        .forEach((x, i) => spalte(basen[i], x, nr(x), tit[i], nahe ? nahe[i] : null));
      block(nachHoehe(gl).slice(0, 3), [136, 145, 154], [85, 86, 87]);
      block(nachHoehe(gl.filter((x) => x.sicherheit)).slice(0, 3), [163, 172, 181], [88, 89, 90]);
      block(gl.filter((x) => x.kategorie === 'finanz'), [190, 199, 208, 217, 226], [91, 92, 93, 94, 95]);
      block(gl.filter((x) => x.kategorie === 'sozial'), [235, 244, 253, 262, 271], [96, 97, 98, 99, 100]);
      block(gl.filter((x) => x.kategorie === 'altersversorgung'), [280, 289, 298, 307, 316, 325], [101, 102, 103, 104, 105, 106]);
      block(gl.filter((x) => !x.kategorie || x.kategorie === 'sonstige'), [334, 343, 352, 361, 370, 379, 388, 397, 406, 415],
        [108, 110, 112, 114, 116, 118, 120, 122, 124, 126], [107, 109, 111, 113, 115, 117, 119, 121, 123, 125]);
    }

    // ----- Seiten 11-12: Anlage 2, allgemeine geschaeftliche Angaben
    if (hatBetrieb) {
      set('424', b.name); set('425', b.anschrift); set('427', b.zweig);
      set('431', b.mitarbeiter); set('432', b.azubis);
      set('436', eur(b.lohnRueckstand)); set('437', b.krankenkasse);
      if (b.sv === 'keine') set(K(127), true);
      if (b.sv === 'ja') { set(K(128), true); set('438', eur(b.svRueckstand)); set('439', b.svBei); }
      if (b.stbName) { set(K(136), true); set('443', b.stbName); set('444', b.stbAnschrift); set('445', b.stbTelefon); }
    }

    // ----- Seiten 14-16: Anlage 4, Vermoegensuebersicht
    const grund = v.grundstuecke || [];
    if (grund.length) {
      const x = grund[0];
      set(K(143), true); set('460', x.art); set('461', x.lage); set('462', x.grundbuchamt); set('463', x.gemarkung);
      set('464', x.blatt); set('465', eur(x.wert)); set('466', eur(x.belastung));
    } else if (v.vollstaendig) set(K(142), true);
    const bv = v.betrieb || {};
    [['anlagen', 469], ['kfz', 471], ['ausstattung', 473], ['waren', 475]].forEach(([k, f]) => {
      set(f, eur(bv[k])); set(f + 1, eur(bv[k + 'Bel']));
    });
    set('477', eur(v.kasse));
    (v.konten || []).slice(0, 4).forEach((k, i) => { set(478 + 3 * i, k.bank); set(479 + 3 * i, k.nr); set(480 + 3 * i, eur(k.stand)); });
    set('490', v.beteiligungen);
    const sonst = (v.sonstiges || []).map((s) => zeile(s.bez, eur(s.wert) ? eur(s.wert) + ' EUR' : '')).join('; ');
    set('494', sonst);

    const L = leistungen(a);
    const mtl = [];
    if (zahl(ek.arbeit.netto)) mtl.push(['Arbeitseinkommen' + (ek.arbeit.firma ? ' (' + ek.arbeit.firma + ')' : ''), zahl(ek.arbeit.netto)]);
    if (zahl(ek.arbeit.zulagen)) mtl.push(['Zulagen', zahl(ek.arbeit.zulagen)]);
    LEISTUNGEN.forEach(([k, l]) => { if (L[k] && L[k].betrag) mtl.push([l, L[k].betrag]); });
    let zeilenMtl = mtl;
    if (mtl.length > 3) zeilenMtl = [mtl[0], mtl[1], ['Weitere Einkünfte (siehe Ergänzungsblatt 5 G)', mtl.slice(2).reduce((s, x) => s + x[1], 0)]];
    zeilenMtl.forEach(([art, betrag], i) => { set(495 + 3 * i, art); set(496 + 3 * i, eur(betrag)); });
    const jaehrlich = [];
    if (zahl(ek.arbeit.weihnachtsgeld)) jaehrlich.push(['Weihnachtsgeld', ek.arbeit.weihnachtsgeld]);
    if (zahl(ek.arbeit.urlaubsgeld)) jaehrlich.push(['Urlaubsgeld', ek.arbeit.urlaubsgeld]);
    jaehrlich.forEach(([art, betrag], i) => { set(504 + 3 * i, art); set(505 + 3 * i, eur(betrag)); });
    if (gl.length) set('513', eur(glGesamt(a)));
    const wo = a.wohnen;
    const lasten = summe(uh, (u) => (u.art === 'bar' ? u.betrag : 0)) + (zahl(wo.selbst) || 0) + summe(a.verpflichtungen, (x) => x.betrag);
    if (lasten) set('514', eur(lasten));

    // ----- Seite 17: Anlage 5, welche Ergaenzungsblaetter liegen bei
    const geg = v.gegenstaende || [], ford = v.forderungen || [];
    const hatEinkommen = mtl.length > 0 || jaehrlich.length > 0 || !!ek.arbeit.firma;
    set(K(159), (v.konten || []).length > 0);
    set(K(160), geg.length > 0);
    set(K(161), ford.length > 0);
    set(K(162), grund.length > 0);
    set(K(164), (v.sonstiges || []).length > 0);
    set(K(165), hatEinkommen);
    set(K(167), uh.length > 0 || !!zahl(wo.kalt) || (a.verpflichtungen || []).length > 0);

    // ----- Seite 18: Ergaenzungsblatt 5A, Konten
    const plaetze = { giro: [515, 518], festgeld: [521, 524], spar: [530, 533, 536], bauspar: [539, 542], sonstige: [545] };
    const belegt = {};
    (v.konten || []).forEach((k) => {
      const art = plaetze[k.art] ? k.art : 'giro';
      const i = belegt[art] = (belegt[art] || 0);
      const f = plaetze[art][i];
      if (f === undefined) return;
      belegt[art] = i + 1;
      set(f, zeile(k.bank, k.nr)); set(f + 1, datum(k.stichtag)); set(f + 2, eur(k.stand));
    });

    // ----- Seite 19: 5B, Hausrat und Fahrzeuge
    const reihen = (liste, felder, text, wert) => liste.slice(0, felder.length).forEach((x, i) => { set(felder[i], text(x)); set(felder[i] + 1, wert(x)); });
    const nachArt = (liste, art) => liste.filter((x) => x.art === art);
    reihen(nachArt(geg, 'hausrat'), [584, 586, 588], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(geg, 'wert'), [590, 592], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(geg, 'pkw'), [596], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(geg, 'lkw'), [598], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(geg, 'anhaenger'), [600], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(geg, 'motorrad'), [602], (x) => x.bez, (x) => eur(x.wert));

    // ----- Seite 20: 5C, Forderungen und Erbfaelle
    reihen(nachArt(ford, 'lv'), [608, 610], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(ford, 'rente'), [612], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(ford, 'kv'), [614], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(ford, 'versicherung'), [616], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(ford, 'lohn'), [618, 620], (x) => x.bez, (x) => eur(x.wert));
    nachArt(ford, 'steuer').slice(0, 1).forEach((x) => { set('622', x.bez); set('625', eur(x.wert)); });
    reihen(ford.filter((x) => x.art === 'sonstige' || x.art === 'kunden'), [626, 628], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(ford, 'erbe'), [630, 632], (x) => x.bez, (x) => eur(x.wert));

    // ----- Seite 21: 5D, Grundstuecke
    grund.slice(0, 2).forEach((x, i) => {
      const f = 634 + 4 * i;
      set(f, zeile(x.lage, x.art)); set(f + 1, zeile(x.grundbuchamt, x.gemarkung, x.blatt ? 'Blatt ' + x.blatt : ''));
      set(f + 2, x.anteil); set(f + 3, eur(x.wert));
    });

    // ----- Seite 23: 5F, sonstiges Vermoegen
    reihen(v.sonstiges || [], [702, 704, 706, 708], (x) => x.bez, (x) => eur(x.wert));

    // ----- Seiten 24 bis 27: 5G, laufendes Einkommen (aeltere und amtliche Fassung)
    const ar = ek.arbeit, alleNein = !!ek.vollstaendig;
    if (hatEinkommen || alleNein) {
      set('710', ar.taetigkeit); set('711', ar.firma); set('712', ar.strasse); set('713', ar.hausnr);
      set('714', ar.plz); set('715', ar.ort); set('716', ar.personalnr);
      set('Text5001', ar.taetigkeit); set('Text5002', ar.firma); set('Text5003', ar.strasse); set('Text5004', ar.hausnr);
      set('Text5005', ar.plz); set('Text5006', ar.ort); set('Text5007', ar.personalnr);
      const paar = (wert, neinFeld, jaFeld, betragFeld) => {
        if (zahl(wert)) { set(jaFeld, true); set(betragFeld, eur(wert)); } else if (alleNein) set(neinFeld, true);
      };
      // [Wert, alt: nein, ja, Betrag | amtlich: nein, ja, Betrag]
      [[ar.netto, 179, 180, '718', '5009', '5010', 'Text5009'], [ar.zulagen, 181, 182, '720', '5011', '5012', 'Text5011'],
        [ar.zusatz, 183, 184, '722', '5013', '5014', 'Text5013'], [ar.weihnachtsgeld, 185, 186, '724', '5015', '5016', 'Text5015'],
        [ar.urlaubsgeld, 187, 188, '726', '5017', '5018', 'Text5017'], ['', 189, 190, '728', '5019', '5020', 'Text5019'],
        ['', 191, 192, '732', '5021', '5022', 'Text5023']].forEach(([wert, n1, j1, b1, n2, j2, b2]) => {
        paar(wert, K(n1), K(j1), b1); paar(wert, n2, j2, b2);
      });
      const G5 = { rente: ['5101', '5102', 'Text5101', 'Text5103'], versorgung: ['5104', '5105', 'Text5104', 'Text5106'],
        betriebsrente: ['5107', '5108', 'Text5107', 'Text5109'], fortlaufend: ['5110', '5111', 'Text5110', 'Text5112'],
        privatrente: ['5113', '5114', 'Text5113', 'Text5115'], unterhalt: ['5201', '5202', 'Text5201', 'Text5203'],
        alg1: ['5301', '5302', 'Text5301', 'Text5303'], alg2: ['5304', '5305', 'Text5304', 'Text5306'],
        krankengeld: ['5307', '5308', 'Text5307', 'Text5309'], sozialhilfe: ['5310', '5311', 'Text5310', 'Text5312'],
        wohngeld: ['5313', '5314', 'Text5313', 'Text5315'], kindergeld: ['5316', '5317', 'Text5316', 'Text5318'],
        bu: ['5319', '5320', 'Text5319', 'Text5321'], hinterbliebene: ['5322', '5323', 'Text5322', 'Text5324'],
        oeffentlich: ['5325', '5326', 'Text5325', 'Text5327'], miete: ['5401', '5402', 'Text5401', 'Text5403'],
        zinsen: ['5501', '5502', 'Text5501', 'Text5503'] };
      const ALT = { rente: [193, 194, '733', '735'], versorgung: [196, 197, '736', '738'], betriebsrente: [199, 200, '739', '741'] };
      // Elterngeld hat im Vordruck keine eigene Zeile -> sonstige oeffentliche Leistungen
      const LL = Object.assign({}, L);
      if (LL.elterngeld) {
        const o = LL.oeffentlich || { stelle: [], betrag: 0 };
        LL.oeffentlich = { stelle: o.stelle.concat(LL.elterngeld.stelle.map((s) => 'Elterngeld: ' + s)), betrag: o.betrag + LL.elterngeld.betrag };
      }
      Object.keys(G5).forEach((art) => {
        const [nein, ja, stelle, betrag] = G5[art];
        const x = LL[art];
        if (x) { set(ja, true); set(stelle, x.stelle.join('\n')); set(betrag, eur(x.betrag)); } else if (alleNein) set(nein, true);
        if (ALT[art]) {
          const [n0, j0, s0, b0] = ALT[art];
          if (x) { set(K(j0), true); set(s0, x.stelle.join('\n')); set(b0, eur(x.betrag)); } else if (alleNein) set(K(n0), true);
        }
      });
    }

    // ----- Seite 29: 5J, regelmaessig wiederkehrende Verpflichtungen
    uh.slice(0, 5).forEach((u, i) => {
      set(859 + 4 * i, zeile(u.name, u.geb ? 'geb. ' + datum(u.geb) : '', u.anschrift));
      set(860 + 4 * i, u.verhaeltnis);
      if (u.art === 'natural') set(K(266 + 5 * i), true);
      if (u.art === 'bar') { set(K(267 + 5 * i), true); set(861 + 4 * i, eur(u.betrag)); }
      if (u.einnahmen === 'nein') set(K(268 + 5 * i), true);
      if (u.einnahmen === 'ja') { set(K(269 + 5 * i), true); set(862 + 4 * i, eur(u.einnahmenBetrag)); }
      if (u.einnahmen === 'unbekannt') set(K(270 + 5 * i), true);
    });
    const gesamtMiete = (zahl(wo.kalt) || 0) + (zahl(wo.heizung) || 0) + (zahl(wo.neben) || 0);
    set('879', wo.qm); set('880', eur(wo.kalt));
    set('881', eur((zahl(wo.heizung) || 0) + (zahl(wo.neben) || 0) || ''));
    if (gesamtMiete) set('882', eur(gesamtMiete));
    set('883', eur(wo.selbst)); set('884', eur(wo.mitbewohner));
    (a.verpflichtungen || []).slice(0, 3).forEach((x, i) => {
      set(885 + 3 * i, x.art); set(886 + 3 * i, eur(x.betrag)); set(887 + 3 * i, eur(x.mit));
    });
    return w;
  }

  // ============================================================
  // 1b. Antrag auf Eroeffnung fuer juristische Personen (GmbH, UG ...) - 26 Seiten
  //     Vordruck IN-Va_000b: Antrag, Fragebogen, Anlagen 1A/1B, 2, 3, 4 (mit 4 A-K), 5, 6
  // ============================================================
  const EIGENSCHAFT = [['gf', 'Geschäftsführer/in'], ['phg', 'persönlich haftende/r Gesellschafter/in'], ['vorstand', 'Vorstand'], ['liquidator', 'Liquidator/in']];
  function antragJp(a, e) {
    const { w, set } = sammler();
    const p = a.person, an = a.antrag, ins = a.insolvenz, b = a.betrieb, g = a.gericht, v = a.vermoegen, f = a.firma || {};
    const K = (n) => 'Kontrollkästchen' + n;
    const kz = e.kanzlei || {};
    const gl = glListe(a);
    const sitz = f.sitz || f.ort;
    const ortDat = zeile(an.ort || f.ort || p.ort, antragTag(a));

    // ----- Kopfzeilen, die auf vielen Seiten wiederkehren
    set('Ort, Datum', ortDat); set('Ort, Datm', ortDat);          // "Datm": Schreibweise im Vordruck (Anlagen 3 und 4)
    set('der/des', f.name);
    set('vom', antragTag(a));

    // ----- Seite 1: Antrag
    set('1', g.ort);
    set('2', f.eigenschaftText || label(EIGENSCHAFT, f.eigenschaft));
    set('3', f.name); set('4', sitz);
    set(K(1), f.eigenschaft === 'gf'); set(K(2), f.eigenschaft === 'phg');
    if (an.unterlagen) { set(K(3), true); set('5', an.unterlagen); }
    if (an.bevollmaechtigt && (kz.name || kz.berater)) {
      set(K(4), true);
      set('6', [kz.berater || kz.name, zeile(kz.berater ? kz.name : '', kz.strasse, kz.plzOrt, kz.telefon ? 'Tel. ' + kz.telefon : '', kz.email)].filter(Boolean).join('\n'));
    }

    // ----- Seite 2: Fragebogen, allgemeine Angaben
    set('7', f.name); set('8', sitz);
    set('9', [f.strasse, plzOrt(f)].filter(Boolean).join('\n'));
    set('10', f.mobil); set('11', f.telefon); set('12', f.telefax); set('13', f.email);
    set('14', zeile(voll(p), label(EIGENSCHAFT, f.eigenschaft)));
    set('15', zeile(p.strasse, plzOrt(p)));
    set('16', p.telefon || p.mobil);
    if (f.hr === 'ja') {
      set(K(5), true); set('17', f.hrGericht);
      if (f.hrArt === 'HRA') { set(K(8), true); set('19', f.hrNr); }
      else if (f.hrArt === 'sonstige') { set(K(9), true); set('20', f.hrNr); }
      else if (f.hrNr || f.hrArt === 'HRB') { set(K(7), true); set('18', f.hrNr); }
    }
    if (f.hr === 'nein') set(K(6), true);

    // ----- Seite 3: Insolvenzgrund, Taetigkeit, Gruendung
    if (ins.grund === 'zahlungsunfaehig') set(K(10), true);
    if (ins.grund === 'ueberschuldet') set(K(12), true);
    if (ins.grund === 'beides') { set(K(10), true); set(K(11), true); set(K(12), true); }
    if (ins.grund === 'drohend') set(K(13), true);
    set('21', ins.bereich || b.zweig);
    set('22', zeile(ins.anwaltName, ins.anwaltAnschrift));
    set('23', zeile(b.stbName, b.stbAnschrift, b.stbTelefon ? 'Tel. ' + b.stbTelefon : ''));
    set('24', f.gruender);
    if (f.stammkapital === 'voll') { set(K(14), true); set(K(15), true); }
    if (f.stammkapital === 'teil') { set(K(14), true); set(K(16), true); set('25', eur(f.stammkapitalBetrag) ? eur(f.stammkapitalBetrag) + ' EUR' : ''); }

    // ----- Seite 4: Geschaeftsbetrieb, Kennzahlen, Mitarbeiter
    if (b.besteht === 'ja') set(K(17), true);
    if (b.besteht === 'nein') { set(K(18), true); set('26', datum(f.eingestelltSeit)); }
    set(K(19), f.kennMa50); set(K(20), f.kennBilanz); set(K(21), f.kennUmsatz);
    if (b.keineMitarbeiterSeit) { set(K(23), true); set('29', datum(b.keineMitarbeiterSeit)); }
    else if (b.mitarbeiter || b.azubis) { set(K(22), true); set('27', b.mitarbeiter); set('28', b.azubis); }
    if (f.gekuendigt === 'nein') { set(K(24), true); set(K(25), true); }
    if (f.gekuendigt === 'ja') { set(K(24), true); set(K(26), true); set('30', datum(f.gekuendigtZum)); }
    if (b.sv === 'keine') set(K(27), true);
    if (b.sv === 'ja') { set(K(28), true); set('31', eur(b.svRueckstand)); set('32', b.svBei); }
    if (b.lohn === 'keine') set(K(29), true);
    if (b.lohn === 'ja') { set(K(30), true); set('33', eur(b.lohnRueckstand)); set('34', b.lohnFuer); }

    // ----- Seite 5: Geschaeftsraeume, Glaeubigerverzeichnis, Anlagen
    if (b.raeume === 'keine') { set(K(31), true); set('35', datum(b.raeumeSeit)); }
    if (b.raeume === 'vorhanden') set(K(32), true);
    if (b.raeumeArt === 'miete') set(K(33), true);
    if (b.raeumeArt === 'pacht') set(K(34), true);
    set('36', eur(b.miete));
    if (b.vermieter) { set(K(35), true); set('37', b.vermieter); }
    if (f.mietvertrag === 'laeuft') set(K(36), true);
    if (f.mietvertrag === 'gekuendigt') { set(K(37), true); set('38', datum(f.mietvertragZum)); }
    if (f.mietrueckstand === 'keine') set(K(38), true);
    if (f.mietrueckstand === 'ja') { set(K(39), true); set('39', eur(f.mietrueckstandBetrag)); }
    set(K(40), f.mietsicherheit); set(K(41), f.pfandrecht);
    const qualifiziert = an.verzeichnis === '1B';
    if (gl.length) { set(K(qualifiziert ? 43 : 42), true); set(K(qualifiziert ? 45 : 44), true); }

    // ----- Seite 7: Anlage 1A (10 Spalten) und Seiten 8-11: Anlage 1B
    // Eine Spalte = neun Felder: Nr., Glaeubiger, Grund, Hauptforderung, Zinsen, Zinsen bis, Kosten, Sicherheit, Summe
    const ab = (basis) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => basis + i);
    const spalte = (fd, x, nr, tit, nahe) => {
      set(fd[0], String(nr)); set(fd[1], glAnschrift(x)); set(fd[2], x.grund);
      set(fd[3], eur(x.haupt)); set(fd[4], eur(x.zinsen)); set(fd[5], zahl(x.zinsen) ? datum(x.zinsenBis) : '');
      set(fd[6], eur(x.kosten)); set(fd[7], x.sicherheit); set(fd[8], eur(x.haupt));
      if (tit) set(K(tit), x.tituliert);
      if (nahe) set(K(nahe), x.nahestehend);
    };
    if (!qualifiziert) {
      gl.slice(0, 10).forEach((x, i) => spalte(ab(42 + 9 * i), x, i + 1, 51 + i));
    } else {
      const nr = (x) => gl.indexOf(x) + 1;
      const nachHoehe = (liste) => liste.slice().sort((x, y) => (zahl(y.haupt) || 0) - (zahl(x.haupt) || 0));
      const block = (liste, spalten, tit, nahe) => liste.slice(0, spalten.length)
        .forEach((x, i) => spalte(spalten[i], x, nr(x), tit[i], nahe ? nahe[i] : null));
      block(nachHoehe(gl).slice(0, 3), [[134, 135, 136, '136a', 137, 138, 139, 140, 141], ab(142), ab(151)], [61, 62, 63]);
      block(nachHoehe(gl.filter((x) => x.sicherheit)).slice(0, 3), [ab(160), ab(169), ab(178)], [64, 65, 66]);
      block(gl.filter((x) => x.kategorie === 'finanz'), [ab(187), [196, '196a', 197, '197a', 198, 199, 200, 201, 202], ab(203), ab(212), ab(221)], [67, 68, 69, 70, 71]);
      block(gl.filter((x) => x.kategorie === 'sozial'), [ab(230), ab(239), ab(248), ab(257), ab(266)], [72, 73, 74, 75, 76]);
      block(gl.filter((x) => x.kategorie === 'altersversorgung'), [ab(275), ab(284), ab(293), ab(302), ab(311), ab(320)], [77, 78, 79, 80, 81, 82]);
      block(gl.filter((x) => !x.kategorie || x.kategorie === 'sonstige'), [329, 338, 347, 356, 365, 374, 383, 392, 401, 410].map(ab),
        [84, 86, 88, 90, 92, 94, 96, 98, 100, 102], [83, 85, 87, 89, 91, 93, 95, 97, 99, 101]);
    }

    // ----- Seiten 12-13: Anlage 2, ergaenzende betriebliche Angaben
    set('419', f.weitereAnschriften);
    set('435', b.krankenkasse);
    if (f.betriebsrat === 'nein') set(K(103), true);
    if (f.betriebsrat === 'ja') { set(K(104), true); set('435a', f.betriebsratVorsitz); }
    if (f.sozialplan === 'nein') set(K(105), true);
    if (f.sozialplan === 'ja') set(K(106), true);
    if (f.altersversorgung === 'nein') set(K(107), true);
    if (f.altersversorgung === 'ja') set(K(108), true);
    if (f.buchhaltung === 'intern') { set(K(109), true); set('436', f.buchhaltungBis); }
    if (f.buchhaltung === 'extern') set(K(110), true);
    set('437', f.kst); set('438', f.gewst); set('439', f.ust); set('440', f.ustva); set('441', f.lsta); set('442', f.jahresabschluss);
    const hatAnlage2 = !!(w['419'] || w['435'] || f.betriebsrat || f.sozialplan || f.altersversorgung || f.buchhaltung || f.kst || f.gewst || f.ust || f.ustva || f.lsta || f.jahresabschluss);

    // ----- Seite 14: Anlage 3, Vermoegensuebersicht (sieben Zeilen: Ja, Wert, Sicherungsrechte nein / Hoehe, Nein)
    const geg = v.gegenstaende || [], ford = v.forderungen || [], grund = v.grundstuecke || [], konten = v.konten || [], sonst = v.sonstiges || [];
    const bv = v.betrieb || {};
    const nachArt = (liste, art) => liste.filter((x) => x.art === art);
    const kunden = nachArt(ford, 'kunden');
    const bvSumme = ['anlagen', 'kfz', 'ausstattung', 'waren'].reduce((s, k) => s + (zahl(bv[k]) || 0), 0);
    const bvBel = ['anlagenBel', 'kfzBel', 'ausstattungBel', 'warenBel'].reduce((s, k) => s + (zahl(bv[k]) || 0), 0);
    const uebersicht = [
      [(zahl(v.kasse) || 0) + summe(konten, (k) => k.stand), 0, !!zahl(v.kasse) || konten.length > 0],
      [bvSumme + summe(geg, (x) => x.wert), bvBel, bvSumme > 0 || geg.length > 0],
      [0, 0, false],                                                        // Auftragsbestand: wird im Vordruck selbst eingetragen
      [summe(ford, (x) => x.wert), 0, ford.length > 0],
      [0, 0, !!v.beteiligungen],
      [summe(grund, (x) => x.wert), summe(grund, (x) => x.belastung), grund.length > 0],
      [summe(sonst, (x) => x.wert), 0, sonst.length > 0],
    ];
    uebersicht.forEach(([wert, belastung, da], i) => {
      if (da) {
        set(K(112 + 3 * i), true); set(443 + 2 * i, eur(wert));
        if (belastung) set(444 + 2 * i, eur(belastung)); else if (v.vollstaendig) set(K(113 + 3 * i), true);
      } else if (v.vollstaendig && i !== 2) set(K(114 + 3 * i), true);
    });

    // ----- Seite 15: Anlage 4, welche Ergaenzungsblaetter liegen bei
    const verpfl = a.verpflichtungen || [];
    const blaetter = { 133: konten.length > 0, 134: bvSumme > 0 || geg.length > 0, 135: ford.length > 0, 136: grund.length > 0,
      137: !!v.beteiligungen, 138: sonst.length > 0, 141: verpfl.length > 0 };
    Object.keys(blaetter).forEach((k) => set(K(k), blaetter[k]));
    const hatBlatt = Object.values(blaetter).some(Boolean);
    set(K(111), hatBlatt);
    set(K(46), hatAnlage2); set(K(47), true); set(K(48), hatBlatt); set(K(49), kunden.length > 0);

    // ----- Seite 16: 4 A, Konten (Bezeichnung, Stichtag, Guthaben)
    const plaetze = { giro: [457, 460, 463], festgeld: [466, 469], spar: [475, 478, 481], bauspar: [484, 487, 490], sonstige: [493, 496] };
    const belegt = {};
    konten.forEach((k) => {
      const art = plaetze[k.art] ? k.art : 'giro';
      const i = belegt[art] = (belegt[art] || 0);
      const fd = plaetze[art][i];
      if (fd === undefined) return;
      belegt[art] = i + 1;
      set(fd, zeile(k.bank, k.nr)); set(fd + 1, datum(k.stichtag)); set(fd + 2, eur(k.stand));
    });

    // ----- Seite 17: 4 B, betriebliche Vermoegensgegenstaende und Fahrzeuge
    const reihen = (liste, felder, text, wert) => liste.slice(0, felder.length).forEach((x, i) => { set(felder[i], text(x)); set(felder[i] + 1, wert(x)); });
    const sammel = [['Maschinen und Anlagen', bv.anlagen], ['Betriebs- und Geschäftsausstattung', bv.ausstattung], ['Warenvorräte, Rohstoffe', bv.waren]]
      .filter(([, x]) => zahl(x)).map(([bez, wert]) => ({ bez, wert }));
    reihen(sammel.concat(nachArt(geg, 'hausrat')), [541, 543, 545, 547], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(geg, 'wert'), [549, 551, 553], (x) => x.bez, (x) => eur(x.wert));
    const pkw = nachArt(geg, 'pkw');
    reihen(pkw.length || !zahl(bv.kfz) ? pkw : [{ bez: 'Fahrzeuge des Betriebs (Sammelangabe)', wert: bv.kfz }], [557], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(geg, 'lkw'), [559], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(geg, 'anhaenger'), [561], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(geg, 'motorrad'), [563], (x) => x.bez, (x) => eur(x.wert));

    // ----- Seite 18: 4 C, Forderungen
    reihen(nachArt(ford, 'lv'), [568, 570], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(ford, 'rente'), [572, 574], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(ford, 'kv'), [576], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(ford, 'versicherung'), [578, 580], (x) => x.bez, (x) => eur(x.wert));
    reihen(kunden, [582, 584, 586], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(ford, 'steuer'), [588], (x) => x.bez, (x) => eur(x.wert));
    reihen(nachArt(ford, 'sonstige'), [592, 594, 596], (x) => x.bez, (x) => eur(x.wert));
    reihen(ford.filter((x) => ['lohn', 'erbe'].includes(x.art)), [598, 600], (x) => x.bez, (x) => eur(x.wert));

    // ----- Seite 19: 4 D, Grundstuecke (Lage, Grundbuch, Anteil, Wert)
    grund.slice(0, 3).forEach((x, i) => {
      const fd = 602 + 4 * i;
      set(fd, zeile(x.lage, x.art)); set(fd + 1, zeile(x.grundbuchamt, x.gemarkung, x.blatt ? 'Blatt ' + x.blatt : ''));
      set(fd + 2, x.anteil); set(fd + 3, eur(x.wert));
    });

    // ----- Seiten 20, 21, 23: 4 E Beteiligungen, 4 F sonstiges Vermoegen, 4 J Verpflichtungen
    set('642', v.beteiligungen);
    reihen(sonst, [674, 676, 678, 680], (x) => x.bez, (x) => eur(x.wert));
    verpfl.slice(0, 3).forEach((x, i) => { set(722 + 3 * i, x.art); set(723 + 3 * i, eur(x.betrag)); set(724 + 3 * i, x.mit); });

    // ----- Seite 25: Anlage 5, Aussenstaende (je Spalte: Nr., Schuldner, Grund, Hauptforderung, ...)
    kunden.slice(0, 10).forEach((x, i) => { const fd = 747 + 10 * i; set(fd, String(i + 1)); set(fd + 1, x.bez); set(fd + 3, eur(x.wert)); });
    return w;
  }

  // ============================================================
  // 2. Antrag auf Erteilung der Restschuldbefreiung
  // ============================================================
  function rsb(a) {
    const { w, set } = sammler();
    const p = a.person, g = a.gericht, f = a.rsbFrueher;
    const K = (n) => 'Kontrollkästchen' + n;
    set('Text1', g.strasse); set('Text2', g.plzOrt || g.ort); set('Text3', g.az);
    set('Text4', p.name); set('Text5', p.vorname); set('Text6', p.geburtsname);
    set('Text7', datum(p.geburtsdatum)); set('Text8', p.geburtsort);
    set('Text9', [p.strasse, plzOrt(p)].filter(Boolean).join('\n'));
    if (f.gestellt === 'nein') set(K(1), true);
    if (f.gestellt === 'ja') {
      set(K(2), true); set('Text10', f.gestelltAngaben);
      if (f.ergebnis === 'erteilt') { set(K(3), true); set('Text11', f.ergebnisAngaben); }
      if (f.ergebnis === 'versagt') {
        set(K(4), true); set('Text12', f.ergebnisAngaben);
        if (f.versagungsgrund) set(K(f.versagungsgrund), true);
      }
    }
    set('Text13', ortDatum(a));
    return w;
  }
  const VERSAGUNGSGRUENDE = [['5', 'Verurteilung wegen Insolvenzstraftat (§ 297 InsO)'], ['6', 'Verletzung der Auskunfts-/Mitwirkungspflichten (§ 290 Abs. 1 Nr. 5)'],
    ['7', 'Unrichtige oder unvollständige Angaben (§ 290 Abs. 1 Nr. 6)'], ['8', 'Verletzung der Erwerbsobliegenheit (§ 290 Abs. 1 Nr. 7)'],
    ['9', 'Obliegenheitsverletzung in der Abtretungsfrist (§ 296)'], ['10', 'Nachträglich bekannt gewordener Versagungsgrund']];

  // ============================================================
  // 3. Antrag auf Verfahrenskostenstundung (gescannter Vordruck)
  // ============================================================
  function vks(a) {
    const { w, set } = sammler();
    const p = a.person, s = a.stundung, eh = a.ehegatte;
    set('aktenzeichen', a.gericht.az);
    set('name', p.name); set('vorname', p.vorname); set('strasse', p.strasse); set('plz_ort', plzOrt(p));
    set('cb_unterlagen', true);
    // der Vordruck kennt nur die beiden Ja-Kaestchen: ein ausdrueckliches Nein wird neben das leere Kaestchen geschrieben
    if (s.dritte === 'nein') set('dritte_nein', 'Nein');
    if (s.dritte === 'voll') { set('cb_dritte', true); set('cb_dritte_voll', true); }
    if (s.dritte === 'teil') { set('cb_dritte', true); set('cb_dritte_teil', true); set('dritte_betrag', eur(s.dritteBetrag)); }
    set('cb_verm_unterlagen', true);
    set('cb_rsb_beigefuegt', a.antrag.rsb);
    set('ort_datum', ortDatum(a));
    // Tag der Heirat: aus der Akte – oder so, wie er im Antrag von Hand in das Feld geschrieben wurde
    const ov = a.overrides || {}, vonHand = (ov.vinso || {})['Textfeld 40'] || (ov.antrag || {})['18'] || (ov.antrag || {})['19'] || '';
    const verheiratet = ['verheiratet', 'getrennt', 'lebenspartnerschaft'].includes(p.familienstand);
    if (verheiratet || eh.eheschliessung || (vonHand && !p.familienstand)) {
      set('ehe_datum', datum(eh.eheschliessung) || (verheiratet ? datum(p.familienstandSeit) : '') || String(vonHand).trim());
      set('ehe_trennung', datum(eh.trennung));
      set('ehe_netto', eur(eh.netto) ? eur(eh.netto) + ' EUR' : '');
      set('ehe_vermoegen', eh.vermoegen); set('ehe_verpflichtungen', eh.verpflichtungen);
      set('ehe_verpfl_grund', eh.verpflGrund); set('ehe_schulden', eh.schulden); set('ehe_schuldgrund', eh.schuldgrund);
      if (eh.eheSchulden === 'ganz') set('cb_schulden_ganz', true);
      if (eh.eheSchulden === 'teilweise') { set('cb_schulden_teilweise', true); set('schulden_lfd_nr', eh.eheSchuldenNr); }
      if (eh.eheSchulden === 'nicht') set('cb_schulden_nicht', true);
      set('umstaende', eh.umstaende);
      set('ort_datum2', ortDatum(a));
    }
    return w;
  }

  // ============================================================
  // 4. Erklaerung ueber die persoenlichen und wirtschaftlichen Verhaeltnisse
  // ============================================================
  function erklaerung(a) {
    const { w, set } = sammler();
    const p = a.person, g = a.gericht, v = a.vermoegen, ek = a.einkommen, wo = a.wohnen;
    const alleNein = !!ek.vollstaendig, vermNein = !!v.vollstaendig;
    set('gericht', zeile(g.ort ? 'Amtsgericht ' + g.ort : '', g.az));
    set('a_name', zeile(zeile(p.name, p.vorname), p.geburtsname ? 'geb. ' + p.geburtsname : ''));
    set('a_beruf', p.taetigAls || (p.erwerbslos ? 'erwerbslos' : '') || p.berufErlernt);
    set('a_geburtsdatum', datum(p.geburtsdatum));
    set('a_familienstand', label(FAMILIENSTAND, p.familienstand).replace('eingetragene ', 'eingetr. '));
    set('a_anschrift', zeile(p.strasse, plzOrt(p)));
    set('a_telefon', p.mobil || p.telefon);

    // D: Angehoerige
    (a.unterhalt || []).slice(0, 5).forEach((u, i) => {
      const k = `d${i + 1}_`;
      set(k + 'name', zeile(u.name, u.anschrift)); set(k + 'geb', datum(u.geb)); set(k + 'verh', u.verhaeltnis);
      if (u.art === 'bar') set(k + 'betrag', eur(u.betrag));
      if (u.einnahmen === 'nein') set(k + 'ein_nein', true);
      if (u.einnahmen === 'ja') { set(k + 'ein_ja', true); set(k + 'ein_betrag', eur(u.einnahmenBetrag)); }
    });

    // E: Bruttoeinnahmen
    const L = leistungen(a);
    const b = (art) => (L[art] ? L[art].betrag : 0);
    const e1 = {
      nichtselbst: zahl(ek.arbeit.brutto) || zahl(ek.arbeit.netto) || 0,
      selbst: 0, vermietung: b('miete'), kapital: b('zinsen'), kindergeld: b('kindergeld'), wohngeld: b('wohngeld'),
      unterhalt: b('unterhalt'), rente: b('rente') + b('versorgung') + b('betriebsrente') + b('privatrente') + b('bu') + b('hinterbliebene'),
      alg: b('alg1'), alg2: b('alg2'), krankengeld: b('krankengeld'), elterngeld: b('elterngeld'),
    };
    Object.keys(e1).forEach((k) => {
      if (e1[k]) { set(`e1_${k}_ja`, true); set(`e1_${k}_betrag`, eur(e1[k])); } else if (alleNein) set(`e1_${k}_nein`, true);
    });
    // F: Abzuege vom Lohn (aus dem Lohnnachweis)
    if (zahl(ek.arbeit.steuern)) { set('f1_steuern', 'Lohnsteuer, Solidaritätszuschlag, Kirchensteuer'); set('f1_steuern_betrag', eur(ek.arbeit.steuern)); }
    if (zahl(ek.arbeit.sozial)) { set('f1_sv', 'Kranken-, Pflege-, Renten- und Arbeitslosenversicherung'); set('f1_sv_betrag', eur(ek.arbeit.sozial)); }
    const andere = ['sozialhilfe', 'fortlaufend', 'oeffentlich'].filter((k) => L[k] && L[k].betrag)
      .map((k) => [zeile(label(LEISTUNGEN, k), L[k].stelle.join(', '), 'monatlich'), L[k].betrag]);
    if (zahl(ek.arbeit.weihnachtsgeld)) andere.push(['Weihnachtsgeld, jährlich', zahl(ek.arbeit.weihnachtsgeld)]);
    if (zahl(ek.arbeit.urlaubsgeld)) andere.push(['Urlaubsgeld, jährlich', zahl(ek.arbeit.urlaubsgeld)]);
    if (andere.length) {
      set('e2_ja', true);
      andere.slice(0, 2).forEach(([text, betrag], i) => { set(`e2_text${i + 1}`, text); set(`e2_betrag${i + 1}`, eur(betrag)); });
    } else if (alleNein) set('e2_nein', true);

    // G: Vermoegenswerte
    const block = (key, eintraege, text, wert) => {
      if (eintraege.length) {
        set(`g_${key}_ja`, true);
        set(`g_${key}_text`, eintraege.map(text).join('; '));
        set(`g_${key}_wert`, eintraege.map((x) => eur(wert(x))).filter(Boolean).join('\n'));
      } else if (vermNein) set(`g_${key}_nein`, true);
    };
    const geg = v.gegenstaende || [], ford = v.forderungen || [];
    block('konten', v.konten || [], (k) => zeile(label(KONTOARTEN, k.art || 'giro'), k.bank, k.nr), (k) => k.stand);
    block('grund', v.grundstuecke || [], (x) => zeile(x.art, x.lage, x.anteil), (x) => x.wert);
    block('kfz', geg.filter((x) => ['pkw', 'lkw', 'anhaenger', 'motorrad'].includes(x.art)), (x) => x.bez, (x) => x.wert);
    const bar = geg.filter((x) => x.art === 'wert').map((x) => ({ bez: x.bez, wert: x.wert }));
    if (zahl(v.kasse)) bar.unshift({ bez: 'Bargeld', wert: v.kasse });
    block('bargeld', bar, (x) => x.bez, (x) => x.wert);
    block('lv', ford.filter((x) => ['lv', 'rente'].includes(x.art)), (x) => x.bez, (x) => x.wert);
    block('sonst', ford.filter((x) => !['lv', 'rente'].includes(x.art)).map((x) => ({ bez: zeile(label(FORDERUNGEN, x.art), x.bez), wert: x.wert }))
      .concat(v.sonstiges || []), (x) => x.bez, (x) => x.wert);

    // H: Wohnkosten
    set('h_groesse', wo.qm); set('h_zimmer', wo.zimmer); set('h_personen', wo.personen);
    if (zahl(wo.kalt)) {
      const gesamt = (zahl(wo.kalt) || 0) + (zahl(wo.heizung) || 0) + (zahl(wo.neben) || 0);
      set('h4_ja', true); set('h4_miete', eur(wo.kalt)); set('h4_heizung', eur(wo.heizung)); set('h4_neben', eur(wo.neben));
      set('h4_gesamt', eur(gesamt)); set('h4_selbst', eur(wo.selbst));
    }

    // I: sonstige Zahlungsverpflichtungen
    (a.verpflichtungen || []).slice(0, 3).forEach((x, i) => {
      const selbst = (zahl(x.betrag) || 0) - (zahl(x.mit) || 0);
      set(`i${i + 1}_text`, x.art); set(`i${i + 1}_rest`, eur(x.rest)); set(`i${i + 1}_belastung`, eur(x.betrag)); set(`i${i + 1}_selbst`, eur(selbst));
    });
    set('k_ort_datum', ortDatum(a));
    return w;
  }

  // ============================================================
  // 5. Antrag Verbraucherinsolvenz (amtlicher Vordruck 1/2021): Hauptblatt und Anlagen 1 bis 7 C, 32 Seiten
  //    x = { fm: Felder des Vordrucks, plan: Rechnung des Schuldenbereinigungsplans, buero: Briefkopf der Akte }
  //    Kaestchen mit gleichem Namen tragen im Schluessel ihre Stelle: "Kontrollkästchen 23#2" (siehe server.py, gruppen)
  // ============================================================
  function vinso(a, e, x) {
    const { w, set } = sammler();
    x = x || {};
    const p = a.person, an = a.antrag, g = a.gericht, v = a.vermoegen, ek = a.einkommen, ar = ek.arbeit, wo = a.wohnen, f = a.rsbFrueher || {};
    const kz = x.buero || e.kanzlei || {}, pr = x.plan || null, felder = (x.fm && x.fm.felder) || [];
    const T = (n, wert) => set('Textfeld ' + n, wert);
    const K = (n, i) => set('Kontrollkästchen ' + n + (i ? '#' + i : ''), true);
    const name = voll(p), gl = glListe(a), uh = a.unterhaltKeine ? [] : (a.unterhalt || []).filter((u) => String(u.name || '').trim());
    const hausnr = (str) => { const m = /^(.*?)[\s,]+(\d+\s?[a-zA-Z]?(?:\s?[-\/]\s?\d+\s?[a-zA-Z]?)?)$/.exec(String(str || '').trim()); return m ? [m[1], m[2]] : [String(str || '').trim(), '']; };
    const plzUndOrt = (t) => { const m = /^(\d{4,5})\s+(.*)$/.exec(String(t || '').trim()); return m ? [m[1], m[2]] : ['', String(t || '').trim()]; };
    const od = ortDatum(a), tag = antragTag(a);
    const vertreten = !!(an.bevollmaechtigt && (kz.name || kz.berater));
    const planArt = pr && pr.zeilen.length ? pr.art : '';

    // ----- Name im Kopf jeder Anlage, Ort und Datum
    [24, 69, 84, 97, 99, 151, 153, 196, 215, 234, 256, 272, 277, 347, 364, 394, 421, 634, 748, 1002, 1230, 1233].forEach((n) => T(n, name));
    [22, 98, 150, 152, 633].forEach((n) => T(n, od));

    // ----- Hauptblatt
    T(1, name); T(2, p.strasse); T(3, plzOrt(p)); T(4, p.telefon || p.mobil);
    if (vertreten) T(5, zeile(kz.berater, kz.berater ? '' : kz.name));
    T(16, g.ort);
    if (an.rsb) K(1, 1);
    if (f.gestellt === 'nein') K(2, 1);
    if (f.gestellt === 'ja') {
      K(2, 2); T(17, f.gestelltAngaben);
      if (f.ergebnis === 'erteilt') { K(3, 1); T(18, f.ergebnisAngaben); }
      if (f.ergebnis === 'versagt') {
        K(3, 2); T(19, f.ergebnisAngaben);
        const grund = { 5: 4, 6: 5, 7: 6, 8: 7, 9: 10, 10: 11 }[f.versagungsgrund];
        if (grund) K(grund);
      }
    }
    if (an.rsb) K(15);
    if (planArt === 'raten' || planArt === 'einmal') K(16);
    if (planArt === 'null') K(17);
    K(21);

    // ----- Anlage 1: Personalbogen
    const [str, nr] = hausnr(p.strasse);
    T(25, p.name); T(27, p.vorname); T(28, p.geburtsname); T(29, p.fruehererName); T(30, datum(p.geburtsdatum)); T(31, p.geburtsort);
    T(32, str); T(33, nr); T(34, p.plz); T(35, p.ort); T(36, p.telefon); T(37, p.mobil); T(38, p.telefax); T(39, p.email);
    const anrede = (a.gerichtBrief || {}).anrede;
    if (anrede === 'herr') K(22, 1);
    if (anrede === 'frau') K(22, 2);
    const seit = datum(p.familienstandSeit);
    ({ ledig: () => K(23, 1), verheiratet: () => { K(23, 2); T(40, seit); }, lebenspartnerschaft: () => { K(23, 3); T(41, seit); },
      geschieden: () => { K(23, 4); T(43, seit); }, getrennt: () => { K(23, 5); T(44, seit); }, verwitwet: () => { K(23, 6); T(45, seit); } }[p.familienstand] || (() => {}))();
    const jahre = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); if (!m) return null; const h = new Date(); return h.getFullYear() - +m[1] - (h.getMonth() + 1 < +m[2] || (h.getMonth() + 1 === +m[2] && h.getDate() < +m[3]) ? 1 : 0); };
    if (uh.length) {
      K(24, 2); T(46, String(uh.length));
      if (uh.every((u) => jahre(u.geb) !== null)) T(47, String(uh.filter((u) => jahre(u.geb) < 18).length));
    } else if (a.unterhaltKeine) K(24, 1);
    T(48, p.berufErlernt); T(49, p.taetigAls);
    if (p.selbstAls) { K(25, 2); T('49a', p.selbstAls); }
    if (a.insolvenz.arbeitsverbindlichkeiten === 'ja') K(26, 2);
    if (a.insolvenz.arbeitsverbindlichkeiten === 'nein') K(26, 1);
    const L = leistungen(a);
    if (p.erwerbslos) {
      K(29);
      if (L.rente || L.versorgung) K(30, 1); else if (L.alg1 || L.alg2) K(30, 2);
    } else if (ar.firma || zahl(ar.netto)) K(27);
    if (vertreten) {
      const [ks, kn] = hausnr(kz.strasse), [kp, ko] = plzUndOrt(kz.plzOrt);
      T(55, kz.berater || kz.name); T(59, kz.berater ? kz.name : ''); T(60, ks); T(61, kn); T(62, kp); T(63, ko);
      T(64, kz.telefon); T(65, kz.telefax); T(66, kz.email); T(67, a.az);
    }

    // ----- Anlage 2: Bescheinigung der geeigneten Person oder Stelle (unterschreibt die Stelle; Scheitern traegt sie selbst ein)
    if (kz.name || kz.berater) {
      const [ks, kn] = hausnr(kz.strasse), [kp, ko] = plzUndOrt(kz.plzOrt);
      T(70, kz.name || kz.berater); T(71, ks); T(72, kn); T(73, kp); T(74, ko); T(75, kz.name ? kz.berater : '');
      T(83, zeile(ko, tag));          // Ort und Datum der Bescheinigung: Sitz der Stelle
      if (/^\s*(Rechtsanw|Fachanw)/i.test(kz.berater || '')) { K(32, 2); set('Kontrollkästchen 32a#1', true); }
      const zweit = gl.map((q) => q.zweit).filter(Boolean).sort();
      if (zweit.length) { T(80, datum(zweit[0])); if (zweit.length === gl.length) K(33, 1); }
    }

    // ----- Anlage 4: Vermoegensuebersicht
    const geg = v.gegenstaende || [], ford = v.forderungen || [], grund = v.grundstuecke || [], konten = v.konten || [], sonst = v.sonstiges || [];
    const art = (liste, ...arten) => liste.filter((q) => arten.includes(q.art));
    const wert = (liste, feld) => summe(liste, (q) => q[feld || 'wert']);
    K(39);
    // [Kaestchen, Feld fuer den Wert, vorhanden?, Wert, "nein" nur wenn die Angaben als vollstaendig bestaetigt sind]
    const zeileJaNein = (k, t, hat, betrag, fertig) => { if (hat) { K(k, 1); if (betrag) T(t, eur(betrag)); } else if (fertig) K(k, 2); };
    const fahrzeuge = art(geg, 'pkw', 'lkw', 'anhaenger', 'motorrad'), hausrat = art(geg, 'hausrat', 'wert');
    [[40, 100, zahl(v.kasse) > 0, zahl(v.kasse)], [41, 102, konten.length > 0, wert(konten, 'stand')], [42, 104, hausrat.length > 0, wert(hausrat)],
      [43, 106, false, 0], [44, 108, fahrzeuge.length > 0, wert(fahrzeuge)], [45, 110, ford.length > 0, wert(ford)], [46, 112, grund.length > 0, wert(grund)],
      [47, 114, !!String(v.beteiligungen || '').trim(), 0], [48, 116, false, 0], [49, 118, sonst.length > 0, wert(sonst)]]
      .forEach(([k, t, hat, betrag]) => zeileJaNein(k, t, hat, betrag, !!v.vollstaendig));
    const lb = (...arten) => arten.reduce((sum, k) => sum + ((L[k] && L[k].betrag) || 0), 0);
    const lohn = (zahl(ar.netto) || 0) + (zahl(ar.zulagen) || 0) + (zahl(ar.zusatz) || 0);
    [[50, 120, lohn], [51, 122, lb('alg1', 'alg2')], [52, 124, lb('krankengeld')], [53, 126, lb('rente', 'versorgung', 'betriebsrente', 'bu', 'hinterbliebene')],
      [54, 128, lb('privatrente')], [55, 130, lb('sozialhilfe', 'kindergeld', 'elterngeld', 'wohngeld', 'oeffentlich')], [56, 132, lb('unterhalt', 'fortlaufend', 'miete', 'zinsen')]]
      .forEach(([k, t, betrag]) => zeileJaNein(k, t, betrag > 0, betrag, !!ek.vollstaendig));
    const jahr = (zahl(ar.weihnachtsgeld) || 0) + (zahl(ar.urlaubsgeld) || 0);
    zeileJaNein(57, 134, jahr > 0, jahr, !!ek.vollstaendig);
    [58, 59, 60].forEach((k) => { if (ek.vollstaendig) K(k, 2); });
    const natural = uh.filter((u) => u.art !== 'bar'), bar = uh.filter((u) => u.art === 'bar');
    if (uh.length) {
      K(62, 1);
      if (natural.length) { K(63); T(143, String(natural.length)); }
      if (bar.length) { K(64); T(144, String(bar.length)); T(145, eur(summe(bar, (u) => u.betrag))); }
    } else if (a.unterhaltKeine) K(62, 2);
    const miete = zahl(wo.selbst) || ((zahl(wo.kalt) || 0) + (zahl(wo.heizung) || 0) + (zahl(wo.neben) || 0));
    if (miete) { K(65, 1); T(146, eur(miete)); }
    const verpfl = (a.verpflichtungen || []).filter((q) => String(q.art || '').trim() || zahl(q.betrag));
    if (verpfl.length) { K(66, 1); T(147, eur(summe(verpfl, (q) => q.betrag))); }

    // ----- Anlage 5: welche Ergaenzungsblaetter beiliegen (5 A bis 5 K = Kaestchen 72 bis 81)
    const hatEinkommen = lohn > 0 || jahr > 0 || !!ar.firma || Object.keys(L).length > 0;
    K(71);
    [konten.length > 0 || zahl(v.kasse) > 0, geg.length > 0, ford.length > 0, grund.length > 0, !!String(v.beteiligungen || '').trim(), sonst.length > 0, hatEinkommen, false,
      uh.length > 0 || !!miete || verpfl.length > 0, false].forEach((ja, i) => { if (ja) K(72 + i); });

    // ----- 5 A bis 5 F: je Abschnitt ein Feld fuer die Beschreibung und eines fuer die Werte (eine Zeile je Eintrag)
    const block = (liste, tText, tWert, text, betrag, tTag, stichtag) => {
      if (!liste.length) return;
      T(tText, liste.map(text).join('\n')); T(tWert, liste.map((q) => eur(betrag(q)) || '–').join('\n'));
      if (tTag) T(tTag, liste.map((q) => datum(stichtag(q)) || '–').join('\n'));
    };
    const konto = (q) => zeile(q.bank, q.nr), stand = (q) => q.stand, bez = (q) => q.bez, was = (q) => q.wert;
    block(konten.filter((q) => !q.art || q.art === 'giro'), 154, 156, konto, stand, 155, (q) => q.stichtag);
    block(art(konten, 'festgeld'), 157, 159, konto, stand, 158, (q) => q.stichtag);
    block(art(konten, 'spar'), 163, 165, konto, stand, 164, (q) => q.stichtag);
    block(art(konten, 'bauspar'), 166, 168, konto, stand, 167, (q) => q.stichtag);
    block(art(konten, 'sonstige'), 169, 171, konto, stand, 170, (q) => q.stichtag);
    block(art(geg, 'hausrat'), 197, 198, bez, was); block(art(geg, 'wert'), 199, 200, bez, was);
    block(art(geg, 'pkw'), 203, 204, bez, was); block(art(geg, 'lkw'), 205, 206, bez, was);
    block(art(geg, 'anhaenger'), 207, 208, bez, was); block(art(geg, 'motorrad'), 209, 210, bez, was);
    block(art(ford, 'lv'), 216, 217, bez, was); block(art(ford, 'rente'), 218, 219, bez, was); block(art(ford, 'kv'), 220, 221, bez, was);
    block(art(ford, 'versicherung'), 222, 223, bez, was); block(art(ford, 'lohn'), 224, 225, bez, was);
    art(ford, 'steuer').slice(0, 1).forEach((q) => { T(226, q.bez); T(229, eur(q.wert)); });
    block(art(ford, 'sonstige', 'kunden'), 230, 231, bez, was); block(art(ford, 'erbe'), 232, 233, bez, was);
    if (grund.length) {
      T(235, grund.map((q) => zeile(q.lage, q.art)).join('\n')); T(236, grund.map((q) => zeile(q.grundbuchamt, q.gemarkung, q.blatt ? 'Blatt ' + q.blatt : '') || '–').join('\n'));
      T(237, grund.map((q) => q.anteil || '–').join('\n')); T(238, grund.map((q) => eur(q.wert) || '–').join('\n'));
      const bel = grund.filter((q) => zahl(q.belastung));
      if (bel.length) { T(251, bel.map((q) => 'Belastung ' + zeile(q.lage, q.art)).join('\n')); T(254, bel.map((q) => eur(q.belastung)).join('\n')); }
    }
    T(257, v.beteiligungen);
    block(sonst, 275, 276, bez, was);

    // ----- 5 G: laufendes Einkommen. Kaestchen: #1 = nein, #2 = ja
    if (hatEinkommen || ek.vollstaendig) {
      const [as, anr] = ar.hausnr ? [ar.strasse, ar.hausnr] : hausnr(ar.strasse);
      T(278, ar.taetigkeit); T(279, ar.firma); T(280, as); T(281, anr); T(282, ar.plz); T(283, ar.ort); T(284, ar.personalnr);
      const paar = (k, t, betrag) => { if (zahl(betrag)) { K(k, 2); T(t, eur(betrag)); } else if (ek.vollstaendig) K(k, 1); };
      paar(92, 286, ar.netto); paar(93, 288, ar.zulagen); paar(94, 290, ar.zusatz); paar(95, 292, ar.weihnachtsgeld); paar(96, 294, ar.urlaubsgeld);
      paar(97, 296, ''); paar(98, 300, '');
      const LL = Object.assign({}, L);
      if (LL.elterngeld) {          // Elterngeld hat keine eigene Zeile: sonstige Leistungen aus oeffentlichen Kassen
        const o = LL.oeffentlich || { stelle: [], betrag: 0 };
        LL.oeffentlich = { stelle: o.stelle.concat(LL.elterngeld.stelle.map((q) => 'Elterngeld: ' + q)), betrag: o.betrag + LL.elterngeld.betrag };
      }
      // [Kaestchen, Feld fuer die auszahlende Stelle, Feld fuer den Betrag]
      const G5 = { rente: [99, 3011, 302], versorgung: [101, 3012, 304], betriebsrente: [103, 3013, 306], fortlaufend: [105, 3014, 308], privatrente: [107, 3015, 310],
        unterhalt: [109, 311, 313], alg1: [110, 314, 316], alg2: [112, 317, 319], krankengeld: [114, 320, 322], sozialhilfe: [116, 323, 325], wohngeld: [118, 326, 328],
        kindergeld: [120, 329, 331], bu: [122, 332, 334], hinterbliebene: [124, 335, 337], oeffentlich: [126, 338, 340], miete: [128, 341, 343], zinsen: [132, 344, 346] };
      Object.keys(G5).forEach((k) => {
        const [kn, ts, tb] = G5[k], q = LL[k];
        if (q) { K(kn, 2); T(ts, q.stelle.join('\n')); T(tb, eur(q.betrag)); } else if (ek.vollstaendig) K(kn, 1);
      });
    }

    // ----- 5 J: Unterhalt, Wohnkosten, weitere Verpflichtungen
    uh.slice(0, 5).forEach((u, i) => {
      T(365 + 4 * i, zeile(u.name, u.geb ? 'geb. ' + datum(u.geb) : '', u.anschrift)); T(366 + 4 * i, u.verhaeltnis);
      if (u.art === 'natural') K(141 + 2 * i, 1);
      if (u.art === 'bar') { K(141 + 2 * i, 2); T(367 + 4 * i, eur(u.betrag)); }
      if (u.einnahmen === 'nein') K(142 + 2 * i, 1);
      if (u.einnahmen === 'ja') { K(142 + 2 * i, 2); T(368 + 4 * i, eur(u.einnahmenBetrag)); }
      if (u.einnahmen === 'unbekannt') K(142 + 2 * i, 3);
    });
    const kalt = zahl(wo.kalt) || 0, neben = (zahl(wo.heizung) || 0) + (zahl(wo.neben) || 0);
    T(385, wo.qm); T(386, eur(wo.kalt)); if (neben) T(387, eur(neben)); if (kalt + neben) T(388, eur(kalt + neben));
    T(389, eur(wo.selbst)); T(390, eur(wo.mitbewohner));
    if (verpfl.length) {
      T(391, verpfl.map((q) => q.art || '–').join('\n')); T(392, verpfl.map((q) => eur(q.betrag) || '–').join('\n')); if (verpfl.some((q) => zahl(q.mit))) T(393, verpfl.map((q) => eur(q.mit) || '–').join('\n'));
    }

    // ----- Tabellen: die Felder einer Spalte tragen im Vordruck denselben Hinweistext; von oben nach unten ist das die Zeile
    const spalte = (seiten, text, typ) => felder.filter((q) => seiten.includes(q.p) && q.t === (typ || 'T') && q.l === text)
      .sort((q, r) => q.p - r.p || q.r[1] - r.r[1] || q.r[0] - r.r[0]).map((q) => q.n);
    const tabelle = (seiten, spalten, zeilen) => {
      const sp = spalten.map(([text, , typ]) => spalte(seiten, text, typ));
      zeilen.forEach((z, i) => spalten.forEach(([, wertVon], k) => { if (sp[k][i] !== undefined) set(sp[k][i], wertVon(z, i)); }));
      return sp[0].length;
    };
    const kurz = (q) => zeile(q.name, q.ort);
    const forderung = [['Hauptforderung in Euro', (q) => eur(q.haupt)], ['Zinsen, Höhe in Euro', (q) => eur(q.zinsen)],
      ['Zinsen, berechnet zum (Datum)', (q) => (zahl(q.zinsen) ? datum(q.zinsenBis) : '')], ['Kosten in Euro', (q) => eur(q.kosten)]];
    // ----- Anlage 6: Glaeubiger- und Forderungsverzeichnis (26 Zeilen)
    tabelle([23, 24], [['lfd. Nr. des Gläubigers im SB-Plan AT', (q, i) => String(i + 1)], ['Name/Kurzbeschreibung des Gläubigers', kurz], ...forderung,
      ['Forderungsgrund', (q) => zeile(q.grund, q.az ? 'Az. ' + q.az : '')], ['Summe aller Forderungen des Gläubigers in Euro', (q) => eur(glSumme(q))],
      ['Nahestehende Person', (q) => !!q.nahestehend, 'C'], ['Forderung tituliert', (q) => !!q.tituliert, 'C']], gl);

    // ----- Anlage 7: Schuldenbereinigungsplan, Allgemeiner Teil (9 Glaeubiger)
    T(635, name); T(636, p.strasse); T(637, plzOrt(p)); if (vertreten) T(638, zeile(kz.berater, kz.berater ? '' : kz.name));
    if (planArt) {
      T(642, tag);
      if (planArt === 'null') set('Kontrollkästchen 333', true); else set('Kontrollkästchen 332', true);
      const gesamt = glGesamt(a);
      // je Glaeubiger zwei Spalten: links der Glaeubiger, rechts sein Vertreter
      const links = (text) => felder.filter((q) => [25, 26].includes(q.p) && q.l === text && q.r[0] < 200).sort((q, r) => q.p - r.p || q.r[1] - r.r[1]).map((q) => q.n);
      const rechts = (text) => felder.filter((q) => [25, 26].includes(q.p) && q.l === text && q.r[0] >= 200).sort((q, r) => q.p - r.p || q.r[1] - r.r[1]).map((q) => q.n);
      const sp = { n: links('Name, Vorname bzw. Firma'), s: links('Straße, Hausnummer'), o: links('Postleitzahl, Ort'), z: links('Geschäftszeichen'),
        vn: rechts('Name, Vorname bzw. Firma'), vs: rechts('Straße, Hausnummer'), vo: rechts('Postleitzahl, Ort'),
        su: spalte([25, 26], 'Summe aller Forderungen des Gläubigers in Euro'), an: spalte([25, 26], 'Anteil an der Gesamtverschuldung in Prozent'), nr: spalte([26], 'lfd. Nr.') };
      gl.slice(0, sp.n.length).forEach((q, i) => {
        const vt = q.vt || {};
        set(sp.n[i], q.name); set(sp.s[i], q.strasse); set(sp.o[i], plzOrt(q)); set(sp.z[i], q.az);
        set(sp.vn[i], vt.name || (q.vt ? '' : q.vertreter)); set(sp.vs[i], vt.strasse); set(sp.vo[i], plzOrt(vt));
        set(sp.su[i], eur(glSumme(q)));
        if (gesamt) set(sp.an[i], (glSumme(q) / gesamt * 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
        if (i >= 3) set(sp.nr[i - 3], String(i + 1));
      });
    }

    // ----- Anlage 7 A: Besonderer Teil
    const cent = (c) => eur(c / 100) || '0,00', pz = (q) => (q * 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (planArt === 'raten' || planArt === 'einmal') {
      const raten = planArt === 'raten';
      T(749, tag); T(751, cent(pr.summe)); T(752, cent(pr.gesamt)); T(753, pz(pr.quote)); if (raten) T(754, eur(pr.rate));
      T(1304, raten ? String(pr.laufzeit) : '1'); K(336, raten ? 1 : 2); if (raten) T(755, '05. des Monats');
      T(759, datum(pr.beginn));
      tabelle([27, 28], [['lfd. Nr. des Gläubigers im SB-Plan AT', (z, i) => String(i + 1)], ['Name/Kurzbeschreibung des Gläubigers', (z) => kurz(z.g)],
        ...forderung.map(([text, wertVon]) => [text, (z) => wertVon(z.g)]),
        ['Zahlungsweise und Fälligkeit', () => (raten ? `${pr.laufzeit} Raten monatlich` : 'einmalig')],
        ['Höhe der festen Raten oder EInmalzahlung in Euro', (z) => cent(raten ? z.mtl : z.gesamt)],
        ['Summe aller Zahlungen auf die Forderung in Euro', (z) => cent(z.gesamt)],
        ['Regulierungsquote auf die Forderung in Euro', (z) => (z.forderung ? pz(z.gesamt / z.forderung) : '')],
        ['Forderung gesichert', (z) => !!String(z.g.sicherheit || '').trim(), 'C']], pr.zeilen);
    }
    if (planArt === 'null') {
      T(1003, tag); T(1005, cent(pr.summe)); T(1006, eur(pr.pf) || '0,00'); T(1305, String(pr.laufzeit)); K(361, 1); T(1007, '05. des Monats');
      T(1009, datum(pr.beginn)); set('Kontrollkästchen 362', true);
      tabelle([29, 30], [['lfd. Nr. des Gläubigers im SB-Plan AT', (z, i) => String(i + 1)], ['Name/Kurzbeschreibung des Gläubigers', (z) => kurz(z.g)],
        ...forderung.map(([text, wertVon]) => [text, (z) => wertVon(z.g)]),
        ['Anteil der Forderung am Zahlbetrag in Prozent', (z) => pz(z.anteil)],
        ['Forderung gesichert', (z) => !!String(z.g.sicherheit || '').trim(), 'C']], pr.zeilen);
    }
    return w;
  }
  // Wie viele Glaeubiger der amtliche Vordruck fasst (Anlage 6 / Anlage 7 / Anlage 7 A); darueber braucht es Ergaenzungsblaetter
  const VINSO_PLATZ = { anlage6: 26, anlage7: 9, anlage7a: 22 };

  // ============================================================
  // Vollstaendige Glaeubigerliste als eigene Tabelle
  // ============================================================
  // Anlage 1A fasst 10 Gläubiger: für jeden weiteren Zehnerblock die Werte einer zusätzlichen Seite (gleiche Feldnamen wie die erste)
  function mehr1A(a, e, fid) {
    if (!['antrag', 'antragJp'].includes(fid) || a.antrag.verzeichnis === '1B') return null;
    const alle = glListe(a);
    if (alle.length <= 10) return null;
    const erstes = fid === 'antrag' ? 46 : 42, seiten = [];
    for (let k = 10; k < alle.length; k += 10) {
      const w = (fid === 'antrag' ? antrag : antragJp)(Object.assign({}, a, { glaeubiger: alle.slice(k, k + 10) }), e);
      alle.slice(k, k + 10).forEach((x, i) => { w[String(erstes + 9 * i)] = String(k + i + 1); });
      seiten.push(w);
    }
    return { anker: String(erstes), seiten };
  }

  function glaeubigerliste(a, e) {
    const gl = glListe(a);
    const kz = (e && e.kanzlei) || {};
    return {
      titel: 'Gläubiger- und Forderungsverzeichnis',
      unter: [a.verfahren === 'kapital' && a.firma && a.firma.name ? zeile(a.firma.name, a.firma.strasse, plzOrt(a.firma))
        : zeile(voll(a.person), a.person.geburtsdatum ? 'geb. ' + datum(a.person.geburtsdatum) : '', a.person.strasse, plzOrt(a.person)),
        zeile(a.az ? 'Aktenzeichen ' + a.az : '', 'Stand ' + datum(new Date().toISOString()))],
      kopf: ['Nr.', 'Gläubiger, Anschrift', 'Aktenzeichen des Gläubigers', 'Forderungsgrund', 'Hauptforderung EUR', 'Zinsen EUR', 'Kosten EUR', 'Gesamt EUR', 'Titel', 'Sicherheit'],
      breiten: [3, 19, 10, 13, 9, 7, 7, 9, 4, 12],
      rechts: [4, 5, 6, 7],
      zeilen: gl.map((g, i) => [i + 1, glAnschrift(g, true), g.az || '', g.grund || '', eur(g.haupt), eur(g.zinsen), eur(g.kosten), eur(glSumme(g)), g.tituliert ? 'ja' : '', g.sicherheit || '']),
      summe: ['', `Summe (${gl.length} Gläubiger)`, '', '', eur(summe(gl, (g) => g.haupt)), eur(summe(gl, (g) => g.zinsen)), eur(summe(gl, (g) => g.kosten)), eur(glGesamt(a)), '', ''],
      fuss: zeile(kz.name, kz.strasse, kz.plzOrt),
    };
  }

  // Seitenbezeichnungen fuer die Formularansicht
  const SEITEN = {
    antrag: ['Antrag', 'Fragebogen 1: Person', 'Fragebogen 2: Insolvenz', 'Fragebogen 3: Geschäftsbetrieb', 'Fragebogen 4–6: Anlagen, Versicherung',
      'Anlage 1A: Gläubigerverzeichnis', 'Anlage 1B: qualifiziertes Verzeichnis (1)', 'Anlage 1B (2)', 'Anlage 1B (3)', 'Anlage 1B (4)',
      'Anlage 2: Geschäftliche Angaben (1)', 'Anlage 2 (2)', 'Anlage 3: Abtretungserklärung', 'Anlage 4: Vermögensübersicht (1)', 'Anlage 4 (2)', 'Anlage 4 (3)',
      'Anlage 5: Vermögensverzeichnis', '5 A: Konten, Wertpapiere', '5 B: Hausrat, Fahrzeuge', '5 C: Forderungen, Erbfälle', '5 D: Grundstücke',
      '5 E: Beteiligungen', '5 F: Sonstiges Vermögen', '5 G: Einkommen (ältere Fassung)', '5 G: Einkommen (1)', '5 G: Einkommen (2)', '5 G: Einkommen (3)',
      '5 H: Sicherungsrechte', '5 J: Verpflichtungen', '5 K: Schenkungen', 'Anlage 6: Außenstände', 'Anlage 7: Aufträge'],
    antragJp: ['Antrag', 'Fragebogen 1: Gesellschaft', 'Fragebogen 2: Insolvenz, Gründung', 'Fragebogen 3: Geschäftsbetrieb', 'Fragebogen 3–5: Räume, Verzeichnis, Anlagen',
      'Fragebogen 6: Versicherung', 'Anlage 1A: Gläubigerverzeichnis', 'Anlage 1B: qualifiziertes Verzeichnis (1)', 'Anlage 1B (2)', 'Anlage 1B (3)', 'Anlage 1B (4)',
      'Anlage 2: Betriebliche Angaben (1)', 'Anlage 2 (2)', 'Anlage 3: Vermögensübersicht', 'Anlage 4: Vermögensverzeichnis', '4 A: Konten, Wertpapiere',
      '4 B: Betriebliches Vermögen, Fahrzeuge', '4 C: Forderungen', '4 D: Grundstücke', '4 E: Beteiligungen', '4 F: Immaterielles, Sonstiges', '4 H: Sicherungsrechte',
      '4 J: Verpflichtungen', '4 K: Schenkungen', 'Anlage 5: Außenstände', 'Anlage 6: Auftragsbestand'],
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
    zahl, eur, datum, summe, zeile, voll, plzOrt, glSumme, glListe, glGesamt, label, ortDatum,
    FAMILIENSTAND, LEISTUNGEN, KONTOARTEN, GEGENSTAENDE, FORDERUNGEN, GL_KATEGORIEN, VERSAGUNGSGRUENDE, SEITEN, EIGENSCHAFT,
    formulare: { antrag, antragJp, rsb, vks, erklaerung, vinso }, VINSO_PLATZ, mehr1A,
    glaeubigerliste,
    gleicheForderung, findeForderung, alsBrief, ordneBriefe, uebernimmDaten, verjaehrung, namePasst,
  };
})();
