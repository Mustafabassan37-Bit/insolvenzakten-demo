'use strict';
/* Online-Demo, zweiter Teil (nach app.js geladen): Funktionen, die Dateien auf dem Rechner erzeugen, und die Navigation. */

(() => {
  const nurProgramm = (was) => () => toast('Online-Demo: ' + was + ' Das ausgefüllte Formular sehen Sie hier unter „Ansehen und ergänzen“.');
  aktionen.pdf = nurProgramm('Im Programm wird an dieser Stelle der amtliche Vordruck als fertig ausgefülltes PDF erzeugt.');
  aktionen.glListe = nurProgramm('Im Programm entsteht hier das Gläubiger- und Forderungsverzeichnis als PDF.');
  aktionen.alle = nurProgramm('Im Programm werden hier alle Formulare der Akte als PDF erzeugt und im Aktenordner abgelegt.');

  aktionen.handy = () => toast('Online-Demo: Im installierten Programm erscheint hier ein QR-Code. Das Handy scannt ihn, fotografiert die Schreiben, und sie landen direkt in dieser Akte.');

  document.addEventListener('click', (e) => {
    const l = e.target.closest ? e.target.closest('a[href]') : null;
    if (!l) return;
    const h = l.getAttribute('href') || '';
    if (h.startsWith('#/')) {
      e.preventDefault();
      DEMO.hash = h;
    } else if (h.includes('belege/')) {
      e.preventDefault();
      toast('Online-Demo: Im Programm öffnet sich hier das Originalschreiben.');
    } else if (h.includes('unterlagen/demo-')) {
      e.preventDefault();
      toast('Online-Demo: Die Datei wurde nicht übertragen, nur ihr Name. Im Programm öffnet sich hier die hochgeladene Unterlage.');
    }
  });
})();
