'use strict';
/* Insolvenzberater-Dashboard: Oberflaeche. Daten kommen vom lokalen Server (server.py). */

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { akten: [], einst: {}, formulare: [], ki: {} };
const STATUS = [['aufnahme', 'Aufnahme'], ['unterlagen', 'Unterlagen fehlen'], ['bearbeitung', 'In Bearbeitung'],
  ['fertig', 'Antrag fertig'], ['eingereicht', 'Eingereicht'], ['eroeffnet', 'Verfahren eröffnet']];
const TABS = [['person', 'Person & Gericht'], ['insolvenz', 'Insolvenz & Betrieb'], ['glaeubiger', 'Gläubiger'],
  ['vermoegen', 'Vermögen'], ['einkommen', 'Einkommen & Ausgaben'], ['formulare', 'Formulare']];
const FORM_KURZ = { antrag: 'Insolvenzantrag', rsb: 'RSB-Antrag', vks: 'Verfahrenskostenstundung', erklaerung: 'Erklaerung-Verhaeltnisse' };
let K = { wurzel: null, speichern: () => {} };          // woran die Eingabefelder der aktuellen Ansicht haengen
const FA = { fid: null, zoom: 1.5, auto: {} };          // Zustand der Formularansicht
const offeneGl = new Set();

// ---------------------------------------------------------------- Daten
function neueAkte() {
  const st = S.einst.standard || {};
  return {
    az: '', status: 'aufnahme', notiz: '',
    gericht: { ort: st.gerichtOrt || '', strasse: st.gerichtStrasse || '', plzOrt: st.gerichtPlzOrt || '', az: '' },
    person: { name: '', vorname: '', geburtsname: '', fruehererName: '', geburtsdatum: '', geburtsort: '', strasse: '', plz: '', ort: '',
      telefon: '', telefax: '', mobil: '', email: '', familienstand: '', familienstandSeit: '', berufErlernt: '',
      taetigAls: '', selbstAls: '', selbstVon: '', selbstBis: '', erwerbslos: false, firma: '' },
    ehegatte: { eheschliessung: '', trennung: '', netto: '', vermoegen: '', verpflichtungen: '', verpflGrund: '', schulden: '', schuldgrund: '',
      eheSchulden: '', eheSchuldenNr: '', umstaende: '' },
    antrag: { ort: st.ort || '', datum: '', rsb: true, abtretung: true, stundung: true, bevollmaechtigt: true, unterlagen: '', verzeichnis: '1A' },
    rsbFrueher: { gestellt: '', gestelltAngaben: '', ergebnis: '', ergebnisAngaben: '', versagungsgrund: '' },
    stundung: { dritte: '', dritteBetrag: '' },
    insolvenz: { grund: '', ursachen: '', taetig: '', anwalt: false, steuerberater: false, arbeitsverbindlichkeiten: '' },
    betrieb: { name: '', anschrift: '', zweig: '', hr: '', hrNr: '', alter: '', besteht: '', mitarbeiter: '', azubis: '', keineMitarbeiterSeit: '',
      sv: '', svRueckstand: '', svBei: '', lohn: '', lohnRueckstand: '', lohnFuer: '', raeume: '', raeumeSeit: '', raeumeArt: '', miete: '', vermieter: '',
      stbName: '', stbAnschrift: '', stbTelefon: '', krankenkasse: '' },
    glaeubiger: [],
    eingang: [],          // gelesene Schreiben, die noch geprueft und uebernommen werden muessen
    vermoegen: { vollstaendig: false, kasse: '', konten: [], gegenstaende: [], forderungen: [], grundstuecke: [], sonstiges: [], beteiligungen: '',
      betrieb: { anlagen: '', anlagenBel: '', kfz: '', kfzBel: '', ausstattung: '', ausstattungBel: '', waren: '', warenBel: '' } },
    einkommen: { vollstaendig: false, leistungen: [],
      arbeit: { taetigkeit: '', firma: '', strasse: '', hausnr: '', plz: '', ort: '', personalnr: '', netto: '', brutto: '', zulagen: '', zusatz: '', weihnachtsgeld: '', urlaubsgeld: '' } },
    unterhalt: [], unterhaltKeine: false,
    wohnen: { qm: '', zimmer: '', personen: '', kalt: '', heizung: '', neben: '', selbst: '', mitbewohner: '' },
    verpflichtungen: [],
    overrides: {},
  };
}
function ergaenze(ziel, vorlage) {
  for (const k of Object.keys(vorlage)) {
    const v = vorlage[k];
    if (ziel[k] === undefined || ziel[k] === null) ziel[k] = JSON.parse(JSON.stringify(v));
    else if (v && typeof v === 'object' && !Array.isArray(v) && typeof ziel[k] === 'object') ergaenze(ziel[k], v);
  }
  return ziel;
}
const hole = (o, pfad) => pfad.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
function setze(o, pfad, wert) {
  const t = pfad.split('.');
  const letzter = t.pop();
  const ziel = t.reduce((x, k) => (x[k] ??= {}), o);
  ziel[letzter] = wert;
}

async function api(methode, url, body) {
  const r = await fetch(url, { method: methode, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) {
    let t = r.statusText;
    try { t = (await r.json()).fehler || t; } catch (_) { /* kein JSON */ }
    throw new Error(t);
  }
  return r;
}

// ---------------------------------------------------------------- Speichern
let speicherTimer = null, ungespeichert = null;
function stand(text) {
  const el = document.getElementById('speicherstand');
  if (!el) return;
  el.textContent = text;
  el.dataset.z = text.startsWith('Nicht') ? 'fehler' : (text.startsWith('Speichert') ? 'laeuft' : 'ok');
}
function speichereAkte(akte) {
  ungespeichert = akte;
  stand('Speichert …');
  clearTimeout(speicherTimer);
  speicherTimer = setTimeout(jetztSpeichern, 500);
}
async function jetztSpeichern() {
  clearTimeout(speicherTimer);
  const akte = ungespeichert;
  if (!akte) return;
  ungespeichert = null;
  try {
    const r = await (await api('PUT', '/api/akten/' + akte.id, akte)).json();
    akte.geaendert = r.geaendert;
    stand('Alle Änderungen gespeichert');
  } catch (e) {
    ungespeichert = ungespeichert || akte;
    stand('Nicht gespeichert!');
    toast('Speichern fehlgeschlagen: ' + e.message + '. Läuft der Server noch?', true);
  }
}
window.addEventListener('pagehide', () => {
  if (ungespeichert) fetch('/api/akten/' + ungespeichert.id, { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ungespeichert) });
});

function toast(text, fehler, knopf) {
  const t = document.createElement('div');
  if (fehler) t.className = 'fehler';
  t.innerHTML = `<span>${esc(text)}</span>`;
  if (knopf) {
    const b = document.createElement('button');
    b.textContent = knopf.text;
    b.onclick = knopf.aktion;
    t.appendChild(b);
  }
  document.getElementById('toast').appendChild(t);
  setTimeout(() => t.remove(), knopf ? 15000 : (fehler ? 9000 : 4000));
}

// ---------------------------------------------------------------- Bausteine
function feld(label, pfad, o = {}) {
  const v = hole(K.wurzel, pfad) ?? '';
  const at = `data-p="${pfad}"${o.neu ? ' data-neu="1"' : ''}`;
  const kl = 'f' + (o.b ? ' b' + o.b : '');
  if (o.typ === 'check') return `<label class="${kl} check"><input type="checkbox" ${at} ${v ? 'checked' : ''}><span>${esc(label)}</span></label>`;
  let inp;
  if (o.typ === 'select') {
    inp = `<select ${at}>${o.ohneLeer ? '' : '<option value=""></option>'}${o.opt.map(([k, l]) => `<option value="${esc(k)}" ${String(v) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  } else if (o.typ === 'area') inp = `<textarea ${at} rows="${o.zeilen || 4}">${esc(v)}</textarea>`;
  else if (o.typ === 'date') inp = `<input type="date" ${at} value="${esc(v)}">`;
  else if (o.typ === 'num') inp = `<input type="text" inputmode="decimal" class="num" ${at} value="${esc(v)}" placeholder="0,00">`;
  else inp = `<input type="text" ${at} value="${esc(v)}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.liste ? ` list="${o.liste}" autocomplete="off"` : ''}>`;
  return `<label class="${kl}"><span>${esc(label)}</span>${inp}</label>`;
}
const JN = [['ja', 'ja'], ['nein', 'nein']];
function liste(pfad, spalten, vorlage, neuText, leer) {
  const arr = hole(K.wurzel, pfad) || [];
  const cols = spalten.map((s) => s.fr || '1fr').join(' ') + ' 34px';
  const zeilen = arr.map((x, i) => `<div class="eintrag" style="grid-template-columns:${cols}">
      ${spalten.map((s) => feld(s.label, `${pfad}.${i}.${s.k}`, s)).join('')}
      <button class="knopf leer klein weg" data-act="weg" data-pfad="${pfad}" data-i="${i}" title="Zeile entfernen" aria-label="Zeile entfernen">✕</button>
    </div>`).join('');
  return `<div class="zeilen">${zeilen || (leer ? `<div class="unter" style="color:var(--leise)">${esc(leer)}</div>` : '')}</div>
    <p style="margin:10px 0 0"><button class="knopf klein" data-act="neu" data-pfad="${pfad}" data-vorlage="${esc(JSON.stringify(vorlage))}">＋ ${esc(neuText)}</button></p>`;
}
const karte = (titel, inhalt, hinweis) => `<section class="karte"><h2>${esc(titel)}${hinweis ? `<span class="hinweis">${esc(hinweis)}</span>` : ''}</h2>${inhalt}</section>`;
const raster = (...felder) => `<div class="raster">${felder.join('')}</div>`;

// ---------------------------------------------------------------- Pruefung der Akte
function pruefe(a) {
  const offen = [];
  let gesamt = 0;
  const f = (ok, text, tab) => { gesamt++; if (!ok) offen.push({ text, tab }); };
  const p = a.person, gl = a.glaeubiger;
  f(p.name && p.vorname, 'Name und Vorname', 'person');
  f(p.strasse && p.plz && p.ort, 'Anschrift des Antragstellers', 'person');
  f(p.geburtsdatum, 'Geburtsdatum', 'person');
  f(p.familienstand, 'Familienstand', 'person');
  f(a.gericht.ort, 'Zuständiges Amtsgericht', 'person');
  f(a.antrag.datum, 'Datum des Antrags', 'person');
  if (a.antrag.rsb) f(a.rsbFrueher.gestellt, 'Erklärung zu früheren Restschuldbefreiungsanträgen', 'person');
  f(a.insolvenz.grund, 'Insolvenzgrund', 'insolvenz');
  f(a.insolvenz.ursachen, 'Ursachen der Insolvenz', 'insolvenz');
  f(gl.length, 'Mindestens ein Gläubiger', 'glaeubiger');
  const ohneAnschrift = gl.filter((g) => !(g.strasse && g.ort)).length;
  if (gl.length) f(!ohneAnschrift, `${ohneAnschrift} Gläubiger ohne vollständige Anschrift`, 'glaeubiger');
  const ohneBetrag = gl.filter((g) => !Z.zahl(g.haupt)).length;
  if (gl.length) f(!ohneBetrag, `${ohneBetrag} Gläubiger ohne Hauptforderung`, 'glaeubiger');
  if (a.eingang.length) f(false, `${a.eingang.length} gelesene Schreiben noch nicht geprüft`, 'glaeubiger');
  const ek = a.einkommen;
  f(Z.zahl(ek.arbeit.netto) || ek.leistungen.length || ek.vollstaendig, 'Angaben zum Einkommen', 'einkommen');
  f(Z.zahl(a.wohnen.kalt) || Z.zahl(a.wohnen.selbst), 'Wohnkosten', 'einkommen');
  f(a.vermoegen.konten.length, 'Mindestens ein Bankkonto', 'vermoegen');
  return { offen, gesamt, quote: gesamt ? Math.round(100 * (gesamt - offen.length) / gesamt) : 0 };
}
function werte(akte, fid) {
  const auto = Z.formulare[fid](akte, S.einst);
  const man = (akte.overrides && akte.overrides[fid]) || {};
  return { auto, man, alle: Object.assign({}, auto, man) };
}
const aktenName = (a) => Z.zeile(a.person.name, a.person.vorname) || 'Neue Akte';
const kuerzel = (a) => ((a.person.vorname || '').trim().charAt(0) + (a.person.name || '').trim().charAt(0)).toUpperCase() || '–';

// Kleine Strichzeichnungen fuer Navigation und Kennzahlen (im Programm enthalten, nichts wird nachgeladen)
const BILDER = {
  uebersicht: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  insolvenz: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  glaeubiger: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.5c1.9.9 3 2.7 3 5.5"/>',
  vermoegen: '<path d="M18 8V6a1 1 0 0 0-1-1H6a2 2 0 0 0 0 4h13a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V7"/><circle cx="16" cy="14" r="1.1"/>',
  einkommen: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 10v4M18 10v4"/>',
  formulare: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  einstellungen: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  ordner: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  uhr: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  haken: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 9.8"/>',
  euro: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.6a4.2 4.2 0 1 0 0 6.8M7 11h6M7 13.5h5"/>',
};
const bild = (name, px = 18) => `<svg viewBox="0 0 24 24" width="${px}" height="${px}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${BILDER[name] || ''}</svg>`;

// ---------------------------------------------------------------- Rahmen
function rahmen(inhalt, akte, tab) {
  const h = DEMO.hash;
  let aktenNav = '';
  if (akte) {
    const pr = pruefe(akte);
    aktenNav = `<div class="gruppe">Akte</div><div class="akte-name" title="${esc(aktenName(akte))}">${esc(aktenName(akte))}</div>` +
      TABS.map(([k, l]) => {
        let zahl = '';
        if (k === 'glaeubiger') zahl = `<span class="zahl">${akte.glaeubiger.length}</span>` + (akte.eingang.length ? `<span class="zahl offen" title="Schreiben warten auf Prüfung">${akte.eingang.length}</span>` : '');
        if (k === 'formulare' && pr.offen.length) zahl = `<span class="zahl offen" title="offene Punkte">${pr.offen.length}</span>`;
        return `<a href="#/akte/${akte.id}/${k}" class="${tab === k ? 'aktiv' : ''}">${bild(k)}${l}${zahl}</a>`;
      }).join('');
  }
  app.innerHTML = `<aside class="seitenleiste">
      <a class="marke" href="#/"><span class="logo" aria-hidden="true">§</span><span>Insolvenzakten<small>Anträge automatisch ausfüllen</small></span></a>
      <nav class="nav">
        <a href="#/" class="${!akte && !h.includes('einstellungen') ? 'aktiv' : ''}">${bild('uebersicht')}Übersicht</a>
        ${aktenNav}
        <div class="gruppe">Büro</div>
        <a href="#/einstellungen" class="${h.includes('einstellungen') ? 'aktiv' : ''}">${bild('einstellungen')}Einstellungen</a>
      </nav>
      <div class="fuss"><span id="speicherstand"></span></div>
    </aside>
    <main class="inhalt"><div class="demo-hinweis"><b>Online-Demo</b> mit frei erfundenen Beispieldaten. Eingaben bleiben nur in diesem Browserfenster und sind nach dem Neuladen weg – bitte keine echten Mandantendaten eintragen. Das Erzeugen der PDF-Dateien und das Einlesen eigener Schreiben gibt es im installierten Programm.</div>${inhalt}</main>`;
}

// ---------------------------------------------------------------- Uebersicht
function ansichtUebersicht() {
  K = { wurzel: null, speichern: () => {} };
  const a = S.akten;
  const laufend = a.filter((x) => !['eingereicht', 'eroeffnet'].includes(x.status)).length;
  const fertig = a.filter((x) => x.status === 'fertig').length;
  const schulden = a.reduce((s, x) => s + Z.glGesamt(x), 0);
  const zeilen = a.map((x) => {
    const pr = pruefe(x);
    return `<tr class="zeile" data-act="oeffnen" data-id="${x.id}" data-suche="${esc((aktenName(x) + ' ' + x.az + ' ' + x.person.ort).toLowerCase())}">
      <td><div class="wer"><span class="kuerzel" aria-hidden="true">${esc(kuerzel(x))}</span><div><b>${esc(aktenName(x))}</b><div class="unter">${esc(Z.zeile(Z.plzOrt(x.person), x.az))}</div></div></div></td>
      <td><span class="marke-status ${x.status}">${esc(Z.label(STATUS, x.status))}</span></td>
      <td class="r">${x.glaeubiger.length}</td>
      <td class="r">${Z.eur(Z.glGesamt(x)) || '0,00'} €</td>
      <td style="width:170px"><div class="balken" title="${pr.quote} % der Kernangaben erfasst"><i style="width:${pr.quote}%"></i></div>
        <div class="klein" style="margin-top:4px">${pr.offen.length ? `${pr.quote} % · ${pr.offen.length === 1 ? '1 offener Punkt' : pr.offen.length + ' offene Punkte'}` : 'vollständig'}</div></td>
      <td class="r klein">${esc(Z.datum(x.geaendert))}</td>
    </tr>`;
  }).join('');
  const kz = (art, name, wert, text) => `<div class="kz"><span class="kz-bild ${art}">${bild(name, 22)}</span><div class="kz-text"><b>${wert}</b><span>${text}</span></div></div>`;
  rahmen(`<div class="kopf"><div><h1>Übersicht</h1><div class="unter">Alle Insolvenzakten dieses Büros</div></div><span class="frei"></span>
      <input class="suche" id="suche" type="search" placeholder="Akte suchen …" style="max-width:260px" aria-label="Akte suchen">
      <button class="knopf haupt" data-act="neueAkte">＋ Neue Akte</button></div>
    <div class="kennzahlen">
      ${kz('', 'ordner', a.length, 'Akten gesamt')}
      ${kz('blau', 'uhr', laufend, 'in Bearbeitung')}
      ${kz('gruen', 'haken', fertig, 'Anträge fertig zur Einreichung')}
      ${kz('gold', 'euro', (Z.eur(schulden) || '0,00') + ' €', 'erfasste Verbindlichkeiten')}
    </div>
    <section class="karte tabelle">
      ${a.length ? `<div class="tabelle-rahmen"><table class="liste"><thead><tr><th>Antragsteller</th><th>Status</th><th class="r">Gläubiger</th><th class="r">Verbindlichkeiten</th><th>Erfassung</th><th class="r">Geändert</th></tr></thead><tbody>${zeilen}</tbody></table></div>`
    : `<div class="leer-hinweis"><b>Noch keine Akte angelegt</b>Legen Sie die erste Akte an oder sehen Sie sich den Ablauf an einer Beispielakte an.
          <p><button class="knopf haupt" data-act="neueAkte">＋ Neue Akte</button> <button class="knopf" data-act="beispiel">Beispielakte anlegen</button></p></div>`}
    </section>`);
}

// ---------------------------------------------------------------- Akte
function aktenKopf(a, tab) {
  const pr = pruefe(a);
  return `<div class="kopf"><span class="kuerzel gross" aria-hidden="true">${esc(kuerzel(a))}</span>
    <div><h1>${esc(aktenName(a))}</h1><div class="unter"><a href="#/">Übersicht</a> › ${esc(Z.label(TABS, tab))}</div></div><span class="frei"></span>
    <a class="fortschritt" href="#/akte/${a.id}/formulare" title="${pr.offen.length ? pr.offen.length + ' Kernangaben fehlen noch – zur Liste' : 'Alle Kernangaben sind erfasst'}"><span class="balken"><i style="width:${pr.quote}%"></i></span>${pr.quote} % erfasst</a>
    <label class="f" style="width:150px"><span>Aktenzeichen Büro</span><input type="text" data-p="az" value="${esc(a.az)}"></label>
    <label class="f" style="width:180px"><span>Status</span><select data-p="status">${STATUS.map(([k, l]) => `<option value="${k}" ${a.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  </div>`;
}

function tabPerson(a) {
  const p = a.person;
  const verh = ['verheiratet', 'getrennt', 'lebenspartnerschaft'].includes(p.familienstand);
  const rf = a.rsbFrueher;
  return karte('Antragsteller', raster(
    feld('Name', 'person.name'), feld('Vorname', 'person.vorname'), feld('Geburtsname', 'person.geburtsname'), feld('Früherer Name', 'person.fruehererName'),
    feld('Geburtsdatum', 'person.geburtsdatum', { typ: 'date' }), feld('Geburtsort', 'person.geburtsort'),
    feld('Familienstand', 'person.familienstand', { typ: 'select', opt: Z.FAMILIENSTAND, neu: true }), feld('Familienstand seit', 'person.familienstandSeit', { typ: 'date' }),
    feld('Straße und Hausnummer', 'person.strasse', { b: 6 }), feld('PLZ', 'person.plz', { b: 2 }), feld('Ort', 'person.ort', { b: 4 }),
    feld('Telefon', 'person.telefon'), feld('Mobil', 'person.mobil'), feld('Telefax', 'person.telefax'), feld('E-Mail', 'person.email'))) +
  karte('Beruf und Erwerbstätigkeit', raster(
    feld('Erlernter Beruf', 'person.berufErlernt', { b: 4 }), feld('Zurzeit tätig als', 'person.taetigAls', { b: 4 }), feld('Zurzeit erwerbslos', 'person.erwerbslos', { typ: 'check', b: 4 }),
    feld('Ehemals selbständig tätig als', 'person.selbstAls', { b: 4 }), feld('von', 'person.selbstVon', { typ: 'date', b: 2 }), feld('bis', 'person.selbstBis', { typ: 'date', b: 2 }),
    feld('Name und Anschrift der (ehemaligen) Firma', 'person.firma', { b: 4, ph: 'leer = aus Betriebsdaten' }))) +
  (verh ? karte('Ehegatte / Lebenspartner', raster(
    feld('Eheschließung am', 'ehegatte.eheschliessung', { typ: 'date' }), feld('Getrennt seit', 'ehegatte.trennung', { typ: 'date' }),
    feld('Nettoeinkommen des Ehegatten mtl.', 'ehegatte.netto', { typ: 'num' }), feld('Vermögen des Ehegatten', 'ehegatte.vermoegen'),
    feld('Regelmäßige Zahlungsverpflichtungen', 'ehegatte.verpflichtungen', { b: 4 }), feld('Worauf beruhen diese', 'ehegatte.verpflGrund', { b: 4 }),
    feld('Schulden des Ehegatten', 'ehegatte.schulden', { b: 2 }), feld('Schuldgrund', 'ehegatte.schuldgrund', { b: 2 }),
    feld('Eigene Schulden beruhen auf der Ehe', 'ehegatte.eheSchulden', { typ: 'select', opt: [['ganz', 'ganz'], ['teilweise', 'teilweise'], ['nicht', 'nicht']], b: 4 }),
    feld('bei „teilweise“: lfd. Nr. der Gläubigerliste', 'ehegatte.eheSchuldenNr', { b: 4 }),
    feld('Umstände, aus denen sich das ergibt', 'ehegatte.umstaende', { b: 12, typ: 'area', zeilen: 2 })), 'für die Zusatzerklärung zur Verfahrenskostenstundung') : '') +
  karte('Gericht und Antrag', raster(
    feld('Amtsgericht (Ort)', 'gericht.ort', { ph: 'z. B. Köln' }), feld('Straße / Postfach des Gerichts', 'gericht.strasse'), feld('PLZ und Ort des Gerichts', 'gericht.plzOrt'),
    feld('Aktenzeichen des Gerichts', 'gericht.az', { ph: 'soweit bekannt' }),
    feld('Ort der Unterschrift', 'antrag.ort', { ph: 'leer = Wohnort' }), feld('Datum des Antrags', 'antrag.datum', { typ: 'date' }),
    feld('Weitere Unterlagen werden überreicht', 'antrag.unterlagen', { b: 6 }),
    feld('Antrag auf Restschuldbefreiung', 'antrag.rsb', { typ: 'check', neu: true }), feld('Abtretungserklärung beifügen', 'antrag.abtretung', { typ: 'check' }),
    feld('Verfahrenskostenstundung beantragen', 'antrag.stundung', { typ: 'check', neu: true }), feld('Büro als Verfahrensbevollmächtigten eintragen', 'antrag.bevollmaechtigt', { typ: 'check' }))) +
  (a.antrag.rsb ? karte('Frühere Anträge auf Restschuldbefreiung', raster(
    feld('Früher bereits RSB beantragt', 'rsbFrueher.gestellt', { typ: 'select', opt: [['nein', 'nein, bisher nicht'], ['ja', 'ja']], neu: true }),
    ...(rf.gestellt === 'ja' ? [feld('Datum, Aktenzeichen, Gericht', 'rsbFrueher.gestelltAngaben', { b: 6 }),
      feld('Ergebnis', 'rsbFrueher.ergebnis', { typ: 'select', opt: [['erteilt', 'RSB wurde erteilt'], ['versagt', 'RSB wurde versagt']], neu: true }),
      ...(rf.ergebnis ? [feld(rf.ergebnis === 'erteilt' ? 'Erteilt am (Datum, Az., Gericht)' : 'Versagt am (Datum, Az., Gericht)', 'rsbFrueher.ergebnisAngaben', { b: 6 })] : []),
      ...(rf.ergebnis === 'versagt' ? [feld('Grund der Versagung', 'rsbFrueher.versagungsgrund', { typ: 'select', opt: Z.VERSAGUNGSGRUENDE, b: 6 })] : [])] : []))) : '') +
  (a.antrag.stundung ? karte('Verfahrenskostenstundung', raster(
    feld('Übernahme der Kosten durch Dritte', 'stundung.dritte', { typ: 'select', opt: [['voll', 'ja, in voller Höhe'], ['teil', 'ja, teilweise']], b: 4, neu: true }),
    ...(a.stundung.dritte === 'teil' ? [feld('Betrag in EUR', 'stundung.dritteBetrag', { typ: 'num' })] : []))) : '') +
  karte('Notizen zur Akte', raster(feld('Interne Notiz (erscheint in keinem Formular)', 'notiz', { typ: 'area', b: 12, zeilen: 3 })));
}

function tabInsolvenz(a) {
  const b = a.betrieb;
  return karte('Angaben zur Insolvenz', raster(
    feld('Insolvenzgrund', 'insolvenz.grund', { typ: 'select', opt: [['zahlungsunfaehig', 'zahlungsunfähig'], ['drohend', 'drohende Zahlungsunfähigkeit']], b: 4 }),
    feld('Wirtschaftliche Tätigkeit', 'insolvenz.taetig', { typ: 'select', opt: [['bin', 'ist derzeit tätig'], ['war', 'war tätig']], b: 4 }),
    feld('Verbindlichkeiten aus Arbeitsverhältnissen', 'insolvenz.arbeitsverbindlichkeiten', { typ: 'select', opt: JN, b: 4 }),
    feld('Kurze Darstellung der Ursachen der Insolvenz', 'insolvenz.ursachen', { typ: 'area', b: 12, zeilen: 5 }),
    feld('Wird allgemein anwaltlich vertreten', 'insolvenz.anwalt', { typ: 'check', b: 4 }), feld('Wird allgemein steuerlich beraten', 'insolvenz.steuerberater', { typ: 'check', b: 4 }),
    feld('Gläubigerverzeichnis', 'antrag.verzeichnis', { typ: 'select', ohneLeer: true, b: 4, opt: [['1A', 'Anlage 1A (einfach, Betrieb eingestellt)'], ['1B', 'Anlage 1B (qualifiziert, § 13 InsO)']] }))) +
  karte('(Ehemaliger) Geschäftsbetrieb', raster(
    feld('Name des Geschäftsbetriebs', 'betrieb.name', { b: 4 }), feld('Anschrift', 'betrieb.anschrift', { b: 4 }), feld('Geschäftszweig', 'betrieb.zweig', { b: 4 }),
    feld('Im Handelsregister eingetragen', 'betrieb.hr', { typ: 'select', opt: JN, b: 2, neu: true }), ...(b.hr === 'ja' ? [feld('HR-Nummer', 'betrieb.hrNr', { b: 2 })] : []),
    feld('Alter der Firma', 'betrieb.alter', { typ: 'select', opt: [['unter8', 'weniger als 8 Jahre'], ['ab8', '8 Jahre und mehr']], b: 2 }),
    feld('Geschäftsbetrieb besteht noch', 'betrieb.besteht', { typ: 'select', opt: JN, b: 2 }),
    feld('Beschäftigte Mitarbeiter', 'betrieb.mitarbeiter', { b: 2 }), feld('Auszubildende', 'betrieb.azubis', { b: 2 }),
    feld('Keine Mitarbeiter mehr seit', 'betrieb.keineMitarbeiterSeit', { typ: 'date', b: 2 }), feld('Krankenkasse der Mitarbeiter', 'betrieb.krankenkasse', { b: 4 }))) +
  karte('Rückstände und Geschäftsräume', raster(
    feld('Sozialversicherungsbeiträge', 'betrieb.sv', { typ: 'select', opt: [['keine', 'keine Rückstände'], ['ja', 'Rückstände vorhanden']], neu: true }),
    ...(b.sv === 'ja' ? [feld('Rückstand in EUR', 'betrieb.svRueckstand', { typ: 'num' }), feld('bei (Krankenkasse)', 'betrieb.svBei', { b: 6 })] : []),
    feld('Gehalts- / Lohnrückstände', 'betrieb.lohn', { typ: 'select', opt: [['keine', 'keine Rückstände'], ['ja', 'Rückstände vorhanden']], neu: true }),
    ...(b.lohn === 'ja' ? [feld('Rückstand in EUR', 'betrieb.lohnRueckstand', { typ: 'num' }), feld('für folgende Mitarbeiter', 'betrieb.lohnFuer', { b: 6 })] : []),
    feld('Geschäftsräume', 'betrieb.raeume', { typ: 'select', opt: [['vorhanden', 'noch unter o. g. Anschrift'], ['keine', 'nicht mehr vorhanden']], neu: true }),
    ...(b.raeume === 'keine' ? [feld('nicht mehr vorhanden seit', 'betrieb.raeumeSeit', { typ: 'date' })] : []),
    ...(b.raeume === 'vorhanden' ? [feld('Die Räume sind', 'betrieb.raeumeArt', { typ: 'select', opt: [['miete', 'angemietet'], ['pacht', 'gepachtet']] }),
      feld('Monatliches Entgelt', 'betrieb.miete', { typ: 'num' }), feld('Vermieter / Verpächter', 'betrieb.vermieter', { b: 6 })] : []))) +
  karte('Steuerberater', raster(feld('Name', 'betrieb.stbName', { b: 4 }), feld('Anschrift', 'betrieb.stbAnschrift', { b: 4 }), feld('Telefon', 'betrieb.stbTelefon', { b: 4 })));
}

function tabGlaeubiger(a) {
  const gl = a.glaeubiger;
  const karten = gl.map((g, i) => {
    const p = `glaeubiger.${i}.`;
    return `<details class="gl" data-i="${i}" ${offeneGl.has(i) ? 'open' : ''}>
      <summary><span class="nr">${i + 1}</span><span class="name" data-out="gl.${i}.name">${esc(g.name || 'Neuer Gläubiger')}</span>
        <span class="grund" data-out="gl.${i}.grund">${esc(g.grund)}</span><span class="betrag" data-out="gl.${i}.summe">${Z.eur(Z.glSumme(g)) || '0,00'} €</span><span class="pfeil">›</span></summary>
      <div class="innen"><div class="raster" style="margin-top:12px">
        ${feld('Name / Firma des Gläubigers', p + 'name', { b: 6, liste: 'glStamm' })}${feld('Aktenzeichen des Gläubigers', p + 'az', { b: 3 })}
        ${feld('Art', p + 'kategorie', { typ: 'select', opt: Z.GL_KATEGORIEN, ohneLeer: true, b: 3 })}
        ${feld('Straße / Postfach', p + 'strasse', { b: 6 })}${feld('PLZ', p + 'plz', { b: 2 })}${feld('Ort', p + 'ort', { b: 4 })}
        ${feld('Vertreten durch (Inkasso, Kanzlei)', p + 'vertreter', { b: 12, ph: 'nur wenn ein Vertreter für den Gläubiger auftritt' })}
        ${feld('Forderungsgrund', p + 'grund', { b: 6, ph: 'z. B. Darlehen vom 01.03.2021' })}${feld('Forderung gesichert durch', p + 'sicherheit', { b: 6, ph: 'z. B. Sicherungsübereignung Pkw' })}
        ${feld('Hauptforderung', p + 'haupt', { typ: 'num', b: 2 })}${feld('Zinsen', p + 'zinsen', { typ: 'num', b: 2 })}${feld('Zinsen berechnet bis', p + 'zinsenBis', { typ: 'date', b: 2 })}
        ${feld('Kosten', p + 'kosten', { typ: 'num', b: 2 })}
        ${feld('Forderung tituliert', p + 'tituliert', { typ: 'check', b: 2 })}${feld('Nahestehende Person (§ 138)', p + 'nahestehend', { typ: 'check', b: 2 })}
      </div>
      <p style="margin:12px 0 0;display:flex;gap:8px;align-items:center">${g.beleg ? `<a class="knopf klein" href="/api/belege/${a.id}/${encodeURIComponent(g.beleg)}" target="_blank" rel="noopener">Schreiben ansehen</a>` : ''}${S.ki.rechercheAktiv ? `<button class="knopf klein" data-act="kiAnschrift" data-pfad="glaeubiger.${i}" title="Übertragen wird nur der Name des Gläubigers">Anschrift recherchieren</button>` : ''}<span style="flex:1"></span><button class="knopf leer klein" data-act="glWeg" data-i="${i}">Gläubiger entfernen</button></p></div>
    </details>`;
  }).join('');
  const vorschlaege = `<datalist id="glStamm">${[...stamm().values()].map((x) => `<option value="${esc(x.name)}">${esc(Z.zeile(x.strasse, Z.plzOrt(x)))}</option>`).join('')}</datalist>`;
  return einlesenKarte() + pruefAnsicht(a) + vorschlaege + `<div class="summenzeile">
      <div><span>Gläubiger</span><b data-out="gl.anzahl">${gl.length}</b></div>
      <div><span>Hauptforderungen</span><b data-out="gl.haupt"></b></div><div><span>Zinsen</span><b data-out="gl.zinsen"></b></div>
      <div><span>Kosten</span><b data-out="gl.kosten"></b></div><div><span>Gesamt</span><b data-out="gl.gesamt"></b></div>
      <span style="flex:1"></span><button class="knopf haupt" data-act="glNeu">＋ Gläubiger</button>
    </div>
    <div class="zeilen">${karten || '<div class="karte leer-hinweis"><b>Noch keine Gläubiger erfasst</b>Schreiben oben einlesen, einzeln anlegen oder unten eine ganze Liste einfügen.</div>'}</div>
    <section class="karte" style="margin-top:16px"><h2>Mehrere Gläubiger auf einmal einfügen<span class="hinweis">eine Zeile je Gläubiger, z. B. aus Excel kopiert</span></h2>
      <p style="margin:0 0 8px;color:var(--leise)">Reihenfolge: Name; Straße; PLZ Ort; Forderungsgrund; Hauptforderung; Zinsen; Kosten; Aktenzeichen. Trennzeichen Semikolon oder Tabulator, hintere Spalten dürfen fehlen.</p>
      <textarea id="glImport" class="suche" rows="4" placeholder="Sparkasse Musterstadt; Hauptstr. 1; 12345 Musterstadt; Darlehen; 12.500,00"></textarea>
      <p style="margin:10px 0 0"><button class="knopf" data-act="glImport">Liste übernehmen</button></p></section>`;
}

function tabVermoegen() {
  return `<div class="infobox">Erfasst wird, was vorhanden ist. Ist die Erfassung abgeschlossen, den Haken unten setzen: Dann werden nicht vorhandene Vermögensarten in den Formularen mit „Nein“ angekreuzt.</div>` +
  karte('Bankkonten und Bargeld', liste('vermoegen.konten', [
    { k: 'art', label: 'Art', typ: 'select', opt: Z.KONTOARTEN, ohneLeer: true }, { k: 'bank', label: 'Bank / kontoführende Stelle', fr: '1.6fr' },
    { k: 'nr', label: 'IBAN / Konto-Nr.', fr: '1.6fr' }, { k: 'stichtag', label: 'Stichtag', typ: 'date' }, { k: 'stand', label: 'Guthaben EUR', typ: 'num' }],
  { art: 'giro', bank: '', nr: '', stichtag: '', stand: '' }, 'Konto') +
    `<div class="raster" style="margin-top:14px">${feld('Kassenbestand / Bargeld', 'vermoegen.kasse', { typ: 'num' })}</div>`) +
  karte('Fahrzeuge, Hausrat, Wertgegenstände', liste('vermoegen.gegenstaende', [
    { k: 'art', label: 'Art', typ: 'select', opt: Z.GEGENSTAENDE, ohneLeer: true }, { k: 'bez', label: 'Bezeichnung (bei Fahrzeugen: Typ, Kennzeichen, Baujahr, km)', fr: '3fr' },
    { k: 'wert', label: 'Wert EUR', typ: 'num' }], { art: 'pkw', bez: '', wert: '' }, 'Gegenstand')) +
  karte('Versicherungen, Forderungen, Erbansprüche', liste('vermoegen.forderungen', [
    { k: 'art', label: 'Art', typ: 'select', opt: Z.FORDERUNGEN, ohneLeer: true, fr: '1.3fr' },
    { k: 'bez', label: 'Gesellschaft / Schuldner, Vertrags-Nr., Erläuterung', fr: '3fr' }, { k: 'wert', label: 'Wert EUR', typ: 'num' }],
  { art: 'lv', bez: '', wert: '' }, 'Forderung')) +
  karte('Grundstücke und Eigentumswohnungen', liste('vermoegen.grundstuecke', [
    { k: 'art', label: 'Art', ph: 'z. B. Eigentumswohnung' }, { k: 'lage', label: 'Lage (Straße, Ort)', fr: '1.6fr' }, { k: 'grundbuchamt', label: 'Grundbuchamt' },
    { k: 'gemarkung', label: 'Gemarkung' }, { k: 'blatt', label: 'Blatt', fr: '.6fr' }, { k: 'anteil', label: 'Anteil', fr: '.6fr' },
    { k: 'wert', label: 'Verkehrswert', typ: 'num' }, { k: 'belastung', label: 'Belastungen', typ: 'num' }],
  { art: '', lage: '', grundbuchamt: '', gemarkung: '', blatt: '', anteil: '', wert: '', belastung: '' }, 'Grundstück')) +
  karte('Sonstiges Vermögen', liste('vermoegen.sonstiges', [{ k: 'bez', label: 'Bezeichnung', fr: '4fr' }, { k: 'wert', label: 'Wert EUR', typ: 'num' }],
    { bez: '', wert: '' }, 'Eintrag') + `<div class="raster" style="margin-top:14px">${feld('Beteiligungen an Gesellschaften', 'vermoegen.beteiligungen', { b: 12 })}</div>`) +
  karte('Betriebliches Vermögen', raster(
    feld('Technische Anlagen, Maschinen: Wert', 'vermoegen.betrieb.anlagen', { typ: 'num' }), feld('Belastungen', 'vermoegen.betrieb.anlagenBel', { typ: 'num' }),
    feld('Kraftfahrzeuge: Wert', 'vermoegen.betrieb.kfz', { typ: 'num' }), feld('Belastungen', 'vermoegen.betrieb.kfzBel', { typ: 'num' }),
    feld('Betriebs- und Geschäftsausstattung: Wert', 'vermoegen.betrieb.ausstattung', { typ: 'num' }), feld('Belastungen', 'vermoegen.betrieb.ausstattungBel', { typ: 'num' }),
    feld('Warenvorräte, Rohstoffe: Wert', 'vermoegen.betrieb.waren', { typ: 'num' }), feld('Belastungen', 'vermoegen.betrieb.warenBel', { typ: 'num' })), 'geschätzte Verkehrswerte') +
  karte('Abschluss', raster(feld('Vermögen ist vollständig erfasst (übrige Vermögensarten mit „Nein“ ankreuzen)', 'vermoegen.vollstaendig', { typ: 'check', b: 12 })));
}

function tabEinkommen() {
  const u = 'einkommen.arbeit.';
  return karte('Arbeitseinkommen', raster(
    feld('Berufliche Tätigkeit', u + 'taetigkeit', { b: 4 }), feld('Arbeitgeber (Name / Firma)', u + 'firma', { b: 4 }), feld('Personal-Nr.', u + 'personalnr', { b: 4 }),
    feld('Straße', u + 'strasse', { b: 4 }), feld('Hausnr.', u + 'hausnr', { b: 2 }), feld('PLZ', u + 'plz', { b: 2 }), feld('Ort', u + 'ort', { b: 4 }),
    feld('Netto monatlich', u + 'netto', { typ: 'num', b: 2 }), feld('Brutto monatlich', u + 'brutto', { typ: 'num', b: 2 }), feld('Zulagen mtl.', u + 'zulagen', { typ: 'num', b: 2 }),
    feld('Zusatzleistungen mtl.', u + 'zusatz', { typ: 'num', b: 2 }), feld('Weihnachtsgeld jährl.', u + 'weihnachtsgeld', { typ: 'num', b: 2 }), feld('Urlaubsgeld jährl.', u + 'urlaubsgeld', { typ: 'num', b: 2 }))) +
  karte('Renten, Sozialleistungen und sonstige Einkünfte', liste('einkommen.leistungen', [
    { k: 'art', label: 'Art', typ: 'select', opt: Z.LEISTUNGEN, ohneLeer: true, fr: '1.6fr' },
    { k: 'stelle', label: 'Auszahlende Stelle und Geschäftszeichen', fr: '2.4fr' }, { k: 'betrag', label: 'Betrag mtl. EUR', typ: 'num' }],
  { art: 'alg2', stelle: '', betrag: '' }, 'Leistung') +
    `<div class="raster" style="margin-top:14px">${feld('Einkommen ist vollständig erfasst (übrige Einkunftsarten mit „Nein“ ankreuzen)', 'einkommen.vollstaendig', { typ: 'check', b: 12 })}</div>`) +
  karte('Unterhaltsberechtigte Angehörige', liste('unterhalt', [
    { k: 'name', label: 'Name, Vorname', fr: '1.6fr' }, { k: 'geb', label: 'Geburtsdatum', typ: 'date' }, { k: 'verhaeltnis', label: 'Verhältnis', ph: 'Kind, Ehegatte …' },
    { k: 'art', label: 'Unterhalt', typ: 'select', opt: [['natural', 'Naturalunterhalt'], ['bar', 'Barunterhalt']] }, { k: 'betrag', label: 'Bar mtl. EUR', typ: 'num' },
    { k: 'einnahmen', label: 'Eigene Einnahmen', typ: 'select', opt: [['nein', 'nein'], ['ja', 'ja'], ['unbekannt', 'nicht bekannt']] }, { k: 'einnahmenBetrag', label: 'netto mtl.', typ: 'num' }],
  { name: '', geb: '', verhaeltnis: 'Kind', art: 'natural', betrag: '', einnahmen: 'nein', einnahmenBetrag: '', anschrift: '' }, 'Angehörigen') +
    `<div class="raster" style="margin-top:14px">${feld('Keine unterhaltsberechtigten Personen', 'unterhaltKeine', { typ: 'check', b: 12 })}</div>`) +
  karte('Wohnkosten', raster(
    feld('Wohnfläche in qm', 'wohnen.qm', { b: 2 }), feld('Zimmer', 'wohnen.zimmer', { b: 2 }), feld('Personen im Haushalt', 'wohnen.personen', { b: 2 }),
    feld('Kaltmiete mtl.', 'wohnen.kalt', { typ: 'num', b: 2 }), feld('Heizkosten mtl.', 'wohnen.heizung', { typ: 'num', b: 2 }), feld('Übrige Nebenkosten mtl.', 'wohnen.neben', { typ: 'num', b: 2 }),
    feld('Antragsteller zahlt selbst mtl.', 'wohnen.selbst', { typ: 'num', b: 3 }), feld('Mitbewohner zahlen mtl.', 'wohnen.mitbewohner', { typ: 'num', b: 3 }))) +
  karte('Weitere regelmäßige Zahlungsverpflichtungen', liste('verpflichtungen', [
    { k: 'art', label: 'Art der Verpflichtung (an wen, wofür)', fr: '3fr' }, { k: 'betrag', label: 'Monatlich EUR', typ: 'num' },
    { k: 'mit', label: 'Mitverpflichtete zahlen', typ: 'num' }, { k: 'rest', label: 'Restschuld EUR', typ: 'num' }],
  { art: '', betrag: '', mit: '', rest: '' }, 'Verpflichtung'), 'z. B. Versicherungsbeiträge, Leasing, Pflegekosten');
}

function tabFormulare(a) {
  const pr = pruefe(a);
  const karten = S.formulare.map((fm) => {
    if (fm.fehlt) return `<div class="fk"><h2>${esc(fm.titel)}</h2><p>Der Vordruck „${esc(fm.datei)}“ liegt nicht im Ordner „formulare“.</p></div>`;
    const w = werte(a, fm.id);
    const nMan = Object.keys(w.man).length;
    const nAuto = Object.keys(w.auto).filter((k) => !(k in w.man)).length;
    const nicht = (fm.id === 'rsb' && !a.antrag.rsb) || (['vks', 'erklaerung'].includes(fm.id) && !a.antrag.stundung);
    return `<div class="fk"><h2>${esc(fm.titel)}</h2><p>${esc(fm.info)} · ${fm.seiten.length} Seiten · ${fm.felder.length} Felder</p>
      <div class="stand"><span class="a">${nAuto} automatisch befüllt</span><span class="m">${nMan} von Hand ergänzt</span></div>
      ${nicht ? '<p>In dieser Akte nicht beantragt, kann trotzdem erzeugt werden.</p>' : ''}
      <div class="aktionen"><a class="knopf" href="#/akte/${a.id}/formular/${fm.id}/1">Ansehen und ergänzen</a>
        <button class="knopf" data-act="pdf" data-fid="${fm.id}">PDF herunterladen</button></div></div>`;
  }).join('');
  const anzGl = Z.glListe(a).length;
  const mehr = a.antrag.verzeichnis !== '1B' && anzGl > 10;
  return (pr.offen.length ? `<section class="karte"><h2>Noch offen<span class="hinweis">${pr.offen.length} von ${pr.gesamt} Kernangaben fehlen</span></h2>
      <ul class="offen-liste">${pr.offen.map((o) => `<li><a href="#/akte/${a.id}/${o.tab}">${esc(o.text)}</a></li>`).join('')}</ul></section>`
    : '<div class="infobox">Alle Kernangaben sind erfasst. Die Formulare können erzeugt werden.</div>') +
    (mehr ? `<div class="hinweisbox">Die Anlage 1A des Vordrucks hat nur 10 Zeilen. Eingetragen werden die ersten 10 von ${anzGl} Gläubigern, die vollständige Gläubigerliste wird als eigenes PDF erzeugt und sollte beigefügt werden.</div>` : '') +
    `<div class="kopf" style="margin:18px 0 12px"><h2 style="margin:0">Vordrucke</h2><span class="frei"></span>
      <button class="knopf haupt" data-act="alle">Alle Formulare erzeugen und im Aktenordner ablegen</button></div>
    <div class="formulare">${karten}
      <div class="fk"><h2>Gläubiger- und Forderungsverzeichnis</h2><p>Vollständige Liste aller ${anzGl} Gläubiger als Tabelle, zum Beifügen oder für die eigene Akte</p>
        <div class="aktionen"><button class="knopf" data-act="glListe" ${a.glaeubiger.length ? '' : 'disabled'}>PDF herunterladen</button></div></div>
    </div>`;
}

function ansichtAkte(a, tab) {
  K = { wurzel: a, speichern: () => speichereAkte(a) };
  const inhalt = { person: tabPerson, insolvenz: tabInsolvenz, glaeubiger: tabGlaeubiger, vermoegen: tabVermoegen, einkommen: tabEinkommen, formulare: tabFormulare }[tab](a);
  rahmen(aktenKopf(a, tab) + inhalt +
    (tab === 'person' ? `<p style="text-align:right"><button class="knopf leer" data-act="akteWeg">Akte löschen</button></p>` : ''), a, tab);
  ausgaben();
  if (tab === 'glaeubiger' && a.eingang.length) pruefZeige('name');
}

// ---------------------------------------------------------------- berechnete Anzeigen
function ausgaben() {
  const a = K.wurzel;
  if (!a || !a.glaeubiger) return;
  const o = { 'gl.anzahl': a.glaeubiger.length, 'gl.haupt': (Z.eur(Z.summe(a.glaeubiger, (g) => g.haupt)) || '0,00') + ' €',
    'gl.zinsen': (Z.eur(Z.summe(a.glaeubiger, (g) => g.zinsen)) || '0,00') + ' €', 'gl.kosten': (Z.eur(Z.summe(a.glaeubiger, (g) => g.kosten)) || '0,00') + ' €',
    'gl.gesamt': (Z.eur(Z.glGesamt(a)) || '0,00') + ' €' };
  const pe = (a.eingang || [])[PRUEF.i];
  if (pe) o['pruef.summe'] = (Z.eur(Z.glSumme(pe.vorschlag)) || '0,00') + ' €';
  a.glaeubiger.forEach((g, i) => { o[`gl.${i}.name`] = g.name || 'Neuer Gläubiger'; o[`gl.${i}.grund`] = g.grund || ''; o[`gl.${i}.summe`] = (Z.eur(Z.glSumme(g)) || '0,00') + ' €'; });
  app.querySelectorAll('[data-out]').forEach((el) => { if (el.dataset.out in o) el.textContent = o[el.dataset.out]; });
}

// ---------------------------------------------------------------- Formularansicht
function ansichtFormular(a, fid, nr) {
  K = { wurzel: a, speichern: () => speichereAkte(a) };
  const fm = S.formulare.find((f) => f.id === fid);
  if (!fm || fm.fehlt) { DEMO.hash = `#/akte/${a.id}/formulare`; return; }
  nr = Math.min(Math.max(1, nr || 1), fm.seiten.length);
  const seite = fm.seiten[nr - 1], s = FA.zoom;
  const W = werte(a, fid);
  FA.fid = fid; FA.auto = W.auto; FA.nr = nr;
  const gefuellt = new Set(fm.felder.filter((f) => W.alle[f.n] !== undefined && W.alle[f.n] !== '' && W.alle[f.n] !== false).map((f) => f.p));
  const namen = Z.SEITEN[fid] || [];
  const felder = fm.felder.filter((f) => f.p === nr).map((f) => {
    const [x0, y0, x1, y1] = f.r;
    const st = `left:${(x0 * s).toFixed(1)}px;top:${(y0 * s).toFixed(1)}px;width:${((x1 - x0) * s).toFixed(1)}px;height:${((y1 - y0) * s).toFixed(1)}px;`;
    const v = W.alle[f.n];
    const kl = (f.n in W.man) ? 'man' : (v !== undefined && v !== '' && v !== false ? 'auto' : '');
    const titel = esc(f.l || 'Feld ' + f.n);
    const nm = esc(f.n);
    if (f.t === 'C') return `<label class="fc ${kl}" style="${st}" title="${titel}"><input type="checkbox" data-f="${nm}" aria-label="${titel}" ${v ? 'checked' : ''}><span style="font-size:${((y1 - y0) * s * 0.9).toFixed(1)}px">✕</span></label>`;
    const fs = (Math.min(f.fs || 10, Math.max(5, y1 - y0 - 2)) * s).toFixed(1);
    if (f.t === 'S') return `<select class="ff ${kl}" data-f="${nm}" style="${st}font-size:${fs}px;padding:0" title="${titel}">${f.opt.map((o) => `<option ${String(v ?? f.v) === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
    if (f.ml) return `<textarea class="ff ${kl}" data-f="${nm}" style="${st}font-size:${fs}px" title="${titel}" aria-label="${titel}">${esc(v ?? '')}</textarea>`;
    return `<input class="ff ${kl}" type="text" data-f="${nm}" style="${st}font-size:${fs}px" title="${titel}" aria-label="${titel}" value="${esc(v ?? '')}">`;
  }).join('');
  const basis = `#/akte/${a.id}/formular/${fid}/`;
  rahmen(`<div class="kopf" style="margin-bottom:6px"><div><h1>${esc(fm.titel)}</h1><div class="unter">${esc(aktenName(a))} · Seite ${nr} von ${fm.seiten.length}${namen[nr - 1] ? ' · ' + esc(namen[nr - 1]) : ''}</div></div></div>
    <div class="fa-leiste">
      <a class="knopf" href="#/akte/${a.id}/formulare">← Formulare</a>
      <a class="knopf ${nr <= 1 ? 'aus' : ''}" href="${basis}${Math.max(1, nr - 1)}" aria-label="Vorige Seite">‹</a>
      <select id="seitenwahl" aria-label="Seite wählen">${fm.seiten.map((p, i) => `<option value="${i + 1}" ${i + 1 === nr ? 'selected' : ''}>${gefuellt.has(i + 1) ? '●' : '○'} ${i + 1} · ${esc(namen[i] || 'Seite ' + (i + 1))}</option>`).join('')}</select>
      <a class="knopf" href="${basis}${Math.min(fm.seiten.length, nr + 1)}" aria-label="Nächste Seite">›</a>
      <button class="knopf" data-act="zoom" data-d="-0.25" aria-label="Verkleinern">−</button><button class="knopf" data-act="zoom" data-d="0.25" aria-label="Vergrößern">＋</button>
      <span class="legende"><span><i style="background:var(--auto)"></i>aus der Akte</span><span><i style="background:var(--manuell)"></i>von Hand</span></span>
      <span style="flex:1"></span>
      <button class="knopf" data-act="zurueck" title="Handeinträge dieser Seite verwerfen, Werte aus der Akte wiederherstellen">Seite zurücksetzen</button>
      <button class="knopf haupt" data-act="pdf" data-fid="${fid}">PDF herunterladen</button>
    </div>
    <div class="fa-buehne"><div class="fa-seite" style="width:${(seite.w * s).toFixed(0)}px;height:${(seite.h * s).toFixed(0)}px">
      <img src="seiten/${fid}-${nr}.png" alt="Formularseite ${nr}" draggable="false">${felder}</div></div>`, a, 'formulare');
}
function formularEingabe(t) {
  const a = K.wurzel, n = t.dataset.f;
  const istHaken = t.type === 'checkbox';
  const neu = istHaken ? t.checked : t.value;
  const auto = FA.auto[n] ?? (istHaken ? false : '');
  const o = ((a.overrides ??= {})[FA.fid] ??= {});
  if (istHaken ? neu === !!auto : String(neu) === String(auto)) delete o[n]; else o[n] = neu;
  const kl = (n in o) ? 'man' : (neu ? 'auto' : '');
  app.querySelectorAll('[data-f]').forEach((el) => {
    if (el.dataset.f !== n) return;
    const kasten = el.type === 'checkbox' ? el.parentElement : el;
    kasten.classList.remove('auto', 'man');
    if (kl) kasten.classList.add(kl);
    if (el !== t) { if (el.type === 'checkbox') el.checked = neu; else el.value = neu; }
  });
  K.speichern();
}

// ---------------------------------------------------------------- PDF
function herunterladen(blob, name) {
  const url = URL.createObjectURL(blob);
  const l = document.createElement('a');
  l.href = url; l.download = name;
  document.body.appendChild(l); l.click(); l.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const dateiBasis = (a) => (Z.zeile(a.person.name, a.person.vorname).replace(/, /g, '_') || 'Akte') + (a.az ? '_' + a.az : '');
async function pdfLaden(a, fid) {
  try {
    await jetztSpeichern();
    const r = await api('POST', `/api/formulare/${fid}/pdf`, { werte: werte(a, fid).alle });
    herunterladen(await r.blob(), `${dateiBasis(a)}_${FORM_KURZ[fid]}.pdf`.replace(/[\\/:*?"<>|]/g, '-'));
    toast('PDF erzeugt: ' + FORM_KURZ[fid]);
  } catch (e) { toast('PDF konnte nicht erzeugt werden: ' + e.message, true); }
}

// ---------------------------------------------------------------- Aktionen
const aktuelleAkte = () => (K.wurzel && K.wurzel.glaeubiger ? K.wurzel : null);
const aktionen = {
  async neueAkte() {
    const a = await (await api('POST', '/api/akten', neueAkte())).json();
    S.akten.unshift(a);
    DEMO.hash = `#/akte/${a.id}/person`;
  },
  async beispiel() {
    const a = await (await api('POST', '/api/akten', beispielAkte())).json();
    S.akten.unshift(a);
    DEMO.hash = `#/akte/${a.id}/formulare`;
  },
  oeffnen(b) { DEMO.hash = `#/akte/${b.dataset.id}/person`; },
  neu(b) {
    const arr = hole(K.wurzel, b.dataset.pfad);
    arr.push(JSON.parse(b.dataset.vorlage));
    K.speichern(); zeichne();
  },
  weg(b) {
    hole(K.wurzel, b.dataset.pfad).splice(+b.dataset.i, 1);
    K.speichern(); zeichne();
  },
  glNeu() {
    const a = aktuelleAkte();
    a.glaeubiger.push(Object.assign({}, LEERER_GL));
    offeneGl.add(a.glaeubiger.length - 1);
    K.speichern(); zeichne();
    const neu = app.querySelector('details.gl:last-of-type input');
    if (neu) neu.focus();
  },
  glWeg(b) {
    const a = aktuelleAkte(), i = +b.dataset.i;
    if (!confirm(`Gläubiger „${a.glaeubiger[i].name || 'ohne Namen'}“ wirklich entfernen?`)) return;
    a.glaeubiger.splice(i, 1);
    offeneGl.clear();
    K.speichern(); zeichne();
  },
  glImport() {
    const a = aktuelleAkte();
    const text = document.getElementById('glImport').value;
    let n = 0;
    text.split(/\r?\n/).forEach((zl) => {
      const t = zl.split(/\t|;/).map((x) => x.trim());
      if (!t[0]) return;
      const m = /^(\d{4,5})\s+(.*)$/.exec(t[2] || '');
      const betrag = (x) => (Z.zahl(x) !== null ? Z.eur(x) : '');
      a.glaeubiger.push({ name: t[0], strasse: t[1] || '', plz: m ? m[1] : '', ort: m ? m[2] : (t[2] || ''), grund: t[3] || '', haupt: betrag(t[4]),
        zinsen: betrag(t[5]), kosten: betrag(t[6]), az: t[7] || '', zinsenBis: '', tituliert: false, nahestehend: false, sicherheit: '', kategorie: 'sonstige' });
      n++;
    });
    if (!n) return toast('Keine Zeilen erkannt.', true);
    K.speichern(); zeichne();
    toast(`${n} Gläubiger übernommen.`);
  },
  async akteWeg() {
    const a = aktuelleAkte();
    if (!confirm(`Akte „${aktenName(a)}“ löschen?\n\nDie Datei wird in den Ordner daten/papierkorb verschoben und kann von dort wiederhergestellt werden.`)) return;
    clearTimeout(speicherTimer); ungespeichert = null;
    await api('DELETE', '/api/akten/' + a.id);
    S.akten = S.akten.filter((x) => x.id !== a.id);
    DEMO.hash = '#/';
  },
  pdf(b) { pdfLaden(aktuelleAkte(), b.dataset.fid); },
  async glListe() {
    try {
      const r = await api('POST', '/api/tabelle/pdf', Z.glaeubigerliste(aktuelleAkte(), S.einst));
      herunterladen(await r.blob(), `${dateiBasis(aktuelleAkte())}_Glaeubigerliste.pdf`);
    } catch (e) { toast('PDF konnte nicht erzeugt werden: ' + e.message, true); }
  },
  async alle(b) {
    const a = aktuelleAkte();
    b.disabled = true;
    try {
      await jetztSpeichern();
      const dokumente = S.formulare.filter((fm) => !fm.fehlt)
        .filter((fm) => !((fm.id === 'rsb' && !a.antrag.rsb) || (['vks', 'erklaerung'].includes(fm.id) && !a.antrag.stundung)))
        .map((fm, i) => ({ formular: fm.id, werte: werte(a, fm.id).alle, name: `${i + 1}_${FORM_KURZ[fm.id]}` }));
      if (a.glaeubiger.length) dokumente.push({ tabelle: Z.glaeubigerliste(a, S.einst), name: `${dokumente.length + 1}_Glaeubigerliste` });
      const ordner = dateiBasis(a);
      const r = await (await api('POST', '/api/ausgabe', { ordner, dokumente })).json();
      toast(`${r.dateien.length} PDF-Dateien abgelegt in ${r.ordner}`, false, { text: 'Ordner öffnen', aktion: () => api('POST', '/api/ordner-oeffnen', { ordner }).catch((e) => toast(e.message, true)) });
    } catch (e) { toast('Erzeugen fehlgeschlagen: ' + e.message, true); }
    b.disabled = false;
  },
  zoom(b) { FA.zoom = Math.min(2.5, Math.max(1, FA.zoom + parseFloat(b.dataset.d))); zeichne(); },
  zurueck() {
    const a = aktuelleAkte(), o = (a.overrides || {})[FA.fid] || {};
    const fm = S.formulare.find((f) => f.id === FA.fid);
    const namen = fm.felder.filter((f) => f.p === FA.nr && f.n in o).map((f) => f.n);
    if (!namen.length) return toast('Auf dieser Seite gibt es keine Handeinträge.');
    if (!confirm(`${new Set(namen).size} Handeinträge dieser Seite verwerfen?`)) return;
    namen.forEach((n) => delete o[n]);
    K.speichern(); zeichne();
  },
};

// ---------------------------------------------------------------- Glaeubigerschreiben einlesen und pruefen
const PRUEF = { i: 0, seite: 1, laeuft: false };
const LEERER_GL = { name: '', vertreter: '', strasse: '', plz: '', ort: '', az: '', grund: '', haupt: '', zinsen: '', zinsenBis: '', kosten: '',
  tituliert: false, nahestehend: false, sicherheit: '', kategorie: 'sonstige' };
const normName = (s) => String(s || '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9äöü]+/g, ' ').trim();

// Stammdaten: alle Glaeubiger mit Anschrift aus allen Akten dieses Bueros
function stamm() {
  const m = new Map();
  S.akten.forEach((a) => (a.glaeubiger || []).forEach((g) => {
    const k = normName(g.name);
    if (k.length < 3 || !(g.strasse || g.ort)) return;
    m.set(k, { name: String(g.name).trim(), strasse: g.strasse || '', plz: g.plz || '', ort: g.ort || '', kategorie: g.kategorie || 'sonstige' });
  }));
  return m;
}
function findeDublette(a, v) {
  const n = normName(v.name), az = String(v.az || '').replace(/\s/g, '').toLowerCase();
  return a.glaeubiger.findIndex((g) => {
    const m = normName(g.name);
    if (az && az === String(g.az || '').replace(/\s/g, '').toLowerCase()) return true;
    return n.length >= 5 && m.length >= 5 && (n === m || n.includes(m) || m.includes(n));
  });
}

function einlesenKarte() {
  const n = stamm().size;
  return `<section class="karte"><h2>Gläubigerschreiben einlesen<span class="hinweis">Mahnungen, Forderungsaufstellungen, Inkasso- und Behördenschreiben</span></h2>
    <div class="einlesen">
      <label class="abwurf" id="abwurf" tabindex="0"><input type="file" id="schreiben" multiple accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.bmp,.webp,.txt" hidden>
        <b>Schreiben hierher ziehen oder klicken</b>
        <span id="abwurfText">PDF, Scan oder Handyfoto, ein Schreiben je Datei. Gläubiger, Aktenzeichen und Beträge werden vorgeschlagen – Sie prüfen und übernehmen.</span></label>
      <button type="button" class="abwurf handy" data-act="handy"><b>Mit dem Handy fotografieren</b>
        <span>QR-Code scannen, Schreiben fotografieren – sie landen direkt hier in der Akte.</span></button>
    </div>
    <p class="pruef-fuss">${S.ki.lesenAktiv ? '<b>KI-Lesen ist eingeschaltet:</b> Jedes Schreiben wird zusätzlich vollständig an Anthropic übertragen (Einstellungen › KI-Unterstützung).'
    : 'Die Schreiben werden auf diesem Rechner gelesen und bei der Akte abgelegt' + (S.ki.rechercheAktiv ? '. Fehlt die Anschrift eines Unternehmens oder einer Behörde, wird nur dessen Name für eine Internetsuche übertragen.' : ', nichts wird ins Internet übertragen.')}${n ? ` Aus Ihren Akten sind ${n} Gläubiger mit Anschrift bekannt; sie werden beim Eintippen des Namens vorgeschlagen.` : ''}</p></section>`;
}

function pruefAnsicht(a) {
  const n = a.eingang.length;
  if (!n) return '';
  PRUEF.i = Math.min(Math.max(0, PRUEF.i), n - 1);
  const i = PRUEF.i, e = a.eingang[i], v = e.vorschlag, p = `eingang.${i}.vorschlag.`;
  const seiten = (e.seiten || []).length || 1;
  PRUEF.seite = Math.min(Math.max(1, PRUEF.seite), seiten);
  const uns = new Set(e.unsicher || []);
  const pf = (label, k, o = {}) => feld(label, p + k, o).replace('<label class="', `<label data-st="${k}" class="${uns.has(k) ? 'unsicher ' : ''}`);
  const dub = findeDublette(a, v);
  const hinweise = [...(e.hinweise || [])];
  if (dub >= 0) hinweise.unshift(`Sieht nach Gläubiger Nr. ${dub + 1} aus (${a.glaeubiger[dub].name}). Sie können ihn mit diesen Angaben aktualisieren oder einen weiteren Gläubiger anlegen.`);
  const url = `belege/${e.beleg}`;
  return `<section class="karte pruef" id="pruef">
    <h2>Schreiben prüfen<span class="hinweis">${i + 1} von ${n} · ${esc(e.datei)}${e.handy ? ' · vom Handy' : ''}${e.ocr ? ' · per Texterkennung gelesen' : ''}${e.ki ? ' · von der KI mitgelesen' : ''}</span></h2>
    <div class="pruef-raster">
      <div class="pruef-blatt">
        <div class="pruef-leiste">
          <button class="knopf klein" data-act="pruefSeite" data-d="-1" aria-label="Vorige Seite">‹</button>
          <span id="pruefSeite">Seite ${PRUEF.seite} von ${seiten}</span>
          <button class="knopf klein" data-act="pruefSeite" data-d="1" aria-label="Nächste Seite">›</button>
          <span style="flex:1"></span><a class="knopf klein" href="${url}" target="_blank" rel="noopener">Original öffnen</a>
        </div>
        <div class="pruef-bild"><div class="pruef-seite"><img id="pruefBild" src="${url}-${PRUEF.seite}.png" alt="Seite ${PRUEF.seite} des Schreibens"><div class="marke" id="pruefMarke" hidden></div></div></div>
      </div>
      <div class="pruef-felder">
        ${hinweise.length ? `<ul class="pruef-hinweise">${hinweise.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
        <div class="raster">
          ${pf('Gläubiger', 'name', { b: 12, liste: 'glStamm' })}
          ${pf('Vertreten durch (Inkasso, Kanzlei)', 'vertreter', { b: 12 })}
          ${pf('Straße / Postfach', 'strasse', { b: 12 })}${pf('PLZ', 'plz', { b: 4 })}${pf('Ort', 'ort', { b: 8 })}
          ${S.ki.rechercheAktiv ? `<div class="f pruef-recherche"><button class="knopf klein" data-act="kiAnschrift" data-pfad="eingang.${i}.vorschlag">Anschrift im Internet recherchieren</button><span>übertragen wird nur der Name des Gläubigers</span></div>` : ''}
          ${pf('Aktenzeichen des Gläubigers', 'az', { b: 6 })}${pf('Art', 'kategorie', { typ: 'select', opt: Z.GL_KATEGORIEN, ohneLeer: true, b: 6 })}
          ${pf('Forderungsgrund', 'grund', { b: 12 })}
          ${pf('Hauptforderung', 'haupt', { typ: 'num', b: 4 })}${pf('Zinsen', 'zinsen', { typ: 'num', b: 4 })}${pf('Kosten', 'kosten', { typ: 'num', b: 4 })}
          ${pf('Zinsen berechnet bis', 'zinsenBis', { typ: 'date', b: 6 })}${pf('Forderung tituliert', 'tituliert', { typ: 'check', b: 6 })}
        </div>
        <p class="pruef-summe">Gesamtforderung <b data-out="pruef.summe"></b></p>
        <div class="pruef-knoepfe">
          ${dub >= 0 ? `<button class="knopf haupt" data-act="pruefNimm" data-ziel="${dub}">Gläubiger Nr. ${dub + 1} aktualisieren</button><button class="knopf" data-act="pruefNimm">Als weiteren Gläubiger anlegen</button>`
    : '<button class="knopf haupt" data-act="pruefNimm">Gläubiger übernehmen</button>'}
          <button class="knopf leer" data-act="pruefWeg">Verwerfen</button>
          <span style="flex:1"></span>
          ${n > 1 ? `<button class="knopf klein" data-act="pruefNav" data-d="-1" ${i ? '' : 'disabled'}>‹ Voriges</button><button class="knopf klein" data-act="pruefNav" data-d="1" ${i < n - 1 ? '' : 'disabled'}>Nächstes ›</button>` : ''}
        </div>
        <p class="pruef-fuss">Gelb markierte Felder sind unsicher erkannt. Ein Klick in ein Feld zeigt die Fundstelle im Schreiben.</p>
      </div>
    </div></section>`;
}
function pruefSeiteSetzen(nr) {
  const a = aktuelleAkte(), e = a && a.eingang[PRUEF.i], bild = document.getElementById('pruefBild');
  if (!e || !bild) return;
  const n = (e.seiten || []).length || 1;
  PRUEF.seite = Math.min(Math.max(1, nr), n);
  bild.src = `belege/${e.beleg}-${PRUEF.seite}.png`;
  document.getElementById('pruefSeite').textContent = `Seite ${PRUEF.seite} von ${n}`;
  document.getElementById('pruefMarke').hidden = true;
}
// Fundstelle einer Angabe im Schreiben markieren
function pruefZeige(k, rollen) {
  const a = aktuelleAkte(), e = a && a.eingang[PRUEF.i], marke = document.getElementById('pruefMarke');
  if (!e || !marke) return;
  const st = (e.stellen || {})[k];
  if (!st) { marke.hidden = true; return; }
  if (st.s !== PRUEF.seite) pruefSeiteSetzen(st.s);
  const [x0, y0, x1, y1] = st.r;
  Object.assign(marke.style, { left: (x0 * 100 - 0.7) + '%', top: (y0 * 100 - 0.4) + '%', width: ((x1 - x0) * 100 + 1.4) + '%', height: ((y1 - y0) * 100 + 0.8) + '%' });
  marke.hidden = false;
  if (rollen) {
    const kasten = marke.closest('.pruef-bild');
    const oben = marke.offsetTop - kasten.clientHeight / 3;
    if (marke.offsetTop < kasten.scrollTop || marke.offsetTop > kasten.scrollTop + kasten.clientHeight - 40) kasten.scrollTo({ top: Math.max(0, oben), behavior: 'smooth' });
  }
}
async function leseEin(dateien) {
  const a = aktuelleAkte(), liste = [...dateien];
  if (!a || !liste.length) return;
  if (PRUEF.laeuft) return toast('Es werden gerade Schreiben gelesen – bitte einen Moment warten.');
  PRUEF.laeuft = true;
  const text = (t) => { const el = document.getElementById('abwurfText'); if (el) el.textContent = t; };
  const erste = a.eingang.length;
  let gut = 0;
  try {
    await jetztSpeichern();
    for (let k = 0; k < liste.length; k++) {
      const d = liste[k];
      text(`Lese ${k + 1} von ${liste.length}: ${d.name} …${S.ki.lesenAktiv ? ' (die KI liest mit, das dauert etwas länger)' : ''}`);
      try {
        if (d.size > 40e6) throw new Error('Datei ist größer als 40 MB');
        const daten = await new Promise((ok, nein) => {
          const r = new FileReader();
          r.onload = () => ok(String(r.result).split(',')[1] || '');
          r.onerror = () => nein(new Error('Datei nicht lesbar'));
          r.readAsDataURL(d);
        });
        const erg = await (await api('POST', '/api/erkennung', { akte: a.id, name: d.name, daten })).json();
        delete erg.text;
        a.eingang.push(erg);
        gut++;
      } catch (err) { toast(`${d.name}: ${err.message}`, true); }
    }
  } finally { PRUEF.laeuft = false; }
  if (gut) { PRUEF.i = erste; PRUEF.seite = 1; speichereAkte(a); }
  if (aktuelleAkte() === a && DEMO.hash.includes('/glaeubiger')) zeichne();
  if (gut) {
    toast(`${gut} Schreiben gelesen – bitte prüfen und übernehmen.`);
    const el = document.getElementById('pruef');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
Object.assign(aktionen, {
  pruefSeite(b) { pruefSeiteSetzen(PRUEF.seite + (+b.dataset.d)); },
  pruefNav(b) { PRUEF.i += +b.dataset.d; PRUEF.seite = 1; zeichne(); },
  pruefWeg() {
    const a = aktuelleAkte(), e = a.eingang[PRUEF.i];
    if (!confirm(`Vorschlag aus „${e.datei}“ verwerfen?\n\nDas Schreiben selbst bleibt im Ordner daten/belege der Akte liegen.`)) return;
    a.eingang.splice(PRUEF.i, 1);
    PRUEF.seite = 1;
    K.speichern(); zeichne();
  },
  pruefNimm(b) {
    const a = aktuelleAkte(), e = a.eingang[PRUEF.i], v = e.vorschlag;
    if (!String(v.name || '').trim()) return toast('Bitte zuerst den Namen des Gläubigers eintragen.', true);
    const ziel = b.dataset.ziel !== undefined ? +b.dataset.ziel : -1;
    if (ziel >= 0) {
      const g = a.glaeubiger[ziel];
      // Betraege gehoeren zusammen: nennt das neue Schreiben welche, ersetzen sie den alten Stand vollstaendig
      const betraege = ['haupt', 'zinsen', 'kosten', 'zinsenBis'];
      const neuerStand = betraege.some((k) => v[k]);
      Object.keys(v).forEach((k) => {
        if (betraege.includes(k) ? neuerStand : (v[k] !== '' && v[k] !== false && !(k === 'kategorie' && v[k] === 'sonstige'))) g[k] = v[k];
      });
      g.beleg = e.beleg;
      offeneGl.add(ziel);
    } else {
      a.glaeubiger.push(Object.assign({}, LEERER_GL, v, { beleg: e.beleg }));
    }
    a.eingang.splice(PRUEF.i, 1);
    PRUEF.seite = 1;
    K.speichern(); zeichne();
    toast(ziel >= 0 ? `Gläubiger Nr. ${ziel + 1} aktualisiert.` : `${v.name} als Gläubiger Nr. ${a.glaeubiger.length} übernommen.`);
  },
});
app.addEventListener('focusin', (e) => {
  const l = e.target.closest && e.target.closest('label[data-st]');
  if (l) pruefZeige(l.dataset.st, true);
});
app.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'abwurf') { e.preventDefault(); document.getElementById('schreiben').click(); }
});
// Dateien, die neben das Feld fallen, sollen nicht die Seite ersetzen
['dragover', 'drop'].forEach((typ) => window.addEventListener(typ, (e) => {
  if (!e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault();
  const feldEl = e.target.closest && e.target.closest('#abwurf');
  document.querySelectorAll('#abwurf').forEach((el) => el.classList.toggle('drueber', typ === 'dragover' && !!feldEl));
  if (typ === 'drop' && feldEl) leseEin(e.dataTransfer.files);
}));

// ---------------------------------------------------------------- Handy-Upload per QR-Code
// Das Fenster haengt ausserhalb von #app, damit es ein Neuzeichnen der Akte uebersteht. Solange es offen ist, gilt der
// Einmal-Link (der Server bekommt alle zwei Sekunden ein Lebenszeichen) und angekommene Schreiben werden abgeholt.
const HANDY = { akte: null, links: [], i: 0, takt: null, anzahl: 0, holt: false };

function qrBild(zeilen) {
  const n = zeilen.length, rand = 4;
  let d = '';
  zeilen.forEach((zeile, y) => {
    for (let x = 0; x < n; x++) {
      if (zeile[x] !== '1') continue;
      let b = 1;
      while (x + b < n && zeile[x + b] === '1') b++;
      d += `M${x + rand} ${y + rand}h${b}v1h-${b}z`;
      x += b - 1;
    }
  });
  const g = n + 2 * rand;
  return `<svg viewBox="0 0 ${g} ${g}" role="img" aria-label="QR-Code für den Handy-Upload" shape-rendering="crispEdges"><rect width="${g}" height="${g}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

// Vom Handy gelesene Schreiben in die Akte uebernehmen. Erst wenn die Akte gespeichert ist, gibt der Server sie frei.
async function handyAbholen(a, wach) {
  const r = await (await api('GET', `/api/handy/${a.id}${wach ? '?wach=1' : ''}`)).json();
  if (!r.wartend.length || HANDY.holt) return Object.assign(r, { neu: 0 });
  HANDY.holt = true;
  try {
    const bekannt = new Set([...a.eingang, ...a.glaeubiger].map((e) => e.beleg).filter(Boolean));
    const neu = r.wartend.filter((e) => !bekannt.has(e.beleg));
    if (neu.length) {
      const erster = a.eingang.length;
      a.eingang.push(...neu);
      await jetztSpeichern();
      const s = await (await api('PUT', '/api/akten/' + a.id, a)).json();
      a.geaendert = s.geaendert;
      if (aktuelleAkte() === a) { PRUEF.i = erster; PRUEF.seite = 1; }
    }
    await api('POST', `/api/handy/${a.id}/abgeholt`, { belege: r.wartend.map((e) => e.beleg) });
    if (neu.length && S.akten.includes(a)) zeichne();
    return Object.assign(r, { neu: neu.length });
  } finally { HANDY.holt = false; }
}

function handyZeichne() {
  const a = HANDY.akte, l = HANDY.links[HANDY.i];
  let h = document.getElementById('handyFenster');
  if (!h) {
    h = document.createElement('div');
    h.id = 'handyFenster';
    h.className = 'fenster-huelle';
    document.body.appendChild(h);
    h.addEventListener('click', (e) => {
      const b = e.target.closest('[data-handy]');
      if (e.target === h || (b && b.dataset.handy === 'zu')) return handySchliessen();
      if (b && b.dataset.handy === 'netz') { HANDY.i = +b.dataset.i; handyZeichne(); }
    });
  }
  h.innerHTML = `<div class="fenster" role="dialog" aria-modal="true" aria-labelledby="handyTitel">
    <h2 id="handyTitel">Schreiben mit dem Handy fotografieren<span class="hinweis">Akte ${esc(aktenName(a))}</span></h2>
    <div class="handy-raster">
      <div class="handy-qr">${qrBild(l.qr)}<code>${esc(l.url)}</code></div>
      <div>
        <ol class="handy-schritte">
          <li>Das Handy muss im <b>selben WLAN</b> sein wie dieser Rechner.</li>
          <li>Kamera öffnen und den <b>QR-Code scannen</b> – es öffnet sich die Seite „Dokumente hochladen“.</li>
          <li>Schreiben fotografieren und auf <b>Hochladen</b> tippen. Sie erscheinen hier unter „Schreiben prüfen“.</li>
        </ol>
        <p class="handy-stand" id="handyStand" data-z="wartet">Warte auf Dokumente …</p>
        <details class="handy-hilfe"><summary>Die Seite öffnet sich auf dem Handy nicht?</summary>
          <p>Ist das Handy wirklich im WLAN (nicht nur im Mobilfunknetz) und nicht im Gäste-WLAN? Beim ersten Mal fragt Windows auf diesem Rechner, ob das Programm im Netzwerk erreichbar sein darf – dort bitte „Zugriff zulassen“ wählen.</p>
          ${HANDY.links.length > 1 ? `<p>Dieser Rechner hat mehrere Netzwerkadressen. Klappt es nicht, eine andere probieren: ${HANDY.links.map((x, i) => `<button class="knopf klein${i === HANDY.i ? ' haupt' : ''}" data-handy="netz" data-i="${i}">${esc(x.adresse)}</button>`).join(' ')}</p>` : ''}
        </details>
      </div>
    </div>
    <p class="pruef-fuss">Der Code gilt nur für diese Akte und nur, solange dieses Fenster offen ist. Die Fotos gehen über das eigene Netzwerk direkt an diesen Rechner, nicht ins Internet${S.ki.lesenAktiv ? ' – das eingeschaltete KI-Lesen überträgt sie danach wie jedes andere Schreiben an Anthropic' : ''}.</p>
    <div class="fenster-knoepfe"><button class="knopf haupt" data-handy="zu">Fertig</button></div>
  </div>`;
  handyStand();
  h.querySelector('[data-handy="zu"]').focus();
}

function handyStand(r) {
  const el = document.getElementById('handyStand');
  if (!el) return;
  const n = HANDY.anzahl;
  if (r && !r.aktiv) { el.dataset.z = 'aus'; el.textContent = 'Der Code ist abgelaufen. Bitte das Fenster schließen und neu öffnen.'; return; }
  el.dataset.z = r && r.laeuft ? 'laeuft' : (n ? 'da' : 'wartet');
  el.textContent = (n ? `${n} Schreiben angekommen` : 'Warte auf Dokumente') + (r && r.laeuft ? ' – eines wird gerade gelesen …' : (n ? '.' : ' …'));
}

async function handyTakt() {
  const a = HANDY.akte;
  if (!a) return;
  try {
    const r = await handyAbholen(a, true);
    if (HANDY.akte !== a) return;
    HANDY.anzahl += r.neu;
    handyStand(r);
  } catch (_) { /* Server kurz nicht erreichbar: beim naechsten Takt wieder versuchen */ }
}

async function handySchliessen() {
  const a = HANDY.akte;
  if (!a) return;
  clearInterval(HANDY.takt);
  HANDY.akte = null;
  const h = document.getElementById('handyFenster');
  if (h) h.remove();
  const n = HANDY.anzahl;
  try {
    await api('DELETE', `/api/handy/${a.id}`);
    // was das Handy gerade noch uebertraegt, wird zu Ende gelesen und nachgeholt
    for (let i = 0, mehr = 0; i < 40; i++) {
      const r = await handyAbholen(a);
      mehr += r.neu;
      if (!r.laeuft && !r.wartend.length) { if (mehr) toast(`${mehr} weitere Schreiben vom Handy angekommen.`); break; }
      await new Promise((ok) => setTimeout(ok, 1500));
    }
  } catch (e) { toast(e.message, true); }
  if (n) toast(`${n} Schreiben vom Handy angekommen – bitte prüfen und übernehmen.`);
}

aktionen.handy = async () => {
  const a = aktuelleAkte();
  if (!a || HANDY.akte) return;
  await jetztSpeichern();
  const r = await (await api('POST', '/api/handy', { akte: a.id })).json();
  Object.assign(HANDY, { akte: a, links: r.links, i: 0, anzahl: 0 });
  handyZeichne();
  HANDY.takt = setInterval(handyTakt, 2000);
};
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && HANDY.akte) handySchliessen(); });
// Schliesst jemand den Browser bei offenem QR-Code, soll der Link sofort enden
window.addEventListener('pagehide', () => { if (HANDY.akte) fetch(`/api/handy/${HANDY.akte.id}`, { method: 'DELETE', keepalive: true }); });

// ---------------------------------------------------------------- Einstellungen
function ansichtEinstellungen() {
  ergaenze(S.einst, { kanzlei: { name: '', berater: '', strasse: '', plzOrt: '', telefon: '', email: '' }, standard: { gerichtOrt: '', gerichtStrasse: '', gerichtPlzOrt: '', ort: '' } });
  let timer;
  K = { wurzel: S.einst, speichern: () => { stand('Speichert …'); clearTimeout(timer); timer = setTimeout(() => api('PUT', '/api/einstellungen', S.einst).then(() => stand('Alle Änderungen gespeichert'), (e) => toast(e.message, true)), 400); } };
  rahmen(`<div class="kopf"><div><h1>Einstellungen</h1><div class="unter">Angaben des Büros, die in die Formulare übernommen werden</div></div></div>` +
    karte('Büro / Verfahrensbevollmächtigter', raster(
      feld('Name des Büros / der Kanzlei', 'kanzlei.name', { b: 6 }), feld('Berater/in', 'kanzlei.berater', { b: 6 }),
      feld('Straße und Hausnummer', 'kanzlei.strasse', { b: 6 }), feld('PLZ und Ort', 'kanzlei.plzOrt', { b: 6 }),
      feld('Telefon', 'kanzlei.telefon', { b: 6 }), feld('E-Mail', 'kanzlei.email', { b: 6 })), 'erscheint im Antrag unter „Verfahrensbevollmächtigter“') +
    karte('Vorgaben für neue Akten', raster(
      feld('Amtsgericht (Ort)', 'standard.gerichtOrt'), feld('Straße / Postfach des Gerichts', 'standard.gerichtStrasse'),
      feld('PLZ und Ort des Gerichts', 'standard.gerichtPlzOrt'), feld('Ort der Unterschrift', 'standard.ort'))) +
    `<section class="karte"><h2>Ablage</h2><p style="margin:0;color:var(--leise)">Akten liegen als einzelne Dateien im Programmordner unter <b>daten/akten</b>, erzeugte PDFs unter <b>ausgabe</b>.
      Für eine Datensicherung genügt es, den Ordner <b>daten</b> zu kopieren. Das Programm läuft nur auf diesem Rechner und überträgt nichts ins Internet, solange die KI-Unterstützung ausgeschaltet ist.</p></section>` + kiKarte());
}

// ---------------------------------------------------------------- KI-Unterstuetzung (freiwillig, eigener Schluessel des Bueros)
function kiKarte() {
  const k = S.ki || {}, v = k.verbrauch || {};
  let zustand;
  if (!k.bibliothek) zustand = '<b>Die KI-Bibliothek ist noch nicht eingerichtet.</b> Bitte das Programm einmal mit Internetverbindung über start.bat starten.';
  else if (k.unlesbar) zustand = '<b>Der gespeicherte Schlüssel lässt sich hier nicht entschlüsseln</b> (anderer Rechner oder anderes Windows-Konto). Bitte neu eintragen.';
  else if (k.schluessel) zustand = `Schlüssel hinterlegt (endet auf …${esc(k.endung)}).`;
  else zustand = 'Kein Schlüssel hinterlegt – die KI-Unterstützung ist aus' + (k.recherche || k.lesen ? '; die Schalter unten wirken erst mit Schlüssel.' : '.');
  const seit = v.seit ? new Date(v.seit + 'T00:00:00').toLocaleDateString('de-DE') : '';
  const verbrauch = v.anfragen ? `Bisher ${v.anfragen} KI-Anfragen und ${v.suchen} Websuchen seit ${seit}, geschätzt ${String(v.usd.toFixed(2)).replace('.', ',')} US-Dollar. Maßgeblich ist die Abrechnung bei Anthropic. ` : '';
  return `<section class="karte" id="kiKarte"><h2>KI-Unterstützung<span class="hinweis">freiwillig · ohne Schlüssel bleibt alles auf diesem Rechner</span></h2>
    <p class="ki-text">Mit einem eigenen API-Schlüssel von Anthropic (console.anthropic.com) kann das Programm fehlende Anschriften im Internet nachschlagen
      und Schreiben zusätzlich von der KI „Claude“ lesen lassen. Abgerechnet wird nach Verbrauch direkt zwischen Ihnen und Anthropic.
      Verwendet wird das günstigste Claude-Modell (Haiku 5.5): Eine Recherche kostet geschätzt 1 bis 4 US-Cent, vor allem für die Websuche (1 Cent je Suche),
      das Lesen eines Schreibens meist weniger als 1 Cent.</p>
    <p class="ki-zustand">${zustand}</p>
    <div class="ki-zeile"><input type="password" id="kiSchluessel" class="suche" placeholder="sk-ant-…" autocomplete="off" spellcheck="false" aria-label="API-Schlüssel">
      <button class="knopf haupt" data-act="kiSchluessel">Schlüssel speichern</button>
      ${k.schluessel ? '<button class="knopf" data-act="kiTest">Verbindung testen</button><button class="knopf leer" data-act="kiSchluesselWeg">Schlüssel löschen</button>' : ''}</div>
    <label class="ki-schalter"><input type="checkbox" id="kiRecherche" ${k.recherche ? 'checked' : ''}>
      <span><b>Fehlende Anschriften im Internet recherchieren</b>Übertragen wird nur der Name des Gläubigers und, falls bekannt, sein Ort – keine Angaben zum Mandanten.
        Namen von Mandanten werden nie gesucht, Privatpersonen nur nach Rückfrage. Die gefundene Anschrift erscheint mit Quelle als Vorschlag zum Prüfen.</span></label>
    <label class="ki-schalter"><input type="checkbox" id="kiLesen" ${k.lesen ? 'checked' : ''}>
      <span><b>Schreiben zusätzlich von der KI lesen lassen</b>Die KI erkennt Gläubiger, Vertreter, Aktenzeichen und Beträge auch bei ungewohnten Layouts; Abweichungen
        zur lokalen Erkennung werden markiert. <em>Dabei wird das vollständige Schreiben an Anthropic übertragen – mit Name, Anschrift und Schulden des Mandanten.</em>
        Nur einschalten, wenn ein Vertrag zur Auftragsverarbeitung mit Anthropic besteht und es mit Ihrer Verschwiegenheitspflicht vereinbar ist.</span></label>
    <p class="pruef-fuss">${verbrauch}Der Schlüssel liegt verschlüsselt in daten/ki.json und ist an dieses Windows-Konto gebunden; nach einem Umzug auf einen anderen Rechner wird er neu eingetragen.</p></section>`;
}
async function kiSetze(aenderung) {
  S.ki = await (await api('PUT', '/api/ki', aenderung)).json();
  zeichne();
}
function kiSchalter(t) {
  const lesen = t.id === 'kiLesen';
  if (lesen && t.checked && !confirm('Schreiben von der KI lesen lassen?\n\nAb jetzt wird jedes eingelesene Schreiben vollständig an Anthropic übertragen – '
    + 'mit Name, Anschrift und Schulden des Mandanten.\n\nBitte nur bestätigen, wenn ein Vertrag zur Auftragsverarbeitung besteht und '
    + 'Ihre Verschwiegenheitspflicht das zulässt.')) { t.checked = false; return; }
  const an = t.checked;
  kiSetze({ [lesen ? 'lesen' : 'recherche']: an }).then(() => {
    const wirkt = lesen ? S.ki.lesenAktiv : S.ki.rechercheAktiv;
    toast(!an ? 'Ausgeschaltet.' : (wirkt ? 'Eingeschaltet.' : 'Vorgemerkt – wirkt, sobald Schlüssel und KI-Bibliothek vorhanden sind.'));
  }, (e) => { t.checked = !an; toast(e.message, true); });
}
Object.assign(aktionen, {
  async kiSchluessel() {
    const el = document.getElementById('kiSchluessel'), wert = el.value.trim();
    if (!wert) { el.focus(); return toast('Bitte den API-Schlüssel in das Feld einfügen.', true); }
    await kiSetze({ schluessel: wert });
    toast('Schlüssel gespeichert. Mit „Verbindung testen“ lässt er sich prüfen.');
  },
  async kiSchluesselWeg() {
    if (!confirm('Den hinterlegten API-Schlüssel löschen?\n\nDie KI-Unterstützung ist danach aus.')) return;
    await kiSetze({ schluessel: '' });
    toast('Schlüssel gelöscht.');
  },
  async kiTest(b) {
    b.disabled = true;
    try {
      const r = await (await api('POST', '/api/ki/test', {})).json();
      toast(`Verbindung steht – der Schlüssel gilt und das Modell ${r.modell} ist erreichbar.`);
    } finally { b.disabled = false; }
  },
  // Anschrift eines Glaeubigers im Internet nachschlagen; data-pfad zeigt auf den Glaeubiger oder den Vorschlag
  async kiAnschrift(b) {
    const wurzel = K.wurzel, speichern = K.speichern, pfad = b.dataset.pfad, ziel = hole(wurzel, pfad);
    const name = String((ziel && ziel.name) || '').trim();
    if (!name) return toast('Bitte zuerst den Namen des Gläubigers eintragen.', true);
    const frage = { name, ort: ziel.strasse ? '' : (ziel.ort || '') }, beschriftung = b.textContent;
    b.disabled = true; b.textContent = 'Suche läuft …';
    try {
      let r = await (await api('POST', '/api/ki/anschrift', frage)).json();
      if (r.rueckfrage) {
        if (!confirm(`„${name}“ sieht nicht nach einem Unternehmen oder einer Behörde aus.\n\nFür die Suche wird dieser Name ins Internet übertragen. Trotzdem suchen?`)) return;
        r = await (await api('POST', '/api/ki/anschrift', Object.assign({ privatOk: true }, frage))).json();
      }
      if (!r.gefunden) return toast('Keine belegte Anschrift gefunden. ' + (r.anmerkung || ''), true);
      if (hole(wurzel, pfad) !== ziel) return;          // inzwischen entfernt oder umsortiert
      const neu = Z.zeile(r.strasse, Z.plzOrt(r)), bisher = Z.zeile(ziel.strasse, Z.plzOrt(ziel));
      if (bisher && bisher !== neu && !confirm(`Bisher eingetragen:\n${bisher}\n\nGefunden auf ${r.quelle}:\n${neu}\n\nDie Anschrift ersetzen?`)) return;
      Object.assign(ziel, { strasse: r.strasse, plz: r.plz, ort: r.ort });
      const pm = /^eingang\.(\d+)\.vorschlag$/.exec(pfad);
      if (pm) {
        const e = wurzel.eingang[+pm[1]], teile = ['strasse', 'plz', 'ort'];
        e.unsicher = [...new Set([...(e.unsicher || []), ...teile])];
        teile.forEach((k) => { if (e.stellen) delete e.stellen[k]; });
        e.hinweise = (e.hinweise || []).filter((h) => !h.includes('keine Anschrift des Gläubigers') && !h.startsWith('Anschrift im Internet') && !h.startsWith('Anschrift-Recherche'));
        e.hinweise.push(r.hinweis);
      }
      speichern();
      if (K.wurzel === wurzel) zeichne();
      toast(r.hinweis);
    } finally { b.disabled = false; b.textContent = beschriftung; }
  },
});

// ---------------------------------------------------------------- Beispielakte
function beispielAkte() {
  const a = neueAkte();
  const g = (name, strasse, plz, ort, grund, haupt, zinsen, kosten, extra = {}) => Object.assign({ name, strasse, plz, ort, az: '', grund, haupt, zinsen, zinsenBis: '2026-11-30', kosten, tituliert: false, nahestehend: false, sicherheit: '', kategorie: 'sonstige' }, extra);
  Object.assign(a, { az: 'BEISPIEL-001', status: 'bearbeitung', notiz: 'Frei erfundene Beispielakte zum Ausprobieren.' });
  Object.assign(a.gericht, { ort: 'Musterstadt', strasse: 'Gerichtsstraße 1', plzOrt: '12345 Musterstadt' });
  Object.assign(a.person, { name: 'Mustermann', vorname: 'Erika', geburtsname: 'Beispiel', geburtsdatum: '1984-05-17', geburtsort: 'Musterstadt', strasse: 'Lindenweg 12',
    plz: '12345', ort: 'Musterstadt', mobil: '0170 0000000', email: 'erika.mustermann@example.org', familienstand: 'geschieden', familienstandSeit: '2022-09-01',
    berufErlernt: 'Friseurin', taetigAls: 'Angestellte Friseurin', selbstAls: 'Inhaberin Friseursalon', selbstVon: '2017-04-01', selbstBis: '2024-12-31' });
  Object.assign(a.antrag, { datum: new Date().toISOString().slice(0, 10) });
  a.rsbFrueher.gestellt = 'nein';
  Object.assign(a.insolvenz, { grund: 'zahlungsunfaehig', taetig: 'war', arbeitsverbindlichkeiten: 'nein',
    ursachen: 'Umsatzeinbruch des Friseursalons ab 2022 durch Wegfall von Stammkundschaft und gestiegene Miet- und Energiekosten. Zur Überbrückung aufgenommene Darlehen konnten nach der Scheidung nicht mehr bedient werden. Der Betrieb wurde zum 31.12.2024 eingestellt.' });
  Object.assign(a.betrieb, { name: 'Salon Haarmonie, Inh. Erika Mustermann', anschrift: 'Marktplatz 3, 12345 Musterstadt', zweig: 'Friseurhandwerk', hr: 'nein', alter: 'unter8',
    besteht: 'nein', mitarbeiter: '0', keineMitarbeiterSeit: '2024-12-31', sv: 'ja', svRueckstand: '2.140,00', svBei: 'AOK Musterland', lohn: 'keine', raeume: 'keine', raeumeSeit: '2024-12-31',
    stbName: 'Steuerbüro Beispiel', stbAnschrift: 'Bahnhofstraße 8, 12345 Musterstadt', stbTelefon: '01234 000000' });
  a.glaeubiger = [
    g('Sparkasse Musterstadt', 'Hauptstraße 1', '12345', 'Musterstadt', 'Geschäftsdarlehen vom 15.03.2021', '28.400,00', '1.912,50', '', { tituliert: true }),
    g('Finanzamt Musterstadt', 'Amtsweg 5', '12345', 'Musterstadt', 'Umsatzsteuer 2023 und 2024', '9.870,00', '412,00', '85,00', { kategorie: 'finanz' }),
    g('AOK Musterland', 'Gesundheitsplatz 2', '12340', 'Musterburg', 'Sozialversicherungsbeiträge 2024', '2.140,00', '96,30', '', { kategorie: 'sozial' }),
    g('Hausverwaltung Marktplatz GbR', 'Marktplatz 3', '12345', 'Musterstadt', 'Gewerbemiete 09–12/2024', '5.600,00', '', '120,00'),
    g('Friseurbedarf Nord GmbH', 'Industriestraße 44', '20000', 'Beispielhafen', 'Warenlieferungen 2024', '3.215,80', '88,10', '65,00', { tituliert: true }),
    g('Stadtwerke Musterstadt', 'Energieallee 9', '12345', 'Musterstadt', 'Strom und Gas Geschäftsräume', '1.890,45', '', '40,00'),
    g('Leasingbank Süd AG', 'Finanzring 20', '80000', 'Musterhausen', 'Restforderung Leasing Salonausstattung', '6.300,00', '210,00', '', { sicherheit: 'Sicherungseigentum Salonausstattung' }),
  ];
  a.vermoegen.konten = [{ art: 'giro', bank: 'Sparkasse Musterstadt', nr: 'DE00 0000 0000 0000 0000 00', stichtag: a.antrag.datum, stand: '214,36' }];
  a.vermoegen.gegenstaende = [{ art: 'pkw', bez: 'VW Polo, MU-EM 123, Baujahr 2012, 186.000 km, Brief bei Halterin', wert: '1.800,00' }];
  a.vermoegen.kasse = '60,00';
  a.vermoegen.vollstaendig = true;
  Object.assign(a.einkommen.arbeit, { taetigkeit: 'Friseurin (Teilzeit 30 Std.)', firma: 'Haarstudio Beispiel GmbH', strasse: 'Ringstraße', hausnr: '21', plz: '12345', ort: 'Musterstadt', netto: '1.420,00', brutto: '1.850,00' });
  a.einkommen.leistungen = [{ art: 'kindergeld', stelle: 'Familienkasse Musterland, KG-Nr. 000FK000000', betrag: '255,00' }, { art: 'unterhalt', stelle: 'Max Mustermann (Kindesvater)', betrag: '300,00' }];
  a.einkommen.vollstaendig = true;
  a.unterhalt = [{ name: 'Mustermann, Lena', geb: '2015-08-03', verhaeltnis: 'Kind', art: 'natural', betrag: '', einnahmen: 'nein', einnahmenBetrag: '', anschrift: '' }];
  Object.assign(a.wohnen, { qm: '62', zimmer: '3', personen: '2', kalt: '540,00', heizung: '95,00', neben: '110,00', selbst: '745,00' });
  a.verpflichtungen = [{ art: 'Kfz-Haftpflicht, Beispiel Versicherung AG', betrag: '42,50', mit: '', rest: '' }];
  return a;
}

// ---------------------------------------------------------------- Ereignisse und Start
app.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.f !== undefined) return formularEingabe(t);
  if (t.dataset.p !== undefined) {
    setze(K.wurzel, t.dataset.p, t.type === 'checkbox' ? t.checked : t.value);
    const pm = /^eingang\.(\d+)\.vorschlag\.(\w+)$/.exec(t.dataset.p);
    if (pm) {           // von Hand bestaetigt oder geaendert: nicht mehr unsicher
      const e = K.wurzel.eingang[+pm[1]];
      e.unsicher = (e.unsicher || []).filter((k) => k !== pm[2]);
      const l = t.closest('label');
      if (l) l.classList.remove('unsicher');
    }
    K.speichern();
    ausgaben();
  } else if (t.id === 'suche') {
    const q = t.value.trim().toLowerCase();
    app.querySelectorAll('tr.zeile').forEach((z) => { z.hidden = !!q && !z.dataset.suche.includes(q); });
  }
});
app.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'seitenwahl') { DEMO.hash = DEMO.hash.replace(/\/\d+$/, '/' + t.value); return; }
  if (t.id === 'schreiben') { const dateien = [...t.files]; t.value = ''; leseEin(dateien); return; }
  if (t.id === 'kiRecherche' || t.id === 'kiLesen') return kiSchalter(t);
  if (t.dataset.p === undefined) return;
  if (t.classList.contains('num')) {
    const n = Z.zahl(t.value);
    if (n !== null) { t.value = Z.eur(n); setze(K.wurzel, t.dataset.p, t.value); K.speichern(); ausgaben(); }
  }
  // bekannter Glaeubiger: Anschrift aus den Stammdaten ergaenzen
  const nm = /^(glaeubiger\.\d+|eingang\.\d+\.vorschlag)\.name$/.exec(t.dataset.p);
  if (nm) {
    const ziel = hole(K.wurzel, nm[1]), bekannt = stamm().get(normName(t.value));
    if (bekannt && ziel && !ziel.strasse && !ziel.ort) {
      Object.assign(ziel, { strasse: bekannt.strasse, plz: bekannt.plz, ort: bekannt.ort, kategorie: bekannt.kategorie });
      K.speichern(); zeichne();
      toast('Anschrift aus den Stammdaten ergänzt.');
      return;
    }
  }
  if (t.dataset.neu) zeichne();
});
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  if (e.target.closest('input, select, textarea') && b.tagName === 'TR') return;
  const f = aktionen[b.dataset.act];
  if (f) Promise.resolve(f(b, e)).catch((err) => toast(err.message, true));
});
app.addEventListener('toggle', (e) => {
  const d = e.target;
  if (d.matches && d.matches('details.gl')) { if (d.open) offeneGl.add(+d.dataset.i); else offeneGl.delete(+d.dataset.i); }
}, true);

function zeichne() {
  const y = window.scrollY;
  const t = DEMO.hash.replace(/^#\/?/, '').split('/');
  if (t[0] === 'akte') {
    const a = S.akten.find((x) => x.id === t[1]);
    if (!a) { DEMO.hash = '#/'; return; }
    if (t[2] === 'formular') ansichtFormular(a, t[3], parseInt(t[4], 10));
    else ansichtAkte(a, TABS.some(([k]) => k === t[2]) ? t[2] : 'person');
  } else if (t[0] === 'einstellungen') ansichtEinstellungen();
  else ansichtUebersicht();
  window.scrollTo(0, zeichne.letzter === DEMO.hash ? y : 0);
  zeichne.letzter = DEMO.hash;
}
DEMO.beiWechsel = () => { offeneGl.clear(); zeichne(); };

(async function start() {
  try {
    const [akten, einst, formulare, kiStand] = await Promise.all(['/api/akten', '/api/einstellungen', '/api/formulare', '/api/ki'].map((u) => api('GET', u).then((r) => r.json())));
    S.einst = einst; S.formulare = formulare; S.ki = kiStand;
    S.akten = akten.map((a) => ergaenze(a, neueAkte()));
    zeichne();
    // Schreiben, die vom Handy kamen, waehrend das Dashboard geschlossen war
    api('GET', '/api/handy').then((r) => r.json()).then(async (r) => {
      let n = 0;
      for (const id of r.akten) {
        const a = S.akten.find((x) => x.id === id);
        if (a) n += (await handyAbholen(a)).neu;
      }
      if (n) toast(`${n} Schreiben vom Handy liegen zum Prüfen bereit.`);
    }).catch(() => {});
  } catch (e) {
    app.innerHTML = `<main class="inhalt"><div class="karte"><h2>Der Server antwortet nicht</h2><p>Bitte das Programm über <b>start.bat</b> starten und diese Seite neu laden. (${esc(e.message)})</p></div></main>`;
  }
})();
