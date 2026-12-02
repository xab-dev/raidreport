// Le mouvement, dans Foudre depuis la 0.3 (Xav, 2026-12-01 : « reco »). Sans librairie ; chaque fonction dit de quel projet elle vient.
// Un mouvement répond à un geste, ou s'arrête seul en moins de 5 s. « Moins de mouvement » : l'état final, d'un coup.
(function () {
  'use strict';
  const DUREES = { ouvrir: 240, replier: 180, glisser: 200 }; // celles de XCBase, en ms
  const COURBE = 'cubic-bezier(.22, 1, .36, 1)';
  const sans = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Le tiret qui glisse (portfolio). La transition n'est posée qu'après la première mesure : il apparaît à sa place.
  // Seul `transform` bouge, la page n'est pas remise en forme.
  function tiret(barre) {
    const t = document.createElement('span');
    t.className = 'tiret';
    t.setAttribute('aria-hidden', 'true');
    barre.append(t);
    barre.classList.add('a-tiret');
    const poser = () => {
      const o = barre.querySelector('.onglet[aria-selected="true"]');
      if (!o || !o.offsetWidth) return;
      t.style.transform = `translateX(${o.offsetLeft}px) scaleX(${o.offsetWidth})`;
      requestAnimationFrame(() => t.classList.add('pret'));
    };
    barre.addEventListener('click', (e) => {
      const o = e.target.closest('.onglet');
      if (!o) return;
      for (const x of barre.querySelectorAll('.onglet')) x.setAttribute('aria-selected', x === o);
      poser();
    });
    new ResizeObserver(poser).observe(barre);
    poser();
  }

  // Déplier (XCBase, en plus court). Un second clic à mi-chemin repart de la hauteur du moment.
  const enRoute = new WeakMap();
  function deplier(boite, corps, ouvrir) {
    const actuelle = boite.getBoundingClientRect().height;
    enRoute.get(boite)?.cancel();
    corps.hidden = false;
    boite.classList.remove('en-mouvement');
    const ouverte = boite.getBoundingClientRect().height;
    corps.hidden = true;
    const fermee = boite.getBoundingClientRect().height;
    corps.hidden = false;
    const but = ouvrir ? ouverte : fermee;
    const part = Math.min(1, Math.abs(but - actuelle) / Math.max(1, ouverte - fermee));
    if (sans() || part === 0) { corps.hidden = !ouvrir; enRoute.delete(boite); return; }
    boite.classList.add('en-mouvement');
    const a = boite.animate([{ height: `${actuelle}px` }, { height: `${but}px` }], { duration: part * (ouvrir ? DUREES.ouvrir : DUREES.replier), easing: COURBE });
    enRoute.set(boite, a);
    a.addEventListener('finish', () => {
      if (enRoute.get(boite) !== a) return; // un geste plus récent finira
      enRoute.delete(boite);
      boite.classList.remove('en-mouvement');
      corps.hidden = !ouvrir;
    });
  }

  // Glisser à sa nouvelle place (XCBase, l'agencement) : on mesure, on change, chacun part d'où il était.
  function glisser(elements, changer) {
    const avant = new Map([...elements].map((e) => [e, e.getBoundingClientRect()]));
    changer();
    if (sans()) return;
    for (const [e, b] of avant) {
      const n = e.getBoundingClientRect(), dx = b.left - n.left, dy = b.top - n.top;
      if (Math.abs(dx) < .5 && Math.abs(dy) < .5) continue;
      e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: DUREES.glisser, easing: COURBE });
    }
  }

  // L'inclinaison au pointeur (portfolio ; Xav : « j'aimais bien l'inclinaison 3D »). 6° au plus ; ni tactile ni « moins de mouvement ».
  function incliner(e, max = 6) {
    e.classList.add('incline');
    e.addEventListener('pointermove', (ev) => {
      if (sans() || ev.pointerType === 'touch') return;
      const r = e.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width - .5, y = (ev.clientY - r.top) / r.height - .5;
      e.style.transform = `perspective(800px) rotateX(${(-y * 2 * max).toFixed(2)}deg) rotateY(${(x * 2 * max).toFixed(2)}deg)`;
    });
    e.addEventListener('pointerleave', () => { e.style.transform = ''; });
  }

  // Le texte qui s'écrit (portfolio) : compté sur le temps écoulé, pas sur les images. Le texte entier est lu
  // d'un coup par un lecteur d'écran (`aria-label`).
  const ecritures = new WeakMap();
  function ecrire(e, texte, parSigne = 18) {
    cancelAnimationFrame(ecritures.get(e));
    e.setAttribute('role', 'text');
    e.setAttribute('aria-label', texte);
    if (sans()) { e.textContent = texte; return; }
    const debut = performance.now();
    const image = (t) => {
      const n = Math.max(0, Math.min(texte.length, Math.floor((t - debut) / parSigne)));
      e.textContent = texte.slice(0, n);
      if (n < texte.length) ecritures.set(e, requestAnimationFrame(image));
    };
    ecritures.set(e, requestAnimationFrame(image));
  }

  // L'accueil qui s'écarte (portfolio, spec 25 ; l'idée est de Xav). Version courte : `zone` défile, chaque bloc
  // part de son côté (`data-cote="g"` ou `"d"`), ceux du bas d'abord, et revient en remontant.
  function ecarter(zone, blocs, course) {
    let image = 0;
    const poser = () => {
      image = 0;
      const tries = [...blocs].reverse(); // le dernier est le plus bas
      tries.forEach((b, i) => {
        const p = sans() ? 0 : Math.min(1, Math.max(0, (zone.scrollTop - i * course * .35) / course));
        b.style.translate = p ? `${(b.dataset.cote === 'g' ? -1 : 1) * (zone.clientWidth + 48) * p * p}px 0` : '';
      });
    };
    zone.addEventListener('scroll', () => { image ||= requestAnimationFrame(poser); }, { passive: true });
  }

  window.Foudre = { DUREES, sans, tiret, deplier, glisser, incliner, ecrire, ecarter };
})();
