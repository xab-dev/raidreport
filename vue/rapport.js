// Le report à l'écran : le commandant, le pack, les classements, le report perso, les soirées passées.
// `moi` : le compte cherché dans la barre de recherche, surligné partout.
import { PALIERS_NOTE } from '../calcul/note.js';
import { DATE } from '../publier.js';
import { categorie, SECTIONS } from './categories.js';
import { avecUnite, boutonFenetre, carte, chiffre, duree, h, icone, kd, LANGUE, metier, nombre, note, PALIERS_KD, rangTexte, teinte, valeur } from './dom.js';

// `role` : il a changé de rôle dans la soirée, seuls ses fights de ce rôle comptent ici (calcul/rapport.js).
const minutes = (l) => `${nombre(l.minutes, 1)} min${l.role ? ` as ${l.role}` : ''}`;
const qui = (l) => h('div', { class: 'qui' }, h('span', { class: 'nom' }, l.nom), h('span', { class: 'petit doux' }, `${l.profession} · ${minutes(l)}`));
const rangCase = (rang) => h('span', { class: rang === 1 ? 'rang premier' : 'rang' }, String(rang));

function ligne(l, rang, max, moi, { d = 0, unite = '', extra, jauge = true }) {
  return h('li', { class: l.compte === moi ? 'moi' : '' },
    rangCase(rang),
    metier(l.profession),
    qui(l),
    h('span', { class: 'valeur-ligne' }, avecUnite(valeur(l.valeur, d), unite)),
    extra && h('span', { class: 'extra petit doux' }, extra(l)),
    jauge && h('div', { class: 'jauge', 'aria-hidden': 'true' }, h('i', { style: `width:${max ? (100 * l.valeur) / max : 0}%` })),
  );
}

const horsTop = (li) => (li.classList.add('hors-top'), li);

// Sous 5 % du premier, ce n'était pas son rôle ce soir : la ligne n'apprend rien, le dépliant la tait.
const PART_MINIMALE = 0.05;

// Un top ; le joueur cherché s'ajoute dessous s'il n'y est pas ; « See all » déplie le reste.
// `plancher: false` quand le plus petit est le meilleur (le pack).
function classement(lignes, moi, opts = {}) {
  if (!lignes.length) return h('p', { class: 'petit doux' }, 'Nobody in the logs.');
  const { top = 3, plancher = true } = opts;
  const max = lignes[0].valeur;
  const rangMoi = lignes.findIndex((l) => l.compte === moi);
  const tete = h('ul', { class: 'liste classement' }, lignes.slice(0, top).map((l, i) => ligne(l, i + 1, max, moi, opts)),
    rangMoi >= top && horsTop(ligne(lignes[rangMoi], rangMoi + 1, max, moi, opts)));
  const suite = lignes.slice(top).filter((l) => !plancher || l.valeur >= PART_MINIMALE * max);
  if (!suite.length) return tete;
  const caches = lignes.length - top - suite.length;
  const reste = h('div', { class: 'tout', hidden: '' }, h('ul', { class: 'liste classement compact' },
    suite.map((l, i) => ligne(l, i + top + 1, max, moi, opts))),
    caches > 0 && h('p', { class: 'petit doux' }, `${caches} more with next to nothing tonight.`));
  const libelle = `See the whole squad (${lignes.length})`;
  const bouton = h('button', { class: 'bouton discret deplier', type: 'button', 'aria-expanded': 'false' }, libelle);
  const boite = h('div', {}, tete, reste, bouton);
  const plier = (ouvrir) => (window.Foudre ? Foudre.deplier(boite, reste, ouvrir) : (reste.hidden = !ouvrir));
  bouton.addEventListener('click', () => {
    const ouvrir = bouton.getAttribute('aria-expanded') === 'false';
    bouton.setAttribute('aria-expanded', String(ouvrir));
    bouton.textContent = ouvrir ? 'Fold' : libelle;
    if (ouvrir) return plier(true);
    // Remonter avant de replier : replié d'abord, la page rétrécit et le navigateur saute tout en bas.
    remonter(boite.closest('.carte'), () => plier(bouton.getAttribute('aria-expanded') === 'true'));
  });
  return boite;
}

// Un défilement court et à durée fixe : celui du navigateur traîne sur une longue liste.
const REMONTEE = { ms: 300, marge: 16 };

function remonter(carte, ensuite) {
  const depart = window.scrollY;
  const but = depart + carte.getBoundingClientRect().top - REMONTEE.marge;
  if (depart <= but) return ensuite();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { window.scrollTo(0, but); return ensuite(); }
  const t0 = performance.now();
  const pas = (t) => {
    const x = Math.min(1, (t - t0) / REMONTEE.ms);
    window.scrollTo(0, depart + (but - depart) * (1 - (1 - x) ** 3));
    x < 1 ? requestAnimationFrame(pas) : ensuite();
  };
  requestAnimationFrame(pas);
}

export function carteCategorie(cle, r, moi) {
  const c = categorie(cle);
  if (!c.lignes(r)) return null;
  // L'addon ne compte que chez qui l'a : sans le dire, un healer croirait qu'il ne soigne rien.
  return carte([icone(c.icone ?? c.cle), c.titre], c.sous, c.entete?.(r), classement(c.lignes(r), moi, c),
    c.addon && h('p', { class: 'petit doux mention-addon' }, "Not in this ranking? You probably don't have the arcdps healing stats addon. ", boutonFenetre('logs', 'How to install it')));
}

const nuls = (c) => c.fights - c.gagnes - c.perdus;

export function commandant(c) {
  // La note est ce dont on parlera sur Discord : elle va à côté du nom, les chiffres dessous.
  return h('section', { class: 'carte commandant' },
    h('div', {}, h('p', { class: 'etiquette' }, 'Commander'), h('h2', {}, metier(c.profession), c.nom ?? 'No tag'), h('p', { class: 'doux' }, c.profession ?? '')),
    // La note dans un cadran, comme le logo : l'arc se remplit jusqu'à la note, à la couleur de son palier.
    h('div', { class: 'note' },
      h('div', { class: `cadran-note ${teinte(c.note, PALIERS_NOTE)}`, style: `--part:${(100 * c.note) / 20}%` },
        h('div', { class: 'note-chiffre' }, avecUnite(note(c.note), '/20'))),
      h('div', {}, h('p', { class: 'etiquette' }, 'Tag rating, highly subjective'), h('p', { class: 'verdict' }, c.verdict), c.pique && h('p', { class: 'doux' }, c.pique)),
    ),
    // Une soirée publiée avant le 2026-12-04 n'a ni win/loss ni taille de l'ennemi.
    h('div', { class: 'chiffres' },
      chiffre('Fights', String(c.fights)),
      c.gagnes !== undefined && chiffre('Won – lost', `${c.gagnes} – ${c.perdus}`, nuls(c) ? `${nuls(c)} even` : null),
      chiffre('KD', kd(c.kd), `${c.kills} kills · ${c.morts} deaths`, teinte(c.kd, PALIERS_KD)),
      chiffre('Raid length', duree(c.dureeMs), 'breaks included'),
      c.ennemisMoyens !== undefined && chiffre('Enemy size', nombre(c.ennemisMoyens), `players per fight · we were ${nombre(c.squadMoyen)}`),
      // Un seul ou mille : un down non achevé est raté. Pas de palier, rouge dès le premier.
      chiffre('Not finished', String(c.downsNonAcheves), 'downed enemies who got back up', c.downsNonAcheves > 0 ? 'teinte-alerte' : ''),
    ));
}

// Plusieurs tags dans la soirée : chacun noté sur ses propres fights.
export function commandants(liste) {
  if (liste.length < 2) return null;
  return carte('The commanders', 'The tag changed hands tonight: each commander rated on their own fights.',
    h('ul', { class: 'liste classement' }, liste.map((t, i) => h('li', {},
      rangCase(i + 1),
      metier(t.profession),
      h('div', { class: 'qui' }, h('span', { class: 'nom' }, t.nom), h('span', { class: 'petit doux' }, `${t.profession} · ${t.fights} fights · ${duree(t.ms)}`)),
      h('span', { class: `valeur-ligne ${teinte(t.note, PALIERS_NOTE)}` }, avecUnite(note(t.note), '/20'),
        h('small', {}, 'KD ', h('span', { class: teinte(t.kd, PALIERS_KD) }, kd(t.kd))))))));
}

export function pack(r, moi) {
  // Les plus éloignés ne disent rien : ce sont les absents restés au spawn.
  const c = carte([icone('distance'), 'The pack'], 'Usual distance to the tag, in game units: a run back from spawn doesn\'t count. The commander is left out.',
    classement(r.distance, moi, { jauge: false, top: 6, plancher: false }));
  c.classList.add('pack');
  return c;
}

// Le report personnel : la place du joueur cherché dans chaque classement.
// Groupé comme la page, le podium marqué : on voit d'un coup d'œil où l'on brille.
export function personnel(r, moi) {
  const place = (cle) => {
    const c = categorie(cle);
    const lignes = c.lignes(r) ?? [];
    const i = lignes.findIndex((l) => l.compte === moi);
    return i < 0 ? null : { c, l: lignes[i], rang: i + 1, sur: lignes.length };
  };
  const groupes = [{ titre: 'The pack', cles: ['distance'] }, ...SECTIONS]
    .map((s) => ({ titre: s.titre, places: s.cles.map(place).filter(Boolean) }))
    .filter((g) => g.places.length);
  if (!groupes.length) return null;
  // Sa présence entière : une ligne restreinte à un rôle (`role`) ou aux fights avec l'addon de soin n'en compte qu'une partie.
  const { l } = groupes.flatMap((g) => g.places).find((p) => !p.l.role && !p.c.addon) ?? groupes[0].places[0];
  // Zéro : pas son rôle ce soir, un rang n'y voudrait rien dire.
  const tuile = ({ c, l, rang, sur }) => h('li', { class: !l.valeur ? 'vide' : rang <= 3 ? 'podium' : '' },
    h('span', { class: 'petit doux' }, icone(c.icone ?? c.cle), c.titre),
    h('strong', {}, l.valeur ? avecUnite(valeur(l.valeur, c.d ?? 0), c.unite) : '—'),
    h('span', { class: 'petit rang-perso' }, l.valeur ? `${rangTexte(rang)} of ${sur}${l.role ? ` · ${minutes(l)}` : ''}` : 'not your role tonight'));
  return h('section', { class: 'carte personnel' },
    h('p', { class: 'etiquette' }, 'Your report'),
    h('h2', {}, metier(l.profession), l.nom), h('p', { class: 'doux' }, `${l.profession} · ${nombre(l.minutes, 1)} min present`),
    groupes.map((g) => h('div', { class: 'groupe' }, h('h4', {}, g.titre), h('ul', { class: 'places' }, g.places.map(tuile)))));
}

// Les soirées publiées (raids/index.json), la plus récente en haut ; au-delà des premières, un dépliant.
// `joueur` (?player=) suit dans les liens : un favori de son report perso ouvre chaque soirée sur lui.
export function historique(index, { titre = 'Past raids', premiers = 5, joueur = null } = {}) {
  const raids = (index?.raids ?? []).filter((x) => DATE.test(x.date));
  if (!raids.length) return null;
  const suffixe = joueur ? `&player=${encodeURIComponent(joueur)}` : '';
  const liste = (xs) => h('ul', { class: 'liste raids' }, xs.map((x) => {
    const k = x.morts ? x.kills / x.morts : null;
    return h('li', {},
      h('a', { href: `?raid=${x.date}${suffixe}` }, new Date(`${x.date}T12:00`).toLocaleDateString(LANGUE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })),
      h('span', { class: 'petit doux' }, `${x.commandant ?? 'No tag'} · ${x.fights} fights · KD `, h('span', { class: teinte(k, PALIERS_KD) }, kd(k))));
  }));
  let corps = liste(raids.slice(0, premiers));
  if (raids.length > premiers) {
    const reste = h('div', { class: 'tout', hidden: '' }, liste(raids.slice(premiers)));
    const libelle = `All raids (${raids.length})`;
    const bouton = h('button', { class: 'bouton discret deplier', type: 'button', 'aria-expanded': 'false' }, libelle);
    corps = h('div', {}, corps, reste, bouton);
    bouton.addEventListener('click', () => {
      const ouvrir = bouton.getAttribute('aria-expanded') === 'false';
      bouton.setAttribute('aria-expanded', String(ouvrir));
      bouton.textContent = ouvrir ? 'Fold' : libelle;
      if (window.Foudre) Foudre.deplier(corps, reste, ouvrir);
      else reste.hidden = !ouvrir;
    });
  }
  const passes = carte(titre, null, corps);
  passes.id = 'passes';
  return passes;
}
