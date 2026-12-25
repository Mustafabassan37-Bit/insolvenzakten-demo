'use strict';
/* Portal, zweiter Teil (nach app.js geladen): Online-Ablage und Datensicherung in den Einstellungen,
   Uebernahme von Aenderungen, die ein anderes Geraet gemacht hat. */

function portalKarte() {
  const online = PORTAL.online ? `<section class="karte" id="ablageKarte"><h2>Online-Ablage<span class="hinweis">Ihre Akten auf jedem Gerät</span></h2>
    <p style="margin:0 0 12px;color:var(--leise)">Akten, Schreiben und Unterlagen werden auf diesem Gerät gespeichert und zusätzlich <b>verschlüsselt</b> in der Online-Ablage.
      Dort sind sie auf jedem Gerät da, auf dem Sie sich mit Ihrem Passwort anmelden – ein Rechner im Büro muss dafür nicht laufen.
      Verschlüsselt wird hier im Browser mit einem Schlüssel aus Ihrem Passwort; in der Ablage liegen nur unlesbare Daten. Unten links sehen Sie, ob alles übertragen ist.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <button type="button" class="knopf" data-act="portalAbmelden">Auf diesem Gerät abmelden</button>
    </div></section>` : '';
  return online + `<section class="karte" id="portalKarte"><h2>Datensicherung<span class="hinweis">Akten, Schreiben und Unterlagen als eine Datei</span></h2>
    <p style="margin:0 0 12px;color:var(--leise)">Mit der Sicherung bewahren Sie alle Akten zusätzlich als Datei auf oder übernehmen sie ins installierte Programm:
      Dort kommt der Inhalt der Sicherung in den Ordner <b>daten</b>.${PORTAL.online ? '' : ' Ihre Akten liegen im Speicher dieses Browsers auf diesem Gerät. Wer die Browserdaten löscht, löscht auch die Akten – laden Sie deshalb regelmäßig eine Sicherung herunter.'}</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <button type="button" class="knopf haupt" data-act="portalSichern">Sicherung herunterladen</button>
      <label class="knopf" tabindex="0" id="portalHolen">Sicherung einspielen<input type="file" id="portalDatei" accept=".zip,application/zip" hidden></label>
    </div></section>`;
}

(() => {
  const zwei = (n) => String(n).padStart(2, '0');

  aktionen.portalSichern = async (b) => {
    b.disabled = true;
    try {
      if (typeof jetztSpeichern === 'function') await jetztSpeichern();
      const d = new Date();
      herunterladen(await PORTAL.sichern(), `Insolvenzakten-Sicherung-${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}.zip`);
      toast('Sicherung heruntergeladen. Bewahren Sie die Datei an einem sicheren Ort auf – sie enthält alle Akten.');
    } catch (f) { toast('Die Sicherung ist fehlgeschlagen: ' + f.message, true); }
    b.disabled = false;
  };

  aktionen.portalAbmelden = async () => {
    if (typeof jetztSpeichern === 'function') await jetztSpeichern();
    if (!window.confirm('Auf diesem Gerät abmelden?\n\nIhre Akten bleiben in der Online-Ablage. Beim nächsten Öffnen wird wieder das Passwort verlangt.')) return;
    PORTAL.abmelden();
  };

  // Ein anderes Geraet hat Akten geaendert: neu laden, sobald hier gerade nichts getippt oder gespeichert wird
  let wartet = false;
  async function uebernehmen() {
    const feld = document.activeElement;
    if (ungespeichert || (feld && /^(INPUT|TEXTAREA|SELECT)$/.test(feld.tagName))) { setTimeout(uebernehmen, 3000); return; }
    wartet = false;
    try {
      const [akten, einst] = await Promise.all(['/api/akten', '/api/einstellungen'].map((u) => api('GET', u).then((r) => r.json())));
      S.einst = einst;
      S.akten = akten.map((a) => ergaenze(Object.assign({ verfahren: 'regel' }, a), neueAkte()));
      if (typeof ulHolen === 'function') await ulHolen(true);
      if (typeof korbHolen === 'function') await korbHolen();
      zeichne();
      toast('Änderungen von einem anderen Gerät übernommen.');
    } catch (_) { /* beim naechsten Abgleich noch einmal */ }
  }
  PORTAL.beiGeholt(() => { if (!wartet) { wartet = true; PORTAL.bereit.then(() => setTimeout(uebernehmen, 400)); } });

  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'portalHolen') { e.preventDefault(); e.target.querySelector('input').click(); }
  });
  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'portalDatei' || !e.target.files.length) return;
    const datei = e.target.files[0];
    e.target.value = '';
    if (!window.confirm('Sicherung „' + datei.name + '“ einspielen?\n\nAkten aus der Sicherung kommen zu den vorhandenen dazu. Gibt es eine Akte schon, wird sie durch den Stand aus der Sicherung ersetzt.')) return;
    try {
      const zahl = await PORTAL.einspielen(datei);
      toast(zahl === 1 ? 'Eine Akte eingespielt. Die Seite wird neu geladen …' : zahl + ' Akten eingespielt. Die Seite wird neu geladen …');
      setTimeout(() => location.reload(), 1200);
    } catch (f) { toast('Einspielen fehlgeschlagen: ' + f.message, true); }
  });
})();
