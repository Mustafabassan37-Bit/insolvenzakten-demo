'use strict';
/* Insolvenzberater-Dashboard: Oberflaeche. Daten kommen vom lokalen Server (server.py). */

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { akten: [], einst: {}, formulare: [], ki: {}, status: {}, unterlagen: {} };
const STATUS = [['aufnahme', 'Aufnahme'], ['unterlagen', 'Unterlagen fehlen'], ['bearbeitung', 'In Bearbeitung'],
  ['fertig', 'Antrag fertig'], ['eingereicht', 'Eingereicht'], ['eroeffnet', 'Verfahren eröffnet']];
const TABS = [['person', 'Person & Gericht'], ['unterlagen', 'Unterlagen'], ['mandant', 'Mandantenpost'], ['insolvenz', 'Insolvenz & Betrieb'], ['glaeubiger', 'Gläubiger'], ['anschreiben', 'Anschreiben'], ['plan', 'Plan & Auswertung'],
  ['vermoegen', 'Vermögen'], ['einkommen', 'Einkommen & Ausgaben'], ['formulare', 'Formulare']];
const VERFAHREN = [['regel', 'Firmeninsolvenz · Einzelfirma'], ['kapital', 'Firmeninsolvenz · Kapitalgesellschaft'], ['verbraucher', 'Privatinsolvenz']];
const DRUCK_BILD = '<svg class="knopf-bild" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 14h10v7H7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
const FORM_KURZ = { antrag: 'Insolvenzantrag', antragJp: 'Insolvenzantrag-Gesellschaft', rsb: 'RSB-Antrag', vks: 'Verfahrenskostenstundung', erklaerung: 'Erklaerung-Verhaeltnisse', vinso: 'Antrag-Verbraucherinsolvenz' };
let K = { wurzel: null, speichern: () => {} };          // woran die Eingabefelder der aktuellen Ansicht haengen
let SAM = null;          // Schritt für Schritt: sammelt beim Aufbau einer Seite, welche Felder zu welcher Karte gehören
const FA = { fid: null, zoom: 1.5, auto: {} };          // Zustand der Formularansicht
const offeneGl = new Set();

// ---------------------------------------------------------------- Daten
function neueAkte() {
  const st = S.einst.standard || {};
  return {
    az: '', status: 'aufnahme', notiz: '', verfahren: '',
    gericht: { ort: st.gerichtOrt || '', strasse: st.gerichtStrasse || '', plzOrt: st.gerichtPlzOrt || '', az: '' },
    person: { name: '', vorname: '', titel: '', geschlecht: '', geburtsname: '', fruehererName: '', geburtsdatum: '', geburtsort: '', strasse: '', plz: '', ort: '',
      telefon: '', telefax: '', mobil: '', email: '', familienstand: '', familienstandSeit: '', berufErlernt: '',
      taetigAls: '', selbstAls: '', selbstVon: '', selbstBis: '', erwerbslos: false, erwerbslosArt: '', erwerbslosSeit: '', erwerbslosText: '', firma: '',
      ausweis: { art: '', nummer: '', gueltigBis: '', ausgestellt: '', behoerde: '', staat: '', gelesen: '' } },
    ehegatte: { eheschliessung: '', trennung: '', netto: '', vermoegen: '', verpflichtungen: '', verpflGrund: '', schulden: '', schuldgrund: '',
      eheSchulden: '', eheSchuldenNr: '', umstaende: '', einnahmen: [], vollstaendig: false, steuern: '', sozial: '', versicherungText: '', versicherungBetrag: '', fahrtText: '', fahrtBetrag: '', werbungText: '', werbungBetrag: '' },
    antrag: { ort: st.ort || '', datum: '', rsb: true, abtretung: true, stundung: true, bevollmaechtigt: '', vollmacht: '', unterlagen: '', verzeichnis: '1A', leereBlaetter: false },
    rsbFrueher: { gestellt: '', gestelltAngaben: '', ergebnis: '', ergebnisAngaben: '', versagungsgrund: '' },
    stundung: { dritte: '', dritteBetrag: '', versicherung: '', versicherungText: '', unterhaltAnspruch: '', unterhaltAnspruchText: '', belege: '', belegeNr: false, belegDa: {}, vertreter: '' },
    insolvenz: { grund: '', ursachen: '', taetig: '', bereich: '', anwalt: false, anwaltName: '', anwaltAnschrift: '', steuerberater: false, arbeitsverbindlichkeiten: '', arbeitsBetrag: '' },
    betrieb: { name: '', anschrift: '', zweig: '', hr: '', hrGericht: '', hrNr: '', alter: '', besteht: '', mitarbeiter: '', azubis: '', keineMitarbeiterSeit: '',
      sv: '', svRueckstand: '', svBei: '', svSeit: '', lohn: '', lohnRueckstand: '', lohnFuer: '', lohnSeit: '', raeume: '', raeumeSeit: '', raeumeArt: '', miete: '', vermieter: '',
      stbName: '', stbAnschrift: '', stbTelefon: '', krankenkasse: '', mitnutzer: '', mitnutzerTelefon: '', verfahren: '', vollstaendig: false },
    // Gesellschaft (bei „Kapitalgesellschaft“): Angaben für den Antrag juristischer Personen; Miete, Buchhaltung und Steuererklärungen gelten auch für die Einzelfirma
    firma: { name: '', strasse: '', plz: '', ort: '', sitz: '', telefon: '', mobil: '', telefax: '', email: '', eigenschaft: 'gf', eigenschaftText: '',
      hr: '', hrGericht: '', hrArt: 'HRB', hrNr: '', beginn: '', gruender: '', gesellschafter: [], stammkapital: '', stammkapitalBetrag: '', eingestelltSeit: '',
      kennMa50: false, kennBilanz: false, kennUmsatz: false, gekuendigt: '', gekuendigtZum: '', mietvertrag: '', mietvertragZum: '',
      mietrueckstand: '', mietrueckstandBetrag: '', mietsicherheit: false, mietsicherheitBetrag: '', pfandrecht: false, weitereAnschriften: '',
      betriebsrat: '', betriebsratVorsitz: '', sozialplan: '', altersversorgung: '', buchhaltung: '', buchhaltungBis: '',
      est: '', kst: '', gewst: '', ust: '', ustva: '', lsta: '', jahresabschluss: '' },
    glaeubiger: [],
    plan: { art: '', netto: '', personen: '', rate: '', laufzeit: '36', beginn: '', einmal: '', sicherheiten: 'unberuehrt', regelungen: '', erlaeuterung: '' },
    // Bescheinigung über das Scheitern der außergerichtlichen Einigung (Anlagen 2 und 2 A der Verbraucherinsolvenz)
    einigung: { gescheitertAm: '', gruende: '', vollstreckung: '', vollstreckungAz: '', vollstreckungGericht: '', abweichung: '', abweichungText: '', aussicht: '', aussichtText: '' },
    eingang: [],          // gelesene Schreiben, die noch geprueft und uebernommen werden muessen
    vermoegen: { vollstaendig: false, kasse: '', konten: [], gegenstaende: [], forderungen: [], kunden: [], auftraege: [], grundstuecke: [], sonstiges: [], beteiligungen: '', anteile: [],
      schenkungen: [], schenkungJN: '', veraeusserungen: [], veraeusserungJN: '', benoetigtGrund: '',
      betrieb: { anlagen: '', anlagenBel: '', kfz: '', kfzBel: '', ausstattung: '', ausstattungBel: '', waren: '', warenBel: '' } },
    einkommen: { vollstaendig: false, leistungen: [], belegeLohn: false, belegeLeistungen: false, lebensunterhalt: '',
      arbeit: { art: '', artText: '', taetigkeit: '', firma: '', strasse: '', hausnr: '', plz: '', ort: '', personalnr: '', netto: '', brutto: '', steuern: '', sozial: '', zulagen: '', zusatz: '', weihnachtsgeld: '', urlaubsgeld: '',
        nebenjob: '', tantiemen: '', abfindung: '', abzweigung: '', versicherungText: '', versicherungBetrag: '', fahrtText: '', fahrtBetrag: '', werbungText: '', werbungBetrag: '' } },
    unterhalt: [], unterhaltKeine: false,
    wohnen: { art: '', qm: '', zimmer: '', personen: '', kalt: '', heizung: '', neben: '', selbst: '', mitbewohner: '', zinsen: '', darlehen: [] },
    verpflichtungen: [], verpflichtungenKeine: false, besondereLasten: [],
    einordnung: { selbst: '', arbeit: '' },          // Entscheidungshilfe Privat- oder Firmeninsolvenz
    schritte: { an: false, leer: {} },          // geführte Eingabe; leer = mit „keine Angabe“ abgehakte Felder (Pfad: 1), sie gehen in keinen Vordruck ein
    overrides: {}, fassung: Z.FASSUNG,
  };
}
// Geladene Akte auf den heutigen Stand bringen: Handeinträge auf die neuen Vordrucke übertragen, neue Felder leer ergänzen.
// Akten aus der Zeit vor der Auswahl der Verfahrensart wurden mit den Vordrucken der Regelinsolvenz angelegt.
const ladeAkte = (a) => { const r = ergaenze(Z.migriere(Object.assign({ verfahren: 'regel' }, a)), neueAkte()); if (r.gericht.plzOrt) r.gericht.plzOrt = Z.plzOrtText(r.gericht.plzOrt); return r; };
// Steht nur die Postleitzahl da, kommt der Ort aus dem Verzeichnis – aber nur, wenn es genau einen gibt
const nurPlz = (t) => (/^\s*\d{5}\s*$/.test(t || '') ? String(t).trim() : '');
const ortHolen = async (plz) => { try { return (await (await api('GET', '/api/ort/' + plz)).json()).ort || ''; } catch (_) { return ''; } };
async function einstOrte() {
  for (const k of [S.einst.kanzlei].concat(S.einst.briefkoepfe || [])) {
    const p = k && nurPlz(k.plzOrt), o = p && await ortHolen(p);
    if (o) k.plzOrt = p + ' ' + o;
  }
}
// „Ort 12345“ wird zu „12345 Ort“: so gehört es in die Briefe und in die Felder der Vordrucke
const einstRichten = (e) => { (e.briefkoepfe || []).forEach((k) => { if (k && !k.id) k.id = kopfName(k); }); [e.kanzlei].concat(e.briefkoepfe || []).forEach((k) => { if (k && k.plzOrt) k.plzOrt = Z.plzOrtText(k.plzOrt); }); if ((e.standard || {}).gerichtPlzOrt) e.standard.gerichtPlzOrt = Z.plzOrtText(e.standard.gerichtPlzOrt); return e; };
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

// Online-Zugang: Reisst die Verbindung zum Rechner ab, wartet die Seite und macht von selbst weiter, sobald er wieder
// antwortet. Hat er inzwischen eine neue Adresse, steht sie auf der festen Startseite (zugang.json) - dann geht es dorthin.
let verbindungWeg = false;
// Abbruch nach einer Frist. AbortSignal.timeout kennen aeltere iPads nicht - dort galt sonst jede Pruefung als gescheitert.
function frist(ms) { const h = new AbortController(); setTimeout(() => h.abort(), ms); return h.signal; }
async function antwortet(ort) {
  try {
    const r = await fetch(ort + '/api/erreichbar', { cache: 'no-store', signal: frist(8000) });
    return r.ok && (await r.json()).ok === true;
  } catch (_) { return false; }
}
async function verbindungPruefen() {
  if (verbindungWeg || !S.status.online) return;
  verbindungWeg = true;
  if (await antwortet('')) { verbindungWeg = false; return; }
  const tafel = document.createElement('div');
  tafel.className = 'verbindung';
  tafel.innerHTML = '<div><span class="kreis"></span><b>Verbindung unterbrochen</b><p>Der Online-Zugang antwortet gerade nicht. Die Seite verbindet sich von selbst wieder – bitte einen Moment warten. Ihre Akten sind gespeichert.</p></div>';
  document.body.appendChild(tafel);
  const fest = S.status.fest || '';
  const takt = setInterval(async () => {
    if (await antwortet('')) {
      clearInterval(takt);
      tafel.remove();
      verbindungWeg = false;
      if (ungespeichert) jetztSpeichern();
      return;
    }
    if (!fest) return;
    try {
      const z = await (await fetch(fest + 'zugang.json?t=' + Date.now(), { cache: 'no-store', signal: frist(8000) })).json();
      if (/^https:\/\/[a-z0-9.-]+$/.test(z.url || '') && z.url !== location.origin && await antwortet(z.url)) location.replace(z.url + '/' + location.hash);
    } catch (_) { /* Startseite gerade nicht lesbar */ }
  }, 5000);
}

async function api(methode, url, body) {
  let r;
  try {
    r = await fetch(url, { method: methode, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    verbindungPruefen();
    throw e;
  }
  if (r.status === 502 || r.status === 503 || (r.status >= 520 && r.status <= 530)) verbindungPruefen();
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
  WERTE.clear(); SCHRITTE.clear();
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
  return t;
}

// ---------------------------------------------------------------- Bausteine
function feld(label, pfad, o = {}) {
  const v = hole(K.wurzel, pfad) ?? (o.vor || '');          // vor: gilt, solange nichts eingetragen ist
  const at = `data-p="${pfad}"${o.neu ? ' data-neu="1"' : ''}`;
  const sf = SAM ? schrittFeld(label, pfad, o) : null, stern = (sf ? sf.pflicht : schrittGlPflicht(pfad)) ? STERN : '', unten = sf ? sf.knopf : '';          // Schritt für Schritt: „keine Angabe“ unter dem Feld
  const kl = 'f' + (o.b ? ' b' + o.b : '') + (sf ? sf.kl : '');
  if (o.typ === 'check') return `<label class="${kl} check"><input type="checkbox" ${at} ${v ? 'checked' : ''}><span>${esc(label)}${stern}</span>${unten}</label>`;
  let inp;
  if (o.typ === 'select') {
    inp = `<select ${at}>${o.ohneLeer ? '' : '<option value=""></option>'}${o.opt.map(([k, l]) => `<option value="${esc(k)}" ${String(v) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  } else if (o.typ === 'area') inp = `<textarea ${at} rows="${o.zeilen || 4}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}>${esc(v)}</textarea>`;
  else if (o.typ === 'date') inp = `<input type="date" ${at} value="${esc(v)}">`;
  else if (o.typ === 'farbe') inp = `<input type="color" ${at} value="${esc(v || o.vor || '#000000')}">`;
  else if (o.typ === 'num') inp = `<input type="text" inputmode="decimal" class="num" ${at} value="${esc(v)}" placeholder="${esc(o.ph || '0,00')}">`;
  else inp = `<input type="text" ${at} value="${esc(v)}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.liste ? ` list="${o.liste}" autocomplete="off"` : ''}>`;
  return `<label class="${kl}"><span>${esc(label)}${stern}</span>${inp}${unten}</label>`;
}
const JN = [['ja', 'ja'], ['nein', 'nein']];
// Breite, die ein Feld einer Listenzeile mindestens braucht. Passt nicht alles nebeneinander (iPad, schmales Fenster),
// rutscht der Rest in die naechste Zeile – sonst waeren Datum und Betraege nicht mehr lesbar.
function spaltenMass(s) {
  const fr = parseFloat(s.fr) || 1, laenge = s.typ === 'select' ? Math.max(4, ...s.opt.map(([, l]) => String(l).length)) : s.label.length;
  const min = s.typ === 'date' ? 120 : s.typ === 'num' ? 108 : s.typ === 'check' ? 36 + Math.min(12, laenge) * 7 : s.typ === 'select' ? Math.min(180, 48 + laenge * 7) : 80 + fr * 30;
  return `flex:${fr} 1 ${Math.round(min)}px`;
}
function liste(pfad, spalten, vorlage, neuText, leer) {
  const arr = hole(K.wurzel, pfad) || [], ohne = schrittListe(pfad, neuText);
  const cols = spalten.map((s) => s.fr || '1fr').join(' ') + ' 34px';
  const zeilen = arr.map((x, i) => `<div class="eintrag" style="grid-template-columns:${cols}">
      ${spalten.map((s) => feld(s.label, `${pfad}.${i}.${s.k}`, s).replace('<label ', `<label style="${spaltenMass(s)}" `)).join('')}
      <button class="knopf leer klein weg" data-act="weg" data-pfad="${pfad}" data-i="${i}" title="Zeile entfernen" aria-label="Zeile entfernen">✕</button>
    </div>`).join('');
  return `<div class="zeilen">${zeilen || (leer ? `<div class="unter" style="color:var(--leise)">${esc(leer)}</div>` : '')}</div>
    <p style="margin:10px 0 0"><button class="knopf klein" data-act="neu" data-pfad="${pfad}" data-vorlage="${esc(JSON.stringify(vorlage))}">＋ ${esc(neuText)}</button>${ohne}</p>`;
}
// Liste mit vielen Angaben je Eintrag: jeder Eintrag ein eigener Kasten im Zwölferraster. spalten: feste Liste oder (Eintrag) => Liste
function listeBreit(pfad, spalten, vorlage, name, leer) {
  const arr = hole(K.wurzel, pfad) || [], ohne = schrittListe(pfad, name);
  const kaesten = arr.map((x, i) => `<div class="eintrag breit"><div class="eintrag-kopf"><b>${esc(name)} ${i + 1}</b><button class="knopf leer klein weg" data-act="weg" data-pfad="${pfad}" data-i="${i}" title="Eintrag entfernen" aria-label="${esc(name)} ${i + 1} entfernen">✕</button></div>
      ${raster(...(typeof spalten === 'function' ? spalten(x) : spalten).map((s) => feld(s.label, `${pfad}.${i}.${s.k}`, s)))}</div>`).join('');
  return `<div class="zeilen">${kaesten || (leer ? `<div class="unter" style="color:var(--leise)">${esc(leer)}</div>` : '')}</div>
    <p style="margin:10px 0 0"><button class="knopf klein" data-act="neu" data-pfad="${pfad}" data-vorlage="${esc(JSON.stringify(vorlage))}">＋ ${esc(name)}</button>${ohne}</p>`;
}
const karte = (titel, inhalt, hinweis) => schrittKarte(titel, `<section class="karte"><h2>${esc(titel)}${hinweis ? `<span class="hinweis">${esc(hinweis)}</span>` : ''}</h2>${inhalt}</section>`);
const raster = (...felder) => `<div class="raster">${felder.join('')}</div>`;

// ---------------------------------------------------------------- Pruefung der Akte
// ---------------------------------------------------------------- Vertreter eines Gläubigers (Inkasso, Kanzlei)
// Gespeichert bleibt eine Zeile „Name, Straße, PLZ Ort“ (g.vertreter) – so lesen sie Formulare, Liste und Briefe.
// Daneben stehen die vier Teile (g.vt), damit jede Angabe ihr eigenes Feld hat und nichts verrutscht.
const vText = (v) => [String(v.name || '').trim(), String(v.strasse || '').trim(), (String(v.plz || '').trim() + ' ' + String(v.ort || '').trim()).trim()].filter(Boolean).join(', ');
function vAusText(text) {
  const t = String(text || '').split(',').map((x) => x.trim()).filter(Boolean), r = { name: '', strasse: '', plz: '', ort: '' };
  if (!t.length) return r;
  const m = /^(\d{5})\s+(\S.*)$/.exec(t[t.length - 1]);
  if (m && t.length > 1) { r.plz = m[1]; r.ort = m[2]; t.pop(); }
  const s = t[t.length - 1];
  if (t.length > 1 && (/^\s*(postfach|postbus|postf\.|post\s?box|p\.?\s?o\.?\s?box)/i.test(s) || /\D\s?\d+\s?[a-zA-Z]?(\s?[-–/]\s?\d+\s?[a-zA-Z]?)?$/.test(s))) r.strasse = t.pop();
  r.name = t.join(', ');
  return r;
}
function vTeile(g) {
  if (!g) return { name: '', strasse: '', plz: '', ort: '' };
  if (g.vt && vText(g.vt) === String(g.vertreter || '').trim()) return g.vt;
  return vAusText(g.vertreter);
}
function vSetze(g, teile) {
  g.vt = { name: teile.name || '', strasse: teile.strasse || '', plz: teile.plz || '', ort: teile.ort || '' };
  g.vertreter = vText(g.vt);
}
const glAnschriftDa = (g) => !!(g.strasse && g.ort) && !/^\s*(postfach|postbus|postf\.|post\s?box|p\.?\s?o\.?\s?box|pf\.?\s*\d)/i.test(g.strasse);
// kein Vertreter = in Ordnung; gibt es einen, gehört seine Hausanschrift vollständig dazu
function vertreterDa(g) {
  const v = vTeile(g);
  if (!(v.name || v.strasse || v.plz || v.ort)) return true;
  return !!(v.name && v.strasse && v.plz && v.ort) && !/^\s*(postfach|postbus|postf\.|post\s?box|p\.?\s?o\.?\s?box|pf\.?\s*\d)/i.test(v.strasse);
}
// Forderungen der Jobcenter zieht der Inkasso-Service der Bundesagentur für Arbeit ein; im Schreiben steht nur dessen Anschrift („Dienstgebäude“).
// Beim Einlesen trägt erkennung.py (jobcenter_einzug) sie beim Gläubiger ein, hier dasselbe für Einträge aus der Zeit davor. Einmal je Eintrag:
// Wer die Anschrift danach löscht, bekommt sie nicht wieder eingesetzt.
function jobcenterAnschriften(a) {
  let n = 0;
  for (const g of a.glaeubiger || []) {
    const name = String(g.name || '').trim();
    if (g.vAnschrift || g.strasse || g.plz || g.ort || !/^job-?\s?center/i.test(name)) continue;
    const v = vTeile(g);
    if (!(v.name && v.strasse && v.plz && v.ort) || !vertreterDa(g) || !/bundesagentur|agentur für arbeit|inkasso-?\s?service/i.test(v.name)) continue;
    Object.assign(g, { name: name.replace(/\s*\(.*$/, '') + ' (über Bundesagentur für Arbeit, Inkasso-Service)', strasse: v.strasse, plz: v.plz, ort: v.ort, vAnschrift: true });
    n++;
  }
  return n;
}
// Was bei diesem Gläubiger für die gewählte Art des Antrags noch fehlt
function glFehlt(a, g) {
  const m = [];
  if (!glAnschriftDa(g)) m.push('Anschrift');
  if (a.verfahren === 'verbraucher') {
    if (!vertreterDa(g)) m.push('Anschrift des Vertreters');
    if (!String(g.email || '').trim()) m.push('E-Mail');
  }
  return m;
}
const glFehltText = (a, g) => { const m = glFehlt(a, g); return m.length ? 'fehlt: ' + m.join(', ') : ''; };
// die vier Felder des Vertreters; pfad = Gläubiger oder Vorschlag aus einem eingelesenen Schreiben
function vertreterFelder(pfad, g, o = {}) {
  const v = vTeile(g), kl = o.unsicher ? ' unsicher' : '', st = o.st ? ' data-st="vertreter"' : '';
  const f = (label, teil, b, ph) => `<label class="f b${b}${kl}"${st}><span>${esc(label)}</span><input type="text" data-vt="${pfad}" data-teil="${teil}" value="${esc(v[teil])}"${ph ? ` placeholder="${esc(ph)}"` : ''}></label>`;
  return `<div class="f b12 vt-kopf">Vertreten durch <span>Inkasso oder Kanzlei – nur ausfüllen, wenn ein Vertreter für den Gläubiger auftritt</span></div>
    ${f('Name des Vertreters', 'name', o.schmal ? 12 : 6)}${f('Straße und Hausnummer (kein Postfach)', 'strasse', o.schmal ? 12 : 6)}
    ${f('PLZ', 'plz', o.schmal ? 4 : 2)}${f('Ort', 'ort', o.schmal ? 8 : 4)}
    ${/^\s*(postfach|postbus|postf\.|post\s?box|p\.?\s?o\.?\s?box|pf\.?\s*\d)/i.test(v.strasse) ? '<div class="f b12"><ul class="pruef-hinweise" style="margin:0"><li>Beim Vertreter steht ein Postfach – bitte dessen Hausanschrift eintragen.</li></ul></div>' : ''}`;
}
// Nennt das Schreiben nur die Anschrift des Vertreters, sieht es so aus, als sei sie übersehen worden: sagen, wo sie steht
const vAnschriftKnopf = (pfad, g) => (vTeile(g).name && vertreterDa(g) ? `<div class="f b12 pruef-recherche"><button class="knopf klein" data-act="vAnschrift" data-pfad="${pfad}">Anschrift des Vertreters übernehmen</button><span>Im Schreiben steht nur die Anschrift des Vertreters (${esc(vTeile(g).name)}). Sie ist unten unter „Vertreten durch“ eingetragen.</span></div>` : '');
// Art des Antrags: der Umschalter oben auf „Person & Gericht“
const VERF_TEXT = {
  regel: 'Antrag für natürliche Personen mit Betrieb (Regelinsolvenz). Beim Gläubiger genügt dessen Anschrift.',
  kapital: 'Für GmbH und UG gilt der Antragsvordruck für juristische Personen – unter „Formulare“ steht dann nur dieser. Restschuldbefreiung und Verfahrenskostenstundung gibt es für eine Gesellschaft nicht. Beim Gläubiger genügt dessen Anschrift.',
  verbraucher: 'Verbraucherinsolvenz. Beim Gläubiger werden Anschrift, Anschrift des Vertreters (Inkasso, Kanzlei) und E-Mail gebraucht – was fehlt, steht am Gläubiger und unter „Formulare › Noch offen“.',
};
function verfahrenKarte(a) {
  if (SAM) SAM.teile.push({ label: 'Art des Antrags wählen', pfad: 'verfahren', pflicht: true, z: a.verfahren ? 'voll' : 'offen' });
  const knopf = (k, titel, unter) => `<button type="button" class="verf-knopf${a.verfahren === k ? ' an' : ''}" data-act="verfahren" data-v="${k}" aria-pressed="${a.verfahren === k}"><b>${titel}</b><span>${unter}</span></button>`;
  return schrittKarte('Art des Insolvenzantrags', `<section class="karte"><h2>Art des Insolvenzantrags${a.verfahren ? '' : '<span class="hinweis">bitte wählen</span>'}</h2>
    <div class="verf">
      <div class="verf-gruppe"><div class="verf-titel">Firmeninsolvenz</div><div class="verf-reihe">${knopf('regel', 'Einzelfirma', 'Einzelunternehmer, Selbständige')}${knopf('kapital', 'Kapitalgesellschaft', 'GmbH, UG')}</div></div>
      <div class="verf-gruppe"><div class="verf-titel">Privatinsolvenz</div><div class="verf-reihe">${knopf('verbraucher', 'Privatperson', 'Verbraucher')}</div></div>
    </div>
    ${a.verfahren ? `<p class="verf-text">${esc(VERF_TEXT[a.verfahren] || '')}</p>` : ''}${a.verfahren === 'kapital' ? '' : verfHilfe(a)}
    ${briefkoepfe().length > 1 ? `<div class="raster" style="margin-top:16px">${kopfFeld(a, 12, 'Rechtsanwalt dieser Akte (Briefkopf, Vordrucke und Post)')}</div>` : ''}</section>`);
}
// Entscheidungshilfe: Wer nie selbständig war, stellt immer den Verbraucherantrag. Wer es früher war, nur bei höchstens 19 Gläubigern
// und ohne Schulden aus Arbeitsverhältnissen (Löhne, Lohnsteuer, Sozialversicherungsbeiträge der Mitarbeiter) – § 304 InsO.
function verfEmpfehlung(a) {
  const em = verfEmpfehlung0(a);
  // aus den Betriebsdaten nur abgeleitet (Frage nicht beantwortet): bleibt ein Rat, umgestellt wird damit nicht von selbst
  if (em && !(a.einordnung || {}).selbst && !betriebLaeuft(a)) em.nurRat = true;
  return em;
}
function verfEmpfehlung0(a) {
  let e = a.einordnung || {};
  const n = (a.glaeubiger || []).length;
  if (!e.selbst) {
    // Frage noch nicht beantwortet, aber ein laufender Betrieb steht in der Akte: Einzelunternehmer
    if (betriebLaeuft(a)) return { v: 'regel', text: 'In der Akte ist ein Betrieb eingetragen (Einzelunternehmen): Firmeninsolvenz (Regelinsolvenz).' };
    // Eingestellter Betrieb: frueher selbstaendig; ob Schulden aus Arbeitsverhaeltnissen offen sind, steht unter „Insolvenz & Betrieb“
    const b = a.betrieb || {}, ins = a.insolvenz || {};
    if (!(b.besteht === 'nein' && String(b.name || '').trim())) return null;
    const ja = b.lohn === 'ja' || b.sv === 'ja' || ins.arbeitsverbindlichkeiten === 'ja';
    const nein = !ja && ((b.lohn && b.sv) || ins.arbeitsverbindlichkeiten === 'nein');
    e = { selbst: 'frueher', arbeit: ja ? 'ja' : (nein ? 'nein' : '') };
  }
  if (e.selbst === 'nie') return { v: 'verbraucher', text: 'Nie selbständig oder freiberuflich tätig gewesen: immer Privatinsolvenz.' };
  if (e.selbst === 'jetzt') return { v: 'regel', text: 'Zurzeit selbständig oder freiberuflich tätig: Firmeninsolvenz (Regelinsolvenz).' };
  if (e.arbeit === 'ja') return { v: 'regel', text: 'Früher selbständig und noch Schulden aus Arbeitsverhältnissen (Löhne, Lohnsteuer, Krankenkassenbeiträge der Mitarbeiter): Firmeninsolvenz.' };
  if (n > 19) return { v: 'regel', text: `Früher selbständig und ${n} Gläubiger in der Akte, also mehr als 19: Firmeninsolvenz.` };
  if (!e.arbeit) return { v: '', text: 'Bitte noch angeben, ob Schulden aus Arbeitsverhältnissen offen sind.' };
  return { v: 'verbraucher', text: `Früher selbständig (Betrieb eingestellt), keine Schulden aus Arbeitsverhältnissen und ${n ? n + ' Gläubiger' : 'bisher keine Gläubiger'} in der Akte: Privatinsolvenz – solange es nicht mehr als 19 Gläubiger werden.` };
}
const betriebLaeuft = (a) => { const b = a.betrieb || {}; return b.besteht !== 'nein' && !!(String(b.name || '').trim() || b.besteht === 'ja'); };
// Die Art des Antrags folgt der Entscheidungshilfe von selbst: Sobald sie ein klares Ergebnis hat, wird umgestellt - und damit
// auch die Vordrucke unter „Formulare“. Gemerkt wird das zuletzt angewandte Ergebnis (einordnung.auto): Wer danach von Hand
// etwas anderes waehlt, behaelt das, bis sich das Ergebnis aendert. Eine Gesellschaft (GmbH, UG) bleibt, wie sie ist.
function verfahrenAbgleich(a) {
  if (istKapital(a)) return false;
  const em = verfEmpfehlung(a);
  if (!em || !em.v || em.nurRat) return false;
  ergaenze(a, { einordnung: { selbst: '', arbeit: '', auto: '' } });
  if (a.einordnung.auto === em.v) return false;
  a.einordnung.auto = em.v;
  if (a.verfahren !== em.v) { a.verfahren = em.v; a.einordnung.umgestellt = em.v; if (a.gericht) gerichtSuchen(a); }
  return true;
}
function verfHilfe(a) {
  ergaenze(a, { einordnung: { selbst: '', arbeit: '' } });
  const em = verfEmpfehlung(a), passt = em && em.v && a.verfahren === em.v;
  return `<div class="verf-hilfe"><div class="verf-titel">Welche Art ist die richtige?</div><div class="raster">
      ${feld('War oder ist der Mandant selbständig oder freiberuflich tätig?', 'einordnung.selbst', { typ: 'select', neu: true, b: 6, opt: [['nie', 'nein, noch nie'], ['frueher', 'ja, früher – Gewerbe abgemeldet oder Tätigkeit eingestellt'], ['jetzt', 'ja, zurzeit']] })}
      ${(a.einordnung.selbst === 'frueher') ? feld('Offene Löhne, Lohnsteuer oder Krankenkassenbeiträge für Mitarbeiter?', 'einordnung.arbeit', { typ: 'select', neu: true, b: 6, opt: JN }) : ''}
    </div>
    ${em ? `<p class="verf-rat${em.v && !passt ? ' offen' : ''}">${passt ? '✓ ' : ''}${esc(em.text)}${em.v && !passt ? ` <button type="button" class="knopf klein" data-act="verfahren" data-v="${em.v}">${a.verfahren ? 'Umstellen auf' : 'Auswählen:'} ${esc(Z.label(VERFAHREN, em.v))}</button>` : ''}</p>` : ''}</div>`;
}

function pruefe(a) {
  const offen = [];
  let gesamt = 0;
  const f = (ok, text, tab) => { gesamt++; if (!ok) offen.push({ text, tab }); };
  const p = a.person, gl = a.glaeubiger;
  const kap = istKapital(a), fi = a.firma || {};
  if (kap) {
    f(fi.name, 'Firma der Gesellschaft', 'person');
    f(fi.strasse && fi.plz && fi.ort, 'Geschäftsanschrift der Gesellschaft', 'person');
    f(fi.hr, 'Eintragung im Handelsregister (ja oder nein)', 'person');
    if (fi.hr === 'ja') f(fi.hrGericht && fi.hrNr, 'Registergericht und Registernummer', 'person');
  }
  f(p.name && p.vorname, kap ? 'Name und Vorname des Geschäftsführers' : 'Name und Vorname', 'person');
  f(p.strasse && p.plz && p.ort, kap ? 'Anschrift des Geschäftsführers' : 'Anschrift des Antragstellers', 'person');
  if (!kap) {
    f(p.geburtsdatum, 'Geburtsdatum', 'person');
    f(p.familienstand, 'Familienstand', 'person');
  }
  f(a.verfahren, 'Art des Insolvenzantrags (Einzelfirma, Kapitalgesellschaft oder Privatinsolvenz)', 'person');
  f(a.gericht.ort, 'Zuständiges Amtsgericht', 'person');
  f(a.antrag.datum, 'Datum des Antrags', 'person');
  if (a.antrag.rsb && !kap) f(a.rsbFrueher.gestellt, 'Erklärung zu früheren Restschuldbefreiungsanträgen', 'person');
  if (a.antrag.rsb && !kap && a.rsbFrueher.gestellt === 'ja') {
    const rf = a.rsbFrueher, da = (t) => !!String(t || '').trim();
    f(da(rf.gestelltAngaben), 'Früherer Antrag auf Restschuldbefreiung: Datum, Aktenzeichen und Gericht', 'person');
    if (rf.ergebnis) f(da(rf.ergebnisAngaben), `Frühere Restschuldbefreiung: ${rf.ergebnis === 'erteilt' ? 'erteilt' : 'versagt'} am (Datum, Aktenzeichen, Gericht)`, 'person');
  }
  if (a.antrag.stundung && !kap) f(a.stundung.dritte, 'Verfahrenskostenstundung: Übernahme der Kosten durch Dritte (nein oder ja)', 'person');
  if (istVerbraucher(a)) {          // die Privatinsolvenz fragt nicht nach dem Insolvenzgrund, dafür nach der gescheiterten Einigung
    f(anredeVon(a) || p.geschlecht, 'Geschlecht', 'person');
    f(a.einordnung.selbst || p.selbstAls, 'War der Mandant selbständig? (nein oder ja)', 'person');
    if (Z.vertretung(a, nurTeil(a))) f(a.antrag.vollmacht, 'Vollmacht: liegt an oder wird nachgereicht', 'person');
    f(!(nurTeil(a) && Z.vertretung(a, true) === 'ganz'), 'Vertretung: Laut Anschreiben ans Gericht wird im Verfahren nicht vertreten, im Antrag steht „für das Verfahren insgesamt“', 'person');
    const st = Z.einigungStand(a, '', fristNach);
    f(st.gescheitert, 'Scheitern der außergerichtlichen Einigung (Antworten der Gläubiger oder Datum)', 'plan');
    if (st.gescheitert && !st.erfasst && !['vollstreckung', 'vollstreckungAz', 'vollstreckungGericht'].some((k) => String(a.einigung[k] || '').trim())) f(false, 'Antworten der Gläubiger auf den Plan (Anlage 2 A: wie viele zugestimmt haben)', 'plan');
    if (st.gescheitert) {
      const a2 = Z.anlage2A(a, st, planRechnung(a));
      if (st.nein.length) f(String(a2.gruende || '').trim(), 'Gründe der Gläubiger für die Ablehnung des Plans (Anlage 2 A)', 'plan');
      f(a2.abweichung && a2.aussicht, 'Gerichtlicher Plan: Unterschiede und Aussichten auswählen (Anlage 2 A)', 'plan');
    }
  } else {
    f(a.insolvenz.grund, 'Insolvenzgrund', 'insolvenz');
    if (!kap) f(a.insolvenz.ursachen, 'Ursachen der Insolvenz', 'insolvenz');
    if (fi.buchhaltung === 'intern' || (fi.buchhaltung === 'extern' && !kap)) f(String(fi.buchhaltungBis || '').trim(), 'Buchhaltung: bis wann sie geführt ist', 'insolvenz');
  }
  if (a.antrag.stundung && !kap) {
    f(a.stundung.versicherung, 'Rechtsschutzversicherung oder Verein, der die Kosten tragen könnte (nein oder ja)', 'person');
    f(a.stundung.unterhaltAnspruch, 'Unterhaltsanspruch gegen Angehörige (nein oder ja)', 'person');
  }
  if (istVerbraucher(a) || a.antrag.bevollmaechtigt !== 'nein') {          // steht als Bevollmächtigter im Antrag und bescheinigt in Anlage 2 das Scheitern
    const bu = gbBuero(a), waehlen = !kopfName(bu) && briefkoepfe().length > 1;
    f(kopfName(bu) && bu.strasse && bu.plzOrt, waehlen ? 'Rechtsanwalt für diese Akte auswählen (Feld „Rechtsanwalt im Briefkopf“)' : 'Name und Anschrift des Büros (Einstellungen)', waehlen ? 'anschreiben' : 'einstellungen');
    const [bp, bo] = Z.plzUndOrt(bu.plzOrt);
    if (kopfName(bu) && bu.strasse && bu.plzOrt && !(bp && bo)) f(false, (bp ? 'Ort' : 'Postleitzahl') + ' des Büros (Einstellungen)', 'einstellungen');
  }
  f(gl.length, 'Mindestens ein Gläubiger', 'glaeubiger');
  const ohneName = gl.filter((g) => !String(g.name || '').trim()).length, ohneAnschrift = gl.filter((g) => !glAnschriftDa(g)).length;
  if (ohneName) f(false, `${ohneName} Gläubiger ohne Namen`, 'glaeubiger');
  if (gl.length) f(!ohneAnschrift, `${ohneAnschrift} Gläubiger ohne vollständige Anschrift`, 'glaeubiger');
  if (gl.length && a.verfahren === 'verbraucher') {          // Privatinsolvenz: auch Vertreter-Anschrift und E-Mail
    const ohneVt = gl.filter((g) => !vertreterDa(g)).length, ohneMail = gl.filter((g) => !String(g.email || '').trim()).length;
    f(!ohneVt, `${ohneVt} Gläubiger mit unvollständiger Anschrift des Vertreters`, 'glaeubiger');
    f(!ohneMail, `${ohneMail} Gläubiger ohne E-Mail-Adresse`, 'glaeubiger');
  }
  const ohneBetrag = gl.filter((g) => !Z.zahl(g.haupt)).length;
  if (gl.length) f(!ohneBetrag, `${ohneBetrag} Gläubiger ohne Hauptforderung`, 'glaeubiger');
  if (a.eingang.length) f(false, `${a.eingang.length} gelesene Schreiben noch nicht geprüft`, 'glaeubiger');
  const ek = a.einkommen;
  if (!kap) {       // Einkommen und Wohnkosten betreffen nur natürliche Personen
    f(Z.zahl(ek.arbeit.netto) || ek.leistungen.length || ek.vollstaendig, 'Angaben zum Einkommen', 'einkommen');
    f(ek.vollstaendig, 'Haken „Einkommen ist vollständig erfasst“ (sonst bleiben die Kästchen „Nein“ leer)', 'einkommen');
    f(a.unterhaltKeine || Z.unterhaltListe(a).length, 'Unterhaltsberechtigte Personen (oder der Haken „keine“)', 'einkommen');
    f(Z.zahl(a.wohnen.kalt) || Z.zahl(a.wohnen.selbst) || Z.zahl(a.wohnen.zinsen) || a.wohnen.art === 'frei', 'Wohnkosten', 'einkommen');
  }
  f(a.vermoegen.konten.length || (gefuehrt(a) && a.schritte.leer['vermoegen.konten']), 'Mindestens ein Bankkonto', 'vermoegen');
  if (!kap && (a.vermoegen.gegenstaende || []).some((q) => q.noetig)) f(a.vermoegen.benoetigtGrund, 'Begründung, warum die angekreuzten Gegenstände für die Arbeit gebraucht werden', 'vermoegen');
  if (!istVerbraucher(a) && (a.vermoegen.kunden || []).length && Z.sicherungen(a).some((q) => q.an === 'forderung')) f(a.vermoegen.kunden.some((q) => Z.zahl(q.abgetreten)), 'Außenstände: Betrag „davon abgetreten“ (laut Gläubigerliste sind Forderungen abgetreten)', 'vermoegen');
  // Der Vordruck fragt nach Schenkungen der letzten vier und Verkäufen an nahestehende Personen der letzten zwei Jahre; eine geleistete Kaution ist ein eigener Vermögenswert
  const tag = a.antrag.datum || heute(), vorJahren = (n) => String(parseInt(tag.slice(0, 4), 10) - n) + tag.slice(4), aelter = (liste, n) => (liste || []).some((q) => q.datum && q.datum < vorJahren(n)), ver = a.vermoegen;
  if (aelter(ver.veraeusserungen, 2)) f(false, 'Verkauf an nahestehende Personen: Ein Eintrag ist älter als zwei Jahre – danach fragt der Vordruck nicht', 'vermoegen');
  if (aelter(ver.schenkungen, 4)) f(false, 'Schenkungen: Ein Eintrag ist älter als vier Jahre – danach fragt der Vordruck nicht', 'vermoegen');
  if (!istVerbraucher(a) && fi.mietsicherheit && Z.zahl(fi.mietsicherheitBetrag) && (a.betrieb || {}).raeume === 'vorhanden') {
    f([...(ver.forderungen || []), ...(ver.sonstiges || []), ...(ver.konten || [])].some((q) => /kaution|(miet|pacht)sicherheit/i.test(`${q.bez || ''} ${q.bank || ''}`)), 'Mietsicherheit der Geschäftsräume: Die Rückzahlung ist auch ein Vermögenswert (unter „Versicherungen, Forderungen“ eintragen)', 'vermoegen');
  }
  f(a.vermoegen.vollstaendig, 'Haken „Vermögen ist vollständig erfasst“ (sonst bleiben die Kästchen „Nein“ leer)', 'vermoegen');
  return { offen, gesamt, quote: gesamt ? Math.round(100 * (gesamt - offen.length) / gesamt) : 0 };
}
// Alles, was ein Vordruck aus der Akte bekommt:
// auto = aus der Akte, man = von Hand, alle = beides zusammen, kurz = wie alle, zu lange Texte gekürzt (sie stehen dann auf dem Zusatzblatt),
// mehr = wiederholte Seiten für weitere Gläubiger, zusatz = Abschnitte des Zusatzblatts, blaetter / ohne = welche Blätter benutzt sind und welche Seiten wegbleiben
function werteNeu(akte, fid) {
  const fm = S.formulare.find((f) => f.id === fid && !f.fehlt), x = { fm, zusatz: [], fehler: [], titel: {}, schrift: {}, frist: fristNach };
  x.buero = gbBuero(akte);          // Bevollmächtigte im Antrag: der in der Akte gewählte Rechtsanwalt, sonst das Büro
  if (fid === 'vinso') Object.assign(x, { plan: planRechnung(akte), nurTeil: nurTeil(akte) });
  const auto = Z.formulare[fid](akte, S.einst, x), man = (akte.overrides && akte.overrides[fid]) || {};
  const b = Z.blattwahl(fid, fm, akte, auto, man, x);
  Object.assign(auto, b.kreuze);
  const alle = Object.assign({}, auto, man), kurz = Z.einpassen(fid, fm, alle, x), mehr = Z.mehrSeiten(akte, S.einst, fid, fm, x);
  Z.nenneZusatzblatt(fid, kurz, x, man);
  return { auto, man, alle, kurz, mehr, zusatz: x.zusatz, schrift: x.schrift, blaetter: b.blaetter, ohne: b.ohne, fehler: x.fehler };
}
// Beim Zeichnen einer Seite wird derselbe Vordruck mehrmals gebraucht (Karte, Anlagenliste, Gerichtsbrief): bis zum Ende des Durchgangs gemerkt
const WERTE = new Map();
function werte(akte, fid) {
  const k = (akte.id || '') + '|' + fid;
  if (!WERTE.has(k)) { if (!WERTE.size) Promise.resolve().then(() => WERTE.clear()); WERTE.set(k, werteNeu(akte, fid)); }
  return WERTE.get(k);
}
const ZUSATZ_ZU = { rsb: 'Antrag auf Erteilung der Restschuldbefreiung', vks: 'Antrag auf Stundung der Verfahrenskosten', erklaerung: 'Erklärung über die persönlichen und wirtschaftlichen Verhältnisse' };
// Werte für das PDF: nur, was im Vordruck steht, dazu Zusatzblatt, wiederholte Seiten und die Seiten, die leer blieben
function pdfWerte(a, fid) {
  const W = werte(a, fid), w = {};
  Object.entries(W.kurz).forEach(([k, v]) => { if (steht(v)) w[k] = v; });
  if (W.ohne.length && !a.antrag.leereBlaetter) w._ohne = W.ohne;
  if (W.mehr.length) w._mehr = W.mehr;
  if (Object.keys(W.schrift).length) w._schrift = W.schrift;
  if (W.zusatz.length) w._zusatz = { titel: ZUSATZ_ZU[fid] || 'Antrag auf Eröffnung des Insolvenzverfahrens', name: firmaName(a) || Z.voll(a.person),
    ortDatum: Z.zeile(a.antrag.ort || (firmaName(a) && a.firma.ort) || a.person.ort, Z.datum(a.antrag.datum || heute())), abschnitte: W.zusatz };
  return w;
}
const steht = (v) => v !== undefined && v !== null && v !== '' && v !== false;
const istKapital = (a) => a.verfahren === 'kapital';
const firmaName = (a) => (istKapital(a) && a.firma && String(a.firma.name || '').trim()) || '';
const aktenName = (a) => firmaName(a) || Z.zeile(a.person.name, a.person.vorname) || 'Neue Akte';
// Welche Vordrucke zu dieser Akte gehören: die Gesellschaft hat ihren eigenen Antrag, RSB und Stundung gibt es für sie nicht
// Die Verbraucherinsolvenz hat ihren eigenen amtlichen Vordruck statt des Antrags der Regelinsolvenz
const istVerbraucher = (a) => a.verfahren === 'verbraucher';
const formulareFuer = (a) => S.formulare.filter((fm) => (istKapital(a) ? fm.id === 'antragJp' : fm.id !== 'antragJp')
  && (istVerbraucher(a) ? fm.id !== 'antrag' : fm.id !== 'vinso'));          // der eigene RSB-Antrag bleibt auch bei der Privatinsolvenz dabei (Wunsch des Bueros)
const kuerzel = (a) => (firmaName(a) ? firmaName(a).replace(/[^A-Za-zÄÖÜäöü ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x.charAt(0)).join('') : (a.person.vorname || '').trim().charAt(0) + (a.person.name || '').trim().charAt(0)).toUpperCase() || '–';

// Kleine Strichzeichnungen fuer Navigation und Kennzahlen (im Programm enthalten, nichts wird nachgeladen)
const BILDER = {
  uebersicht: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  insolvenz: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  glaeubiger: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.5c1.9.9 3 2.7 3 5.5"/>',
  vermoegen: '<path d="M18 8V6a1 1 0 0 0-1-1H6a2 2 0 0 0 0 4h13a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V7"/><circle cx="16" cy="14" r="1.1"/>',
  einkommen: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 10v4M18 10v4"/>',
  unterlagen: '<path d="M20.5 11.5 12 20a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.8 1.8 0 0 1-2.5-2.5l7.7-7.7"/>',
  anschreiben: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7.5 8.5 6 8.5-6"/>',
  mandant: '<path d="M4 4h16v12H8l-4 4z"/><path d="M8 9h8M8 12.5h5"/>',
  plan: '<circle cx="12" cy="12" r="9"/><path d="M12 3v9l6.4 6.4"/>',
  formulare: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  einstellungen: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  ordner: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  uhr: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  haken: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 9.8"/>',
  euro: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.6a4.2 4.2 0 1 0 0 6.8M7 11h6M7 13.5h5"/>',
};
const bild = (name, px = 18) => `<svg viewBox="0 0 24 24" width="${px}" height="${px}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${BILDER[name] || ''}</svg>`;

// ---------------------------------------------------------------- Rahmen
// Kennzahlen zaehlen beim Oeffnen einer Seite kurz hoch (nur Optik; der Endwert ist der echte Text)
function zaehleHoch() {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  app.querySelectorAll('.kz-text b').forEach((el) => {
    const ziel = el.textContent, m = /^(\d[\d.]*)(,\d+)?(.*)$/.exec(ziel.trim());
    if (!m) return;
    const wert = parseFloat(m[1].replace(/\./g, '') + (m[2] || '').replace(',', '.')), stellen = m[2] ? m[2].length - 1 : 0, start = performance.now();
    if (!wert) return;
    const schritt = (jetzt) => {
      if (!el.isConnected) return;
      const t = Math.max(0, Math.min(1, (jetzt - start) / 650)), e = 1 - Math.pow(1 - t, 3);
      el.textContent = t < 1 ? (wert * e).toLocaleString('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen }) + m[3] : ziel;
      if (t < 1) requestAnimationFrame(schritt);
    };
    requestAnimationFrame(schritt);
  });
}
function rahmen(inhalt, akte, tab) {
  const h = location.hash;
  // „frisch“: eine andere Seite als zuletzt - nur dann laufen die Einblend-Animationen (nicht bei jedem Neuzeichnen nach einer Eingabe)
  const frisch = rahmen.zuletzt !== h;
  rahmen.zuletzt = h;
  inhalt = vorfuehrHinweis() + inhalt;
  let aktenNav = '';
  if (akte) {
    const pr = pruefe(akte), schritte = gefuehrt(akte) ? schritteVon(akte) : null;
    aktenNav = `<div class="gruppe">Akte</div><div class="akte-name" title="${esc(aktenName(akte))}">${esc(aktenName(akte))}</div>` +
      TABS.filter(([k]) => !(k === 'einkommen' && istKapital(akte))).map(([k, l]) => {
        let zahl = '';
        if (k === 'glaeubiger') zahl = `<span class="zahl">${akte.glaeubiger.length}</span>` + (akte.eingang.length ? `<span class="zahl offen" title="Schreiben warten auf Prüfung">${akte.eingang.length}</span>` : '');
        if (k === 'unterlagen') zahl = ulZahl(akte);
        if (k === 'anschreiben') { const n = glStaende(akte).filter((x) => x.z === 'faellig').length; if (n) zahl = `<span class="zahl offen" title="Frist abgelaufen">${n}</span>`; }
        if (k === 'formulare' && pr.offen.length) zahl = `<span class="zahl offen" title="offene Punkte">${pr.offen.length}</span>`;
        if (schritte) return `<a href="#/akte/${akte.id}/${k}" class="${tab === k ? 'aktiv ' : ''}${tabMarke(schritte, k)}" data-act="schrittZu" data-tab="${k}">${bild(k)}${l}${zahl}<span class="nav-mark" aria-hidden="true"></span></a>`;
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
    <main class="inhalt${frisch ? ' frisch' : ''}">${inhalt}</main>`;
  document.body.classList.toggle('mit-schritt', inhalt.includes('id="schrittFuss"'));
  if (frisch) zaehleHoch();
  // schmale Fenster: die Navigation ist dort eine Leiste zum Wischen - den aktiven Reiter in die Mitte holen
  const nav = app.querySelector('.nav'), akt = nav && nav.querySelector('a.aktiv');
  if (akt && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = akt.offsetLeft - (nav.clientWidth - akt.offsetWidth) / 2;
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
    return `<tr class="zeile" data-act="oeffnen" data-id="${x.id}" data-suche="${esc((aktenName(x) + ' ' + x.az + ' ' + gerichtOrt(x).ort + ' ' + Z.label(VERFAHREN, x.verfahren)).toLowerCase())}">
      <td><div class="wer"><span class="kuerzel" aria-hidden="true">${esc(kuerzel(x))}</span><div><b>${esc(aktenName(x))}</b><div class="unter">${esc(Z.zeile(Z.plzOrt(gerichtOrt(x)), x.az, x.verfahren ? Z.label(VERFAHREN, x.verfahren) : ''))}</div></div></div></td>
      <td><span class="marke-status ${x.status}">${esc(Z.label(STATUS, x.status))}</span>${briefKurz(x)}${ulKurz(x)}</td>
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
    <div class="kennzahlen" style="--z:${Math.max(9, ((Z.eur(schulden) || '0,00') + ' €').length)}">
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
// Gelöschte Akten liegen im Ordner daten/papierkorb. Zurückholen lassen sie sich ganz unten in den Einstellungen - zugeklappt, damit die Übersicht frei bleibt
let korbAuf = false;
function korbKarte() {
  const l = (S.papierkorb || []).filter((e) => !e.da);
  if (!l.length) return '';
  return `<details class="karte korb" id="korbKarte"${korbAuf ? ' open' : ''}><summary><h2>Papierkorb<span class="hinweis">${l.length === 1 ? '1 gelöschte Akte' : l.length + ' gelöschte Akten'}</span></h2><span class="pfeil" aria-hidden="true">›</span></summary>
    <div class="korb-innen"><p class="ki-text">Gelöschte Akten bleiben hier mit allen Schreiben und Unterlagen liegen. „Wiederherstellen“ legt die Akte zurück in die Übersicht.</p>
    ${l.map((e) => `<div class="korb-zeile"><div><b>${esc(e.name)}</b>
      <div class="klein">gelöscht am ${esc(Z.datum(e.geloescht))} um ${esc(e.geloescht.slice(11, 16))} Uhr · ${e.glaeubiger}&nbsp;Gläubiger</div></div>
      <button class="knopf haupt" data-act="korbZurueck" data-datei="${esc(e.datei)}">Wiederherstellen</button></div>`).join('')}</div></details>`;
}
async function korbHolen() { try { S.papierkorb = await (await api('GET', '/api/papierkorb')).json(); } catch (e) { S.papierkorb = S.papierkorb || []; } }
const korbAktionen = {
  async korbZurueck(b) {
    b.disabled = true;
    try {
      const a = await (await api('POST', '/api/papierkorb/' + b.dataset.datei + '/zurueck', {})).json();
      S.akten = [ladeAkte(a), ...S.akten.filter((x) => x.id !== a.id)];
      await korbHolen();
      if (typeof ulHolen === 'function') await ulHolen(true);
      zeichne();
      toast(`Akte „${aktenName(S.akten[0])}“ ist wieder da und steht in der Übersicht.`);
    } catch (e) { b.disabled = false; toast('Wiederherstellen nicht möglich: ' + e.message, true); }
  },
};

// ---------------------------------------------------------------- Akte
function aktenKopf(a, tab) {
  const pr = pruefe(a), mitLink = S.status.online && (!S.status.portal || S.status.mandantenlink);
  return `<div class="kopf"><span class="kuerzel gross" aria-hidden="true">${esc(kuerzel(a))}</span>
    <div><h1>${esc(aktenName(a))}</h1><div class="unter"><a href="#/">Übersicht</a> › ${esc(Z.label(TABS, tab))}</div></div><span class="frei"></span>
    ${mitLink ? '<div class="kopf-neben">' : ''}<a class="fortschritt" href="#/akte/${a.id}/formulare" title="${pr.offen.length ? pr.offen.length + ' Kernangaben fehlen noch – zur Liste' : 'Alle Kernangaben sind erfasst'}"><span class="balken"><i style="width:${pr.quote}%"></i></span>${pr.quote} % erfasst</a>${mitLink ? '<button type="button" class="ul-knopf" data-act="ulZeigen" title="Zusatz: Der Mandant lädt seine Unterlagen selbst hoch">Link für den Mandanten</button></div>' : ''}
    <label class="f" style="width:150px"><span>Aktenzeichen Büro</span><input type="text" data-p="az" value="${esc(a.az)}"></label>
    <label class="f" style="width:180px"><span>Status</span><select data-p="status">${STATUS.map(([k, l]) => `<option value="${k}" ${a.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  </div>`;
}

// ---------------------------------------------------------------- Zuständiges Insolvenzgericht
// Aus PLZ und Wohnort des Antragstellers; gefragt wird das amtliche Orts- und Gerichtsverzeichnis der Justiz (gericht.py).
// Das Ergebnis wird in der Akte gemerkt (gericht.amtlich), damit je Anschrift nur einmal gefragt wird.
const GERICHT = { laeuft: '', fehl: new Set() };
const gerichtOrt = (a) => (istKapital(a) && a.firma && (a.firma.plz || a.firma.ort) ? a.firma : a.person);
const gerichtFuer = (a) => {
  const wo = gerichtOrt(a), plz = String(wo.plz || '').replace(/\D/g, ''), ort = String(wo.ort || '').trim();
  return plz.length === 5 && ort.length >= 2 ? `${plz}|${ort.toLowerCase()}|${a.verfahren === 'verbraucher' ? 'verbraucher' : 'regel'}` : '';
};
const gerichtGleich = (x, y) => ['ort', 'strasse', 'plzOrt'].every((k) => String((x || {})[k] || '').trim().replace(/\s+/g, ' ').toLowerCase() === String((y || {})[k] || '').trim().replace(/\s+/g, ' ').toLowerCase());
function gerichtZeile(a) {
  const m = a.gericht.amtlich, fuer = gerichtFuer(a);
  const knopf = `<button class="knopf klein" data-act="gerichtSuchen">${istKapital(a) ? 'Gericht aus der Geschäftsanschrift ermitteln' : 'Gericht aus der Wohnanschrift ermitteln'}</button>`;
  if (!fuer) return `<p class="gericht-zeile">${knopf}<span>${istKapital(a) ? 'Sobald PLZ und Ort der Geschäftsanschrift eingetragen sind' : 'Sobald PLZ und Wohnort des Antragstellers eingetragen sind'}, wird das zuständige Insolvenzgericht von selbst ermittelt.</span></p>`;
  if (!m || m.fuer !== fuer) return `<p class="gericht-zeile">${knopf}<span>${GERICHT.laeuft ? 'Das zuständige Gericht wird ermittelt …' : ''}</span></p>`;
  const wo = `${esc(m.wohnort)} (${esc(m.sache)})`;
  const selbst = a.verfahren === 'verbraucher' ? '' : (a.verfahren === 'kapital' ? ' Maßgeblich ist der Ort, an dem die Gesellschaft tätig ist – liegt er woanders als die Geschäftsanschrift, ist das Gericht dieses Ortes zuständig (§ 3 InsO).' : ' Bei selbständiger Tätigkeit an einem anderen Ort ist das Gericht dieses Ortes zuständig (§ 3 InsO).');
  if (m.mehrere && m.mehrere.length) return `<div class="hinweisbox gericht-box"><b>Zuständiges Gericht:</b> ${esc(m.anmerkung)}
    <ul>${m.mehrere.map((g, i) => `<li><b>${esc(g.name)}</b>, ${esc(g.strasse)}, ${esc(g.plzOrt)} – für ${esc(g.fuer)}
      ${gerichtGleich(a.gericht, g) ? '<em>eingetragen</em>' : `<button class="knopf klein" data-act="gerichtNimm" data-i="${i}">Übernehmen</button>`}</li>`).join('')}</ul></div>`;
  if (!m.gefunden) return `<div class="hinweisbox gericht-box"><b>Zuständiges Gericht:</b> ${esc(m.anmerkung || 'nicht gefunden')} ${knopf}</div>`;
  if (gerichtGleich(a.gericht, m)) return `<p class="gericht-zeile ok"><span>✓ Zuständig für ${wo} laut ${esc(m.quelle)}: <b>${esc(m.name)}</b>.${selbst}</span>${knopf}</p>`;
  return `<div class="hinweisbox gericht-box">Für ${wo} ist laut ${esc(m.quelle)} das <b>${esc(m.name)}</b> zuständig (${esc(m.strasse)}, ${esc(m.plzOrt)}) –
    eingetragen ist etwas anderes.${selbst} <button class="knopf klein haupt" data-act="gerichtNimm">Übernehmen</button></div>`;
}
// Felder und Hinweiszeile an Ort und Stelle auffrischen - ohne die Seite neu zu zeichnen, falls gerade jemand tippt
function gerichtZeigen(a) {
  if (aktuelleAkte() !== a) return;
  for (const k of ['ort', 'strasse', 'plzOrt']) {
    const el = app.querySelector(`[data-p="gericht.${k}"]`);
    if (el && el !== document.activeElement && el.value !== (a.gericht[k] || '')) el.value = a.gericht[k] || '';
  }
  const z = document.getElementById('gerichtZeile');
  if (z) z.innerHTML = gerichtZeile(a);
  schrittFrisch();
}
function gerichtEintragen(a, g) {
  Object.assign(a.gericht, { ort: g.ort, strasse: g.strasse, plzOrt: g.plzOrt });
  speichereAkte(a);
  gerichtZeigen(a);
}
async function gerichtSuchen(a, vonHand) {
  const fuer = gerichtFuer(a);
  if (!fuer) { if (vonHand) toast(istKapital(a) ? 'Bitte zuerst PLZ und Ort der Geschäftsanschrift eintragen.' : 'Bitte zuerst PLZ und Wohnort des Antragstellers eintragen.', true); return; }
  const marke = a.id + '|' + fuer;
  if (GERICHT.laeuft === marke || (!vonHand && GERICHT.fehl.has(marke))) return;
  GERICHT.laeuft = marke;
  const vorher = a.gericht.amtlich;
  try {
    const r = await (await api('POST', '/api/gericht', { plz: gerichtOrt(a).plz, ort: gerichtOrt(a).ort, verfahren: a.verfahren })).json();
    if (gerichtFuer(a) !== fuer) return;          // die Anschrift wurde inzwischen geändert
    GERICHT.fehl.delete(marke);
    a.gericht.amtlich = { fuer, gefunden: !!r.gefunden, name: r.name, ort: r.ort, strasse: r.strasse, plzOrt: r.plzOrt, wohnort: r.fuer, sache: r.sache, quelle: r.quelle, anmerkung: r.anmerkung, mehrere: r.mehrere || [] };
    // Von selbst eintragen, solange niemand von Hand ein anderes Gericht gewählt hat: Felder leer, noch die Vorgabe des
    // Büros oder das Gericht einer früheren Abfrage. Sonst erscheint ein Hinweis mit „Übernehmen“.
    const st = S.einst.standard || {}, g = a.gericht;
    const leer = !g.ort && !g.strasse && !g.plzOrt;
    const vorgabe = gerichtGleich(g, { ort: st.gerichtOrt, strasse: st.gerichtStrasse, plzOrt: st.gerichtPlzOrt });
    const alt = vorher && vorher.gefunden && gerichtGleich(g, vorher);
    if (r.gefunden && !gerichtGleich(g, r) && (leer || vorgabe || alt)) {
      Object.assign(g, { ort: r.ort, strasse: r.strasse, plzOrt: r.plzOrt });
      toast(`Zuständiges Gericht eingetragen: ${r.name}.`);
    } else if (vonHand) toast(r.gefunden ? (gerichtGleich(g, r) ? `Das eingetragene Gericht stimmt: ${r.name}.` : `Zuständig ist laut Gerichtsverzeichnis: ${r.name}.`) : (r.anmerkung || 'Kein Gericht gefunden.'), !r.gefunden && !(r.mehrere || []).length);
    speichereAkte(a);
  } catch (e) {
    GERICHT.fehl.add(marke);          // ohne Verbindung nicht bei jedem Öffnen der Seite neu versuchen
    if (vonHand) toast('Gericht nicht ermittelt: ' + e.message, true);
  } finally {
    GERICHT.laeuft = '';
    gerichtZeigen(a);
  }
}
const GESCHLECHT = [['m', 'männlich'], ['w', 'weiblich'], ['d', 'divers']];
// Belege zur Erklärung über die Verhältnisse: danach werden sie nummeriert. Haken weg = liegt nicht bei, die folgenden rücken auf.
function belegAuswahl(a) {
  const l = Z.belege(a), n = l.filter((q) => q.nr).length;
  return `<h3 class="unterkopf">${n === 1 ? 'Ein Beleg liegt' : n + ' Belege liegen'} bei<span class="hinweis">Bitte in dieser Reihenfolge nummerieren. Fehlt ein Beleg, den Haken wegnehmen.</span></h3>`
    + (l.length ? raster(...l.map((q) => feld(`${q.nr ? 'Beleg ' + q.nr : 'ohne Beleg'}: ${q.text}`, 'stundung.belegDa.' + q.key, { typ: 'check', neu: true, b: 6, vor: !q.aus }))) : '<div class="unter" style="color:var(--leise)">Noch keine Angaben zu Einkommen, Vermögen oder Wohnkosten.</div>');
}
function tabPerson(a) {
  const p = a.person;
  const verh = ['verheiratet', 'getrennt', 'lebenspartnerschaft'].includes(p.familienstand);
  const rf = a.rsbFrueher, st = a.stundung;
  const kap = istKapital(a), privat = istVerbraucher(a), fi = a.firma;
  if (kap) return verfahrenKarte(a) + dokKarte(a, DOK_FIRMA) + karte('Gesellschaft', raster(
    feld('Firma mit Rechtsform (genaue Bezeichnung)', 'firma.name', { b: 8, ph: 'z. B. Muster Bau GmbH' }), feld('Sitz laut Satzung', 'firma.sitz', { b: 4, ph: 'leer = Ort der Geschäftsanschrift' }),
    feld('Geschäftsanschrift: Straße und Hausnummer', 'firma.strasse', { b: 6 }), feld('PLZ', 'firma.plz', { b: 2 }), feld('Ort', 'firma.ort', { b: 4 }),
    feld('Telefon', 'firma.telefon'), feld('Mobil', 'firma.mobil'), feld('Telefax', 'firma.telefax'), feld('E-Mail', 'firma.email'),
    feld('Im Handelsregister eingetragen', 'firma.hr', { typ: 'select', opt: JN, neu: true }),
    ...(fi.hr === 'ja' ? [feld('Registergericht (Amtsgericht)', 'firma.hrGericht', { ph: 'z. B. Koblenz' }),
      feld('Register', 'firma.hrArt', { typ: 'select', ohneLeer: true, opt: [['HRB', 'HRB'], ['HRA', 'HRA'], ['sonstige', 'anderes Register']] }), feld('Nummer', 'firma.hrNr')] : [])), 'für den Antrag juristischer Personen') +
  karte('Vertretungsberechtigte Person (stellt den Antrag)', raster(
    feld('Name', 'person.name'), feld('Vorname', 'person.vorname'),
    feld('Stellung in der Gesellschaft', 'firma.eigenschaft', { typ: 'select', ohneLeer: true, neu: true, opt: Z.EIGENSCHAFT, b: 6 }),
    feld('Straße und Hausnummer', 'person.strasse', { b: 6 }), feld('PLZ', 'person.plz', { b: 2 }), feld('Ort', 'person.ort', { b: 4 }),
    feld('Telefon', 'person.telefon'), feld('Mobil', 'person.mobil'), feld('E-Mail', 'person.email', { b: 6 }))) +
  karte('Gericht und Antrag', raster(
    feld('Amtsgericht (Ort)', 'gericht.ort', { ph: 'wird aus der Geschäftsanschrift ermittelt' }), feld('Straße des Gerichts', 'gericht.strasse'), feld('PLZ und Ort des Gerichts', 'gericht.plzOrt'),
    feld('Aktenzeichen des Gerichts', 'gericht.az', { ph: 'soweit bekannt', b: 2 }),
    feld('Ort der Unterschrift', 'antrag.ort', { ph: 'leer = Ort der Gesellschaft', b: 2 }), feld('Datum des Antrags', 'antrag.datum', { typ: 'date', b: 2 }),
    feld('Weitere Unterlagen werden überreicht', 'antrag.unterlagen', { b: 6 }),
    vertretungWahl(a))
    + `<div id="gerichtZeile">${gerichtZeile(a)}</div>`) +
  karte('Notizen zur Akte', raster(feld('Interne Notiz (erscheint in keinem Formular)', 'notiz', { typ: 'area', b: 12, zeilen: 3 })));
  return verfahrenKarte(a) + ausweisKarte(a) + karte('Antragsteller', raster(
    feld('Name', 'person.name'), feld('Vorname', 'person.vorname'), feld('Geburtsname', 'person.geburtsname'), feld('Früherer Name', 'person.fruehererName'),
    feld('Geburtsdatum', 'person.geburtsdatum', { typ: 'date' }), feld('Geburtsort', 'person.geburtsort'),
    feld('Geschlecht', 'person.geschlecht', { typ: 'select', opt: GESCHLECHT }), ...(privat ? [feld('Akademischer Grad', 'person.titel', { ph: 'z. B. Dr.' })] : []),
    feld('Familienstand', 'person.familienstand', { typ: 'select', opt: Z.FAMILIENSTAND, neu: true }), feld('Familienstand seit', 'person.familienstandSeit', { typ: 'date' }),
    feld('Straße und Hausnummer', 'person.strasse', { b: 6 }), feld('PLZ', 'person.plz', { b: 2 }), feld('Ort', 'person.ort', { b: 4 }),
    feld('Telefon', 'person.telefon'), feld('Mobil', 'person.mobil'), feld('Telefax', 'person.telefax'), feld('E-Mail', 'person.email'))) +
  karte('Beruf und Erwerbstätigkeit', raster(
    feld('Erlernter Beruf', 'person.berufErlernt', { b: 4 }), feld(privat ? 'Zurzeit oder zuletzt tätig als' : 'Zurzeit tätig als', 'person.taetigAls', { b: 4 }), feld('Zurzeit erwerbslos', 'person.erwerbslos', { typ: 'check', b: 4, neu: true }),
    ...(privat && p.erwerbslos ? [feld('Grund', 'person.erwerbslosArt', { typ: 'select', neu: true, b: 4, opt: [['arbeitslos', 'arbeitslos'], ['rentner', 'Rentner/in, Pensionär/in'], ['schueler', 'Schüler/in, Student/in'], ['hausmann', 'Hausmann, Hausfrau'], ['sonstiges', 'Sonstiges']] }),
      ...(['arbeitslos', 'rentner', 'schueler'].includes(p.erwerbslosArt) ? [feld(p.erwerbslosArt === 'schueler' ? 'bis voraussichtlich' : 'seit', 'person.erwerbslosSeit', { typ: 'date', b: 4 })] : []),
      ...(p.erwerbslosArt === 'sonstiges' ? [feld('und zwar', 'person.erwerbslosText', { b: 4 })] : [])] : []),
    feld('Selbständig tätig als (jetzt oder früher)', 'person.selbstAls', { b: 4 }), feld('von', 'person.selbstVon', { typ: 'date', b: 2 }), feld('bis', 'person.selbstBis', { typ: 'date', b: 2 }),
    ...(privat ? [] : [feld('Name und Anschrift der (ehemaligen) Firma', 'person.firma', { b: 4, ph: 'leer = aus Betriebsdaten' })]))) +
  (verh ? karte('Ehegatte / Lebenspartner', raster(
    feld('Eheschließung am', 'ehegatte.eheschliessung', { typ: 'date' }), feld('Getrennt seit', 'ehegatte.trennung', { typ: 'date' }),
    feld('Nettoeinkommen des Ehegatten mtl.', 'ehegatte.netto', { typ: 'num' }), feld('Vermögen des Ehegatten', 'ehegatte.vermoegen'),
    feld('Regelmäßige Zahlungsverpflichtungen', 'ehegatte.verpflichtungen', { b: 4 }), feld('Worauf beruhen diese', 'ehegatte.verpflGrund', { b: 4 }),
    feld('Schulden des Ehegatten', 'ehegatte.schulden', { b: 2 }), feld('Schuldgrund', 'ehegatte.schuldgrund', { b: 2 }),
    feld('Eigene Schulden beruhen auf der Ehe', 'ehegatte.eheSchulden', { typ: 'select', opt: [['ganz', 'ganz'], ['teilweise', 'teilweise'], ['nicht', 'nicht']], b: 4 }),
    feld('bei „teilweise“: lfd. Nr. der Gläubigerliste', 'ehegatte.eheSchuldenNr', { b: 4 }),
    feld('Umstände, aus denen sich das ergibt', 'ehegatte.umstaende', { b: 12, typ: 'area', zeilen: 2 })) +
    (a.antrag.stundung ? '<h3 class="unterkopf">Bruttoeinnahmen des Ehegatten im Monat<span class="hinweis">für die Erklärung über die Verhältnisse, Abschnitt E 3 und E 4</span></h3>' + liste('ehegatte.einnahmen', [
      { k: 'art', label: 'Art', typ: 'select', opt: Z.EINNAHMEN, ohneLeer: true, fr: '1.6fr' }, { k: 'stelle', label: 'Erläuterung (gebraucht bei „Andere Einnahmen“)', fr: '2.4fr' }, { k: 'betrag', label: 'Brutto mtl. EUR', typ: 'num' }],
    { art: 'nichtselbst', stelle: '', betrag: '' }, 'Einnahme des Ehegatten') + `<div class="raster" style="margin-top:14px">${feld('Steuern des Ehegatten mtl.', 'ehegatte.steuern', { typ: 'num' })}${feld('Sozialvers. des Ehegatten mtl.', 'ehegatte.sozial', { typ: 'num' })}
      ${feld('Einnahmen des Ehegatten vollständig (Übriges mit „Nein“ ankreuzen)', 'ehegatte.vollstaendig', { typ: 'check', b: 6 })}</div>` + '<h3 class="unterkopf">Weitere Abzüge des Ehegatten im Monat<span class="hinweis">Abschnitt F 2</span></h3>' + liste0([
      ['Sonstige Versicherungen (welche?)', 'ehegatte.versicherungText', 'z. B. Private Haftpflicht', 'ehegatte.versicherungBetrag'],
      ['Fahrt zur Arbeit (einfache Entfernung, Verkehrsmittel)', 'ehegatte.fahrtText', 'z. B. 12 km, Bus', 'ehegatte.fahrtBetrag'],
      ['Sonstige Werbungskosten, Betriebsausgaben (welche?)', 'ehegatte.werbungText', 'z. B. Arbeitskleidung', 'ehegatte.werbungBetrag']]) : ''), 'für die Zusatzerklärung zur Verfahrenskostenstundung') : '') +
  karte('Gericht und Antrag', raster(
    feld('Amtsgericht (Ort)', 'gericht.ort', { ph: 'wird aus der Wohnanschrift ermittelt' }), feld('Straße des Gerichts', 'gericht.strasse'), feld('PLZ und Ort des Gerichts', 'gericht.plzOrt'),
    feld('Aktenzeichen des Gerichts', 'gericht.az', { ph: 'soweit bekannt', b: 2 }),
    feld('Ort der Unterschrift', 'antrag.ort', { ph: 'leer = Wohnort', b: 2 }), feld('Datum des Antrags', 'antrag.datum', { typ: 'date', b: 2 }),
    feld('Weitere Unterlagen werden überreicht', 'antrag.unterlagen', { b: 6 }),
    feld('Antrag auf Restschuldbefreiung', 'antrag.rsb', { typ: 'check', neu: true }), feld('Abtretungserklärung beifügen', 'antrag.abtretung', { typ: 'check' }),
    feld('Verfahrenskostenstundung beantragen', 'antrag.stundung', { typ: 'check', neu: true }), vertretungWahl(a),
    ...(privat && Z.vertretung(a, nurTeil(a)) ? [feld('Vollmacht', 'antrag.vollmacht', { typ: 'select', opt: [['anbei', 'liegt an'], ['nach', 'wird nachgereicht']] })] : []))
    + `<div id="gerichtZeile">${gerichtZeile(a)}</div>`) +
  (a.antrag.rsb ? karte('Frühere Anträge auf Restschuldbefreiung', raster(
    feld('Früher bereits RSB beantragt', 'rsbFrueher.gestellt', { typ: 'select', opt: [['nein', 'nein, bisher nicht'], ['ja', 'ja']], neu: true }),
    ...(rf.gestellt === 'ja' ? [feld('Datum, Aktenzeichen, Gericht', 'rsbFrueher.gestelltAngaben', { b: 6 }),
      feld('Ergebnis', 'rsbFrueher.ergebnis', { typ: 'select', opt: [['erteilt', 'RSB wurde erteilt'], ['versagt', 'RSB wurde versagt']], neu: true }),
      ...(rf.ergebnis ? [feld(rf.ergebnis === 'erteilt' ? 'Erteilt am (Datum, Az., Gericht)' : 'Versagt am (Datum, Az., Gericht)', 'rsbFrueher.ergebnisAngaben', { b: 6 })] : []),
      ...(rf.ergebnis === 'versagt' ? [feld('Grund der Versagung', 'rsbFrueher.versagungsgrund', { typ: 'select', opt: Z.VERSAGUNGSGRUENDE, b: 6 })] : [])] : []))) : '') +
  (a.antrag.stundung ? karte('Verfahrenskostenstundung', raster(
    feld('Übernahme der Kosten durch Dritte', 'stundung.dritte', { typ: 'select', opt: [['nein', 'nein'], ['voll', 'ja, in voller Höhe'], ['teil', 'ja, teilweise']], b: 4, neu: true }),
    ...(st.dritte === 'teil' ? [feld('Betrag in EUR', 'stundung.dritteBetrag', { typ: 'num', b: 2 })] : []),
    feld('Belege automatisch durchnummerieren', 'stundung.belegeNr', { typ: 'check', neu: true, b: (st.dritte === 'teil' ? 3 : 4) * (st.belegeNr ? 2 : 1) }),
    ...(st.belegeNr ? [] : [feld('Anzahl der beigefügten Belege', 'stundung.belege', { b: st.dritte === 'teil' ? 3 : 4, ph: 'z. B. 12' })]),
    feld('Rechtsschutzversicherung oder Verein (z. B. Gewerkschaft), der die Kosten tragen könnte', 'stundung.versicherung', { typ: 'select', opt: JN, b: 6, neu: true }),
    ...(st.versicherung === 'ja' ? [feld('Bezeichnung der Versicherung oder des Vereins', 'stundung.versicherungText', { b: 6 })] : []),
    feld(['verheiratet', 'lebenspartnerschaft'].includes(a.person.familienstand) ? 'Unterhaltsanspruch gegen den Ehegatten oder andere Angehörige (auch wenn nichts gezahlt wird)' : 'Unterhaltsanspruch gegen Angehörige (auch wenn nichts gezahlt wird)', 'stundung.unterhaltAnspruch', { typ: 'select', opt: JN, b: 6, neu: true }),
    ...(st.unterhaltAnspruch === 'ja' ? [feld('Name der unterhaltspflichtigen Person', 'stundung.unterhaltAnspruchText', { b: 6, ph: 'z. B. Ehegatte, Mutter, Vater' })] : []),
    feld('Gesetzlicher Vertreter oder Betreuer, falls vorhanden (Name, Anschrift, Telefon)', 'stundung.vertreter', { b: 12 })) + (st.belegeNr ? belegAuswahl(a) : ''), 'für die Erklärung über die persönlichen und wirtschaftlichen Verhältnisse') : '') +
  karte('Notizen zur Akte', raster(feld('Interne Notiz (erscheint in keinem Formular)', 'notiz', { typ: 'area', b: 12, zeilen: 3 })));
}

const RUECKSTAND = [['keine', 'keine Rückstände'], ['ja', 'Rückstände vorhanden']];
// Rueckstaende bei Sozialversicherung und Lohn: gleich fuer Gesellschaft und Einzelfirma
function rueckstandFelder(b) {
  return [feld('Sozialversicherungsbeiträge', 'betrieb.sv', { typ: 'select', opt: RUECKSTAND, neu: true }),
    ...(b.sv === 'ja' ? [feld('rückständig seit', 'betrieb.svSeit', { typ: 'date' }), feld('Rückstand in EUR', 'betrieb.svRueckstand', { typ: 'num' }), feld('bei (Krankenkasse)', 'betrieb.svBei')] : ['<div class="f b8 luecke"></div>']),
    feld('Gehalts- / Lohnrückstände', 'betrieb.lohn', { typ: 'select', opt: RUECKSTAND, neu: true }),
    ...(b.lohn === 'ja' ? [feld('rückständig seit', 'betrieb.lohnSeit', { typ: 'date' }), feld('Rückstand in EUR', 'betrieb.lohnRueckstand', { typ: 'num' }), feld('für folgende Mitarbeiter', 'betrieb.lohnFuer')] : [])];
}
function raeumeFelder(a) {
  const b = a.betrieb, fi = a.firma, kap = istKapital(a);
  return [feld('Geschäftsräume', 'betrieb.raeume', { typ: 'select', opt: [['vorhanden', kap ? 'noch unter der Geschäftsanschrift' : 'noch unter o. g. Anschrift'], ['keine', 'nicht mehr vorhanden']], neu: true }),
    ...(b.raeume === 'keine' ? [feld('nicht mehr vorhanden seit', 'betrieb.raeumeSeit', { typ: 'date' })] : []),
    ...(b.raeume === 'vorhanden' ? [feld('Die Räume sind', 'betrieb.raeumeArt', { typ: 'select', neu: true, opt: [...(kap ? [] : [['eigentum', 'Eigentum des Antragstellers']]), ['miete', 'angemietet'], ['pacht', 'gepachtet']] }),
      ...(b.raeumeArt === 'eigentum' ? [] : [feld('Monatliches Entgelt', 'betrieb.miete', { typ: 'num' }), feld('Vermieter / Verpächter (Name, Anschrift)', 'betrieb.vermieter', { b: 6 }),
        feld('Miet- / Pachtvertrag', 'firma.mietvertrag', { typ: 'select', neu: true, opt: [['laeuft', 'nicht gekündigt'], ['gekuendigt', 'gekündigt'], ['befristet', 'befristet']] }),
        ...(['gekuendigt', 'befristet'].includes(fi.mietvertrag) ? [feld(fi.mietvertrag === 'befristet' ? 'befristet bis' : 'gekündigt zum', 'firma.mietvertragZum', { typ: 'date' })] : []),
        feld('Mietrückstände', 'firma.mietrueckstand', { typ: 'select', neu: true, opt: [['keine', 'nicht vorhanden'], ['ja', 'vorhanden']] }),
        ...(fi.mietrueckstand === 'ja' ? [feld('in Höhe von EUR', 'firma.mietrueckstandBetrag', { typ: 'num' })] : []),
        feld('Mietsicherheit gestellt', 'firma.mietsicherheit', { typ: 'check', neu: true }), ...(fi.mietsicherheit ? [feld('Höhe der Mietsicherheit', 'firma.mietsicherheitBetrag', { typ: 'num' })] : []),
        feld('Vermieterpfandrecht geltend gemacht', 'firma.pfandrecht', { typ: 'check' })])] : [])];
}
// Buchhaltung und Steuererklaerungen (Anlage 2): die Gesellschaft gibt die Koerperschaft-, die Einzelfirma die Einkommensteuer an
function buchFelder(a) {
  const fi = a.firma, kap = istKapital(a);
  return [feld('Buchhaltung', 'firma.buchhaltung', { typ: 'select', neu: true, opt: [['intern', 'hausintern geführt'], ['extern', 'extern (Steuerberater o. ä.)']] }),
    ...(fi.buchhaltung === 'intern' || (fi.buchhaltung === 'extern' && !kap) ? [feld(fi.buchhaltung === 'intern' ? 'hausintern geführt bis' : 'extern geführt bis', 'firma.buchhaltungBis', { ph: 'z. B. 30.09.2026' })] : []),
    kap ? feld('Letzte Körperschaftsteuererklärung für das Jahr', 'firma.kst', { ph: 'z. B. 2025' }) : feld('Letzte Einkommensteuererklärung für das Jahr', 'firma.est', { ph: 'z. B. 2025' }),
    feld('Letzte Gewerbesteuererklärung für das Jahr', 'firma.gewst', { ph: 'z. B. 2025' }), feld('Letzte Umsatzsteuererklärung für das Jahr', 'firma.ust', { ph: 'z. B. 2025' }),
    feld('Letzte Umsatzsteuervoranmeldung für', 'firma.ustva', { ph: 'z. B. 09.2026' }), feld('Letzte Lohnsteueranmeldung für', 'firma.lsta', { ph: 'z. B. 09.2026' }),
    feld('Letzter Jahresabschluss zum', 'firma.jahresabschluss', { ph: 'z. B. 31.12.2025' })];
}
function tabInsolvenzKapital(a) {
  const b = a.betrieb, fi = a.firma;
  return karte('Angaben zur Insolvenz', raster(
    feld('Insolvenzgrund', 'insolvenz.grund', { typ: 'select', b: 4, opt: [['zahlungsunfaehig', 'zahlungsunfähig'], ['ueberschuldet', 'überschuldet'], ['beides', 'zahlungsunfähig und überschuldet'], ['drohend', 'drohende Zahlungsunfähigkeit']] }),
    feld('Gläubigerverzeichnis', 'antrag.verzeichnis', { typ: 'select', ohneLeer: true, b: 4, opt: [['1A', 'Anlage 1A (einfach, Betrieb eingestellt)'], ['1B', 'Anlage 1B (qualifiziert, § 13 InsO)']] }),
    feld('Das Unternehmen ist tätig im Bereich', 'insolvenz.bereich', { b: 4, ph: 'z. B. Hoch- und Tiefbau' }),
    feld('Kurze Darstellung der Ursachen der Insolvenz (nur für die Akte – der Vordruck fragt danach nicht)', 'insolvenz.ursachen', { typ: 'area', b: 12, zeilen: 4 }),
    feld('Allgemein anwaltlich vertreten durch (Name)', 'insolvenz.anwaltName', { b: 4 }), feld('Anschrift, Telefon des Anwalts', 'insolvenz.anwaltAnschrift', { b: 8 }),
    feld('Steuerlich beraten durch (Name)', 'betrieb.stbName', { b: 4 }), feld('Anschrift', 'betrieb.stbAnschrift', { b: 4 }), feld('Telefon', 'betrieb.stbTelefon', { b: 4 }))) +
  karte('Gründung und Kennzahlen', raster(
    feld('Gründungsgesellschafter waren', 'firma.gruender', { b: 8 }),
    feld('Beginn der Tätigkeit laut Gewerbeanmeldung (nur für die Akte)', 'firma.beginn', { typ: 'date', b: 4 }),
    feld('Stammkapital eingezahlt', 'firma.stammkapital', { typ: 'select', b: 2, neu: true, opt: [['voll', 'in voller Höhe'], ['teil', 'teilweise']] }),
    ...(fi.stammkapital === 'teil' ? [feld('in Höhe von EUR', 'firma.stammkapitalBetrag', { typ: 'num', b: 2 })] : []),
    feld('Im Vorjahr mindestens 50 Arbeitnehmer im Jahresdurchschnitt', 'firma.kennMa50', { typ: 'check', b: 4 }),
    feld('Bilanzsumme im Vorjahr mindestens 6.000.000 EUR', 'firma.kennBilanz', { typ: 'check', b: 4 }),
    feld('Umsatzerlöse im Vorjahr mindestens 12.000.000 EUR', 'firma.kennUmsatz', { typ: 'check', b: 4 })), 'Fragebogen 2 und 3') +
  (fi.eigenschaft === 'phg' || (fi.gesellschafter || []).length ? karte(fi.eigenschaft === 'phg' ? 'Persönlich haftende Gesellschafter' : 'Gesellschafter', liste('firma.gesellschafter', [
    { k: 'name', label: 'Name, Vorname', fr: '1.4fr' }, { k: 'anschrift', label: 'Anschrift', fr: '2fr' }, { k: 'anteil', label: 'Beteiligung', ph: 'z. B. 50 %' }],
  { name: '', anschrift: '', anteil: '' }, 'Gesellschafter', fi.eigenschaft === 'phg' ? 'Ohne Eintrag steht dort die vertretungsberechtigte Person.' : ''), fi.eigenschaft === 'phg' ? 'Anlage 2' : 'Anlage 2 fragt nur nach persönlich haftenden; andere stehen auf dem Zusatzblatt') : '') +
  karte('Geschäftsbetrieb und Mitarbeiter', raster(
    feld('Geschäftsbetrieb', 'betrieb.besteht', { typ: 'select', b: 3, neu: true, opt: [['ja', 'noch nicht eingestellt'], ['nein', 'eingestellt']] }),
    ...(b.besteht === 'nein' ? [feld('eingestellt seit', 'firma.eingestelltSeit', { typ: 'date', b: 3 })] : []),
    feld('Arbeitnehmer derzeit', 'betrieb.mitarbeiter', { b: 2 }), feld('Auszubildende', 'betrieb.azubis', { b: 2 }),
    feld('Keine Mitarbeiter mehr seit', 'betrieb.keineMitarbeiterSeit', { typ: 'date', b: 2 }),
    feld('Arbeitsverhältnisse gekündigt / aufgelöst', 'firma.gekuendigt', { typ: 'select', opt: JN, b: 3, neu: true }),
    ...(fi.gekuendigt === 'ja' ? [feld('zum', 'firma.gekuendigtZum', { typ: 'date', b: 3 })] : []))
    + `<div class="raster" style="margin-top:14px">${rueckstandFelder(b).join('')}</div>`) +
  karte('Geschäftsräume', raster(...raeumeFelder(a))) +
  karte('Ergänzende betriebliche Angaben', raster(
    feld('Sonstige Geschäftsanschriften (Außenstellen, Lager, Zweigniederlassungen)', 'firma.weitereAnschriften', { typ: 'area', b: 12, zeilen: 2 }),
    feld('Träger der gesetzlichen Krankenversicherung der Arbeitnehmer', 'betrieb.krankenkasse', { b: 6 }),
    feld('Betriebsrat', 'firma.betriebsrat', { typ: 'select', opt: JN, b: 2, neu: true }),
    ...(fi.betriebsrat === 'ja' ? [feld('Name und Anschrift des Vorsitzenden', 'firma.betriebsratVorsitz', { b: 4 })] : ['<div class="f b4 luecke"></div>']),
    feld('Sozialplan in den letzten drei Monaten', 'firma.sozialplan', { typ: 'select', opt: JN }),
    feld('Zusagen aus betrieblicher Altersversorgung', 'firma.altersversorgung', { typ: 'select', opt: JN }),
    ...buchFelder(a)), 'Anlage 2') +
  karte('Regelmäßig wiederkehrende Verpflichtungen', liste('verpflichtungen', [
    { k: 'art', label: 'Art der Verpflichtung (an wen, wofür)', fr: '3fr' }, { k: 'betrag', label: 'Monatlich EUR', typ: 'num' }, { k: 'mit', label: 'Mitverpflichtete zahlen', typ: 'num' }],
  { art: '', betrag: '', mit: '', rest: '' }, 'Verpflichtung'), 'Ergänzungsblatt 4 H – z. B. Leasing, Darlehensraten, Versicherungen');
}
function tabInsolvenz(a) {
  if (istKapital(a)) return tabInsolvenzKapital(a);
  const b = a.betrieb, ins = a.insolvenz, fi = a.firma, privat = istVerbraucher(a);
  const arbeit = [feld('Verbindlichkeiten aus Arbeitsverhältnissen', 'insolvenz.arbeitsverbindlichkeiten', { typ: 'select', opt: JN, b: 4, neu: true }),
    ...(!privat && ins.arbeitsverbindlichkeiten === 'ja' ? [feld('in Höhe von EUR', 'insolvenz.arbeitsBetrag', { typ: 'num', b: 4, ph: 'leer = Summe der Rückstände unten' })] : [])];
  // Privatinsolvenz: Der amtliche Vordruck kennt keinen Fragebogen zum Betrieb. Gebraucht wird nur die Frage nach Schulden aus Arbeitsverhaeltnissen.
  if (privat) {
    const alt = !!(b.name || b.zweig || b.anschrift);
    return karte('Angaben zur Insolvenz', '<div class="infobox">Der Vordruck der Privatinsolvenz fragt hier nur nach Verbindlichkeiten aus Arbeitsverhältnissen (offene Löhne, Lohnsteuer oder Krankenkassenbeiträge für frühere Mitarbeiter). Die übrigen Felder dieser Seite sind für die eigene Akte'
      + (alt ? '.' : ' und müssen nicht ausgefüllt werden.') + '</div>' + raster(...arbeit,
      feld('Kurze Darstellung der Ursachen der Insolvenz (nur für die Akte)', 'insolvenz.ursachen', { typ: 'area', b: 12, zeilen: 4 }))) +
    karte('Früherer Geschäftsbetrieb', raster(
      feld('Name des Geschäftsbetriebs', 'betrieb.name', { b: 4 }), feld('Anschrift', 'betrieb.anschrift', { b: 4 }), feld('Geschäftszweig', 'betrieb.zweig', { b: 4 }),
      feld('Geschäftsbetrieb besteht noch', 'betrieb.besteht', { typ: 'select', opt: JN, neu: true }), feld('Sozialversicherungsbeiträge', 'betrieb.sv', { typ: 'select', opt: RUECKSTAND, neu: true }), feld('Gehalts- / Lohnrückstände', 'betrieb.lohn', { typ: 'select', opt: RUECKSTAND, neu: true })),
    'nur bei früherer Selbständigkeit – daraus wird die richtige Verfahrensart abgeleitet');
  }
  return karte('Angaben zur Insolvenz', raster(
    feld('Insolvenzgrund', 'insolvenz.grund', { typ: 'select', opt: [['zahlungsunfaehig', 'zahlungsunfähig'], ['drohend', 'drohende Zahlungsunfähigkeit']], b: 4 }),
    feld('Wirtschaftliche Tätigkeit', 'insolvenz.taetig', { typ: 'select', opt: [['bin', 'ist derzeit tätig'], ['war', 'war tätig']], b: 4 }),
    feld('Tätig im Bereich', 'insolvenz.bereich', { b: 4, ph: b.zweig || 'z. B. Garten- und Landschaftsbau' }),
    feld('Kurze Darstellung der Ursachen der Insolvenz', 'insolvenz.ursachen', { typ: 'area', b: 12, zeilen: 5 }),
    ...arbeit,
    feld('Wird allgemein anwaltlich vertreten', 'insolvenz.anwalt', { typ: 'check', b: 4 }), feld('Wird allgemein steuerlich beraten', 'insolvenz.steuerberater', { typ: 'check', b: 4 }),
    feld('Anwaltlich vertreten durch (Name)', 'insolvenz.anwaltName', { b: 4 }), feld('Anschrift, Telefon des Anwalts', 'insolvenz.anwaltAnschrift', { b: 8 }),
    feld('Gläubigerverzeichnis', 'antrag.verzeichnis', { typ: 'select', ohneLeer: true, b: 4, opt: [['1A', 'Anlage 1A (einfach, Betrieb eingestellt)'], ['1B', 'Anlage 1B (qualifiziert, § 13 InsO)']] }))) +
  karte('(Ehemaliger) Geschäftsbetrieb', raster(
    feld('Name des Geschäftsbetriebs', 'betrieb.name', { b: 4 }), feld('Anschrift', 'betrieb.anschrift', { b: 4 }), feld('Geschäftszweig', 'betrieb.zweig', { b: 4 }),
    feld('Im Handelsregister eingetragen', 'betrieb.hr', { typ: 'select', opt: JN, b: 2, neu: true }), ...(b.hr === 'ja' ? [feld('Registergericht', 'betrieb.hrGericht', { b: 2, ph: 'z. B. Bochum' }), feld('HR-Nummer', 'betrieb.hrNr', { b: 2 })] : []),
    feld('Alter der Firma', 'betrieb.alter', { typ: 'select', opt: [['unter8', 'weniger als 8 Jahre'], ['ab8', '8 Jahre und mehr']], b: 2 }),
    feld('Geschäftsbetrieb besteht noch', 'betrieb.besteht', { typ: 'select', opt: JN, b: 2, neu: true }), ...(b.besteht === 'nein' ? [feld('eingestellt seit', 'firma.eingestelltSeit', { typ: 'date', b: 2 })] : []),
    feld('Beschäftigte Mitarbeiter', 'betrieb.mitarbeiter', { b: 2 }), feld('Auszubildende', 'betrieb.azubis', { b: 2 }),
    feld('Keine Mitarbeiter mehr seit', 'betrieb.keineMitarbeiterSeit', { typ: 'date', b: 2 }))) +
  karte('Rückstände', raster(...rueckstandFelder(b))) +
  karte('Geschäftsräume', raster(...raeumeFelder(a))) +
  karte('Steuerberater', raster(feld('Name', 'betrieb.stbName', { b: 4 }), feld('Anschrift', 'betrieb.stbAnschrift', { b: 4 }), feld('Telefon', 'betrieb.stbTelefon', { b: 4 })), 'erscheint im Fragebogen unter „steuerlich beraten durch“ und in Anlage 2') +
  karte('Ergänzende betriebliche Angaben', raster(
    feld('Sonstige Geschäftsanschriften (Außenstellen, Lager, Zweigniederlassungen)', 'firma.weitereAnschriften', { typ: 'area', b: 12, zeilen: 2 }),
    feld('Geschäftsräume werden auch genutzt von (Name, Anschrift)', 'betrieb.mitnutzer', { b: 8, ph: 'weitere selbständige Personen – sonst leer lassen' }), feld('Telefon', 'betrieb.mitnutzerTelefon', { b: 4 }),
    feld('Träger der gesetzlichen Krankenversicherung der Mitarbeiter', 'betrieb.krankenkasse', { b: 6, ph: 'mehrere mit ; trennen' }),
    feld('Zusagen aus betrieblicher Altersversorgung', 'firma.altersversorgung', { typ: 'select', opt: JN, b: 6 }),
    feld('Betriebsrat', 'firma.betriebsrat', { typ: 'select', opt: JN, neu: true }), ...(fi.betriebsrat === 'ja' ? [feld('Name und Anschrift des Vorsitzenden', 'firma.betriebsratVorsitz', { b: 6 })] : []),
    ...buchFelder(a),
    feld('Anhängige Zivil- und Mahnverfahren (je Verfahren eine Zeile)', 'betrieb.verfahren', { typ: 'area', b: 12, zeilen: 3 }),
    feld('Betriebliche Angaben sind vollständig (Mitnutzer, Steuerberater und Anwalt sonst mit „nein“ ankreuzen)', 'betrieb.vollstaendig', { typ: 'check', b: 12 })), 'Anlage 2');
}

function suchergebnisKarte(a) {
  const r = S.suchergebnis;
  if (!r || r.akte !== a.id) return '';
  const teil = (titel, l) => (l.length ? `<b>${titel}</b><ul>${l.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');
  return `<section class="karte suchergebnis"><h2>Ergebnis der Suche im Internet</h2>${teil('Eingetragen – bitte kurz prüfen', r.gefunden)}${teil('Noch offen', r.offen)}
    <p style="margin:10px 0 0"><button class="knopf klein" data-act="suchergebnisWeg">Ausblenden</button></p></section>`;
}
// Art und Gegenstand der Sicherheit liest das Programm aus dem Text; hier lässt sich beides festlegen. Danach richtet sich, auf welchem Blatt sie steht.
function sicherheitFelder(p, g) {
  if (!Z.hatSicherheit(g)) return '';
  const frei = Object.assign({}, g, { sichArt: '', sichAn: '' }), art = Z.sicherheitArten(frei)[0], an = Z.sicherheitAn(Object.assign({}, g, { sichAn: '' }));
  return feld('Art der Sicherheit', p + 'sichArt', { typ: 'select', ohneLeer: true, neu: true, b: 4, opt: [['', 'aus dem Text: ' + Z.label(Z.SICHERHEITEN, art)], ...Z.SICHERHEITEN] })
    + feld('Woran besteht sie?', p + 'sichAn', { typ: 'select', ohneLeer: true, neu: true, b: 4, opt: [['', an ? 'aus dem Text: ' + Z.label(Z.SICHER_AN, an) : 'bitte wählen'], ...Z.SICHER_AN] })
    + feld('Datum des Vertrags oder der Pfändung', p + 'sichDatum', { typ: 'date', b: 4 })
    + (Z.sicherheitArten(g).includes('grundpfand') ? feld('Lfd. Nr. in Abteilung III des Grundbuchs', p + 'sichNr', { b: 4, ph: 'z. B. 2' }) : '')
    + (Z.sicherheitArten(g).includes('abtretung') ? feld('Abtretung ist offengelegt', p + 'sichOffen', { typ: 'check', b: 4 }) + feld('Der pfändbare Teil wird abgeführt', p + 'sichAbgefuehrt', { typ: 'check', b: 8 }) : '');
}
function tabGlaeubiger(a) {
  const gl = a.glaeubiger;
  const karten = gl.map((g, i) => {
    const p = `glaeubiger.${i}.`;
    return `<details class="gl" data-i="${i}" ${offeneGl.has(i) ? 'open' : ''}>
      <summary><span class="nr">${i + 1}</span><span class="name"><span data-out="gl.${i}.name">${esc(g.name || 'Neuer Gläubiger')}</span><span class="gl-fehlt" data-out="gl.${i}.fehlt">${esc(glFehltText(a, g))}</span><span class="gl-fehlt gl-verj" data-out="gl.${i}.verj">${esc(verjText(g))}</span></span>
        <span class="grund" data-out="gl.${i}.grund">${esc(g.grund)}</span><span class="betrag" data-out="gl.${i}.summe">${Z.eur(Z.glSumme(g)) || '0,00'} €</span><span class="pfeil">›</span></summary>
      <div class="innen"><div class="raster" style="margin-top:12px">
        ${feld('Name / Firma des Gläubigers', p + 'name', { b: 6, liste: 'glStamm' })}${feld('Aktenzeichen des Gläubigers', p + 'az', { b: 3 })}
        ${feld('Art', p + 'kategorie', { typ: 'select', opt: Z.GL_KATEGORIEN, ohneLeer: true, b: 3 })}
        ${feld('Straße und Hausnummer (kein Postfach)', p + 'strasse', { b: 6 })}${feld('PLZ', p + 'plz', { b: 2 })}${feld('Ort', p + 'ort', { b: 4 })}
        ${istPostfach(g.strasse) ? '<div class="f b12"><ul class="pruef-hinweise" style="margin:0"><li>Hier steht ein Postfach. Für Antrag und Anschreiben wird die Hausanschrift gebraucht – bitte Straße, Hausnummer und die dazugehörige PLZ eintragen.</li></ul></div>' : ''}
        ${!glAnschriftDa(g) ? vAnschriftKnopf(`glaeubiger.${i}`, g) : ''}
        ${!glAnschriftDa(g) ? `<div class="f b12 pruef-recherche"><button class="knopf klein haupt" data-act="kiAnschrift" data-pfad="glaeubiger.${i}">Anschrift im Internet suchen</button><span>Übertragen werden nur Name, Ort und Internetadresse des Gläubigers. Die gefundene Anschrift wird mit Quelle eingetragen – bitte kurz prüfen.</span></div>` : ''}
        ${feld(vTeile(g).name ? 'E-Mail des Vertreters (für Anschreiben)' : 'E-Mail für Anschreiben', p + 'email', { b: 6, ph: vTeile(g).name ? 'die Anschreiben gehen an den Vertreter' : (a.verfahren === 'verbraucher' ? 'wird für die Privatinsolvenz gebraucht' : 'falls bekannt') })}
        ${!String(g.email || '').trim() && String(g.name || '').trim() ? `<div class="f b6 pruef-recherche" style="align-self:end"><button class="knopf klein" data-act="kiAnschrift" data-nur="email" data-pfad="glaeubiger.${i}" title="Übertragen werden nur Name und Ort ${vTeile(g).name ? 'des Vertreters' : 'des Gläubigers'}">${vTeile(g).name ? 'E-Mail des Vertreters suchen' : 'E-Mail im Internet suchen'}</button></div>` : ''}
        ${vertreterFelder(`glaeubiger.${i}`, g)}
        ${a.verfahren === 'verbraucher' ? (vTeile(g).name ? feld('Aktenzeichen des Vertreters, falls es ein eigenes ist', p + 'vertreterAz', { b: 6, ph: 'leer = dasselbe wie beim Gläubiger' }) : '') + feld('Gläubiger ist gesetzlich vertreten durch', p + 'gesetzlich', { b: 6, ph: 'bei Firmen, z. B. Geschäftsführer, Vorstand' }) : ''}
        ${vTeile(g).name && !vertreterDa(g) ? `<div class="f b12"><button class="knopf klein" data-act="kiAnschrift" data-wer="vertreter" data-pfad="glaeubiger.${i}" title="Übertragen werden nur Name, Ort und Internetadresse des Vertreters">Anschrift des Vertreters recherchieren</button></div>` : ''}
        ${feld('Forderungsgrund', p + 'grund', { b: 6, ph: 'z. B. Darlehen vom 01.03.2021' })}${feld('Forderung gesichert durch', p + 'sicherheit', { b: 6, neu: true, ph: 'z. B. Sicherungsübereignung Pkw (leer = nicht gesichert)' })}
        ${sicherheitFelder(p, g)}
        ${feld('Hauptforderung', p + 'haupt', { typ: 'num', b: 2 })}${feld('Zinsen', p + 'zinsen', { typ: 'num', b: 2 })}${feld('Zinsen berechnet bis', p + 'zinsenBis', { typ: 'date', b: 2 })}
        ${feld('Kosten', p + 'kosten', { typ: 'num', b: 2 })}
        ${feld('Forderung tituliert', p + 'tituliert', { typ: 'check', b: 2, neu: true })}${feld('Nahestehende Person (§ 138)', p + 'nahestehend', { typ: 'check', b: 2 })}
      </div>
      ${briefeKarte(a, g, i)}${verjKarte(g, i)}
      <p style="margin:12px 0 0;display:flex;flex-wrap:wrap;gap:8px;align-items:center">${g.beleg ? `<a class="knopf klein" href="/api/belege/${a.id}/${encodeURIComponent(g.beleg)}" target="_blank" rel="noopener">Schreiben ansehen</a>` : ''}<button class="knopf klein" data-act="glNeuLesen" data-i="${i}" title="Rechnung oder Schreiben dieses Gläubigers noch einmal hochladen und gründlich lesen lassen">Schreiben neu einlesen</button>${S.ki.rechercheAktiv && glAnschriftDa(g) ? `<button class="knopf klein" data-act="kiAnschrift" data-pfad="glaeubiger.${i}" title="Übertragen werden nur Name, Ort und Internetadresse des Gläubigers">Anschrift im Internet nachprüfen</button>` : ''}<span style="flex:1"></span><button class="knopf leer klein" data-act="glWeg" data-i="${i}">Gläubiger entfernen</button></p></div>
    </details>`;
  }).join('');
  const vorschlaege = `<datalist id="glStamm">${[...stamm().values()].map((x) => `<option value="${esc(x.name)}">${esc(Z.zeile(x.strasse, Z.plzOrt(x)))}</option>`).join('')}</datalist>`;
  const ohne = gl.filter((g) => String(g.name || '').trim() && !glAnschriftDa(g)).length;
  return einlesenKarte() + pruefAnsicht(a) + vorschlaege + doppelteKarte(a) + `<div class="summenzeile">
      <div><span>Gläubiger</span><b data-out="gl.anzahl">${gl.length}</b></div>
      <div><span>Hauptforderungen</span><b data-out="gl.haupt"></b></div><div><span>Zinsen</span><b data-out="gl.zinsen"></b></div>
      <div><span>Kosten</span><b data-out="gl.kosten"></b></div><div><span>Gesamt</span><b data-out="gl.gesamt"></b></div>
      <span style="flex:1"></span>${ohneMailZahl(a) ? `<button class="knopf" data-act="kiAlle" data-nur="email" title="Übertragen werden nur Name und Ort der Gläubiger">${ohneMailZahl(a) === 1 ? 'Fehlende E-Mail-Adresse' : `${ohneMailZahl(a)} fehlende E-Mail-Adressen`} suchen</button>` : ''}${ohne ? `<button class="knopf" data-act="kiAlle" title="Übertragen werden nur Name, Ort und Internetadresse der Gläubiger">${ohne === 1 ? 'Fehlende Anschrift' : `${ohne} fehlende Anschriften`} suchen</button>` : ''}<button class="knopf haupt" data-act="glNeu">＋ Gläubiger</button>
    </div>
    ${suchergebnisKarte(a)}<div class="zeilen">${karten || '<div class="karte leer-hinweis"><b>Noch keine Gläubiger erfasst</b>Schreiben oben einlesen, einzeln anlegen oder unten eine ganze Liste einfügen.</div>'}</div>
    <section class="karte" style="margin-top:16px"><h2>Mehrere Gläubiger auf einmal einfügen<span class="hinweis">eine Zeile je Gläubiger, z. B. aus Excel kopiert</span></h2>
      <p style="margin:0 0 8px;color:var(--leise)">Reihenfolge: Name; Straße; PLZ Ort; Forderungsgrund; Hauptforderung; Zinsen; Kosten; Aktenzeichen. Trennzeichen Semikolon oder Tabulator, hintere Spalten dürfen fehlen.</p>
      <textarea id="glImport" class="suche" rows="4" placeholder="Sparkasse Musterstadt; Hauptstr. 1; 12345 Musterstadt; Darlehen; 12.500,00"></textarea>
      <p style="margin:10px 0 0"><button class="knopf" data-act="glImport">Liste übernehmen</button></p></section>`;
}

// Vermoegen: welche Angaben erscheinen, haengt von der Verfahrensart ab - gefragt wird nur, was der jeweilige Vordruck auch aufnimmt
function tabVermoegen() {
  const a = aktuelleAkte(), v = a.vermoegen, kap = istKapital(a), privat = istVerbraucher(a), betrieb = !privat;
  const voll = (k) => (v[k] || []).length > 0, bv = v.betrieb || {}, sammel = Object.values(bv).some((w) => String(w || '').trim());
  const kunden = [{ k: 'name', label: 'Schuldner (Name, Anschrift)', fr: '2.4fr' }, ...(kap ? [{ k: 'grund', label: 'Grund und Entstehung', fr: '1.6fr' }] : []), { k: 'betrag', label: 'Betrag EUR', typ: 'num' }, { k: 'faellig', label: 'fällig seit', typ: 'date' },
    ...(kap ? [{ k: 'zinsen', label: 'Zinsen EUR', typ: 'num' }, { k: 'zinsenBis', label: 'Zinsen bis', typ: 'date' }, { k: 'kosten', label: 'Kosten EUR', typ: 'num' }] : []), { k: 'abgetreten', label: 'davon abgetreten / gepfändet EUR', typ: 'num' }, { k: 'tituliert', label: 'tituliert', typ: 'check' }];
  return (SAM ? '' : `<div class="infobox">Erfasst wird, was vorhanden ist. Ist die Erfassung abgeschlossen, den Haken unten setzen: Dann werden nicht vorhandene Vermögensarten in den Formularen mit „Nein“ angekreuzt.</div>`) +
  karte('Bankkonten, Wertpapiere und Bargeld', dokHier(a, 'kontoauszug') + liste('vermoegen.konten', [
    { k: 'art', label: 'Art', typ: 'select', opt: Z.KONTOARTEN, ohneLeer: true, fr: '1.2fr' }, { k: 'bank', label: 'Bank, Wertpapier oder Schuldner', fr: '1.8fr' },
    { k: 'nr', label: 'IBAN / Konto-, Depot-Nr., WKN', fr: '1.5fr' }, { k: 'stichtag', label: 'Stichtag', typ: 'date' }, { k: 'stand', label: 'Guthaben / Wert EUR', typ: 'num' }],
  { art: 'giro', bank: '', nr: '', stichtag: '', stand: '' }, 'Konto oder Wertpapier') +
    `<div class="raster" style="margin-top:14px">${feld('Kassenbestand / Bargeld', 'vermoegen.kasse', { typ: 'num' })}</div>`) +
  karte(kap ? 'Fahrzeuge, Maschinen, Ausstattung, Waren' : 'Fahrzeuge, Hausrat, Wertgegenstände', dokHier(a, 'kfzschein') + liste('vermoegen.gegenstaende', [
    { k: 'art', label: 'Art', typ: 'select', opt: Z.GEGENSTAENDE, ohneLeer: true, neu: true }, { k: 'bez', label: 'Bezeichnung (bei Fahrzeugen: Typ, Kennzeichen, Baujahr, km)', fr: '3fr' },
    { k: 'wert', label: 'Wert EUR', typ: 'num' }, ...(!kap && !privat ? [{ k: 'betrieb', label: 'betrieblich', typ: 'check', fr: '.8fr' }] : []), ...(kap ? [] : [{ k: 'noetig', label: 'für die Arbeit nötig', typ: 'check', neu: true, fr: '.9fr' }])], { art: kap ? 'bga' : 'pkw', bez: '', wert: '' }, 'Gegenstand') +
    (!kap && (v.gegenstaende || []).some((q) => q.noetig) ? `<div class="raster" style="margin-top:14px">${feld('Warum werden die angekreuzten Gegenstände für die Arbeit gebraucht?', 'vermoegen.benoetigtGrund', { b: 12, ph: 'z. B. Weg zur Arbeit im Schichtdienst' })}</div>` : '')) +
  karte('Versicherungen, Forderungen, Erbansprüche', dokHier(a, 'versicherung') + liste('vermoegen.forderungen', [
    { k: 'art', label: 'Art', typ: 'select', opt: Z.FORDERUNGEN, ohneLeer: true, fr: '1.3fr' },
    { k: 'bez', label: 'Gesellschaft / Schuldner, Vertrags-Nr., Erläuterung', fr: '3fr' }, { k: 'wert', label: 'Wert EUR', typ: 'num' }],
  { art: 'lv', bez: '', wert: '' }, 'Forderung')) +
  (betrieb || voll('kunden') ? karte('Außenstände (offene Rechnungen an Kunden)', (kap ? listeBreit('vermoegen.kunden', [{ ...kunden[0], b: 6 }, { ...kunden[1], b: 6 }, ...kunden.slice(2, 8).map((s) => ({ ...s, b: 2 })), { ...kunden[8], b: 4 }],
    { name: '', grund: '', betrag: '', zinsen: '', zinsenBis: '', kosten: '', faellig: '', abgetreten: '', tituliert: false }, 'Außenstand') : liste('vermoegen.kunden', kunden.map((s) => (s.typ === 'check' ? { ...s, fr: '.8fr' } : s)),
    { name: '', grund: '', betrag: '', zinsen: '', zinsenBis: '', kosten: '', faellig: '', abgetreten: '', tituliert: false }, 'Außenstand')), kap ? 'Ergänzungsblatt 4 C und Anlage 5' : 'Anlage 5') : '') +
  (betrieb || voll('auftraege') ? karte('Auftragsbestand', liste('vermoegen.auftraege', [
    { k: 'auftraggeber', label: 'Auftraggeber', fr: '1.6fr' }, { k: 'anschrift', label: 'Anschrift', fr: '1.8fr' }, { k: 'art', label: 'Art des Auftrags', fr: '1.6fr' }, { k: 'faellig', label: 'Fälligkeit', typ: 'date' }, { k: 'betrag', label: 'Höhe EUR', typ: 'num' }],
  { auftraggeber: '', anschrift: '', art: '', faellig: '', betrag: '' }, 'Auftrag'), 'noch nicht abgerechnete Aufträge – Anlage 6') : '') +
  karte('Grundstücke und Eigentumswohnungen', dokHier(a, 'grundbuch') + listeBreit('vermoegen.grundstuecke', (g) => [
    { k: 'art', label: 'Art', ph: 'z. B. Eigentumswohnung', b: 3 }, { k: 'lage', label: 'Lage (Straße, Ort)', b: 6 }, { k: 'anteil', label: 'Anteil', b: 3, ph: 'z. B. 1/2' },
    { k: 'grundbuchamt', label: 'Grundbuchamt (Amtsgericht)', b: 3 }, { k: 'gemarkung', label: 'Gemarkung', b: 3 }, { k: 'blatt', label: 'Blatt', b: 2 },
    { k: 'wert', label: 'Verkehrswert', typ: 'num', b: 2 }, { k: 'belastung', label: 'Belastungen', typ: 'num', b: 2 },
    { k: 'zwang', label: 'Zwangsversteigerung oder -verwaltung', typ: 'select', b: 6, neu: true, opt: [['keine', 'nein'], ['versteigerung', 'Zwangsversteigerung'], ['verwaltung', 'Zwangsverwaltung'], ['beides', 'Zwangsversteigerung und Zwangsverwaltung']] },
    ...(g.zwang && g.zwang !== 'keine' ? [{ k: 'zwangGericht', label: 'Amtsgericht, Geschäftszeichen', b: 6 }] : [])],
  { art: '', lage: '', grundbuchamt: '', gemarkung: '', blatt: '', anteil: '', wert: '', belastung: '', zwang: '', zwangGericht: '' }, 'Grundstück')) +
  karte('Beteiligungen, Aktien, Geschäftsanteile', listeBreit('vermoegen.anteile', [
    { k: 'form', label: 'Art der Beteiligung', ph: 'z. B. GmbH-Anteil, Aktien, Genossenschaft', b: 3 }, { k: 'name', label: 'Gesellschaft (Name, Anschrift)', b: 6 }, { k: 'register', label: 'Register, Depot- oder Mitglieds-Nr.', b: 3 },
    { k: 'nenn', label: 'Nennbetrag EUR', typ: 'num', b: 3 }, { k: 'kurs', label: 'Kurs- oder Verkehrswert EUR', typ: 'num', b: 3 }, { k: 'gewinn', label: 'Fällige Gewinnansprüche EUR', typ: 'num', b: 3 }],
  { form: '', name: '', register: '', nenn: '', kurs: '', gewinn: '' }, 'Beteiligung') +
    (String(v.beteiligungen || '').trim() ? `<div class="raster" style="margin-top:14px">${feld('Beteiligungen als freier Text (früheres Feld)', 'vermoegen.beteiligungen', { b: 12 })}</div>` : '')) +
  karte('Sonstiges Vermögen', liste('vermoegen.sonstiges', [{ k: 'bez', label: 'Bezeichnung', fr: '4fr' }, { k: 'wert', label: 'Wert EUR', typ: 'num' }],
    { bez: '', wert: '' }, 'Eintrag')) +
  karte('Schenkungen und Veräußerungen', '<h3 class="unterkopf">Schenkungen der letzten vier Jahre (ohne übliche Gelegenheitsgeschenke)</h3>' + liste('vermoegen.schenkungen', [
    { k: 'empfaenger', label: 'Empfänger (Name, Anschrift)', fr: '2fr' }, { k: 'datum', label: 'Datum', typ: 'date' }, { k: 'gegenstand', label: 'Gegenstand', fr: '2fr' }, { k: 'wert', label: 'Wert EUR', typ: 'num' }],
  { empfaenger: '', datum: '', gegenstand: '', wert: '' }, 'Schenkung') +
    '<h3 class="unterkopf">Veräußerungen an nahestehende Personen in den letzten zwei Jahren</h3>' + liste('vermoegen.veraeusserungen', [
    { k: 'person', label: 'Verhältnis', typ: 'select', opt: Z.NAHESTEHEND, ohneLeer: true, fr: '1.5fr' }, { k: 'name', label: 'Name, Anschrift', fr: '2fr' }, { k: 'datum', label: 'Datum', typ: 'date' }, { k: 'gegenstand', label: 'Gegenstand', fr: '1.6fr' }, { k: 'wert', label: 'Wert EUR', typ: 'num' }],
  { person: 'ehegatte', name: '', datum: '', gegenstand: '', wert: '' }, 'Veräußerung') +
    (privat && !(voll('schenkungen') && voll('veraeusserungen')) ? `<div class="raster" style="margin-top:14px">${voll('schenkungen') ? '' : feld('Gab es Schenkungen in den letzten vier Jahren?', 'vermoegen.schenkungJN', { typ: 'select', opt: JN, b: 6 })}${voll('veraeusserungen') ? '' : feld('Gab es Veräußerungen an nahestehende Personen in den letzten zwei Jahren?', 'vermoegen.veraeusserungJN', { typ: 'select', opt: JN, b: 6 })}</div>` : ''),
  kap ? 'Ergänzungsblatt 4 I' : (privat ? 'Ergänzungsblatt 5 K' : 'Ergänzungsblatt 4 E')) +
  (betrieb || sammel ? karte('Betriebliches Vermögen als Summen', '<p class="ki-text">Nur ausfüllen, wenn die Gegenstände oben nicht einzeln erfasst sind. Steht dasselbe an beiden Stellen, zählt es im Antrag nur einmal: Es gilt der höhere Betrag.</p>' + raster(
    feld('Technische Anlagen, Maschinen: Wert', 'vermoegen.betrieb.anlagen', { typ: 'num' }), feld('Belastungen', 'vermoegen.betrieb.anlagenBel', { typ: 'num' }),
    feld('Kraftfahrzeuge: Wert', 'vermoegen.betrieb.kfz', { typ: 'num' }), feld('Belastungen', 'vermoegen.betrieb.kfzBel', { typ: 'num' }),
    feld('Betriebs- und Geschäftsausstattung: Wert', 'vermoegen.betrieb.ausstattung', { typ: 'num' }), feld('Belastungen', 'vermoegen.betrieb.ausstattungBel', { typ: 'num' }),
    feld('Warenvorräte, Rohstoffe: Wert', 'vermoegen.betrieb.waren', { typ: 'num' }), feld('Belastungen', 'vermoegen.betrieb.warenBel', { typ: 'num' })), 'geschätzte Verkehrswerte') : '') +
  karte('Abschluss', raster(feld('Vermögen ist vollständig erfasst (übrige Vermögensarten mit „Nein“ ankreuzen)', 'vermoegen.vollstaendig', { typ: 'check', b: 12 })));
}

function tabEinkommen(a) {
  const u = 'einkommen.arbeit.', ek = a.einkommen, w = a.wohnen, privat = istVerbraucher(a), stundung = !!a.antrag.stundung, eigen = w.art === 'eigentum';
  return karte('Arbeitseinkommen', dokHier(a, 'lohnnachweis') + raster(
    feld('Berufliche Tätigkeit', u + 'taetigkeit', { b: 4 }), feld('Arbeitgeber (Name / Firma)', u + 'firma', { b: 4 }), feld('Personal-Nr.', u + 'personalnr', { b: 4 }),
    feld('Straße', u + 'strasse', { b: 4 }), feld('Hausnr.', u + 'hausnr', { b: 2 }), feld('PLZ', u + 'plz', { b: 2 }), feld('Ort', u + 'ort', { b: 4 }),
    ...(privat ? [feld('Beschäftigt als', u + 'art', { typ: 'select', neu: true, b: 4, opt: [['arbeiter', 'Arbeiter/in'], ['angestellt', 'Angestellte/r'], ['beamte', 'Beamter, Beamtin'], ['aushilfe', 'Aushilfe'], ['sonstiges', 'Sonstiges']] }),
      ...(ek.arbeit.art === 'sonstiges' ? [feld('und zwar', u + 'artText', { b: 4 }), '<div class="f b4 luecke"></div>'] : ['<div class="f b8 luecke"></div>'])] : []),
    feld('Netto monatlich', u + 'netto', { typ: 'num', b: 2 }), feld('Brutto monatlich', u + 'brutto', { typ: 'num', b: 2 }), feld('Steuern mtl.', u + 'steuern', { typ: 'num', b: 2 }), feld('Sozialvers. mtl.', u + 'sozial', { typ: 'num', b: 2 }), feld('Zulagen mtl.', u + 'zulagen', { typ: 'num', b: 2 }),
    feld('Zusatzleistungen mtl.', u + 'zusatz', { typ: 'num', b: 2 }), feld('Weihnachtsgeld jährl.', u + 'weihnachtsgeld', { typ: 'num', b: 2 }), feld('Urlaubsgeld jährl.', u + 'urlaubsgeld', { typ: 'num', b: 2 }),
    feld('Weitere Arbeit, Nebenjob mtl.', u + 'nebenjob', { typ: 'num', b: 2 }), feld('Tantiemen, weitere Dienste jährl.', u + 'tantiemen', { typ: 'num', b: 2 }), feld('Abfindung (einmalig)', u + 'abfindung', { typ: 'num', b: 2 }),
    ...(privat ? [feld('Gepfändet / abgetreten mtl.', u + 'abzweigung', { typ: 'num', b: 2 })] : []),
    feld('Lohnbelege der letzten zwei Monate liegen bei', 'einkommen.belegeLohn', { typ: 'check', b: 6 }))) +
  (stundung ? karte('Abzüge und Kosten der Arbeit', liste0([
    ['Sonstige Versicherungen (welche?)', u + 'versicherungText', 'z. B. Private Haftpflicht, Riester-Vertrag', u + 'versicherungBetrag'],
    ['Fahrt zur Arbeit (einfache Entfernung, Verkehrsmittel)', u + 'fahrtText', 'z. B. 18 km, Pkw', u + 'fahrtBetrag'],
    ['Sonstige Werbungskosten, Betriebsausgaben (welche?)', u + 'werbungText', 'z. B. Arbeitskleidung, Gewerkschaft', u + 'werbungBetrag']]), 'für die Erklärung über die Verhältnisse, Abschnitt F') : '') +
  karte('Renten, Sozialleistungen und sonstige Einkünfte', liste('einkommen.leistungen', [
    { k: 'art', label: 'Art', typ: 'select', opt: Z.LEISTUNGEN, ohneLeer: true, fr: '1.6fr' },
    { k: 'stelle', label: 'Auszahlende Stelle und Geschäftszeichen (bei Vermietung: Objekt; Mieter)', fr: '2.4fr' }, { k: 'betrag', label: 'Betrag mtl. EUR', typ: 'num' }, ...(privat ? [{ k: 'abzweigung', label: 'davon gepfändet / abgetreten', typ: 'num' }] : [])],
  { art: 'alg2', stelle: '', betrag: '', abzweigung: '' }, 'Leistung') +
    `<div class="raster" style="margin-top:14px">${feld('Bescheide liegen bei', 'einkommen.belegeLeistungen', { typ: 'check', b: 4 })}${feld('Einkommen ist vollständig erfasst (übrige Einkunftsarten mit „Nein“ ankreuzen)', 'einkommen.vollstaendig', { typ: 'check', b: 8 })}
      ${privat || stundung ? feld('Nur wenn kein Einkommen da ist: Wovon wird der Lebensunterhalt bestritten?', 'einkommen.lebensunterhalt', { b: 12, ph: 'z. B. Unterstützung durch die Eltern, Unterkunft und Verpflegung frei' }) : ''}</div>`) +
  karte('Unterhaltsberechtigte Angehörige', listeBreit('unterhalt', (q) => [
    { k: 'name', label: 'Name, Vorname', b: 4 }, { k: 'geb', label: 'Geburtsdatum', typ: 'date', b: 2 }, { k: 'verhaeltnis', label: 'Verhältnis', ph: 'Kind, Ehegatte …', b: 2 }, { k: 'anschrift', label: 'Anschrift, falls abweichend', b: 4 },
    { k: 'art', label: 'Unterhalt', typ: 'select', neu: true, opt: [['natural', 'Naturalunterhalt (lebt im Haushalt)'], ['bar', 'Barunterhalt (Zahlung)']], b: 4 }, ...(q.art === 'bar' ? [{ k: 'betrag', label: 'Zahlung mtl. EUR', typ: 'num', b: 2 }] : []),
    { k: 'einnahmen', label: 'Eigene Einnahmen', typ: 'select', neu: true, opt: [['nein', 'nein'], ['ja', 'ja'], ['unbekannt', 'nicht bekannt']], b: 2 }, ...(q.einnahmen === 'ja' ? [{ k: 'einnahmenBetrag', label: 'netto mtl. EUR', typ: 'num', b: 2 }] : [])],
  { name: '', geb: '', verhaeltnis: 'Kind', art: 'natural', betrag: '', einnahmen: 'nein', einnahmenBetrag: '', anschrift: '' }, 'Angehörige/r') +
    `<div class="raster" style="margin-top:14px">${feld('Keine unterhaltsberechtigten Personen', 'unterhaltKeine', { typ: 'check', b: 12 })}</div>`) +
  karte('Wohnkosten', dokHier(a, 'mietvertrag') + raster(
    feld('Wohnung', 'wohnen.art', { typ: 'select', neu: true, b: 3, opt: [['miete', 'gemietet'], ['eigentum', 'eigene Wohnung, eigenes Haus'], ['frei', 'mietfrei']] }),
    feld('Wohnfläche in qm', 'wohnen.qm'), feld('Zimmer', 'wohnen.zimmer'), feld('Personen im Haushalt', 'wohnen.personen'),
    ...(eigen && !Z.zahl(w.kalt) ? [] : [feld('Kaltmiete mtl.', 'wohnen.kalt', { typ: 'num', b: 2 })]), ...(eigen ? [feld('Zinsen und Tilgung mtl.', 'wohnen.zinsen', { typ: 'num', b: 2 })] : []),
    feld('Heizkosten mtl.', 'wohnen.heizung', { typ: 'num', b: 2 }), feld('Übrige Nebenkosten mtl.', 'wohnen.neben', { typ: 'num', b: 2 }),
    feld('Antragsteller zahlt selbst mtl.', 'wohnen.selbst', { typ: 'num', b: 3 }), feld('Mitbewohner zahlen mtl.', 'wohnen.mitbewohner', { typ: 'num', b: 3 })) +
    (stundung && (eigen || (w.darlehen || []).length) ? '<h3 class="unterkopf">Darlehen für die eigene Wohnung</h3>' + liste('wohnen.darlehen', [
      { k: 'text', label: 'Kreditinstitut, Datum des Vertrags, Darlehensnehmer, läuft bis', fr: '3fr' }, { k: 'rest', label: 'Restschuld EUR', typ: 'num' }, { k: 'rate', label: 'Zinsen und Tilgung mtl.', typ: 'num' }],
    { text: '', rest: '', rate: '' }, 'Darlehen') : '')) +
  karte('Weitere regelmäßige Zahlungsverpflichtungen', liste('verpflichtungen', [
    { k: 'art', label: 'Art der Verpflichtung (an wen, wofür)', fr: '3fr' }, { k: 'betrag', label: 'Monatlich EUR', typ: 'num' },
    { k: 'mit', label: 'Mitverpflichtete zahlen', typ: 'num' }, { k: 'rest', label: 'Restschuld EUR', typ: 'num' }],
  { art: '', betrag: '', mit: '', rest: '' }, 'Verpflichtung') +
    (privat && !(a.verpflichtungen || []).length ? `<div class="raster" style="margin-top:14px">${feld('Keine weiteren regelmäßigen Zahlungsverpflichtungen', 'verpflichtungenKeine', { typ: 'check', b: 12 })}</div>` : ''), 'z. B. Versicherungsbeiträge, Leasing, Pflegekosten') +
  (stundung ? karte('Besondere Belastungen', liste('besondereLasten', [
    { k: 'art', label: 'Art der Belastung (mit Begründung)', fr: '3fr' }, { k: 'betrag', label: 'Antragsteller zahlt mtl. EUR', typ: 'num' }], { art: '', betrag: '' }, 'Belastung'), 'z. B. Mehrausgaben wegen Behinderung – Erklärung über die Verhältnisse, Abschnitt J') : '');
}
// Feste Zeilen aus Beschreibung und Betrag
const liste0 = (zeilen) => raster(...zeilen.flatMap(([label, text, ph, betrag]) => [feld(label, text, { b: 8, ph }), feld('monatlich EUR', betrag, { typ: 'num', b: 4 })]));

// Einträge von Hand aus den früheren Vordrucken, die sich nicht eindeutig auf die neuen übertragen ließen
function altHinweis(a) {
  const alt = Object.entries(a.overridesAlt || {}).flatMap(([fid, w]) => Object.entries(w).map(([n, v]) => [FORM_KURZ[fid] || fid, n, v]));
  return alt.length ? `<div class="hinweisbox"><b>Die Vordrucke wurden auf den neuesten amtlichen Stand gebracht.</b> ${alt.length === 1 ? 'Ein Eintrag' : alt.length + ' Einträge'} von Hand aus dem früheren Vordruck ${alt.length === 1 ? 'hat' : 'haben'} dort keinen eindeutigen Platz – bitte prüfen und bei Bedarf neu eintragen:
    <ul>${alt.map(([f, n, v]) => `<li>${esc(f)}, Feld „${esc(n)}“: ${v === true ? 'angekreuzt' : esc(String(v))}</li>`).join('')}</ul><button class="knopf klein" data-act="altErledigt">Erledigt</button></div>` : '';
}
function tabFormulare(a) {
  const pr = pruefe(a);
  const karten = formulareFuer(a).map((fm) => {
    if (fm.fehlt) return `<div class="fk"><h2>${esc(fm.titel)}</h2><p>Der Vordruck „${esc(fm.datei)}“ liegt nicht im Ordner „formulare“.</p></div>`;
    const w = werte(a, fm.id), ohne = a.antrag.leereBlaetter ? 0 : w.ohne.length;
    const nMan = Object.keys(w.man).length;
    const nAuto = Object.keys(w.auto).filter((k) => !(k in w.man) && steht(w.auto[k])).length;
    const nicht = (fm.id === 'rsb' && !a.antrag.rsb) || (['vks', 'erklaerung'].includes(fm.id) && !a.antrag.stundung);
    return `<div class="fk"><h2>${esc(fm.titel)}</h2><p>${esc(fm.info)} · ${ohne ? `${fm.seiten.length - ohne} von ${fm.seiten.length} Seiten, leere Blätter bleiben weg` : fm.seiten.length + ' Seiten'}</p>
      <div class="stand"><span class="a">${nAuto} automatisch befüllt</span><span class="m">${nMan} von Hand ergänzt</span></div>
      ${w.zusatz.length ? `<p>Was nicht in die Felder passt, steht auf einem Zusatzblatt am Ende (${w.zusatz.length === 1 ? 'eine Angabe' : w.zusatz.length + ' Angaben'}).</p>` : ''}
      ${nicht ? '<p>In dieser Akte nicht beantragt, kann trotzdem erzeugt werden.</p>' : ''}
      <div class="aktionen"><a class="knopf" href="#/akte/${a.id}/formular/${fm.id}/1">Ansehen und ergänzen</a>
        <button class="knopf" data-act="pdf" data-fid="${fm.id}">PDF herunterladen</button>
        <button class="knopf" data-act="druck" data-fid="${fm.id}">${DRUCK_BILD}Drucken</button></div></div>`;
  }).join('');
  const anzGl = Z.glListe(a).length;
  const jeBlatt = istVerbraucher(a) ? Z.VINSO_PLATZ.anlage7 : (a.antrag.verzeichnis === '1B' ? Infinity : (istKapital(a) ? Z.N1A_JP : Z.N1A));
  const st = istVerbraucher(a) && anzGl ? Z.einigungStand(a, '', fristNach) : null;
  return (pr.offen.length ? `<section class="karte"><h2>Noch offen<span class="hinweis">${pr.offen.length} von ${pr.gesamt} Kernangaben fehlen</span></h2>
      <ul class="offen-liste">${pr.offen.map((o) => `<li><a href="${o.tab === 'einstellungen' ? '#/einstellungen' : `#/akte/${a.id}/${o.tab}`}">${esc(o.text)}</a></li>`).join('')}</ul></section>`
    : '<div class="infobox">Alle Kernangaben sind erfasst. Die Formulare können erzeugt werden.</div>') + altHinweis(a) +
    (istVerbraucher(a) ? `<div class="infobox"><b>Verbraucherinsolvenz:</b> Der amtliche Vordruck (Fassung 1/2021) mit Hauptblatt und den Anlagen 1 bis 7 wird aus der Akte befüllt. ${st && st.gescheitert
      ? `Anlage 2 und 2 A bescheinigen das Scheitern des Einigungsversuchs${st.am ? ' am ' + esc(Z.datum(st.am)) : ''}${st.erfasst ? `: ${st.ja.length} von ${anzGl} Gläubigern haben zugestimmt, ${st.nein.length} abgelehnt, ${st.stumm.length} nicht geantwortet` : ''}.
        <span class="ausw-links"><a href="#/akte/${a.id}/formular/vinso/4">Anlage 2 ansehen</a><a href="#/akte/${a.id}/formular/vinso/5">Anlage 2 A ansehen</a><a href="#/akte/${a.id}/plan">Antworten der Gläubiger ändern</a></span>`
      : `<b>Anlage 2 und 2 A sind noch nicht fertig:</b> Es fehlt, welche Gläubiger dem Plan zugestimmt oder ihn abgelehnt haben. <a class="knopf haupt klein" href="#/akte/${a.id}/plan">Antworten der Gläubiger eintragen</a>`}</div>` : '') +
    (a.einordnung && a.einordnung.umgestellt && a.einordnung.umgestellt === a.verfahren ? `<div class="infobox"><b>Art des Antrags automatisch gewählt: ${esc(Z.label(VERFAHREN, a.verfahren))}.</b> ${esc((verfEmpfehlung(a) || {}).text || '')} Die Vordrucke unten gehören dazu. Ändern lässt sich das unter <a href="#/akte/${a.id}/person">Person &amp; Gericht</a>.</div>` : '') +
    (anzGl > jeBlatt ? `<div class="infobox">Die Akte hat ${anzGl} Gläubiger, mehr als auf ein Blatt des Vordrucks passen. Im PDF werden die Blätter so oft wiederholt, dass alle Gläubiger im Antrag stehen. Die Gläubigerliste gibt es zusätzlich als eigenes PDF.</div>` : '') +
    `<div class="kopf" style="margin:18px 0 12px"><h2 style="margin:0">Vordrucke</h2><span class="frei"></span>
      <button class="knopf" data-act="druck" data-fid="alle">${DRUCK_BILD}Alle Formulare drucken</button>
      <button class="knopf haupt" data-act="alle">Alle Formulare erzeugen und im Aktenordner ablegen</button></div>
    <div class="raster" style="margin:0 0 12px">${feld('Auch leere Ergänzungsblätter mitdrucken (ohne Haken bleiben Blätter weg, auf denen nichts steht)', 'antrag.leereBlaetter', { typ: 'check', b: 12, neu: true })}</div>
    <div class="formulare">
      <div class="fk"><h2>Anschreiben an das Insolvenzgericht</h2><p>Deckblatt zum Antrag · liegt beim Drucken aller Formulare ganz vorn${gbGericht(a).name ? ' · an ' + esc(gbGericht(a).name) : ''}</p>
        <div class="stand"><span class="a">${gbAnlagen(a).length} Anlagen aufgeführt</span>${gbFehlt(a).length ? `<span class="m">${gbFehlt(a).length === 1 ? '1 Angabe fehlt' : gbFehlt(a).length + ' Angaben fehlen'}</span>` : ''}</div>
        <div class="aktionen"><button class="knopf" data-act="gbZeigen">Ansehen und ergänzen</button>
          <button class="knopf" data-act="gbPdf">PDF herunterladen</button>
          <button class="knopf" data-act="druck" data-fid="gericht">${DRUCK_BILD}Drucken</button></div></div>
      ${karten}${einigungFk(a)}
      <div class="fk"><h2>Erstanschreiben an die Gläubiger</h2><p>Ein Brief je Gläubiger in einem PDF · Anschrift, Aktenzeichen und Mandant kommen aus der Akte · wird nicht mit dem Antrag gedruckt</p>
        <div class="stand"><span class="a">${Z.glListe(a).filter(glMitAnschrift).length} von ${anzGl} Gläubigern mit Anschrift</span></div>
        <div class="aktionen"><a class="knopf" href="#/akte/${a.id}/anschreiben">Ansehen und ergänzen</a>
          <button class="knopf" data-act="glBriefePdf" ${Z.glListe(a).some(glMitAnschrift) ? '' : 'disabled'}>PDF herunterladen</button>
          <button class="knopf" data-act="druck" data-fid="glBriefe" ${Z.glListe(a).some(glMitAnschrift) ? '' : 'disabled'}>${DRUCK_BILD}Drucken</button></div></div>
      <div class="fk"><h2>Gläubiger- und Forderungsverzeichnis</h2><p>Vollständige Liste aller ${anzGl} Gläubiger als Tabelle, zum Beifügen oder für die eigene Akte</p>
        <div class="aktionen"><button class="knopf" data-act="glListe" ${a.glaeubiger.length ? '' : 'disabled'}>PDF herunterladen</button>
          <button class="knopf" data-act="druck" data-fid="glListe" ${a.glaeubiger.length ? '' : 'disabled'}>${DRUCK_BILD}Drucken</button></div></div>
    </div>` + gerichtBriefKarte(a);
}

// ---------------------------------------------------------------- Schritt für Schritt
// Geführte Eingabe: immer nur ein Abschnitt. Weiter geht es erst, wenn jedes Feld ausgefüllt oder mit „keine Angabe“ abgehakt ist.
// Die Schritte sind die Karten der fünf Eingabeseiten: Beim Aufbau einer Seite sammelt SAM, welche Felder und Listen zu welcher Karte
// gehören. Die Haken stehen für sich in akte.schritte.leer (Pfad: 1 = keine Angabe, 'spaeter' = wird nachgetragen), nie in den Angaben
// selbst - in einen Vordruck gelangen sie deshalb nicht. Die gewohnte Ansicht mit allen Feldern bleibt daneben unverändert.
const SCHRITT = { hash: '', rot: '', rest: null, hinweis: null, fokus: false, schrittKopf: '', schrittFuss: '' };
const STERN = '<i class="stern" aria-hidden="true">*</i>';
const AKTE_WEG = '<p style="text-align:right"><button class="knopf leer" data-act="akteWeg">Akte löschen</button></p>';
const SCHRITT_SEITEN = ['person', 'insolvenz', 'glaeubiger', 'vermoegen', 'einkommen'];
const gefuehrt = (a) => !!(a && a.schritte && a.schritte.an);
const gefuellt = (v) => String(v ?? '').trim() !== '';
// Kurze Namen der Schritte, aus den Überschriften der Karten
const SCHRITT_NAME = {
  'Art des Insolvenzantrags': 'Art des Antrags', 'Beruf und Erwerbstätigkeit': 'Beruf', 'Ehegatte / Lebenspartner': 'Ehegatte', 'Gericht und Antrag': 'Gericht & Antrag',
  'Frühere Anträge auf Restschuldbefreiung': 'Frühere Anträge', Verfahrenskostenstundung: 'Stundung', 'Vertretungsberechtigte Person (stellt den Antrag)': 'Geschäftsführung',
  'Angaben zur Insolvenz': 'Insolvenz', 'Früherer Geschäftsbetrieb': 'Früherer Betrieb', '(Ehemaliger) Geschäftsbetrieb': 'Betrieb', 'Ergänzende betriebliche Angaben': 'Weitere Angaben',
  'Gründung und Kennzahlen': 'Gründung', 'Persönlich haftende Gesellschafter': 'Gesellschafter', 'Geschäftsbetrieb und Mitarbeiter': 'Betrieb & Mitarbeiter',
  'Regelmäßig wiederkehrende Verpflichtungen': 'Verpflichtungen', 'Bankkonten, Wertpapiere und Bargeld': 'Konten & Bargeld', 'Fahrzeuge, Hausrat, Wertgegenstände': 'Fahrzeuge & Hausrat',
  'Fahrzeuge, Maschinen, Ausstattung, Waren': 'Fahrzeuge & Waren', 'Versicherungen, Forderungen, Erbansprüche': 'Versicherungen', 'Außenstände (offene Rechnungen an Kunden)': 'Außenstände',
  'Grundstücke und Eigentumswohnungen': 'Grundstücke', 'Schenkungen und Veräußerungen': 'Schenkungen', 'Renten, Sozialleistungen und sonstige Einkünfte': 'Renten & Leistungen',
  'Unterhaltsberechtigte Angehörige': 'Unterhalt', 'Weitere regelmäßige Zahlungsverpflichtungen': 'Weitere Zahlungen',
};
// Kleine Karten kommen zum vorigen Schritt dazu; der Text ist der gemeinsame Name ('' = der Name bleibt)
const SCHRITT_DAZU = { 'Notizen zur Akte': '', Auftragsbestand: 'Außenstände & Aufträge', 'Beteiligungen, Aktien, Geschäftsanteile': 'Grundstücke & Anteile', 'Sonstiges Vermögen': 'Grundstücke & Sonstiges',
  'Betriebliches Vermögen als Summen': '', Abschluss: 'Schenkungen & Abschluss', 'Abzüge und Kosten der Arbeit': '', 'Besondere Belastungen': '' };
// Ohne diese Angaben ist der Antrag unvollständig: Statt „keine Angabe“ gibt es nur „später nachtragen“
const SCHRITT_PFLICHT = new Set(['einordnung.selbst', 'einordnung.arbeit', 'person.name', 'person.vorname', 'person.strasse', 'person.plz', 'person.ort', 'person.geburtsdatum', 'person.geschlecht', 'person.familienstand',
  'firma.name', 'firma.strasse', 'firma.plz', 'firma.ort', 'firma.hr', 'firma.hrGericht', 'firma.hrNr', 'firma.buchhaltungBis', 'gericht.ort', 'antrag.datum', 'antrag.vollmacht',
  'rsbFrueher.gestellt', 'rsbFrueher.gestelltAngaben', 'rsbFrueher.ergebnisAngaben', 'stundung.dritte', 'stundung.dritteBetrag', 'stundung.versicherung', 'stundung.versicherungText', 'stundung.unterhaltAnspruch',
  'stundung.unterhaltAnspruchText', 'insolvenz.grund', 'insolvenz.ursachen', 'insolvenz.arbeitsverbindlichkeiten', 'vermoegen.benoetigtGrund', 'vermoegen.schenkungJN', 'vermoegen.veraeusserungJN', 'wohnen.art', 'wohnen.kalt']);
const SCHRITT_HAKEN = new Set(['vermoegen.vollstaendig', 'einkommen.vollstaendig', 'betrieb.vollstaendig', 'ehegatte.vollstaendig']);
// Diese Felder haben nur Sinn, wenn das andere ausgefüllt ist
const SCHRITT_NUR_MIT = {
  'person.selbstVon': 'person.selbstAls', 'person.selbstBis': 'person.selbstAls', 'ehegatte.verpflGrund': 'ehegatte.verpflichtungen', 'ehegatte.schuldgrund': 'ehegatte.schulden',
  'ehegatte.versicherungBetrag': 'ehegatte.versicherungText', 'ehegatte.fahrtBetrag': 'ehegatte.fahrtText', 'ehegatte.werbungBetrag': 'ehegatte.werbungText',
  'einkommen.arbeit.versicherungBetrag': 'einkommen.arbeit.versicherungText', 'einkommen.arbeit.fahrtBetrag': 'einkommen.arbeit.fahrtText', 'einkommen.arbeit.werbungBetrag': 'einkommen.arbeit.werbungText',
  'insolvenz.anwaltAnschrift': 'insolvenz.anwaltName', 'betrieb.stbAnschrift': 'betrieb.stbName', 'betrieb.stbTelefon': 'betrieb.stbName', 'betrieb.mitnutzerTelefon': 'betrieb.mitnutzer',
};
// Nach den übrigen Angaben in der Akte hier nicht gefragt
const SCHRITT_ENTFAELLT = {
  'person.familienstandSeit': (a) => ['', 'ledig'].includes(a.person.familienstand || ''),
  'person.selbstAls': (a) => a.einordnung.selbst === 'nie',
  'person.selbstBis': (a) => a.einordnung.selbst === 'jetzt',
  'person.taetigAls': (a) => !istVerbraucher(a) && !!a.person.erwerbslos,
  'ehegatte.trennung': (a) => a.person.familienstand !== 'getrennt',
  'ehegatte.eheSchuldenNr': (a) => a.ehegatte.eheSchulden !== 'teilweise',
  'ehegatte.umstaende': (a) => !['ganz', 'teilweise'].includes(a.ehegatte.eheSchulden),
  'ehegatte.steuern': (a) => !(a.ehegatte.einnahmen || []).length,
  'ehegatte.sozial': (a) => !(a.ehegatte.einnahmen || []).length,
  'insolvenz.bereich': (a) => gefuellt(a.betrieb.zweig) || (!istKapital(a) && gefuellt(a.person.selbstAls)),
  'insolvenz.anwaltName': (a) => !istKapital(a) && !a.insolvenz.anwalt,
  'insolvenz.arbeitsverbindlichkeiten': (a) => !!Z.arbeitsverbindlich(a),
  'firma.eingestelltSeit': (a) => !istKapital(a) && gefuellt(a.person.selbstBis),
  'betrieb.keineMitarbeiterSeit': (a) => !!(Z.zahl(a.betrieb.mitarbeiter) || Z.zahl(a.betrieb.azubis)),
  'einkommen.lebensunterhalt': (a) => !!(Z.zahl(a.einkommen.arbeit.netto) || Z.zahl(a.einkommen.arbeit.brutto) || (a.einkommen.leistungen || []).some((q) => Z.zahl(q.betrag))),
};
function schrittUnnoetig(a, pfad, o) {
  if (/leer =|sonst leer lassen|soweit bekannt/.test(o.ph || '') || /^person\.ausweis\.|^vermoegen\.betrieb\.|^firma\.gesellschafter\.|^unterhalt\.\d+\.anschrift$/.test(pfad)
    || ['notiz', 'firma.beginn'].includes(pfad) || (pfad === 'insolvenz.ursachen' && (istVerbraucher(a) || istKapital(a)))) return 'freiwillig';
  if ((SCHRITT_NUR_MIT[pfad] && !gefuellt(hole(a, SCHRITT_NUR_MIT[pfad]))) || (SCHRITT_ENTFAELLT[pfad] && SCHRITT_ENTFAELLT[pfad](a))) return 'nicht nötig';
  if (/^einkommen\.arbeit\./.test(pfad) && a.person.erwerbslos) return 'nicht nötig';
  if (/^wohnen\.(kalt|heizung|neben|selbst|mitbewohner)$/.test(pfad) && a.wohnen.art === 'frei') return 'nicht nötig';
  const eh = /^ehegatte\.einnahmen\.(\d+)\.stelle$/.exec(pfad);
  return eh && a.ehegatte.einnahmen[+eh[1]].art !== 'sonstige' ? 'nicht nötig' : '';
}
// Stand eines Feldes: voll, leer (keine Angabe), spaeter, frei (muss nicht), offen; '' = nichts zu prüfen (Haken, Auswahl mit Vorgabe)
function schrittFeld(label, pfad, o) {
  const a = K.wurzel, haken = o.typ === 'check', f = { pfad, label, z: '', pflicht: false }, m = /^(.+)\.(\d+)\.\w+$/.exec(pfad);
  if (m && SAM.namen[m[1]]) { f.zeile = `${m[1]}.${m[2]}`; f.wo = `${SAM.namen[m[1]].split(' ')[0]} ${+m[2] + 1}`; }
  if (haken ? SCHRITT_HAKEN.has(pfad) : !(o.typ === 'select' && o.ohneLeer)) {
    const v = hole(a, pfad), voll = haken ? !!v : gefuellt(v);
    f.frei = voll || haken ? '' : schrittUnnoetig(a, pfad, o);
    f.pflicht = haken || (SCHRITT_PFLICHT.has(pfad) && !f.frei);
    f.z = voll ? 'voll' : (f.frei ? 'frei' : (!a.schritte.leer[pfad] ? 'offen' : (f.pflicht ? 'spaeter' : 'leer')));
  }
  SAM.teile.push(f);
  return { kl: ' sf' + (f.z ? ' s-' + f.z : ''), knopf: schrittHaken(f), pflicht: f.pflicht };
}
const kaKnopf = (pfad, an, text, wozu) => `<button type="button" class="ka" data-act="keineAngabe" data-pfad="${pfad}" aria-pressed="${!!an}" aria-label="${esc(wozu)}: ${text}">${text}</button>`;
function schrittHaken(f) {
  if (['offen', 'leer', 'spaeter'].includes(f.z)) return kaKnopf(f.pfad, f.z !== 'offen', f.pflicht ? 'später nachtragen' : 'keine Angabe', (f.wo ? f.wo + ', ' : '') + f.label);
  return `<small class="ka">${f.z === 'frei' ? f.frei : ''}</small>`;
}
// Listen, bei denen die Seite schon eine eigene Frage nach „keine“ hat
function schrittStatt(a, pfad) {
  if (pfad === 'firma.gesellschafter') return { ok: true };
  if (pfad === 'unterhalt') return { ok: a.unterhaltKeine, text: 'Angehörige oder „Keine unterhaltsberechtigten Personen“' };
  if (!istVerbraucher(a)) return null;
  if (pfad === 'verpflichtungen') return { ok: a.verpflichtungenKeine, text: 'Zahlungen oder „Keine weiteren …“' };
  if (pfad === 'vermoegen.schenkungen') return { ok: a.vermoegen.schenkungJN !== 'ja', text: 'Schenkung eintragen' };
  if (pfad === 'vermoegen.veraeusserungen') return { ok: a.vermoegen.veraeusserungJN !== 'ja', text: 'Veräußerung eintragen' };
  return null;
}
function schrittListe(pfad, name) {
  if (!SAM) return '';
  const a = K.wurzel, voll = (hole(a, pfad) || []).length > 0, statt = schrittStatt(a, pfad), an = !!a.schritte.leer[pfad];
  SAM.namen[pfad] = name;
  SAM.teile.push({ liste: true, pfad, label: name, z: voll ? 'voll' : ((statt ? statt.ok : an) ? 'leer' : 'offen'), text: statt ? statt.text : `${name === 'Eintrag' ? 'Sonstiges Vermögen' : name} oder „nichts vorhanden“` });
  return `<span class="ka-l" data-sl="${pfad}">${voll || statt ? '' : kaKnopf(pfad, an, 'nichts vorhanden', name)}</span>`;
}
// Jede Karte bekommt unsichtbare Marken, damit sich die fertige Seite in ihre Schritte teilen lässt
function schrittKarte(titel, html) {
  if (!SAM) return html;
  SAM.karten.push({ titel, teile: SAM.teile });
  SAM.teile = [];
  return `<!--S${SAM.karten.length - 1}-->${html}<!--/S-->`;
}
// Karten, die für diese Akte keine Rolle spielen
function schrittWeg(a, titel) {
  const b = a.betrieb;
  if (titel === 'Früherer Geschäftsbetrieb') return a.einordnung.selbst !== 'frueher' && !['name', 'anschrift', 'zweig', 'besteht', 'sv', 'lohn'].some((k) => gefuellt(b[k]));
  if (titel === 'Steuerberater') return !a.insolvenz.steuerberater && !['stbName', 'stbAnschrift', 'stbTelefon'].some((k) => gefuellt(b[k]));
  return false;
}
const schrittKuerzel = (t) => t.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Was in einem Schritt noch fehlt, in der Reihenfolge der Seite. Eine Zeile ohne jede Angabe zählt nicht als Eintrag.
function schrittStand(s) {
  const zeilen = new Map();
  s.teile.forEach((f) => { if (f.zeile && f.z) zeilen.set(f.zeile, (zeilen.get(f.zeile) || false) || f.z === 'voll'); });
  const gemeldet = new Set();
  s.offen = []; s.spaeter = [];
  for (const f of s.teile) {
    f.zeileLeer = !!f.zeile && zeilen.get(f.zeile) === false;
    if (f.zeileLeer) {
      if (f.z && !gemeldet.has(f.zeile)) { gemeldet.add(f.zeile); s.offen.push({ pfad: f.pfad, text: `${f.wo}: ausfüllen oder entfernen` }); }
    } else if (f.z === 'offen') s.offen.push(f.liste ? { pfad: f.pfad, liste: true, text: f.text } : { pfad: f.pfad, text: (f.wo ? f.wo + ': ' : '') + f.label });
    else if (f.z === 'spaeter') s.spaeter.push(f.label);
  }
  return s;
}
// Gläubiger: Diese Angaben braucht das Verzeichnis, alles Weitere ist freiwillig
const SCHRITT_GL = { Name: ['name'], Anschrift: ['strasse', 'plz', 'ort'], 'E-Mail': ['email'], Forderungsgrund: ['grund'], Hauptforderung: ['haupt'] };
const schrittGlPflicht = (pfad) => /^glaeubiger\.\d+\.(name|strasse|plz|ort|email|grund|haupt)$/.test(pfad) && gefuehrt(K.wurzel) && (istVerbraucher(K.wurzel) || !pfad.endsWith('.email'));
function schrittGlaeubiger(a) {
  const offen = [];
  if (!a.glaeubiger.length && !a.eingang.length) offen.push({ text: 'Mindestens einen Gläubiger eintragen', neu: true });
  if (a.eingang.length) offen.push({ text: a.eingang.length === 1 ? 'Ein gelesenes Schreiben prüfen' : `${a.eingang.length} gelesene Schreiben prüfen`, pruef: true });
  a.glaeubiger.forEach((g, i) => {
    const m = [...(gefuellt(g.name) ? [] : ['Name']), ...glFehlt(a, g), ...(gefuellt(g.grund) ? [] : ['Forderungsgrund']), ...(Z.zahl(g.haupt) ? [] : ['Hauptforderung'])];
    if (m.length) offen.push({ text: `${gefuellt(g.name) ? g.name : 'Gläubiger ' + (i + 1)}: ${m.join(', ')}`, gl: i, fehlt: m[0] });
  });
  const spaeter = !!a.schritte.leer.glaeubiger;
  return { tab: 'glaeubiger', slug: '', key: 'glaeubiger', name: 'Gläubiger', titel: ['Gläubiger'], teile: [], html: '', offen: spaeter ? [] : offen, spaeter: spaeter ? offen.map((o) => o.text) : [] };
}
// Alle Schritte dieser Akte; .bis = der erste, in dem noch etwas offen ist (so weit darf geblättert werden)
const SCHRITTE = new Map();
function schritteVon(a) {
  if (!SCHRITTE.has(a.id)) {          // wie WERTE: nur bis zum Ende des Durchgangs gemerkt
    if (!SCHRITTE.size) Promise.resolve().then(() => SCHRITTE.clear());
    SCHRITTE.set(a.id, schritteNeu(a));
  }
  return SCHRITTE.get(a.id);
}
function schritteNeu(a) {
  const alle = [], vorher = K;
  K = { wurzel: a, speichern() {} };
  try {
    for (const tab of SCHRITT_SEITEN) {
      if (tab === 'glaeubiger') { alle.push(schrittGlaeubiger(a)); continue; }
      if (tab === 'einkommen' && istKapital(a)) continue;
      SAM = { teile: [], karten: [], namen: {} };
      const html = { person: tabPerson, insolvenz: tabInsolvenz, vermoegen: tabVermoegen, einkommen: tabEinkommen }[tab](a), re = /<!--S(\d+)-->([\s\S]*?)<!--\/S-->/g, neu = [];
      for (let m, ende = 0; (m = re.exec(html)); ende = re.lastIndex) {
        const k = SAM.karten[+m[1]], teil = html.slice(ende, m.index) + m[2], vor = neu[neu.length - 1];
        if (schrittWeg(a, k.titel)) continue;
        if (vor && k.titel in SCHRITT_DAZU) {
          vor.html += teil; vor.teile = vor.teile.concat(k.teile); vor.titel.push(k.titel);
          if (SCHRITT_DAZU[k.titel]) vor.name = SCHRITT_DAZU[k.titel];
        } else {
          const name = SCHRITT_NAME[k.titel] || k.titel, slug = schrittKuerzel(name);
          neu.push({ tab, slug, key: `${tab}/${slug}`, name, titel: [k.titel], teile: k.teile, html: teil });
        }
      }
      alle.push(...neu.map(schrittStand));
    }
  } finally { SAM = null; K = vorher; }
  const n = alle.findIndex((s) => s.offen.length);
  alle.bis = n < 0 ? alle.length : n;
  return alle;
}
const schrittPfad = (a, s) => `#/akte/${a.id}/${s.tab}${s.slug ? '/' + s.slug : ''}`;
// Stand eines Reiters. Unterlagen und Mandantenpost bleiben immer offen: Von dort kommen die Angaben.
function tabMarke(alle, tab) {
  const nr = alle.map((s, i) => (s.tab === tab ? i : -1)).filter((i) => i >= 0);
  if (nr.length) return nr[nr.length - 1] < alle.bis ? 'fertig' : (nr[0] > alle.bis ? 'zu' : '');
  if (tab === 'anschreiben') return alle.findIndex((s) => s.tab === 'glaeubiger') < alle.bis ? '' : 'zu';
  return ['plan', 'formulare'].includes(tab) && alle.bis < alle.length ? 'zu' : '';
}
// Haken bei Feldern und Listen, die inzwischen ausgefüllt sind, fallen weg
function schrittPutzen(a, alle) {
  const weg = alle.flatMap((s) => s.teile).filter((f) => f.z === 'voll' && a.schritte.leer[f.pfad]);
  weg.forEach((f) => { delete a.schritte.leer[f.pfad]; });
  return weg.length > 0;
}
const schrittHinweisWeg = () => { if (SCHRITT.hinweis) SCHRITT.hinweis.remove(); SCHRITT.hinweis = null; };
function schrittSperre(a, alle) {
  const s = alle[alle.bis];
  schrittHinweisWeg();
  SCHRITT.hinweis = toast(`Bitte zuerst den Schritt „${s.name}“ fertig machen.`, false, { text: 'Dorthin', aktion: () => { location.hash = schrittPfad(a, s); } });
}
// Welcher Schritt gehört zur Adresse? Gesperrte Schritte leiten zum ersten offenen um - aber nur beim Öffnen: Wer einen
// früheren Schritt wieder aufmacht, bleibt dort stehen, wo er ist.
function schrittWahl(a, tab, stelle) {
  let alle = schritteVon(a), i = -1;
  if (schrittPutzen(a, alle)) { K.speichern(); SCHRITTE.clear(); alle = schritteVon(a); }
  const neu = SCHRITT.hash !== location.hash, hier = alle.map((s, n) => n).filter((n) => alle[n].tab === tab);
  if (neu) schrittHinweisWeg();
  if (stelle === 'weiter') { i = alle.bis; if (!alle[i]) { i = -1; tab = 'formulare'; } }
  else if (hier.length) {
    i = hier.find((n) => alle[n].slug === (stelle || '')) ?? hier.find((n) => alle[n].offen.length) ?? hier.find((n) => alle[n].spaeter.length) ?? hier[0];
    if (neu && i > alle.bis) { schrittSperre(a, alle); i = alle.bis; }
  } else if (neu && tabMarke(alle, tab) === 'zu') { schrittSperre(a, alle); i = alle.bis; }
  if (i >= 0) tab = alle[i].tab;
  const ziel = i >= 0 ? schrittPfad(a, alle[i]) : `#/akte/${a.id}/${tab}`;
  if (location.hash !== ziel) history.replaceState(null, '', ziel);
  if (neu) { SCHRITT.rot = ''; SCHRITT.rest = null; }
  SCHRITT.hash = location.hash;
  return { alle, i, tab };
}
function schrittKopf(a, alle, i) {
  const s = alle[i] || { tab: 'formulare' }, bahn = [...new Set(alle.map((x) => x.tab)), 'formulare'];
  const punkt = (tab, n) => {
    const z = tabMarke(alle, tab), jetzt = tab === s.tab;
    return `<li class="${jetzt ? 'jetzt ' : ''}${z}"><a href="#/akte/${a.id}/${tab}" data-act="schrittZu"${jetzt ? ' aria-current="step"' : ''}><i>${z === 'fertig' ? '✓' : n + 1}</i><span>${esc(Z.label(TABS, tab))}</span></a></li>`;
  };
  const teil = (x, n) => {
    if (alle[i] ? x.tab !== s.tab : !x.spaeter.length) return '';
    const z = n > alle.bis ? 'zu' : (x.offen.length ? '' : (x.spaeter.length ? 'spaeter' : 'fertig'));
    return `<li class="${n === i ? 'jetzt ' : ''}${z}"><a href="${schrittPfad(a, x)}" data-act="schrittZu"${x.spaeter.length ? ` title="Noch nachzutragen: ${esc(x.spaeter.join(', '))}"` : ''}${n === i ? ' aria-current="step"' : ''}>${z === 'fertig' ? '✓ ' : ''}${esc(x.name)}</a></li>`;
  };
  return `<div class="sch-kopf" id="schrittKopf"><ol class="sch-bahn">${bahn.map(punkt).join('')}</ol>
    <div class="sch-zeile"><b class="sch-zahl${alle[i] ? '' : ' ok'}">${alle[i] ? `Schritt ${i + 1} von ${alle.length}` : `✓ Alle ${alle.length} Schritte sind fertig${alle.some((x) => x.spaeter.length) ? ' – noch nachzutragen:' : ''}`}</b><ol class="sch-teile">${alle.map(teil).join('')}</ol>
      <button type="button" class="sch-alles" data-act="schritteAus">Alles auf einmal anzeigen</button></div></div>`;
}
const schrittKannLeer = (f) => f.z === 'offen' && !f.pflicht && !f.liste && !f.zeileLeer;
function schrittFuss(a, alle, i) {
  const s = alle[i], n = s.offen.length, naechster = alle[i + 1], leere = s.teile.filter(schrittKannLeer).length;
  const lang = n > 2 ? 46 : (n > 1 ? 64 : 110), kurz = (t) => (t.length > lang ? t.slice(0, lang - 2).trim() + ' …' : t);
  const offen = s.offen.slice(0, 3).map((o, k) => `<button type="button" class="sch-off" data-act="schrittHin" data-n="${k}" title="${esc(o.text)}">${esc(kurz(o.text))}</button>`).join('<span aria-hidden="true"> · </span>');
  const text = n ? `<b>Noch offen:</b> ${offen}${n > 3 ? ` <span>und ${n - 3} weitere</span>` : ''}`
    : `<b class="ok">✓ ${s.spaeter.length ? 'Weiter möglich' : 'Dieser Schritt ist fertig'}</b>${s.spaeter.length ? ` <span>${s.spaeter.length === 1 ? 'Eine Angabe wird' : s.spaeter.length + ' Angaben werden'} später nachgetragen</span>` : ''}`;
  const alleLeer = s.tab === 'glaeubiger' ? (n || a.schritte.leer.glaeubiger ? kaKnopf('glaeubiger', a.schritte.leer.glaeubiger, 'Fehlendes später nachtragen', 'Gläubiger') : '')
    : (leere > 1 ? `<button type="button" class="knopf klein" data-act="restLeer" title="Alle noch leeren Felder dieses Schritts mit „keine Angabe“ abhaken">Leere Felder: keine Angabe</button>`
      : (SCHRITT.rest && SCHRITT.rest.key === s.key && SCHRITT.rest.pfade.some((p) => a.schritte.leer[p]) ? '<button type="button" class="knopf klein" data-act="restZurueck">Haken zurücknehmen</button>' : ''));
  return `<div class="sch-fuss" id="schrittFuss"><div class="sch-text">${text}</div><div class="sch-rest">${alleLeer}</div><div class="sch-knoepfe">${i ? `<a class="knopf" href="${schrittPfad(a, alle[i - 1])}">‹ Zurück</a>` : ''}
      <button type="button" class="knopf ${n ? 'warten' : 'haupt'}" data-act="schrittWeiter"><span>${naechster ? `Weiter: ${esc(naechster.name)}` : 'Fertig: zu den Formularen'} ›</span></button></div></div>`;
}
function schrittSeite(a, { alle, i }) {
  const s = alle[i];
  const kopf = SCHRITT.schrittKopf = schrittKopf(a, alle, i), fuss = SCHRITT.schrittFuss = schrittFuss(a, alle, i);
  return `${kopf}<div class="sch-inhalt${SCHRITT.rot === s.key ? ' sch-rot' : ''}" id="schrittInhalt" data-schritt="${s.key}">${s.tab === 'glaeubiger' ? tabGlaeubiger(a) : s.html}</div>${i ? '' : AKTE_WEG}${fuss}`;
}
// Schmaler Hinweis auf den übrigen Seiten der Akte
function schrittLeiste(a, { alle, tab }) {
  if (alle[alle.bis]) return `<div class="sch-leiste"><span>Eingabe Schritt für Schritt: <b>Schritt ${alle.bis + 1} von ${alle.length} – ${esc(alle[alle.bis].name)}</b></span><a class="knopf klein haupt" href="#/akte/${a.id}/weiter">Weiter ausfüllen</a></div>`;
  return tab === 'formulare' ? schrittKopf(a, alle, -1) : '';
}
const schrittAngebot = (tab) => (SCHRITT_SEITEN.includes(tab) ? `<div class="sch-leiste"><span><b>Schritt für Schritt ausfüllen:</b> immer nur ein Abschnitt, weiter geht es erst, wenn alles ausgefüllt oder mit „keine Angabe“ abgehakt ist.</span><button type="button" class="knopf klein haupt" data-act="schritteAn">Schritt für Schritt</button></div>` : '');
// Nach jeder Eingabe: Haken, Kopf, Fuß und Navigation an Ort und Stelle auffrischen, ohne die Seite neu zu zeichnen
function schrittFrisch() {
  const a = K.wurzel, kasten = gefuehrt(a) && document.getElementById('schrittInhalt');
  if (!kasten) return;
  SCHRITTE.clear();
  let alle = schritteVon(a);
  if (schrittPutzen(a, alle)) { K.speichern(); SCHRITTE.clear(); alle = schritteVon(a); }
  const i = schrittHier(alle), s = alle[i];
  if (!s) return;
  if (i < alle.bis) schrittHinweisWeg();
  for (const f of s.teile) {
    if (f.liste) {
      const kn = kasten.querySelector(`[data-sl="${f.pfad}"] .ka`);
      if (kn) kn.setAttribute('aria-pressed', String(f.z === 'leer'));
      continue;
    }
    const l = f.z && [...kasten.querySelectorAll(`[data-p="${f.pfad}"]`)].map((el) => el.closest('.sf'))[0];
    if (!l || l.classList.contains('s-' + f.z)) continue;
    l.className = l.className.replace(/ s-\w+/, '') + ' s-' + f.z;
    const alt = l.querySelector('.ka'), text = f.pflicht ? 'später nachtragen' : 'keine Angabe';
    if (alt.tagName === 'BUTTON' && ['offen', 'leer', 'spaeter'].includes(f.z) && alt.textContent === text) alt.setAttribute('aria-pressed', String(f.z !== 'offen'));
    else alt.outerHTML = schrittHaken(f);
  }
  for (const [id, neu] of [['schrittKopf', schrittKopf(a, alle, i)], ['schrittFuss', schrittFuss(a, alle, i)]]) {
    if (SCHRITT[id] === neu) continue;
    SCHRITT[id] = neu;
    const v = document.createElement('template');
    v.innerHTML = neu;
    angleichen(document.getElementById(id), v.content.firstElementChild);
  }
  app.querySelectorAll('.nav a[data-tab]').forEach((l) => { const z = tabMarke(alle, l.dataset.tab); ['zu', 'fertig'].forEach((k) => l.classList.toggle(k, z === k)); });
}
// Gleicht ein Element an, statt es auszutauschen: Ein gerade begonnener Klick, der Tastaturfokus und die Rollstellung bleiben erhalten
function angleichen(el, neu) {
  for (const { name } of [...el.attributes]) if (!neu.hasAttribute(name)) el.removeAttribute(name);
  for (const { name, value } of [...neu.attributes]) if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  const alt = [...el.childNodes], soll = [...neu.childNodes];
  soll.forEach((n, i) => {
    const o = alt[i];
    if (!o) el.appendChild(n);
    else if (o.nodeName !== n.nodeName) o.replaceWith(n);
    else if (n.nodeType === 1) angleichen(o, n);
    else if (o.data !== n.data) o.data = n.data;
  });
  alt.slice(soll.length).forEach((n) => n.remove());
}
const schrittHier = (alle) => { const el = document.getElementById('schrittInhalt'); return el ? alle.findIndex((s) => s.key === el.dataset.schritt) : -1; };
// Zum offenen Feld springen
function schrittHin(o) {
  let el = o.gl !== undefined ? app.querySelector(`details.gl[data-i="${o.gl}"]`) : app.querySelector(o.pruef ? '#pruef' : (o.neu ? '[data-act="glNeu"]' : (o.liste ? `#schrittInhalt [data-act="neu"][data-pfad="${o.pfad}"]` : (o.pfad === 'verfahren' ? '#schrittInhalt .verf' : `#schrittInhalt [data-p="${o.pfad}"]`))));
  if (!el) return;
  if (o.gl !== undefined) {
    el.open = true;
    const f = (SCHRITT_GL[o.fehlt] || []).map((k) => app.querySelector(`[data-p="glaeubiger.${o.gl}.${k}"]`)).filter(Boolean);
    el = f.find((x) => !x.value.trim()) || f[0] || el.querySelector('[data-vt][data-teil="strasse"]') || el;
  }
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  if (el.matches('input, select, textarea, button')) el.focus({ preventScroll: true });
}
// Nach „Weiter“ steht der Zeiger im ersten offenen Feld – nicht auf Handy und iPad, dort ginge sonst die Bildschirmtastatur auf
function schrittFokus() {
  SCHRITT.fokus = false;
  if (!window.matchMedia('(hover: hover)').matches) return;
  const el = document.querySelector('#schrittInhalt .s-offen > input, #schrittInhalt .s-offen > select, #schrittInhalt .s-offen > textarea'), r = el && el.getBoundingClientRect();
  if (r && r.bottom + window.scrollY < window.innerHeight - 90) el.focus({ preventScroll: true });
}
function schrittSichtbar() {
  const li = document.querySelector('.sch-teile .jetzt');
  if (li) li.parentElement.scrollLeft = li.offsetLeft - li.parentElement.offsetLeft - 60;
  if (SCHRITT.fokus) schrittFokus();
}
// Wird eine Zeile entfernt, rücken die Haken der folgenden Zeilen auf
function schrittZeileWeg(a, pfad, i) {
  const leer = a && a.schritte && a.schritte.leer;
  if (!leer) return;
  const alt = Object.keys(leer).filter((k) => k.startsWith(pfad + '.')).map((k) => [k.slice(pfad.length + 1).split('.'), leer[k], k]);
  alt.forEach(([, , k]) => { delete leer[k]; });
  alt.forEach(([[n, ...rest], w]) => { if (+n !== i) leer[[pfad, +n > i ? n - 1 : n, ...rest].join('.')] = w; });
}

function ansichtAkte(a, tab, stelle) {
  K = { wurzel: a, speichern: () => speichereAkte(a) };
  if (jobcenterAnschriften(a)) K.speichern();
  if (verfahrenAbgleich(a)) K.speichern();
  const sch = gefuehrt(a) ? schrittWahl(a, tab, stelle) : null;
  if (sch) tab = sch.tab;
  const inhalt = sch && sch.i >= 0 ? schrittSeite(a, sch) : (sch ? schrittLeiste(a, sch) : schrittAngebot(tab)) + { person: tabPerson, insolvenz: tabInsolvenz, glaeubiger: tabGlaeubiger, unterlagen: tabUnterlagen, anschreiben: tabAnschreiben, mandant: tabMandant, plan: tabPlan, vermoegen: tabVermoegen, einkommen: tabEinkommen, formulare: tabFormulare }[tab](a);
  rahmen(aktenKopf(a, tab) + inhalt + (tab === 'person' && !sch ? AKTE_WEG : ''), a, tab);
  ausgaben();
  if (sch) schrittSichtbar();
  if (tab === 'unterlagen') ulGesehen(a);
  if (tab === 'unterlagen' || tab === 'einkommen') dokVonSelbst(a);
  if (tab === 'person' && gerichtFuer(a) && (!a.gericht.amtlich || a.gericht.amtlich.fuer !== gerichtFuer(a))) gerichtSuchen(a);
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
  a.glaeubiger.forEach((g, i) => { o[`gl.${i}.name`] = g.name || 'Neuer Gläubiger'; o[`gl.${i}.grund`] = g.grund || ''; o[`gl.${i}.fehlt`] = glFehltText(a, g); o[`gl.${i}.verj`] = verjText(g); o[`gl.${i}.summe`] = (Z.eur(Z.glSumme(g)) || '0,00') + ' €'; });
  if (app.querySelector('[data-out^="eg."]')) { const v = Z.anlage2A(a, einigungAntrag(a), planRechnung(a)).vorschlag; ['gruende', 'abweichungText', 'aussichtText'].forEach((k) => { o['eg.' + k] = v[k]; }); }
  app.querySelectorAll('[data-out]').forEach((el) => { if (el.dataset.out in o) { el.textContent = o[el.dataset.out]; const p = el.closest('.vorschlag'); if (p) p.hidden = !el.textContent; } });
  schrittFrisch();
}

// ---------------------------------------------------------------- Formularansicht
function ansichtFormular(a, fid, nr) {
  K = { wurzel: a, speichern: () => speichereAkte(a) };
  if (jobcenterAnschriften(a)) K.speichern();
  const fm = S.formulare.find((f) => f.id === fid);
  if (!fm || fm.fehlt) { location.hash = `#/akte/${a.id}/formulare`; return; }
  nr = Math.min(Math.max(1, nr || 1), fm.seiten.length);
  const seite = fm.seiten[nr - 1];
  if (!FA.gewaehlt) {          // auf Tablets die ganze Seitenbreite zeigen, solange niemand selbst vergroessert hat
    const inhalt = document.querySelector('main.inhalt');
    const platz = (inhalt ? inhalt.clientWidth : innerWidth - (innerWidth >= 800 ? 270 : 0)) - 76;
    FA.zoom = platz > 200 ? Math.min(1.5, Math.max(0.8, Math.floor(platz / seite.w * 20) / 20)) : 1.5;
  }
  const s = FA.zoom;
  const W = werte(a, fid);
  FA.fid = fid; FA.auto = W.auto; FA.nr = nr;
  const gefuellt = new Set(fm.felder.filter((f) => steht(W.alle[f.n])).map((f) => f.p));
  const namen = Z.SEITEN[fid] || [], weg = new Set(a.antrag.leereBlaetter ? [] : W.ohne), hier = fm.felder.filter((f) => f.p === nr);
  const zeilenAnfang = (t) => (String(t).startsWith('\n') ? '\n' : '') + String(t);          // den ersten Zeilenumbruch in einem Textfeld lässt der Browser sonst weg
  const mehrHier = W.mehr.find((m) => hier.some((f) => f.n === m.anker));
  const hinweis = weg.has(nr) ? '<div class="infobox">Dieses Blatt ist leer und wird nicht mitgedruckt. Sobald hier etwas steht, gehört es zum Antrag.</div>'
    : (mehrHier ? `<div class="infobox">Im PDF ${mehrHier.seiten.length === 1 ? 'folgt dieses Blatt noch einmal' : `folgt dieses Blatt noch ${mehrHier.seiten.length}-mal`} mit den weiteren Gläubigern der Akte.</div>` : '');
  const felder = hier.map((f) => {
    const [x0, y0, x1, y1] = f.r;
    const st = `left:${(x0 * s).toFixed(1)}px;top:${(y0 * s).toFixed(1)}px;width:${((x1 - x0) * s).toFixed(1)}px;height:${((y1 - y0) * s).toFixed(1)}px;`;
    const v = W.alle[f.n];
    const kl = (f.n in W.man) ? 'man' : (v !== undefined && v !== '' && v !== false ? 'auto' : '');
    const titel = esc((f.l || 'Feld ' + f.n) + (typeof v === 'string' && W.kurz[f.n] !== v ? ' – zu lang für das Feld, steht im PDF vollständig auf dem Zusatzblatt' : ''));
    const nm = esc(f.n);
    if (f.t === 'C') return `<label class="fc ${kl}" style="${st}" title="${titel}"><input type="checkbox" data-f="${nm}" aria-label="${titel}" ${v ? 'checked' : ''}><span style="font-size:${((y1 - y0) * s * 0.9).toFixed(1)}px">✕</span></label>`;
    const fs = (Math.min(f.fs || 10, Math.max(5, y1 - y0 - 2)) * s).toFixed(1);
    if (f.t === 'S') return `<select class="ff ${kl}" data-f="${nm}" style="${st}font-size:${fs}px;padding:0" title="${titel}">${f.opt.map((o) => `<option ${String(v ?? f.v) === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
    if (f.ml) return `<textarea class="ff ${kl}" data-f="${nm}" style="${st}font-size:${fs}px" title="${titel}" aria-label="${titel}">${esc(zeilenAnfang(v ?? ''))}</textarea>`;
    return `<input class="ff ${kl}" type="text" data-f="${nm}" style="${st}font-size:${fs}px" title="${titel}" aria-label="${titel}" value="${esc(v ?? '')}">`;
  }).join('');
  const basis = `#/akte/${a.id}/formular/${fid}/`;
  rahmen(`<div class="kopf" style="margin-bottom:6px"><div><h1>${esc(fm.titel)}</h1><div class="unter">${esc(aktenName(a))} · Seite ${nr} von ${fm.seiten.length}${namen[nr - 1] ? ' · ' + esc(namen[nr - 1]) : ''}</div></div></div>
    <div class="fa-leiste">
      <a class="knopf" href="#/akte/${a.id}/formulare">← Formulare</a>
      <a class="knopf ${nr <= 1 ? 'aus' : ''}" href="${basis}${Math.max(1, nr - 1)}" aria-label="Vorige Seite">‹</a>
      <select id="seitenwahl" aria-label="Seite wählen">${fm.seiten.map((p, i) => `<option value="${i + 1}" ${i + 1 === nr ? 'selected' : ''}>${gefuellt.has(i + 1) ? '●' : '○'} ${i + 1} · ${esc(namen[i] || 'Seite ' + (i + 1))}${weg.has(i + 1) ? ' – leer, wird nicht gedruckt' : ''}</option>`).join('')}</select>
      <a class="knopf" href="${basis}${Math.min(fm.seiten.length, nr + 1)}" aria-label="Nächste Seite">›</a>
      <button class="knopf" data-act="zoom" data-d="-0.25" aria-label="Verkleinern">−</button><button class="knopf" data-act="zoom" data-d="0.25" aria-label="Vergrößern">＋</button>
      <span class="legende"><span><i style="background:var(--auto)"></i>aus der Akte</span><span><i style="background:var(--manuell)"></i>von Hand</span></span>
      <span style="flex:1"></span>
      <button class="knopf" data-act="zurueck" title="Handeinträge dieser Seite verwerfen, Werte aus der Akte wiederherstellen">Seite zurücksetzen</button>
      <button class="knopf" data-act="druck" data-fid="${fid}">${DRUCK_BILD}Drucken</button>
      <button class="knopf haupt" data-act="pdf" data-fid="${fid}">PDF herunterladen</button>
    </div>
    ${hinweis}<div class="fa-buehne"><div class="fa-seite" style="width:${(seite.w * s).toFixed(0)}px;height:${(seite.h * s).toFixed(0)}px">
      <img data-api="/api/formulare/${fid}/seite/${nr}" alt="Formularseite ${nr}" draggable="false">${felder}</div></div>`, a, 'formulare');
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
// ---------------------------------------------------------------- Drucken
// Am PC öffnet sich gleich der Druckdialog. Tablets und Handys (iPad) können ein PDF nicht aus der Seite heraus drucken;
// dort führt der Weg über das Teilen-Menü des Geräts, in dem „Drucken“ steht.
const istMobil = () => /iPad|iPhone|iPod|Android/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const DRUCK = { rahmen: null, datei: null, url: '' };
function druckSchliessen() {
  const h = document.getElementById('druckFenster');
  if (h) h.remove();
}
function druckFenster(datei, grund) {
  druckSchliessen();
  if (DRUCK.url) URL.revokeObjectURL(DRUCK.url);
  DRUCK.datei = datei; DRUCK.url = URL.createObjectURL(datei);
  const teilen = !!(navigator.canShare && navigator.canShare({ files: [datei] }));
  const h = document.createElement('div');
  h.id = 'druckFenster'; h.className = 'fenster-huelle';
  h.innerHTML = `<div class="fenster druck-fenster" role="dialog" aria-modal="true" aria-labelledby="druckTitel">
    <h2 id="druckTitel">Bereit zum Drucken<span class="hinweis">${esc(datei.name)}</span></h2>
    ${grund ? `<p class="druck-grund">${esc(grund)}</p>` : ''}
    ${teilen ? `<ol class="handy-schritte"><li>Unten auf <b>Drucken</b> tippen.</li><li>Im Menü, das sich öffnet, <b>„Drucken“</b> wählen (ggf. etwas nach unten wischen).</li><li>Drucker auswählen und oben rechts auf <b>Drucken</b> tippen.</li></ol>`
      : '<p>Das PDF öffnet sich in einem neuen Tab. Dort über das Teilen- oder Drucker-Symbol drucken.</p>'}
    <div class="fenster-knoepfe druck-knoepfe"><button class="knopf" data-druck="zu">Schließen</button>
      <a class="knopf" href="${DRUCK.url}" target="_blank" rel="noopener">PDF öffnen</a>
      ${teilen ? '<button class="knopf haupt" data-druck="teilen">Drucken</button>' : ''}</div></div>`;
  if (!teilen) h.querySelector('a.knopf').classList.add('haupt');
  h.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-druck]');
    if (e.target === h || (b && b.dataset.druck === 'zu')) return druckSchliessen();
    if (!b) return;
    try { await navigator.share({ files: [DRUCK.datei] }); druckSchliessen(); } catch (f) {
      if (f.name !== 'AbortError') toast('Das Menü zum Drucken lässt sich nicht öffnen – bitte „PDF öffnen“ nehmen.', true);
    }
  });
  document.body.appendChild(h);
}
function druckeAmPc(datei) {
  if (DRUCK.rahmen) DRUCK.rahmen.remove();
  if (DRUCK.url) URL.revokeObjectURL(DRUCK.url);
  const url = DRUCK.url = URL.createObjectURL(datei);
  const r = DRUCK.rahmen = document.createElement('iframe');
  r.setAttribute('aria-hidden', 'true'); r.tabIndex = -1;
  r.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;border:0;opacity:0;pointer-events:none';
  let fertig = false;
  const notweg = () => { if (!fertig) { fertig = true; druckFenster(datei, 'Der Druckdialog ließ sich nicht direkt öffnen.'); } };
  r.onload = () => setTimeout(() => {
    if (fertig) return;
    try { r.contentWindow.focus(); r.contentWindow.print(); fertig = true; } catch (e) { notweg(); }
  }, 350);
  r.onerror = notweg;
  setTimeout(notweg, 8000);          // Browser, der ein PDF nicht im Rahmen anzeigt (dann lädt nie etwas)
  r.src = url;
  document.body.appendChild(r);
}
async function drucken(knopf, name, holen) {
  const inhalt = knopf.innerHTML;
  knopf.disabled = true; knopf.textContent = 'Wird vorbereitet …';
  try {
    await jetztSpeichern();
    const blob = await holen();
    const datei = new File([blob], name.replace(/[\\/:*?"<>|]/g, '-'), { type: 'application/pdf' });
    if (!istMobil()) return druckeAmPc(datei);
    if (navigator.canShare && navigator.canShare({ files: [datei] })) {
      try {
        toast('Im Menü, das sich jetzt öffnet, „Drucken“ wählen.');
        await navigator.share({ files: [datei] });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;          // Menü geschlossen, ohne zu drucken
      }
    }
    druckFenster(datei);          // das Gerät verlangt ein eigenes Antippen, oder es kann nicht teilen
  } catch (e) { toast('Drucken nicht möglich: ' + e.message, true); } finally { knopf.disabled = false; knopf.innerHTML = inhalt; }
}
const glTabelle = (a) => Z.glaeubigerliste(a, { kanzlei: gbBuero(a) });
// Die Formulare dieser Akte in der Reihenfolge des Antrags (ohne nicht beantragte), dazu die Gläubigerliste
function alleDokumente(a) {
  const dokumente = formulareFuer(a).filter((fm) => !fm.fehlt)
    .filter((fm) => !((fm.id === 'rsb' && !a.antrag.rsb) || (['vks', 'erklaerung'].includes(fm.id) && !a.antrag.stundung)))
    .map((fm, i) => ({ formular: fm.id, werte: pdfWerte(a, fm.id), name: `${i + 1}_${FORM_KURZ[fm.id]}` }));
  if (a.glaeubiger.length) dokumente.push({ tabelle: glTabelle(a), name: `${dokumente.length + 1}_Glaeubigerliste` });
  // Privatinsolvenz: der gescheiterte außergerichtliche Plan muss beiliegen (§ 305 Abs. 1 Nr. 1 InsO), dazu die Auswertung der Antworten
  [[planFuerAntrag(a), 'Aussergerichtlicher-Plan'], [auswertungFuerAntrag(a), 'Auswertung-Antworten']].forEach(([tab, name]) => { if (tab) dokumente.push({ tabelle: tab, name: `${dokumente.length + 1}_${name}` }); });
  // das Anschreiben an das Insolvenzgericht liegt als Deckblatt immer ganz vorn
  dokumente.unshift({ deckblatt: gerichtBrief(a), name: '0_Anschreiben-Gericht' });
  return dokumente;
}

const dateiBasis = (a) => ((firmaName(a) || Z.zeile(a.person.name, a.person.vorname)).replace(/, /g, '_').replace(/[\\/:*?"<>|]/g, '').trim() || 'Akte') + (a.az ? '_' + a.az : '');
async function pdfLaden(a, fid) {
  try {
    await jetztSpeichern();
    const r = await api('POST', `/api/formulare/${fid}/pdf`, { werte: pdfWerte(a, fid) });
    herunterladen(await r.blob(), `${dateiBasis(a)}_${FORM_KURZ[fid]}.pdf`.replace(/[\\/:*?"<>|]/g, '-'));
    toast('PDF erzeugt: ' + FORM_KURZ[fid]);
  } catch (e) { toast('PDF konnte nicht erzeugt werden: ' + e.message, true); }
}

// ---------------------------------------------------------------- Aktionen
const aktuelleAkte = () => (K.wurzel && K.wurzel.glaeubiger ? K.wurzel : null);
const aktionen = {
  async neueAkte() {
    const neu = neueAkte();
    neu.schritte.an = true;          // neue Akten werden Schritt für Schritt ausgefüllt, umschalten lässt es sich in der Akte
    const a = await (await api('POST', '/api/akten', neu)).json();
    S.akten.unshift(a);
    location.hash = `#/akte/${a.id}/person`;
  },
  async beispiel() {
    const a = await (await api('POST', '/api/akten', beispielAkte())).json();
    S.akten.unshift(a);
    location.hash = `#/akte/${a.id}/formulare`;
  },
  oeffnen(b) { location.hash = `#/akte/${b.dataset.id}/${gefuehrt(S.akten.find((x) => x.id === b.dataset.id)) ? 'weiter' : 'person'}`; },
  neu(b) {
    const arr = hole(K.wurzel, b.dataset.pfad);
    arr.push(JSON.parse(b.dataset.vorlage));
    K.speichern(); zeichne();
  },
  weg(b) {
    hole(K.wurzel, b.dataset.pfad).splice(+b.dataset.i, 1);
    schrittZeileWeg(K.wurzel, b.dataset.pfad, +b.dataset.i);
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
      a.glaeubiger.push(Object.assign({}, LEERER_GL, { name: t[0], strasse: t[1] || '', plz: m ? m[1] : '', ort: m ? m[2] : (t[2] || ''), grund: t[3] || '', haupt: betrag(t[4]),
        zinsen: betrag(t[5]), kosten: betrag(t[6]), az: t[7] || '' }));
      n++;
    });
    if (!n) return toast('Keine Zeilen erkannt.', true);
    K.speichern(); zeichne();
    toast(`${n} Gläubiger übernommen.`);
  },
  async akteWeg() {
    const a = aktuelleAkte();
    if (!confirm(`Akte „${aktenName(a)}“ löschen?\n\nSie kommt in den Papierkorb und lässt sich in den Einstellungen ganz unten wiederherstellen.`)) return;
    clearTimeout(speicherTimer); ungespeichert = null;
    await api('DELETE', '/api/akten/' + a.id);
    S.akten = S.akten.filter((x) => x.id !== a.id);
    await korbHolen();
    location.hash = '#/';
    toast(`Akte „${aktenName(a)}“ liegt jetzt im Papierkorb – unten in den Einstellungen.`);
  },
  verfahren(b) { const a = aktuelleAkte(); a.verfahren = b.dataset.v; if (a.einordnung) a.einordnung.umgestellt = ''; speichereAkte(a); zeichne(); gerichtSuchen(a); },
  gerichtSuchen() { const a = aktuelleAkte(); delete a.gericht.amtlich; gerichtSuchen(a, true); gerichtZeigen(a); },
  gerichtNimm(b) {
    const a = aktuelleAkte(), m = a.gericht.amtlich;
    if (!m) return;
    gerichtEintragen(a, b.dataset.i !== undefined ? m.mehrere[+b.dataset.i] : m);
    toast('Gericht übernommen.');
  },
  pdf(b) { pdfLaden(aktuelleAkte(), b.dataset.fid); },
  druck(b) {
    const a = aktuelleAkte(), fid = b.dataset.fid;
    if (fid === 'alle') return drucken(b, `${dateiBasis(a)}_Formulare.pdf`, async () => (await api('POST', '/api/ausgabe/druck', { dokumente: alleDokumente(a) })).blob());
    if (fid === 'glBriefe') return drucken(b, `${dateiBasis(a)}_Erstanschreiben-Glaeubiger.pdf`, async () => (await api('POST', '/api/brief/pdf', { briefe: Z.glListe(a).filter(glMitAnschrift).map((g) => briefFuer(a, g, 'erst')) })).blob());
    if (fid === 'gericht') return drucken(b, `${dateiBasis(a)}_Anschreiben-Gericht.pdf`, async () => (await api('POST', '/api/deckblatt/pdf', gerichtBrief(a))).blob());
    if (fid === 'glListe') return drucken(b, `${dateiBasis(a)}_Glaeubigerliste.pdf`, async () => (await api('POST', '/api/tabelle/pdf', glTabelle(a))).blob());
    if (fid === 'planAntrag' || fid === 'auswertung') {
      const tab = fid === 'planAntrag' ? planFuerAntrag(a) : auswertungTabelle(a);
      return tab && drucken(b, `${dateiBasis(a)}_${fid === 'planAntrag' ? 'Aussergerichtlicher-Plan' : 'Auswertung-Antworten'}.pdf`, async () => (await api('POST', '/api/tabelle/pdf', tab)).blob());
    }
    return drucken(b, `${dateiBasis(a)}_${FORM_KURZ[fid]}.pdf`, async () => (await api('POST', `/api/formulare/${fid}/pdf`, { werte: pdfWerte(a, fid) })).blob());
  },
  async glListe() {
    try {
      const r = await api('POST', '/api/tabelle/pdf', glTabelle(aktuelleAkte()));
      herunterladen(await r.blob(), `${dateiBasis(aktuelleAkte())}_Glaeubigerliste.pdf`);
    } catch (e) { toast('PDF konnte nicht erzeugt werden: ' + e.message, true); }
  },
  async alle(b) {
    const a = aktuelleAkte();
    b.disabled = true;
    try {
      await jetztSpeichern();
      const dokumente = alleDokumente(a);
      const ordner = dateiBasis(a);
      if (S.status.online) {       // online gibt es keinen Ausgabeordner zum Öffnen: alles als eine ZIP-Datei
        herunterladen(await (await api('POST', '/api/ausgabe/zip', { dokumente })).blob(), ordner + '.zip');
        toast(`${dokumente.length} PDF-Dateien als ZIP-Datei heruntergeladen.`);
        b.disabled = false;
        return;
      }
      const r = await (await api('POST', '/api/ausgabe', { ordner, dokumente })).json();
      toast(`${r.dateien.length} PDF-Dateien abgelegt in ${r.ordner}`, false, { text: 'Ordner öffnen', aktion: () => api('POST', '/api/ordner-oeffnen', { ordner }).catch((e) => toast(e.message, true)) });
    } catch (e) { toast('Erzeugen fehlgeschlagen: ' + e.message, true); }
    b.disabled = false;
  },
  zoom(b) { FA.gewaehlt = true; FA.zoom = Math.min(2.5, Math.max(0.6, FA.zoom + parseFloat(b.dataset.d))); zeichne(); },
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
const LEERER_GL = { name: '', vertreter: '', vertreterAz: '', gesetzlich: '', strasse: '', plz: '', ort: '', az: '', grund: '', haupt: '', zinsen: '', zinsenBis: '', kosten: '',
  tituliert: false, nahestehend: false, sicherheit: '', sichArt: '', sichAn: '', sichDatum: '', sichNr: '', sichOffen: false, sichAbgefuehrt: false,
  kategorie: 'sonstige', email: '', erst: '', erinnerung: '', antwort: '', zweit: '', planAntwort: '', planAntwortAm: '', planGrund: '',
  entstanden: '', zahlung: '', mahnbescheid: '', titelVom: '' };
const normName = (s) => String(s || '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9äöü]+/g, ' ').trim();

// Stammdaten: alle Glaeubiger mit Anschrift aus allen Akten dieses Bueros
function stamm() {
  const m = new Map();
  S.akten.forEach((a) => (a.glaeubiger || []).forEach((g) => {
    const k = normName(g.name);
    if (k.length < 3 || !(g.strasse || g.ort) || istPostfach(g.strasse)) return;
    m.set(k, { name: String(g.name).trim(), strasse: g.strasse || '', plz: g.plz || '', ort: g.ort || '', kategorie: g.kategorie || 'sonstige' });
  }));
  return m;
}
// Ein Postfach ist keine Anschrift für die Akte (gleiche Regel wie erkennung.ist_postfach)
const istPostfach = (text) => /^\s*(postfach|postbus|postf\.|post\s?box|p\.?\s?o\.?\s?box|pf\.?\s*\d)/i.test(String(text || ''));
// Gehört das Schreiben zu einer Forderung, die schon in der Akte steht? -> { i, punkte, nr }; ab 60 Punkten gilt es als dieselbe, ab 50 wird gefragt
const ZUSAMMEN = 60, FRAGEN = 50;
const findeForderung = (a, e) => Z.findeForderung(a.glaeubiger, e.vorschlag, e.brief);

// ---------------------------------------------------------------- mehrere Schreiben zu einer Forderung
const juengster = (briefe) => { const l = Z.ordneBriefe(briefe || []); return l[l.length - 1]; };
// Das Schreiben, dessen Beträge beim Gläubiger stehen
const aktuellerBrief = (g) => (g.briefe || []).find((b) => b.beleg && b.beleg === g.beleg) || juengster(g.briefe);
const briefSumme = (b) => Z.glSumme(b.v || {});
const BETRAEGE = ['haupt', 'zinsen', 'kosten', 'zinsenBis'];
// Einträge aus der Zeit vor der Schreiben-Liste: das bisherige Schreiben wird als erstes Glied übernommen
function briefeVon(g) {
  if (!Array.isArray(g.briefe)) g.briefe = g.beleg ? [Z.alsBrief(g, {}, g.beleg)] : [];
  return g.briefe;
}
// Welche Einträge der Akte könnten dieselbe Forderung sein? -> [{ i, j, nr }]
const paarName = (x, y) => [x, y].map((g) => `${normName(g.name)}#${((g.briefe || [])[0] || g).beleg || normName(g.az)}`).sort().join('|');
function doppelteForderungen(a) {
  const weg = new Set(a.verschieden || []), paare = [];
  a.glaeubiger.forEach((x, i) => a.glaeubiger.slice(i + 1).forEach((y, d) => {
    const t = Z.gleicheForderung(x, y);
    if (t.punkte >= FRAGEN && !weg.has(paarName(x, y))) paare.push({ i, j: i + 1 + d, nr: t.nr, punkte: t.punkte });
  }));
  return paare.sort((x, y) => y.punkte - x.punkte);
}
function doppelteKarte(a) {
  const paare = doppelteForderungen(a);
  if (!paare.length) return '';
  const wer = (k) => `Nr. ${k + 1} ${a.glaeubiger[k].name || 'ohne Namen'} (${Z.eur(Z.glSumme(a.glaeubiger[k])) || '0,00'} €)`;
  return `<section class="karte doppelt"><h2>Vielleicht dieselbe Forderung<span class="hinweis">sonst zählt sie im Verzeichnis doppelt</span></h2>
    ${paare.slice(0, 6).map((p) => `<div class="doppelt-zeile"><span>${esc(wer(p.i))} und ${esc(wer(p.j))}<small>${p.nr ? `gleiche Nummer ${esc(p.nr)} in den Schreiben` : 'gleicher Gläubiger'}</small></span>
      <button class="knopf klein haupt" data-act="fdZusammen" data-i="${p.i}" data-j="${p.j}">Zusammenfassen</button><button class="knopf klein" data-act="fdVerschieden" data-i="${p.i}" data-j="${p.j}">Sind verschiedene</button></div>`).join('')}
    ${paare.length > 6 ? `<p class="pruef-fuss">und ${paare.length - 6} weitere</p>` : ''}</section>`;
}
function briefeKarte(a, g, i) {
  const l = Z.ordneBriefe(g.briefe || []), neu = aktuellerBrief(g);
  const andere = a.glaeubiger.map((x, j) => [j, x]).filter(([j]) => j !== i);
  if (!l.length && !andere.length) return '';
  const zeilen = [...l].reverse().map((b) => `<tr class="${b === neu ? 'neuester' : ''}"><td>${b.datum ? Z.datum(b.datum) : '<span class="leise">ohne Datum</span>'}</td>
    <td>${esc(b.art || 'Schreiben')}${(b.v || {}).vertreter || (b.v || {}).name ? `<small>${esc(vTeile(b.v).name || b.v.name)}</small>` : ''}</td>
    <td class="zahl">${Z.eur(briefSumme(b)) || '–'}${briefSumme(b) ? ' €' : ''}${b === neu && l.length > 1 ? '<small>neuester Stand</small>' : ''}</td>
    <td class="tun">${b.beleg ? `<a class="knopf klein" href="/api/belege/${a.id}/${encodeURIComponent(b.beleg)}" target="_blank" rel="noopener">Ansehen</a>` : ''}${l.length > 1 ? `<button class="knopf klein leer" data-act="fdHeraus" data-i="${i}" data-k="${g.briefe.indexOf(b)}" title="Gehört dieses Schreiben zu einer anderen Forderung? Dann wird daraus ein eigener Eintrag.">Herauslösen</button>` : ''}</td></tr>`).join('');
  return `<div class="fd-block"><h3>Schreiben zu dieser Forderung</h3>
    ${l.length ? `<table class="fd-briefe"><tbody>${zeilen}</tbody></table>` : ''}
    ${andere.length ? `<div class="fd-mit"><label for="fdMit${i}">Dieselbe Forderung steht noch einmal in der Liste?</label><select id="fdMit${i}"><option value="">auswählen …</option>${andere.map(([j, x]) => `<option value="${j}">Nr. ${j + 1} ${esc(x.name || 'ohne Namen')} · ${Z.eur(Z.glSumme(x)) || '0,00'} €</option>`).join('')}</select>
      <button class="knopf klein" data-act="fdMit" data-i="${i}">Zusammenfassen</button></div>` : ''}</div>`;
}
// Verjährung: kurzer Vermerk in der Liste und ausführlich beim Gläubiger
function verjText(g) {
  if (!Z.glSumme(g)) return '';
  const r = Z.verjaehrung(g, heute());
  return r.z === 'moeglich' ? 'Möglicherweise verjährt – bitte prüfen' : (r.z === 'bald' ? `Verjährt möglicherweise am ${Z.datum(r.ende)}` : '');
}
function verjKarte(g, i) {
  const r = Z.verjaehrung(g, heute()), p = `glaeubiger.${i}.`, tag = Z.datum(r.ende);
  const kopf = { moeglich: `Möglicherweise verjährt: Frist abgelaufen am ${tag}`, bald: `Frist läuft voraussichtlich am ${tag} ab`, nein: `Voraussichtlich nicht verjährt (Frist bis ${tag})`,
    unklar: !r.ende ? 'Noch nicht zu beurteilen' : (r.wie === 'bis' ? `Offen: Die Frist kann bis ${tag} laufen` : `Offen: Die Frist endet spätestens am ${tag}, wenn nichts dazwischenkam`) }[r.z];
  return `<div class="fd-block"><h3>Verjährung</h3><div class="verj ${r.z}"><b>${esc(kopf)}</b>${r.regel ? `<span>${esc(r.regel)}</span>` : ''}${r.text.map((t) => `<span>${esc(t)}</span>`).join('')}
      ${r.z === 'moeglich' || r.z === 'bald' ? '<span>Bis zur Prüfung keine Zahlung leisten und keine Rate zusagen: Beides kann die Frist neu beginnen lassen (§ 212 BGB). Die Forderung bleibt im Verzeichnis; auf die Verjährung muss sich der Schuldner berufen (§ 214 BGB).</span>' : ''}
      <small>Automatischer Hinweis, keine Rechtsprüfung. Verhandlungen, Klagen oder Vollstreckungen, die nicht in der Akte stehen, können die Frist verlängern.</small></div>
    <div class="raster">${feld('Forderung entstanden / fällig am', p + 'entstanden', { typ: 'date', b: 3, neu: true })}${feld('Letzte Zahlung des Schuldners', p + 'zahlung', { typ: 'date', b: 3, neu: true })}
      ${feld('Mahnbescheid vom', p + 'mahnbescheid', { typ: 'date', b: 3, neu: true })}${g.tituliert ? feld('Titel vom', p + 'titelVom', { typ: 'date', b: 3, neu: true }) : ''}</div></div>`;
}

function einlesenKarte() {
  const n = stamm().size;
  return `<section class="karte"><h2>Gläubigerschreiben einlesen<span class="hinweis">Mahnungen, Forderungsaufstellungen, Inkasso- und Behördenschreiben</span></h2>
    <div class="einlesen">
      <label class="abwurf" id="abwurf" tabindex="0"><input type="file" id="schreiben" multiple accept="image/*,application/pdf,.pdf,.png,.jpg,.jpeg,.tif,.tiff,.bmp,.webp,.txt" hidden>
        <b>Schreiben hierher ziehen oder klicken</b>
        <span id="abwurfText">PDF, Scan oder Handyfoto. Eine PDF mit mehreren Schreiben hintereinander wird von selbst in einzelne Schreiben aufgeteilt. Gläubiger, Aktenzeichen und Beträge werden vorgeschlagen – Sie prüfen und übernehmen.</span></label>
      ${S.status.online ? `<label class="abwurf handy" id="abwurfKamera" tabindex="0"><input type="file" id="kamera" accept="image/*" capture="environment" hidden>
        <b>Schreiben fotografieren</b>
        <span>Am Handy öffnet sich hier direkt die Kamera. Das Foto wird sofort gelesen.</span></label>`
    : `<button type="button" class="abwurf handy" data-act="handy"><b>Mit dem Handy fotografieren</b>
        <span>QR-Code scannen, Schreiben fotografieren – sie landen direkt hier in der Akte.</span></button>`}
    </div>
    ${(S.status.schreiben || []).length ? `<p class="beispiel-schreiben"><b>Kein Schreiben zur Hand?</b> Erfundene Beispielschreiben einlesen:
      ${S.status.schreiben.map((n) => `<button type="button" class="knopf klein" data-act="beispielSchreiben" data-name="${esc(n)}">${esc(n.replace(/_/g, ' ').replace(/\.\w+$/, ''))}</button>`).join(' ')}</p>` : ''}
    <p class="pruef-fuss">${S.ki.lesenAktiv ? '<b>KI-Lesen ist eingeschaltet:</b> Jedes Schreiben wird zusätzlich vollständig an Anthropic übertragen (Einstellungen › KI-Unterstützung).'
    : S.status.test ? 'Die Schreiben werden in diesem Browser auf Ihrem eigenen Gerät gelesen und bei der Akte abgelegt. Gespeichert wird auf diesem Gerät und verschlüsselt in der Online-Ablage.'
    : S.status.online ? 'In dieser Online-Vorführung werden die Schreiben auf dem Vorführrechner gelesen. Im eigenen Büro läuft das Programm auf dem eigenen Rechner, dann wird nichts ins Internet übertragen.'
    : 'Die Schreiben werden auf diesem Rechner gelesen und bei der Akte abgelegt' + (S.ki.rechercheAktiv ? '. Fehlt die Anschrift eines Unternehmens oder einer Behörde, wird nur dessen Name für eine Internetsuche übertragen.' : ', nichts wird ins Internet übertragen.')}${n ? ` Aus Ihren Akten sind ${n} Gläubiger mit Anschrift bekannt; sie werden beim Eintippen des Namens vorgeschlagen.` : ''}</p></section>`;
}

// Was spricht dagegen, einen Vorschlag zu übernehmen? ('' = nichts)
function pruefHindernis(v) {
  if (!String(v.name || '').trim()) return 'Bitte zuerst den Namen des Gläubigers eintragen.';
  if (istPostfach(v.strasse)) return 'Ein Postfach wird nicht übernommen. Bitte die Hausanschrift eintragen (Straße, Hausnummer, PLZ) oder das Feld leer lassen.';
  if (istPostfach(vTeile(v).strasse)) return 'Beim Vertreter steht ein Postfach. Bitte dessen Hausanschrift eintragen oder das Feld leer lassen.';
  return '';
}
// Vorschlag Nr. idx aus dem Eingang übernehmen: ziel >= 0 aktualisiert diesen Gläubiger, sonst entsteht ein neuer.
// -> true, wenn das Schreiben dabei als Antwort auf das Anschreiben vermerkt wurde
function pruefUebernimm(a, idx, ziel) {
  const e = a.eingang[idx], v = e.vorschlag;
  let antwort = false;
  if (ziel >= 0) {
    const g = a.glaeubiger[ziel], brief = Z.alsBrief(v, e.brief, e.beleg), bisher = briefeVon(g);
    const doppelt = bisher.findIndex((b) => b.datum && b.datum === brief.datum && b.art === brief.art && briefSumme(b) === briefSumme(brief));          // dasselbe Schreiben noch einmal
    if (doppelt >= 0) bisher.splice(doppelt, 1);
    // Ein älteres Schreiben (etwa die ursprüngliche Rechnung) ergänzt nur, was fehlt: Der neueste Stand bleibt gültig
    const letztes = juengster(bisher.filter((b) => b.datum));
    if (pruefZiel(a, e) < 0 && brief.datum && letztes && brief.datum < letztes.datum) {
      bisher.push(brief);
      ergaenzeForderung(g, v, Z.namePasst(g.name, v.name));
      Z.uebernimmDaten(g, brief);
      offeneGl.add(ziel);
      a.eingang.splice(idx, 1);
      return false;
    }
    // Forderung verkauft: neuer Gläubiger – die Anschrift des alten gilt dann nicht mehr
    if (String(g.name || '').trim() && !Z.namePasst(g.name, v.name) && !v.strasse) Object.assign(g, { strasse: '', plz: '', ort: '' });
    // Betraege gehoeren zusammen: nennt das neue Schreiben welche, ersetzen sie den alten Stand vollstaendig
    const betraege = BETRAEGE;
    const neuerStand = betraege.some((k) => v[k]);
    // Eine vollständige Anschrift des Vertreters wird nicht durch eine lückenhafte aus einem anderen Schreiben ersetzt
    const nv = vTeile(v), vertreterBleibt = vertreterDa(g) && !(nv.strasse && nv.ort), alterVertreter = vTeile(g).name;
    Object.keys(v).forEach((k) => {
      if (vertreterBleibt && (k === 'vertreter' || k === 'vt')) return;
      if (betraege.includes(k) ? neuerStand : (v[k] !== '' && v[k] !== false && !(k === 'kategorie' && v[k] === 'sonstige'))) g[k] = v[k];
    });
    if (String(v.vertreter || '').trim() && !vertreterBleibt) {
      if (g.vertreterAz && !Z.namePasst(alterVertreter, nv.name)) g.vertreterAz = '';          // neuer Vertreter: das Zeichen des alten gilt nicht mehr
      vSetze(g, nv);
    }
    g.beleg = e.beleg;
    bisher.push(brief);
    Z.uebernimmDaten(g, brief);
    if (g.erst && !g.antwort && pruefZiel(a, e) < 0) { g.antwort = heute(); antwort = true; }
    offeneGl.add(ziel);
  } else {
    const g = Object.assign({}, LEERER_GL, v, { beleg: e.beleg, briefe: [Z.alsBrief(v, e.brief, e.beleg)] });
    Z.uebernimmDaten(g, g.briefe[0]);
    a.glaeubiger.push(g);
  }
  a.eingang.splice(idx, 1);
  return antwort;
}
// Fehlende Angaben aus einem anderen Schreiben zu derselben Forderung ergänzen (gleicherName: die Anschrift gehört demselben Gläubiger)
function ergaenzeForderung(g, v, gleicherName) {
  if (gleicherName && !g.strasse && v.strasse && !istPostfach(v.strasse)) Object.assign(g, { strasse: v.strasse, plz: v.plz || '', ort: v.ort || '' });
  if (gleicherName && !g.email && v.email) g.email = v.email;
  if (gleicherName && !g.gesetzlich && v.gesetzlich) g.gesetzlich = v.gesetzlich;
  if (!String(g.sicherheit || '').trim() && v.sicherheit) ['sichArt', 'sichAn', 'sichDatum', 'sichNr', 'sichOffen', 'sichAbgefuehrt'].forEach((k) => { if (v[k]) g[k] = v[k]; });
  ['az', 'grund', 'sicherheit'].forEach((k) => { if (!String(g[k] || '').trim() && v[k]) g[k] = v[k]; });
  if (!Z.glSumme(g)) BETRAEGE.forEach((k) => { g[k] = v[k] || ''; });
  if (v.tituliert) g.tituliert = true;
  if ((!g.kategorie || g.kategorie === 'sonstige') && v.kategorie) g.kategorie = v.kategorie;
}
// Zwei Einträge der Akte zu einer Forderung zusammenfassen: j geht in i auf. Es gilt der Stand des neuesten Schreibens.
function fasseZusammen(a, i, j) {
  const g = a.glaeubiger[i], h = a.glaeubiger[j];
  const dg = (juengster(briefeVon(g).filter((b) => b.datum)) || {}).datum || '', dh = (juengster(briefeVon(h).filter((b) => b.datum)) || {}).datum || '';
  const hNeuer = dg && dh && dg !== dh ? dh > dg : Z.glSumme(h) > Z.glSumme(g);
  const [vorn, hinten] = hNeuer ? [h, g] : [g, h];
  const neu = Object.assign({}, LEERER_GL, vorn);
  ergaenzeForderung(neu, hinten, Z.namePasst(vorn.name, hinten.name));
  if (!vTeile(neu).name && vTeile(hinten).name) { vSetze(neu, vTeile(hinten)); neu.vertreterAz = hinten.vertreterAz || ''; }
  else if (!neu.vertreterAz && hinten.vertreterAz && Z.namePasst(vTeile(neu).name, vTeile(hinten).name)) neu.vertreterAz = hinten.vertreterAz;
  if (!neu.planAntwort && hinten.planAntwort) { neu.planAntwortAm = hinten.planAntwortAm || ''; neu.planGrund = hinten.planGrund || ''; }
  ['erst', 'erinnerung', 'antwort', 'zweit', 'planAntwort'].forEach((k) => { if (!neu[k] && hinten[k]) neu[k] = hinten[k]; });
  if (hinten.nahestehend) neu.nahestehend = true;
  neu.briefe = [...hinten.briefe, ...vorn.briefe];
  Z.uebernimmDaten(neu, hinten);
  a.glaeubiger[i] = neu;
  a.glaeubiger.splice(j, 1);
  return neu;
}
// Für welchen Gläubiger wurde das Schreiben gezielt neu eingelesen? (-1: für keinen oder er wurde inzwischen entfernt)
function pruefZiel(a, e) {
  const f = e && e.fuer;
  if (!f) return -1;
  const g = a.glaeubiger[f.i];
  if (g && (g.name || '') === f.name) return f.i;
  return f.name ? a.glaeubiger.findIndex((x) => (x.name || '') === f.name) : -1;
}
// Was würde sich am Eintrag ändern? -> ['Hauptforderung: bisher 1.200,00, neu 1.250,00', ...]
function pruefAbweichungen(g, v) {
  const felder = [['name', 'Name'], ['strasse', 'Straße'], ['plz', 'PLZ'], ['ort', 'Ort'], ['email', 'E-Mail'], ['az', 'Aktenzeichen'], ['grund', 'Forderungsgrund'],
    ['haupt', 'Hauptforderung'], ['zinsen', 'Zinsen'], ['kosten', 'Kosten'], ['vertreter', 'Vertreter']];
  const betrag = new Set(['haupt', 'zinsen', 'kosten']);
  const gleich = (k, x, y) => (betrag.has(k) ? (Z.zahl(x) || 0) === (Z.zahl(y) || 0) : String(x).trim().toLowerCase() === String(y).trim().toLowerCase());
  const zeige = (k, x) => (betrag.has(k) ? (Z.eur(x) || '0,00') : `„${String(x).trim()}“`);
  return felder.filter(([k]) => String(v[k] || '').trim() && !gleich(k, g[k] || '', v[k]))
    .map(([k, l]) => (String(g[k] || '').trim() ? `${l}: bisher ${zeige(k, g[k])}, neu ${zeige(k, v[k])}` : `${l}: bisher leer, neu ${zeige(k, v[k])}`));
}
function pruefAnsicht(a) {
  const n = a.eingang.length;
  if (!n) return '';
  PRUEF.i = Math.min(Math.max(0, PRUEF.i), n - 1);
  const i = PRUEF.i, e = a.eingang[i], v = e.vorschlag, p = `eingang.${i}.vorschlag.`;
  if (v.email === undefined) v.email = '';          // Schreiben, die vor der E-Mail-Erkennung gelesen wurden
  const seiten = (e.seiten || []).length || 1;
  PRUEF.seite = Math.min(Math.max(1, PRUEF.seite), seiten);
  const uns = new Set(e.unsicher || []);
  const pf = (label, k, o = {}) => feld(label, p + k, o).replace('<label class="', `<label data-st="${k}" class="${uns.has(k) ? 'unsicher ' : ''}`);
  const fuer = pruefZiel(a, e);
  const treffer = fuer >= 0 ? { i: fuer, punkte: 100 } : findeForderung(a, e), dub = treffer.punkte >= ZUSAMMEN ? treffer.i : -1;
  const wohl = dub < 0 && treffer.i >= 0 ? treffer.i : -1;          // gleicher Gläubiger, aber vielleicht eine andere Forderung
  if (!e.brief) e.brief = { datum: '', art: '', entstanden: '', nummern: [] };
  const letztes = dub >= 0 ? juengster((a.glaeubiger[dub].briefe || []).filter((b) => b.datum)) : null;
  const aelter = fuer < 0 && letztes && e.brief.datum && e.brief.datum < letztes.datum;
  const hinweise = [...(e.hinweise || [])];
  if (fuer >= 0) {
    const ab = pruefAbweichungen(a.glaeubiger[fuer], v);
    hinweise.unshift(`Neu eingelesen für Gläubiger Nr. ${fuer + 1} (${a.glaeubiger[fuer].name || 'ohne Namen'}). ` + (ab.length
      ? 'Gegenüber dem bisherigen Eintrag ändert sich: ' + ab.join('; ') + '. Bitte mit dem Schreiben vergleichen, dann aktualisieren.'
      : 'Die gelesenen Angaben stimmen mit dem bisherigen Eintrag überein.'));
  } else if (dub >= 0) {
    hinweise.unshift(`Gehört ${treffer.punkte >= 80 ? '' : 'vermutlich '}zur Forderung Nr. ${dub + 1} (${a.glaeubiger[dub].name})${treffer.nr ? `: Die Nummer ${treffer.nr} steht auch dort` : ''}. ` + (aelter
      ? `Dieses Schreiben ist älter als das vom ${Z.datum(letztes.datum)}: Es wird dazugelegt und ergänzt nur fehlende Angaben, die Beträge bleiben.`
      : `Beim Dazulegen gilt der Stand dieses Schreibens${letztes && !e.brief.datum ? ' – das Briefdatum wurde nicht erkannt, bitte eintragen, damit nicht ein alter Stand den neuen ersetzt' : ''}.`));
  } else if (wohl >= 0) hinweise.unshift(treffer.punkte >= FRAGEN ? `Bitte entscheiden: Dieses Schreiben könnte zur Forderung Nr. ${wohl + 1} gehören (${a.glaeubiger[wohl].name || 'ohne Namen'}, ${Z.eur(Z.glSumme(a.glaeubiger[wohl])) || '0,00'} €)${treffer.nr ? ` – die Nummer ${treffer.nr} steht in beiden` : ''}, oder es ist eine weitere Forderung.`
    : `Vom selben Gläubiger steht schon Nr. ${wohl + 1} in der Akte, nach Datum, Nummer oder Betrag ist dies aber vermutlich eine weitere Forderung.`);
  const url = `/api/belege/${a.id}/${encodeURIComponent(e.beleg)}`;
  return `<section class="karte pruef" id="pruef">
    <h2>Schreiben prüfen<span class="hinweis">${i + 1} von ${n} · ${esc(e.datei)}${e.handy ? ' · vom Handy' : ''}${e.ocr ? ' · per Texterkennung gelesen' : ''}${e.gruendlich ? ' · gründlich gelesen' : ''}${e.ki ? ' · von der KI mitgelesen' : ''}</span></h2>
    ${n > 1 ? `<div class="pruef-alle"><span><b>${n} Schreiben</b> sind gelesen und warten auf die Übernahme. Sie können jedes einzeln prüfen – oder alle zusammen als Gläubiger anlegen.</span>
      <button class="knopf haupt" data-act="pruefAlle">Alle ${n} übernehmen</button></div>` : ''}
    <div class="pruef-raster">
      <div class="pruef-blatt">
        <div class="pruef-leiste">
          <button class="knopf klein" data-act="pruefSeite" data-d="-1" aria-label="Vorige Seite">‹</button>
          <span id="pruefSeite">Seite ${PRUEF.seite} von ${seiten}</span>
          <button class="knopf klein" data-act="pruefSeite" data-d="1" aria-label="Nächste Seite">›</button>
          <span style="flex:1"></span><a class="knopf klein" href="${url}" target="_blank" rel="noopener">Original öffnen</a>
        </div>
        <div class="pruef-bild"><div class="pruef-seite"><img id="pruefBild" data-api="${url}/seite/${PRUEF.seite}" alt="Seite ${PRUEF.seite} des Schreibens"><div class="marke" id="pruefMarke" hidden></div></div></div>
      </div>
      <div class="pruef-felder">
        ${hinweise.length ? `<ul class="pruef-hinweise">${hinweise.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
        <div class="raster">
          ${pf('Gläubiger', 'name', { b: 12, liste: 'glStamm' })}
          ${pf('Straße und Hausnummer des Gläubigers (kein Postfach)', 'strasse', { b: 12 })}${pf('PLZ', 'plz', { b: 4 })}${pf('Ort', 'ort', { b: 8 })}
          ${pf('E-Mail für Anschreiben', 'email', { b: 12, ph: 'steht im Schreiben keine, bitte nachtragen' })}
          ${vertreterFelder(`eingang.${i}.vorschlag`, v, { schmal: true, st: true, unsicher: uns.has('vertreter') })}
          ${!glAnschriftDa(v) ? vAnschriftKnopf(`eingang.${i}.vorschlag`, v) : ''}
          ${S.ki.rechercheAktiv || !glAnschriftDa(v) ? `<div class="f pruef-recherche"><button class="knopf klein" data-act="kiAnschrift" data-pfad="eingang.${i}.vorschlag">Anschrift im Internet suchen</button><span>übertragen werden nur Name, Ort und Internetadresse des Gläubigers</span></div>` : ''}
          ${pf('Aktenzeichen des Gläubigers', 'az', { b: 6 })}${pf('Art', 'kategorie', { typ: 'select', opt: Z.GL_KATEGORIEN, ohneLeer: true, b: 6 })}
          ${pf('Forderungsgrund', 'grund', { b: 12 })}
          ${pf('Hauptforderung', 'haupt', { typ: 'num', b: 4 })}${pf('Zinsen', 'zinsen', { typ: 'num', b: 4 })}${pf('Kosten', 'kosten', { typ: 'num', b: 4 })}
          ${pf('Zinsen berechnet bis', 'zinsenBis', { typ: 'date', b: 6 })}${pf('Forderung tituliert', 'tituliert', { typ: 'check', b: 6 })}
          ${feld('Datum des Schreibens', `eingang.${i}.brief.datum`, { typ: 'date', b: 6, neu: true })}${feld('Forderung entstanden / fällig am', `eingang.${i}.brief.entstanden`, { typ: 'date', b: 6 })}
        </div>
        <p class="pruef-summe">Gesamtforderung <b data-out="pruef.summe"></b></p>
        <div class="pruef-knoepfe">
          ${dub >= 0 ? `<button class="knopf haupt" data-act="pruefNimm" data-ziel="${dub}">${fuer >= 0 ? `Gläubiger Nr. ${dub + 1} aktualisieren` : `Zu Forderung Nr. ${dub + 1} dazulegen`}</button><button class="knopf" data-act="pruefNimm">Als weitere Forderung anlegen</button>`
    : `<button class="knopf haupt" data-act="pruefNimm">${wohl >= 0 ? 'Als weitere Forderung anlegen' : 'Gläubiger übernehmen'}</button>${wohl >= 0 ? `<button class="knopf" data-act="pruefNimm" data-ziel="${wohl}">Zu Forderung Nr. ${wohl + 1} dazulegen</button>` : ''}`}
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
  bild.dataset.api = `/api/belege/${a.id}/${encodeURIComponent(e.beleg)}/seite/${PRUEF.seite}`;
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
// Handyfotos sind oft 5 bis 12 MB gross und manchmal im Format HEIC: auf eine gut lesbare Groesse als JPG verkleinern.
// Das laedt schneller hoch und liest sich genauso gut. Kann der Browser das Bild nicht oeffnen, geht das Original hoch.
async function fotoVerkleinern(datei, kante = 2600, guete = 0.88) {
  const bildTyp = (datei.type || '').startsWith('image/') || /\.(heic|heif)$/i.test(datei.name || '');
  if (!bildTyp || /\.(tiff?|bmp)$/i.test(datei.name || '')) return datei;
  if (/\.(png|jpe?g|webp)$/i.test(datei.name || '') && datei.size < 2500000) return datei;      // klein genug und lesbar
  const url = URL.createObjectURL(datei);
  try {
    const bild = new Image();
    bild.src = url;
    await bild.decode();
    const f = Math.min(1, kante / Math.max(bild.naturalWidth, bild.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(bild.naturalWidth * f);
    c.height = Math.round(bild.naturalHeight * f);
    const k = c.getContext('2d');
    k.fillStyle = '#fff';
    k.fillRect(0, 0, c.width, c.height);
    k.drawImage(bild, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', guete));
    if (!blob) return datei;
    const z = new Date(), zwei = (n) => String(n).padStart(2, '0');
    const stammName = String(datei.name || '').replace(/\.\w+$/, '') || `Handyfoto_${zwei(z.getHours())}${zwei(z.getMinutes())}${zwei(z.getSeconds())}`;
    return new File([blob], stammName + '.jpg', { type: 'image/jpeg' });
  } catch (_) {
    return datei;
  } finally {
    URL.revokeObjectURL(url);
  }
}
// opt.fuer: Nummer des Gläubigers, für den das Schreiben neu eingelesen wird; opt.gruendlich: zweiter Durchgang in höherer Auflösung
async function leseEin(dateien, opt = {}) {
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
      let d = liste[k];
      text(`Lese ${k + 1} von ${liste.length}: ${d.name || 'Foto'} …${S.ki.lesenAktiv ? ' (die KI liest mit, das dauert etwas länger)' : ''}${/\.pdf$/i.test(d.name || '') && d.size > 1500000 ? ' Ein Scan mit vielen Seiten braucht einige Minuten.' : ''}`);
      try {
        d = opt.gruendlich ? await fotoVerkleinern(d, 4200, 0.93) : await fotoVerkleinern(d);
        if (d.size > 40e6) throw new Error('Datei ist größer als 40 MB');
        const daten = await new Promise((ok, nein) => {
          const r = new FileReader();
          r.onload = () => ok(String(r.result).split(',')[1] || '');
          r.onerror = () => nein(new Error('Datei nicht lesbar'));
          r.readAsDataURL(d);
        });
        const erg = await (await api('POST', '/api/erkennung', { akte: a.id, name: d.name, daten, gruendlich: !!opt.gruendlich })).json();
        const teile = erg.teile || [erg];          // Sammel-Scan: eine PDF mit mehreren Schreiben kommt aufgeteilt zurück
        const fuer = opt.fuer !== undefined ? a.glaeubiger[opt.fuer] : null;
        teile.forEach((teil) => {
          delete teil.text;
          if (fuer) teil.fuer = { i: opt.fuer, name: fuer.name || '' };
          a.eingang.push(teil);
        });
        gut += teile.length;
        if (teile.length > 1) toast(`${d.name}: in ${teile.length} Schreiben aufgeteilt.`);
      } catch (err) { toast(`${d.name}: ${err.message}`, true); }
    }
  } finally { PRUEF.laeuft = false; }
  if (gut) { PRUEF.i = erste; PRUEF.seite = 1; speichereAkte(a); }
  if (aktuelleAkte() === a && location.hash.includes('/glaeubiger')) zeichne();
  if (gut && !opt.still) {
    toast(`${gut} Schreiben gelesen – bitte prüfen und übernehmen.`);
    const el = document.getElementById('pruef');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
Object.assign(aktionen, korbAktionen);
Object.assign(aktionen, {
  fdZusammen(b) {
    const a = aktuelleAkte(), i = Math.min(+b.dataset.i, +b.dataset.j), j = Math.max(+b.dataset.i, +b.dataset.j), g = a.glaeubiger[i], h = a.glaeubiger[j];
    if (!g || !h || i === j) return;
    const zeige = (x, n) => `Nr. ${n + 1} ${x.name || 'ohne Namen'}: ${Z.eur(Z.glSumme(x)) || '0,00'} €`;
    if (!confirm(`Diese beiden Einträge zu einer Forderung zusammenfassen?\n\n${zeige(g, i)}\n${zeige(h, j)}\n\nEs gilt danach der Betrag aus dem neuesten Schreiben (ohne Briefdatum: der höhere). Alle Schreiben bleiben erhalten.`)) return;
    const neu = fasseZusammen(a, i, j);
    offeneGl.clear(); offeneGl.add(i);
    K.speichern(); zeichne();
    toast(`Zusammengefasst zu Nr. ${i + 1}: ${neu.name || 'ohne Namen'}, ${Z.eur(Z.glSumme(neu)) || '0,00'} €.`);
  },
  fdMit(b) {
    const wahl = document.getElementById('fdMit' + b.dataset.i);
    if (!wahl || wahl.value === '') return toast('Bitte zuerst den zweiten Eintrag auswählen.', true);
    aktionen.fdZusammen({ dataset: { i: b.dataset.i, j: wahl.value } });
  },
  fdVerschieden(b) {
    const a = aktuelleAkte();
    a.verschieden = [...(a.verschieden || []), paarName(a.glaeubiger[+b.dataset.i], a.glaeubiger[+b.dataset.j])];
    K.speichern(); zeichne();
  },
  fdHeraus(b) {
    const a = aktuelleAkte(), g = a.glaeubiger[+b.dataset.i], k = +b.dataset.k, brief = (g.briefe || [])[k];
    if (!brief || g.briefe.length < 2) return;
    if (!confirm(`Das Schreiben${brief.datum ? ` vom ${Z.datum(brief.datum)}` : ''} aus dieser Forderung herauslösen?\n\nDaraus wird ein eigener Eintrag am Ende der Liste.`)) return;
    const warNeuestes = aktuellerBrief(g) === brief;
    g.briefe.splice(k, 1);
    const rest = juengster(g.briefe);
    if (warNeuestes) {          // dann gilt wieder der Stand des nächstjüngeren Schreibens
      if (briefSumme(rest)) BETRAEGE.forEach((f) => { g[f] = rest.v[f] || ''; });
      if (rest.v.az) g.az = rest.v.az;
      g.beleg = rest.beleg;
    }
    ['entstanden', 'titelVom', 'mahnbescheid', 'zahlung'].forEach((f) => { if (g[f] && g[f] === brief[f]) g[f] = ''; });
    g.briefe.forEach((x) => Z.uebernimmDaten(g, x));
    const neu = Object.assign({}, LEERER_GL, JSON.parse(JSON.stringify(brief.v)), { beleg: brief.beleg, briefe: [brief] });
    Z.uebernimmDaten(neu, brief);
    a.glaeubiger.push(neu);
    a.verschieden = [...(a.verschieden || []), paarName(g, neu)];
    offeneGl.clear(); offeneGl.add(a.glaeubiger.length - 1);
    K.speichern(); zeichne();
    toast(`Herausgelöst: jetzt Nr. ${a.glaeubiger.length}. Bitte beide Einträge kurz prüfen.`);
  },
  // Rechnung oder Schreiben eines Gläubigers noch einmal hochladen: wird gründlich gelesen und diesem Gläubiger zugeordnet
  glNeuLesen(b) {
    if (PRUEF.laeuft) return toast('Es werden gerade Schreiben gelesen – bitte einen Moment warten.');
    const i = +b.dataset.i, wahl = document.createElement('input');
    wahl.type = 'file';
    wahl.accept = 'image/*,application/pdf,.pdf,.png,.jpg,.jpeg,.tif,.tiff,.bmp,.webp,.txt';
    wahl.hidden = true;
    document.body.appendChild(wahl);          // iPad: nur ein Feld, das im Dokument steht, meldet die Auswahl zuverlässig
    wahl.addEventListener('change', async () => {
      const dateien = [...wahl.files];
      wahl.remove();
      if (!dateien.length) return;
      const text = b.textContent;
      b.disabled = true; b.textContent = 'Wird gründlich gelesen …';
      toast('Das Schreiben wird gründlich gelesen – das dauert etwas länger.');
      try { await leseEin(dateien, { fuer: i, gruendlich: true }); } finally { b.disabled = false; b.textContent = text; }
    });
    wahl.click();
  },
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
    const nein = pruefHindernis(v);
    if (nein) return toast(nein, true);
    const ziel = b.dataset.ziel !== undefined ? +b.dataset.ziel : -1;
    const antwort = pruefUebernimm(a, PRUEF.i, ziel);
    PRUEF.seite = 1;
    K.speichern(); zeichne();
    toast(ziel >= 0 ? `Schreiben zu Forderung Nr. ${ziel + 1} gelegt${antwort ? ' und als Antwort auf das Anschreiben vermerkt' : ''}.` : `${v.name} als Gläubiger Nr. ${a.glaeubiger.length} übernommen.`);
  },
  // Alle gelesenen Schreiben auf einmal übernehmen: bekannte Gläubiger werden aktualisiert, alle anderen neu angelegt
  pruefAlle() {
    const a = aktuelleAkte(), n = a.eingang.length;
    if (!confirm(`Alle ${n} gelesenen Schreiben auf einmal übernehmen?\n\nGelb markierte, unsicher gelesene Angaben werden dabei ungeprüft übernommen – sie lassen sich danach beim jeweiligen Gläubiger ansehen und berichtigen.`)) return;
    let neu = 0, aktualisiert = 0, k = 0;
    while (k < a.eingang.length) {
      const e = a.eingang[k], v = e.vorschlag;
      if (pruefHindernis(v)) { k++; continue; }          // bleibt zur Prüfung stehen
      const fuer = pruefZiel(a, e), t = findeForderung(a, e), ziel = fuer >= 0 ? fuer : (t.punkte >= ZUSAMMEN ? t.i : -1);
      pruefUebernimm(a, k, ziel);
      if (ziel >= 0) aktualisiert++; else neu++;
    }
    PRUEF.i = 0; PRUEF.seite = 1;
    K.speichern(); zeichne();
    const rest = a.eingang.length;
    toast([neu ? `${neu} Gläubiger neu angelegt` : '', aktualisiert ? `${aktualisiert} Schreiben zu vorhandenen Forderungen gelegt` : '',
      rest ? `${rest} Schreiben ${rest === 1 ? 'bleibt' : 'bleiben'} zur Prüfung stehen (Name fehlt oder Postfach)` : ''].filter(Boolean).join(', ') + '.', !neu && !aktualisiert);
  },
});
app.addEventListener('focusin', (e) => {
  const l = e.target.closest && e.target.closest('label[data-st]');
  if (l) pruefZeige(l.dataset.st, true);
});
app.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'abwurf') { e.preventDefault(); document.getElementById('schreiben').click(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'abwurfKamera') { e.preventDefault(); document.getElementById('kamera').click(); }
});
// Dateien, die neben das Feld fallen, sollen nicht die Seite ersetzen
['dragover', 'drop'].forEach((typ) => window.addEventListener(typ, (e) => {
  if (!e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault();
  const feldEl = e.target.closest && e.target.closest('#abwurf, #abwurfAusweis, #abwurfDok');
  document.querySelectorAll('#abwurf, #abwurfAusweis, #abwurfDok').forEach((el) => el.classList.toggle('drueber', typ === 'dragover' && el === feldEl));
  if (typ === 'drop' && feldEl) ({ abwurf: leseEin, abwurfAusweis: ausweisLesen, abwurfDok: dokSeitenDazu })[feldEl.id](e.dataTransfer.files);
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

// ---------------------------------------------------------------- Anschreiben an Glaeubiger: Briefe, Antworten, Fristen
// Je Glaeubiger merkt sich die Akte drei Tage: erst (Erstschreiben), erinnerung, antwort. Die Frist wird daraus berechnet.
const BRIEF_STANDARD = {
  fristTage: '21',
  erstVerbraucher: {
    betreff: 'Ihre Forderung gegen {Mandant} | Außergerichtlicher Einigungsversuch im Rahmen der Insolvenzordnung (InsO)',
    text: 'Sehr geehrte Damen und Herren,\n\n'
      + '{Kurzname}{Geboren} wird von uns bei der Durchführung eines außergerichtlichen Einigungsversuchs im Rahmen des Verbraucherinsolvenzverfahrens gemäß § 305 Abs. 1 Nr. 1 InsO vertreten. {Kurzname} strebt eine Schuldenbereinigung auf der Grundlage der **Insolvenzordnung** (InsO) an. Erster Schritt ist die Durchführung eines außergerichtlichen Einigungsversuches mit den Gläubigern.\n\n'
      + 'Hierzu benötigen wir zunächst einen Überblick über die gesamte Schuldensituation. Aus diesem Grunde bitten wir Sie, uns den aktuellen Forderungssaldo per\n\n'
      + '**{Datum}**\n\n'
      + 'mitzuteilen, aufgeschlüsselt nach Hauptforderung, Zinsen und Kosten und unter Herausrechnung der verjährten Zinsen (§ 197 Abs. 2 BGB). Zwecks Vergleichbarkeit ist der Forderungsstand zum genannten Datum wichtig, da auf dieser Basis die Quotierung erfolgen wird. Wenn Ihnen ein Titel oder eine Lohnabtretung vorliegt, bitten wir Sie, uns hiervon eine Kopie zukommen zu lassen. Sollten noch weitere Verfahren in Ihrem Hause anhängig sein, so bitten wir ebenfalls um Mitteilung aller weiteren Forderungssalden.\n\n'
      + 'Wir bitten Sie, vorerst keine weiteren Vollstreckungsmaßnahmen in der Angelegenheit zu veranlassen. Erfahrungsgemäß dauert es einige Zeit, bis uns alle relevanten Daten vorliegen. Sobald dies der Fall ist, kommen wir unaufgefordert wieder auf Sie zu. Für Ihre Antwort bis zum\n\n'
      + '**{Frist}**\n\n'
      + 'wären wir Ihnen dankbar.\n\n'
      + 'Mit freundlichen Grüßen\n\n\n{Berater}',
  },
  erstRegel: {
    betreff: 'Forderungsaufstellung – {Mandant}, geb. {Geburtsdatum} – Ihr Zeichen: {Aktenzeichen}',
    text: 'Sehr geehrte Damen und Herren,\n\n'
      + 'wir vertreten {Mandant}, {Mandant-Anschrift}. Eine Vollmacht ist beigefügt.\n\n'
      + '{Mandant} ist zahlungsunfähig und beabsichtigt, in naher Zukunft einen Antrag auf Eröffnung des Insolvenzverfahrens zu stellen.\n\n'
      + 'Für das Verzeichnis der Gläubiger und ihrer Forderungen, das dem Antrag beizufügen ist (§ 13 Abs. 1 InsO), bitten wir Sie, uns bis zum {Frist} den aktuellen Stand Ihrer Forderungen mitzuteilen – aufgegliedert nach Hauptforderung, Zinsen und Kosten. Bitte teilen Sie uns dabei auch mit, ob die Forderung tituliert ist und ob Sicherheiten bestehen.\n\n'
      + 'Wir bitten Sie, den Schriftverkehr in dieser Sache ausschließlich mit uns zu führen.\n\n'
      + 'Mit freundlichen Grüßen\n\n\n{Berater}\n{Büro}',
  },
  erinnerung: {
    betreff: 'Erinnerung: Forderungsaufstellung – {Mandant}, geb. {Geburtsdatum} – Ihr Zeichen: {Aktenzeichen}',
    text: 'Sehr geehrte Damen und Herren,\n\n'
      + 'mit Schreiben vom {Erstschreiben} hatten wir Sie um eine Aufstellung Ihrer Forderungen gegen {Mandant}, {Mandant-Anschrift}, gebeten. Eine Antwort liegt uns bisher nicht vor.\n\n'
      + 'Wir bitten Sie nochmals, uns die Aufstellung bis zum {Frist} zu übersenden – aufgegliedert nach Hauptforderung, Zinsen und Kosten. Andernfalls nehmen wir Ihre Forderung nach dem uns bekannten Stand in das Verzeichnis auf.\n\n'
      + 'Mit freundlichen Grüßen\n\n\n{Berater}\n{Büro}',
  },
  plan: {
    betreff: '{Gläubiger} gegen {Mandant} | Außergerichtlicher Einigungsversuch im Rahmen der Insolvenzordnung (InsO)',
    text: 'Sehr geehrte Damen und Herren,\n\n'
      + 'mittlerweile liegen uns alle relevanten Daten vor, so dass wir Ihnen nun einen außergerichtlichen Einigungsvorschlag unterbreiten können:\n\n'
      + '{Kurzname} ist bei Ihnen mit insgesamt {Forderung} verschuldet.\n\n'
      + 'Die familiäre und wirtschaftliche Situation stellt sich wie folgt dar:\n\n'
      + '{Kurzname} ist {Alter}{Familie}. {Kurzname} {Einkommen}.\n\n'
      + '**{Pfändbar-Satz}**\n\n'
      + '{Kurzname} möchte ein Insolvenzverfahren vermeiden. Wir unterbreiten Ihnen folgendes Vergleichsangebot:\n\n'
      + '{Angebot}\n\n'
      + 'Für Ihre Entscheidung geben wir zu bedenken, dass im gerichtlichen Verfahren geringere Beträge zur Verteilung kommen, als von uns jetzt angeboten werden. Auch hier wird eine Veränderung der pfändbaren Beträge entsprechend berücksichtigt. Allerdings werden dann hiervon die Gerichtskosten sowie die Kosten des Insolvenzverwalters in Abzug gebracht. Im gerichtlichen Verfahren sind Sie somit aller Voraussicht nach schlechter gestellt.\n\n'
      + 'Wir bitten Sie daher im Interesse aller Beteiligten um Ihre Zustimmung zu unserem Vergleichsvorschlag bis spätestens zum\n\n'
      + '**{Frist}**\n\n'
      + 'Sollten Sie noch Fragen haben, stehen wir Ihnen gerne zur Verfügung.\n\n'
      + 'Mit freundlichen Grüßen\n\n\n{Berater}',
  },
};
// Fruehere Mustertexte: Steht einer davon unveraendert in den Einstellungen, tritt das neue Muster an seine Stelle. Eigene Texte bleiben.
const BRIEF_FRUEHER = {
  erstVerbraucher: {
    betreff: 'Forderungsaufstellung – {Mandant}, geb. {Geburtsdatum} – Ihr Zeichen: {Aktenzeichen}',
    text: 'Sehr geehrte Damen und Herren,\n\n'
      + 'wir vertreten {Mandant}, {Mandant-Anschrift}. Eine Vollmacht ist beigefügt.\n\n'
      + '{Mandant} ist zahlungsunfähig und beabsichtigt, in naher Zukunft einen Antrag auf Eröffnung des Insolvenzverfahrens zu stellen. Zuvor soll eine außergerichtliche Einigung mit allen Gläubigern auf der Grundlage eines Plans versucht werden (§ 305 Abs. 1 Nr. 1 InsO).\n\n'
      + 'Zur Vorbereitung des Forderungsverzeichnisses bitten wir Sie gemäß § 305 Abs. 2 Satz 2 InsO, uns bis zum {Frist} eine schriftliche Aufstellung Ihrer Forderungen zu übersenden – aufgegliedert nach Hauptforderung, Zinsen und Kosten. Bitte teilen Sie uns dabei auch mit, ob die Forderung tituliert ist und ob Sicherheiten bestehen, und fügen Sie Kopien vorhandener Titel bei.\n\n'
      + 'Wir bitten Sie, den Schriftverkehr in dieser Sache ausschließlich mit uns zu führen und bis zum Abschluss der Verhandlungen von Vollstreckungsmaßnahmen abzusehen.\n\n'
      + 'Mit freundlichen Grüßen\n\n\n{Berater}\n{Büro}',
  },
  plan: {
    betreff: 'Schuldenbereinigungsplan – {Mandant}, geb. {Geburtsdatum} – Ihr Zeichen: {Aktenzeichen}',
    text: 'Sehr geehrte Damen und Herren,\n\n'
      + 'in der Schuldenangelegenheit {Mandant}, {Mandant-Anschrift}, unterbreiten wir Ihnen den folgenden Vorschlag zur außergerichtlichen Schuldenbereinigung.\n\n'
      + 'Die Verbindlichkeiten betragen insgesamt {Gesamtschulden} bei {Gläubigerzahl} Gläubigern. Ihre Forderung ist mit {Forderung} berücksichtigt.\n\n'
      + '{Angebot}\n\n'
      + 'Mit Erfüllung des Plans erlassen die Gläubiger die verbleibenden Forderungen. Die Einzelheiten ergeben sich aus dem beigefügten Schuldenbereinigungsplan.\n\n'
      + 'Wir bitten Sie, uns bis zum {Frist} mitzuteilen, ob Sie dem Plan zustimmen. Der Plan kommt zustande, wenn alle Gläubiger zustimmen. Geht bis zu diesem Tag keine Antwort ein, werten wir dies als Ablehnung. Kommt keine Einigung zustande, wird {Mandant} die Eröffnung des Insolvenzverfahrens mit Restschuldbefreiung beantragen.\n\n'
      + 'Mit freundlichen Grüßen\n\n\n{Berater}\n{Büro}',
  },
};
const BRIEF_ARTEN = [['erstVerbraucher', 'Erstschreiben – Verbraucherinsolvenz'], ['erstRegel', 'Erstschreiben – Regelinsolvenz'], ['erinnerung', 'Erinnerung, wenn keine Antwort kommt'],
  ['plan', 'Zweitschreiben – Angebot mit Schuldenbereinigungsplan']];
const PLATZHALTER = ['Mandant', 'Kurzname', 'Geboren', 'Geburtsdatum', 'Mandant-Anschrift', 'Gläubiger', 'Aktenzeichen', 'Forderung', 'Frist', 'Datum', 'Erstschreiben', 'Unser-Zeichen', 'Berater', 'Unterschrift', 'Büro',
  'Angebot', 'Alter', 'Familie', 'Einkommen', 'Pfändbar-Satz', 'Rate', 'Nummer', 'Laufzeit-Text', 'Verhältnisse', 'Pfändbar', 'Quote', 'Ihre-Rate', 'Ihr-Betrag', 'Gesamtschulden', 'Gläubigerzahl', 'Laufzeit', 'Planbeginn'];
const BRIEF_NAME = { erst: ['Erstschreiben', 'Erstschreiben'], erinnerung: ['Erinnerung', 'Erinnerungen'], plan: ['Zweitschreiben', 'Zweitschreiben'] };
const BRIEF_FELD = { erst: 'erst', erinnerung: 'erinnerung', plan: 'zweit' };
// Antwortfrist: Vorgabe 21 Tage; die fruehere Vorgabe 14 wird einmal umgestellt (frist21 merkt das), eine eigene Zahl bleibt
const briefe = () => { const b = (S.einst.briefe ??= {}); const gl = (x, y) => String(x || '').replace(/\r/g, '').trim() === y.trim(); for (const k of Object.keys(BRIEF_FRUEHER)) if (b[k] && gl(b[k].text, BRIEF_FRUEHER[k].text) && gl(b[k].betreff, BRIEF_FRUEHER[k].betreff)) delete b[k]; if (!b.frist21) { if (b.fristTage === '14' || b.fristTage === 14) b.fristTage = '21'; b.frist21 = true; } return ergaenze(b, BRIEF_STANDARD); };

// Tage als JJJJ-MM-TT in Ortszeit
const isoTag = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const heute = () => isoTag(new Date());
const tagVon = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const fristTage = () => { const n = parseInt(briefe().fristTage, 10); return n >= 1 && n <= 180 ? n : 21; };
// Fristende: so viele Tage nach dem Schreiben; faellt es auf ein Wochenende, gilt der Montag
function fristNach(iso) {
  const d = tagVon(iso);
  if (!d) return '';
  d.setDate(d.getDate() + fristTage());
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return isoTag(d);
}
function glStand(g) {
  if (g.antwort) return { z: 'antwort', text: 'Antwort liegt vor' };
  const letztes = g.erinnerung || g.erst;
  if (!letztes) return { z: 'offen', text: 'noch nicht angeschrieben' };
  const frist = fristNach(letztes), rest = Math.round((tagVon(frist) - tagVon(heute())) / 864e5);
  if (rest < 0) return { z: 'faellig', frist, text: g.erinnerung ? 'trotz Erinnerung keine Antwort' : `Frist abgelaufen am ${Z.datum(frist)}` };
  return { z: 'wartet', frist, text: `Frist bis ${Z.datum(frist)}` + (rest === 0 ? ' (heute)' : (rest <= 3 ? ` (noch ${rest} ${rest === 1 ? 'Tag' : 'Tage'})` : '')) };
}
const glStaende = (a) => Z.glListe(a).map((g) => Object.assign(glStand(g), { g }));
const glMitAnschrift = (g) => !!(String(g.name || '').trim() && (briefEmpfaenger(g).length >= 3));
// Kurzfassung fuer die Uebersicht aller Akten
function briefKurz(a) {
  const st = glStaende(a), n = (z) => st.filter((x) => x.z === z).length;
  if (!st.length || n('offen') === st.length) return '';
  const faellig = n('faellig');
  return `<div class="klein brief-kurz${faellig ? ' faellig' : ''}">${n('antwort')} von ${st.length} Antworten${faellig ? ` · ${faellig === 1 ? '1 Frist' : faellig + ' Fristen'} abgelaufen` : ''}</div>`;
}

// Tritt ein Inkassobuero oder eine Kanzlei mit Anschrift fuer den Glaeubiger auf, geht der Brief dorthin
function briefEmpfaenger(g) {
  const v = vTeile(g);
  if (v.name && v.strasse && v.plz && v.ort && !istPostfach(v.strasse)) return [v.name, v.strasse, (v.plz + ' ' + v.ort).trim()];
  return [g.name, g.strasse, Z.plzOrt(g)].map((x) => String(x || '').trim()).filter(Boolean);
}
// Zeichen für ein Schreiben: geht es an den Vertreter, steht dessen Aktenzeichen vorn
const zeichenVon = (g, anVertreter) => [anVertreter ? g.vertreterAz : '', g.az].map((x) => String(x || '').trim()).filter((x, i, l) => x && l.indexOf(x) === i).join(', ');
function briefFuer(a, g, art) {
  const b = briefe(), kz = kopfGewaehlt(a) || S.einst.kanzlei || {}, mitBogen = hatBogen(kz);
  const vorlage = art === 'plan' ? b.plan : (art === 'erinnerung' ? b.erinnerung : (a.verfahren === 'regel' || a.verfahren === 'kapital' || firmaName(a) ? b.erstRegel : b.erstVerbraucher));
  const pr = art === 'plan' ? planRechnung(a) : null, brieftext = pr ? planText(a, vorlage.text) : vorlage.text;
  const empfaenger = briefEmpfaenger(g), anVertreter = empfaenger[0] !== String(g.name || '').trim();
  const werteP = {
    'mandant': firmaName(a) || Z.voll(a.person), 'geburtsdatum': firmaName(a) ? '' : Z.datum(a.person.geburtsdatum),
    'mandant-anschrift': firmaName(a) ? Z.zeile(a.firma.strasse, Z.plzOrt(a.firma)) : Z.zeile(a.person.strasse, Z.plzOrt(a.person)),
    'gläubiger': g.name || '', 'aktenzeichen': zeichenVon(g, anVertreter), 'forderung': Z.glSumme(g) ? Z.eur(Z.glSumme(g)) + ' EUR' : '',
    'frist': Z.datum(fristNach(heute())), 'datum': Z.datum(heute()), 'erstschreiben': Z.datum(g.erst), 'unser-zeichen': a.az || '',
    'berater': kz.berater || '', 'büro': kz.name || '', 'unterschrift': unterschriftVon(kz),
    'kurzname': firmaName(a) || (anredeVon(a) ? `${anredeVon(a) === 'frau' ? 'Frau' : 'Herr'} ${String(a.person.name || '').trim()}` : Z.voll(a.person)),
    'geboren': !firmaName(a) && a.person.geburtsdatum ? ', geb. am ' + Z.datum(a.person.geburtsdatum) + ',' : '',
  };
  if (pr) Object.assign(werteP, planWerte(a, pr, g));
  const setzeEin = (t) => String(t || '').replace(/\{([^{}\n]{2,30})\}/g, (alles, k) => (k.trim().toLowerCase() in werteP ? werteP[k.trim().toLowerCase()] : alles));
  // Angaben, die in dieser Akte fehlen, sollen keine Reste hinterlassen ("geb.  –", "Ihr Zeichen: " am Ende)
  const betreff = setzeEin((mitBogen && art === 'plan' && planKopf(a, kz)) || vorlage.betreff).replace(/,?\s*geb\.\s*(?=\s[–-]|$)/, '').replace(/\s*[–-]\s*Ihr Zeichen:\s*$/, '').replace(/\s{2,}/g, ' ').trim();
  const kopf = [kz.name, kz.strasse, kz.plzOrt, kz.telefon ? 'Telefon ' + kz.telefon : '', kz.email].filter((x) => String(x || '').trim());
  return {
    absender: kopf,
    ruecksende: [kz.name, kz.strasse, kz.plzOrt].filter(Boolean).join(' · '),
    empfaenger,
    angaben: [['Unser Zeichen', a.az], ['Ihr Zeichen', zeichenVon(g, anVertreter)], ['Datum', Z.datum(heute())], ['Ansprechpartner/in', kz.berater]],
    betreff: betreff + (anVertreter ? ` – Gläubiger: ${g.name}` : ''),
    text: setzeEin(mitBogen ? bogenText(brieftext) : brieftext).replace(/[ \t]+\n/g, '\n').trim(),
    fuss: [kz.name, kz.strasse, kz.plzOrt].filter(Boolean).join(' · '),
    anlage: pr ? planTabelle(a, pr) : undefined,
    ...bueroBild(a, g, betreff, anVertreter),
    ...(mitBogen ? glBogen(a, g, kz, betreff, anVertreter) : {}),
  };
}
// Eine Gesellschaft hat weder Alter, Familie noch einen pfändbaren Betrag nach § 850c ZPO: Diese Absätze des Zweitschreibens fallen bei GmbH und UG weg
function planText(a, text) {
  if (!istKapital(a)) return text;
  const teile = String(text || '').replace(/\r/g, '').split(/(\n{2,})/), weg = /\{\s*(?:alter|familie|einkommen|pfändbar|pfändbar-satz|verhältnisse)\s*\}|^Die familiäre und wirtschaftliche Situation/i;
  return teile.filter((_, i) => !weg.test(teile[i - (i % 2)])).join('')
    .replace('Auch hier wird eine Veränderung der pfändbaren Beträge entsprechend berücksichtigt. Allerdings werden dann hiervon', 'Dort werden hiervon');
}
// Dasselbe Schreiben auf dem eigenen Briefbogen des Anwalts: die Zeichen und der Schuldner stehen als Zeilen über dem Betreff
function glBogen(a, g, kz, betreff, anVertreter) {
  const az = zeichenVon(g, anVertreter), wer = firmaName(a) || Z.voll(a.person);
  const ohneAz = az ? betreff.replace(new RegExp('\\s*[–-]\\s*Ihr Zeichen:\\s*' + az.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '').trim() : betreff;
  return {
    kopf: undefined, bogen: bogenVon(kz), ruecksende: bogenAbsender(kz), datum: bogenDatum(kz, Z.datum(heute())),
    angaben: [['Mein Aktenzeichen', a.az], ['Ihr Aktenzeichen', az], ['Schuldner/in', wer], ['Gläubiger', anVertreter ? g.name : '']],
    betreff: ohneAz.split(/\s+\|\s+/).join('\n'),
    mailbetreff: [ohneAz.split(/\s+\|\s+/).join(' '), ohneAz.includes(wer) ? '' : wer, az ? 'Az.: ' + az : ''].filter(Boolean).join(' – '),
  };
}
// Briefbild des Bueros fuer die Anschreiben an Glaeubiger: Name gross links, Angaben des Bueros rechts, Datum rechts,
// Betreff mit Aktenzeichen des Glaeubigers darunter, unten Sprechzeiten und Bankverbindung (server.py: _brief_buero)
// Was dem Briefkopf des Bueros noch fehlt, damit er wie die Vorlage aussieht
function kopfLuecken() {
  const kz = S.einst.kanzlei || {}, r = rechnungEinst();
  return [!kz.zusatz && 'Zusatz unter dem Namen', !kz.qualifikation && 'Berufsbezeichnungen', !kz.telefon && 'Telefon', !kz.telefax && 'Telefax', !kz.email && 'E-Mail', !kz.web && 'Internetseite', !kz.sprechzeiten && 'Sprechzeiten', !r.steuernr && 'Steuernummer', !r.bank && 'Bank', !r.iban && 'IBAN', !r.bic && 'BIC'].filter(Boolean);
}
function bueroBild(a, g, betreff, anVertreter) {
  const wahl = kopfGewaehlt(a);          // in der Akte gewaehlter Rechtsanwalt: sein Briefkopf und seine Bankverbindung
  const kz = wahl || S.einst.kanzlei || {}, r = wahl ? { bank: wahl.bank, iban: wahl.iban, bic: wahl.bic } : rechnungEinst(), sauber = (l) => l.map((x) => String(x || '').trim()).filter(Boolean);
  const az = zeichenVon(g, anVertreter);
  // steht das Zeichen des Glaeubigers schon im Betreff, kommt es in die Zeile darunter
  const ohneAz = az ? betreff.replace(new RegExp('\\s*[–-]\\s*Ihr Zeichen:\\s*' + az.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '').trim() : betreff;
  return {
    kopf: {
      name: kz.name || '', zusatz: kz.zusatz || '',
      rechts: [sauber([...String(kz.qualifikation || '').split(/[;\n]|,\s+/), kz.berater, r.steuernr ? 'St.-Nr.: ' + r.steuernr : '']),
        sauber([kz.strasse, kz.plzOrt, kz.telefon ? 'Tel.:  ' + kz.telefon : '', kz.telefax ? 'Fax:  ' + kz.telefax : '', kz.email ? 'E-Mail: ' + kz.email : '', kz.web ? 'Web:  ' + kz.web : ''])],
      sprechzeiten: kz.sprechzeiten ? 'Sprechzeiten  ' + String(kz.sprechzeiten).replace(/^Sprechzeiten:?\s*/i, '') : '',
      bank: r.iban ? sauber(['Bankverbindung:  ' + sauber([r.bank, r.inhaber && r.inhaber !== kz.name ? 'Kontoinhaber ' + r.inhaber : '']).join('    '), sauber(['IBAN ' + r.iban, r.bic ? 'BIC ' + r.bic : '']).join('    ')]) : [],
    },
    ruecksende: sauber([kz.name, kz.strasse, kz.plzOrt]).join(', '),
    angaben: [['Datum', Z.datum(heute())]],
    betreff: sauber([ohneAz.split(/\s+\|\s+/)[0], anVertreter ? 'Gläubiger: ' + g.name : '', az ? 'Az.: ' + az.split(/\s*(?:[,;]|\s\/\s|\s+und\s+|\s+u\.\s+)\s*/).filter(Boolean).join(' u. ') : '', ...ohneAz.split(/\s+\|\s+/).slice(1)]).join('\n'),
  };
}
const briefDatei = (a, text) => `${dateiBasis(a)}_${text}`.replace(/[\\/:*?"<>|]/g, '-');

function tabAnschreiben(a) {
  const st = glStaende(a), n = (z) => st.filter((x) => x.z === z).length;
  const kz = gbBuero(a);
  if (!st.length) return `<div class="karte leer-hinweis"><b>Noch keine Gläubiger erfasst</b>Sobald Gläubiger in der Akte stehen, lassen sich hier die Anschreiben erzeugen und die Antworten verfolgen.
    <p><a class="knopf haupt" href="#/akte/${a.id}/glaeubiger">Zu den Gläubigern</a></p></div>`;
  const neu = st.filter((x) => x.z === 'offen'), neuMit = neu.filter((x) => glMitAnschrift(x.g));
  const mahnen = st.filter((x) => x.z === 'faellig' && !x.g.erinnerung && glMitAnschrift(x.g));
  const angeschrieben = st.length - neu.length, antworten = n('antwort');
  const tag = (g, i, k, was) => `<input type="date" class="tagfeld" data-p="glaeubiger.${i}.${k}" data-neu="1" value="${esc(g[k] || '')}" aria-label="${was} – ${esc(g.name)}">`;
  const zeilen = st.map((x) => {
    const g = x.g, i = a.glaeubiger.indexOf(g), emp = briefEmpfaenger(g), mit = glMitAnschrift(g);
    const art = x.z === 'offen' || (x.z === 'wartet' && !g.erinnerung) ? 'erst' : 'erinnerung';     // solange die erste Frist laeuft: Erstschreiben erneut drucken
    const anschrift = mit ? (emp[0] !== String(g.name || '').trim() ? 'über ' : '') + emp.slice(emp[0] === String(g.name || '').trim() ? 1 : 0).join(', ') : 'Anschrift fehlt';
    return `<tr>
      <td><b>${i + 1}. ${esc(g.name || 'ohne Namen')}</b><div class="klein${mit ? '' : ' fehlt'}">${esc(anschrift)}${g.email ? ' · ' + esc(g.email) : ''}</div></td>
      <td class="r">${Z.eur(Z.glSumme(g)) || '0,00'} €</td>
      <td>${tag(g, i, 'erst', 'Erstschreiben am')}</td><td>${tag(g, i, 'erinnerung', 'Erinnerung am')}</td><td>${tag(g, i, 'antwort', 'Antwort am')}</td>
      <td>${x.z === 'antwort' && a.eingang.some((e) => pruefZiel(a, e) === i) ? `<a class="marke-brief wartet" href="#/akte/${a.id}/glaeubiger" title="Das Antwortschreiben ist gelesen – unter Gläubiger prüfen und übernehmen">Antwort da – Betrag prüfen</a>`
        : `<span class="marke-brief ${x.z}">${esc(x.z === 'antwort' && briefeVon(g).some((b) => b.datum && g.erst && b.datum >= g.erst && briefSumme(b)) ? 'Antwort da – Betrag neu erfasst' : x.text)}</span>`}${x.z === 'antwort' && g.antwortPost ? `<div class="klein">per E-Mail von ${esc(g.antwortPost.von)}</div>` : ''}</td>
      <td class="brief-knoepfe">${x.z === 'antwort' ? '' : `<button class="knopf klein" data-act="briefEinzel" data-i="${i}" data-art="${art}" ${mit ? '' : 'disabled'} title="${art === 'erst' ? 'Erstschreiben' : 'Erinnerung'} als PDF ansehen – ändert nichts an der Akte">${art === 'erst' ? 'Brief' : 'Erinnerung'}</button>${g.email ? `<button class="knopf klein" data-act="briefMail" data-i="${i}" data-art="${art}" ${mit ? '' : 'disabled'} title="E-Mail-Entwurf mit dem Brief als PDF im Anhang – öffnet sich im Mailprogramm, versendet wird dort">E-Mail</button>` : ''}${postKnopfEinzel(g, i, art, !mit)}`}</td>
    </tr>`;
  }).join('');
  const hinweise = [
    !a.verfahren && !firmaName(a) ? `<div class="hinweisbox">Die <a href="#/akte/${a.id}/person">Verfahrensart</a> ist noch nicht gewählt. Bis dahin wird der Brieftext für die Privatinsolvenz verwendet.</div>` : '',
    !kopfGewaehlt(a) && kopfLuecken().length ? `<div class="hinweisbox">Für den vollständigen Briefkopf fehlt in den <a href="#/einstellungen">Einstellungen</a> noch: ${esc(kopfLuecken().join(', '))}.</div>` : '',
    !(kz.name && kz.strasse && kz.plzOrt) ? '<div class="hinweisbox">Für den Briefkopf fehlen Name und Anschrift des Büros – bitte unter <a href="#/einstellungen">Einstellungen</a> eintragen.</div>' : '',
    neu.length > neuMit.length ? `<div class="hinweisbox">${neu.length - neuMit.length} Gläubiger ohne vollständige Anschrift – für sie kann noch kein Brief erzeugt werden. <a href="#/akte/${a.id}/glaeubiger">Anschrift ergänzen</a></div>` : '',
  ].join('');
  const stummGl = st.filter((x) => x.z === 'faellig'), planBereit = angeschrieben === st.length && !n('wartet') && !neu.length;
  const weiter = (stummGl.length ? `<div class="infobox">${stummGl.length === 1 ? 'Ein Gläubiger hat' : stummGl.length + ' Gläubiger haben'} in der Frist nicht geantwortet. Für sie gilt weiter der Betrag aus dem eingelesenen Schreiben – er steht schon in der Gläubigerliste und im Plan.</div>` : '')
    + (planBereit ? `<div class="infobox">Alle Fristen sind abgelaufen oder beantwortet. Als Nächstes geht der Schuldenbereinigungsplan an die Gläubiger. <a class="knopf haupt klein" href="#/akte/${a.id}/plan">Zum Plan</a></div>` : '');
  gbAkte(a);
  const anredeFeld = `<div class="raster" style="margin-bottom:12px">${a.verfahren === 'verbraucher' && !firmaName(a) ? anredeWahl(a, 'Anrede des Mandanten im Brief', 3) : ''}${kopfFeld(a, 6)}<div class="f b3" style="align-self:end;display:flex;gap:8px"><button type="button" class="knopf" data-act="kopfBearbeiten" style="flex:1" title="Den gewählten Rechtsanwalt in den Einstellungen ändern">Bearbeiten</button><button type="button" class="knopf" data-act="kopfAnlegen" style="flex:1" title="Einen weiteren Rechtsanwalt anlegen">＋ Neu</button></div></div>`;
  return hinweise + weiter + anredeFeld + eingangKasten(a) + `<div class="summenzeile">
      <div><span>Angeschrieben</span><b>${angeschrieben} von ${st.length}</b></div>
      <div><span>Antworten</span><b>${antworten} von ${st.length}</b></div>
      <div><span>Frist läuft</span><b>${n('wartet')}</b></div>
      <div class="${n('faellig') ? 'warn' : ''}"><span>Frist abgelaufen</span><b>${n('faellig')}</b></div>
      <span style="flex:1"></span>
      ${mahnen.length ? `<button class="knopf${neuMit.length ? '' : ' haupt'}" data-act="briefAlle" data-art="erinnerung">${mahnen.length === 1 ? '1 Erinnerung' : mahnen.length + ' Erinnerungen'} erzeugen</button>` : ''}
      ${neuMit.length ? `<button class="knopf haupt" data-act="briefAlle" data-art="erst">${neuMit.length === 1 ? '1 Erstschreiben' : neuMit.length + ' Erstschreiben'} erzeugen</button>` : ''}
      ${postKnopfAlle(a, 'erinnerung')}${postKnopfAlle(a, 'erst')}
    </div>
    <div class="balken brief-balken" title="${antworten} von ${st.length} Gläubigern haben geantwortet"><i style="width:${Math.round(100 * antworten / st.length)}%"></i></div>
    <section class="karte tabelle"><div class="tabelle-rahmen"><table class="liste briefliste">
      <thead><tr><th>Gläubiger</th><th class="r">Forderung</th><th>Erstschreiben</th><th>Erinnerung</th><th>Antwort</th><th>Stand</th><th></th></tr></thead>
      <tbody>${zeilen}</tbody></table></div></section>
    <p class="pruef-fuss">„Erzeugen“ erstellt alle Briefe als ein PDF zum Drucken – ${esc(Z.label(VERFAHREN, a.verfahren || 'regel'))}, Antwortfrist ${fristTage()} Tage – und trägt das heutige Datum ein. Jedes Datum lässt sich in der Tabelle ändern oder löschen.
      Wird ein Antwortschreiben unter <a href="#/akte/${a.id}/glaeubiger">Gläubiger</a> eingelesen und dem Gläubiger zugeordnet, wird die Antwort automatisch vermerkt. Brieftexte und Frist: <a href="#/einstellungen">Einstellungen</a>.</p>${postHinweis()}`;
}

Object.assign(aktionen, {
  async briefEinzel(b) {
    const a = aktuelleAkte(), g = a.glaeubiger[+b.dataset.i];
    const r = await api('POST', '/api/brief/pdf', { briefe: [briefFuer(a, g, b.dataset.art)] });
    herunterladen(await r.blob(), briefDatei(a, `${BRIEF_NAME[b.dataset.art][0]}_${g.name}`) + '.pdf');
  },
  async briefMail(b) {
    const a = aktuelleAkte(), g = a.glaeubiger[+b.dataset.i], brief = briefFuer(a, g, b.dataset.art), kz = gbBuero(a);
    const name = `${BRIEF_NAME[b.dataset.art][0]}_${g.name}`;
    const mailtext = 'Sehr geehrte Damen und Herren,\n\nbitte beachten Sie unser Schreiben im Anhang.\n\nMit freundlichen Grüßen\n\n'
      + [kz.berater, kz.name].filter(Boolean).join('\n');
    const r = await api('POST', '/api/brief/eml', { an: String(g.email || '').trim(), von: kz.email || '', brief, mailtext, anhang: name });
    herunterladen(await r.blob(), briefDatei(a, 'E-Mail_' + g.name) + '.eml');
    toast('E-Mail-Entwurf heruntergeladen. Datei öffnen, Vollmacht anhängen und im Mailprogramm absenden.');
  },
  async briefAlle(b) {
    const a = aktuelleAkte(), art = b.dataset.art, feldName = BRIEF_FELD[art];
    const wer = art === 'plan' ? planOffen(a)
      : glStaende(a).filter((x) => (art === 'erst' ? x.z === 'offen' : x.z === 'faellig' && !x.g.erinnerung) && glMitAnschrift(x.g)).map((x) => x.g);
    if (!wer.length) return;
    if (art === 'plan') { const f = planFehler(planRechnung(a)); if (f) return toast(f, true); }
    b.disabled = true;
    try {
      await jetztSpeichern();
      const r = await api('POST', '/api/brief/pdf', { briefe: wer.map((g) => briefFuer(a, g, art)) });
      herunterladen(await r.blob(), briefDatei(a, BRIEF_NAME[art][1] + '_' + heute()) + '.pdf');
      const tag = heute();
      wer.forEach((g) => { g[feldName] = tag; });
      const vorher = a.einigung.plan, jetzt = art === 'plan' ? planMerken(a) : null;
      speichereAkte(a);
      if (aktuelleAkte() === a) zeichne();
      toast(`${wer.length} ${BRIEF_NAME[art][wer.length === 1 ? 0 : 1]} erzeugt und mit heutigem Datum vermerkt.`, false, { text: 'Rückgängig', aktion() {
        wer.forEach((g) => { if (g[feldName] === tag) g[feldName] = ''; });
        if (jetzt && a.einigung.plan === jetzt) { if (vorher) a.einigung.plan = vorher; else delete a.einigung.plan; }
        speichereAkte(a);
        if (aktuelleAkte() === a) zeichne();
        this.closest('div').remove();
      } });
    } finally { b.disabled = false; }
  },
  briefMuster(b) {
    const art = b.dataset.art;
    if (!confirm(`Den Mustertext für „${Z.label(BRIEF_ARTEN, art)}“ wiederherstellen?\n\nIhre Änderungen an Betreff und Text dieses Briefs gehen verloren.`)) return;
    briefe()[art] = JSON.parse(JSON.stringify(BRIEF_STANDARD[art]));
    K.speichern(); zeichne();
  },
});

// ---------------------------------------------------------------- Post an den Mandanten nach dem Erstgespraech
// Rechnung, Glaeubigerliste zum Abgleichen neuer Post, Kopie der Vollmacht und ein Anschreiben zum weiteren Ablauf.
const MANDANT_STANDARD = {
  info: {
    betreff: 'Ihr Entschuldungsverfahren – so geht es weiter',
    text: 'Guten Tag {Mandant},\n\n'
      + 'vielen Dank für das Gespräch. Wir haben Ihre Angelegenheit übernommen. So geht es jetzt weiter:\n\n'
      + '1. Wir schreiben alle Ihre Gläubiger an und bitten sie, uns den aktuellen Stand ihrer Forderungen mitzuteilen. Dafür haben die Gläubiger {Frist-Tage} Tage Zeit.\n\n'
      + '2. Danach erstellen wir einen Schuldenbereinigungsplan und schicken ihn an alle Gläubiger. Die Gläubiger haben wieder {Frist-Tage} Tage Zeit, zuzustimmen oder abzulehnen.\n\n'
      + '3. Kommt keine Einigung zustande, stellen wir für Sie den Insolvenzantrag mit dem Antrag auf Restschuldbefreiung.\n\n'
      + 'Bitte beachten Sie:\n\n'
      + '– Beigefügt ist die Liste Ihrer Gläubiger, wie sie uns bisher bekannt sind ({Gläubigerzahl} Gläubiger). Bitte vergleichen Sie jede Post, die Sie noch erhalten, mit dieser Liste. Steht der Gläubiger schon darauf, müssen Sie uns das Schreiben nicht mehr schicken. Steht er nicht darauf, senden Sie uns das Schreiben bitte unverzüglich zu.\n\n'
      + '– Bitte treffen Sie ohne Rücksprache mit uns keine Vereinbarungen mit einzelnen Gläubigern und leisten Sie keine Zahlungen an einzelne Gläubiger.\n\n'
      + '– Teilen Sie uns bitte sofort mit, wenn sich Ihre Anschrift, Ihre Arbeit, Ihr Einkommen oder Ihr Familienstand ändert.\n\n'
      + 'Außerdem erhalten Sie unsere Rechnung und eine Kopie der von Ihnen unterschriebenen Vollmacht.\n\n'
      + 'Mit freundlichen Grüßen\n\n\n{Berater}\n{Büro}',
  },
  liste: {
    betreff: 'Ihre Gläubigerliste – Stand {Datum}',
    text: 'Guten Tag {Mandant},\n\n'
      + 'auf der folgenden Seite finden Sie alle Gläubiger, die uns bisher bekannt sind: {Gläubigerzahl} Gläubiger mit zusammen {Gesamtschulden}.\n\n'
      + 'Bitte vergleichen Sie jede Post, die Sie noch erhalten, mit dieser Liste:\n\n'
      + '– Der Gläubiger steht schon auf der Liste: Sie müssen uns das Schreiben nicht mehr schicken.\n\n'
      + '– Der Gläubiger steht nicht auf der Liste: Bitte senden Sie uns das Schreiben unverzüglich zu.\n\n'
      + 'Mit freundlichen Grüßen\n\n\n{Berater}\n{Büro}',
  },
  rechnung: {
    betreff: 'Rechnung Nr. {Rechnungsnummer}',
    text: 'Guten Tag {Mandant},\n\n'
      + 'für unsere Tätigkeit berechnen wir Ihnen:\n\n'
      + '{Leistung}\n\n'
      + 'Rechnungsbetrag: {Rechnungsbetrag}\n'
      + '{Steuerzeile}\n\n'
      + '{Zahlung}\n\n'
      + 'Mit freundlichen Grüßen\n\n\n{Berater}\n{Büro}',
  },
  vollmacht: {
    betreff: 'Vollmacht',
    text: 'Ich, {Mandant}, geboren am {Geburtsdatum}, wohnhaft {Mandant-Anschrift},\n\n'
      + 'bevollmächtige hiermit\n\n'
      + '{Büro}, {Büro-Anschrift},\n\n'
      + 'mich in meiner Schuldenangelegenheit gegenüber allen Gläubigern, deren Vertretern und Inkassounternehmen sowie gegenüber Gerichten, Gerichtsvollziehern und Behörden zu vertreten.\n\n'
      + 'Die Vollmacht umfasst insbesondere, Auskünfte über Bestand und Höhe der Forderungen einzuholen (§ 305 Abs. 2 InsO), Verhandlungen über eine außergerichtliche Schuldenbereinigung zu führen, Erklärungen abzugeben und entgegenzunehmen sowie den Antrag auf Eröffnung des Insolvenzverfahrens vorzubereiten.\n\n'
      + 'Die Gläubiger und ihre Vertreter werden gebeten, den Schriftverkehr ausschließlich mit der Bevollmächtigten zu führen. Ich bin damit einverstanden, dass ihr alle Auskünfte zu meinen Verbindlichkeiten erteilt werden.\n\n\n\n'
      + 'Ort, Datum: ______________________________\n\n\n\n'
      + 'Unterschrift: ______________________________',
  },
};
const MANDANT_ARTEN = [['info', 'Anschreiben – so geht es weiter'], ['liste', 'Begleittext zur Gläubigerliste'], ['rechnung', 'Rechnung'], ['vollmacht', 'Vollmacht']];
const MANDANT_PLATZHALTER = ['Mandant', 'Geburtsdatum', 'Mandant-Anschrift', 'Datum', 'Unser-Zeichen', 'Berater', 'Unterschrift', 'Büro', 'Büro-Anschrift', 'Frist-Tage', 'Gläubigerzahl', 'Gesamtschulden',
  'Rechnungsnummer', 'Rechnungsbetrag', 'Leistung', 'Steuerzeile', 'Zahlung'];
const RECHNUNG_STANDARD = { betrag: '400,00', ust: '', ustHinweis: '', leistung: 'Beratung und außergerichtlicher Einigungsversuch im Entschuldungsverfahren', steuernr: '', inhaber: '', iban: '', bank: '', bic: '', naechste: '1' };
const mandantTexte = () => ergaenze((S.einst.mandant ??= {}), MANDANT_STANDARD);
const rechnungEinst = () => ergaenze((S.einst.rechnung ??= {}), RECHNUNG_STANDARD);
const mdAkte = (a) => ergaenze(a, { mandant: { rechnungNr: '', rechnungDatum: '', betrag: '', erhalten: '', erhaltenAm: '', versandt: '' } }).mandant;
const mdVollmacht = (a) => (ulVon(a).dateien || []).filter((d) => d.art === 'vollmacht').slice(-1)[0] || null;
const rechnungVorschlag = () => { const n = parseInt(rechnungEinst().naechste, 10); return `${new Date().getFullYear()}-${String(n >= 1 ? n : 1).padStart(3, '0')}`; };

function mdRechnung(a) {
  const m = mdAkte(a), r = rechnungEinst(), kt = rechnungKonto(a);
  const brutto = Z.zahl(m.betrag) ?? Z.zahl(r.betrag) ?? 0, satz = Z.zahl(r.ust) || 0;
  const netto = satz > 0 ? Math.round(brutto / (1 + satz / 100) * 100) / 100 : brutto, steuer = Math.round((brutto - netto) * 100) / 100;
  const erhalten = Math.min(brutto, Math.max(0, Z.zahl(m.erhalten) || 0)), offen = Math.round((brutto - erhalten) * 100) / 100;
  const eur = (x) => (Z.eur(x) || '0,00') + ' EUR';
  const konto = kt.eigen && !kt.iban ? '' : [kt.inhaber ? 'Kontoinhaber: ' + kt.inhaber : '', kt.iban ? 'IBAN: ' + kt.iban : '', kt.bank ? 'Bank: ' + kt.bank : ''].filter(Boolean).join('\n');
  const zweck = `Verwendungszweck: Rechnung ${m.rechnungNr || ''}`.trim();
  let zahlung;
  if (erhalten > 0 && offen <= 0) zahlung = `Den Betrag haben wir${m.erhaltenAm ? ' am ' + Z.datum(m.erhaltenAm) : ''} dankend erhalten. Die Rechnung ist damit beglichen.`;
  else zahlung = (erhalten > 0 ? `Davon haben wir${m.erhaltenAm ? ' am ' + Z.datum(m.erhaltenAm) : ''} ${eur(erhalten)} dankend erhalten. Es bleiben ${eur(offen)} offen.\n\n` : '')
    + `Bitte überweisen Sie ${erhalten > 0 ? 'den offenen Betrag' : 'den Rechnungsbetrag'} sofort${konto ? ' auf folgendes Konto:\n\n' + konto + '\n' + zweck : '.'}`;
  const steuerzeile = satz > 0 ? `Darin enthalten sind ${String(satz).replace('.', ',')} % Umsatzsteuer: ${eur(steuer)} (netto ${eur(netto)}).` : String(r.ustHinweis || '').trim();
  return { brutto, erhalten, offen, fehlt: [!m.rechnungNr && 'Rechnungsnummer', !(brutto > 0) && 'Betrag', !kt.steuernr && `Steuernummer${kt.eigen ? ' des Rechtsanwalts' : ''} (Einstellungen)`, kt.eigen && !kt.iban && 'Bankverbindung des Rechtsanwalts (Einstellungen)'].filter(Boolean),
    werte: { 'rechnungsnummer': m.rechnungNr || '', 'rechnungsbetrag': eur(brutto), 'leistung': r.leistung || '', 'steuerzeile': steuerzeile, 'zahlung': zahlung } };
}
function mandantBrief(a, art) {
  const t = mandantTexte()[art], kz = bueroFuer(a), m = mdAkte(a), p = a.person, gl = Z.glListe(a);
  const wer = firmaName(a) || Z.voll(p), anschrift = firmaName(a) ? [a.firma.strasse, Z.plzOrt(a.firma)] : [p.strasse, Z.plzOrt(p)];
  const tag = art === 'rechnung' ? (m.rechnungDatum || heute()) : heute();
  const w = Object.assign({
    'mandant': wer, 'geburtsdatum': Z.datum(p.geburtsdatum), 'mandant-anschrift': Z.zeile(...anschrift), 'datum': Z.datum(tag), 'unser-zeichen': a.az || '',
    'berater': kz.berater || '', 'büro': kz.name || '', 'unterschrift': unterschriftVon(kz), 'büro-anschrift': Z.zeile(kz.strasse, kz.plzOrt), 'frist-tage': String(fristTage()),
    'gläubigerzahl': String(gl.length), 'gesamtschulden': (Z.eur(Z.glGesamt(a)) || '0,00') + ' EUR',
  }, mdRechnung(a).werte);
  const ein = (x) => String(x || '').replace(/\{([^{}\n]{2,30})\}/g, (alles, k) => (k.trim().toLowerCase() in w ? w[k.trim().toLowerCase()] : alles));
  const kopf = [kz.name, kz.strasse, kz.plzOrt, kz.telefon ? 'Telefon ' + kz.telefon : '', kz.email].filter((x) => String(x || '').trim());
  const r = rechnungKonto(a);
  const brief = {
    absender: kopf, ruecksende: [kz.name, kz.strasse, kz.plzOrt].filter(Boolean).join(' · '),
    empfaenger: art === 'vollmacht' ? [] : [wer, ...anschrift].map((x) => String(x || '').trim()).filter(Boolean),
    angaben: art === 'vollmacht' ? [] : [['Unser Zeichen', a.az], ...(art === 'rechnung' ? [['Rechnungsnummer', m.rechnungNr], ['Rechnungsdatum', Z.datum(tag)], ['Leistungsdatum', Z.datum(tag)], ['Steuernummer', r.steuernr]] : [['Datum', Z.datum(tag)]]), ['Ansprechpartner/in', kz.berater]],
    betreff: ein(t.betreff).replace(/\s{2,}/g, ' ').trim(), text: ein(t.text).replace(/[ \t]+\n/g, '\n').trim(),
    fuss: [kz.name, kz.strasse, kz.plzOrt, art === 'rechnung' && r.steuernr ? 'Steuernummer ' + r.steuernr : ''].filter(Boolean).join(' · '),
  };
  if (hatBogen(kz)) Object.assign(brief, { bogen: bogenVon(kz), ruecksende: bogenAbsender(kz), datum: art === 'vollmacht' ? '' : bogenDatum(kz, Z.datum(tag)),
    angaben: brief.angaben.filter(([k]) => k !== 'Datum'), text: ein(bogenText(t.text)).replace(/[ \t]+\n/g, '\n').trim() });
  if (art === 'liste') brief.anlage = {
    titel: 'Gläubigerliste', unter: [Z.zeile(wer, ...anschrift), Z.zeile(a.az ? 'Aktenzeichen ' + a.az : '', 'Stand ' + Z.datum(heute()))],
    kopf: ['Nr.', 'Gläubiger', 'Vertreten durch (Inkasso, Kanzlei)', 'Aktenzeichen des Gläubigers', 'Forderung EUR'], breiten: [3, 26, 22, 14, 9], rechts: [4],
    zeilen: gl.map((g, i) => [i + 1, Z.zeile(g.name, g.strasse, Z.plzOrt(g)), vTeile(g).name || '', g.az || '', Z.eur(Z.glSumme(g)) || '0,00']),
    summe: ['', `Summe (${gl.length} Gläubiger)`, '', '', Z.eur(Z.glGesamt(a)) || '0,00'], fuss: Z.zeile(kz.name, kz.strasse, kz.plzOrt),
  };
  return brief;
}
// Was zur Post gehoert: die drei Schreiben, dahinter die unterschriebene Vollmacht aus den Unterlagen
function mandantPaket(a) {
  const vm = mdVollmacht(a), mitListe = Z.glListe(a).length > 0;
  return { briefe: ['info', ...(mitListe ? ['liste'] : []), 'rechnung'].map((k) => mandantBrief(a, k)), akte: a.id, dateien: vm ? [vm.datei] : [] };
}
function tabMandant(a) {
  const m = mdAkte(a), r = rechnungEinst(), re = mdRechnung(a), vm = mdVollmacht(a), kz = bueroFuer(a), gl = Z.glListe(a);
  const mail = String(a.person.email || '').trim();
  const punkt = (ok, titel, unter, knopf) => `<div class="md-punkt${ok ? ' ok' : ''}"><span class="md-haken" aria-hidden="true">${ok ? '✓' : ''}</span><div><b>${titel}</b><div class="klein">${unter}</div></div><span class="frei"></span>${knopf}</div>`;
  return (!(kz.name && kz.strasse && kz.plzOrt) ? '<div class="hinweisbox">Für den Briefkopf fehlen Name und Anschrift des Büros – bitte unter <a href="#/einstellungen">Einstellungen</a> eintragen.</div>' : '') +
    `<section class="karte"><h2>Rechnung<span class="hinweis">Mustertext und Bankverbindung: <a href="#/einstellungen">Einstellungen</a></span></h2>
      <div class="raster">
        ${feld('Rechnungsnummer', 'mandant.rechnungNr', { b: 3, neu: true, ph: 'z. B. ' + rechnungVorschlag() })}
        ${feld('Rechnungsdatum', 'mandant.rechnungDatum', { typ: 'date', b: 3, neu: true })}
        ${feld('Rechnungsbetrag', 'mandant.betrag', { typ: 'num', b: 2, neu: true, ph: Z.eur(Z.zahl(r.betrag)) || '0,00' })}
        ${feld('Davon schon erhalten', 'mandant.erhalten', { typ: 'num', b: 2, neu: true })}
        ${feld('erhalten am', 'mandant.erhaltenAm', { typ: 'date', b: 2, neu: true })}
      </div>
      <p class="pruef-fuss">${re.erhalten > 0 ? (re.offen > 0 ? `Offen sind noch ${Z.eur(re.offen)} €.` : 'Die Rechnung ist bezahlt.') : `Offen: ${Z.eur(re.brutto) || '0,00'} €. Bringt der Mandant das Geld zum Termin mit, hier eintragen – die Rechnung bestätigt dann den Empfang.`}
        ${m.rechnungNr ? '' : ` <button type="button" class="knopf klein" data-act="mdNummer">Nummer ${esc(rechnungVorschlag())} vergeben</button>`}</p></section>
    <section class="karte"><h2>Vollmacht</h2>
      ${vm ? `<p class="md-zeile"><span class="marke-brief antwort">unterschrieben abgelegt</span> <a href="/api/unterlagen/${a.id}/${encodeURIComponent(vm.datei)}" target="_blank" rel="noopener">${esc(vm.name)}</a> <span class="klein">vom ${esc(ulTag(vm.zeit))} – geht als Kopie an den Mandanten und als Anhang an die Gläubiger.</span></p>`
        : '<p class="md-zeile klein">Noch keine unterschriebene Vollmacht bei der Akte. Vordruck ausdrucken, unterschreiben lassen und hier einscannen oder fotografieren.</p>'}
      <p class="md-knoepfe"><button class="knopf" data-act="mdPdf" data-art="vollmacht">Vollmacht zum Unterschreiben (PDF)</button>
        <label class="knopf${vm ? '' : ' haupt'}" tabindex="0"><input type="file" id="mdVollmachtDatei" multiple accept="image/*,application/pdf,.pdf" hidden>${vm ? 'Andere' : 'Unterschriebene'} Vollmacht ablegen</label></p></section>
    <section class="karte"><h2>Post an den Mandanten<span class="hinweis">gleich nach dem Erstgespräch</span></h2>
      ${punkt(true, 'Anschreiben – so geht es weiter', 'Ablauf, Fristen und was der Mandant beachten muss', '<button class="knopf klein" data-act="mdPdf" data-art="info">PDF</button>')}
      ${punkt(gl.length > 0, 'Gläubigerliste zum Abgleichen', gl.length ? `${gl.length} Gläubiger, zusammen ${Z.eur(Z.glGesamt(a)) || '0,00'} € – damit der Mandant neue Post vergleichen kann` : `noch keine Gläubiger erfasst – <a href="#/akte/${a.id}/glaeubiger">zu den Gläubigern</a>`, `<button class="knopf klein" data-act="mdPdf" data-art="liste" ${gl.length ? '' : 'disabled'}>PDF</button>`)}
      ${punkt(!re.fehlt.length, 'Rechnung', re.fehlt.length ? 'fehlt noch: ' + esc(re.fehlt.join(', ')) : `Nr. ${esc(m.rechnungNr)} über ${Z.eur(re.brutto)} €`, '<button class="knopf klein" data-act="mdPdf" data-art="rechnung">PDF</button>')}
      ${punkt(!!vm, 'Vollmacht in Kopie', vm ? 'die unterschriebene Vollmacht aus den Unterlagen' : 'noch nicht abgelegt – wird dann automatisch beigefügt', '')}
      <div class="md-fuss">
        <button class="knopf haupt" data-act="mdAlles">Alles in einem PDF</button>
        <button class="knopf" data-act="mdMail" ${mail ? '' : 'disabled title="Beim Mandanten ist keine E-Mail-Adresse eingetragen"'}>Per E-Mail an den Mandanten</button>
        <label class="f md-versandt"><span>versandt am</span><input type="date" data-p="mandant.versandt" data-neu="1" value="${esc(m.versandt || '')}"></label>
      </div>
      <p class="pruef-fuss">${mail ? `E-Mail des Mandanten: ${esc(mail)}.` : `Für den Versand per E-Mail fehlt die E-Mail-Adresse des Mandanten (<a href="#/akte/${a.id}/person">Person &amp; Gericht</a>).`} Die Texte sind Muster und lassen sich unter <a href="#/einstellungen">Einstellungen</a> anpassen.</p></section>`;
}
Object.assign(aktionen, {
  mdNummer() {
    const a = aktuelleAkte(), m = mdAkte(a), r = rechnungEinst();
    if (m.rechnungNr) return;
    m.rechnungNr = rechnungVorschlag();
    if (!m.rechnungDatum) m.rechnungDatum = heute();
    r.naechste = String((parseInt(r.naechste, 10) || 1) + 1);
    api('PUT', '/api/einstellungen', einstZumSpeichern()).catch(() => {});
    speichereAkte(a); zeichne();
  },
  async mdPdf(b) {
    const a = aktuelleAkte(), art = b.dataset.art;
    const r = await api('POST', '/api/brief/pdf', { briefe: [mandantBrief(a, art)] });
    herunterladen(await r.blob(), briefDatei(a, { info: 'Anschreiben-Mandant', liste: 'Glaeubigerliste', rechnung: 'Rechnung_' + (mdAkte(a).rechnungNr || ''), vollmacht: 'Vollmacht' }[art]) + '.pdf');
  },
  async mdAlles(b) {
    const a = aktuelleAkte(), m = mdAkte(a);
    b.disabled = true;
    try {
      const r = await api('POST', '/api/paket/pdf', mandantPaket(a));
      herunterladen(await r.blob(), briefDatei(a, 'Post-an-Mandant_' + heute()) + '.pdf');
      if (!m.versandt) { m.versandt = heute(); speichereAkte(a); zeichne(); toast('Post für den Mandanten erzeugt und mit heutigem Datum vermerkt.'); }
    } catch (e) { toast(e.message, true); } finally { b.disabled = false; }
  },
  mandantMuster(b) {
    const art = b.dataset.art;
    if (!confirm(`Den Mustertext für „${Z.label(MANDANT_ARTEN, art)}“ wiederherstellen?\n\nIhre Änderungen an Betreff und Text gehen verloren.`)) return;
    mandantTexte()[art] = JSON.parse(JSON.stringify(MANDANT_STANDARD[art]));
    K.speichern(); zeichne();
  },
});
const alsBase64 = (d) => new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => nein(new Error('Die Datei konnte nicht gelesen werden.')); r.readAsDataURL(d); });
app.addEventListener('change', async (e) => {
  if (e.target.id !== 'mdVollmachtDatei' || !e.target.files.length) return;
  const a = aktuelleAkte(), dateien = [...e.target.files];
  e.target.value = '';
  try {
    const seiten = [];
    for (const d of dateien) seiten.push({ name: d.name, daten: await alsBase64(d) });
    await api('POST', '/api/unterlagen/ablage', { akte: a.id, art: 'vollmacht', dateien: seiten });
    await ulHolen(true);
    if ((aktuelleAkte() || {}).id === a.id) zeichne();
    toast('Vollmacht bei der Akte abgelegt.');
  } catch (err) { toast(err.message, true); }
});
function mandantKarte() {
  const t = mandantTexte();
  rechnungEinst();
  return `<section class="karte" id="mandantKarte"><h2>Post an den Mandanten<span class="hinweis">Rechnung, Vollmacht und Anschreiben nach dem Erstgespräch</span></h2>
    <div class="hinweisbox" style="margin-bottom:14px">Die Texte sind Muster. Bitte vor dem ersten Versand prüfen – vor allem die Rechnung (Betrag, Umsatzsteuer, Steuernummer) und die Vollmacht.</div>
    <div class="raster">
      ${feld('Üblicher Rechnungsbetrag', 'rechnung.betrag', { typ: 'num', b: 3 })}${feld('Umsatzsteuer in % (leer = keine)', 'rechnung.ust', { b: 3, ph: 'z. B. 19' })}${feld('Steuernummer oder USt-IdNr.', 'rechnung.steuernr', { b: 3 })}${feld('Nächste Rechnungsnummer (laufend)', 'rechnung.naechste', { b: 3 })}
      ${feld('Hinweis statt Umsatzsteuer', 'rechnung.ustHinweis', { b: 12, ph: 'z. B. Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.' })}
      ${feld('Leistung auf der Rechnung', 'rechnung.leistung', { b: 12 })}
      ${feld('Kontoinhaber', 'rechnung.inhaber', { b: 3 })}${feld('IBAN', 'rechnung.iban', { b: 4 })}${feld('Bank', 'rechnung.bank', { b: 3 })}${feld('BIC', 'rechnung.bic', { b: 2 })}
      ${kontoVon() && !kopfName(S.einst.kanzlei || {}) ? `<div class="f b12 klein">Konto und Steuernummer gelten für die Akten von ${esc(kopfName(briefkoepfe().find((k) => kopfKennung(k) === kontoVon()) || {}) || 'einem nicht mehr eingetragenen Anwalt')}. Bei den anderen Anwälten stehen auf der Rechnung deren eigene Angaben aus „Anwälte und Briefköpfe“.</div>` : ''}
      <div class="f b12 brief-platzhalter"><span>Platzhalter – werden aus der Akte ersetzt</span><div>${MANDANT_PLATZHALTER.map((p) => `<code>{${esc(p)}}</code>`).join(' ')}</div></div></div>
    ${MANDANT_ARTEN.map(([k, titel]) => `<details class="brief-vorlage"><summary>${esc(titel)}${JSON.stringify(t[k]) === JSON.stringify(MANDANT_STANDARD[k]) ? '' : '<span class="hinweis">angepasst</span>'}</summary>
      <div class="raster">${feld('Betreff', `mandant.${k}.betreff`, { b: 12 })}${feld('Text', `mandant.${k}.text`, { typ: 'area', b: 12, zeilen: 14 })}</div>
      <p style="margin:10px 0 0"><button class="knopf klein" data-act="mandantMuster" data-art="${k}">Mustertext wiederherstellen</button></p></details>`).join('')}
  </section>`;
}

// ---------------------------------------------------------------- Anschreiben an das Insolvenzgericht (Deckblatt zum Antrag)
// Das Schreiben, mit dem das Buero den fertigen Antrag samt Anlagen beim Gericht einreicht. Gericht, Schuldner und Buero kommen
// aus der Akte; je Akte kommen nur Anrede, Datum und die Liste der Anlagen dazu.
const GERICHT_STANDARD = {
  verbraucher: {
    betreff: 'Antrag auf Eröffnung des Insolvenzverfahrens (§ 305 InsO) über das Vermögen {Der-Frau} {Mandant}{Geboren}, wohnhaft {Mandant-Anschrift}',
    text: 'Sehr geehrte Damen und Herren,\n\n'
      + 'in der vorbezeichneten Angelegenheit hat mich {Frau} {Mandant}{Geboren}, wohnhaft {Mandant-Anschrift}, mit der Wahrnehmung {ihrer} Interessen beauftragt.\n\n'
      + '**__Vorab wird mitgeteilt__, dass auf die Anhörung gem. § 306 I 3 InsO verzichtet wird und {Kurzname} im Verfahren selbst __nicht__ durch mich vertreten wird.**\n\n'
      + 'Nach dem Scheitern des außergerichtlichen Schuldenbereinigungsversuchs überreiche ich anliegend:\n\n'
      + '{Anlagen}\n\n'
      + '{Bitte}\n\n'
      + '**Sollte das Gericht noch weitere Unterlagen benötigen, wird Ihnen {Kurzname} diese zur Verfügung stellen. Weitere Unterlagen befinden sich nicht in meinem Besitz.**\n\n'
      + '__Das Gläubiger- und Forderungsverzeichnis nach § 305 Abs. 1 Nr. 3 InsO ist durch meine Kanzlei erstellt worden.__\n\n'
      + 'Mit freundlichen Grüßen\n\n\n\n\n{Unterschrift}',
  },
  regel: {
    betreff: 'Antrag auf Eröffnung des Insolvenzverfahrens über das Vermögen {Der-Frau} {Mandant}{Geboren}, {Mandant-Anschrift}',
    text: 'Sehr geehrte Damen und Herren,\n\n'
      + 'in der vorbezeichneten Angelegenheit hat mich {Frau} {Mandant}{Geboren}, {Mandant-Anschrift}, mit der Wahrnehmung {ihrer} Interessen beauftragt.\n\n'
      + 'Anliegend überreiche ich:\n\n'
      + '{Anlagen}\n\n'
      + '{Bitte}\n\n'
      + '**Sollte das Gericht noch weitere Unterlagen benötigen, wird Ihnen {Kurzname} diese zur Verfügung stellen.**\n\n'
      + 'Mit freundlichen Grüßen\n\n\n\n\n{Unterschrift}',
  },
};
const GERICHT_ARTEN = [['verbraucher', 'Privatinsolvenz (§ 305 InsO)'], ['regel', 'Regelinsolvenz und Gesellschaften']];
const GERICHT_PLATZHALTER = ['Mandant', 'Der-Frau', 'Frau', 'Kurzname', 'ihrer', 'Geboren', 'Mandant-Anschrift', 'Anlagen', 'Bitte', 'Datum', 'Berater', 'Unterschrift', 'Büro'];
const ANREDEN = [['frau', 'Frau'], ['herr', 'Herr']];
const gerichtTexte = () => ergaenze((S.einst.gerichtBrief ??= {}), GERICHT_STANDARD);
const gbAkte = (a) => ergaenze(a, { gerichtBrief: { anrede: '', datum: '', anlagen: '', art: '', kopf: '' } }).gerichtBrief;
// Anrede „Frau“ oder „Herr“: von Hand gewaehlt, sonst nach dem Geschlecht unter „Person & Gericht“
const anredeVon = (a) => (['frau', 'herr'].includes(gbAkte(a).anrede) ? gbAkte(a).anrede : { w: 'frau', m: 'herr' }[a.person.geschlecht] || '');
const anredeWahl = (a, titel, b) => feld(titel, 'gerichtBrief.anrede', { typ: 'select', ohneLeer: true, b, neu: true, opt: [['', !gbAkte(a).anrede && anredeVon(a) ? Z.label(ANREDEN, anredeVon(a)) + ' (nach dem Geschlecht)' : ''], ...ANREDEN] });
// Welcher Text: von Hand gewaehlt, sonst nach der Verfahrensart; ohne Verfahrensart der Text der Privatinsolvenz
// Sagt das Anschreiben, dass im Verfahren selbst nicht vertreten wird? Dann gilt die Vollmacht im Antrag nur für einen Teil des Verfahrens
const nurTeil = (a) => /nicht[_*\s]+durch\s+(?:mich|uns)[_*\s]+vertreten/i.test(gerichtTexte()[gbArt(a)].text || '');
const vertretungWahl = (a) => feld('Büro als Bevollmächtigte im Antrag', 'antrag.bevollmaechtigt', { typ: 'select', ohneLeer: true, neu: true, b: 6, opt: istVerbraucher(a)
  ? [['', nurTeil(a) ? 'ja, für den Teil laut Vollmacht (wie im Anschreiben)' : 'ja, für das ganze Verfahren'], ...(nurTeil(a) ? [['ja', 'ja, für das ganze Verfahren']] : [['teil', 'ja, nur für den Teil laut Vollmacht']]), ['nein', 'nein']]
  : [['', 'ja'], ['nein', 'nein']] });
const gbArt = (a) => (['verbraucher', 'regel'].includes(gbAkte(a).art) ? gbAkte(a).art : (a.verfahren === 'regel' || a.verfahren === 'kapital' ? 'regel' : 'verbraucher'));
// Was dem Antrag beiliegt, als Vorschlag. Bei der Privatinsolvenz genau die Blätter des Vordrucks, die auch gedruckt werden
const GB_FRUEHER = ['Antrag auf Eröffnung des Insolvenzverfahrens gem. § 305 InsO', ...['1', '2', '2 A', '3', '4', '5'].map((n) => `Anlage ${n} zum Eröffnungsantrag`), ...['5 A', '5 G', '5 J'].map((n) => `Ergänzungsblatt ${n} zum Vermögensverzeichnis`),
  ...['6', '7', '7 A', '7 B'].map((n) => `Anlage ${n} zum Eröffnungsantrag`), 'Antrag auf Verfahrenskostenstundung', 'Antrag auf Erteilung der Restschuldbefreiung (nebst Anlagen)'];          // die frühere feste Liste
function gbAnlagenVorschlag(a) {
  if (gbArt(a) !== 'verbraucher') {
    const l = gbAnlagenRegel(a), fid = istKapital(a) ? 'antragJp' : 'antrag';
    if (S.formulare.some((fm) => fm.id === fid && !fm.fehlt) && werte(a, fid).zusatz.length) l.splice(1, 0, 'Zusatzblatt zum Eröffnungsantrag');
    return l;
  }
  if (!S.formulare.some((fm) => fm.id === 'vinso' && !fm.fehlt)) return GB_FRUEHER;
  const W = werte(a, 'vinso');
  return [...W.blaetter.filter((b) => b.benutzt || a.antrag.leereBlaetter).map((b) => (b.id === 'haupt' ? GB_FRUEHER[0] : (b.ergaenzung ? `Ergänzungsblatt ${b.id} zum Vermögensverzeichnis` : `Anlage ${b.id.replace(/ (fest|flexibel)$/, '')} zum Eröffnungsantrag`))),
    ...(W.zusatz.length ? ['Zusatzblatt zum Eröffnungsantrag'] : []), ...(a.antrag.stundung ? ['Antrag auf Verfahrenskostenstundung', 'Erklärung über die persönlichen und wirtschaftlichen Verhältnisse'] : []),
    ...(a.antrag.rsb ? ['Antrag auf Erteilung der Restschuldbefreiung (nebst Anlagen)'] : []), ...(Z.glListe(a).length ? ['Gläubiger- und Forderungsverzeichnis (Übersicht)'] : []),
    ...(planFuerAntrag(a) ? ['Außergerichtlicher Schuldenbereinigungsplan vom ' + Z.datum(Z.planTag(a, einigungAntrag(a)))] : []), ...(auswertungFuerAntrag(a) ? ['Auswertung der Antworten der Gläubiger zum außergerichtlichen Plan'] : [])].filter((z, i, l) => l.indexOf(z) === i);
}
function gbAnlagenRegel(a) {
  return [...formulareFuer(a).filter((fm) => !fm.fehlt && !((fm.id === 'rsb' && !a.antrag.rsb) || (['vks', 'erklaerung'].includes(fm.id) && !a.antrag.stundung))).map((fm) => fm.titel),
    ...(Z.glListe(a).length ? ['Gläubiger- und Forderungsverzeichnis'] : [])];
}
// Eigene Liste der Akte; unverändert übernommene frühere Vorschläge gelten nicht als eigene Liste
function gbEigen(a) {
  const rein = (l) => l.map((z) => z.replace(/^\s*\d+[.)]\s*/, '').replace(/[,.;]\s*$/, '').trim()).filter(Boolean), eigen = rein(String(gbAkte(a).anlagen || '').split('\n'));
  return gbArt(a) === 'verbraucher' && [gbAnlagenRegel(a), GB_FRUEHER].some((l) => rein(l).join('|') === eigen.join('|')) ? [] : eigen;
}
const gbAnlagen = (a) => { const eigen = gbEigen(a); return eigen.length ? eigen : gbAnlagenVorschlag(a); };
// Passt die eigene Liste noch zu dem, was gedruckt wird? Verglichen werden die Anlagen und Ergänzungsblätter
function gbUnterschied(a) {
  const nr = (z) => { const m = /(Anlage|Ergänzungsblatt)\s+(\d+(?:\s?[A-K](?![a-zäöüß]))?)/.exec(z); return m ? `${m[1]} ${m[2].replace(/(\d)\s?([A-K])/, '$1 $2')}` : (/auswertung.*(antwort|gläubiger)/i.test(z) ? 'Auswertung der Antworten der Gläubiger' : (/au(ß|ss)ergerichtlich.*plan/i.test(z) ? 'Außergerichtlicher Schuldenbereinigungsplan' : '')); };
  const eigen = gbEigen(a).map(nr).filter(Boolean), soll = gbAnlagenVorschlag(a).map(nr).filter(Boolean);
  if (gbArt(a) !== 'verbraucher' || !eigen.length) return '';
  const fehlt = soll.filter((z) => !eigen.includes(z)), zuviel = eigen.filter((z) => !soll.includes(z));
  return [fehlt.length ? `Liegt bei, steht aber nicht in der Liste: ${fehlt.join(', ')}.` : '', zuviel.length ? `Steht in der Liste, liegt aber nicht bei: ${zuviel.join(', ')}.` : ''].filter(Boolean).join(' ');
}
// Das Gericht der Akte; fehlt dort etwas, hilft das schon ermittelte zustaendige Gericht (gericht.amtlich) aus
function gbGericht(a) {
  const g = a.gericht || {}, m = g.amtlich, passt = !!(m && m.gefunden && m.fuer === gerichtFuer(a)), klein = (x) => String(x || '').trim().toLowerCase();
  const ort = String(g.ort || '').trim();
  if (ort) {
    const gleich = passt && (klein(m.ort) === klein(ort) || klein(m.name) === klein(ort));
    return { name: gleich ? m.name : (/gericht/i.test(ort) ? ort : 'Amtsgericht ' + ort), strasse: String(g.strasse || '').trim() || (gleich ? m.strasse : ''), plzOrt: String(g.plzOrt || '').trim() || (gleich ? m.plzOrt : ''), az: g.az || '' };
  }
  if (passt) return { name: m.name, strasse: m.strasse, plzOrt: m.plzOrt, az: g.az || '' };
  return { name: '', strasse: String(g.strasse || '').trim(), plzOrt: String(g.plzOrt || '').trim(), az: g.az || '' };
}
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const datumLang = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? `${parseInt(m[3], 10)}. ${MONATE[parseInt(m[2], 10) - 1] || ''} ${m[1]}` : Z.datum(iso); };
// Mehrere Anwaelte: jeder mit eigenem Briefkopf (Einstellungen); in der Akte wird gewaehlt, wessen Kopf auf dem Anschreiben steht
let KOPF_OFFEN = -1;          // welcher Anwalt in den Einstellungen aufgeklappt gezeigt wird
// id: feste Kennung für die Auswahl in der Akte; vorgabe: gilt ohne Auswahl in der Akte; logo bis planBetreff: eigener Briefbogen
const KOPF_LEER = { id: '', name: '', stelle: '', stelleText: '', sachbearbeiter: '', zusatz: '', berater: '', strasse: '', plzOrt: '', telefon: '', telefax: '', email: '', web: '', bank: '', iban: '', bic: '', inhaber: '', steuernr: '',
  vorgabe: false, logo: '', logoBreite: '', farbe: '', fuss: '', planBetreff: '' };
const kopfKennung = (k) => k.id || kopfName(k);
const kopfName = (k) => [String(k.berater || '').trim(), String(k.name || '').trim()].filter(Boolean).join(' – ');
const briefkoepfe = () => (S.einst.briefkoepfe || []).filter((k) => kopfName(k));
// Steht in den Einstellungen oben kein Büro, gilt ohne Auswahl der einzige Rechtsanwalt für alle Schreiben und Vordrucke, bei mehreren der als Vorgabe markierte
const kopfAllein = () => { const l = briefkoepfe(); return kopfName(S.einst.kanzlei || {}) ? null : (l.length === 1 ? l[0] : l.find((k) => k.vorgabe)) || null; };
const kopfWahl = (a) => { const wahl = String(gbAkte(a).kopf || ''), l = briefkoepfe(); return (wahl && (l.find((x) => x.id === wahl) || l.find((x) => kopfName(x) === wahl))) || null; };
const kopfGewaehlt = (a) => kopfWahl(a) || kopfAllein();
// Auswahlfeld „Rechtsanwalt im Briefkopf“ einer Akte. Ohne Auswahl gilt die Vorgabe, bei mehreren Anwälten ohne Vorgabe muss gewählt werden.
function kopfFeld(a, b, titel = 'Rechtsanwalt im Briefkopf') {
  const w = kopfWahl(a), l = briefkoepfe(), vor = kopfName(hausBuero()) || (l.length < 2 ? 'Büro aus den Einstellungen' : '');
  if (w) gbAkte(a).kopf = kopfKennung(w);
  return feld(titel, 'gerichtBrief.kopf', { typ: 'select', ohneLeer: !!vor, opt: [...(vor ? [['', 'Vorgabe: ' + vor]] : []), ...l.map((k) => [kopfKennung(k), kopfName(k)])], b, neu: true });
}
const hausBuero = () => kopfAllein() || S.einst.kanzlei || {};          // für alles, wofür in der Akte kein Rechtsanwalt gewählt wird
// Post an den Mandanten (Vollmacht, Rechnung, Anschreiben): das eingetragene Büro, sonst der Rechtsanwalt dieser Akte
const bueroFuer = (a) => (!kopfName(S.einst.kanzlei || {}) && kopfGewaehlt(a)) || hausBuero();
// Konto und Steuernummer auf der Rechnung: Die Angaben unter „Post an den Mandanten“ gehören dem ersten Rechtsanwalt (rechnung.fuer, gemerkt beim Anlegen des
// zweiten). In den Akten der anderen stehen deren eigene Angaben, damit nie ein fremdes Konto auf einer Rechnung erscheint.
const kontoVon = () => rechnungEinst().fuer || (briefkoepfe().length > 1 ? kopfKennung(kopfAllein() || {}) : '');
const rechnungKonto = (a) => {
  const kz = bueroFuer(a), l = briefkoepfe();
  if (!l.includes(kz) || (l.length < 2 && !kontoVon()) || kontoVon() === kopfKennung(kz)) return rechnungEinst();
  return { eigen: true, inhaber: kz.inhaber, iban: kz.iban, bank: kz.bank, bic: kz.bic, steuernr: kz.steuernr };
};
// ---- Eigener Briefbogen eines Anwalts: Logo links oben, Zeile und farbige Linie darunter, Fußzeile unten in der Mitte (server.py: _brief_bogen).
// Ist beim Anwalt ein Logo hinterlegt, stehen alle Schreiben auf diesem Bogen; ohne Logo bleibt das bisherige Briefbild.
const BOGEN_FARBE = '#8c9199';
const hatBogen = (k) => /^data:image\//.test(String((k || {}).logo || ''));
const mitPunkt = (l) => l.map((x) => String(x || '').trim()).filter(Boolean).join(' · ');
const ibanGruppen = (x) => { const t = String(x || '').replace(/\s+/g, ''); return /^[A-Z]{2}\d{2}[A-Z0-9]{8,30}$/i.test(t) ? t.toUpperCase().replace(/(.{4})(?=.)/g, '$1 ') : String(x || '').trim(); };
// Fußzeile ohne eigenen Text: Kanzlei, Anschrift und Telefon, Internetseite und E-Mail
const fussVorschlag = (k) => [mitPunkt([k.name, k.berater]), mitPunkt([k.strasse, k.plzOrt, k.telefon ? 'Telefon ' + k.telefon : '', k.telefax ? 'Telefax ' + k.telefax : '']), mitPunkt([k.web, k.email])].filter(Boolean).join('\n');
function bogenVon(k) {
  const text = String(k.fuss || '').trim() || fussVorschlag(k);
  const fuss = text.replace(/\r/g, '').split(/\n[ \t]*\n/).map((g) => g.split('\n').map((x) => x.trim()).filter(Boolean)).filter((g) => g.length);
  const bank = k.iban && !/\bIBAN\b/i.test(text) ? 'Bankverbindung: ' + mitPunkt([k.bank, 'IBAN: ' + ibanGruppen(k.iban), k.bic ? 'BIC: ' + k.bic : '']) : '';
  if (bank) { if (fuss.length < 2) fuss.push([]); fuss[fuss.length - 1].push(bank); }
  return { logo: k.logo, breite: Z.zahl(k.logoBreite) || 60, name: k.name || '', zeile: k.zusatz || '', farbe: k.farbe || BOGEN_FARBE, fuss };
}
const planKopf = (a, k) => String(k.planBetreff || '').split(/\s+\|\s+/).filter((z) => istVerbraucher(a) || !/§\s*305/.test(z)).join(' | ').trim();
const bogenDatum = (k, tag) => [String(k.plzOrt || '').replace(/^\s*(?:D[- ])?\d{5}\s*/, '').trim(), tag].filter(Boolean).join(', ');
const bogenAbsender = (k) => mitPunkt([String(k.name || '').split(/\s+[–-]\s+/)[0], k.strasse, k.plzOrt]);
// Unterschrift: der Name, darunter die Berufsbezeichnung
const unterschriftVon = (k) => { const b = gbBerater(k); return [b.name, b.titel].filter(Boolean).join('\n'); };
const bogenText = (t) => String(t || '').replace(/^[ \t]*\{Berater\}[ \t]*(?:\n[ \t]*\{Büro\}[ \t]*)?$/gim, '{Unterschrift}');
function gbBuero(a) {
  const k = kopfGewaehlt(a);
  if (k) return Object.assign({}, KOPF_LEER, k);
  const kz = S.einst.kanzlei || {}, r = rechnungEinst();
  return Object.assign({}, KOPF_LEER, kz, { bank: r.bank, iban: r.iban, bic: r.bic });
}
const gbBerater = (kz) => { const b = String((kz || S.einst.kanzlei || {}).berater || '').trim(), m = /^(Rechtsanw(?:alt|ältin)|Fachanw\S+(?: für \S+)?|Steuerberater(?:in)?|Dipl\.-\S+|Schuldnerberater(?:in)?)\s+(\S.*)$/.exec(b); return m ? { titel: m[1], name: m[2] } : { titel: '', name: b }; };
const gbFehlt = (a) => { const kz = gbBuero(a), g = gbGericht(a); return [!(kz.name && kz.strasse && kz.plzOrt) && 'Name und Anschrift des Büros (Einstellungen)', !kz.berater && 'Berater/in (Einstellungen)', !(g.name && g.plzOrt) && 'Gericht mit Anschrift (Person & Gericht)', !firmaName(a) && !anredeVon(a) && 'Anrede oder Geschlecht (Person & Gericht)'].filter(Boolean); };
function gerichtBrief(a) {
  const t = gerichtTexte()[gbArt(a)], kz = gbBuero(a), m = gbAkte(a), p = a.person, g = gbGericht(a), r = kz, be = gbBerater(kz);
  const firma = firmaName(a), wer = firma || Z.voll(p), anschrift = firma ? [a.firma.strasse, Z.plzOrt(a.firma)] : [p.strasse, Z.plzOrt(p)];
  const anrede = anredeVon(a), frau = anrede === 'frau', herr = anrede === 'herr', tag = m.datum || a.antrag.datum || heute();
  const liste = gbAnlagen(a);
  const w = {
    'mandant': wer, 'mandant-anschrift': anschrift.map((x) => String(x || '').trim()).filter(Boolean).join(', '),
    'der-frau': firma ? 'der' : (frau ? 'der Frau' : (herr ? 'des Herrn' : 'von')), 'frau': firma ? 'die' : (frau ? 'Frau' : (herr ? 'Herr' : '')),
    'kurzname': firma ? 'die Gesellschaft' : (frau || herr ? `${frau ? 'Frau' : 'Herr'} ${String(p.name || '').trim()}` : wer), 'ihrer': firma || frau ? 'ihrer' : (herr ? 'seiner' : 'der'),
    'geboren': !firma && p.geburtsdatum ? ', geb. ' + Z.datum(p.geburtsdatum) : '',
    'anlagen': liste.map((z, i) => `${i + 1}. ${z}${i === liste.length - 1 ? '.' : ','}`).join('\n'),
    'bitte': a.antrag.stundung ? 'Es wird gebeten um die antragsgemäße Stundung der Verfahrenskosten und die Eröffnung des Insolvenzverfahrens.' : 'Es wird um die Eröffnung des Insolvenzverfahrens gebeten.',
    'datum': datumLang(tag), 'berater': kz.berater || '', 'unterschrift': unterschriftVon(kz), 'büro': kz.name || '',
  };
  const ein = (x) => String(x || '').replace(/\{([^{}\n]{2,30})\}/g, (alles, k) => (k.trim().toLowerCase() in w ? w[k.trim().toLowerCase()] : alles));
  const kurz = String(kz.name || '').split(/\s+[–-]\s+/)[0].trim();
  const brief = {
    titel: kz.name || '', kurz, ruecksende: [kurz, kz.strasse, kz.plzOrt].map((x) => String(x || '').trim()).filter(Boolean),
    empfaenger: [g.name, g.name ? '- Insolvenzgericht -' : '', g.strasse, g.plzOrt].map((x) => String(x || '').trim()).filter(Boolean),
    block: [[be.titel, be.name, kz.strasse, kz.plzOrt], [kz.telefon ? 'Telefon: ' + kz.telefon : '', kz.telefax ? 'Telefax: ' + kz.telefax : ''], [kz.email, kz.web]].map((gr) => gr.map((x) => String(x || '').trim()).filter(Boolean)).filter((gr) => gr.length),
    datum: datumLang(tag), zeichen: String(g.az || '').trim(), wegen: ein(t.betreff).replace(/\s{2,}/g, ' ').replace(/ ,/g, ',').trim(),
    text: ein(t.text).replace(/[ \t]+\n/g, '\n').replace(/ {2,}/g, ' ').replace(/ ,/g, ',').trim(),
    bank: [r.bank, r.iban ? 'IBAN: ' + r.iban : '', r.bic ? 'BIC: ' + r.bic : ''].map((x) => String(x || '').trim()).filter(Boolean).join('    '),
  };
  return hatBogen(kz) ? { bogen: bogenVon(kz), ruecksende: bogenAbsender(kz), empfaenger: brief.empfaenger, datum: bogenDatum(kz, datumLang(tag)),
    angaben: [['Mein Aktenzeichen', a.az], ['Ihr Aktenzeichen', brief.zeichen], ['Schuldner/in', wer]], betreff: brief.wegen, text: brief.text } : brief;
}
function gerichtBriefKarte(a) {
  const fehlt = gbFehlt(a), g = gbGericht(a), eigen = gbEigen(a).length > 0, liste = gbAnlagen(a), anders = gbUnterschied(a);
  // Noch kein Gericht bekannt, aber die Anschrift steht: das zustaendige Gericht jetzt ermitteln und die Karte auffrischen
  if (!g.name && gerichtFuer(a) && !(a.gericht.amtlich && a.gericht.amtlich.fuer === gerichtFuer(a)) && !GERICHT.laeuft && !GERICHT.fehl.has(a.id + '|' + gerichtFuer(a)))
    gerichtSuchen(a).then(() => { if (aktuelleAkte() === a && document.getElementById('gerichtBrief')) zeichne(); });
  return `<section class="karte" id="gerichtBrief"><h2>Anschreiben an das Insolvenzgericht<span class="hinweis">das Deckblatt, mit dem der Antrag eingereicht wird</span></h2>
    ${fehlt.length ? `<div class="hinweisbox" style="margin-bottom:14px">Für das Schreiben fehlt noch: ${esc(fehlt.join(', '))}.</div>` : ''}
    <p class="md-zeile klein">An: ${g.name ? `<b>${esc(g.name)}</b>, ${esc(Z.zeile(g.strasse, g.plzOrt))}` : (GERICHT.laeuft ? 'das zuständige Gericht wird ermittelt …' : 'noch kein Gericht eingetragen')} · Schuldner, Gericht und Briefkopf kommen aus der Akte und den <a href="#/einstellungen">Einstellungen</a>.</p>
    <div class="raster">
      ${firmaName(a) ? '' : anredeWahl(a, 'Anrede des Mandanten', 3)}
      ${feld(`Datum (leer = ${a.antrag.datum ? 'Datum des Antrags' : 'heute'})`, 'gerichtBrief.datum', { typ: 'date', b: 3, neu: true })}
      ${feld(`Text (leer = ${Z.label(GERICHT_ARTEN, a.verfahren === 'regel' || a.verfahren === 'kapital' ? 'regel' : 'verbraucher')})`, 'gerichtBrief.art', { typ: 'select', opt: GERICHT_ARTEN, b: 6, neu: true })}
      ${kopfFeld(a, 9)}
      <div class="f b3" style="align-self:end;display:flex;gap:8px"><button type="button" class="knopf" data-act="kopfBearbeiten" style="flex:1" title="Den gewählten Rechtsanwalt in den Einstellungen ändern">Bearbeiten</button><button type="button" class="knopf" data-act="kopfAnlegen" style="flex:1" title="Einen weiteren Rechtsanwalt anlegen">＋ Neu</button></div>
      ${feld('Anlagen – eine je Zeile (leer = Vorschlag unten)', 'gerichtBrief.anlagen', { typ: 'area', b: 12, zeilen: eigen ? Math.min(20, liste.length + 2) : 3, neu: true })}
    </div>
    ${anders ? `<div class="hinweisbox" style="margin:12px 0 0">${esc(anders)} <button type="button" class="knopf klein" data-act="gbVorschlag">Vorschlag verwenden</button></div>` : ''}
    ${eigen ? '' : `<div class="klein" style="margin:10px 0 0"><b>Vorschlag für die Anlagen:</b><ol style="margin:6px 0 0 18px;padding:0">${liste.map((z) => `<li>${esc(z)}</li>`).join('')}</ol>
      <p style="margin:8px 0 0">${gbArt(a) === 'verbraucher' ? 'Aufgeführt sind genau die Anlagen und Ergänzungsblätter, die aus dieser Akte gedruckt werden. ' : ''}<button type="button" class="knopf klein" data-act="gbListe">Liste zum Bearbeiten übernehmen</button></p></div>`}
    <p class="md-knoepfe" style="margin-top:14px"><button class="knopf haupt" data-act="gbPdf">Anschreiben als PDF</button></p>
    <p class="pruef-fuss">Der Text ist ein Muster und lässt sich unter <a href="#/einstellungen">Einstellungen</a> anpassen.</p></section>`;
}
Object.assign(aktionen, {
  // neuen Anwalt anlegen: in die Einstellungen springen, dort eine leere Karte aufklappen und hinrollen
  // den in der Akte gewaehlten Anwalt in den Einstellungen aufklappen (ohne Auswahl: die Karte mit allen Anwaelten)
  async kopfBearbeiten() {
    await jetztSpeichern();
    const a = aktuelleAkte(), wahl = a ? kopfGewaehlt(a) : null;
    if (!briefkoepfe().length) return aktionen.kopfAnlegen();
    KOPF_OFFEN = wahl ? (S.einst.briefkoepfe || []).indexOf(wahl) : (briefkoepfe().length === 1 ? (S.einst.briefkoepfe || []).indexOf(briefkoepfe()[0]) : -1);
    location.hash = '#/einstellungen';
    setTimeout(() => { const k = document.getElementById('briefkoepfe'); if (k) { (k.querySelector('details[open]') || k).scrollIntoView({ block: 'start' }); const e = k.querySelector('details[open] input'); if (e) e.focus(); } }, 400);
  },
  async kopfAnlegen() {
    const hier = location.hash.startsWith('#/einstellungen');
    if (!hier) await jetztSpeichern();
    const arr = S.einst.briefkoepfe || (S.einst.briefkoepfe = []), allein = kopfAllein();
    if (allein) { allein.vorgabe = true; if (!rechnungEinst().fuer) S.einst.rechnung.fuer = kopfKennung(allein); }          // kommt ein weiterer Anwalt dazu, bleiben die bisherigen Akten und das Rechnungskonto beim ersten
    if (!arr.some((k) => !kopfName(k))) arr.push(Object.assign({}, KOPF_LEER, { id: 'k' + Math.random().toString(36).slice(2, 10) }));
    KOPF_OFFEN = arr.findIndex((k) => !kopfName(k));
    if (hier) { K.speichern(); zeichne(); } else location.hash = '#/einstellungen';
    setTimeout(() => { const l = document.querySelectorAll('#briefkoepfe details[open]'), k = l[l.length - 1]; if (k) { k.scrollIntoView({ block: 'start' }); const e = k.querySelector('input'); if (e) e.focus(); } }, hier ? 50 : 400);
  },
  // Dieser Anwalt gilt in allen Akten, in denen keiner ausgewählt ist
  kopfVorgabe(b) {
    (S.einst.briefkoepfe || []).forEach((k, i) => { k.vorgabe = i === +b.dataset.i; });
    KOPF_OFFEN = +b.dataset.i;
    K.speichern(); zeichne();
  },
  kopfWeg(b) {
    const arr = S.einst.briefkoepfe, i = +b.dataset.i, k = arr[i], n = kopfName(k) ? S.akten.filter((a) => kopfWahl(a) === k).length : 0;
    if ((kopfName(k) || k.logo) && !confirm(`${kopfName(k) || 'Diesen Anwalt'} wirklich entfernen?${n ? `\n\nAusgewählt in ${n === 1 ? 'einer Akte' : n + ' Akten'} – dort bitte danach einen anderen Rechtsanwalt wählen.` : ''}`)) return;
    arr.splice(i, 1);
    KOPF_OFFEN = -1;
    K.speichern(); zeichne();
  },
  kopfLogoWeg(b) {
    S.einst.briefkoepfe[+b.dataset.i].logo = '';
    KOPF_OFFEN = +b.dataset.i;
    K.speichern(); zeichne();
  },
  // Musterbrief mit Platzhaltern: so sehen die Schreiben dieses Anwalts aus
  async kopfAnsehen(b) {
    const k = Object.assign({}, KOPF_LEER, S.einst.briefkoepfe[+b.dataset.i]);
    b.disabled = true;
    try {
      const r = await api('POST', '/api/brief/pdf', { briefe: [{ bogen: bogenVon(k), ruecksende: bogenAbsender(k), empfaenger: ['[Gläubiger / Unternehmen]', '[Abteilung / Ansprechpartner]', '[Straße und Hausnummer]', '[PLZ Ort]'],
        datum: bogenDatum(k, Z.datum(heute())), angaben: [['Mein Aktenzeichen', '[Aktenzeichen]'], ['Ihr Aktenzeichen', '[Forderungsnummer]'], ['Schuldner/in', '[Name]']],
        betreff: String(k.planBetreff || '').trim().split(/\s+\|\s+/).join('\n') || '[Betreff]', text: 'Sehr geehrte Damen und Herren,\n\n[Schreibenstext]\n\nMit freundlichen Grüßen\n\n\n' + unterschriftVon(k) }] });
      herunterladen(await r.blob(), ('Briefbogen_' + kopfName(k)).replace(/[\\/:*?"<>|]/g, '-') + '.pdf');
    } catch (e) { toast(e.message, true); } finally { b.disabled = false; }
  },
  // alle Erstanschreiben in einem PDF, ohne etwas an der Akte zu aendern (das Versanddatum setzt der Reiter Anschreiben)
  async glBriefePdf(b) {
    const a = aktuelleAkte();
    b.disabled = true;
    try {
      const r = await api('POST', '/api/brief/pdf', { briefe: Z.glListe(a).filter(glMitAnschrift).map((g) => briefFuer(a, g, 'erst')) });
      herunterladen(await r.blob(), briefDatei(a, 'Erstanschreiben-Glaeubiger') + '.pdf');
    } catch (e) { toast(e.message, true); } finally { b.disabled = false; }
  },
  gbZeigen() { const k = document.getElementById('gerichtBrief'); if (k) k.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  gbListe() { const a = aktuelleAkte(); gbAkte(a).anlagen = gbAnlagenVorschlag(a).join('\n'); speichereAkte(a); zeichne(); },
  gbVorschlag() { const a = aktuelleAkte(); gbAkte(a).anlagen = ''; speichereAkte(a); zeichne(); },
  altErledigt() { const a = aktuelleAkte(); delete a.overridesAlt; speichereAkte(a); zeichne(); },
  async gbPdf(b) {
    const a = aktuelleAkte();
    b.disabled = true;
    try {
      const r = await api('POST', '/api/deckblatt/pdf', gerichtBrief(a));
      herunterladen(await r.blob(), briefDatei(a, 'Anschreiben-Gericht') + '.pdf');
    } catch (e) { toast(e.message, true); } finally { b.disabled = false; }
  },
  gerichtMuster(b) {
    const art = b.dataset.art;
    if (!confirm(`Den Mustertext für „${Z.label(GERICHT_ARTEN, art)}“ wiederherstellen?\n\nIhre Änderungen an Betreff und Text gehen verloren.`)) return;
    gerichtTexte()[art] = JSON.parse(JSON.stringify(GERICHT_STANDARD[art]));
    K.speichern(); zeichne();
  },
});
// Woraus sich die Eignung zur Bescheinigung ergibt: ohne Auswahl liest das Programm es aus Berufsbezeichnung und Anerkennung
const stelleFelder = (k, p) => [feld('Eignung zur Bescheinigung (Anlage 2)', p + 'stelle', { typ: 'select', ohneLeer: true, neu: true, b: 6, opt: [['', 'aus Beruf und Anerkennung ermitteln'], ...Z.STELLEN] }),
  k.stelle === 'sonst' ? feld('und zwar aus folgenden Umständen', p + 'stelleText', { b: 6 }) : '<div class="f b6 luecke"></div>'];
// Logo als Bild in den Einstellungen: höchstens 1600 Bildpunkte, auf weißem Grund
async function logoLesen(datei) {
  const url = URL.createObjectURL(datei);
  try {
    const bild = new Image();
    bild.src = url;
    await bild.decode();
    const lang = Math.max(bild.naturalWidth, bild.naturalHeight);
    if (lang < 20) throw 0;
    // Das Logo geht mit jedem Schreiben mit: so groß, dass es gedruckt scharf ist, aber höchstens rund 200 KB
    for (const kante of [1600, 1200, 900, 600]) {
      const f = Math.min(1, kante / lang), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bild.naturalWidth * f)); c.height = Math.max(1, Math.round(bild.naturalHeight * f));
      const z = c.getContext('2d');
      z.fillStyle = '#fff'; z.fillRect(0, 0, c.width, c.height); z.drawImage(bild, 0, 0, c.width, c.height);
      const png = c.toDataURL('image/png'), jpg = png.length < 280000 ? '' : c.toDataURL('image/jpeg', 0.92);
      if (!jpg) return png;
      if (jpg.length < 280000 || kante === 600) return jpg;
    }
  } catch (_) { throw new Error('Das Logo lässt sich nicht öffnen. Bitte ein Bild auswählen (PNG oder JPG).'); } finally { URL.revokeObjectURL(url); }
}
app.addEventListener('change', async (e) => {
  if (e.target.dataset.logo === undefined || !e.target.files.length) return;
  const k = (S.einst.briefkoepfe || [])[+e.target.dataset.logo], datei = e.target.files[0], nr = +e.target.dataset.logo;
  e.target.value = '';
  if (!k) return;
  try { k.logo = await logoLesen(datei); KOPF_OFFEN = nr; K.speichern(); zeichne(); toast('Logo übernommen. „Briefbogen ansehen“ zeigt, wie die Schreiben damit aussehen.'); } catch (err) { toast(err.message, true); }
});
const logoKnopf = (i, text, haupt) => `<label class="knopf klein${haupt ? ' haupt' : ''}" tabindex="0"><input type="file" data-logo="${i}" accept="image/*" hidden>${text}</label>`;
// Eigener Briefbogen: erst das Logo, danach Farbe, Fußzeile und Überschrift
function bogenFelder(k, i) {
  const p = `briefkoepfe.${i}.`;
  if (!hatBogen(k)) return `<div class="bogen"><b>Eigener Briefbogen</b><p>Mit einem Logo stehen alle Schreiben dieses Anwalts auf seinem eigenen Briefbogen: Logo oben, farbige Linie, Fußzeile.</p><p>${logoKnopf(i, 'Logo auswählen', true)}</p></div>`;
  return `<div class="bogen"><b>Eigener Briefbogen</b>
      <div class="bogen-logo"><img src="${esc(k.logo)}" alt="Logo ${esc(k.name)}"><div>${logoKnopf(i, 'Anderes Logo')} <button type="button" class="knopf klein" data-act="kopfLogoWeg" data-i="${i}">Logo entfernen</button> <button type="button" class="knopf klein haupt" data-act="kopfAnsehen" data-i="${i}">Briefbogen ansehen (PDF)</button></div></div>
      <div class="raster">
        ${feld('Breite des Logos in mm', p + 'logoBreite', { b: 3, ph: '60' })}${feld('Farbe der Linie', p + 'farbe', { typ: 'farbe', b: 3, vor: BOGEN_FARBE })}${feld('Überschrift im Angebotsschreiben (leer = Betreff der Vorlage)', p + 'planBetreff', { b: 6, ph: 'Überschrift | Zeile darunter' })}
        ${feld('Fußzeile – eine Angabe je Zeile, die Bankverbindung kommt von selbst dazu', p + 'fuss', { typ: 'area', b: 12, zeilen: 6, ph: fussVorschlag(k) })}
      </div>${k.iban ? '' : '<p class="klein">Die Bankverbindung steht in der Fußzeile, sobald oben die IBAN eingetragen ist.</p>'}</div>`;
}
function briefkopfKarte() {
  const arr = S.einst.briefkoepfe || (S.einst.briefkoepfe = []);
  arr.forEach((k) => ergaenze(k, KOPF_LEER));
  const waehlbar = briefkoepfe().length > 1 && !kopfName(S.einst.kanzlei || {}), vorgabe = kopfAllein();
  return `<section class="karte" id="briefkoepfe"><h2>Anwälte und Briefköpfe<span class="hinweis">für alle Schreiben und Vordrucke – in der Akte wird unter „Person & Gericht“, „Anschreiben“ oder „Formulare“ gewählt, wessen Briefkopf erscheint</span></h2>
    ${arr.length ? '' : '<p class="md-zeile klein">Noch kein weiterer Anwalt eingetragen. Ohne Eintrag steht das Büro von oben im Briefkopf.</p>'}
    ${waehlbar ? `<p class="md-zeile klein">${vorgabe ? `Ist in einer Akte niemand ausgewählt, gilt <b>${esc(kopfName(vorgabe))}</b>.` : 'Ist in einer Akte niemand ausgewählt, bleibt der Briefkopf leer. Einen Anwalt können Sie unten als Vorgabe festlegen.'}</p>` : ''}
    ${arr.map((k, i) => `<details class="brief-vorlage"${kopfName(k) && i !== KOPF_OFFEN ? '' : ' open'}><summary>${esc(kopfName(k) || 'Neuer Anwalt')}${waehlbar && k === vorgabe ? '<span class="marke-brief antwort" style="margin-left:10px">Vorgabe</span>' : ''}<span class="hinweis">antippen zum Bearbeiten</span></summary>
      <div class="raster">
        ${feld('Name der Kanzlei (groß im Briefkopf)', `briefkoepfe.${i}.name`, { b: 6, ph: 'z. B. Anwaltskanzlei Beispiel – Insolvenzberatung' })}${feld('Anwalt/Anwältin', `briefkoepfe.${i}.berater`, { b: 6, ph: 'z. B. Rechtsanwältin Erika Beispiel' })}
        ${feld(hatBogen(k) ? 'Zeile unter dem Logo' : 'Zusatz unter dem Namen (Gläubiger-Anschreiben)', `briefkoepfe.${i}.zusatz`, { b: 12, ph: 'z. B. Geeignete Person im Sinne des § 305 Abs. 1 Nr. 1 InsO – kann leer bleiben' })}
        ${feld('Straße und Hausnummer', `briefkoepfe.${i}.strasse`, { b: 6 })}${feld('PLZ und Ort', `briefkoepfe.${i}.plzOrt`, { b: 6, ph: '12345 Musterstadt' })}
        ${stelleFelder(k, `briefkoepfe.${i}.`).join('')}
        ${feld('Telefon', `briefkoepfe.${i}.telefon`, { b: 3 })}${feld('Telefax', `briefkoepfe.${i}.telefax`, { b: 3 })}${feld('E-Mail', `briefkoepfe.${i}.email`, { b: 3 })}${feld('Internetseite', `briefkoepfe.${i}.web`, { b: 3 })}
        ${feld('Bank', `briefkoepfe.${i}.bank`, { b: 3 })}${feld('IBAN', `briefkoepfe.${i}.iban`, { b: 6 })}${feld('BIC', `briefkoepfe.${i}.bic`, { b: 3 })}
        ${briefkoepfe().length > 1 && kontoVon() !== kopfKennung(k) && !kopfName(S.einst.kanzlei || {}) ? feld('Kontoinhaber (für Rechnungen an Mandanten)', `briefkoepfe.${i}.inhaber`, { b: 6 }) + feld('Steuernummer oder USt-IdNr. (für Rechnungen)', `briefkoepfe.${i}.steuernr`, { b: 6 }) : ''}
      </div>
      ${bogenFelder(k, i)}
      <p style="margin:10px 0 0">${waehlbar && k !== vorgabe && kopfName(k) ? `<button type="button" class="knopf klein" data-act="kopfVorgabe" data-i="${i}" title="Dieser Anwalt gilt in allen Akten, in denen niemand ausgewählt ist">Als Vorgabe festlegen</button> ` : ''}<button class="knopf klein" data-act="kopfWeg" data-i="${i}">Diesen Anwalt entfernen</button></p></details>`).join('')}
    <p style="margin:10px 0 0"><button class="knopf klein" data-act="kopfAnlegen">＋ Anwalt</button></p>
  </section>`;
}
function gerichtVorlageKarte() {
  const t = gerichtTexte();
  return `<section class="karte" id="gerichtVorlage"><h2>Anschreiben an das Insolvenzgericht<span class="hinweis">Deckblatt zum Antrag – erzeugt wird es in der Akte unter „Formulare“</span></h2>
    <div class="raster"><div class="f b12 brief-platzhalter"><span>Platzhalter – werden aus der Akte ersetzt</span><div>${GERICHT_PLATZHALTER.map((p) => `<code>{${esc(p)}}</code>`).join(' ')}</div></div></div>
    ${GERICHT_ARTEN.map(([k, titel]) => `<details class="brief-vorlage"><summary>${esc(titel)}${JSON.stringify(t[k]) === JSON.stringify(GERICHT_STANDARD[k]) ? '' : '<span class="hinweis">angepasst</span>'}</summary>
      <div class="raster">${feld('Betreff', `gerichtBrief.${k}.betreff`, { b: 12 })}${feld('Text', `gerichtBrief.${k}.text`, { typ: 'area', b: 12, zeilen: 16 })}</div>
      <p style="margin:10px 0 0"><button class="knopf klein" data-act="gerichtMuster" data-art="${k}">Mustertext wiederherstellen</button></p></details>`).join('')}
  </section>`;
}

// ---------------------------------------------------------------- E-Mail-Versand ueber das eigene Postfach des Bueros
// Ist das Postfach unter Einstellungen eingetragen, verschickt das Programm die Schreiben selbst: Brief als PDF im Anhang,
// dazu die unterschriebene Vollmacht aus den Unterlagen. Ohne Postfach bleibt es beim Entwurf fuer das Mailprogramm.
const postBereit = () => !!(S.post && S.post.eingerichtet && !S.post.aus);
const mailGruss = (a) => { const kz = bueroFuer(a); return 'Mit freundlichen Grüßen\n\n' + [kz.berater, kz.name].filter(Boolean).join('\n'); };
const vollmachtAnhang = (a) => { const vm = mdVollmacht(a); return vm ? [{ name: 'Vollmacht', akte: a.id, dateien: [vm.datei] }] : []; };
function briefPost(a, g, art) {
  const brief = briefFuer(a, g, art), vm = vollmachtAnhang(a);
  return { an: String(g.email || '').trim(), betreff: brief.mailbetreff || brief.betreff,
    text: `Sehr geehrte Damen und Herren,\n\nbitte beachten Sie unser Schreiben im Anhang.${vm.length ? ' Die Vollmacht ist beigefügt.' : ''}\n\n` + mailGruss(a),
    anhaenge: [{ name: `${BRIEF_NAME[art][0]}_${g.name}`, briefe: [brief] }, ...vm] };
}
const postWer = (a, art) => (art === 'plan' ? planOffen(a)
  : glStaende(a).filter((x) => (art === 'erst' ? x.z === 'offen' : x.z === 'faellig' && !x.g.erinnerung) && glMitAnschrift(x.g)).map((x) => x.g)).filter((g) => String(g.email || '').trim());
// Knopf ueber der Tabelle: alle offenen Schreiben dieser Art auf einmal senden
function postKnopfAlle(a, art, gesperrt) {
  if (!postBereit()) return '';
  const n = postWer(a, art).length;
  return n ? `<button class="knopf haupt" data-act="postAlle" data-art="${art}" ${gesperrt ? 'disabled' : ''} title="Sendet jedes Schreiben als PDF an die E-Mail-Adresse des Gläubigers oder seines Vertreters – über Ihr Postfach ${esc(S.post.von)}">${n} ${BRIEF_NAME[art][n === 1 ? 0 : 1]} per E-Mail senden</button>` : '';
}
const postKnopfEinzel = (g, i, art, gesperrt) => (postBereit() && String(g.email || '').trim()
  ? `<button class="knopf klein" data-act="postEinzel" data-i="${i}" data-art="${art}" ${gesperrt ? 'disabled' : ''} title="Sendet das Schreiben jetzt an ${esc(g.email)} – über Ihr Postfach ${esc(S.post.von)}">Senden</button>` : '');
const postHinweis = () => (S.post && !S.post.aus && !S.post.eingerichtet
  ? '<p class="pruef-fuss">Schreiben direkt aus dem Programm per E-Mail senden: dazu einmal das Postfach unter <a href="#/einstellungen">Einstellungen › E-Mail-Versand</a> eintragen.</p>' : '');
async function postLaden() {
  try { S.post = await (await api('GET', '/api/post')).json(); } catch (e) { S.post = S.post || { aus: true }; }
}

Object.assign(aktionen, {
  async postEinzel(b) {
    const a = aktuelleAkte(), art = b.dataset.art, g = a.glaeubiger[+b.dataset.i], vm = mdVollmacht(a);
    if (art === 'plan') { const f = planFehler(planRechnung(a)); if (f) return toast(f, true); }
    if (!confirm(`${BRIEF_NAME[art][0]} jetzt an ${g.email} senden?\n\nAbsender: ${S.post.von}\n${vm ? 'Die unterschriebene Vollmacht wird angehängt.' : 'Achtung: Es ist keine unterschriebene Vollmacht abgelegt – das Schreiben geht ohne Vollmacht hinaus.'}`)) return;
    b.disabled = true; b.textContent = 'Sendet …';
    try {
      await jetztSpeichern();
      await api('POST', '/api/post/senden', briefPost(a, g, art));
      if (!g[BRIEF_FELD[art]]) g[BRIEF_FELD[art]] = heute();
      if (art === 'plan') planMerken(a);
      speichereAkte(a);
      toast(`${BRIEF_NAME[art][0]} an ${g.email} gesendet.`);
    } catch (e) { toast(e.message, true); }
    if (aktuelleAkte() === a) zeichne();
  },
  async postAlle(b) {
    const a = aktuelleAkte(), art = b.dataset.art, wer = postWer(a, art), vm = mdVollmacht(a);
    if (!wer.length) return;
    if (art === 'plan') { const f = planFehler(planRechnung(a)); if (f) return toast(f, true); }
    if (!confirm(`${wer.length} ${BRIEF_NAME[art][wer.length === 1 ? 0 : 1]} jetzt per E-Mail senden?\n\nAbsender: ${S.post.von}\n`
      + `${vm ? 'Die unterschriebene Vollmacht wird jedem Schreiben angehängt.' : 'Achtung: Es ist keine unterschriebene Vollmacht abgelegt – die Schreiben gehen ohne Vollmacht hinaus.'}\n\nGläubiger ohne E-Mail-Adresse bleiben offen und können gedruckt werden.`)) return;
    b.disabled = true;
    await jetztSpeichern();
    let gut = 0;
    const fehler = [];
    for (const g of wer) {
      b.textContent = `Sendet ${gut + fehler.length + 1} von ${wer.length} …`;
      try {
        await api('POST', '/api/post/senden', briefPost(a, g, art));
        g[BRIEF_FELD[art]] = heute();
        if (art === 'plan' && !gut) planMerken(a);
        gut++;
        speichereAkte(a);
      } catch (e) {
        fehler.push(`${g.name}: ${e.message}`);
        if (!/Empfänger/.test(e.message)) break;          // Postfach, Passwort, Verbindung: weitere Versuche bringen nichts
      }
    }
    if (aktuelleAkte() === a) zeichne();
    if (fehler.length) toast(`${gut} gesendet. Nicht gesendet – ${fehler[0]}`, true);
    else toast(`${gut} ${BRIEF_NAME[art][gut === 1 ? 0 : 1]} per E-Mail gesendet und mit heutigem Datum vermerkt.`);
  },
  async mdMail(b) {
    const a = aktuelleAkte(), m = mdAkte(a), an = String(a.person.email || '').trim(), wer = firmaName(a) || Z.voll(a.person);
    if (!an) return;
    const nachricht = { an, von: bueroFuer(a).email || '', betreff: 'Ihre Unterlagen zum Entschuldungsverfahren',
      text: `Guten Tag ${wer},\n\nim Anhang erhalten Sie unser Anschreiben zum weiteren Ablauf, Ihre Gläubigerliste, unsere Rechnung und eine Kopie Ihrer Vollmacht.\n\n`
        + 'Bitte vergleichen Sie jede Post, die Sie noch erhalten, mit der Gläubigerliste. Steht der Gläubiger nicht darauf, senden Sie uns das Schreiben bitte unverzüglich zu.\n\n' + mailGruss(a),
      anhaenge: [Object.assign({ name: 'Unterlagen_' + wer }, mandantPaket(a))] };
    b.disabled = true;
    try {
      await jetztSpeichern();
      if (postBereit()) {
        if (!confirm(`Die Post jetzt an ${an} senden?\n\nAbsender: ${S.post.von}`)) return;
        await api('POST', '/api/post/senden', nachricht);
        toast(`Post an ${an} gesendet.`);
      } else {
        const r = await api('POST', '/api/post/eml', nachricht);
        herunterladen(await r.blob(), briefDatei(a, 'E-Mail_Mandant') + '.eml');
        toast('E-Mail-Entwurf heruntergeladen. Datei öffnen und im Mailprogramm absenden.');
      }
      if (!m.versandt) { m.versandt = heute(); speichereAkte(a); }
    } catch (e) { toast(e.message, true); } finally { b.disabled = false; if (aktuelleAkte() === a) zeichne(); }
  },
  async postSpeichern(b) {
    const w = (id) => document.getElementById(id), neu = { von: w('postVon').value, name: w('postName').value, host: w('postHost').value, port: w('postPort').value, benutzer: w('postBenutzer').value, kopie: w('postKopie').checked };
    if (w('postPasswort').value) neu.passwort = w('postPasswort').value;
    b.disabled = true;
    try {
      S.post = await (await api('PUT', '/api/post', neu)).json();
      if (b.dataset.test) { await api('POST', '/api/post/test', {}); toast('Verbindung steht: Das Postfach hat die Anmeldung angenommen.'); } else toast('E-Mail-Versand gespeichert.');
      zeichne();
    } catch (e) { zeichne(); toast(e.message, true); }
  },
  async postLeeren() {
    if (!confirm('Das hinterlegte Passwort des Postfachs löschen?\n\nDanach verschickt das Programm keine E-Mails mehr selbst.')) return;
    try { S.post = await (await api('PUT', '/api/post', { passwort: '' })).json(); zeichne(); } catch (e) { toast(e.message, true); }
  },
});
app.addEventListener('change', async (e) => {
  if (e.target.id !== 'postVon') return;
  const host = document.getElementById('postHost'), port = document.getElementById('postPort');
  if (!host || host.value.trim()) return;
  try {
    const v = await (await api('POST', '/api/post/vorschlag', { von: e.target.value })).json();
    if (v.host && !host.value.trim()) { host.value = v.host; port.value = String(v.port); }
  } catch (_) { /* dann traegt das Buero den Server selbst ein */ }
});
function postKarte() {
  const p = S.post || {}, kz = S.einst.kanzlei || {};
  if ((p.aus || !S.post) && !S.status.vorfuehrung) return `<section class="karte" id="postKarte"><h2>E-Mail-Versand<span class="hinweis">noch nicht freigeschaltet</span></h2>
    <p class="ki-text" style="margin:0">Das Programm verschickt selbst keine E-Mails. Der Knopf „E-Mail“ an den Schreiben und „Per E-Mail an den Mandanten“ legen einen fertigen Entwurf an – mit dem Schreiben als PDF im Anhang.
      Diese Datei im Mailprogramm öffnen, prüfen und von dort absenden.</p></section>`;
  if (p.aus || !S.post) return `<section class="karte" id="postKarte"><h2>E-Mail-Versand<span class="hinweis">in der Vorführung abgeschaltet</span></h2>
    <p class="ki-text" style="margin:0">Im Programm trägt das Büro einmal sein eigenes Postfach ein. Danach gehen Erstschreiben, Erinnerungen, der Schuldenbereinigungsplan und die Post an den Mandanten
      mit einem Klick als E-Mail hinaus – mit dem Brief als PDF und der Vollmacht im Anhang. In der Vorführung wird kein Postfach angenommen und nichts versendet.</p></section>`;
  const f = (titel, id, wert, b, mehr = '') => `<label class="f b${b}"><span>${titel}</span><input id="${id}" value="${esc(wert ?? '')}" autocomplete="off" ${mehr}></label>`;
  return `<section class="karte" id="postKarte"><h2>E-Mail-Versand<span class="hinweis">${p.eingerichtet ? 'eingerichtet – ' + esc(p.von) : 'noch nicht eingerichtet'}</span></h2>
    <p class="ki-text">Mit dem eigenen Postfach verschickt das Programm Erstschreiben, Erinnerungen, den Schuldenbereinigungsplan und die Post an den Mandanten selbst – als E-Mail mit dem Brief als PDF
      und der unterschriebenen Vollmacht im Anhang. ${p.fern ? 'Im Browser liegt das Passwort verschlüsselt bei der Online-Ablage; sie übergibt die Nachrichten Ihrem Mailserver und speichert sie nicht.' : 'Das Passwort bleibt auf diesem Rechner, geschützt mit Ihrem Windows-Benutzer.'}
      Viele Anbieter (Gmail, GMX, Web.de, Outlook) verlangen dafür ein eigenes „App-Passwort“ oder die Freigabe von SMTP in den Einstellungen des Postfachs.</p>
    ${p.fern && !p.verbunden ? '<div class="hinweisbox">Die Online-Ablage ist gerade nicht erreichbar – der Stand des Postfachs lässt sich nicht anzeigen.</div>' : ''}
    ${p.unlesbar ? '<div class="hinweisbox">Das hinterlegte Passwort ist nicht mehr lesbar. Bitte neu eintragen.</div>' : ''}
    <div class="raster">
      ${f('Absender-Adresse', 'postVon', p.von || '', 6, `type="email" placeholder="${esc(kz.email || 'buero@beispiel.de')}"`)}
      ${f('Name des Absenders', 'postName', p.name || kz.name || '', 6)}
      ${f('Mailserver (SMTP)', 'postHost', p.host || '', 6, 'placeholder="z. B. mail.gmx.net – wird bei bekannten Anbietern vorgeschlagen"')}
      ${f('Port', 'postPort', p.port || 587, 2, 'inputmode="numeric" placeholder="587"')}
      ${f('Benutzername (leer = Adresse)', 'postBenutzer', p.benutzer || '', 4)}
      ${f(p.passwort ? 'Passwort – hinterlegt, zum Ändern neu eintragen' : 'Passwort des Postfachs', 'postPasswort', '', 6, `type="password" autocomplete="new-password" placeholder="${p.passwort ? '••••••••' : ''}"`)}
      <label class="f b6 post-kopie"><span>Kopie</span><span class="post-haken"><input type="checkbox" id="postKopie" ${p.kopie === false ? '' : 'checked'}> Jede gesendete Nachricht auch ans eigene Postfach schicken</span></label>
    </div>
    <p class="md-knoepfe" style="margin-top:14px"><button class="knopf haupt" data-act="postSpeichern">Speichern</button>
      <button class="knopf" data-act="postSpeichern" data-test="1">Speichern und Verbindung prüfen</button>
      ${p.passwort ? '<button class="knopf" data-act="postLeeren">Passwort löschen</button>' : ''}</p>
  </section>`;
}

// ---------------------------------------------------------------- Posteingang pruefen: Hat ein Glaeubiger per E-Mail geantwortet?
// Das Programm holt die Kopfzeilen der Nachrichten seit dem ersten Anschreiben und vergleicht sie mit den angeschriebenen
// Glaeubigern der Akte: Absender-Adresse, Aktenzeichen des Glaeubigers im Betreff, Name des Mandanten oder eigenes Zeichen im
// Betreff. Passt eine Nachricht eindeutig, wird nur sie abgeholt; ihr Anhang (oder ihr Text) laeuft durch dieselbe Erkennung
// wie ein hochgeladenes Schreiben und liegt dann beim Glaeubiger zum Uebernehmen. Unklare Treffer stehen zur Auswahl.
const EINGANG = { laeuft: false, auto: '' };
async function eingangLaden() {
  try { S.eingang = await (await api('GET', '/api/eingang')).json(); } catch (e) { S.eingang = S.eingang || { aus: true }; }
}
const eingangBereit = () => !!(S.eingang && !S.eingang.aus && S.eingang.eingerichtet);
const postAkte = (a) => { const pe = (a.postEingang ??= {}); pe.gesehen ??= []; pe.offen ??= []; return pe; };
const FREIMAIL = /^(gmail|googlemail|gmx|web|t-online|outlook|hotmail|live|icloud|me|freenet|yahoo|aol|posteo|mailbox)\./;
const mailTeil = (adr) => String(adr || '').toLowerCase().split('@')[1] || '';
const eng = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const AUTOMATISCH = /abwesenheit|out of office|automatische antwort|auto.?reply|autoresponder|eingangsbest[aä]tigung|empfangsbest[aä]tigung|lesebest[aä]tigung|zustellbenachrichtigung|undeliverable|unzustellbar|delivery status/i;
const ALLERWELT = /^(gmbh|bank|banken|inkasso|sparkasse|versicherung|versicherungen|deutsche|deutschland|service|services|gesellschaft|rechtsanwalt|rechtsanwälte|rechtsanwaelte|kanzlei|finanz|finanzamt|forderungsmanagement|partner|kollegen|stadt|gemeinde|kundenservice)$/;

// Wie passt die Nachricht n zum Glaeubiger g der Akte a?
function postPasst(a, g, n) {
  const von = String(n.von || '').toLowerCase(), teil = mailTeil(von), betreff = eng(n.betreff);
  const wer = normName(`${n.name || ''} ${teil.replace(/\.[a-z]+$/, '')}`);
  const adresse = String(g.email || '').trim().toLowerCase();
  const gleich = !!adresse && adresse === von;
  const haus = !gleich && !!teil && !FREIMAIL.test(teil) && mailTeil(adresse) === teil;
  const worte = normName(`${g.name || ''} ${vTeile(g).name || ''}`).split(' ').filter((w) => w.length >= 5 && !ALLERWELT.test(w));
  const name = worte.some((w) => wer.includes(w));
  const az = `${g.az || ''},${g.vertreterAz || ''}`.split(/[,;/]| und | u\. /).map(eng).filter((x) => x.length >= 6).some((x) => betreff.includes(x));
  const mandant = eng(firmaName(a) || a.person.name), zeichen = eng(a.az);
  const akte = (mandant.length >= 4 && betreff.includes(mandant)) || (zeichen.length >= 5 && betreff.includes(zeichen));
  return { gleich, haus, name, az, akte, absender: gleich || haus || name };
}
// Wartet in keiner anderen Akte ein Glaeubiger mit derselben Adresse auf Antwort? Dann gehoert die Nachricht hierher.
function postEinzig(a, g) {
  const adresse = String(g.email || '').trim().toLowerCase(), teil = mailTeil(adresse);
  if (!adresse) return false;
  return !S.akten.some((b) => b !== a && (b.glaeubiger || []).some((h) => h.erst && !h.antwort
    && (String(h.email || '').trim().toLowerCase() === adresse || (!FREIMAIL.test(teil) && mailTeil(h.email) === teil))));
}
const postKey = (n) => n.id || 'nr' + n.uid;

// Nachricht abholen, als Antwort vermerken und Anhang oder Text durch die Erkennung schicken -> Zahl der gelesenen Schreiben
async function postZuordnen(a, n, i) {
  const g = a.glaeubiger[i], pe = postAkte(a);
  const m = await (await api('POST', '/api/eingang/hole', { uid: n.uid })).json();
  if (n.id && m.id && n.id !== m.id) throw new Error('Die Nachricht liegt im Postfach nicht mehr an derselben Stelle. Bitte das Postfach noch einmal prüfen.');
  const dateien = (m.anhaenge || []).map((x) => new File([Uint8Array.from(atob(x.daten), (c) => c.charCodeAt(0))], x.name, { type: x.typ }));
  if (!dateien.length && String(m.text || '').trim().length >= 20) {
    dateien.push(new File([`Betreff: ${m.betreff}\n\n${m.text}`], `E-Mail_${m.datum || heute()}_${String(g.name || 'Glaeubiger').replace(/[^A-Za-z0-9äöüÄÖÜß]+/g, '_').slice(0, 40)}.txt`, { type: 'text/plain' }));
  }
  const tag = m.datum && m.datum >= (g.erst || '') && m.datum <= heute() ? m.datum : heute();
  if (!g.antwort) g.antwort = tag;
  g.antwortPost = { datum: tag, von: m.von || n.von || '', betreff: String(m.betreff || n.betreff || '').slice(0, 200) };
  pe.gesehen = [...pe.gesehen, postKey(n)].slice(-400);
  pe.offen = pe.offen.filter((x) => x.key !== postKey(n));
  if (dateien.length) await leseEin(dateien, { fuer: i, still: true });
  return dateien.length;
}

async function postfachPruefen(a, leise) {
  if (EINGANG.laeuft || !eingangBereit()) return;
  if (PRUEF.laeuft) { if (!leise) toast('Es werden gerade Schreiben gelesen – bitte einen Moment warten.'); return; }
  const angeschrieben = a.glaeubiger.map((g, i) => ({ g, i })).filter((x) => x.g.erst && String(x.g.name || '').trim());
  if (!angeschrieben.length) { if (!leise) toast('Es wurde noch kein Gläubiger angeschrieben – es gibt nichts zu prüfen.'); return; }
  EINGANG.laeuft = true;
  if (aktuelleAkte() === a && location.hash.includes('/anschreiben')) zeichne();
  let zugeordnet = 0, gelesen = 0, fraglich = 0;
  try {
    await jetztSpeichern();
    const pe = postAkte(a);
    const seit = angeschrieben.map((x) => x.g.erst).sort()[0];
    const r = await (await api('POST', '/api/eingang/liste', { seit })).json();
    const bekannt = new Set([...pe.gesehen, ...pe.offen.map((x) => x.key)]);
    for (const n of [...(r.nachrichten || [])].reverse()) {          // aelteste zuerst
      const key = postKey(n);
      if (bekannt.has(key) || AUTOMATISCH.test(n.betreff || '') || /^(mailer-daemon|postmaster)@/i.test(n.von || '')) continue;
      const kand = angeschrieben.filter((x) => !n.datum || n.datum >= x.g.erst).map((x) => ({ i: x.i, p: postPasst(a, x.g, n) }));
      const sicher = kand.filter(({ i, p }) => p.az || (p.absender && p.akte) || ((p.gleich || p.haus) && postEinzig(a, a.glaeubiger[i])));
      const mitAz = sicher.filter((x) => x.p.az);
      const ziel = sicher.length === 1 ? sicher[0].i : (mitAz.length === 1 ? mitAz[0].i : -1);
      if (ziel >= 0) {
        try { gelesen += await postZuordnen(a, n, ziel); zugeordnet++; } catch (e) { toast(`${n.betreff || 'Nachricht'}: ${e.message}`, true); }
        continue;
      }
      const vielleicht = sicher.length ? sicher : kand.filter(({ p }) => p.absender);
      if (vielleicht.length || kand.some(({ p }) => p.akte)) {
        pe.offen.push({ key, uid: n.uid, id: n.id || '', von: n.von || '', name: n.name || '', betreff: n.betreff || '', datum: n.datum || '', i: vielleicht.length ? vielleicht[0].i : -1 });
        fraglich++;
      }
    }
    pe.offen = pe.offen.slice(-40);
    pe.zuletzt = heute();
    speichereAkte(a);
    if (zugeordnet || fraglich || !leise) {
      toast(zugeordnet || fraglich
        ? [zugeordnet ? `${zugeordnet === 1 ? '1 Antwort' : zugeordnet + ' Antworten'} im Postfach gefunden${gelesen ? ' – der Betrag steht unter „Gläubiger“ zum Übernehmen bereit' : ''}` : '',
          fraglich ? `${fraglich === 1 ? '1 Nachricht ist' : fraglich + ' Nachrichten sind'} nicht eindeutig – bitte unten zuordnen` : ''].filter(Boolean).join('. ') + '.'
        : 'Postfach geprüft: keine neue Antwort eines Gläubigers.');
    }
  } catch (e) { if (!leise) toast(e.message, true); } finally {
    EINGANG.laeuft = false;
    if (aktuelleAkte() === a && /\/(anschreiben|glaeubiger)/.test(location.hash)) zeichne();
  }
}

// Kasten im Reiter Anschreiben: Knopf, Stand und die nicht eindeutigen Nachrichten
function eingangKasten(a) {
  const e = S.eingang;
  if (!e || e.aus) return '';
  if (!e.eingerichtet) return '<p class="pruef-fuss">Antworten der Gläubiger per E-Mail selbst finden lassen: dazu einmal das Postfach unter <a href="#/einstellungen">Einstellungen › Posteingang prüfen</a> eintragen.</p>';
  const pe = postAkte(a), wahl = a.glaeubiger.map((g, i) => ({ g, i })).filter((x) => x.g.erst && String(x.g.name || '').trim());
  // einmal am Tag von selbst nachsehen, sobald der Reiter offen ist
  const marke = a.id + heute();
  if (pe.zuletzt !== heute() && EINGANG.auto !== marke && wahl.length && !EINGANG.laeuft) { EINGANG.auto = marke; setTimeout(() => { if (aktuelleAkte() === a) postfachPruefen(a, true); }, 600); }
  const zeilen = pe.offen.map((x, k) => `<div class="post-offen">
      <div class="post-offen-text"><b>${esc(x.betreff || '(ohne Betreff)')}</b><div class="klein">${x.datum ? Z.datum(x.datum) + ' · ' : ''}${esc(x.name ? x.name + ' · ' : '')}${esc(x.von)}</div></div>
      <div class="post-offen-wahl"><select id="postWahl${k}" aria-label="Gläubiger zu dieser Nachricht"><option value="">– Gläubiger wählen –</option>${wahl.map((w) => `<option value="${w.i}" ${w.i === x.i ? 'selected' : ''}>${w.i + 1}. ${esc(w.g.name)}</option>`).join('')}</select>
        <button class="knopf klein haupt" data-act="postOffenNimm" data-k="${k}">Zuordnen</button><button class="knopf klein" data-act="postOffenWeg" data-k="${k}">Gehört nicht dazu</button></div>
    </div>`).join('');
  return `<section class="karte" id="eingangKasten"><h2>Antworten im Postfach<span class="hinweis">${EINGANG.laeuft ? 'wird gerade geprüft …' : (pe.zuletzt ? 'zuletzt geprüft ' + (pe.zuletzt === heute() ? 'heute' : 'am ' + Z.datum(pe.zuletzt)) : 'noch nicht geprüft')} – ${esc(e.adresse)}</span></h2>
    <p class="ki-text" style="margin:0 0 12px">Das Programm sieht im Posteingang nach, ob ein angeschriebener Gläubiger geantwortet hat. Es vergleicht Absender, Aktenzeichen und den Namen des Mandanten im Betreff.
      Eine passende Antwort wird beim Gläubiger vermerkt, ihr Anhang gelesen – den neuen Betrag übernehmen Sie unter <a href="#/akte/${a.id}/glaeubiger">Gläubiger</a> mit einem Klick. Antworten per Brief oder Fax bitte wie bisher dort hochladen.</p>
    <p class="md-knoepfe" style="margin:0"><button class="knopf haupt" data-act="postfachPruefen" ${EINGANG.laeuft ? 'disabled' : ''}>${EINGANG.laeuft ? 'Postfach wird geprüft …' : 'Postfach prüfen'}</button></p>
    ${zeilen ? `<h3 style="margin:18px 0 4px">Nicht eindeutig – bitte zuordnen</h3>${zeilen}` : ''}
  </section>`;
}

Object.assign(aktionen, {
  postfachPruefen() { postfachPruefen(aktuelleAkte(), false); },
  async postOffenNimm(b) {
    const a = aktuelleAkte(), pe = postAkte(a), x = pe.offen[+b.dataset.k], wahl = document.getElementById('postWahl' + b.dataset.k);
    if (!x) return;
    if (!wahl || wahl.value === '') return toast('Bitte zuerst den Gläubiger wählen, von dem die Nachricht stammt.', true);
    if (PRUEF.laeuft) return toast('Es werden gerade Schreiben gelesen – bitte einen Moment warten.');
    const i = +wahl.value, g = a.glaeubiger[i];
    b.disabled = true; b.textContent = 'Wird geholt …';
    try {
      await jetztSpeichern();
      const gelesen = await postZuordnen(a, x, i);
      if (!g.email && x.von) g.email = x.von;          // beim naechsten Mal findet das Programm diesen Absender selbst
      speichereAkte(a);
      toast(`Als Antwort von ${g.name} vermerkt${gelesen ? ' – der Betrag steht unter „Gläubiger“ zum Übernehmen bereit' : ''}.`);
    } catch (e) { toast(e.message, true); } finally { if (aktuelleAkte() === a) zeichne(); }
  },
  postOffenWeg(b) {
    const a = aktuelleAkte(), pe = postAkte(a), x = pe.offen[+b.dataset.k];
    if (!x) return;
    pe.gesehen = [...pe.gesehen, x.key].slice(-400);
    pe.offen.splice(+b.dataset.k, 1);
    K.speichern(); zeichne();
  },
  async eingangSpeichern(b) {
    const w = (id) => document.getElementById(id), neu = { adresse: w('eingAdresse').value, host: w('eingHost').value, port: w('eingPort').value || 993, benutzer: w('eingBenutzer').value };
    if (w('eingPasswort').value) neu.passwort = w('eingPasswort').value;
    b.disabled = true;
    try {
      S.eingang = await (await api('PUT', '/api/eingang', neu)).json();
      if (b.dataset.test) { await api('POST', '/api/eingang/test', {}); toast('Verbindung steht: Das Postfach hat die Anmeldung angenommen.'); } else toast('Posteingang gespeichert.');
      zeichne();
    } catch (e) { zeichne(); toast(e.message, true); }
  },
  async eingangLeeren() {
    if (!confirm('Das hinterlegte Passwort des Postfachs löschen?\n\nDanach sieht das Programm nicht mehr selbst im Posteingang nach.')) return;
    try { S.eingang = await (await api('PUT', '/api/eingang', { passwort: '' })).json(); zeichne(); } catch (e) { toast(e.message, true); }
  },
});
app.addEventListener('change', async (e) => {
  if (e.target.id !== 'eingAdresse') return;
  const host = document.getElementById('eingHost');
  if (!host || host.value.trim()) return;
  try {
    const v = await (await api('POST', '/api/eingang/vorschlag', { adresse: e.target.value })).json();
    if (v.host && !host.value.trim()) host.value = v.host;
  } catch (_) { /* dann traegt das Buero den Server selbst ein */ }
});
function eingangKarte() {
  const p = S.eingang || {};
  if (p.aus || !S.eingang) return `<section class="karte" id="eingangKarte"><h2>Posteingang prüfen<span class="hinweis">${S.status.vorfuehrung ? 'in der Vorführung abgeschaltet' : 'hier abgeschaltet'}</span></h2>
    <p class="ki-text" style="margin:0">Im Programm trägt das Büro einmal sein eigenes Postfach ein. Danach sieht das Programm auf Knopfdruck nach, ob ein angeschriebener Gläubiger per E-Mail geantwortet hat,
      vermerkt die Antwort beim Gläubiger und liest den neuen Betrag aus dem Anhang.${S.status.vorfuehrung ? ' In der Vorführung wird kein Postfach angenommen.' : ''}</p></section>`;
  const f = (titel, id, wert, b, mehr = '') => `<label class="f b${b}"><span>${titel}</span><input id="${id}" value="${esc(wert ?? '')}" autocomplete="off" ${mehr}></label>`;
  return `<section class="karte" id="eingangKarte"><h2>Posteingang prüfen<span class="hinweis">${p.eingerichtet ? 'eingerichtet – ' + esc(p.adresse) : 'noch nicht eingerichtet'}</span></h2>
    <p class="ki-text">Mit dem eigenen Postfach sieht das Programm nach, ob ein angeschriebener Gläubiger per E-Mail geantwortet hat (Reiter „Anschreiben“ der Akte, Knopf „Postfach prüfen“).
      Das Postfach wird dabei nur gelesen: Nichts wird gelöscht, verschoben oder als gelesen markiert, und versendet wird hier nichts.
      ${p.fern ? 'Im Browser liegt das Passwort verschlüsselt bei der Online-Ablage; sie holt die Nachrichten bei Ihrem Mailserver ab und speichert sie nicht.' : 'Das Passwort bleibt auf diesem Rechner, geschützt mit Ihrem Windows-Benutzer.'}
      Viele Anbieter (Gmail, GMX, Web.de) verlangen dafür ein eigenes „App-Passwort“ oder die Freigabe von IMAP in den Einstellungen des Postfachs. Postfächer bei Microsoft (Outlook.com, Hotmail, Microsoft 365) lassen die Anmeldung mit Passwort nicht mehr zu.</p>
    ${p.fern && !p.verbunden ? '<div class="hinweisbox">Die Online-Ablage ist gerade nicht erreichbar – der Stand des Postfachs lässt sich nicht anzeigen.</div>' : ''}
    ${p.unlesbar ? '<div class="hinweisbox">Das hinterlegte Passwort ist nicht mehr lesbar. Bitte neu eintragen.</div>' : ''}
    <div class="raster">
      ${f('E-Mail-Adresse des Postfachs', 'eingAdresse', p.adresse || '', 6, `type="email" placeholder="${esc((S.einst.kanzlei || {}).email || 'buero@beispiel.de')}"`)}
      ${f('Server für den Posteingang (IMAP)', 'eingHost', p.host || '', 4, 'placeholder="z. B. imap.gmx.net – wird bei bekannten Anbietern vorgeschlagen"')}
      ${f('Port', 'eingPort', p.port || 993, 2, 'inputmode="numeric" placeholder="993"')}
      ${f('Benutzername (leer = Adresse)', 'eingBenutzer', p.benutzer || '', 6)}
      ${f(p.passwort ? 'Passwort – hinterlegt, zum Ändern neu eintragen' : 'Passwort des Postfachs', 'eingPasswort', '', 6, `type="password" autocomplete="new-password" placeholder="${p.passwort ? '••••••••' : ''}"`)}
    </div>
    <p class="md-knoepfe" style="margin-top:14px"><button class="knopf haupt" data-act="eingangSpeichern">Speichern</button>
      <button class="knopf" data-act="eingangSpeichern" data-test="1">Speichern und Verbindung prüfen</button>
      ${p.passwort ? '<button class="knopf" data-act="eingangLeeren">Passwort löschen</button>' : ''}</p>
  </section>`;
}

// ---------------------------------------------------------------- Plan: pfaendbarer Betrag, Angebot, Quote je Glaeubiger
// Pfaendungsfreigrenzen nach § 850c ZPO, Monatsbetraege. Quelle: Pfaendungsfreigrenzenbekanntmachungen (BGBl. 2025 I Nr. 110, 2026 I Nr. 80).
// Sie aendern sich jedes Jahr zum 1. Juli; das Buero kann in den Einstellungen neuere Werte eintragen.
const PFAENDUNG = [
  { ab: '2025-07-01', grund: 1555.00, erste: 585.23, weitere: 326.04, hoechst: 4766.99 },
  { ab: '2026-07-01', grund: 1587.40, erste: 597.42, weitere: 332.83, hoechst: 4866.30 },
];
const pfEingebaut = (tag = heute()) => [...PFAENDUNG].reverse().find((x) => x.ab <= tag) || PFAENDUNG[0];
function pfGrenzen() {
  const e = S.einst.pfaendung || {};
  const eigen = { grund: Z.zahl(e.grund), erste: Z.zahl(e.erste), weitere: Z.zahl(e.weitere), hoechst: Z.zahl(e.hoechst) };
  if (eigen.grund > 0 && eigen.erste > 0 && eigen.weitere > 0 && eigen.hoechst > eigen.grund) return Object.assign(eigen, { ab: e.ab || '', eigen: true });
  return pfEingebaut();
}
// Die Grenzen gelten jeweils bis zum 30. Juni des Folgejahres
function pfVeraltet(g) {
  const d = tagVon(g.ab);
  return !!d && heute() >= `${d.getFullYear() + (d.getMonth() >= 6 ? 1 : 0)}-07-01`;
}
// Pfaendbarer Teil des Monatsnettos: Netto auf volle 10 Euro abrunden; vom Betrag ueber dem Freibetrag sind 3/10 unpfaendbar,
// dazu 2/10 fuer die erste und je 1/10 fuer die zweite bis fuenfte unterhaltsberechtigte Person; ueber dem Hoechstbetrag alles.
function pfaendbar(netto, personen, g = pfGrenzen()) {
  const k = Math.min(5, Math.max(0, parseInt(personen, 10) || 0)), c = (x) => Math.round(x * 100);
  const frei = c(g.grund) + (k ? c(g.erste) + (k - 1) * c(g.weitere) : 0);
  const zehntel = 7 - (k ? k + 1 : 0);
  const basis = Math.floor(Math.min(c(netto), c(g.hoechst)) / 1000) * 1000;
  let p = Math.max(0, Math.round((basis - frei) * zehntel / 10));
  if (c(netto) > c(g.hoechst)) p += c(netto) - c(g.hoechst);
  return p / 100;
}
// Betrag (in Cent) nach Gewichten aufteilen, ohne dass durch Rundung ein Cent fehlt oder zu viel ist
function verteile(betrag, gewichte) {
  const summe = gewichte.reduce((s, x) => s + x, 0);
  if (!(summe > 0) || !(betrag > 0)) return gewichte.map(() => 0);
  const roh = gewichte.map((w) => betrag * w / summe), teile = roh.map(Math.floor);
  const rest = betrag - teile.reduce((s, x) => s + x, 0);
  roh.map((r, i) => [r - teile[i], i]).sort((x, y) => y[0] - x[0] || x[1] - y[1]).slice(0, rest).forEach(([, i]) => { teile[i]++; });
  return teile;
}

const PLAN_ARTEN = [['raten', 'Ratenplan – feste monatliche Raten'], ['einmal', 'Einmalzahlung'], ['null', 'Nullplan – derzeit keine Zahlung möglich']];
// Leistungen, die wie Arbeitseinkommen gepfaendet werden koennen; alles andere wird nicht mitgerechnet (das Buero kann den Betrag ueberschreiben)
const PF_EINKOMMEN = ['rente', 'versorgung', 'betriebsrente', 'fortlaufend', 'privatrente', 'alg1', 'krankengeld', 'bu', 'hinterbliebene'];
const eurC = (cent) => Z.eur(cent / 100) || '0,00';
const prozent = (x) => (x * 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function planRechnung(a) {
  const p = a.plan, mit = [], ohne = [];
  const arbeit = Z.zahl(a.einkommen.arbeit.netto) || 0;
  if (arbeit) mit.push(['Arbeitseinkommen', arbeit]);
  (a.einkommen.leistungen || []).forEach((l) => {
    const b = Z.zahl(l.betrag) || 0;
    if (b) (PF_EINKOMMEN.includes(l.art) ? mit : ohne).push([Z.label(Z.LEISTUNGEN, l.art), b]);
  });
  const nettoAuto = Math.round(mit.reduce((s, t) => s + t[1], 0) * 100) / 100;
  const netto = Z.zahl(p.netto) ?? nettoAuto;
  const persAuto = Math.min(5, Z.unterhaltListe(a).length);
  const persEin = parseInt(p.personen, 10);
  const personen = isNaN(persEin) ? persAuto : Math.min(5, Math.max(0, persEin));
  const grenzen = pfGrenzen(), pf = pfaendbar(netto, personen, grenzen);
  const rate = Math.max(0, Z.zahl(p.rate) ?? pf), einmal = Math.max(0, Z.zahl(p.einmal) || 0);
  const art = p.art || (rate > 0 ? 'raten' : 'null');
  const lz = parseInt(p.laufzeit, 10), laufzeit = lz >= 1 ? Math.min(lz, 36) : 36;   // hoechstens 36 Monate, wie das Insolvenzverfahren
  const t = new Date(), beginn = p.beginn || isoTag(new Date(t.getFullYear(), t.getMonth() + 2, 5));          // die Raten sind am Tag des Beginns fällig
  const gl = Z.glListe(a), forderung = gl.map((g) => Math.round(Z.glSumme(g) * 100)), summe = forderung.reduce((s, x) => s + x, 0);
  const mtl = art === 'raten' ? verteile(Math.round(rate * 100), forderung) : forderung.map(() => 0);
  const ges = art === 'raten' ? mtl.map((m) => m * laufzeit) : (art === 'einmal' ? verteile(Math.round(einmal * 100), forderung) : forderung.map(() => 0));
  const gesamt = ges.reduce((s, x) => s + x, 0);
  return { mit, ohne, nettoAuto, netto, persAuto, personen, grenzen, pf, rate, einmal, art, auto: !p.art, laufzeit, beginn, summe, gesamt,
    quote: summe ? gesamt / summe : 0, mtlSumme: mtl.reduce((s, x) => s + x, 0),
    zeilen: gl.map((g, i) => ({ g, forderung: forderung[i], anteil: summe ? forderung[i] / summe : 0, mtl: mtl[i], gesamt: ges[i] })) };
}
function planFehler(pr) {
  if (!pr.zeilen.length || !pr.summe) return 'Für den Plan müssen Gläubiger mit Forderungsbeträgen erfasst sein.';
  if (pr.art === 'raten' && !(pr.rate > 0)) return 'Die monatliche Rate ist 0 – bitte eine Rate eintragen oder den Nullplan wählen.';
  if (pr.art === 'einmal' && !(pr.einmal > 0)) return 'Bitte den Betrag der Einmalzahlung eintragen.';
  return '';
}
// Glaeubiger, die das Zweitschreiben noch bekommen
const planOffen = (a) => Z.glListe(a).filter((g) => !g.zweit && !g.planAntwort && glMitAnschrift(g));
function planSatz(a, pr) {
  if (pr.art === 'raten') return `Ratenplan: ${pr.laufzeit} Monatsraten von insgesamt ${Z.eur(pr.rate)} EUR ab ${Z.datum(pr.beginn)}, zusammen ${eurC(pr.gesamt)} EUR (Quote ${prozent(pr.quote)} %)`;
  if (pr.art === 'einmal') return `Einmalzahlung von insgesamt ${eurC(pr.gesamt)} EUR, fällig am ${Z.datum(pr.beginn)} (Quote ${prozent(pr.quote)} %)`;
  return `Nullplan: derzeit keine Zahlungen; ${istKapital(a) ? 'verteilbare Überschüsse' : 'pfändbare Beträge'}, die innerhalb von ${pr.laufzeit} Monaten ab ${Z.datum(pr.beginn)} entstehen, werden nach Quote verteilt`;
}
// Persoenliche Verhaeltnisse des Schuldners in einem Satz, fuer den Plan und das Zweitschreiben
function planVerhaeltnisse(a, pr) {
  const p = a.person, fam = Z.label(Z.FAMILIENSTAND, p.familienstand);
  return [fam, `${pr.personen} unterhaltsberechtigte ${pr.personen === 1 ? 'Person' : 'Personen'}`, p.erwerbslos ? 'zurzeit erwerbslos' : (p.taetigAls ? 'tätig als ' + p.taetigAls : ''),
    `Nettoeinkommen monatlich ${Z.eur(pr.netto) || '0,00'} EUR`].filter(Boolean).join(', ');
}
const planPfaendbar = (pr) => (pr.pf > 0 ? `${Z.eur(pr.pf)} EUR monatlich` : 'kein pfändbarer Betrag');
// Werte fuer die Platzhalter des Zweitschreibens
function planWerte(a, pr, g) {
  const z = pr.zeilen.find((x) => x.g === g) || { forderung: 0, anteil: 0, mtl: 0, gesamt: 0 }, kap = istKapital(a);
  const anrede = anredeVon(a), wer = firmaName(a) || (anrede ? `${anrede === 'frau' ? 'Frau' : 'Herr'} ${String(a.person.name || '').trim()}` : Z.voll(a.person));
  const eur = (cent) => eurC(cent) + ' €', nummer = pr.zeilen.findIndex((x) => x.g === g) + 1;
  const dauer = pr.laufzeit % 12 === 0 ? (pr.laufzeit === 12 ? 'einem Jahr' : `${pr.laufzeit / 12} Jahren`) : `${pr.laufzeit} Monaten`;
  const beginn = `beginnt am ${Z.datum(pr.beginn)}, vorausgesetzt, dass bis dahin eine Einigung zustande kommt`;
  const zurueck = `erhält ${wer} den entwerteten Vollstreckungstitel zurück, eine Bewilligung zur Löschung bei der Schufa und ein Erledigungsschreiben.`;
  let angebot;
  if (pr.art === 'raten') {
    angebot = `${kap ? `Unser außergerichtlicher Einigungsvorschlag sieht eine Laufzeit von ${dauer} vor` : `Analog zur Wohlverhaltensperiode im gerichtlichen Verfahren sieht unser außergerichtlicher Einigungsvorschlag eine Laufzeit von ${dauer} vor`}. Während der Laufzeit zahlt ${wer} eine **monatliche feste Gesamtrate von ${Z.eur(pr.rate)} €**. Diese Beträge werden nach der sich für jeden Gläubiger errechnenden Quote auf alle beteiligten Gläubiger verteilt.\n\n`
      + `Auf Ihre Forderung errechnet sich ein Gesamttilgungsangebot von ${eur(z.gesamt)}, nähere Einzelheiten entnehmen Sie bitte dem beigefügten Zahlungsplan. Ihre Forderung ist die laufende Nummer ${nummer}.\n\n`
      + 'Diese Beträge gelten für den Zeitpunkt der Erstellung des Schuldenbereinigungsplans.\n\n'
      + (kap ? '' : 'Bei einer wesentlichen Verbesserung der Einkommenssituation von dauerhaft mindestens 10 % oder bei einem Wegfall von Unterhaltspflichten erfolgt eine Anhebung der Rate entsprechend dem dann pfändbaren Betrag gem. § 850c ZPO.\n\n')
      + `Der Zahlungsplan ${beginn}. Die Raten sind jeweils zum ${Z.tagImMonat(pr.beginn)} fällig.\n\n`
      + `Nach Zahlung der letzten Rate ${zurueck}`;
  } else if (pr.art === 'einmal') {
    angebot = `${wer} bietet an, zur Abgeltung aller Forderungen **einmalig insgesamt ${eur(pr.gesamt)}** zu zahlen. Der Betrag wird nach der sich für jeden Gläubiger errechnenden Quote auf alle beteiligten Gläubiger verteilt.\n\n`
      + `Auf Ihre Forderung errechnet sich ein Tilgungsangebot von ${eur(z.gesamt)}, nähere Einzelheiten entnehmen Sie bitte dem beigefügten Zahlungsplan. Ihre Forderung ist die laufende Nummer ${nummer}.\n\n`
      + `Die Zahlung ist am ${Z.datum(pr.beginn)} fällig, vorausgesetzt, dass bis dahin eine Einigung zustande kommt.\n\n`
      + `Nach der Zahlung ${zurueck}`;
  } else {
    angebot = `${wer} verfügt derzeit ${kap ? 'über kein verwertbares Vermögen' : 'weder über pfändbares Einkommen noch über verwertbares Vermögen'}. Zahlungen können deshalb zurzeit nicht angeboten werden (Nullplan). `
      + `Entstehen innerhalb von ${pr.laufzeit} Monaten ab dem ${Z.datum(pr.beginn)} ${kap ? 'verteilbare Überschüsse' : 'pfändbare Einkommensanteile'}, werden sie nach der sich für jeden Gläubiger errechnenden Quote an die Gläubiger verteilt. Ihre Forderung ist die laufende Nummer ${nummer} des beigefügten Plans.`;
  }
  // Alter, Familie und Einkommen in den Worten der Vorlage
  const geb = tagVon(a.person.geburtsdatum), jetzt = new Date();
  const jahre = geb ? jetzt.getFullYear() - geb.getFullYear() - (jetzt.getMonth() < geb.getMonth() || (jetzt.getMonth() === geb.getMonth() && jetzt.getDate() < geb.getDate()) ? 1 : 0) : 0;
  const fam = Z.label(Z.FAMILIENSTAND, a.person.familienstand) || '';
  // Wem? Stehen die Angehoerigen in der Akte (Einkommen & Ausgaben), werden sie benannt: "ihrem minderjaehrigen Kind"
  const leute = Z.unterhaltListe(a);
  const besitz = (einzahl) => (anrede === 'frau' ? (einzahl ? 'ihrem' : 'ihren') : (anrede === 'herr' ? (einzahl ? 'seinem' : 'seinen') : (einzahl ? 'dem' : 'den')));
  let wem = pr.personen === 1 ? 'einer Person' : pr.personen + ' Personen';
  if (pr.personen && leute.length === pr.personen) {
    const istKind = (u) => /kind|sohn|tochter/i.test(u.verhaeltnis || ''), kinder = leute.filter(istKind), andere = leute.filter((u) => !istKind(u));
    const jung = (u) => { const g = tagVon(u.geb); if (!g) return null; const j = jetzt.getFullYear() - g.getFullYear() - (jetzt.getMonth() < g.getMonth() || (jetzt.getMonth() === g.getMonth() && jetzt.getDate() < g.getDate()) ? 1 : 0); return j < 18; };
    const alle = kinder.length && kinder.every((u) => jung(u) === true), keins = kinder.length && kinder.every((u) => jung(u) === false);
    const art = alle ? 'minderjährigen ' : (keins ? 'volljährigen ' : '');
    const teile = [];
    if (kinder.length) teile.push(kinder.length === 1 ? `${besitz(true)} ${art}Kind` : `${besitz(false)} ${kinder.length} ${art}Kindern`);
    andere.forEach((u) => { const v = String(u.verhaeltnis || '').trim(); teile.push(/ehe|gatt|partner|mann|frau/i.test(v) ? `${besitz(true)} Ehegatten` : 'einer weiteren Person'); });
    wem = teile.length > 1 ? teile.slice(0, -1).join(', ') + ' und ' + teile[teile.length - 1] : teile[0];
  }
  const unterhalt = pr.personen ? `${wem} gegenüber zum Unterhalt verpflichtet` : 'niemandem zum Unterhalt verpflichtet';
  const familie = [jahre > 0 && jahre < 120 ? `${jahre} Jahre alt` : '', fam].filter(Boolean);
  const quellen = pr.mit.map((t) => (t[0] === 'Arbeitseinkommen' ? 'Erwerbstätigkeit' : t[0]));
  const einkommen = pr.netto > 0 ? `verfügt über Einkommen${quellen.length ? ' aus ' + quellen.join(' und ') : ''} von monatlich netto ${Z.eur(pr.netto)} €` : 'verfügt derzeit über kein eigenes Einkommen';
  const beiUnterhalt = pr.personen ? `bei ${pr.personen === 1 ? 'einer Unterhaltsverpflichtung' : pr.personen + ' Unterhaltsverpflichtungen'}` : 'ohne Unterhaltsverpflichtung';
  return { 'verhältnisse': planVerhaeltnisse(a, pr), 'pfändbar': planPfaendbar(pr), 'angebot': angebot, 'quote': prozent(pr.quote), 'ihre-rate': eur(z.mtl), 'ihr-betrag': eur(z.gesamt), 'forderung': eur(z.forderung),
    'gesamtschulden': eur(pr.summe), 'gläubigerzahl': String(pr.zeilen.length), 'laufzeit': String(pr.laufzeit), 'planbeginn': Z.datum(pr.beginn),
    'alter': familie.length ? familie.join(', ') + ' und ' : '', 'familie': unterhalt, 'einkommen': einkommen, 'rate': Z.eur(pr.rate) + ' €', 'nummer': String(nummer), 'laufzeit-text': dauer,
    'pfändbar-satz': pr.pf > 0 ? `Somit ergibt sich ${beiUnterhalt} ein pfändbarer Betrag nach der Tabelle zu § 850c ZPO von ${Z.eur(pr.pf)} € monatlich.` : `Somit ergibt sich ${beiUnterhalt} nach der Tabelle zu § 850c ZPO kein pfändbarer Betrag.` };
}
// Der Plan als Tabelle (PDF): eigene Datei und Anlage zu jedem Zweitschreiben
function planTabelle(a, pr, tag) {
  const kz = gbBuero(a), raten = pr.art === 'raten';
  const spalte = (alle, nurRaten) => (raten ? alle : alle.filter((_, i) => i !== nurRaten));
  return {
    titel: 'Außergerichtlicher Schuldenbereinigungsplan',
    unter: [firmaName(a) ? Z.zeile(a.firma.name, a.firma.strasse, Z.plzOrt(a.firma)) : Z.zeile(Z.voll(a.person), a.person.geburtsdatum ? 'geb. ' + Z.datum(a.person.geburtsdatum) : '', a.person.strasse, Z.plzOrt(a.person)),
      Z.zeile(a.az ? 'Aktenzeichen ' + a.az : '', 'Stand ' + Z.datum(tag || heute())), planSatz(a, pr),
      ...(firmaName(a) ? [] : [`Persönliche Verhältnisse: ${planVerhaeltnisse(a, pr)}. Pfändbar nach § 850c ZPO: ${planPfaendbar(pr)}.`])],
    kopf: spalte(['Nr.', 'Gläubiger, Anschrift', 'Aktenzeichen des Gläubigers', 'Forderung EUR', 'Anteil %', 'monatlich EUR', 'Zahlung gesamt EUR'], 5),
    breiten: spalte([3, 24, 13, 10, 7, 9, 10], 5),
    rechts: raten ? [3, 4, 5, 6] : [3, 4, 5],
    zeilen: pr.zeilen.map((z, i) => spalte([i + 1, Z.zeile(z.g.name, z.g.strasse, Z.plzOrt(z.g)), z.g.az || '', eurC(z.forderung), prozent(z.anteil), eurC(z.mtl), eurC(z.gesamt)], 5)),
    summe: spalte(['', `Summe (${pr.zeilen.length} Gläubiger)`, '', eurC(pr.summe), '100,00', eurC(pr.mtlSumme), eurC(pr.gesamt)], 5),
    fuss: Z.zeile(kz.name, kz.strasse, kz.plzOrt),
  };
}

// Den Plan so festhalten, wie er gerade verschickt wird: Genau diese Fassung liegt später dem Antrag bei
function planMerken(a) {
  const pr = planRechnung(a);
  a.einigung.plan = { am: heute(), art: pr.art, rate: pr.rate, einmal: pr.einmal, laufzeit: pr.laufzeit, beginn: pr.beginn, summe: pr.summe, gesamt: pr.gesamt, zahl: pr.zeilen.length, tabelle: planTabelle(a, pr) };
  return a.einigung.plan;
}
// Der außergerichtliche Plan für den Antrag: die verschickte Fassung, sonst aus den Angaben der Akte; null, solange er nicht verschickt ist
function planFuerAntrag(a) {
  if (!istVerbraucher(a)) return null;
  const st = einigungAntrag(a), tag = Z.planTag(a, st), alt = a.einigung.plan;
  if (!tag) return null;
  if (alt && alt.tabelle) return Object.assign({}, alt.tabelle, { unter: (alt.tabelle.unter || []).map((z) => z.replace(/Stand \d{2}\.\d{2}\.\d{4}$/, 'Stand ' + Z.datum(tag))) });
  const pr = planRechnung(a);
  return planFehler(pr) ? null : planTabelle(a, pr, tag);
}

// ---- Auswertung: Wie viele Gläubiger haben dem Plan zugestimmt, wie viele nicht?
// Auf der Seite gilt der heutige Tag. Im Antrag gilt der Tag des Antrags: Liegt er in der Zukunft, sind Fristen bis dahin abgelaufen.
const einigungAntrag = (a) => Z.einigungStand(a, a.antrag.datum && a.antrag.datum > heute() ? a.antrag.datum : '', fristNach);
const AUSWERTUNG = [['ja', 'stimmen zu', 'stimmt zu', '<path d="M5 12.5l4.5 4.5L19 7.5"/>'], ['still', 'keine Antwort', 'keine Antwort', '<path d="M6 12h12"/>'], ['laeuft', 'Frist läuft noch', 'Frist läuft', '<circle cx="12" cy="12" r="7.5"/><path d="M12 8v4.3l2.8 1.7"/>'],
  ['ohne', 'Plan nicht verschickt', 'nicht verschickt', '<rect x="4.5" y="7" width="15" height="10.5" rx="1.5"/><path d="M5 8l7 5.2L19 8"/>'], ['nein', 'lehnen ab', 'lehnt ab', '<path d="M7 7l10 10M17 7L7 17"/>']];
const AUSW_FOLGE = ['ja', 'nein', 'still', 'laeuft', 'ohne'];          // Reihenfolge in Kacheln und Tabelle; in den Balken steht die Ablehnung am anderen Ende
function auswertungTeile(st) {
  const n = st.gl.length;
  return AUSWERTUNG.map(([k, titel, einzeln, bild]) => { const summe = st.betrag(st[k]); return { k, titel, einzeln, bild, liste: st[k], n: st[k].length, summe, kopf: n ? st[k].length / n : 0, teil: st.summe ? summe / st.summe : 0 }; });
}
// Das Ergebnis in Sätzen, für das PDF und (ohne den Satz zum Scheitern, der dort die Überschrift ist) für die Seite
function auswertungSaetze(st, seite) {
  const n = st.gl.length, ja = st.ja.length, l = [];
  if (n && ja === n) return ['Alle Gläubiger haben dem Plan zugestimmt. Die außergerichtliche Einigung ist zustande gekommen.'];
  const nichts = st.gescheitert ? `Keiner der ${n} Gläubiger hat zugestimmt` : `Bisher hat keiner der ${n} Gläubiger ${st.nein.length ? 'zugestimmt' : 'geantwortet'}`;
  l.push(`${ja ? `Zugestimmt ${ja === 1 ? 'hat' : 'haben'} ${st.gescheitert ? '' : 'bisher '}${ja} von ${n} Gläubigern` : (n === 1 ? nichts.replace('keiner der 1 Gläubiger', 'der einzige Gläubiger nicht').replace('Keiner der 1 Gläubiger hat', 'Der einzige Gläubiger hat nicht') : nichts)}${ja ? ` mit ${Z.eur(st.jaSumme) || '0,00'} EUR von ${Z.eur(st.summe) || '0,00'} EUR (${prozent(st.summe ? st.jaSumme / st.summe : 0)} % der Forderungssumme)` : ''}.`);
  if (st.gescheitert && !seite) l.push(`Die außergerichtliche Einigung ist ${st.am ? `am ${Z.datum(st.am)} ` : ''}endgültig gescheitert${st.offen && st.laut ? '; das steht fest, auch wenn noch Antworten fehlen' : ''}.`);
  if (!st.gescheitert && (st.laeuft.length || st.ohne.length)) l.push([st.laeuft.length ? `${st.laeuft.length === 1 ? 'Ein Gläubiger kann' : st.laeuft.length + ' Gläubiger können'} noch bis ${Z.datum(st.laeuft.map(st.ende).sort().pop())} antworten` : '', st.ohne.length ? `an ${st.ohne.length === 1 ? 'einen Gläubiger' : st.ohne.length + ' Gläubiger'} ist der Plan noch nicht verschickt` : ''].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) + '.');
  if (st.mehrheit) l.push('Mehr als die Hälfte nach Köpfen und Summen hat zugestimmt: Das Gericht kann die fehlenden Zustimmungen auf Antrag ersetzen (§ 309 InsO).');
  else if (st.gescheitert) l.push('Eine Ersetzung der fehlenden Zustimmungen durch das Gericht setzt mehr als die Hälfte nach Köpfen und Summen voraus (§ 309 InsO); das ist ' + (st.laeuft.length ? 'bisher ' : '') + 'nicht erreicht.');
  return l;
}
// Die Auswertung als Blatt für den Antrag und die Akte
function auswertungTabelle(a) {
  const st = einigungAntrag(a), teile = auswertungTeile(st), n = st.gl.length, kz = gbBuero(a);
  const wort = { ja: 'Zustimmung', nein: 'Ablehnung', still: 'keine Antwort innerhalb der Frist', laeuft: 'noch keine Antwort, Frist läuft', ohne: 'Plan nicht verschickt' }, von = (g) => teile.find((x) => x.liste.includes(g)).k;
  const zeigen = AUSW_FOLGE.map((k) => teile.find((x) => x.k === k)).filter((x) => x.n || ['ja', 'nein', 'still'].includes(x.k));
  return {
    titel: 'Auswertung der Antworten auf den außergerichtlichen Schuldenbereinigungsplan',
    unter: [firmaName(a) ? Z.zeile(a.firma.name, a.firma.strasse, Z.plzOrt(a.firma)) : Z.zeile(Z.voll(a.person), a.person.geburtsdatum ? 'geb. ' + Z.datum(a.person.geburtsdatum) : '', a.person.strasse, Z.plzOrt(a.person)),
      Z.zeile(a.az ? 'Aktenzeichen ' + a.az : '', Z.planTag(a, st) ? 'Plan vom ' + Z.datum(Z.planTag(a, st)) : '', 'Stand ' + Z.datum(a.antrag.datum > heute() ? a.antrag.datum : heute())), ...auswertungSaetze(st)],
    kurz: { kopf: ['Ergebnis', 'Gläubiger', 'Anteil nach Köpfen %', 'Forderungen EUR', 'Anteil nach Summen %'], breiten: [14, 6, 10, 9, 10], rechts: [1, 2, 3, 4], anteil: 0.72,
      zeilen: zeigen.map((x) => [wort[x.k].replace(/^./, (c) => c.toUpperCase()), String(x.n), prozent(x.kopf), Z.eur(x.summe) || '0,00', prozent(x.teil)]),
      summe: ['Summe', String(n), n ? '100,00' : '0,00', Z.eur(st.summe) || '0,00', st.summe ? '100,00' : '0,00'] },
    kopf: ['Nr.', 'Gläubiger', 'Aktenzeichen des Gläubigers', 'Forderung EUR', 'Anteil %', 'Plan verschickt', 'Antwort', 'Antwort am', 'Angegebener Grund'],
    breiten: [3, 20, 12, 9, 6, 8, 12, 9, 17], rechts: [3, 4],
    zeilen: st.gl.map((g, i) => { const k = von(g); return [i + 1, g.name || '', g.az || '', Z.eur(Z.glSumme(g)) || '0,00', prozent(st.summe ? Z.glSumme(g) / st.summe : 0), Z.datum(g.zweit), wort[k],
      g.planAntwort ? Z.datum(g.planAntwortAm) : (g.zweit ? 'Frist bis ' + Z.datum(st.ende(g)) : ''), k === 'nein' ? g.planGrund || '' : '']; }),
    summe: ['', `Summe (${n} Gläubiger)`, '', Z.eur(st.summe) || '0,00', st.summe ? '100,00' : '0,00', '', '', '', ''],
    fuss: Z.zeile(kz.name, kz.strasse, kz.plzOrt),
  };
}
const auswertungFuerAntrag = (a) => (istVerbraucher(a) && einigungAntrag(a).erfasst ? auswertungTabelle(a) : null);
// Seite „Plan & Auswertung“: Kacheln, zwei Balken (nach Köpfen und nach Forderungen) und das Ergebnis
function auswertungKarte(a) {
  const st = Z.einigungStand(a, '', fristNach), priv = istVerbraucher(a), n = st.gl.length, ohneTag = st.gl.filter((g) => !g.zweit);
  const datum = ohneTag.length ? `<span class="ausw-datum"><input type="date" class="tagfeld" id="planAlleAm" max="${heute()}" aria-label="Plan verschickt am"><button type="button" class="knopf klein" data-act="planAlleVerschickt">bei ${ohneTag.length === n ? `allen ${n} Gläubigern` : (ohneTag.length === 1 ? 'einem Gläubiger' : `den übrigen ${ohneTag.length} Gläubigern`)} eintragen</button></span>` : '';
  if (!st.erfasst) {
    return !priv ? '' : `<section class="karte ausw" id="auswertung"><h2>Auswertung: Wer stimmt dem Plan zu?<span class="hinweis">daraus entstehen Anlage 2 und 2 A</span></h2>
      <p class="ki-text">Noch ist keine Antwort eingetragen. In drei Schritten ist die Auswertung fertig:</p>
      <ol class="ausw-schritte">
        <li><div><b>Plan verschicken</b> – unten mit „Zweitschreiben erzeugen“. Ist der Plan schon verschickt, genügt das Datum: ${datum}</div></li>
        <li><div><b>Antworten eintragen</b> – in der Tabelle bei jedem Gläubiger „stimmt zu“ oder „lehnt ab“ wählen. <button type="button" class="knopf klein" data-act="planAntworten">Zur Tabelle</button></div></li>
        <li><div><b>Fertig</b> – das Programm zählt aus, wer zugestimmt, abgelehnt oder in ${fristTage()} Tagen nicht geantwortet hat, und füllt Anlage 2 und 2 A aus.</div></li>
      </ol></section>`;
  }
  const teile = auswertungTeile(st).filter((x) => x.n || ['ja', 'still', 'nein'].includes(x.k)), gewinn = st.ja.length === n;
  const kachel = (x) => `<div class="ausw-kachel ${x.k}${x.n ? '' : ' null'}"><span class="ausw-bild"><svg viewBox="0 0 24 24" aria-hidden="true">${x.bild}</svg></span><div><span>${x.titel}</span><b>${x.n}<small> von ${n}</small></b><em>${Z.eur(x.summe) || '0,00'} €<i>${prozent(x.teil)} %</i></em></div></div>`;
  const balken = (titel, wert, einheit) => { const da = teile.filter((x) => x[wert] > 0), ja = teile.find((x) => x.k === 'ja');
    return `<div class="ausw-zeile"><span class="ausw-name">${titel}</span><div class="ausw-leiste" role="img" aria-label="${titel}: ${da.map((x) => `${x.titel} ${prozent(x[wert])} %`).join(', ')}">${da.map((x) => `<i class="${x.k}" style="flex-grow:${(x[wert] * 100).toFixed(3)}" title="${x.titel}: ${einheit(x)} (${prozent(x[wert])} %)"></i>`).join('')}</div><span class="ausw-wert"><b>${prozent(ja[wert])} %</b> Zustimmung</span></div>`; };
  const saetze = auswertungSaetze(st, true), stA = einigungAntrag(a), spaeter = !st.gescheitert && stA.gescheitert, keine = !st.ja.length && !st.nein.length && st.still.length > 0;
  const anders = Z.planAenderungen(a.einigung.plan, planRechnung(a));
  return `<section class="karte ausw" id="auswertung"><h2>Auswertung: Wer stimmt dem Plan zu?<span class="hinweis">${priv ? 'daraus entstehen Anlage 2 und 2 A · ' : ''}Stand ${Z.datum(heute())}</span></h2>
    <div class="ausw-kacheln">${AUSW_FOLGE.map((k) => teile.find((x) => x.k === k)).filter(Boolean).map(kachel).join('')}</div>
    <div class="ausw-balken">${balken('nach Köpfen', 'kopf', (x) => `${x.n} Gläubiger`)}${balken('nach Forderungen', 'teil', (x) => `${Z.eur(x.summe) || '0,00'} €`)}
      <p class="ausw-haelfte">Gestrichelte Linie: die Hälfte. Liegt die Zustimmung in beiden Balken darüber, kann das Gericht die fehlenden Zustimmungen ersetzen (§ 309 InsO).</p></div>
    <div class="ausw-fazit ${gewinn ? 'ja' : (st.gescheitert ? 'nein' : 'laeuft')}"><b>${esc(gewinn ? 'Einigung erreicht.' : (st.gescheitert ? `Der außergerichtliche Einigungsversuch ist ${st.am ? `am ${Z.datum(st.am)} ` : ''}gescheitert${st.offen && st.laut ? ' – das steht schon fest, auch wenn noch Antworten fehlen' : ''}.` : 'Noch offen.'))}</b> ${esc(saetze.join(' '))}
      ${keine ? '<b>Es ist noch keine einzige Antwort eingetragen – bitte prüfen, ob Gläubiger geantwortet haben.</b>' : (st.gescheitert && !gewinn ? 'Der Insolvenzantrag kann jetzt gestellt werden.' : '')}${spaeter ? ` Im Antrag mit Datum ${esc(Z.datum(a.antrag.datum))} gilt die Einigung als gescheitert, weil die Fristen bis dahin abgelaufen sind.` : ''}</div>
    ${anders.length ? `<div class="hinweisbox">Verschickt wurde der Plan vom ${esc(Z.datum(a.einigung.plan.am))}. Seitdem hat sich geändert: ${esc(anders.join('; '))}. Dem Antrag liegt die verschickte Fassung bei${priv ? ', die Unterschiede stehen in Anlage 2 A' : ''}.
      <button type="button" class="knopf klein" data-act="planAlt">Verschickten Plan ansehen</button> <button type="button" class="knopf klein" data-act="planAltWeg" title="Nur wenn die Gläubiger den Plan mit den heutigen Angaben bekommen haben">Heutigen Plan als verschickt eintragen</button></div>` : ''}
    ${ohneTag.length ? `<p class="ausw-nach">Plan auf anderem Weg verschickt? Datum ${datum}</p>` : ''}
    <div class="ausw-knoepfe">
      <button type="button" class="knopf${keine || (st.offen && !st.gescheitert) ? ' haupt' : ''}" data-act="planAntworten">Antworten eintragen</button>
      <button type="button" class="knopf" data-act="auswertungPdf">Auswertung als PDF</button><button type="button" class="knopf" data-act="druck" data-fid="auswertung">${DRUCK_BILD}Drucken</button>
      ${priv ? `<a class="knopf" href="#/akte/${a.id}/formular/vinso/4">Anlage 2 ansehen</a><a class="knopf" href="#/akte/${a.id}/formular/vinso/5">Anlage 2 A ansehen</a>` : ''}
      ${st.gescheitert && !gewinn ? `<a class="knopf${keine ? '' : ' haupt'}" href="#/akte/${a.id}/formulare">Zum Insolvenzantrag</a>` : ''}
    </div></section>`;
}
// Reiter „Formulare“: die Auswertung und der außergerichtliche Plan als eigene Blätter
function einigungFk(a) {
  if (!istVerbraucher(a)) return '';
  const st = einigungAntrag(a), plan = planFuerAntrag(a);
  return `<div class="fk"><h2>Auswertung der Gläubiger-Antworten</h2><p>Wer dem außergerichtlichen Plan zugestimmt hat und wer nicht · Grundlage für Anlage 2 und 2 A · liegt beim Drucken aller Formulare bei</p>
        <div class="stand">${st.erfasst ? `<span class="a">${st.ja.length} von ${st.gl.length} ${st.ja.length === 1 ? 'stimmt' : 'stimmen'} zu, ${st.nein.length} ${st.nein.length === 1 ? 'lehnt' : 'lehnen'} ab, ${st.stumm.length} ohne Antwort</span>` : '<span class="m">noch keine Antworten eingetragen</span>'}</div>
        <div class="aktionen"><a class="knopf${st.erfasst ? '' : ' haupt'}" href="#/akte/${a.id}/plan">${st.erfasst ? 'Ansehen und ergänzen' : 'Antworten eintragen'}</a>
          <button class="knopf" data-act="auswertungPdf" ${st.erfasst ? '' : 'disabled'}>PDF herunterladen</button>
          <button class="knopf" data-act="druck" data-fid="auswertung" ${st.erfasst ? '' : 'disabled'}>${DRUCK_BILD}Drucken</button></div></div>
      <div class="fk"><h2>Außergerichtlicher Schuldenbereinigungsplan</h2><p>Der gescheiterte Plan muss dem Antrag beiliegen (§ 305 InsO)${plan ? ` · verschickt am ${esc(Z.datum(Z.planTag(a, st)))} · liegt beim Drucken aller Formulare bei` : ''}</p>
        <div class="stand">${plan ? '' : `<span class="m">${st.raus.length ? 'Angebot noch unvollständig' : 'noch nicht verschickt'}</span>`}</div>
        <div class="aktionen"><a class="knopf" href="#/akte/${a.id}/plan">Ansehen und ergänzen</a>
          <button class="knopf" data-act="planAlt" ${plan ? '' : 'disabled'}>PDF herunterladen</button>
          <button class="knopf" data-act="druck" data-fid="planAntrag" ${plan ? '' : 'disabled'}>${DRUCK_BILD}Drucken</button></div></div>`;
}
Object.assign(aktionen, {
  planAntworten() { const k = document.getElementById('planAntworten'); if (k) k.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  // Plan auf anderem Weg verschickt: das Datum bei allen Gläubigern eintragen, bei denen noch keines steht
  planAlleVerschickt() {
    const a = aktuelleAkte(), el = document.getElementById('planAlleAm'), tag = (el && el.value) || '';
    if (!tagVon(tag)) { if (el) el.focus(); return toast('Bitte zuerst das Datum wählen, an dem der Plan verschickt wurde.', true); }
    if (tag > heute()) return toast('Das Datum liegt in der Zukunft.', true);
    const wer = Z.glListe(a).filter((g) => !g.zweit);
    wer.forEach((g) => { g.zweit = tag; });
    speichereAkte(a); zeichne();
    toast(`Versand am ${Z.datum(tag)} bei ${wer.length === 1 ? 'einem Gläubiger' : wer.length + ' Gläubigern'} eingetragen.`, false, { text: 'Rückgängig', aktion() {
      wer.forEach((g) => { if (g.zweit === tag) g.zweit = ''; });
      speichereAkte(a);
      if (aktuelleAkte() === a) zeichne();
      this.closest('div').remove();
    } });
  },
  async auswertungPdf() {
    const a = aktuelleAkte(), r = await api('POST', '/api/tabelle/pdf', auswertungTabelle(a));
    herunterladen(await r.blob(), briefDatei(a, 'Auswertung-Antworten') + '.pdf');
  },
  async planAlt() {
    const a = aktuelleAkte(), alt = a.einigung.plan, tab = planFuerAntrag(a) || (alt && alt.tabelle);
    if (!tab) return;
    const r = await api('POST', '/api/tabelle/pdf', tab);
    herunterladen(await r.blob(), briefDatei(a, 'Aussergerichtlicher-Plan') + '.pdf');
  },
  planAltWeg() {
    const a = aktuelleAkte(), alt = a.einigung.plan;
    if (!alt || !confirm('Den Plan mit den heutigen Angaben als verschickt eintragen?\n\nNur richtig, wenn die Gläubiger genau diesen Plan bekommen haben. Die bisher gespeicherte Fassung wird dabei ersetzt.')) return;
    const neu = planMerken(a);
    neu.am = alt.am;
    speichereAkte(a); zeichne();
  },
});

// Verbraucherinsolvenz: Angaben zum Scheitern der Einigung (Anlagen 2 und 2 A) und Texte zum gerichtlichen Plan (Anlagen 7 B und 7 C)
const GRUENDE_ABLEHNUNG = ['Quote zu gering', 'Nullplan wird grundsätzlich abgelehnt', 'Laufzeit zu lang', 'Abtretung oder andere Sicherheit soll bestehen bleiben', 'Forderung aus unerlaubter Handlung', 'Bürge oder Mithaftender vorhanden', 'ohne Begründung'];
// Was das Programm in Anlage 2 A einsetzt, solange ein Feld leer ist
const vorschlagText = (id, text) => `<p class="f b12 vorschlag"${text ? '' : ' hidden'}>Leer gelassen steht im Antrag: „<span data-out="${id}">${esc(text)}</span>“</p>`;
function einigungKarten(a) {
  if (!istVerbraucher(a)) return '';
  const e = a.einigung, st = einigungAntrag(a), a2 = Z.anlage2A(a, st, planRechnung(a)), v = a2.vorschlag, leer = (k) => !String(e[k] || '').trim();
  const wahl = (k, opt) => [['', v[k] ? `automatisch: ${Z.label(opt, v[k])}` : ''], ...opt];
  return karte('Scheitern der Einigung', `<p class="ki-text">Aus den Antworten der Gläubiger: ${st.laut ? `gescheitert${st.vorschlag ? ' am ' + esc(Z.datum(st.vorschlag)) : ''}, zugestimmt haben ${st.ja.length} von ${st.gl.length} Gläubigern.` : 'noch nicht gescheitert – ein Gläubiger lehnt ab oder die Frist läuft ohne Antwort ab.'} Was hier leer bleibt, setzt das Programm aus den Antworten ein; ein eigener Eintrag geht vor.</p>` + raster(
    feld(`Endgültig gescheitert am${st.vorschlag ? ` (leer = ${Z.datum(st.vorschlag)})` : ''}`, 'einigung.gescheitertAm', { typ: 'date', b: 4, neu: true }),
    feld(`Als wesentliche Gründe für die Ablehnung wurden genannt${v.gruende ? ' (leer = Vorschlag)' : ''}`, 'einigung.gruende', { typ: 'area', b: 12, zeilen: 3, ph: v.gruende ? '' : 'oben bei jeder Ablehnung den Grund eintragen oder hier zusammenfassen' }),
    leer('gruende') ? vorschlagText('eg.gruende', v.gruende) : '',
    feld('Nach Aufnahme der Verhandlungen hat die Zwangsvollstreckung betrieben (Gläubiger; sonst leer)', 'einigung.vollstreckung', { b: 12 }),
    feld('Aktenzeichen des Gerichts oder Gerichtsvollziehers', 'einigung.vollstreckungAz', { b: 6 }), feld('Amtsgericht', 'einigung.vollstreckungGericht', { b: 6 }),
    feld('Der gerichtliche Plan unterscheidet sich vom außergerichtlichen', 'einigung.abweichung', { typ: 'select', neu: true, ohneLeer: true, b: 6, opt: wahl('abweichung', [['nein', 'nicht'], ['ja', 'in folgenden Punkten']]) }),
    feld('Das gerichtliche Schuldenbereinigungsverfahren erscheint', 'einigung.aussicht', { typ: 'select', neu: true, ohneLeer: true, b: 6, opt: wahl('aussicht', [['ja', 'aussichtsreich'], ['nein', 'nicht aussichtsreich']]) }),
    ...(a2.abweichung === 'ja' ? [feld(`Unterschiede${v.abweichungText ? ' (leer = Vorschlag)' : ''}`, 'einigung.abweichungText', { typ: 'area', b: 12, zeilen: 3 }), leer('abweichungText') ? vorschlagText('eg.abweichungText', v.abweichungText) : ''] : []),
    ...(a2.aussicht ? [feld(`Begründung${a2.aussicht === v.aussicht ? ' (leer = Vorschlag)' : ''}`, 'einigung.aussichtText', { typ: 'area', b: 12, zeilen: 3 }), leer('aussichtText') && a2.aussicht === v.aussicht ? vorschlagText('eg.aussichtText', v.aussichtText) : ''] : [])), 'für die Bescheinigung – Anlagen 2 und 2 A') +
  karte('Regelungen zum Plan', raster(
    feld('Sicherheiten der Gläubiger', 'plan.sicherheiten', { typ: 'select', ohneLeer: true, b: 12, opt: Z.PLAN_SICHERHEITEN }),
    feld('Ergänzende Regelungen (stehen zusätzlich in Anlage 7 B)', 'plan.regelungen', { typ: 'area', b: 12, zeilen: 3 }),
    feld('Erläuterungen zum Plan (leer = die Anlage 7 C entfällt)', 'plan.erlaeuterung', { typ: 'area', b: 12, zeilen: 3 })), 'gerichtlicher Schuldenbereinigungsplan – Anlagen 7 B und 7 C');
}
function tabPlan(a) {
  const pr = planRechnung(a), g = pr.grenzen;
  if (!pr.zeilen.length) return `<div class="karte leer-hinweis"><b>Noch keine Gläubiger erfasst</b>Der Plan verteilt das Angebot auf die Gläubiger der Akte.
    <p><a class="knopf haupt" href="#/akte/${a.id}/glaeubiger">Zu den Gläubigern</a></p></div>`;
  const liste = (t) => t.map(([n, b]) => `${esc(n)} ${Z.eur(b)} €`).join(', ');
  const frei = g.grund + (pr.personen ? g.erste + (pr.personen - 1) * g.weitere : 0);
  const fehler = planFehler(pr), offen = planOffen(a);
  const ja = pr.zeilen.filter((z) => z.g.planAntwort === 'ja');
  const raten = pr.art === 'raten';
  const zeilen = pr.zeilen.map((z) => {
    const i = a.glaeubiger.indexOf(z.g), mit = glMitAnschrift(z.g);
    const frist = z.g.zweit && !z.g.planAntwort ? fristNach(z.g.zweit) : '';
    return `<tr>
      <td><b>${i + 1}. ${esc(z.g.name || 'ohne Namen')}</b>${mit ? '' : '<div class="klein fehlt">Anschrift fehlt</div>'}</td>
      <td class="r" data-t="Forderung">${eurC(z.forderung)} €</td><td class="r" data-t="Anteil">${prozent(z.anteil)} %</td>
      ${raten ? `<td class="r" data-t="monatlich">${eurC(z.mtl)} €</td>` : ''}<td class="r" data-t="Zahlung gesamt"><b>${eurC(z.gesamt)} €</b></td>
      <td data-t="Plan versandt"><input type="date" class="tagfeld" data-p="glaeubiger.${i}.zweit" data-neu="1" value="${esc(z.g.zweit || '')}" aria-label="Plan versandt am – ${esc(z.g.name)}">${frist ? `<div class="klein${frist < heute() ? ' fehlt' : ''}">Frist ${esc(Z.datum(frist))}</div>` : ''}</td>
      <td data-t="Antwort"><select class="tagfeld antwort-${esc(z.g.planAntwort || 'offen')}" data-p="glaeubiger.${i}.planAntwort" data-neu="1" aria-label="Antwort auf den Plan – ${esc(z.g.name)}">
        ${[['', !frist ? '–' : (frist < heute() ? 'keine Antwort' : 'noch offen')], ['ja', 'stimmt zu'], ['nein', 'lehnt ab']].map(([k, l]) => `<option value="${k}" ${(z.g.planAntwort || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>${z.g.planAntwort ? `<input type="date" class="tagfeld" data-p="glaeubiger.${i}.planAntwortAm" data-neu="1" value="${esc(z.g.planAntwortAm || '')}" title="Tag der Antwort" aria-label="Tag der Antwort – ${esc(z.g.name)}">` : ''}</td>
      <td class="brief-knoepfe"><button class="knopf klein" data-act="briefEinzel" data-i="${i}" data-art="plan" ${mit && !fehler ? '' : 'disabled'} title="Zweitschreiben mit Plan als PDF ansehen – ändert nichts an der Akte">Brief</button>${z.g.email ? `<button class="knopf klein" data-act="briefMail" data-i="${i}" data-art="plan" ${mit && !fehler ? '' : 'disabled'} title="E-Mail-Entwurf mit Schreiben und Plan im Anhang">E-Mail</button>` : ''}${postKnopfEinzel(z.g, i, 'plan', !(mit && !fehler))}</td>
    </tr>${z.g.planAntwort === 'nein' ? `<tr class="grundzeile"><td colspan="${raten ? 8 : 7}"><label><span>Grund der Ablehnung</span><input type="text" data-p="glaeubiger.${i}.planGrund" value="${esc(z.g.planGrund || '')}" list="gruendeAblehnung" autocomplete="off" placeholder="z. B. Quote zu gering" aria-label="Grund der Ablehnung – ${esc(z.g.name)}"></label></td></tr>` : ''}`;
  }).join('');
  return (pfVeraltet(g) ? `<div class="hinweisbox">Die hinterlegten Pfändungsfreigrenzen gelten seit ${esc(Z.datum(g.ab))} und sind inzwischen wahrscheinlich überholt (Anpassung jedes Jahr zum 1. Juli). Bitte die neuen Werte unter <a href="#/einstellungen">Einstellungen</a> eintragen.</div>` : '') + auswertungKarte(a) +
    `<section class="karte"><h2>Pfändbarer Betrag<span class="hinweis">§ 850c ZPO · Freigrenzen ${g.eigen ? 'aus den Einstellungen' : 'gültig seit ' + esc(Z.datum(g.ab))}</span></h2>
      <div class="raster">
        ${feld('Nettoeinkommen monatlich', 'plan.netto', { typ: 'num', b: 3, neu: true, ph: Z.eur(pr.nettoAuto) || '0,00' })}
        ${feld('Unterhaltsberechtigte Personen', 'plan.personen', { b: 3, neu: true, ph: String(pr.persAuto) })}
        <div class="f b6 plan-ergebnis"><span>Pfändbar monatlich</span><b>${Z.eur(pr.pf) || '0,00'} €</b></div>
      </div>
      <p class="pruef-fuss">Leere Felder rechnen mit den Angaben der Akte: ${pr.mit.length ? liste(pr.mit) : 'kein pfändbares Einkommen erfasst'}${pr.ohne.length ? `. Nicht mitgerechnet: ${liste(pr.ohne)}` : ''}; ${pr.persAuto} unterhaltsberechtigte ${pr.persAuto === 1 ? 'Person' : 'Personen'}.
        Gerechnet mit ${Z.eur(pr.netto) || '0,00'} € netto und ${pr.personen} ${pr.personen === 1 ? 'Person' : 'Personen'}: unpfändbar sind ${Z.eur(frei)} € und ${10 - 7 + (pr.personen ? pr.personen + 1 : 0)}/10 des Mehrbetrags.</p></section>
    <section class="karte"><h2>Angebot an die Gläubiger</h2>
      <div class="raster">
        ${feld('Art des Plans', 'plan.art', { typ: 'select', ohneLeer: true, neu: true, b: 4, opt: [['', `automatisch – derzeit ${raten ? 'Ratenplan' : (pr.art === 'einmal' ? 'Einmalzahlung' : 'Nullplan')}`], ...PLAN_ARTEN] })}
        ${raten ? feld('Monatliche Rate für alle Gläubiger', 'plan.rate', { typ: 'num', b: 3, neu: true, ph: Z.eur(pr.pf) || '0,00' }) : ''}
        ${pr.art === 'einmal' ? feld('Einmalzahlung für alle Gläubiger', 'plan.einmal', { typ: 'num', b: 3, neu: true }) : ''}
        ${pr.art !== 'einmal' ? feld('Laufzeit in Monaten (höchstens 36)', 'plan.laufzeit', { b: 2, neu: true, ph: '36' }) : ''}
        ${feld(pr.art === 'einmal' ? 'Fällig am' : 'Beginn', 'plan.beginn', { typ: 'date', b: 3, neu: true })}
      </div>
      <p class="pruef-fuss">${esc(planSatz(a, pr))}.${a.plan.beginn ? '' : ' Ohne Eintrag gilt als Beginn der 5. des übernächsten Monats.'}</p></section>
    ${fehler ? `<div class="hinweisbox">${esc(fehler)}</div>` : ''}
    <div class="summenzeile">
      <div><span>Forderungen</span><b>${eurC(pr.summe)} €</b></div>
      <div><span>Angebot gesamt</span><b>${eurC(pr.gesamt)} €</b></div>
      <div><span>Quote</span><b>${prozent(pr.quote)} %</b></div>
      <div><span>Zustimmung</span><b>${ja.length} von ${pr.zeilen.length}</b></div>
      <span style="flex:1"></span>
      <button class="knopf" data-act="planPdf" ${fehler ? 'disabled' : ''}>Plan als PDF</button>
      ${offen.length ? `<button class="knopf haupt" data-act="briefAlle" data-art="plan" ${fehler ? 'disabled' : ''}>${offen.length} Zweitschreiben erzeugen</button>` : ''}
      ${postKnopfAlle(a, 'plan', !!fehler)}
    </div>
    <section class="karte tabelle" id="planAntworten"><div class="tabelle-rahmen"><table class="liste briefliste plantab${raten ? ' raten' : ''}">
      <thead><tr><th>Gläubiger</th><th class="r">Forderung</th><th class="r">Anteil</th>${raten ? '<th class="r">monatlich</th>' : ''}<th class="r">Zahlung gesamt</th><th>Plan versandt</th><th>Antwort</th><th></th></tr></thead>
      <tbody>${zeilen}</tbody></table></div><datalist id="gruendeAblehnung">${GRUENDE_ABLEHNUNG.map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist></section>
    <p class="pruef-fuss plan-fuss">„Zweitschreiben erzeugen“ erstellt für jeden Gläubiger das Zweitschreiben mit dem Plan als Anlage in einem PDF und trägt das heutige Datum ein; Antwortfrist ${fristTage()} Tage. Brieftext: <a href="#/einstellungen">Einstellungen</a>.</p>` + einigungKarten(a);
}
aktionen.planPdf = async () => {
  const a = aktuelleAkte(), pr = planRechnung(a), f = planFehler(pr);
  if (f) return toast(f, true);
  const r = await api('POST', '/api/tabelle/pdf', planTabelle(a, pr));
  herunterladen(await r.blob(), briefDatei(a, 'Schuldenbereinigungsplan') + '.pdf');
};

function pfKarte() {
  ergaenze(S.einst, { pfaendung: { ab: '', grund: '', erste: '', weitere: '', hoechst: '' } });
  const e = pfEingebaut(), g = pfGrenzen(), p = S.einst.pfaendung;
  const teilweise = !g.eigen && Object.values(p).some((v) => String(v || '').trim());
  return `<section class="karte" id="pfKarte"><h2>Pfändungsfreigrenzen<span class="hinweis">§ 850c ZPO · Monatsbeträge für den Plan-Rechner</span></h2>
    <p class="ki-text">Eingebaut sind die Werte der Bekanntmachung, gültig seit ${esc(Z.datum(e.ab))}. Die Grenzen werden jedes Jahr zum 1. Juli angepasst.
      Tragen Sie dann hier die neuen Werte ein – leere Felder bedeuten: eingebaute Werte verwenden.</p>
    ${pfVeraltet(g) ? '<div class="hinweisbox">Die verwendeten Werte sind inzwischen wahrscheinlich überholt. Bitte die aktuelle Pfändungsfreigrenzenbekanntmachung eintragen.</div>' : ''}
    ${teilweise ? '<div class="hinweisbox">Eigene Werte gelten erst, wenn alle vier Beträge eingetragen sind. Bis dahin wird mit den eingebauten Werten gerechnet.</div>' : ''}
    <div class="raster">
      ${feld('Eigene Werte gültig ab', 'pfaendung.ab', { typ: 'date', b: 2, neu: true })}
      ${feld('Unpfändbarer Grundbetrag', 'pfaendung.grund', { typ: 'num', b: 2, neu: true, ph: Z.eur(e.grund) })}
      ${feld('Erhöhung 1. Person', 'pfaendung.erste', { typ: 'num', b: 2, neu: true, ph: Z.eur(e.erste) })}
      ${feld('Erhöhung 2. bis 5. Person', 'pfaendung.weitere', { typ: 'num', b: 3, neu: true, ph: Z.eur(e.weitere) })}
      ${feld('Höchstbetrag', 'pfaendung.hoechst', { typ: 'num', b: 3, neu: true, ph: Z.eur(e.hoechst) })}
    </div></section>`;
}

// Gespeichert wird nur, was vom Muster abweicht - so kommen verbesserte Mustertexte spaeterer Programmfassungen an
function einstZumSpeichern() {
  const e = JSON.parse(JSON.stringify(S.einst)), b = e.briefe;
  if (b) {
    Object.keys(BRIEF_STANDARD).forEach((k) => { if (JSON.stringify(b[k]) === JSON.stringify(BRIEF_STANDARD[k])) delete b[k]; });
    if (!Object.keys(b).length) delete e.briefe;
  }
  if (e.mandant) {
    Object.keys(MANDANT_STANDARD).forEach((k) => { if (JSON.stringify(e.mandant[k]) === JSON.stringify(MANDANT_STANDARD[k])) delete e.mandant[k]; });
    if (!Object.keys(e.mandant).length) delete e.mandant;
  }
  if (e.upload) {
    const st = uploadStandard();
    Object.keys(st).forEach((k) => { if (e.upload[k] === st[k]) delete e.upload[k]; });
    if (!Object.keys(e.upload).length) delete e.upload;
  }
  if (e.gerichtBrief) {
    Object.keys(GERICHT_STANDARD).forEach((k) => { if (JSON.stringify(e.gerichtBrief[k]) === JSON.stringify(GERICHT_STANDARD[k])) delete e.gerichtBrief[k]; });
    if (!Object.keys(e.gerichtBrief).length) delete e.gerichtBrief;
  }
  if (e.rechnung && JSON.stringify(e.rechnung) === JSON.stringify(RECHNUNG_STANDARD)) delete e.rechnung;
  if (e.pfaendung && !Object.values(e.pfaendung).some((v) => String(v || '').trim())) delete e.pfaendung;
  return e;
}

function briefKarte() {
  const b = briefe();
  return `<section class="karte" id="briefKarte"><h2>Anschreiben an Gläubiger<span class="hinweis">Brieftexte und Antwortfrist</span></h2>
    <div class="hinweisbox" style="margin-bottom:14px">Die Texte sind Muster. Bitte vor dem ersten Versand prüfen und an die Arbeitsweise Ihres Büros anpassen.</div>
    <div class="raster" style="align-items:start">${feld('Antwortfrist in Tagen', 'briefe.fristTage', { b: 2 })}
      <div class="f b8 brief-platzhalter"><span>Platzhalter – werden beim Erzeugen aus der Akte ersetzt</span><div>${PLATZHALTER.map((p) => `<code>{${esc(p)}}</code>`).join(' ')}</div></div></div>
    ${BRIEF_ARTEN.map(([k, titel]) => `<details class="brief-vorlage"><summary>${esc(titel)}${JSON.stringify(b[k]) === JSON.stringify(BRIEF_STANDARD[k]) ? '' : '<span class="hinweis">angepasst</span>'}</summary>
      <div class="raster">${feld('Betreff', `briefe.${k}.betreff`, { b: 12 })}${feld('Text', `briefe.${k}.text`, { typ: 'area', b: 12, zeilen: 14 })}</div>
      <p style="margin:10px 0 0"><button class="knopf klein" data-act="briefMuster" data-art="${k}">Mustertext wiederherstellen</button></p></details>`).join('')}
  </section>`;
}

// ---------------------------------------------------------------- Einstellungen
function ansichtEinstellungen() {
  ergaenze(S.einst, { kanzlei: { name: '', berater: '', strasse: '', plzOrt: '', telefon: '', email: '', telefax: '', web: '', zusatz: '', qualifikation: '', sprechzeiten: '', stelle: '', stelleText: '', sachbearbeiter: '', anerkennung: { behoerde: '', datum: '', az: '' } }, briefkoepfe: [], standard: { gerichtOrt: '', gerichtStrasse: '', gerichtPlzOrt: '', ort: '' } });
  let timer;
  K = { wurzel: S.einst, speichern: () => { stand('Speichert …'); clearTimeout(timer); timer = setTimeout(() => api('PUT', '/api/einstellungen', einstZumSpeichern()).then(() => stand('Alle Änderungen gespeichert'), (e) => toast(e.message, true)), 400); } };
  rahmen(`<div class="kopf"><div><h1>Einstellungen</h1><div class="unter">Angaben des Büros, die in die Formulare übernommen werden</div></div></div>` +
    karte('Büro / Verfahrensbevollmächtigter', raster(
      feld('Name des Büros / der Kanzlei', 'kanzlei.name', { b: 6 }), feld('Berater/in', 'kanzlei.berater', { b: 6 }),
      feld('Straße und Hausnummer', 'kanzlei.strasse', { b: 6 }), feld('PLZ und Ort', 'kanzlei.plzOrt', { b: 6, ph: '12345 Musterstadt' }),
      feld('Telefon', 'kanzlei.telefon', { b: 6 }), feld('E-Mail', 'kanzlei.email', { b: 6 }),
      feld('Telefax', 'kanzlei.telefax', { b: 6 }), feld('Internetseite', 'kanzlei.web', { b: 6 }),
      feld('Sachbearbeiter/in, falls jemand anderes die Akten führt', 'kanzlei.sachbearbeiter', { b: 6 }), '<div class="f b6 luecke"></div>',
      feld('Zusatz unter dem Namen (Briefkopf)', 'kanzlei.zusatz', { b: 6, ph: 'z. B. Anerkannte Beratungsstelle nach § 305 InsO' }), feld('Berufsbezeichnungen (mit ; getrennt)', 'kanzlei.qualifikation', { b: 6, ph: 'z. B. Dipl.-Betriebswirt; Bilanzbuchhalter' }),
      feld('Sprechzeiten (Fußzeile der Briefe)', 'kanzlei.sprechzeiten', { b: 12, ph: 'z. B. Mo. – Fr. 08:00 – 12:00 Uhr sowie 13:00 – 16:00 Uhr' })), 'erscheint im Antrag unter „Verfahrensbevollmächtigter“') +
    karte('Anerkennung als geeignete Stelle', '<p class="ki-text">Die Angaben stehen in der Bescheinigung über das Scheitern der Einigung (Anlage 2 der Privatinsolvenz, § 305 Abs. 1 Nr. 1 InsO). Behörde, Bescheid und Aktenzeichen nennen nur anerkannte Schuldnerberatungsstellen; bei Rechtsanwälten, Notaren und Steuerberatern wird der Beruf angekreuzt.</p>' + raster(
      ...stelleFelder(S.einst.kanzlei, 'kanzlei.'),
      feld('Anerkennende Behörde', 'kanzlei.anerkennung.behoerde', { b: 6, ph: 'z. B. Bezirksregierung Düsseldorf' }), feld('Bescheid vom', 'kanzlei.anerkennung.datum', { typ: 'date' }), feld('Aktenzeichen des Bescheids', 'kanzlei.anerkennung.az'))) +
    karte('Vorgaben für neue Akten', raster(
      feld('Amtsgericht (Ort)', 'standard.gerichtOrt'), feld('Straße / Postfach des Gerichts', 'standard.gerichtStrasse'),
      feld('PLZ und Ort des Gerichts', 'standard.gerichtPlzOrt'), feld('Ort der Unterschrift', 'standard.ort'))) +
    `<section class="karte"><h2>Ablage</h2><p style="margin:0;color:var(--leise)">${S.status.test
        ? 'Das Programm läuft vollständig in diesem Browser auf Ihrem eigenen Gerät, gelesen und gerechnet wird nur dort. Akten, Schreiben und Unterlagen werden zusätzlich verschlüsselt in der Online-Ablage gespeichert und sind auf jedem Gerät da, auf dem Sie sich anmelden. Der Schlüssel entsteht aus Ihrem Passwort und verlässt den Browser nicht. Erzeugte PDF-Dateien landen im Download-Ordner. Nur wenn unten die Suche nach Anschriften eingeschaltet ist, geht dafür der Name eines Gläubigers an die KI. Für das zuständige Gericht werden Postleitzahl und Wohnort beim Gerichtsverzeichnis der Justiz abgefragt.'
        : S.status.online
        ? 'Im eigenen Büro läuft das Programm nur auf dem eigenen Rechner und überträgt nichts ins Internet, solange die KI-Unterstützung ausgeschaltet ist. Nur diese Vorführung ist online erreichbar.'
        : 'Das Programm läuft nur auf diesem Rechner und überträgt nichts ins Internet, solange die KI-Unterstützung ausgeschaltet und unter „Posteingang prüfen“ kein Postfach eingetragen ist. Einzige Ausnahme: Für das zuständige Gericht werden Postleitzahl und Wohnort beim Gerichtsverzeichnis der Justiz abgefragt.'}</p></section>` + postKarte() + eingangKarte() + mandantKarte() + uploadKarte() + briefkopfKarte() + gerichtVorlageKarte() + (typeof portalKarte === 'function' ? portalKarte() : '') + briefKarte() + pfKarte() + kiKarte() + korbKarte());
}

// ---------------------------------------------------------------- KI-Unterstuetzung (freiwillig, eigener Schluessel des Bueros)
function kiKarte() {
  if (S.status.test && S.status.kiAus) return `<section class="karte" id="kiKarte"><h2>KI-Unterstützung<span class="hinweis">im Portal abgeschaltet</span></h2>
    <p class="ki-text" style="margin:0">Im installierten Programm kann das Büro einen eigenen API-Schlüssel hinterlegen. Dann schlägt das Programm fehlende Anschriften im Internet nach
      und lässt Schreiben zusätzlich von der KI lesen. Im Portal wird kein Schlüssel angenommen und nichts an eine KI übertragen.</p></section>`;
  if (S.status.vorfuehrung) return `<section class="karte" id="kiKarte"><h2>KI-Unterstützung<span class="hinweis">in der Vorführung abgeschaltet</span></h2>
    <p class="ki-text" style="margin:0">Im installierten Programm kann das Büro einen eigenen API-Schlüssel hinterlegen. Dann schlägt das Programm fehlende Anschriften im Internet nach
      und lässt Schreiben zusätzlich von der KI lesen. In der Vorführung wird kein Schlüssel angenommen und nichts an eine KI übertragen.</p></section>`;
  const k = S.ki || {}, v = k.verbrauch || {};
  const fern = !!k.fern;          // Programm im Browser: Schlüssel und Suche liegen bei der Online-Ablage
  let zustand;
  if (fern && !k.verbunden) zustand = '<b>Keine Verbindung zur Online-Ablage</b> – ob ein Schlüssel hinterlegt ist, lässt sich gerade nicht abfragen.';
  else if (!k.bibliothek) zustand = '<b>Die KI-Bibliothek ist noch nicht eingerichtet.</b> Bitte das Programm einmal mit Internetverbindung über start.bat starten.';
  else if (k.unlesbar) zustand = fern ? '<b>Der hinterlegte Schlüssel ist nach dem Wechsel des Passworts nicht mehr lesbar.</b> Bitte neu eintragen.'
    : '<b>Der gespeicherte Schlüssel lässt sich hier nicht entschlüsseln</b> (anderer Rechner oder anderes Windows-Konto). Bitte neu eintragen.';
  else if (k.schluessel) zustand = `Schlüssel hinterlegt (endet auf …${esc(k.endung)}).`;
  else zustand = 'Kein Schlüssel hinterlegt – die KI-Unterstützung ist aus' + (!fern && (k.recherche || k.lesen) ? '; die Schalter unten wirken erst mit Schlüssel.' : '.');
  const seit = v.seit ? new Date(v.seit + 'T00:00:00').toLocaleDateString('de-DE') : '';
  const verbrauch = v.anfragen ? `Bisher ${v.anfragen} KI-Anfragen und ${v.suchen} Websuchen seit ${seit}, geschätzt ${String(v.usd.toFixed(2)).replace('.', ',')} US-Dollar. Maßgeblich ist die Abrechnung bei Anthropic. ` : '';
  const zeile = `<p class="ki-zustand">${zustand}</p>
    <div class="ki-zeile"><input type="password" id="kiSchluessel" class="suche" placeholder="sk-ant-…" autocomplete="off" spellcheck="false" aria-label="API-Schlüssel">
      <button class="knopf haupt" data-act="kiSchluessel">Schlüssel speichern</button>
      ${k.schluessel ? '<button class="knopf" data-act="kiTest">Verbindung testen</button><button class="knopf leer" data-act="kiSchluesselWeg">Schlüssel löschen</button>' : ''}</div>`;
  const schalterRecherche = `<label class="ki-schalter"><input type="checkbox" id="kiRecherche" ${k.recherche ? 'checked' : ''}>
      <span><b>Fehlende Anschriften im Internet recherchieren</b>Übertragen werden nur der Name des Gläubigers und, falls bekannt, sein Ort und seine Internetadresse – keine Angaben zum Mandanten.
        Namen von Mandanten werden nie gesucht, Privatpersonen nur nach Rückfrage. Die gefundene Anschrift erscheint mit Quelle als Vorschlag zum Prüfen.
        Gesucht wird immer die Hausanschrift, nie ein Postfach.</span></label>`;
  const schalterLesen = `<label class="ki-schalter"><input type="checkbox" id="kiLesen" ${k.lesen ? 'checked' : ''}>
      <span><b>Schreiben zusätzlich von der KI lesen lassen</b>Die KI liest jedes eingescannte Schreiben selbst und erkennt Gläubiger, Anschrift, Vertreter, Aktenzeichen und Beträge
        deutlich zuverlässiger als die Texterkennung ${fern ? 'im Browser' : 'des Programms'} – auch bei schrägen Scans, Kleingedrucktem und ungewohnten Layouts. Abweichungen zur eigenen Erkennung werden markiert.
        <em>Dabei wird das vollständige Schreiben an Anthropic übertragen – mit Name, Anschrift und Schulden des Mandanten.</em>
        Ebenso liest die KI Mietverträge, die das Programm nicht selbst lesen kann, etwa mit der Hand ausgefüllte Vordrucke.
        Nur einschalten, wenn ein Vertrag zur Auftragsverarbeitung mit Anthropic besteht und es mit Ihrer Verschwiegenheitspflicht vereinbar ist.</span></label>`;
  if (fern) return `<section class="karte" id="kiKarte"><h2>KI-Unterstützung<span class="hinweis">freiwillig · für Anschriften und das Lesen von Schreiben</span></h2>
    <p class="ki-text">Mit einem eigenen API-Schlüssel von Anthropic (console.anthropic.com) schlägt das Programm fehlende Anschriften von Gläubigern im Internet nach
      und kann Schreiben zusätzlich von der KI „Claude“ lesen lassen. Abgerechnet wird nach Verbrauch direkt zwischen Ihnen und Anthropic.
      Verwendet wird das günstigste Claude-Modell (Haiku 5.5): Eine Recherche kostet geschätzt 1 bis 4 US-Cent, vor allem für die Websuche (1 Cent je Suche),
      das Lesen eines Schreibens meist weniger als 1 Cent.</p>
    ${zeile}${schalterRecherche}${schalterLesen}
    <p class="pruef-fuss">${verbrauch}Der Schlüssel wird einmal eingetragen und gilt dann auf allen Geräten, auf denen sich das Büro anmeldet. Er liegt verschlüsselt in Ihrer Online-Ablage
      und wird von dort nie wieder an ein Gerät herausgegeben. Schreiben gehen nur dann an die KI, wenn der Schalter „Schreiben zusätzlich von der KI lesen lassen“ eingeschaltet ist;
      die Online-Ablage reicht sie dafür nur weiter und speichert sie nicht.</p></section>`;
  return `<section class="karte" id="kiKarte"><h2>KI-Unterstützung<span class="hinweis">freiwillig · ohne Schlüssel bleibt alles auf diesem Rechner</span></h2>
    <p class="ki-text">Mit einem eigenen API-Schlüssel von Anthropic (console.anthropic.com) kann das Programm fehlende Anschriften im Internet nachschlagen
      und Schreiben zusätzlich von der KI „Claude“ lesen lassen. Abgerechnet wird nach Verbrauch direkt zwischen Ihnen und Anthropic.
      Verwendet wird das günstigste Claude-Modell (Haiku 5.5): Eine Recherche kostet geschätzt 1 bis 4 US-Cent, vor allem für die Websuche (1 Cent je Suche),
      das Lesen eines Schreibens meist weniger als 1 Cent.</p>
    ${zeile}${schalterRecherche}${schalterLesen}
    <p class="pruef-fuss">${verbrauch}Der Schlüssel liegt verschlüsselt ${S.status.test ? 'auf dem Rechner, auf dem das Programm läuft,' : 'in daten/ki.json'} und ist an das dortige Windows-Konto gebunden; nach einem Umzug auf einen anderen Rechner wird er neu eingetragen.</p></section>`;
}
async function kiSetze(aenderung) {
  S.ki = await (await api('PUT', '/api/ki', aenderung)).json();
  zeichne();
}
function kiSchalter(t) {
  const lesen = t.id === 'kiLesen';
  if (lesen && t.checked && !confirm('Schreiben von der KI lesen lassen?\n\nAb jetzt wird jedes eingelesene Schreiben – und jeder Mietvertrag, den das Programm nicht selbst lesen kann – vollständig an Anthropic übertragen, '
    + 'mit Name, Anschrift und Schulden des Mandanten.\n\nBitte nur bestätigen, wenn ein Vertrag zur Auftragsverarbeitung besteht und '
    + 'Ihre Verschwiegenheitspflicht das zulässt.')) { t.checked = false; return; }
  const an = t.checked;
  kiSetze({ [lesen ? 'lesen' : 'recherche']: an }).then(() => {
    const wirkt = lesen ? S.ki.lesenAktiv : S.ki.rechercheAktiv;
    toast(!an ? 'Ausgeschaltet.' : (wirkt ? 'Eingeschaltet.' : (S.ki.fern ? 'Vorgemerkt – wirkt, sobald ein Schlüssel hinterlegt ist.' : 'Vorgemerkt – wirkt, sobald Schlüssel und KI-Bibliothek vorhanden sind.')));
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
  vAnschrift(b) {
    const g = hole(K.wurzel, b.dataset.pfad);
    if (!g || !vertreterDa(g)) return;
    const v = vTeile(g);
    Object.assign(g, { strasse: v.strasse, plz: v.plz, ort: v.ort });
    K.speichern(); zeichne();
    toast('Anschrift des Vertreters beim Gläubiger eingetragen.');
  },
  // Alle Gläubiger ohne Anschrift nacheinander im Internet suchen; Namen, die nach Privatperson klingen, werden ausgelassen
  async kiAlle(b) {
    const nurMail = b.dataset.nur === 'email', sel = nurMail ? '[data-act="kiAlle"][data-nur="email"]' : '[data-act="kiAlle"]:not([data-nur])';
    const a = aktuelleAkte(), liste = a.glaeubiger.filter((g) => String(g.name || '').trim() && (nurMail ? !String(g.email || '').trim() : !glAnschriftDa(g)));
    if (!liste.length || !(await kiSucheBereit())) return;
    if (!confirm(nurMail ? `${liste.length === 1 ? 'Die fehlende E-Mail-Adresse' : `${liste.length} fehlende E-Mail-Adressen`} im Internet suchen?\n\nÜbertragen werden nur Name und Ort der Gläubiger – bei vertretenen Gläubigern die des Vertreters (Inkasso, Kanzlei). Das kostet etwa 1 bis 4 Cent je Suche.`
      : `${liste.length === 1 ? 'Die fehlende Anschrift' : `${liste.length} fehlende Anschriften`} im Internet suchen?\n\nÜbertragen werden nur Name, Ort und Internetadresse der Gläubiger. Das kostet etwa 1 bis 4 Cent je Suche.`)) return;
    const gefunden = [], offen = [];
    b.disabled = true;
    for (let k = 0; k < liste.length; k++) {
      const g = liste[k], knopf = document.querySelector(sel);
      if (knopf) { knopf.disabled = true; knopf.textContent = `Suche ${k + 1} von ${liste.length} …`; }
      try {
        const vt = vTeile(g), anVt = nurMail && !!vt.name;          // gibt es einen Vertreter, gehen die Anschreiben an ihn: seine E-Mail wird gesucht
        const r = await (await api('POST', '/api/ki/anschrift', anVt ? { name: vt.name, ort: vt.ort || '', email: '', privatOk: true } : { name: String(g.name).trim(), ort: g.ort || '', email: g.vertreter ? '' : g.email || '' })).json();
        const mailNeu = r.email && a.glaeubiger.includes(g) && !String(g.email || '').trim() && (nurMail || !vt.name);
        if (mailNeu) g.email = r.email;
        if (r.rueckfrage) offen.push(`${g.name}: könnte eine Privatperson sein, bitte einzeln suchen`);
        else if (nurMail) (mailNeu ? gefunden : offen).push(`${g.name}${anVt ? ` (Vertreter ${vt.name})` : ''}: ${mailNeu ? r.email : 'keine E-Mail-Adresse gefunden'}`);
        else if (!r.gefunden) offen.push(`${g.name}: ${r.anmerkung || 'nichts Belegtes gefunden'}`);
        else if (a.glaeubiger.includes(g) && !glAnschriftDa(g)) { Object.assign(g, { strasse: r.strasse, plz: r.plz, ort: r.ort }, r.nameNeu ? { name: r.nameNeu } : {}); gefunden.push(`${g.name}: ${Z.zeile(r.strasse, Z.plzOrt(r))} (${r.quelle.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]})`); }
      } catch (e) { offen.push(`${g.name}: ${e.message}`); }
    }
    S.suchergebnis = { akte: a.id, gefunden, offen };
    speichereAkte(a);
    if (aktuelleAkte() === a && location.hash.includes('/glaeubiger')) zeichne();
    toast(`${gefunden.length} von ${liste.length} ${nurMail ? 'E-Mail-Adressen' : 'Anschriften'} gefunden${nurMail && gefunden.length ? ' – bitte kurz prüfen' : ''}.`, !gefunden.length);
  },
  suchergebnisWeg() { S.suchergebnis = null; zeichne(); },
  async kiAnschrift(b) {
    const wurzel = K.wurzel, speichern = K.speichern, pfad = b.dataset.pfad, eintrag = hole(wurzel, pfad), vertr = b.dataset.wer === 'vertreter';
    const mailVt = b.dataset.nur === 'email' && !!vTeile(eintrag).name;          // E-Mail-Suche bei einem vertretenen Gläubiger: gesucht wird der Vertreter
    const ziel = vertr || mailVt ? Object.assign({}, vTeile(eintrag)) : eintrag;
    const name = String((ziel && ziel.name) || '').trim();
    if (!name) return toast(vertr ? 'Bitte zuerst den Namen des Vertreters eintragen.' : 'Bitte zuerst den Namen des Gläubigers eintragen.', true);
    if (!(await kiSucheBereit())) return;
    const frage = { name, ort: ziel.strasse && !mailVt ? '' : (ziel.ort || ''), email: vertr || !eintrag.vertreter ? eintrag.email || '' : '' }, beschriftung = b.textContent;
    if (mailVt) frage.privatOk = true;          // Kanzlei oder Inkassobüro: beruflich tätig, keine Rückfrage
    b.disabled = true; b.textContent = 'Suche läuft …';
    try {
      let r = await (await api('POST', '/api/ki/anschrift', frage)).json();
      if (r.rueckfrage) {
        if (!confirm(`„${name}“ sieht nicht nach einem Unternehmen oder einer Behörde aus.\n\nFür die Suche wird dieser Name ins Internet übertragen. Trotzdem suchen?`)) return;
        r = await (await api('POST', '/api/ki/anschrift', Object.assign({ privatOk: true }, frage))).json();
      }
      if (hole(wurzel, pfad) !== eintrag) return;          // inzwischen entfernt oder umsortiert
      const mailNeu = r.email && !String(eintrag.email || '').trim() && (vTeile(eintrag).name ? vertr || mailVt : true);
      if (mailNeu) eintrag.email = r.email;
      if (b.dataset.nur === 'email' || !r.gefunden) {
        if (mailNeu) { speichern(); if (K.wurzel === wurzel) zeichne(); }
        if (b.dataset.nur === 'email') return toast(mailNeu ? `E-Mail-Adresse ${mailVt ? 'des Vertreters ' : ''}gefunden: ${r.email} – bitte kurz prüfen.` : `Keine E-Mail-Adresse ${mailVt ? 'des Vertreters ' : ''}gefunden – bitte von Hand eintragen.`, !mailNeu);
        return toast('Keine belegte Anschrift gefunden. ' + (r.anmerkung || '') + (mailNeu ? ` E-Mail-Adresse eingetragen: ${r.email}` : ''), true);
      }
      const neu = Z.zeile(r.strasse, Z.plzOrt(r)), bisher = Z.zeile(ziel.strasse, Z.plzOrt(ziel));
      if (ziel.strasse && bisher !== neu && !confirm(`Bisher eingetragen:\n${bisher}\n\nGefunden auf ${r.quelle}:\n${neu}\n\nDie Anschrift ersetzen?`)) return;
      Object.assign(ziel, { strasse: r.strasse, plz: r.plz, ort: r.ort }, r.nameNeu ? { name: r.nameNeu } : {});
      if (vertr) vSetze(eintrag, ziel);
      const pm = vertr ? null : /^eingang\.(\d+)\.vorschlag$/.exec(pfad);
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

const ohneMailZahl = (a) => a.glaeubiger.filter((g) => String(g.name || '').trim() && !String(g.email || '').trim()).length;
// Ist die Suche nach Anschriften eingerichtet? Wenn nicht: sagen, was fehlt, und auf Wunsch zu den Einstellungen wechseln.
async function kiSucheBereit() {
  if (S.ki.rechercheAktiv) return true;
  try { S.ki = await (await api('GET', '/api/ki')).json(); } catch (e) { /* dann gilt der bisherige Stand */ }
  const k = S.ki || {};
  if (k.rechercheAktiv) return true;
  if (k.fern && !k.verbunden) { toast('Die Suche braucht die Verbindung zur Online-Ablage. Bitte die Internetverbindung prüfen und die Seite neu laden.', true); return false; }
  const was = !k.bibliothek ? 'Die KI-Bibliothek ist noch nicht eingerichtet – bitte das Programm einmal mit Internetverbindung über start.bat starten.'
    : (!k.schluessel || k.unlesbar) ? 'Für die Suche im Internet muss einmal ein eigener API-Schlüssel von Anthropic hinterlegt werden. Danach findet das Programm fehlende Anschriften auf Knopfdruck (etwa 1 bis 4 Cent je Suche).'
      : 'Die Suche nach Anschriften ist in den Einstellungen ausgeschaltet.';
  if (confirm(was + '\n\nJetzt zu den Einstellungen (KI-Unterstützung) wechseln?')) {
    location.hash = '#/einstellungen';
    setTimeout(() => { const el = document.getElementById('kiKarte'); if (el) el.scrollIntoView({ block: 'start' }); }, 350);
  }
  return false;
}

// ---------------------------------------------------------------- Beispielakte
function beispielAkte() {
  const a = neueAkte();
  const g = (name, strasse, plz, ort, grund, haupt, zinsen, kosten, extra = {}) => Object.assign({ name, strasse, plz, ort, az: '', grund, haupt, zinsen, zinsenBis: '2026-11-30', kosten, tituliert: false, nahestehend: false, sicherheit: '', kategorie: 'sonstige' }, extra);
  Object.assign(a, { az: 'BEISPIEL-001', status: 'bearbeitung', verfahren: 'regel', notiz: 'Frei erfundene Beispielakte zum Ausprobieren.' });
  Object.assign(a.gericht, { ort: 'Musterstadt', strasse: 'Gerichtsstraße 1', plzOrt: '12345 Musterstadt' });
  Object.assign(a.person, { name: 'Mustermann', vorname: 'Erika', geburtsname: 'Beispiel', geburtsdatum: '1984-05-17', geburtsort: 'Musterstadt', strasse: 'Lindenweg 12',
    plz: '12345', ort: 'Musterstadt', mobil: '0170 0000000', email: 'erika.mustermann@example.org', familienstand: 'geschieden', familienstandSeit: '2022-09-01',
    berufErlernt: 'Friseurin', taetigAls: 'Angestellte Friseurin', selbstAls: 'Inhaberin Friseursalon', selbstVon: '2017-04-01', selbstBis: '2024-12-31' });
  Object.assign(a.antrag, { datum: new Date().toISOString().slice(0, 10) });
  a.rsbFrueher.gestellt = 'nein';
  a.stundung.dritte = 'nein';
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

// ---------------------------------------------------------------- Unterlagen vom Mandanten (Upload-Link)
// Ein Zusatz für Mandanten, die das selbst können: Das Büro erstellt einen Link, der Mandant lädt am Handy hoch (Seite web/mandant.html),
// die Dateien erscheinen hier. Niemand muss ihn benutzen - eingelesen wird sonst wie gewohnt oben auf derselben Seite.
const UL_PRIVAT = ['Personalausweis oder Reisepass (Vorder- und Rückseite)', 'Briefe von Gläubigern, Inkasso und Gerichtsvollzieher', 'Die letzten 2 Lohnnachweise',
  'ALG-I-Bescheid (Arbeitslosengeld)', 'Bescheid vom Jobcenter (Bürgergeld / ALG II)', 'Rentenbescheid', 'Belege über Kindergeld, Wohngeld, Pflegegeld oder andere Sozialleistungen',
  'Kontoauszüge der letzten 3 Monate', 'Mietvertrag', 'Kfz-Schein (auch wenn das Auto finanziert ist)', 'Lebens-, Renten- oder Riester-Versicherung',
  'Grundbuchauszug (bei Haus, Wohnung oder Grundstück)', 'Nachweise über sonstiges Vermögen'];
const UL_LISTEN = {
  privat: ['Privat', UL_PRIVAT],
  einzel: ['Einzelunternehmen', [...UL_PRIVAT, 'Gewerbeanmeldung', 'Gewerbeabmeldung (falls schon abgemeldet)', 'Gewerbemietvertrag', 'Die letzten Steuerbescheide',
    'Zahlen vom Steuerberater (BWA, Summen- und Saldenliste, Jahresabschluss)', 'Offene Rechnungen an Kunden', 'Liste der Mitarbeiter']],
  kapital: ['GmbH / UG', ['Handelsregisterauszug', 'Gesellschaftsvertrag (Satzung)', 'Ausweis des Geschäftsführers (Vorder- und Rückseite)', 'Gewerbeanmeldung', 'Gewerbeabmeldung (falls schon abgemeldet)',
    'Jahresabschluss / Bilanz', 'Kontoauszüge der Geschäftskonten (letzte 3 Monate)', 'Gewerbemietvertrag', 'Briefe von Gläubigern, Inkasso und Gerichtsvollzieher', 'Offene Rechnungen an Kunden',
    'Liste der Mitarbeiter', 'Kfz-Scheine der Firmenfahrzeuge', 'Versicherungen der Firma', 'Grundbuchauszug (bei eigenem Grundstück)']],
};
// steht in keiner Liste von selbst, lässt sich aber antippen
const UL_WEITERE = { privat: ['Gehaltsabrechnungen der letzten 3 Monate', 'Bescheide (Jobcenter, Rente, Kindergeld)'], einzel: ['Gehaltsabrechnungen der letzten 3 Monate', 'Bescheide (Jobcenter, Rente, Kindergeld)'], kapital: ['Die letzten Steuerbescheide', 'Zahlen vom Steuerberater (BWA, Summen- und Saldenliste)'] };
const UL_HINWEIS = {
  privat: 'Bitte nur hochladen, was auf Sie zutrifft. Wenn Sie etwas als PDF-Datei haben, nehmen Sie am besten die PDF-Datei. Mietvertrag nur, wenn Sie selbst im Vertrag stehen.',
  kapital: 'Bitte nur hochladen, was es in Ihrer Firma gibt. Wenn Sie etwas als PDF-Datei haben, nehmen Sie am besten die PDF-Datei.',
};
UL_HINWEIS.einzel = UL_HINWEIS.privat;
const UL_ANDERE = 'Andere Unterlagen', UL_MAX = 40;
// Was das Programm aus einer hochgeladenen Unterlage auslesen kann, steht im Namen des Listenpunkts - auch bei selbst eingetragenen
const UL_LESEN = [[/gl(ä|ae)ubiger|inkasso|gerichtsvollzieher|mahnung/i, 'brief'], [/(^|[^a-zäöüß])(personal)?ausweis|reisepass|aufenthaltstitel/i, 'ausweis'],
  [/gewerbeabmeldung/i, 'gewerbeabmeldung'], [/gewerbeanmeldung/i, 'gewerbeanmeldung'], [/gewerbemiet|pachtvertrag/i, 'gewerbemiete'], [/mietvertrag/i, 'mietvertrag'],
  [/handelsregister/i, 'handelsregister'], [/grundbuch/i, 'grundbuch'], [/lohn|gehalt/i, 'lohnnachweis'], [/kontoausz/i, 'kontoauszug'],
  [/kfz-schein|fahrzeugschein|zulassungsbescheinigung/i, 'kfzschein'], [/^(?!.*(kranken|sozial|pflege)).*versicherung/i, 'versicherung']];
const ulArt = (punkt) => (UL_LESEN.find(([re]) => re.test(punkt)) || [])[1] || '';
// Davon gibt es nur eine: Alle Fotos zu diesem Punkt sind Seiten desselben Dokuments, auch wenn sie nach und nach kommen
const UL_EIN_DOKUMENT = ['ausweis', 'mietvertrag', 'gewerbemiete', 'handelsregister', 'grundbuch', 'gewerbeanmeldung', 'gewerbeabmeldung'];

const UL = { stand: '', lauf: null, akte: '', liste: '', weg: new Set(), dazu: new Set(), eigene: [], hinweis: null, auf: false, punkteAuf: false, neuAuf: false, altAuf: false, einstAuf: false, frisch: new Set(), liest: null };
function ulFuer(a) {          // Auswahl und aufgeklappte Teile gehören zu einer Akte
  if (UL.akte !== a.id) Object.assign(UL, { akte: a.id, liste: '', weg: new Set(), dazu: new Set(), eigene: [], hinweis: null, auf: false, punkteAuf: false, neuAuf: false, altAuf: false, frisch: new Set() });
  return UL;
}
const ulListe = (a) => UL.liste || (istKapital(a) ? 'kapital' : (a.verfahren === 'regel' ? 'einzel' : 'privat'));
const ulPunkte = (a) => [...UL_LISTEN[ulListe(a)][1].filter((p) => !UL.weg.has(p)), ...UL_WEITERE[ulListe(a)].filter((p) => UL.dazu.has(p)), ...UL.eigene].slice(0, UL_MAX);
const ulHinweis = (a) => (UL.hinweis === null ? UL_HINWEIS[ulListe(a)] : UL.hinweis);

const ulVon = (a) => S.unterlagen[a.id] || { anforderungen: [], dateien: [] };
const ulLink = (x) => x.adresse || `${location.origin}/u/${x.token}`;
const ulTag = (iso) => (iso ? new Date(iso.length > 10 ? iso : iso + 'T00:00:00').toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
const ulZeit = (iso) => (iso ? new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' Uhr' : '');
const ulGroesse = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1000)) + ' kB');
// Hochgeladene Seiten zu Dokumenten zusammenfassen: jeder Brief, jede Abrechnung, jede PDF-Datei ist ein Eintrag mit seinen Seiten
function ulDokumente(a) {
  const u = ulVon(a), je = new Map();
  for (const d of u.dateien) {
    if (!d.gruppe) continue;
    const anf = u.anforderungen.find((x) => x.token === d.token), punkt = (anf && d.punkt >= 0 && anf.punkte[d.punkt]) || '', art = ulArt(punkt), pdf = /\.pdf$/i.test(d.datei);
    const key = !pdf && UL_EIN_DOKUMENT.includes(art) ? `${d.token}|p${d.punkt}` : `${d.token}|${d.gruppe}`;
    if (!je.has(key)) je.set(key, { key, punkt: punkt || UL_ANDERE, nr: punkt ? d.punkt : 999, art, pdf, dateien: [] });
    je.get(key).dateien.push(d);
  }
  const docs = [...je.values()], zahl = {};
  for (const x of docs) {          // die Kennung einer Gruppe beginnt mit der Uhrzeit, zu der sie angefangen wurde
    x.dateien.sort((p, q) => (p.gruppe !== q.gruppe ? (p.gruppe < q.gruppe ? -1 : 1) : p.seite - q.seite));
    x.zeit = x.dateien[x.dateien.length - 1].zeit;
    x.groesse = x.dateien.reduce((s, d) => s + d.groesse, 0);
    x.gelesen = x.dateien.every((d) => d.gelesen);
    x.neu = !x.gelesen && x.dateien.some((d) => !d.gesehen || UL.frisch.has(d.datei));
    x.kaputt = x.dateien.some((d) => d.kaputt);
    x.gemischt = x.dateien.some((d) => d.gemischt);
  }
  docs.sort((p, q) => (p.zeit < q.zeit ? -1 : p.zeit > q.zeit ? 1 : 0));
  for (const x of docs) {
    const n = zahl[x.punkt] = (zahl[x.punkt] || 0) + 1;
    x.titel = x.pdf ? x.dateien[0].name : (x.gemischt && x.art === 'brief' ? `${x.dateien.length} Fotos auf einmal` : `${x.art === 'brief' ? 'Brief' : 'Dokument'} ${n}`);
  }
  return docs;
}
function ulZahl(a) {
  const d = ulVon(a).dateien.filter((x) => !x.gruppe), docs = ulDokumente(a), n = d.length + docs.length;
  const neu = d.filter((x) => !x.gesehen).length + docs.filter((x) => x.dateien.some((y) => !y.gesehen)).length;
  return (n ? `<span class="zahl">${n}</span>` : '') + (neu ? `<span class="zahl offen" title="neu eingegangen">${neu} neu</span>` : '');
}
function ulKurz(a) {          // Hinweis in der Übersicht
  const neu = ulVon(a).dateien.filter((x) => !x.gesehen && !x.buero && !x.gruppe).length + ulDokumente(a).filter((x) => x.dateien.some((y) => !y.gesehen)).length;
  return neu ? `<div class="klein brief-kurz ul-kurz">${neu === 1 ? 'Eine neue Unterlage' : neu + ' neue Unterlagen'} vom Mandanten</div>` : '';
}

// ---- Nachricht an den Mandanten und Datenschutzhinweis der Upload-Seite: Muster, änderbar in den Einstellungen
const uploadStandard = () => ({
  nachricht: '{Anrede}\n\nfür Ihr Verfahren brauchen wir Unterlagen von Ihnen. Sie können alles mit dem Handy fotografieren oder als PDF-Datei auswählen und über diesen Link hochladen:\n\n{Link}\n\n{Unterlagen}\n\n'
    + 'Ein Passwort brauchen Sie nicht. Der Link gilt bis zum {Datum} und ist nur für Sie bestimmt. Bitte geben Sie ihn nicht weiter.\n\nMit freundlichen Grüßen\n{Büro}',
  datenschutz: 'Verantwortlich für Ihre Daten: {Kontakt}\n\n'
    + 'Wozu wir Ihre Unterlagen brauchen: Wir bereiten damit Ihren Insolvenzantrag und die Schreiben an Ihre Gläubiger vor. Rechtsgrundlage ist der Vertrag mit Ihnen (Art. 6 Abs. 1 Buchst. b DSGVO). Stehen in Ihren Unterlagen besonders geschützte Angaben, zum Beispiel zu Ihrer Gesundheit, verwenden wir sie nur, soweit es für Ihre rechtlichen Ansprüche nötig ist (Art. 9 Abs. 2 Buchst. f DSGVO).\n\n'
    + (S.status.mandantenlink
      ? 'Wie wir Ihre Dateien schützen: Sie werden schon auf Ihrem Gerät verschlüsselt und erst dann übertragen. Gespeichert werden sie verschlüsselt auf Servern in der Europäischen Union. Betreiber der Server ist Cloudflare, das für uns als Auftragsverarbeiter arbeitet. Öffnen kann die Dateien nur unser Büro. Beim Aufruf dieser Seite verarbeitet Cloudflare Ihre IP-Adresse, um die Seite auszuliefern und vor Missbrauch zu schützen.\n\n'
      : 'Wo Ihre Dateien liegen: Sie werden auf dem Rechner unseres Büros gespeichert. Öffnen kann sie nur unser Büro.\n\n')
    + 'Wer Angaben daraus erhält: das Insolvenzgericht und, soweit nötig, Ihre Gläubiger.' + ((S.ki || {}).lesenAktiv ? ' Beim Lesen von Briefen und Mietverträgen hilft uns ein KI-Dienst: Dafür werden diese Seiten an Anthropic in den USA übertragen.' : '') + '\n\n'
    + 'Wie lange wir sie aufbewahren: Wir löschen die hochgeladenen Dateien, sobald wir sie für Ihr Verfahren nicht mehr brauchen und keine gesetzliche Aufbewahrungspflicht besteht.\n\n'
    + 'Ihre Rechte: Sie können Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und die Herausgabe Ihrer Daten verlangen und der Verarbeitung widersprechen. Sie können sich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren.\n\n'
    + 'Das Hochladen ist freiwillig. Sie können uns Ihre Unterlagen auch auf anderem Weg geben.',
});
const UPLOAD_PLATZHALTER = ['Anrede', 'Link', 'Unterlagen', 'Datum', 'Büro', 'Kontakt'];
const uploadTexte = () => ergaenze((S.einst.upload ??= {}), uploadStandard());
function ulErsetze(a, text, x) {
  const kz = bueroFuer(a), name = String(a.person.name || '').trim(), anrede = { frau: 'Frau', herr: 'Herr' }[anredeVon(a)], punkte = (x && x.punkte) || [];
  const werte = {
    Anrede: anrede && name ? `Guten Tag ${anrede} ${name},` : 'Guten Tag,', Link: x ? ulLink(x) : '', Datum: x ? ulTag(x.bis) : '', 'Büro': kopfName(kz),
    Unterlagen: !punkte.length ? (x && x.hinweis) || '' : (punkte.length > 6 ? 'Auf der Seite steht, welche Unterlagen wir brauchen.' : 'Wir brauchen von Ihnen:\n' + punkte.map((p) => '– ' + p).join('\n')),
    Kontakt: [kopfName(kz), kz.strasse, kz.plzOrt, kz.telefon ? 'Telefon ' + kz.telefon : '', kz.email ? 'E-Mail ' + kz.email : ''].map((t) => String(t || '').trim()).filter(Boolean).join(', '),
  };
  return String(text || '').replace(/\{([^{}\n]{1,30})\}/g, (g, k) => (k in werte ? werte[k] : g)).replace(/\n{3,}/g, '\n\n').trim();
}
const ulText = (a, x) => ulErsetze(a, uploadTexte().nachricht, x);
// Was die Upload-Seite über das Büro zeigt: Name, Telefon, Logo (verkleinert, lädt am Handy schneller) und Datenschutzhinweis
async function ulSeite(a) {
  const kz = bueroFuer(a);
  let logo = '';
  if (hatBogen(kz)) {
    try {
      const b = new Image(), c = document.createElement('canvas');
      b.src = kz.logo;
      await b.decode();
      const f = Math.min(1, 560 / b.naturalWidth, 220 / b.naturalHeight), k = c.getContext('2d');
      c.width = Math.max(1, Math.round(b.naturalWidth * f)); c.height = Math.max(1, Math.round(b.naturalHeight * f));
      k.drawImage(b, 0, 0, c.width, c.height);
      logo = c.toDataURL('image/png');
      if (logo.length > 150000) { k.globalCompositeOperation = 'destination-over'; k.fillStyle = '#fff'; k.fillRect(0, 0, c.width, c.height); logo = c.toDataURL('image/jpeg', 0.85); }
      if (logo.length > 190000) logo = '';
    } catch (_) { logo = ''; }          // dann ohne Logo
  }
  return { kanzlei: kopfName(kz), telefon: kz.telefon || '', logo, datenschutz: ulErsetze(a, uploadTexte().datenschutz, null) };
}
// Handynummer der Akte für WhatsApp: 0171 …, +49 171 … oder 0049 …; sonst wählt man den Empfänger in WhatsApp aus
function ulHandy(a) {
  const f = a.firma || {};
  for (const t of [a.person.mobil, a.person.telefon, f.mobil, f.telefon]) {
    const roh = String(t || '').replace(/\(0\)/g, '').replace(/[^\d+]/g, '');
    const n = roh.startsWith('+') ? roh.slice(1) : roh.startsWith('00') ? roh.slice(2) : roh.startsWith('0') ? '49' + roh.slice(1) : '';
    if (/^491[567]\d{7,9}$/.test(n)) return n;
  }
  return '';
}

// ---- Stand holen
async function ulHolen(still) {          // nie zwei Abfragen nebeneinander; wer auf den neuesten Stand wartet (still), fragt danach noch einmal
  if (UL.lauf && !still) return;
  while (UL.lauf) await UL.lauf;
  UL.lauf = ulHolenJetzt(still).catch(() => {});
  try { await UL.lauf; } finally { UL.lauf = null; }
}
async function ulHolenJetzt(still) {
  let neu;
  try { neu = await (await api('GET', '/api/unterlagen')).json(); } catch (_) { return; }
  const text = JSON.stringify(neu);
  if (text === UL.stand) return;
  // neu eingegangene Unterlagen melden (nicht beim ersten Laden); ein Brief mit drei Seiten ist eine Unterlage
  const frisch = still || !UL.stand ? [] : S.akten.map((a) => {
    const alt = new Set(ulVon(a).dateien.map((d) => d.datei));
    return [a, new Set(((neu[a.id] || {}).dateien || []).filter((d) => !alt.has(d.datei) && !d.buero && !d.gesehen).map((d) => d.datei))];
  }).filter(([, namen]) => namen.size);
  UL.stand = text;
  S.unterlagen = neu;
  for (const [a, namen] of frisch) {
    const n = ulDokumente(a).filter((x) => x.dateien.some((d) => namen.has(d.datei))).length + ulVon(a).dateien.filter((d) => !d.gruppe && namen.has(d.datei)).length;
    toast(`${aktenName(a)}: ${n === 1 ? 'eine neue Unterlage' : n + ' neue Unterlagen'} vom Mandanten eingegangen.`, false, { text: 'Ansehen', aktion: () => { location.hash = `#/akte/${a.id}/unterlagen`; } });
  }
  const t = location.hash.replace(/^#\/?/, '').split('/');
  const a = t[0] === 'akte' && S.akten.find((x) => x.id === t[1]);
  if (!t[0]) {                // Übersicht: nur neu zeichnen, wenn dort gerade niemand sucht
    const s = document.getElementById('suche');
    if (s && !s.value && document.activeElement !== s) zeichne();
  }
  if (!a) return;
  if (t[2] === 'unterlagen') {
    const f = document.activeElement;
    if (!(f && /^ul(Hinweis|Eigene)$/.test(f.id))) zeichne();
  } else {                    // auf anderen Reitern nur die Zahl in der Navigation nachziehen, ohne Eingaben zu stoeren
    const link = app.querySelector(`.nav a[href="#/akte/${a.id}/unterlagen"]`);
    if (link) { link.querySelectorAll('.zahl').forEach((z) => z.remove()); link.insertAdjacentHTML('beforeend', ulZahl(a)); }
  }
}
function ulGesehen(a) {
  const neu = ulVon(a).dateien.filter((d) => !d.gesehen);
  if (!neu.length) return;
  neu.forEach((d) => { UL.frisch.add(d.datei); d.gesehen = true; });     // solange die Seite offen ist, bleibt "neu" stehen
  api('POST', `/api/unterlagen/${a.id}/gesehen`, {}).then(() => {
    const link = app.querySelector(`.nav a[href="#/akte/${a.id}/unterlagen"]`);
    if (link) { link.querySelectorAll('.zahl').forEach((z) => z.remove()); link.insertAdjacentHTML('beforeend', ulZahl(a)); }
  }).catch(() => { neu.forEach((d) => { d.gesehen = false; }); });
}
function ulGelesen(a, namen) {          // ausgelesen: in der Liste als „eingelesen“ zeigen
  const l = ulVon(a).dateien.filter((d) => !d.buero && !d.gelesen && namen.includes(d.datei));
  if (!l.length) return;
  l.forEach((d) => { d.gelesen = d.gesehen = true; });
  api('POST', `/api/unterlagen/${a.id}/gelesen`, { dateien: l.map((d) => d.datei) }).catch(() => {});
}

// ---- Karte „Mandant lädt selbst hoch“
function ulLinkBlock(a, x) {
  const mail = String(a.person.email || (a.firma || {}).email || '').trim(), text = ulText(a, x), beruehren = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const da = ulDokumente(a).filter((d) => d.key.startsWith(x.token + '|')).length || x.anzahl;
  return `<div class="ul-link">
      <div class="ul-kopf"><b>Link für den Mandanten</b>
        <span class="marke-brief ${da ? 'antwort' : 'wartet'}">${da ? (da === 1 ? 'ein Dokument' : da + ' Dokumente') + ' eingegangen' : 'noch nichts hochgeladen'}</span></div>
      <div class="klein">${x.punkte.length ? (x.punkte.length === 1 ? 'eine Unterlage angefordert' : x.punkte.length + ' Unterlagen angefordert') + ' · ' : ''}erstellt am ${ulTag(x.erstellt)} · gültig bis ${ulTag(x.bis)}</div>
      <div class="ul-senden">
        <a class="knopf haupt" target="_blank" rel="noopener" href="https://wa.me/${ulHandy(a)}?text=${encodeURIComponent(text)}">Per WhatsApp senden</a>
        <a class="knopf haupt" href="mailto:${encodeURIComponent(mail)}?subject=${encodeURIComponent('Bitte Unterlagen hochladen')}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}">Per E-Mail senden</a>
        ${beruehren && navigator.share ? `<button type="button" class="knopf" data-act="ulTeilen" data-token="${x.token}">Anders senden …</button>` : ''}
        <button type="button" class="knopf" data-act="ulTextKopieren" data-token="${x.token}">Nachricht kopieren</button></div>
      <div class="ul-adresse"><input type="text" readonly value="${esc(ulLink(x))}" aria-label="Link für den Mandanten" onfocus="this.select()">
        <button type="button" class="knopf" data-act="ulKopieren" data-token="${x.token}">Link kopieren</button></div>
      <details class="ul-punkte-da"><summary>Was angefordert ist</summary><ul>${x.punkte.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>${x.hinweis ? `<p>${esc(x.hinweis)}</p>` : ''}</details>
      <div class="ul-knoepfe">
        <a class="knopf klein" target="_blank" rel="noopener" href="${esc(ulLink(x))}">Seite des Mandanten ansehen</a>
        <button type="button" class="knopf klein" data-act="ulVerlaengern" data-token="${x.token}">14 Tage verlängern</button>
        <button type="button" class="knopf klein leer" data-act="ulSperren" data-token="${x.token}">Link sperren</button>
      </div></div>`;
}
function ulNeuForm(a) {
  const liste = ulListe(a), punkte = ulPunkte(a), chip = (p, an, art) => `<button type="button" class="ul-chip${an ? ' an' : ''}" data-act="ulWahl" data-art="${art}" data-punkt="${esc(p)}" aria-pressed="${an}">${esc(p)}</button>`;
  return `<div class="ul-arten" role="group" aria-label="Welche Liste?">${Object.entries(UL_LISTEN).map(([k, [titel]]) => `<button type="button" class="${k === liste ? 'an' : ''}" data-act="ulListe" data-liste="${k}" aria-pressed="${k === liste}">${titel}</button>`).join('')}</div>
    <details class="ul-auswahl" id="ulPunkte"${UL.punkteAuf ? ' open' : ''}><summary><b>${punkte.length ? (punkte.length === 1 ? 'Eine Unterlage' : punkte.length + ' Unterlagen') + ' ausgewählt' : 'Noch nichts ausgewählt'}</b><span>ansehen oder ändern</span><span class="pfeil" aria-hidden="true">›</span></summary>
      <div class="ul-auswahl-innen"><div class="ul-wahl">${UL_LISTEN[liste][1].map((p) => chip(p, !UL.weg.has(p), 'liste')).join('')}${UL_WEITERE[liste].map((p) => chip(p, UL.dazu.has(p), 'weitere')).join('')}${UL.eigene.map((p) => chip(p, true, 'eigene')).join('')}</div>
        <div class="ul-alle"><button type="button" class="knopf klein" data-act="ulAlle" data-an="1">Alle auswählen</button><button type="button" class="knopf klein" data-act="ulAlle">Alle abwählen</button></div>
        <div class="ul-eigene"><input type="text" id="ulEigene" maxlength="120" placeholder="Weitere Unterlage eintragen" aria-label="Weitere Unterlage eintragen"><button type="button" class="knopf" data-act="ulDazu">Hinzufügen</button></div></div></details>
    <label class="f ul-hinweis"><span>Hinweis für den Mandanten</span><textarea id="ulHinweis" rows="2" maxlength="400">${esc(ulHinweis(a))}</textarea></label>
    <div class="ul-fuss"><button type="button" class="knopf haupt" data-act="ulNeu">Link erstellen</button>
      <span>Der Link gilt 14 Tage und nur für diese Akte. Der Mandant kann darüber nur hochladen, er sieht nichts aus der Akte.</span></div>`;
}
function ulKarte(a) {
  const u = ulVon(a), offen = u.anforderungen.filter((x) => !x.gesperrt && !x.abgelaufen), alt = u.anforderungen.filter((x) => x.gesperrt || x.abgelaufen);
  const lokal = S.status.online ? '' : `<div class="hinweisbox">Dieser Rechner ist von außen nicht erreichbar: Der Link funktioniert im Moment nur hier am Rechner. Damit Mandanten ihn von zu Hause öffnen können, braucht das Büro einen Online-Zugang.</div>`;
  const ohne = S.status.portal && !S.status.mandantenlink;
  const neu = ohne ? '<p class="ki-text">Für den Link muss dieses Gerät mit der Online-Ablage verbunden sein. Bitte laden Sie die Seite neu und melden Sie sich an.</p>'
    : u.unbekannt ? '<p class="ki-text">Für diese Akte gibt es schon einen Link. Er erscheint hier wieder, sobald die Verbindung da ist.</p>'
    : (offen.length ? `<details class="ul-auswahl" id="ulNeuer"${UL.neuAuf ? ' open' : ''}><summary><b>Noch einen Link erstellen</b><span>mit einer anderen Liste</span><span class="pfeil" aria-hidden="true">›</span></summary><div class="ul-auswahl-innen">${ulNeuForm(a)}</div></details>` : ulNeuForm(a));
  const frueher = alt.length ? `<details class="ul-auswahl" id="ulFrueher"${UL.altAuf ? ' open' : ''}><summary><b>${alt.length === 1 ? 'Ein früherer Link' : alt.length + ' frühere Links'}</b><span>gesperrt oder abgelaufen</span><span class="pfeil" aria-hidden="true">›</span></summary><div class="ul-auswahl-innen">
      ${alt.slice().reverse().map((x) => `<div class="korb-zeile"><div><b>vom ${ulTag(x.erstellt)}</b><div class="klein">${x.gesperrt ? 'gesperrt' : 'abgelaufen am ' + ulTag(x.bis)} · ${x.anzahl === 1 ? 'eine Datei' : (x.anzahl || 'keine') + (x.anzahl ? ' Dateien' : ' Datei')} darüber hochgeladen</div></div>
        <button type="button" class="knopf klein" data-act="ulVerlaengern" data-token="${x.token}">Wieder öffnen (14 Tage)</button>
        <button type="button" class="knopf klein leer" data-act="ulGanzWeg" data-token="${x.token}">${x.anzahl ? 'Samt Dateien löschen' : 'Löschen'}</button></div>`).join('')}</div></details>` : '';
  return `<details class="karte korb ul-zusatz" id="ulKarte"${UL.auf ? ' open' : ''}><summary><h2>Mandant lädt selbst hoch<span class="hinweis">Zusatz, per Link auf dem Handy</span></h2>
      ${offen.length ? `<span class="marke-brief ${offen.some((x) => x.anzahl) ? 'antwort' : 'wartet'}">Link gilt bis ${ulTag(offen[offen.length - 1].bis)}</span>` : ''}<span class="pfeil" aria-hidden="true">›</span></summary>
    <div class="korb-innen">${offen.length || u.unbekannt ? '' : '<p class="ki-text">Für Mandanten, die das selbst können: Sie schicken einen Link, der Mandant fotografiert seine Unterlagen mit dem Handy oder wählt PDF-Dateien aus, und alles erscheint hier in der Akte. Sonst lesen Sie die Unterlagen wie gewohnt oben selbst ein.</p>'}
      ${lokal}${offen.slice().reverse().map((x) => ulLinkBlock(a, x)).join('')}${neu}${frueher}</div></details>`;          // der neueste Link zuerst
}

// ---- Was der Mandant hochgeladen hat, nach Listenpunkten geordnet
const ulZiel = (a, x) => (x.dateien.length === 1 ? `/api/unterlagen/${a.id}/${encodeURIComponent(x.dateien[0].datei)}` : `/api/unterlagen/${a.id}/zusammen?dateien=${x.dateien.map((d) => encodeURIComponent(d.datei)).join(',')}`);
function ulEingang(a) {
  const docs = ulDokumente(a), u = ulVon(a), stoerung = (u.unbekannt || u.anforderungen.some((x) => x.fern)) && (S.unterlagen._fern || {}).fehler, liest = UL.liest && UL.liest.akte === a.id ? UL.liest.text : '';
  const hinweis = stoerung ? `<div class="hinweisbox">Was der Mandant hochgeladen hat, lässt sich gerade nicht abrufen: ${esc(stoerung)}</div>` : '';
  if (!docs.length) return hinweis;
  const punkte = [...new Set(docs.map((x) => x.punkt))].map((p) => ({ p, l: docs.filter((x) => x.punkt === p) })).sort((x, y) => x.l[0].nr - y.l[0].nr);
  const aus = liest || PRUEF.laeuft ? ' disabled' : '';
  const bloecke = punkte.map(({ p, l }) => {
    const art = l[0].art, brief = art === 'brief', offen = l.filter((x) => !x.gelesen && !x.kaputt);
    const alle = brief && offen.length > 1 ? `<button type="button" class="knopf haupt" data-act="ulAlleBriefe" data-punkt="${esc(p)}"${aus}>Alle ${offen.length} ungelesenen einlesen</button>`
      : (art === 'ausweis' ? `<button type="button" class="knopf${offen.length ? ' haupt' : ''}" data-act="ulAusweis" data-punkt="${esc(p)}"${aus}>Ausweis auslesen</button>` : '');
    const zeilen = l.map((x) => {
      const n = x.dateien.length, seiten = x.pdf ? '' : (n === 1 ? 'ein Foto' : n + ' Fotos') + ' · ';
      const lesen = x.kaputt || art === 'ausweis' ? '' : (art ? `<button type="button" class="knopf klein${x.gelesen ? '' : ' wichtig'}" data-act="ulDokLesen" data-key="${esc(x.key)}"${aus}>${x.gelesen ? 'Noch einmal auslesen' : (brief ? 'Brief einlesen' : 'Auslesen')}</button>`
        : `<select class="ul-als" data-ul-als="${esc(x.key)}" aria-label="${esc(x.titel)} auslesen als"${aus}><option value="">Auslesen als …</option>${[['brief', 'Brief eines Gläubigers'], ['ausweis', 'Ausweis'], ...DOK_ARTEN.filter(([k]) => !(istKapital(a) && k === 'mietvertrag'))].map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('')}</select>`);
      return `<div class="ul-dok"><span class="ul-art ${x.pdf ? 'pdf' : 'bild'}">${x.pdf ? 'PDF' : 'Foto'}</span>
        <div class="ul-dok-text"><b>${esc(x.titel)}</b>${x.neu ? ' <span class="marke-brief faellig">neu</span>' : ''}${x.gelesen ? ' <span class="marke-brief antwort">eingelesen</span>' : ''}
          <div class="klein">${seiten}${ulZeit(x.zeit)} · ${ulGroesse(x.groesse)}${x.gemischt && brief && !x.gelesen ? ' · wird beim Einlesen in einzelne Briefe aufgeteilt' : ''}</div>
          ${n > 20 ? `<div class="klein ul-seiten">einzeln öffnen: ${x.dateien.map((d, i) => `<a href="/api/unterlagen/${a.id}/${encodeURIComponent(d.datei)}" target="_blank" rel="noopener">${i + 1}</a>`).join(' ')}</div>` : ''}</div>
        <div class="ul-dok-tun">${x.kaputt ? '' : `<a class="knopf klein" href="${ulZiel(a, x)}" target="_blank" rel="noopener">Öffnen</a>`}${lesen}
          <button type="button" class="knopf klein leer" data-act="ulDokWeg" data-key="${esc(x.key)}">Löschen</button></div></div>`;
    }).join('');
    return `<section class="ul-punkt"><div class="ul-punkt-kopf"><h3>${esc(p)}<span class="hinweis">${brief ? (l.length === 1 ? 'ein Brief' : l.length + ' Briefe') : (l.length === 1 ? 'ein Dokument' : l.length + ' Dokumente')}</span></h3>${alle}</div>${zeilen}${art === 'ausweis' ? ausweisVorschlag(a) : ''}</section>`;
  }).join('');
  // Ein Ausweis unter „Andere Unterlagen“: Das Ergebnis braucht trotzdem seinen Platz
  const ausweis = punkte.some(({ l }) => l[0].art === 'ausweis') ? '' : ausweisVorschlag(a);
  return `<section class="karte ul-eingang" id="ulEingang"><h2>Vom Mandanten hochgeladen<span class="hinweis">${docs.length === 1 ? 'ein Dokument' : docs.length + ' Dokumente'}</span></h2>${hinweis}
    <p class="dok-liest" id="ulLiest" role="status"${liest ? '' : ' hidden'}>${esc(liest)}</p>${bloecke}${ausweis}</section>`;
}
function ulLiest(a, text) {          // Anzeige, was gerade gelesen wird
  const vorher = UL.liest;
  UL.liest = text ? { akte: a.id, text } : null;
  const el = document.getElementById('ulLiest');
  if (vorher && text && el) { el.textContent = text; return; }
  if ((aktuelleAkte() || {}).id === a.id && location.hash.split('/')[3] === 'unterlagen') ulZeichnen();
}
function ulZeichnen() {          // neu zeichnen, ohne jemandem die Eingabe zu unterbrechen
  const f = document.activeElement;
  if (f && /^(INPUT|TEXTAREA)$/.test(f.tagName) && f.type !== 'file' && app.contains(f)) f.addEventListener('blur', () => setTimeout(zeichne, 150), { once: true });
  else zeichne();
}
async function ulBriefeLesen(a, docs) {
  if (PRUEF.laeuft) return toast('Es werden gerade Schreiben gelesen – bitte einen Moment warten.');
  PRUEF.laeuft = true;
  const akte = () => S.akten.find((x) => x.id === a.id) || a;          // waehrenddessen neu geladen (anderes Geraet): in den aktuellen Stand eintragen
  const erste = a.eingang.length, n = docs.length, fehler = [];
  let gut = 0;
  try {
    await jetztSpeichern();
    for (let k = 0; k < n; k++) {
      const x = docs[k], namen = x.dateien.map((d) => d.datei);
      ulLiest(a, `${n === 1 ? 'Der Brief wird' : `Brief ${k + 1} von ${n} wird`} gelesen …${S.ki.lesenAktiv ? ' Die KI liest mit, das dauert etwas länger.' : ''}${n > 1 ? ' Sie können inzwischen weiterarbeiten.' : ''}`);
      try {
        for (let i = 0; i < namen.length; i += 60) {          // mehr als 60 Seiten liest das Programm nicht auf einmal
          const erg = await (await api('POST', '/api/erkennung', { akte: a.id, ausAkte: namen.slice(i, i + 60), gemischt: x.gemischt, name: x.pdf ? x.titel : `${x.titel} vom Mandanten` })).json();
          const teile = erg.teile || [erg];
          if (ungespeichert && ungespeichert !== akte()) await jetztSpeichern();          // inzwischen wird an einer anderen Akte gearbeitet
          teile.forEach((teil) => { delete teil.text; akte().eingang.push(teil); });
          gut += teile.length;
          speichereAkte(akte());
        }
        ulGelesen(a, namen);
      } catch (err) { fehler.push(`${x.titel}: ${err.message}`); }
    }
  } finally { PRUEF.laeuft = false; ulLiest(a, ''); }
  if (fehler.length) toast(fehler.slice(0, 3).join(' · '), true);
  if (!gut) return;
  if ((aktuelleAkte() || {}).id === a.id) { PRUEF.i = erste; PRUEF.seite = 1; if (location.hash.includes('/glaeubiger')) ulZeichnen(); }
  const zu = gefuehrt(akte()) && tabMarke(schritteVon(akte()), 'glaeubiger') === 'zu', wie = `${gut} Schreiben gelesen`;
  if (zu) toast(`${wie}. ${gut === 1 ? 'Es liegt' : 'Sie liegen'} beim Schritt „Gläubiger“ zum Prüfen bereit.`);
  else toast(`${wie} – bitte bei „Gläubiger“ prüfen und übernehmen.`, false, { text: 'Prüfen', aktion: () => { location.hash = `#/akte/${a.id}/glaeubiger`; } });
}
async function ulAusweisLesen(a, dateien) {
  if (AUSWEIS.laeuft) return toast('Der Ausweis wird gerade gelesen – bitte einen Moment warten.');
  AUSWEIS.laeuft = true;
  const namen = dateien.slice(-4).map((d) => d.datei);
  ulLiest(a, 'Der Ausweis wird gelesen …');
  let erg = null;
  try {
    erg = await (await api('POST', '/api/ausweis', { akte: a.id, ausAkte: namen })).json();
    Object.assign(AUSWEIS, { akte: a.id, erg, pakete: [] });
    const jetzt = S.akten.find((x) => x.id === a.id) || a;
    AUSWEIS.wahl = new Set(AW_FELDER.filter(([k, , pfad]) => erg.felder[k] && String(hole(jetzt, pfad) || '') !== String(erg.felder[k])).map(([k]) => k));
    ulGelesen(a, namen);
  } finally { AUSWEIS.laeuft = false; ulLiest(a, ''); }
  toast(`${AW_FELDER.filter(([k]) => erg.felder[k]).length} Angaben im Ausweis erkannt – bitte prüfen und übernehmen.`);
  ulHin('ausweisErgebnis', 'nearest');
}
const ulHin = (id, wo) => { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: 'smooth', block: wo || 'start' }); };

function tabUnterlagen(a) {
  ulFuer(a);
  const u = ulVon(a), eigene = u.dateien.filter((d) => !d.gruppe);
  const zeilen = eigene.slice().reverse().map((d) => {
    const anf = u.anforderungen.find((x) => x.token === d.token), bildDatei = /\.(png|jpe?g|webp)$/i.test(d.datei), ziel = `/api/unterlagen/${a.id}/${encodeURIComponent(d.datei)}`;
    // nur anbieten, wenn Schreiben von Glaeubigern angefordert waren (oder nichts Bestimmtes): ein Kontoauszug ergibt keinen Glaeubiger
    const glMoeglich = !d.buero && (!anf || !anf.punkte.length || anf.punkte.some((p) => /gl[äa]ubiger/i.test(p)));
    const herkunft = d.buero ? `im Büro eingelesen${d.seiten ? ' · ' + dokSeitenText(d.seiten) : ''}` : (anf && anf.punkte.length ? esc(anf.punkte.join(' · ')) : 'vom Mandanten hochgeladen');
    return `<tr>
      <td><a class="ul-datei" href="${ziel}" target="_blank" rel="noopener"><span class="ul-art ${bildDatei ? 'bild' : 'pdf'}">${bildDatei ? 'Foto' : 'PDF'}</span><b>${esc(d.name)}</b></a>
        ${!d.gesehen || UL.frisch.has(d.datei) ? '<span class="marke-brief faellig">neu</span>' : ''}
        <div class="klein">${herkunft}</div></td>
      <td class="klein">${ulZeit(d.zeit)}</td><td class="r klein">${ulGroesse(d.groesse)}</td>
      <td class="brief-knoepfe"><a class="knopf klein" href="${ziel}" target="_blank" rel="noopener">Öffnen</a>
        ${glMoeglich ? `<button class="knopf klein" data-act="ulLesen" data-datei="${esc(d.datei)}" data-name="${esc(d.name)}" title="Als Gläubigerschreiben lesen und einen Gläubiger vorschlagen">Als Gläubigerschreiben lesen</button>` : ''}
        <button class="knopf klein leer" data-act="ulWeg" data-datei="${esc(d.datei)}" data-name="${esc(d.name)}">Löschen</button></td></tr>`;
  }).join('');
  const eingang = eigene.length
    ? `<section class="karte tabelle"><h2 style="padding:16px 18px 0">Unterlagen in der Akte<span class="hinweis">${eigene.length === 1 ? 'eine Datei' : eigene.length + ' Dateien'}</span></h2>
        <div class="tabelle-rahmen"><table class="liste briefliste ul-tab"><thead><tr><th>Datei</th><th>Eingegangen</th><th class="r">Größe</th><th></th></tr></thead><tbody>${zeilen}</tbody></table></div></section>`
    : (u.dateien.length || u.unbekannt ? '' : `<div class="karte leer-hinweis"><b>Noch keine Unterlagen in der Akte</b>Was hier eingelesen wird oder der Mandant über einen Link hochlädt, erscheint an dieser Stelle – die Seite aktualisiert sich von selbst.</div>`);
  return dokKarte(a) + ulEingang(a) + ulKarte(a) + eingang;
}
async function ulKopiere(text, meldung) {
  try { await navigator.clipboard.writeText(text); toast(meldung); } catch (_) { prompt('Bitte von Hand kopieren:', text); }
}

// ---- Einstellungen: Texte und Speicher (zugeklappt)
function uploadKarte() {
  const t = uploadTexte(), st = uploadStandard(), f = S.unterlagen._fern, anders = Object.keys(st).some((k) => t[k] !== st[k]);
  return `<details class="karte korb" id="uploadKarte"${UL.einstAuf ? ' open' : ''}><summary><h2>Link für Mandanten<span class="hinweis">${anders ? 'Texte angepasst' : 'Nachricht, Datenschutzhinweis und Speicher'}</span></h2><span class="pfeil" aria-hidden="true">›</span></summary>
    <div class="korb-innen"><p class="ki-text">Zusatz für Mandanten, die ihre Unterlagen selbst hochladen. Den Link erstellen Sie in der Akte auf der Seite „Unterlagen“. Änderungen hier gelten für Links, die Sie danach erstellen.</p>
      <div class="hinweisbox">Der Datenschutzhinweis steht auf der Seite, die der Mandant sieht. Er ist ein Entwurf: Bitte lassen Sie ihn vom Rechtsanwalt prüfen, bevor der erste Mandant einen Link bekommt.</div>
      <div class="raster">${feld('Nachricht an den Mandanten', 'upload.nachricht', { typ: 'area', b: 12, zeilen: 13 })}${feld('Datenschutzhinweis auf der Upload-Seite', 'upload.datenschutz', { typ: 'area', b: 12, zeilen: 16 })}
        <div class="f b12 brief-platzhalter"><span>Platzhalter – werden von selbst ersetzt</span><div>${UPLOAD_PLATZHALTER.map((p) => `<code>{${esc(p)}}</code>`).join(' ')}</div></div></div>
      <p style="margin:12px 0 0"><button type="button" class="knopf klein" data-act="uploadMuster">Mustertexte wiederherstellen</button></p>
      ${f && f.grenze ? `<div class="ul-speicher"><b>Speicher für hochgeladene Unterlagen</b><span class="balken"><i style="width:${Math.min(100, Math.max(f.belegt ? 1 : 0, 100 * f.belegt / f.grenze)).toFixed(1)}%"></i></span><span class="klein">${f.belegt ? ulGroesse(f.belegt) : 'noch nichts'} von ${ulGroesse(f.grenze)} belegt. Diese Dateien liegen verschlüsselt online und sind nicht in der Datensicherung enthalten.</span></div>` : ''}
      ${f && f.korb ? `<div class="korb-zeile"><div><b>Uploads zu gelöschten Akten</b><div class="klein">${f.korb === 1 ? 'ein Link' : f.korb + ' Links'}${f.korbGroesse ? ', ' + ulGroesse(f.korbGroesse) : ', keine Dateien'}</div></div><button type="button" class="knopf" data-act="uploadAufraeumen">Endgültig löschen</button></div>` : ''}
    </div></details>`;
}

Object.assign(aktionen, {
  ulZeigen(b, e) {          // Knopf oben in der Akte: führt zur Karte auf der Seite „Unterlagen“
    const a = aktuelleAkte(), ziel = `#/akte/${a.id}/unterlagen`;
    if (e) e.preventDefault();
    ulFuer(a).auf = true;
    if (location.hash === ziel) zeichne(); else location.hash = ziel;
    setTimeout(() => ulHin('ulKarte'), 120);
  },
  ulListe(b) { UL.liste = b.dataset.liste; UL.weg.clear(); UL.dazu.clear(); zeichne(); },
  ulWahl(b) {
    const p = b.dataset.punkt, art = b.dataset.art, menge = art === 'liste' ? UL.weg : UL.dazu;
    if (art === 'eigene') UL.eigene = UL.eigene.filter((x) => x !== p);
    else if (menge.has(p)) menge.delete(p); else menge.add(p);
    zeichne();
  },
  ulAlle(b) {
    UL.weg = new Set(b.dataset.an ? [] : UL_LISTEN[ulListe(aktuelleAkte())][1]);
    if (!b.dataset.an) { UL.dazu.clear(); UL.eigene = []; }
    zeichne();
  },
  ulDazu() {
    const el = document.getElementById('ulEigene'), p = el.value.replace(/\s+/g, ' ').trim(), a = aktuelleAkte();
    if (!p) return el.focus();
    if (ulPunkte(a).length >= UL_MAX) return toast(`Mehr als ${UL_MAX} Unterlagen sind je Link nicht möglich.`, true);
    if (!ulPunkte(a).includes(p)) UL.eigene.push(p);
    zeichne();
    document.getElementById('ulEigene').focus();
  },
  async ulNeu(b) {
    const a = aktuelleAkte(), punkte = ulPunkte(a), hinweis = ulHinweis(a).trim(), text = b.textContent;
    if (!punkte.length) return toast('Bitte mindestens eine Unterlage auswählen.', true);
    b.disabled = true; b.textContent = 'Link wird erstellt …';
    try {
      await jetztSpeichern();
      await api('POST', '/api/unterlagen', { akte: a.id, punkte, hinweis, seite: await ulSeite(a) });
      Object.assign(ulFuer(a), { auf: true, neuAuf: false, punkteAuf: false, liste: '', weg: new Set(), dazu: new Set(), eigene: [], hinweis: null });
      UL.stand = '';
      await ulHolen(true);
      toast('Der Link ist fertig. Jetzt an den Mandanten senden.');
      ulHin('ulKarte');
    } finally { b.disabled = false; b.textContent = text; }
  },
  ulKopieren(b) { const a = aktuelleAkte(); return ulKopiere(ulLink(ulVon(a).anforderungen.find((x) => x.token === b.dataset.token)), 'Link kopiert.'); },
  ulTextKopieren(b) { const a = aktuelleAkte(); return ulKopiere(ulText(a, ulVon(a).anforderungen.find((x) => x.token === b.dataset.token)), 'Nachricht mit Link kopiert.'); },
  async ulTeilen(b) {
    const a = aktuelleAkte();
    try { await navigator.share({ text: ulText(a, ulVon(a).anforderungen.find((x) => x.token === b.dataset.token)) }); } catch (_) { /* abgebrochen */ }
  },
  async ulVerlaengern(b) {
    b.disabled = true;
    try { await api('POST', `/api/unterlagen/link/${b.dataset.token}/verlaengern`, {}); } finally { b.disabled = false; }
    await ulHolen(true); zeichne();
    toast('Der Link gilt jetzt wieder 14 Tage. Der Mandant kann denselben Link weiter benutzen.');
  },
  async ulSperren(b) {
    if (!confirm('Diesen Link sperren?\n\nDer Mandant kann darüber dann nichts mehr hochladen. Was schon da ist, bleibt in der Akte.')) return;
    await api('DELETE', '/api/unterlagen/link/' + b.dataset.token);
    await ulHolen(true); zeichne();
    toast('Der Link ist gesperrt.');
  },
  async ulGanzWeg(b) {
    const x = ulVon(aktuelleAkte()).anforderungen.find((y) => y.token === b.dataset.token);
    if (!confirm(x.anzahl ? `Diesen Link und ${x.anzahl === 1 ? 'die Datei, die' : `die ${x.anzahl} Dateien, die`} der Mandant darüber hochgeladen hat, endgültig löschen?\n\nDas lässt sich nicht rückgängig machen. Was Sie daraus schon in die Akte übernommen haben, bleibt.` : 'Diesen Link endgültig löschen?')) return;
    b.disabled = true;
    try { await api('DELETE', `/api/unterlagen/link/${b.dataset.token}/ganz`); } finally { b.disabled = false; }
    await ulHolen(true); zeichne();
    toast('Gelöscht.');
  },
  async ulWeg(b) {
    const a = aktuelleAkte();
    if (!confirm(`„${b.dataset.name}“ endgültig löschen?`)) return;
    await api('DELETE', `/api/unterlagen/${a.id}/${encodeURIComponent(b.dataset.datei)}`);
    await ulHolen(true); zeichne();
  },
  async ulDokWeg(b) {
    const a = aktuelleAkte(), x = ulDokumente(a).find((y) => y.key === b.dataset.key);
    if (!x || !confirm(`„${x.titel}“${x.dateien.length > 1 ? ` mit ${x.dateien.length} Seiten` : ''} endgültig löschen?\n\nDas lässt sich nicht rückgängig machen.`)) return;
    b.disabled = true;
    try { await api('POST', `/api/unterlagen/${a.id}/weg`, { dateien: x.dateien.map((d) => d.datei) }); } finally { b.disabled = false; }
    await ulHolen(true); zeichne();
  },
  async ulLesen(b) {
    const a = aktuelleAkte();
    b.disabled = true;
    try {
      const r = await api('GET', `/api/unterlagen/${a.id}/${encodeURIComponent(b.dataset.datei)}`);
      toast('Das Schreiben wird gelesen …');
      location.hash = `#/akte/${a.id}/glaeubiger`;
      await leseEin([new File([await r.blob()], b.dataset.name)]);
    } finally { b.disabled = false; }
  },
  ulAlleBriefe(b) { const a = aktuelleAkte(); return ulBriefeLesen(a, ulDokumente(a).filter((x) => x.punkt === b.dataset.punkt && !x.gelesen && !x.kaputt)); },
  ulAusweis(b) { const a = aktuelleAkte(); return ulAusweisLesen(a, ulDokumente(a).filter((x) => x.punkt === b.dataset.punkt && !x.kaputt).flatMap((x) => x.dateien)); },
  async ulDokLesen(b) {
    const a = aktuelleAkte(), x = ulDokumente(a).find((y) => y.key === b.dataset.key), art = b.dataset.art || (x || {}).art;
    if (!x || !art) return;
    if (art === 'brief') return ulBriefeLesen(a, [x]);
    if (art === 'ausweis') return ulAusweisLesen(a, x.dateien);
    if (DOK.laeuft) return toast('Die Unterlage wird gerade gelesen – bitte einen Moment warten.');
    if (DOK.akte === a.id && DOK.seiten.length && !confirm('Die schon aufgenommenen Seiten verwerfen und diese Unterlage auslesen?')) return;
    const fertig = dokLiesAusAkte(a, art, { dateien: x.dateien.slice(0, DOK_MAX).map((d) => d.datei), name: x.pdf ? x.titel : `${dokArt(art)[1]} vom Mandanten`, suchen: false }, false);
    ulHin('dokSammeln', 'center');          // oben auf der Seite steht, dass gelesen wird, und danach das Ergebnis
    await fertig;
    if (!DOK.erg || DOK.akte !== a.id) return;
    if (document.getElementById('dokErgebnis')) ulHin('dokErgebnis', 'nearest');
    else toast(`${DOK.erg.titel} ausgelesen. Die Angaben stehen auf der Seite „Unterlagen“ zum Übernehmen bereit.`, false, { text: 'Ansehen', aktion: () => { location.hash = `#/akte/${a.id}/unterlagen`; } });
  },
  uploadMuster() {
    if (!confirm('Nachricht und Datenschutzhinweis auf den Mustertext zurücksetzen?')) return;
    S.einst.upload = uploadStandard();
    K.speichern(); zeichne();
  },
  async uploadAufraeumen(b) {
    if (!confirm('Alles endgültig löschen, was Mandanten zu inzwischen gelöschten Akten hochgeladen haben?\n\nDas lässt sich nicht rückgängig machen. Wird eine dieser Akten später wiederhergestellt, fehlen diese Dateien.')) return;
    b.disabled = true;
    try { await api('POST', '/api/unterlagen/fern/aufraeumen', {}); } finally { b.disabled = false; }
    await ulHolen(true); zeichne();
    toast('Die Uploads zu gelöschten Akten sind entfernt.');
  },
});
app.addEventListener('input', (e) => { if (e.target.id === 'ulHinweis') UL.hinweis = e.target.value; });
app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'ulEigene') { e.preventDefault(); aktionen.ulDazu(); } });
app.addEventListener('change', (e) => {
  const t = e.target;
  if (!t.dataset.ulAls || !t.value) return;
  const art = t.value;
  t.value = '';
  Promise.resolve(aktionen.ulDokLesen({ dataset: { key: t.dataset.ulAls, art } })).catch((err) => toast(err.message, true));
});
setInterval(() => { if (!document.hidden && S.akten.length) ulHolen(); }, 6000);

// ---------------------------------------------------------------- Vorfuehrung (vorfuehrung.bat): nur erfundene Beispielakten
function vorfuehrHinweis() {
  if (!S.status.vorfuehrung) return '';
  return `<div class="vorfuehr-hinweis"><span><b>Vorführung${S.status.online ? ' online' : ''}</b> mit frei erfundenen Beispielakten. Bitte keine echten Mandantendaten eintragen oder hochladen.</span>
    <button class="knopf klein" data-act="vorfuehrNeu" title="Alle Beispielakten auf den Anfangsstand setzen">Beispieldaten zurücksetzen</button></div>`;
}
function vorfuehrAkten() {
  const vor = (n) => isoTag(new Date(Date.now() - n * 864e5));
  const gl = (name, strasse, plz, ort, grund, haupt, zinsen, kosten, extra = {}) => Object.assign({}, LEERER_GL,
    { name, strasse, plz, ort, grund, haupt, zinsen, kosten, zinsenBis: vor(30) }, extra);
  const post = (name) => 'forderung@' + normName(name).split(' ')[0].replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue') + '.example';

  // 1) Regelinsolvenz: Erstschreiben sind raus, Antworten kommen nach und nach
  const a1 = beispielAkte();
  Object.assign(a1, { az: '2026-014', notiz: 'Erfundene Beispielakte: ehemals Selbstständige, Erstschreiben versandt.' });
  const stand1 = [{ antwort: vor(12) }, { antwort: vor(9) }, { erinnerung: vor(5) }, { antwort: vor(15) }, {}, { antwort: vor(6) }, { erinnerung: vor(5) }];
  a1.glaeubiger = a1.glaeubiger.map((g, i) => Object.assign({}, LEERER_GL, g, { erst: vor(21), email: post(g.name), zinsenBis: vor(30) }, stand1[i]));
  a1.glaeubiger[1].az = 'St.-Nr. 000/000/00000';
  a1.glaeubiger[4].az = 'KD-48213';
  // die Beispielschreiben sind an Erika Mustermann gerichtet - der Name gehört deshalb der frisch aufgenommenen Akte (3)
  Object.assign(a1.person, { name: 'Musterfrau', vorname: 'Petra', geburtsname: 'Beispiel', email: 'petra.musterfrau@example.org', strasse: 'Rosenweg 8', selbstAls: 'Inhaberin Friseursalon' });
  a1.betrieb.name = 'Salon Haarmonie, Inh. Petra Musterfrau';
  a1.vermoegen.gegenstaende[0].bez = 'VW Polo, MU-PM 123, Baujahr 2012, 186.000 km, Brief bei Halterin';
  a1.einkommen.leistungen[1].stelle = 'Kindesvater';
  a1.unterhalt[0].name = 'Musterfrau, Lena';

  // 2) Verbraucherinsolvenz: Forderungen stehen fest, der Schuldenbereinigungsplan ist bei den Gläubigern
  const a2 = neueAkte();
  Object.assign(a2, { az: '2026-021', status: 'bearbeitung', verfahren: 'verbraucher', notiz: 'Erfundene Beispielakte: Schuldenbereinigungsplan versandt, Antworten laufen ein.' });
  Object.assign(a2.gericht, { ort: 'Musterstadt', strasse: 'Gerichtsstraße 1', plzOrt: '12345 Musterstadt' });
  Object.assign(a2.person, { name: 'Beispiel', vorname: 'Thomas', geburtsdatum: '1979-11-02', geburtsort: 'Beispielstadt', strasse: 'Hafenstraße 27', plz: '12345', ort: 'Musterstadt',
    mobil: '0171 0000000', email: 'thomas.beispiel@example.org', familienstand: 'ledig', berufErlernt: 'Fachkraft für Lagerlogistik', taetigAls: 'Lagerist' });
  a2.antrag.datum = heute();
  a2.rsbFrueher.gestellt = 'nein';
  a2.stundung.dritte = 'nein';
  Object.assign(a2.insolvenz, { grund: 'zahlungsunfaehig',
    ursachen: 'Nach längerer Krankheit 2023 und anschließender Kurzarbeit konnten Ratenkredit, Dispositionskredit und mehrere Ratenkäufe nicht mehr bedient werden. Seit 2024 laufen Mahn- und Vollstreckungsverfahren.' });
  const plan2 = ['ja', 'ja', 'nein', 'ja', '', 'ja', '', 'ja', ''];
  a2.glaeubiger = [
    gl('Musterbank AG', 'Bankplatz 1', '10000', 'Beispielstadt', 'Ratenkredit vom 02.05.2021', '14.800,00', '1.236,40', '', { tituliert: true, az: 'KR-2021-55871' }),
    gl('Direktkredit Nord GmbH', 'Kaistraße 9', '20000', 'Beispielhafen', 'Dispositionskredit Girokonto', '4.950,00', '612,15', '45,00', { az: '700-118-442' }),
    gl('Inkasso Beispiel GmbH', 'Forderungsweg 4', '30000', 'Musterhausen', 'Forderung Versandhandel, abgetreten', '2.310,90', '188,20', '214,60', { tituliert: true, az: 'IK-2024-090133' }),
    gl('Mobilfunk Muster GmbH', 'Funkallee 3', '40000', 'Musterburg', 'Mobilfunkvertrag, Schlussrechnung', '1.142,35', '', '62,50', { az: 'V-88120045' }),
    gl('Stadtwerke Musterstadt', 'Energieallee 9', '12345', 'Musterstadt', 'Strom- und Gasabrechnung 2023/2024', '1.876,12', '54,00', '40,00', { az: '300551207' }),
    gl('Möbelhaus Beispiel KG', 'Gewerbepark 14', '12340', 'Musterburg', 'Ratenkauf Küche', '3.480,00', '201,70', ''),
    gl('Finanzamt Musterstadt', 'Amtsweg 5', '12345', 'Musterstadt', 'Einkommensteuer 2022, Nachzahlung', '1.920,00', '96,00', '', { kategorie: 'finanz', az: 'St.-Nr. 000/000/00001' }),
    gl('Krankenkasse Musterland', 'Gesundheitsplatz 2', '12340', 'Musterburg', 'Beitragsrückstand freiwillige Versicherung', '2.265,48', '142,00', '', { kategorie: 'sozial' }),
    gl('Autohaus Beispiel GmbH', 'Ringstraße 80', '12345', 'Musterstadt', 'Restforderung Fahrzeugfinanzierung', '6.200,00', '310,00', '', { az: 'F-2022-0417' }),
  ].map((g, i) => Object.assign(g, { email: post(g.name), erst: vor(48), antwort: vor(40 - i * 2), zweit: vor(11), planAntwort: plan2[i] }));
  a2.vermoegen.konten = [{ art: 'giro', bank: 'Musterbank AG', nr: 'DE00 0000 0000 0000 0000 01', stichtag: heute(), stand: '87,12' }];
  a2.vermoegen.kasse = '40,00';
  a2.vermoegen.vollstaendig = true;
  Object.assign(a2.einkommen.arbeit, { taetigkeit: 'Lagerist (Vollzeit)', firma: 'Logistik Beispiel GmbH', strasse: 'Speicherweg', hausnr: '4', plz: '12345', ort: 'Musterstadt', netto: '2.350,00', brutto: '3.380,00' });
  a2.einkommen.vollstaendig = true;
  a2.unterhaltKeine = true;
  Object.assign(a2.wohnen, { qm: '48', zimmer: '2', personen: '1', kalt: '520,00', heizung: '80,00', neben: '95,00', selbst: '695,00' });

  // 3) frisch aufgenommen: zum Vorführen von Einlesen und Erstschreiben
  const a3 = neueAkte();
  Object.assign(a3, { az: '2026-027', status: 'aufnahme', verfahren: 'verbraucher', notiz: 'Erfundene Beispielakte: gerade aufgenommen. Hier lassen sich Schreiben einlesen und Erstschreiben erzeugen.' });
  Object.assign(a3.gericht, { ort: 'Musterstadt', strasse: 'Gerichtsstraße 1', plzOrt: '12345 Musterstadt' });
  Object.assign(a3.person, { name: 'Mustermann', vorname: 'Erika', geburtsdatum: '1991-03-24', geburtsort: 'Musterstadt', strasse: 'Lindenweg 12', plz: '12345', ort: 'Musterstadt',
    mobil: '0172 0000000', email: 'erika.mustermann@example.org', familienstand: 'geschieden', berufErlernt: 'Einzelhandelskauffrau', taetigAls: 'Verkäuferin (Teilzeit)' });
  a3.glaeubiger = [
    gl('Versandhaus Beispiel GmbH', 'Paketstraße 12', '50000', 'Beispielstadt', 'Warenbestellungen 2024', '1.284,70', '', '35,00', { email: 'forderung@versandhaus.example' }),
    gl('Stadtwerke Musterstadt', 'Energieallee 9', '12345', 'Musterstadt', 'Stromabrechnung 2024', '742,18', '', '25,00', { email: 'forderung@stadtwerke.example' }),
  ];
  Object.assign(a3.einkommen.arbeit, { taetigkeit: 'Verkäuferin (Teilzeit 25 Std.)', firma: 'Kaufhaus Beispiel GmbH', ort: 'Musterstadt', netto: '1.380,00', brutto: '1.760,00' });
  return [a1, a2, a3];
}
async function vorfuehrFuellen() {
  for (const a of vorfuehrAkten()) S.akten.push(await (await api('POST', '/api/akten', a)).json());
  // der (erfundene) Mandant der zweiten Akte hat seine Kontoauszuege schon ueber den Upload-Link geschickt
  const zweite = S.akten.find((a) => a.az === '2026-021');
  if (zweite) await api('POST', '/api/vorfuehrung/unterlagen', { akte: zweite.id }).catch(() => {});
  await ulHolen(true);
}
Object.assign(aktionen, {
  async vorfuehrNeu(b) {
    b.disabled = true;
    try {
      clearTimeout(speicherTimer); ungespeichert = null;
      await api('POST', '/api/vorfuehrung/zuruecksetzen', {});
      S.akten = [];
      S.einst = einstRichten(await (await api('GET', '/api/einstellungen')).json());
      await vorfuehrFuellen();
      if (location.hash && location.hash !== '#/') location.hash = '#/'; else zeichne();
      toast('Die Beispielakten sind wieder auf dem Anfangsstand.');
    } finally { b.disabled = false; }
  },
  async beispielSchreiben(b) {
    b.disabled = true;
    try {
      const r = await api('GET', '/api/vorfuehrung/schreiben/' + encodeURIComponent(b.dataset.name));
      await leseEin([new File([await r.blob()], b.dataset.name)]);
    } finally { b.disabled = false; }
  },
});

// ---------------------------------------------------------------- Ausweis einlesen
// Das Foto wird nur gelesen (ausweis.py) und nirgends abgelegt. Das Ergebnis bleibt als Vorschlag stehen, bis der
// Berater die Angaben uebernimmt oder verwirft. Wird die zweite Seite nachgereicht, gehen beide Bilder noch einmal
// gemeinsam zum Lesen - nur so lassen sich Aufdruck und maschinenlesbare Zeile gegeneinander pruefen.
const AUSWEIS = { akte: null, erg: null, wahl: new Set(), pakete: [], laeuft: false };
const AW_FELDER = [
  ['name', 'Name', 'person.name'], ['vorname', 'Vorname', 'person.vorname'], ['titel', 'Akademischer Grad', 'person.titel'], ['geburtsname', 'Geburtsname', 'person.geburtsname'],
  ['geburtsdatum', 'Geburtsdatum', 'person.geburtsdatum'], ['geburtsort', 'Geburtsort', 'person.geburtsort'], ['geschlecht', 'Geschlecht', 'person.geschlecht'],
  ['strasse', 'Straße und Hausnummer', 'person.strasse'], ['plz', 'PLZ', 'person.plz'], ['ort', 'Ort', 'person.ort'],
  ['staat', 'Staatsangehörigkeit', 'person.ausweis.staat'], ['art', 'Ausweisart', 'person.ausweis.art'],
  ['nummer', 'Ausweisnummer', 'person.ausweis.nummer'], ['gueltigBis', 'Gültig bis', 'person.ausweis.gueltigBis'],
  ['ausgestellt', 'Ausgestellt am', 'person.ausweis.ausgestellt'], ['behoerde', 'Ausstellende Behörde', 'person.ausweis.behoerde'],
];
const AW_TAGE = ['geburtsdatum', 'gueltigBis', 'ausgestellt'];
const awZeige = (k, v) => (AW_TAGE.includes(k) ? Z.datum(v) : k === 'geschlecht' ? (GESCHLECHT.find(([g]) => g === v) || [v, v])[1] : v);
function ausweisLeeren() { Object.assign(AUSWEIS, { akte: null, erg: null, pakete: [] }); AUSWEIS.wahl.clear(); }

// Erkannte Angaben zum Übernehmen: auf „Person & Gericht“ und bei den Unterlagen, die der Mandant hochgeladen hat
function ausweisVorschlag(a) {
  const erg = AUSWEIS.akte === a.id ? AUSWEIS.erg : null;
  if (!erg) return '';
  const zeilen = AW_FELDER.filter(([k]) => erg.felder[k]).map(([k, label, pfad]) => {
    const neu = erg.felder[k], alt = hole(a, pfad) || '';
    const gleich = String(alt) === String(neu);
    return `<tr class="${gleich ? 'gleich' : ''}">
      <td class="aw-wahl"><input type="checkbox" data-aw="${k}" ${AUSWEIS.wahl.has(k) ? 'checked' : ''} ${gleich ? 'disabled' : ''} aria-label="${esc(label)} übernehmen"></td>
      <th scope="row">${esc(label)}</th>
      <td><b>${esc(awZeige(k, neu))}</b>${erg.geprueft.includes(k) ? ' <span class="aw-ok" title="Stimmt mit der maschinenlesbaren Zeile des Ausweises überein (Prüfziffer)">geprüft</span>' : ''}</td>
      <td class="aw-alt">${gleich ? 'steht schon so in der Akte' : (alt ? 'bisher: ' + esc(awZeige(k, alt)) : 'bisher leer')}</td></tr>`;
  }).join('');
  const seiten = erg.seiten.vorn && erg.seiten.hinten ? 'Vorder- und Rückseite gelesen' : (erg.seiten.vorn ? 'nur die Vorderseite gelesen' : 'nur die Rückseite gelesen');
  return `<div class="aw-ergebnis" id="ausweisErgebnis">
    <h3>Im Ausweis erkannt<span class="hinweis">${seiten}</span></h3>
    ${erg.hinweise.map((h) => `<div class="hinweisbox">${esc(h)}</div>`).join('')}
    <table class="liste aw-tab"><thead><tr><th></th><th>Angabe</th><th>Im Ausweis</th><th>In der Akte</th></tr></thead><tbody>${zeilen}</tbody></table>
    <p class="aw-knoepfe"><button type="button" class="knopf haupt" data-act="ausweisNimm">Ausgewählte Angaben übernehmen</button>
      <button type="button" class="knopf" data-act="ausweisWeg">Verwerfen</button>
      <span class="klein">Bitte die Angaben mit dem Ausweis vergleichen – übernommen wird nur, was angehakt ist.</span></p></div>`;
}

function ausweisKarte(a) {
  const aw = a.person.ausweis || {};
  const erg = AUSWEIS.akte === a.id ? AUSWEIS.erg : null;
  const mitKamera = S.status.online || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const gespeichert = ['art', 'nummer', 'gueltigBis', 'ausgestellt', 'behoerde', 'staat'].some((k) => aw[k]);
  const abgelaufen = aw.gueltigBis && aw.gueltigBis < heute();
  const daten = gespeichert ? `<div class="aw-daten"><h3>Ausweisdaten in der Akte${aw.gelesen ? `<span class="hinweis">eingelesen am ${esc(Z.datum(aw.gelesen))}</span>` : ''}</h3>
      ${abgelaufen ? `<div class="hinweisbox">Der Ausweis ist seit dem ${esc(Z.datum(aw.gueltigBis))} abgelaufen.</div>` : ''}
      ${raster(feld('Ausweisart', 'person.ausweis.art', { b: 3 }), feld('Ausweisnummer', 'person.ausweis.nummer', { b: 3 }),
    feld('Gültig bis', 'person.ausweis.gueltigBis', { typ: 'date', b: 3, neu: true }), feld('Ausgestellt am', 'person.ausweis.ausgestellt', { typ: 'date', b: 3 }),
    feld('Ausstellende Behörde', 'person.ausweis.behoerde', { b: 6 }), feld('Staatsangehörigkeit', 'person.ausweis.staat', { b: 6 }))}</div>` : '';
  return `<section class="karte ausweis" id="ausweisKarte"><h2>Ausweis einlesen<span class="hinweis">Personalausweis, Reisepass oder Aufenthaltstitel</span></h2>
    <div class="einlesen${mitKamera ? '' : ' allein'}">
      <label class="abwurf ausweisfeld" id="abwurfAusweis" tabindex="0"><input type="file" id="ausweisDatei" multiple accept="image/*,application/pdf,.pdf" hidden>
        <b>${erg && !(erg.seiten.vorn && erg.seiten.hinten) ? (erg.seiten.vorn ? 'Jetzt die Rückseite einlesen' : 'Jetzt die Vorderseite einlesen') : 'Ausweisfoto hierher ziehen oder klicken'}</b>
        <span id="ausweisText">Foto oder Scan der Vorder- und Rückseite, am besten beide zusammen auswählen. Name, Geburtsdaten und Anschrift werden erkannt und zum Übernehmen vorgeschlagen.</span></label>
      ${mitKamera ? `<label class="abwurf handy" id="abwurfAusweisKamera" tabindex="0"><input type="file" id="ausweisKamera" accept="image/*" capture="environment" hidden>
        <b>Ausweis fotografieren</b>
        <span>Erst die Vorderseite aufnehmen, danach die Rückseite. Ausweis gerade halten, ohne Spiegelung.</span></label>` : ''}
    </div>
    ${(S.status.ausweis || []).length ? `<p class="beispiel-schreiben"><b>Kein Ausweis zur Hand?</b>
      <button type="button" class="knopf klein" data-act="beispielAusweis">Erfundenen Musterausweis einlesen</button></p>` : ''}
    ${ausweisVorschlag(a)}${daten}
    <p class="pruef-fuss">${S.status.test ? 'Das Foto wird in diesem Browser auf Ihrem eigenen Gerät gelesen und nicht gespeichert.'
    : S.status.online ? 'Das Foto wird nur gelesen und nicht gespeichert. In dieser Online-Vorführung geschieht das auf dem Vorführrechner, im eigenen Büro auf dem eigenen Rechner.'
    : 'Das Foto wird auf diesem Rechner gelesen und nicht gespeichert, nichts wird ins Internet übertragen.'} Ein Ausweis darf nur mit Einwilligung des Inhabers abgelichtet werden.</p></section>`;
}

async function ausweisLesen(dateien) {
  const a = aktuelleAkte(), liste = [...dateien].slice(0, 4);
  if (!a || !liste.length) return;
  if (AUSWEIS.laeuft) return toast('Der Ausweis wird gerade gelesen – bitte einen Moment warten.');
  AUSWEIS.laeuft = true;
  const text = (t) => { const el = document.getElementById('ausweisText'); if (el) el.textContent = t; };
  text((liste.length === 1 ? 'Das Bild wird' : `${liste.length} Bilder werden`) + ' gelesen – das kann bis zu einer Minute dauern …');
  let gelesen = false;
  try {
    const neue = [];
    for (let d of liste) {
      d = await fotoVerkleinern(d, 3600, 0.92);          // die Schrift auf der Karte ist klein, und oft fuellt sie nicht das ganze Foto
      if (d.size > 25e6) throw new Error('Das Bild ist größer als 25 MB');
      const daten = await new Promise((ok, nein) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(',')[1] || '');
        r.onerror = () => nein(new Error('Datei nicht lesbar'));
        r.readAsDataURL(d);
      });
      neue.push({ name: d.name || 'Ausweis.jpg', daten });
    }
    // das neueste Bild zuerst: wird eine Seite noch einmal fotografiert, zaehlt die neue Aufnahme
    const pakete = [...neue, ...(AUSWEIS.akte === a.id ? AUSWEIS.pakete : [])].slice(0, 4);
    const erg = await (await api('POST', '/api/ausweis', { dateien: pakete })).json();
    Object.assign(AUSWEIS, { akte: a.id, erg, pakete });
    AUSWEIS.wahl = new Set(AW_FELDER.filter(([k, , pfad]) => erg.felder[k] && String(hole(a, pfad) || '') !== String(erg.felder[k])).map(([k]) => k));
    gelesen = true;
  } catch (err) {
    toast(err.message, true);
  } finally { AUSWEIS.laeuft = false; }
  if (aktuelleAkte() === a && document.getElementById('ausweisKarte')) zeichne();
  if (gelesen) {
    const n = AW_FELDER.filter(([k]) => AUSWEIS.erg.felder[k]).length;
    toast(`${n} Angaben im Ausweis erkannt – bitte prüfen und übernehmen.`);
    const el = document.getElementById('ausweisErgebnis');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}
Object.assign(aktionen, {
  ausweisNimm() {
    const a = aktuelleAkte(), erg = AUSWEIS.erg;
    if (!a || !erg || AUSWEIS.akte !== a.id) return;
    const gewaehlt = AW_FELDER.filter(([k]) => AUSWEIS.wahl.has(k) && erg.felder[k]);
    if (!gewaehlt.length) return toast('Es ist keine Angabe angehakt.', true);
    a.person.ausweis ??= {};
    gewaehlt.forEach(([k, , pfad]) => setze(a, pfad, erg.felder[k]));
    a.person.ausweis.gelesen = heute();
    ausweisLeeren();
    K.speichern(); zeichne();
    toast(`${gewaehlt.length} Angaben aus dem Ausweis übernommen.`);
  },
  ausweisWeg() { ausweisLeeren(); zeichne(); },
  async beispielAusweis(b) {
    b.disabled = true;
    try {
      ausweisLeeren();
      const dateien = [];
      for (const n of S.status.ausweis) dateien.push(new File([await (await api('GET', '/api/vorfuehrung/ausweis/' + encodeURIComponent(n))).blob()], n, { type: 'image/png' }));
      await ausweisLesen(dateien);
    } finally { b.disabled = false; }
  },
});
app.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.aw) { if (t.checked) AUSWEIS.wahl.add(t.dataset.aw); else AUSWEIS.wahl.delete(t.dataset.aw); return; }
  if (t.id === 'ausweisDatei' || t.id === 'ausweisKamera') { const dateien = [...t.files]; t.value = ''; ausweisLesen(dateien); }
});
app.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const ziel = { abwurfAusweis: 'ausweisDatei', abwurfAusweisKamera: 'ausweisKamera' }[e.target.id];
  if (ziel) { e.preventDefault(); document.getElementById(ziel).click(); }
});

// ---------------------------------------------------------------- Unterlagen fotografieren und einlesen
// Mietvertrag, Kfz-Schein, Gewerbean- und -abmeldung, Lohnnachweis (dokumente.py). Die Seiten werden hier gesammelt,
// dann zusammen gelesen und als ein PDF bei der Akte abgelegt. Die erkannten Angaben bleiben als Vorschlag stehen,
// bis der Berater sie uebernimmt oder schliesst.
const DOK_ARTEN = [
  ['mietvertrag', 'Mietvertrag', 'mehrere Seiten', 'Alle Seiten des Vertrags der Reihe nach aufnehmen. Erkannt werden Kaltmiete, Nebenkosten, Heizkosten, Gesamtmiete, Wohnfläche, Zimmer und Personen.'],
  ['kfzschein', 'Kfz-Schein', 'Zulassungsbescheinigung Teil I', 'Die aufgeklappte Innenseite aufnehmen. Erkannt werden Kennzeichen, Marke, Erstzulassung und Fahrzeug-Identnummer.'],
  ['gewerbeanmeldung', 'Gewerbeanmeldung', '2 Seiten', 'Beide Seiten der Anmeldung aufnehmen. Erkannt werden Betrieb, Betriebsstätte, Tätigkeit und Beginn.'],
  ['gewerbeabmeldung', 'Gewerbeabmeldung', '2 Seiten', 'Beide Seiten der Abmeldung aufnehmen. Erkannt werden Betrieb, Betriebsstätte, Tätigkeit und das Datum der Aufgabe.'],
  ['lohnnachweis', 'Lohnnachweis', 'Lohn- oder Gehaltsabrechnung', 'Die letzte Abrechnung aufnehmen. Erkannt werden Arbeitgeber, Personal-Nr., Brutto, Netto, Steuern und Sozialversicherungsbeiträge.'],
  ['handelsregister', 'Handelsregisterauszug', 'aktueller Abdruck', 'Den Auszug als PDF auswählen oder alle Seiten aufnehmen. Erkannt werden Firma, Sitz, Registergericht und Nummer, Geschäftsanschrift, Geschäftsführer und Unternehmensgegenstand.'],
  ['grundbuch', 'Grundbuchauszug', 'bei Haus, Wohnung, Grundstück', 'Den Auszug als PDF auswählen oder alle Seiten der Reihe nach aufnehmen. Erkannt werden Grundbuchamt, Blatt, Gemarkung, Flurstück, Lage, Eigentumsanteil und die Grundpfandrechte aus Abteilung III.'],
  ['kontoauszug', 'Kontoauszug', 'letzter Auszug', 'Den letzten Kontoauszug als PDF auswählen oder aufnehmen. Erkannt werden Bank, IBAN, Stichtag und Kontostand.'],
  ['versicherung', 'Versicherungsschein', 'Lebens- oder Rentenversicherung', 'Den Versicherungsschein oder die jährliche Wertmitteilung auswählen oder aufnehmen. Erkannt werden Gesellschaft, Vertragsnummer, Art und Rückkaufswert.'],
  ['gewerbemiete', 'Gewerbemietvertrag', 'Miete oder Pacht', 'Den Vertrag als PDF auswählen oder alle Seiten der Reihe nach aufnehmen. Erkannt werden Vermieter, monatliches Entgelt, Mietsicherheit und Laufzeit.'],
];
const DOK_FIRMA = ['handelsregister', 'gewerbeanmeldung', 'gewerbeabmeldung', 'gewerbemiete'];          // stehen bei GmbH / UG auch auf „Person & Gericht“
const DOK_SOLL = { gewerbeanmeldung: 2, gewerbeabmeldung: 2 };
const DOK_MAX = 40;
const DOK_KLAR = { unter8: 'weniger als 8 Jahre', ab8: '8 Jahre und mehr', vorhanden: 'vorhanden', keine: 'nicht mehr vorhanden', miete: 'angemietet', pacht: 'gepachtet' };
const DOK_REITER = { person: 'Person & Gericht', firma: 'Person & Gericht', insolvenz: 'Insolvenz & Betrieb', betrieb: 'Insolvenz & Betrieb', vermoegen: 'Vermögen', einkommen: 'Einkommen', wohnen: 'Einkommen' };
const DOK = { akte: null, art: '', seiten: [], erg: null, wahl: new Set(), laeuft: false, vorher: null, liest: '' };
const dokArt = (k) => DOK_ARTEN.find((x) => x[0] === k);
// Wohin eine erkannte Angabe geht: ein Feld (pfad), ein Listeneintrag (liste) oder mehrere Felder auf einmal (teile, z. B. Straße, PLZ, Ort)
const dokZiel = (f) => f.pfad || f.liste || (f.teile && f.teile.length ? f.teile[0][0] : '');
const DOK_KAPITAL = { gewerbeanmeldung: 'Beide Seiten der Anmeldung aufnehmen. Erkannt werden Firma, Handelsregister, Geschäftsführer mit Wohnanschrift, Geschäftsanschrift, Tätigkeit und Beginn.',
  gewerbeabmeldung: 'Beide Seiten der Abmeldung aufnehmen. Erkannt werden Firma, Handelsregister, Geschäftsführer, Geschäftsanschrift, Tätigkeit und das Datum der Aufgabe.' };
const dokSeitenText = (n) => (n === 1 ? 'eine Seite' : n + ' Seiten');
const dokMuster = (a, art) => (istKapital(a) && (S.status.dokumente || {})[art + 'gmbh'] ? art + 'gmbh' : art);
function dokLeeren() {
  DOK.seiten.forEach((s) => s.url && URL.revokeObjectURL(s.url));
  Object.assign(DOK, { akte: null, art: '', seiten: [], erg: null, vorher: null });
  DOK.wahl.clear();
}
// Fahrzeug: gleiche Bezeichnung; Grundstück: gleiches Grundbuchblatt
const dokDicht = (t) => String(t || '').replace(/\s/g, '');
const dokVertragNr = (t) => (/Vertrag Nr\. ([^,]+)/.exec(String(t || '')) || [])[1] || '';
// Ist das derselbe Gegenstand? Konto: gleiche IBAN; Versicherung: gleiche Vertragsnummer; Fahrzeug: gleiche Bezeichnung; Grundstück: gleiches Grundbuchblatt
const dokSelbes = (e, n) => (n.nr !== undefined ? !!dokDicht(n.nr) && dokDicht(e.nr) === dokDicht(n.nr)
  : n.bez !== undefined ? e.bez === n.bez || (!!dokVertragNr(n.bez) && dokVertragNr(e.bez) === dokVertragNr(n.bez))
    : !!n.blatt && e.blatt === n.blatt && e.grundbuchamt === n.grundbuchamt);
// steht er schon genau so da? (leere Angaben der Unterlage zählen nicht)
const dokGleicherEintrag = (e, n) => dokSelbes(e, n) && Object.keys(n).every((k) => n[k] === '' || String(e[k] === undefined ? '' : e[k]) === String(n[k]));
const dokWert = (f, wert) => (f.typ === 'datum' ? Z.datum(wert) : (f.typ === 'betrag' ? wert + ' €' : (DOK_KLAR[wert] || wert)));
function dokStand(a, f) {          // was steht dazu bisher in der Akte?
  const reiter = (/^firma\.(beginn|eingestelltSeit|mietsicherheit)$/.test(dokZiel(f)) ? 'Insolvenz & Betrieb' : DOK_REITER[dokZiel(f).split('.')[0]]) || 'Person & Gericht';
  if (f.teile && f.teile.length) {
    const alt = f.teile.map(([pfad]) => String(hole(a, pfad) || '')), gleich = f.teile.every(([, wert], i) => alt[i] === String(wert));
    const bisher = f.teile.map(([pfad], i) => (/\.(hr|hrArt)$/.test(pfad) ? '' : DOK_KLAR[alt[i]] || alt[i])).filter(Boolean).join(' ');
    return { gleich, text: gleich ? 'steht schon so in der Akte' : `${bisher ? 'bisher: ' + bisher : 'bisher leer'} · Reiter „${reiter}“` };
  }
  if (f.liste) {
    const da = (hole(a, f.liste) || []).some((e) => dokGleicherEintrag(e, f.eintrag));
    const alt = !da && (hole(a, f.liste) || []).some((e) => dokSelbes(e, f.eintrag));
    return { gleich: da, text: da ? 'steht schon so in der Akte' : `${alt ? 'steht schon in der Akte – wird aktualisiert' : 'wird neu eingetragen'} · Reiter „${reiter}“` };
  }
  const alt = hole(a, f.pfad) || '';
  if (f.typ === 'ja') return { gleich: !!alt, text: alt ? 'steht schon so in der Akte' : `bisher nicht angehakt · Reiter „${reiter}“` };
  const gleich = f.typ === 'betrag' ? (alt !== '' && Z.zahl(alt) === Z.zahl(f.wert)) : String(alt) === String(f.wert);
  return { gleich, text: gleich ? 'steht schon so in der Akte' : `${alt ? 'bisher: ' + dokWert(f, alt) : 'bisher leer'} · Reiter „${reiter}“` };
}

function dokUnten(a) {
  const meine = DOK.akte === a.id, art = meine ? DOK.art : '', erg = meine ? DOK.erg : null, n = meine ? DOK.seiten.length : 0;
  const mitKamera = S.status.online || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  let unten = '';
  if (erg) {
    const zeilen = erg.felder.map((f) => {
      const ziel = dokZiel(f), st = ziel ? dokStand(a, f) : { gleich: false, text: 'nur zur Kenntnis' };
      return `<tr class="${st.gleich || !ziel ? 'gleich' : ''}">
        <td class="aw-wahl">${ziel ? `<input type="checkbox" data-dok="${f.k}" ${DOK.wahl.has(f.k) ? 'checked' : ''} ${st.gleich ? 'disabled' : ''} aria-label="${esc(f.label)} übernehmen">` : ''}</td>
        <th scope="row">${esc(f.label)}</th>
        <td><b>${esc(dokWert(f, f.wert))}</b>${f.geprueft ? ' <span class="aw-ok" title="' + esc(f.pruef || 'Kaltmiete, Nebenkosten und Heizkosten ergeben zusammen die Gesamtmiete') + '">geprüft</span>' : ''}</td>
        <td class="aw-alt">${esc(st.text)}${f.dazu && !st.gleich ? '<br>' + esc(f.dazu) : ''}</td></tr>`;
    }).join('');
    const mehrere = (erg.ausAkte || []).length > 1;          // einzelne Fotos eines Dokuments: zusammen ansehen
    const ziel = `/api/unterlagen/${a.id}/${mehrere ? 'zusammen?dateien=' + erg.ausAkte.map(encodeURIComponent).join(',') : encodeURIComponent(erg.datei)}`;
    unten = `<div class="aw-ergebnis" id="dokErgebnis">
      <h3>${esc(erg.titel)}${erg.felder.length ? ' – erkannte Angaben' : ''}<span class="hinweis">${dokSeitenText(erg.seiten)} gelesen</span></h3>
      <p class="dok-abgelegt"><span class="ul-art pdf">PDF</span> Die Unterlage liegt bei der Akte: <a href="${ziel}" target="_blank" rel="noopener"><b>${esc(erg.name)}</b></a> (${dokSeitenText(erg.seiten)})</p>
      ${DOK.vorher ? `<div class="dok-fertig"><b>In die Akte eingetragen:</b> ${esc(DOK.vorher.map((v) => v.label).join(', '))}. Bitte kurz mit der Unterlage vergleichen.</div>` : ''}
      ${erg.hinweise.map((h) => `<div class="hinweisbox">${esc(h)}</div>`).join('')}
      ${erg.felder.length ? `<table class="liste aw-tab"><thead><tr><th></th><th>Angabe</th><th>In der Unterlage</th><th>In der Akte</th></tr></thead><tbody>${zeilen}</tbody></table>` : ''}
      <p class="aw-knoepfe">${DOK.vorher ? `<button type="button" class="knopf haupt" data-act="dokWeg">Fertig</button>
        ${erg.felder.some((f) => dokZiel(f) && !dokStand(a, f).gleich) ? '<button type="button" class="knopf" data-act="dokNimm">Angehakte Angaben auch übernehmen</button>' : ''}
        <button type="button" class="knopf leer" data-act="dokZurueck">Rückgängig</button>` : `${erg.felder.some(dokZiel) ? '<button type="button" class="knopf haupt" data-act="dokNimm">Ausgewählte Angaben übernehmen</button>' : ''}
        <button type="button" class="knopf" data-act="dokWeg">${erg.felder.length ? 'Nichts übernehmen' : 'Schließen'}</button>
        ${erg.felder.length ? '<span class="klein">Bitte die Angaben mit der Unterlage vergleichen – übernommen wird nur, was angehakt ist.</span>' : ''}`}</p></div>`;
  } else if (art && DOK.laeuft && DOK.liest) {
    unten = `<div class="dok-sammeln" id="dokSammeln"><p class="dok-liest"><b>${esc(DOK.liest)}</b> wird gelesen – das dauert etwa eine Minute, bei Handschrift auch etwas länger. Bitte diese Seite so lange offen lassen; die Angaben erscheinen dann von selbst hier.</p></div>`;
  } else if (art) {
    const [, titel, , erklaerungAllg] = dokArt(art), soll = DOK_SOLL[art];
    const erklaerung = (istKapital(a) && DOK_KAPITAL[art]) || erklaerungAllg;
    const grob = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const kameraFeld = mitKamera ? `<label class="abwurf handy" id="abwurfDokKamera" tabindex="0"><input type="file" id="dokKamera" accept="image/*" capture="environment" hidden>
          <b>${n ? 'Nächste Seite fotografieren' : 'Seite fotografieren'}</b>
          <span>Jede Aufnahme wird eine Seite. Das Blatt gerade und vollständig aufnehmen, hell und ohne Schatten.</span></label>` : '';
    const seiten = DOK.seiten.map((s, i) => `<li>${s.pdf ? '<span class="dok-bild pdf">PDF</span>' : `<img class="dok-bild" src="${s.url}" alt="">`}
        <div><b>${s.pdf ? 'PDF-Datei' : 'Seite ' + (i + 1)}</b><span class="klein">${esc(s.anzeige)}</span></div>
        ${i ? `<button type="button" class="knopf klein" data-act="dokSeiteHoch" data-i="${i}" title="Eine Stelle nach vorn">Nach vorn</button>` : ''}
        <button type="button" class="knopf klein leer" data-act="dokSeiteWeg" data-i="${i}">Entfernen</button></li>`).join('');
    unten = `<div class="dok-sammeln" id="dokSammeln">
      <h3>${titel}<span class="hinweis">${n ? dokSeitenText(n) + ' aufgenommen' : 'noch keine Seite aufgenommen'}</span></h3>
      <div class="einlesen${mitKamera ? '' : ' allein'}">
        ${grob ? kameraFeld : ''}
        <label class="abwurf dokfeld" id="abwurfDok" tabindex="0"><input type="file" id="dokDatei" multiple accept="image/*,application/pdf,.pdf" hidden>
          <b>${n ? 'Weitere Seiten hierher ziehen oder klicken' : 'Seiten hierher ziehen oder klicken'}</b>
          <span id="dokText">${erklaerung} Möglich sind Fotos, Scans oder ein PDF – mehrere Seiten lassen sich auf einmal auswählen.</span></label>
        ${grob ? '' : kameraFeld}
      </div>
      ${n ? `<ol class="dok-seiten">${seiten}</ol>` : ''}
      ${soll && n && n < soll ? `<div class="hinweisbox">Bisher ${n === 1 ? 'eine' : n} von ${soll} Seiten – die ${titel} hat in der Regel ${soll} Seiten. Bitte auch die zweite Seite aufnehmen.</div>` : ''}
      <p class="aw-knoepfe"><button type="button" class="knopf haupt" data-act="dokLesen" ${n ? '' : 'disabled'}>Einlesen und zur Akte legen</button>
        <button type="button" class="knopf" data-act="dokWeg">Abbrechen</button>
        ${(S.status.dokumente || {})[dokMuster(a, art)] && !n ? `<button type="button" class="knopf klein" data-act="dokBeispiel">Erfundenes Muster einlesen</button>` : ''}</p></div>`;
  }
  return unten;
}
const dokFuss = () => `<p class="pruef-fuss">${S.status.test ? 'Die Seiten werden in diesem Browser auf Ihrem eigenen Gerät gelesen und bei der Akte abgelegt. Gespeichert wird auf diesem Gerät und verschlüsselt in der Online-Ablage.'
    : S.status.online ? 'In dieser Online-Vorführung werden die Seiten auf dem Vorführrechner gelesen und abgelegt, im eigenen Büro auf dem eigenen Rechner.'
    : 'Die Seiten werden auf diesem Rechner gelesen und bei der Akte abgelegt, ' + (S.ki.lesenAktiv ? 'nichts davon wird ins Internet übertragen – <b>ausgenommen Mietverträge:</b> Kann das Programm einen Vertrag nicht vollständig lesen (z. B. Handschrift), liest ihn die eingeschaltete KI; dafür wird er an Anthropic übertragen.' : 'nichts wird ins Internet übertragen.')}</p>`;

function dokKarte(a, nur) {
  const art = DOK.akte === a.id ? DOK.art : '';
  const kacheln = DOK_ARTEN.filter(([k]) => (nur ? nur.includes(k) : !(istKapital(a) && k === 'mietvertrag'))).map(([k, titel, unter]) => `<button type="button" class="dok-art${art === k ? ' an' : ''}" data-act="dokArt" data-art="${k}" aria-pressed="${art === k}"><b>${titel.replace(/(?=anmeldung|abmeldung|auszug|mietvertrag)/, '\u00AD')}</b><span>${unter}</span></button>`).join('');
  return `<section class="karte dok" id="dokKarte"><h2>${nur ? 'Unterlagen der Gesellschaft einlesen' : 'Unterlagen fotografieren und einlesen'}<span class="hinweis">die Angaben werden erkannt, das PDF liegt danach in der Akte</span></h2>
    <div class="dok-arten">${kacheln}</div>${dokUnten(a)}
    ${dokFuss()}</section>`;
}

// Einlesen direkt bei den Feldern, die sich daraus füllen (Reiter „Einkommen“). Liegt die Unterlage schon bei der Akte,
// wird sie von dort gelesen (dokVonSelbst); sonst erst ein Knopf, nach dem Antippen das Aufnahmefeld.
function dokHier(a, art) {
  const titel = dokArt(art)[1], da = dokInAkte(a, art);
  if (DOK.akte === a.id && DOK.art === art) return `<div class="dok-hier offen" id="dokKarte">${dokUnten(a)}${DOK.erg ? '' : dokFuss()}</div>`;
  if (da && !da.suchen) {
    return `<div class="dok-hier"><button type="button" class="knopf" data-act="dokAusAkte" data-art="${art}">${titel} aus der Akte einlesen</button>
      <button type="button" class="knopf leer" data-act="dokArt" data-art="${art}">Andere Datei wählen</button><span class="klein">In der Akte liegt „${esc(da.name)}“.</span></div>`;
  }
  return `<div class="dok-hier"><button type="button" class="knopf" data-act="dokArt" data-art="${art}">${titel} einlesen</button>
    <span class="klein">Foto, Scan oder PDF – die Felder werden daraus ausgefüllt.</span></div>`;
}

// Mietvertrag und Lohnnachweis: Was hochgeladen ist, wird gleich gelesen und in die leeren Felder eingetragen. Steht dort schon
// etwas anderes, wird nichts überschrieben, sondern wie bei den übrigen Unterlagen vorgeschlagen.
const DOK_DIREKT = {
  mietvertrag: { name: /miet/i, nicht: /gewerb|gesch(ä|ae)ft|pacht|r(ü|ue)ckst|neben|betriebskost|k(ü|ue)ndig|mahn/i, punkt: /mietvertrag/i, felder: ['kalt', 'neben', 'heizung', 'qm', 'zimmer'].map((k) => 'wohnen.' + k), alle: true },
  lohnnachweis: { name: /lohn|gehalt|verdienst|entgelt/i, nicht: /pf(ä|ae)nd|steuerbesch|krank/i, punkt: /gehalt|lohn/i, felder: ['firma', 'netto', 'brutto'].map((k) => 'einkommen.arbeit.' + k), alle: false },
};
// Welche Dateien der Akte sind der Mietvertrag / Lohnnachweis? -> { dateien, name, suchen } oder null. suchen: erst der Inhalt zeigt es.
function dokInAkte(a, art) {
  const w = DOK_DIREKT[art], u = ulVon(a), alle = u.dateien || [], neueste = (l) => l[l.length - 1];
  if (!w || !alle.length) return null;
  const buero = neueste(alle.filter((d) => d.art === art));
  if (buero) return { dateien: [buero.datei], name: buero.name, suchen: false };
  const hochgeladen = neueste(ulDokumente(a).filter((x) => x.art === art && !x.kaputt));          // über den Link unter genau diesem Punkt
  if (hochgeladen) return { dateien: hochgeladen.dateien.slice(0, DOK_MAX).map((d) => d.datei), name: hochgeladen.pdf ? hochgeladen.titel : `${dokArt(art)[1]} vom Mandanten`, suchen: false };
  const vomMandanten = alle.filter((d) => !d.buero && !(d.punkt >= 0) && !d.kaputt);
  const foto = (d) => !/\.pdf$/i.test(d.datei);
  const benannt = vomMandanten.filter((d) => w.name.test(d.name) && !w.nicht.test(d.name));
  if (benannt.length) {
    const letzte = neueste(benannt), seiten = w.alle && foto(letzte) ? benannt.filter((d) => foto(d) && d.token === letzte.token) : [letzte];
    return { dateien: seiten.map((d) => d.datei), name: letzte.name, suchen: false };
  }
  for (const anf of (u.anforderungen || []).slice().reverse()) {          // nach genau dieser Unterlage gefragt
    const dazu = vomMandanten.filter((d) => d.token === anf.token && !d.gruppe);
    if (!dazu.length || !(anf.punkte || []).some((p) => w.punkt.test(p))) continue;
    const pdf = dazu.filter((d) => !foto(d));
    if (anf.punkte.length === 1 && (pdf.length === 1 && dazu.length === 1 || (w.alle && !pdf.length))) return { dateien: dazu.map((d) => d.datei), name: neueste(dazu).name, suchen: false };
    return { dateien: dazu.slice(-DOK_MAX).map((d) => d.datei), name: 'Unterlagen vom Mandanten', suchen: true };
  }
  return null;
}
// gemerkt wird, was schon gelesen ist – 'leer', wenn nichts zu erkennen war und die KI aus war: dann lohnt mit KI ein neuer Versuch
const dokGelesen = (a, art, dateien, leer) => { a.gelesen = a.gelesen || {}; dateien.forEach((d) => { a.gelesen[art + ':' + d] = leer && !S.ki.lesenAktiv ? 'leer' : 1; }); };
const dokOffen = (a, art, d) => { const g = (a.gelesen || {})[art + ':' + d]; return !g || (g === 'leer' && art === 'mietvertrag' && S.ki.lesenAktiv); };
async function dokVonSelbst(a) {
  if (DOK.laeuft || (DOK.akte === a.id && DOK.art)) return;
  for (const art of Object.keys(DOK_DIREKT)) {
    if (istKapital(a) || DOK_DIREKT[art].felder.some((pfad) => String(hole(a, pfad) || '').trim())) continue;
    const da = dokInAkte(a, art);
    if (da && da.dateien.some((d) => dokOffen(a, art, d))) return dokLiesAusAkte(a, art, da, true);
  }
}
async function dokLiesAusAkte(a, art, da, vonSelbst) {
  if (DOK.laeuft) return;
  dokLeeren();
  Object.assign(DOK, { akte: a.id, art, laeuft: true, liest: da.name });
  const hier = () => (aktuelleAkte() || {}).id === a.id && ['einkommen', 'unterlagen'].includes(location.hash.split('/')[3]);
  if (hier()) zeichne();
  let erg = null, fehler = '';
  try {
    erg = await (await api('POST', '/api/dokument', { akte: a.id, art, verfahren: a.verfahren, ausAkte: da.dateien, suchen: da.suchen })).json();
  } catch (err) { fehler = err.message; }
  a = S.akten.find((x) => x.id === a.id) || a;          // waehrenddessen neu geladen (anderes Geraet): in den aktuellen Stand eintragen
  Object.assign(DOK, { laeuft: false, liest: '' });
  if (fehler || !(erg.ausAkte || []).length || (vonSelbst && da.suchen && !erg.felder.length)) {          // nichts gefunden: von selbst nicht noch einmal versuchen
    dokLeeren();
    if (!fehler) { dokGelesen(a, art, da.dateien); speichereAkte(a); }
    if (!vonSelbst) toast(fehler || 'In den Unterlagen wurde dazu nichts gefunden.', true);
  } else {
    dokGelesen(a, art, da.dateien, !erg.sicher);
    ulGelesen(a, da.suchen ? erg.ausAkte : da.dateien);
    if (!da.suchen) erg.name = da.name;
    dokErgebnis(a, erg);
    speichereAkte(a);
  }
  const f = document.activeElement;                      // niemandem die Eingabe unterbrechen
  if (hier() && f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) && app.contains(f)) f.addEventListener('blur', () => setTimeout(() => { if (hier()) zeichne(); }, 150), { once: true });
  else if (hier()) zeichne();
}
// Ergebnis übernehmen: Sind die Felder noch leer, gleich eintragen und den alten Stand für „Rückgängig“ merken
function dokErgebnis(a, erg) {
  const raeumeWeg = hole(a, 'betrieb.raeume') === 'keine';          // Räume laut Akte schon aufgegeben: ein alter Vertrag soll das nicht umstellen
  const gewaehlt = erg.felder.filter((f) => dokZiel(f) && f.vorwahl !== false && !dokStand(a, f).gleich && !(raeumeWeg && /^betrieb\.(raeume|miete|vermieter)/.test(dokZiel(f))));
  Object.assign(DOK, { seiten: [], erg, vorher: null, wahl: new Set(gewaehlt.map((f) => f.k)) });
  if (!DOK_DIREKT[erg.art] || !erg.sicher || !gewaehlt.length || gewaehlt.some((f) => !f.pfad || String(hole(a, f.pfad) || '').trim())) return false;
  DOK.vorher = gewaehlt.map((f) => ({ pfad: f.pfad, label: f.label.replace(/ monatlich$/, ''), alt: hole(a, f.pfad) || '', neu: f.wert }));
  gewaehlt.forEach((f) => setze(a, f.pfad, f.wert));
  DOK.wahl.clear();
  speichereAkte(a);
  toast(`Aus „${erg.name}“ eingetragen: ${gewaehlt.length === 1 ? 'eine Angabe' : gewaehlt.length + ' Angaben'}. Bitte kurz vergleichen.`);
  lohnNein(a, erg);
  return true;
}
// Nach dem Lohnnachweis: Gibt es sonst keine Einkünfte, werden die übrigen Einkunftsarten (Anlage 5 G) mit „Nein“ angekreuzt
function lohnNein(a, erg) {
  if (erg.art !== 'lohnnachweis' || a.einkommen.vollstaendig) return;
  setTimeout(() => {
    if (!confirm('Der Lohn ist eingetragen.\n\nGibt es daneben keine weiteren Einkünfte (Rente, Sozialleistungen, Unterhalt, Miete …)?\n\nOK: Die übrigen Einkunftsarten werden in den Formularen mit „Nein“ angekreuzt.\nAbbrechen: Es kommen noch Einkünfte dazu.')) return;
    a.einkommen.vollstaendig = true;
    speichereAkte(a);
    if (aktuelleAkte() === a) zeichne();
  }, 400);
}

async function dokSeitenDazu(dateien) {
  const a = aktuelleAkte(), liste = [...dateien];
  if (!a || DOK.akte !== a.id || !DOK.art || DOK.erg || !liste.length) return;
  if (DOK.laeuft) return toast('Die Unterlage wird gerade gelesen – bitte einen Moment warten.');
  const el = document.getElementById('dokText');
  if (el) el.textContent = liste.length === 1 ? 'Die Seite wird vorbereitet …' : `${liste.length} Seiten werden vorbereitet …`;
  const endungen = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
  try {
    for (let d of liste) {
      if (DOK.seiten.length >= DOK_MAX) { toast(`Mehr als ${DOK_MAX} Seiten je Unterlage sind nicht möglich.`, true); break; }
      d = await fotoVerkleinern(d);
      const endung = endungen[d.type] || (/\.(jpe?g|png|webp|pdf)$/i.exec(d.name || '') || [])[1];
      if (!endung) throw new Error('Bitte Fotos (JPG, PNG) oder PDF-Dateien verwenden.');
      if (d.size > 25e6) throw new Error('Die Datei ist größer als 25 MB');
      const daten = await new Promise((ok, nein) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(',')[1] || '');
        r.onerror = () => nein(new Error('Datei nicht lesbar'));
        r.readAsDataURL(d);
      });
      const pdf = endung.toLowerCase() === 'pdf';
      DOK.seiten.push({ name: 'Seite.' + endung.toLowerCase().replace('jpeg', 'jpg'), anzeige: `${d.name || 'Foto'} · ${ulGroesse(d.size)}`, daten, pdf, url: pdf ? '' : URL.createObjectURL(d) });
    }
  } catch (err) {
    toast(err.message, true);
  }
  if (aktuelleAkte() === a && document.getElementById('dokKarte')) {
    zeichne();
    const knopf = app.querySelector('[data-act="dokLesen"]');
    if (knopf) knopf.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    // Ein PDF ist vollständig: gleich lesen. Bei Fotos kann noch eine Seite folgen.
    if (knopf && !knopf.disabled && DOK_DIREKT[DOK.art] && DOK.seiten.length && DOK.seiten.every((x) => x.pdf)) await aktionen.dokLesen(knopf);
  }
}
Object.assign(aktionen, {
  dokArt(b) {
    const a = aktuelleAkte();
    if (!a || DOK.laeuft) return;
    if (DOK.akte === a.id && DOK.art === b.dataset.art && !DOK.erg) return;
    if (DOK.akte === a.id && DOK.seiten.length && !confirm('Die schon aufgenommenen Seiten verwerfen und eine andere Unterlage einlesen?')) return;
    dokLeeren();
    Object.assign(DOK, { akte: a.id, art: b.dataset.art });
    zeichne();
    const el = document.getElementById('dokSammeln');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  },
  dokWeg() { if (!DOK.laeuft) { dokLeeren(); zeichne(); } },
  dokZurueck() {
    const a = aktuelleAkte();
    if (!a || DOK.akte !== a.id || !DOK.vorher) return;
    // nur zurücknehmen, was seitdem nicht von Hand geändert wurde
    DOK.vorher.forEach((v) => { if (String(hole(a, v.pfad) || '') === String(v.neu)) setze(a, v.pfad, v.alt); });
    dokLeeren();
    K.speichern(); zeichne();
    toast('Die eingetragenen Angaben sind wieder entfernt.');
  },
  dokAusAkte(b) {
    const a = aktuelleAkte(), da = a && dokInAkte(a, b.dataset.art);
    if (da) return dokLiesAusAkte(a, b.dataset.art, da, false);
  },

  dokSeiteWeg(b) {
    const [s] = DOK.seiten.splice(Number(b.dataset.i), 1);
    if (s && s.url) URL.revokeObjectURL(s.url);
    zeichne();
  },
  dokSeiteHoch(b) {
    const i = Number(b.dataset.i);
    if (i > 0 && DOK.seiten[i]) { [DOK.seiten[i - 1], DOK.seiten[i]] = [DOK.seiten[i], DOK.seiten[i - 1]]; zeichne(); }
  },
  async dokLesen(b) {
    let a = aktuelleAkte();
    const n = DOK.seiten.length;
    if (!a || DOK.akte !== a.id || !n || DOK.laeuft) return;
    DOK.laeuft = true;
    b.disabled = true;
    b.textContent = n === 1 ? 'Die Seite wird gelesen …' : `${n} Seiten werden gelesen …`;
    let erg = null, direkt = false;
    try {
      erg = await (await api('POST', '/api/dokument', { akte: a.id, art: DOK.art, verfahren: a.verfahren, dateien: DOK.seiten.map((s) => ({ name: s.name, daten: s.daten })) })).json();
      a = S.akten.find((x) => x.id === a.id) || a;          // waehrenddessen neu geladen: in den aktuellen Stand eintragen
      DOK.seiten.forEach((s) => s.url && URL.revokeObjectURL(s.url));
      dokGelesen(a, erg.art, [erg.datei], !erg.sicher);
      direkt = dokErgebnis(a, erg);
      speichereAkte(a);
      await ulHolen(true);
    } catch (err) {
      toast(err.message, true);
    } finally { DOK.laeuft = false; }
    if ((aktuelleAkte() || {}).id === a.id && document.getElementById('dokKarte')) zeichne();
    if (erg) {
      if (!direkt) toast(erg.felder.length ? `${erg.titel} abgelegt, ${erg.felder.length} Angaben erkannt – bitte prüfen und übernehmen.` : `${erg.titel} abgelegt. Angaben wurden nicht erkannt.`);
      const el = document.getElementById('dokErgebnis');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  },
  dokNimm() {
    const a = aktuelleAkte(), erg = DOK.erg;
    if (!a || !erg || DOK.akte !== a.id) return;
    const gewaehlt = erg.felder.filter((f) => DOK.wahl.has(f.k) && dokZiel(f));
    if (!gewaehlt.length) return toast('Es ist keine Angabe angehakt.', true);
    const gerichtVorher = gerichtFuer(a);
    gewaehlt.forEach((f) => {
      if (f.teile && f.teile.length) return f.teile.forEach(([pfad, wert]) => setze(a, pfad, wert));
      if (!f.liste) return setze(a, f.pfad, f.typ === 'ja' ? true : f.wert);
      const l = hole(a, f.liste);
      if (!Array.isArray(l)) return;
      const alt = l.find((e) => dokSelbes(e, f.eintrag));          // schon da (z. B. neuer Kontoauszug zum selben Konto): aktualisieren statt doppelt eintragen
      if (alt) Object.keys(f.eintrag).forEach((k) => { if (f.eintrag[k] !== '') alt[k] = f.eintrag[k]; });
      else l.push({ ...f.eintrag });
    });
    dokLeeren();
    K.speichern(); zeichne();
    // Neue Geschäfts- oder Wohnanschrift: das zuständige Gericht samt Anschrift gleich mit ermitteln
    const gerichtNeu = gerichtFuer(a) && gerichtFuer(a) !== gerichtVorher;
    if (gerichtNeu) gerichtSuchen(a);
    toast(`${gewaehlt.length === 1 ? 'Eine Angabe' : gewaehlt.length + ' Angaben'} aus „${erg.titel}“ in die Akte übernommen.${gerichtNeu ? ' Das zuständige Amtsgericht wird aus der Anschrift ermittelt.' : ''}`);
    lohnNein(a, erg);
  },
  async dokBeispiel(b) {
    const art = DOK.art;
    b.disabled = true;
    try {
      const muster = dokMuster(aktuelleAkte(), art);
      const blob = await (await api('GET', '/api/vorfuehrung/dokument/' + muster)).blob();
      await dokSeitenDazu([new File([blob], S.status.dokumente[muster], { type: 'application/pdf' })]);
      const knopf = app.querySelector('[data-act="dokLesen"]');
      if (knopf && DOK.seiten.length && !DOK.laeuft) await aktionen.dokLesen(knopf);
    } catch (err) { toast(err.message, true); b.disabled = false; }
  },
});
app.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.dok) { if (t.checked) DOK.wahl.add(t.dataset.dok); else DOK.wahl.delete(t.dataset.dok); return; }
  if (t.id === 'dokDatei' || t.id === 'dokKamera') { const dateien = [...t.files]; t.value = ''; dokSeitenDazu(dateien); }
});
app.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const ziel = { abwurfDok: 'dokDatei', abwurfDokKamera: 'dokKamera' }[e.target.id];
  if (ziel) { e.preventDefault(); document.getElementById(ziel).click(); }
});

// ---------------------------------------------------------------- Schritt für Schritt: Knöpfe
Object.assign(aktionen, {
  keineAngabe(b, e) {
    e.preventDefault();
    const leer = aktuelleAkte().schritte.leer, p = b.dataset.pfad;
    if (leer[p]) delete leer[p]; else leer[p] = b.textContent.includes('später') ? 'spaeter' : 1;
    K.speichern(); schrittFrisch();
  },
  restLeer() {
    const a = aktuelleAkte(), alle = schritteVon(a), s = alle[schrittHier(alle)], pfade = s.teile.filter(schrittKannLeer).map((f) => f.pfad);
    pfade.forEach((p) => { a.schritte.leer[p] = 1; });
    SCHRITT.rest = { key: s.key, pfade };
    K.speichern(); schrittFrisch();
  },
  restZurueck() {
    const a = aktuelleAkte();
    ((SCHRITT.rest || {}).pfade || []).forEach((p) => { delete a.schritte.leer[p]; });
    SCHRITT.rest = null;
    K.speichern(); schrittFrisch();
  },
  schrittWeiter() {
    const a = aktuelleAkte(), alle = schritteVon(a), i = schrittHier(alle), s = alle[i];
    if (!s) return;
    if (s.offen.length) {          // bleibt gesperrt: zeigen, was fehlt
      SCHRITT.rot = s.key;
      document.getElementById('schrittInhalt').classList.add('sch-rot');
      document.getElementById('schrittFuss').classList.add('sch-halt');
      return schrittHin(s.offen[0]);
    }
    const ziel = alle.bis < i ? alle[alle.bis] : alle[i + 1];
    SCHRITT.fokus = true;
    location.hash = ziel ? schrittPfad(a, ziel) : `#/akte/${a.id}/formulare`;
    if (alle.bis < i) toast(`Im Schritt „${ziel.name}“ fehlt noch etwas.`);
    else if (!ziel) toast('Alle Schritte sind fertig. Hier sind die Formulare.');
  },
  schrittHin(b) {
    const alle = schritteVon(aktuelleAkte()), s = alle[schrittHier(alle)];
    if (s && s.offen[+b.dataset.n]) schrittHin(s.offen[+b.dataset.n]);
  },
  // Kopf und Navigation: gesperrte Schritte öffnen sich nicht, alle anderen führt der Link selbst hin
  schrittZu(b, e) {
    const a = aktuelleAkte();
    if (!gefuehrt(a)) return;
    const alle = schritteVon(a), [, , , tab, slug] = b.getAttribute('href').split('/'), n = slug ? alle.findIndex((s) => s.tab === tab && s.slug === slug) : -1;
    if (n >= 0 ? n <= alle.bis : tabMarke(alle, tab) !== 'zu') return;
    e.preventDefault();
    schrittSperre(a, alle);
  },
  schritteAn() {
    const a = aktuelleAkte();
    ergaenze(a, { schritte: { an: false, leer: {} } });
    a.schritte.an = true;
    K.speichern();
    const alle = schritteVon(a), ziel = `#/akte/${a.id}/${alle[alle.bis] ? 'weiter' : location.hash.split('/')[3] || 'person'}`;
    if (location.hash === ziel) zeichne(); else location.hash = ziel;
  },
  schritteAus() {
    const a = aktuelleAkte(), ziel = `#/akte/${a.id}/${location.hash.split('/')[3] || 'person'}`;
    a.schritte.an = false;
    K.speichern();
    if (location.hash === ziel) zeichne(); else location.hash = ziel;
  },
});

// ---------------------------------------------------------------- Ereignisse und Start
app.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.f !== undefined) return formularEingabe(t);
  if (t.dataset.vt !== undefined) {          // eines der vier Felder des Vertreters
    const g = hole(K.wurzel, t.dataset.vt);
    if (!g) return;
    vSetze(g, Object.assign({}, vTeile(g), { [t.dataset.teil]: t.value }));
    const pm = /^eingang\.(\d+)\.vorschlag$/.exec(t.dataset.vt);
    if (pm) {
      const e = K.wurzel.eingang[+pm[1]];
      e.unsicher = (e.unsicher || []).filter((k) => k !== 'vertreter');
      app.querySelectorAll('label[data-st="vertreter"]').forEach((l) => l.classList.remove('unsicher'));
    }
    K.speichern();
    ausgaben();
    return;
  }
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
  if (t.id === 'seitenwahl') { location.hash = location.hash.replace(/\/\d+$/, '') + '/' + t.value; return; }
  if (t.id === 'schreiben' || t.id === 'kamera') { const dateien = [...t.files]; t.value = ''; leseEin(dateien); return; }
  if (t.id === 'kiRecherche' || t.id === 'kiLesen') return kiSchalter(t);
  if (t.dataset.p === undefined) return;
  // Postleitzahl und Ort: „Ort 12345“ wird gedreht; steht beides in einem der zwei Felder, wird es aufgeteilt
  const pfad = t.dataset.p, kombi = /(^|\.)(plzOrt|gerichtPlzOrt)$/.test(pfad);
  if (kombi) {
    const s = Z.plzOrtText(t.value);
    if (s !== t.value) { t.value = s; setze(K.wurzel, t.dataset.p, s); K.speichern(); ausgaben(); }
  }
  const po = /^(.+)\.(plz|ort)$/.exec(t.dataset.p), teil = po && hole(K.wurzel, po[1]);
  if (teil && typeof teil === 'object' && 'plz' in teil) {
    const [p, o] = Z.plzUndOrt(t.value), rest = String((po[2] === 'plz' ? teil.ort : teil.plz) || '').trim().toLowerCase();
    if (p && o && (!rest || rest === (po[2] === 'plz' ? o : p).toLowerCase())) {
      Object.assign(teil, { plz: p, ort: o });
      app.querySelectorAll(`[data-p="${po[1]}.plz"], [data-p="${po[1]}.ort"]`).forEach((el) => { el.value = teil[el.dataset.p.split('.').pop()]; });
      K.speichern(); ausgaben();
    }
  }
  const nur = nurPlz(t.value), k = K;
  if (nur && (kombi || (teil && 'plz' in teil && po[2] === 'plz' && !String(teil.ort || '').trim()))) ortHolen(nur).then((o) => {
    const ziel = kombi ? pfad : po[1] + '.ort';
    if (!o || nurPlz(hole(k.wurzel, pfad)) !== nur || (!kombi && String(hole(k.wurzel, ziel) || '').trim())) return;          // inzwischen von Hand geändert
    setze(k.wurzel, ziel, kombi ? nur + ' ' + o : o);
    k.speichern();
    if (K && K.wurzel === k.wurzel) { app.querySelectorAll(`[data-p="${ziel}"]`).forEach((el) => { el.value = hole(k.wurzel, ziel); }); ausgaben(); }
    if (/^(person|firma)\.plz$/.test(pfad) && k.wurzel.gericht) gerichtSuchen(k.wurzel);
  });
  if (['person.plz', 'person.ort', 'firma.plz', 'firma.ort', 'verfahren'].includes(t.dataset.p) && K.wurzel && K.wurzel.gericht) gerichtSuchen(K.wurzel);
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
  // Antwort auf den Plan: der Tag gehört in die Bescheinigung über das Scheitern (Anlage 2)
  const antw = /^glaeubiger\.(\d+)\.planAntwort$/.exec(t.dataset.p);
  if (antw) { const g = K.wurzel.glaeubiger[+antw[1]]; if (!t.value) g.planAntwortAm = ''; else if (!g.planAntwortAm) g.planAntwortAm = heute(); K.speichern(); }
  if (!t.dataset.neu) return;
  const feldNeu = document.activeElement === t && gefuehrt(K.wurzel) && window.matchMedia('(hover: hover)').matches ? `[data-p="${pfad}"]` : '';
  zeichne();
  const el = feldNeu && app.querySelector(feldNeu);          // in der Führung geht es mit der Tabulatortaste beim selben Feld weiter
  if (el) el.focus({ preventScroll: true });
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
  if (d.id === 'korbKarte') korbAuf = d.open;          // bleibt beim Neuzeichnen offen, z. B. nach dem Wiederherstellen einer Akte
  const ul = { ulKarte: 'auf', ulPunkte: 'punkteAuf', ulNeuer: 'neuAuf', ulFrueher: 'altAuf', uploadKarte: 'einstAuf' }[d.id];
  if (ul) UL[ul] = d.open;
}, true);

function zeichne() {
  WERTE.clear(); SCHRITTE.clear();
  const y = window.scrollY;
  const t = location.hash.replace(/^#\/?/, '').split('/');
  if (t[0] === 'akte') {
    const a = S.akten.find((x) => x.id === t[1]);
    if (!a) { location.hash = '#/'; return; }
    if (t[2] === 'formular') ansichtFormular(a, t[3], parseInt(t[4], 10));
    else ansichtAkte(a, TABS.some(([k]) => k === t[2]) ? t[2] : 'person', t[2] === 'weiter' ? 'weiter' : t[3]);
  } else if (t[0] === 'einstellungen') ansichtEinstellungen();
  else ansichtUebersicht();
  window.scrollTo(0, zeichne.letzter === location.hash ? y : 0);
  zeichne.letzter = location.hash;
}
window.addEventListener('hashchange', () => { offeneGl.clear(); korbAuf = UL.einstAuf = false; UL.frisch.clear(); zeichne(); });

(async function start() {
  try {
    const [akten, einst, formulare, kiStand] = await Promise.all(['/api/akten', '/api/einstellungen', '/api/formulare', '/api/ki'].map((u) => api('GET', u).then((r) => r.json())));
    S.einst = einstRichten(einst); S.formulare = formulare; S.ki = kiStand;
    const post = postLaden(), eingang = eingangLaden();
    S.status = await api('GET', '/api/status').then((r) => r.json()).catch(() => ({}));
    S.akten = akten.map((a) => ladeAkte(a));
    await einstOrte();
    if (S.status.vorfuehrung && !S.akten.length) await vorfuehrFuellen();
    await ulHolen(true);
    await korbHolen();
    zeichne();
    // erst jetzt nachzeichnen: Vorher sind die Akten noch nicht da, und die Seite spränge zur Übersicht
    post.then(() => { if (/einstellungen|anschreiben|plan|mandant/.test(location.hash)) zeichne(); });
    eingang.then(() => { if (/einstellungen|anschreiben/.test(location.hash)) zeichne(); });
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
    app.innerHTML = `<main class="inhalt"><div class="karte"><h2>Der Server antwortet nicht</h2><p>Bitte das Programm über <b>Insolvenzakten starten.bat</b> starten und diese Seite neu laden. (${esc(e.message)})</p></div></main>`;
  }
})();
