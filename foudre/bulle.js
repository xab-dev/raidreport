// Foudre 0.4 (2026-12-04), venue de RaidReport : un attribut `data-bulle` sur un cliquable, ce script chargé en `defer`.
// Les bulles au survol : quelques mots sur ce que fait un cliquable (`data-bulle` ; `data-bulle-oui` quand un interrupteur est allumé).
// Au-dessus de la case : le curseur pend sous sa pointe, il ne la couvre jamais. Faute de place en haut, dessous, et sous le curseur.
(function () {
  'use strict';
  const ECART = 8; // entre la case et la bulle, et au bord de la fenêtre
  const CURSEUR = 32; // ce que le curseur de Windows occupe sous sa pointe, en px CSS, à toute échelle d'affichage
  const DELAI = 250; // un survol de passage ne fait rien clignoter

  const bulle = document.createElement('div');
  bulle.className = 'bulle';
  bulle.id = 'bulle';
  bulle.setAttribute('role', 'tooltip');
  bulle.hidden = true;
  document.body.append(bulle);

  let survol = null, cible = null, minuterie = 0, pointeurY = null;
  const texte = (c) => (c.getAttribute('aria-checked') === 'true' && c.dataset.bulleOui) || c.dataset.bulle;

  function poser() {
    const r = cible.getBoundingClientRect();
    const l = bulle.offsetWidth, h = bulle.offsetHeight;
    const x = Math.min(Math.max(ECART, r.left + r.width / 2 - l / 2), innerWidth - l - ECART);
    const y = r.top - ECART - h >= ECART ? r.top - ECART - h : Math.max(r.bottom + ECART, (pointeurY ?? -Infinity) + CURSEUR);
    bulle.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  }

  function montrer(c) {
    cible = c;
    bulle.textContent = texte(c);
    bulle.hidden = false;
    poser();
    c.setAttribute('aria-describedby', bulle.id);
  }

  function cacher() {
    clearTimeout(minuterie);
    cible?.removeAttribute('aria-describedby');
    cible = null;
    bulle.hidden = true;
  }

  // Au doigt, pas de survol : la bulle ne viendrait qu'après le geste.
  document.addEventListener('pointerover', (e) => {
    const c = e.pointerType === 'touch' ? null : e.target.closest('[data-bulle]');
    if (c === survol) return;
    survol = c;
    cacher();
    if (c) minuterie = setTimeout(() => montrer(c), DELAI);
  });
  document.addEventListener('pointerout', (e) => { if (!e.relatedTarget) { survol = null; cacher(); } });
  document.addEventListener('pointermove', (e) => { pointeurY = e.clientY; if (cible) poser(); }, { passive: true });
  // Le geste fait, la bulle s'efface jusqu'au prochain survol ; un interrupteur garde la sienne, qui dit l'autre position.
  document.addEventListener('pointerdown', () => { if (survol?.getAttribute('role') !== 'switch') cacher(); });
  document.addEventListener('click', () => { if (cible) { bulle.textContent = texte(cible); poser(); } });
  document.addEventListener('focusin', (e) => {
    const c = e.target.closest?.('[data-bulle]');
    if (!c?.matches(':focus-visible')) return;
    pointeurY = null;
    cacher();
    montrer(c);
  });
  document.addEventListener('focusout', () => { if (cible && !cible.matches(':hover')) cacher(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cacher(); });
  addEventListener('scroll', cacher, { passive: true, capture: true });
})();
