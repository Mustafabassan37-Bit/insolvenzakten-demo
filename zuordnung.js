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
  const ortDatum = (a) => zeile(a.antrag.ort || a.person.ort, datum(a.antrag.datum));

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
    ['sonstige', 'Sonstiger Zahlungsanspruch'], ['erbe', 'Anspruch aus Erbfall']];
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
    set('vom', datum(an.datum));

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
    reihen(nachArt(ford, 'sonstige'), [626, 628], (x) => x.bez, (x) => eur(x.wert));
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
    if (['verheiratet', 'getrennt', 'lebenspartnerschaft'].includes(p.familienstand)) {
      set('ehe_datum', datum(eh.eheschliessung || p.familienstandSeit));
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
  // Vollstaendige Glaeubigerliste als eigene Tabelle
  // ============================================================
  function glaeubigerliste(a, e) {
    const gl = glListe(a);
    const kz = (e && e.kanzlei) || {};
    return {
      titel: 'Gläubiger- und Forderungsverzeichnis',
      unter: [zeile(voll(a.person), a.person.geburtsdatum ? 'geb. ' + datum(a.person.geburtsdatum) : '', a.person.strasse, plzOrt(a.person)),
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
    rsb: ['Antrag', 'Erklärungen'],
    vks: ['Antrag', 'Zusatzerklärung Verheiratete'],
    erklaerung: ['A–D: Person, Unterhalt', 'E: Einnahmen', 'F–G: Abzüge, Vermögen', 'H–K: Wohnen, Verpflichtungen'],
  };

  return {
    zahl, eur, datum, summe, zeile, voll, plzOrt, glSumme, glListe, glGesamt, label, ortDatum,
    FAMILIENSTAND, LEISTUNGEN, KONTOARTEN, GEGENSTAENDE, FORDERUNGEN, GL_KATEGORIEN, VERSAGUNGSGRUENDE, SEITEN,
    formulare: { antrag, rsb, vks, erklaerung },
    glaeubigerliste,
  };
})();
