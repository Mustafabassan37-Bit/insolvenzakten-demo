'use strict';
/* Portal, zweiter Teil (nach app.js geladen): Datensicherung. Die Akten liegen im Speicher dieses Browsers -
   mit der Sicherung lassen sie sich als Datei aufbewahren, auf ein anderes Geraet holen oder ins installierte Programm uebernehmen. */

function portalKarte() {
  return `<section class="karte" id="portalKarte"><h2>Datensicherung<span class="hinweis">Akten, Schreiben und Unterlagen als eine Datei</span></h2>
    <p style="margin:0 0 12px;color:var(--leise)">Ihre Akten liegen im Speicher dieses Browsers auf diesem Gerät. Wer die Browserdaten löscht, löscht auch die Akten –
      laden Sie deshalb regelmäßig eine Sicherung herunter. Mit der Sicherung holen Sie die Akten auch auf ein anderes Gerät oder in einen anderen Browser.
      Im installierten Programm kommt der Inhalt der Sicherung in den Ordner <b>daten</b>.</p>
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
