// La page du Leak Finder : la recherche d'un joueur, son analyse.
// En local, calculée sur la base (base/base.json) ; en ligne, relue dans les résultats publiés (resultats.js).
import { $, h } from '../vue/dom.js';
import { analyse, resumeBase, trouver } from './analyse.js';
import { relire, trouverJoueur, VERSION_RESULTATS } from './resultats.js';
import { carteCategorie, chantier, depliant, echantillon, entete, force, pluriel, resume } from './vue.js';

const TOP = 3; // « Where to start » : trois chantiers, comme les logiciels de poker
// ?online : en local, la page telle qu'elle sera en ligne (après npm run leak).
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname) && !new URLSearchParams(location.search).has('online');

let source = null; // { trouver(texte), analyser(qui, cle), resume }

function etat(texte, genre = 'info') {
  $('etat').hidden = !texte;
  $('etat').className = `etat ${genre}`;
  $('etat').textContent = texte ?? '';
}

function montrer(qui, cle = null) {
  const a = source.analyser(qui, cle);
  const fuites = a.fuites;
  // Le commandant ne se compare pas aux joueurs : sa soirée se lit dans la note du report de raid.
  if (a.cible.role === 'commandant') {
    return $('analyse').replaceChildren(entete(a, (p) => montrer(qui, p)),
      h('p', { class: 'carte doux' }, 'Commander: you lead the squad, you’re not compared to it. Your nights are rated by the tag rating of the raid report.'));
  }
  $('analyse').replaceChildren(...[
    entete(a, (p) => montrer(qui, p)),
    echantillon(a.echantillon),
    resume(a),
    h('div', { class: 'titre-ligne' }, h('h2', { class: 'titre-section' }, 'Where to start'),
      h('span', { class: 'petit doux' }, fuites.length > TOP ? `Your top ${TOP} · ${pluriel(fuites.length, 'leak')} found` : fuites.length ? `${pluriel(fuites.length, 'leak')} found` : 'No leak found')),
    fuites.length ? h('div', { class: 'chantiers' }, fuites.slice(0, TOP).map((e, i) => chantier(e, i + 1, i === 0)))
      : h('p', { class: 'doux' }, 'Nothing stands out against players in your role. Look at the categories below for the details.'),
    h('h2', { class: 'titre-section' }, 'Go further'),
    depliant('All leaks', fuites.length, 'alerte', h('div', { class: 'chantiers' }, fuites.map((e) => chantier(e))), 'costliest first'),
    depliant('What you do well', a.forces.length, 'ok', h('ul', { class: 'liste forces' }, a.forces.map(force))),
    h('div', { class: 'titre-ligne' }, h('h2', { class: 'titre-section' }, 'Explore by category'),
      h('span', { class: 'petit doux' }, `${a.categories.reduce((n, c) => n + c.evals.length, 0)} stats for a ${a.role.titre.toLowerCase()}`)),
    h('div', { class: 'grille paire' }, a.categories.map(carteCategorie)),
  ].filter(Boolean));
}

function chercher(texte) {
  const qui = source.trouver(texte);
  const url = new URL(location.href);
  url.searchParams.set('player', texte.trim());
  history.replaceState(null, '', url);
  if (!qui) {
    $('analyse').replaceChildren();
    return etat(`No “${texte.trim()}” in the Leak Finder yet. Type a character or account name exactly as in game; if you just played, your logs may not be in yet.`, 'attention');
  }
  etat(null);
  montrer(qui);
}

$('cherche').addEventListener('submit', (e) => {
  e.preventDefault();
  if (source && $('recherche').value.trim()) chercher($('recherche').value);
});

$('theme').addEventListener('click', () => {
  const clair = document.documentElement.dataset.theme !== 'clair';
  document.documentElement.dataset.theme = clair ? 'clair' : '';
  $('theme').setAttribute('aria-checked', String(clair));
});

async function lire(chemin) {
  try {
    const rep = await fetch(chemin, { cache: 'no-cache' });
    return rep.ok ? await rep.json() : null;
  } catch {
    return null;
  }
}

if (LOCAL) {
  const base = await lire('../base/base.json');
  if (base) source = { trouver: (t) => trouver(base, t), analyser: (c, k) => analyse(base, c, k), resume: resumeBase(base) };
} else {
  const r = await lire('leak/resultats.json');
  if (r?.version === VERSION_RESULTATS) source = { trouver: (t) => trouverJoueur(r, t), analyser: relire, resume: r.base };
}
if (!source) {
  etat(LOCAL ? 'No base yet. Put logs in base/entree/ and run “npm run base” in the project.' : 'The Leak Finder is being updated: come back in a few minutes.', 'attention');
} else {
  const r = source.resume;
  $('base').textContent = `Base: ${r.fights} fights · ${r.nuits} ${r.nuits > 1 ? 'nights' : 'night'} · ${r.joueurs} players.`;
  const joueur = new URLSearchParams(location.search).get('player');
  if (joueur) {
    $('recherche').value = joueur;
    chercher(joueur);
  }
}
