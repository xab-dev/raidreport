// Les briques de la page : éléments, formats de nombres, icônes, couleurs.
import { PROFESSIONS } from '../professions.js';

export const LANGUE = 'en-GB';
export const $ = (id) => document.getElementById(id);

// Les noms viennent des logs : jamais d'innerHTML.
export function h(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v; // la CSP de index.html refuse l'attribut style
    else e.setAttribute(k, v);
  }
  e.append(...enfants.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

export const nombre = (x, d = 0) => new Intl.NumberFormat(LANGUE, { maximumFractionDigits: d, minimumFractionDigits: d }).format(x);
export const court = (x) => new Intl.NumberFormat(LANGUE, { notation: 'compact', maximumFractionDigits: 1 }).format(x);
// Au-delà de 10 000, les chiffres se lisent en milliers (122.1K) : six chiffres et un /min, l'œil décroche.
export const valeur = (x, d = 0) => (x >= 1e4 ? court(x) : nombre(x, d));
// L'unité en petit, à côté du chiffre : l'œil lit le chiffre d'abord.
export const avecUnite = (texte, unite) => [texte, unite && h('span', { class: 'unite' }, unite.trim())];
export const pourcent = (x) => new Intl.NumberFormat(LANGUE, { style: 'percent' }).format(x);
export const duree = (ms) => {
  const min = Math.round(ms / 60000);
  return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min} min`;
};
export const heure = (ms) => new Date(ms).toLocaleTimeString(LANGUE, { hour: '2-digit', minute: '2-digit' });
export const rangTexte =(n) => n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
export const kd = (x) => (x === null ? '—' : nombre(x, 2));
export const note = (n) => nombre(n, n % 1 ? 1 : 0);

// Icônes du jeu, copiées dans icones/ (la CSP refuse les images d'ailleurs).
export const icone = (nom) => h('img', { class: 'icone', src: `icones/${nom}.png`, alt: '', width: '20', height: '20' });
// L'icône de profession sert de masque, peint à la couleur de sa profession de base (raidreport.css).
export function metier(profession) {
  const base = Object.hasOwn(PROFESSIONS, profession) ? PROFESSIONS[profession] : null;
  if (!base) return null;
  const masque = `url("icones/${profession.toLowerCase()}.png")`;
  return h('span', { class: `icone metier ${base}`, title: profession, 'aria-hidden': 'true', style: `-webkit-mask-image:${masque};mask-image:${masque}` });
}

// Les couleurs vont aux chiffres, jamais aux pseudos : on ne cible personne.
// KD : sous 1, le squad meurt plus qu'il ne tue ; dès 2, la soirée roule.
export const PALIERS_KD = [1, 2];
// Donnés face à reçus : sous 1, l'ennemi nous en met plus ; dès 1,5, on domine nettement.
export const PALIERS_RATIO = [1, 1.5];
export const teinte = (x, [bas, haut]) => (x === null ? '' : x < bas ? 'teinte-alerte' : x < haut ? 'teinte-attention' : 'teinte-ok');

export const carte = (titre, sous, ...corps) => h('article', { class: 'carte' }, h('h3', {}, ...[titre].flat()), sous && h('p', { class: 'sous' }, sous), ...corps);
export const chiffre = (nom, valeur, detail, classe = '') => h('div', { class: 'chiffre' }, h('div', { class: 'nom' }, nom), h('div', { class: `valeur ${classe}` }, valeur), detail && h('div', { class: 'detail' }, detail));

// Les fenêtres d'aide sont écrites dans index.html ; un bouton n'a qu'à les ouvrir.
export function boutonFenetre(id, texte) {
  const b = h('button', { class: 'lien', type: 'button' }, texte);
  b.addEventListener('click', () => $(`aide-${id}`).showModal());
  return b;
}

// Le bandeau d'état sous la barre : rien, une info, une alerte.
export function etat(texte, genre = 'info') {
  $('etat').hidden = !texte;
  $('etat').className = `etat ${genre}`;
  $('etat').textContent = texte ?? '';
}
