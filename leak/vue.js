// Le Leak Finder à l'écran : l'échantillon, la déviation et ses axes, les chantiers, les catégories.
import { avecUnite, chiffre, duree, h, icone, metier, nombre, valeur } from '../vue/dom.js';
import { CATEGORIES, NIVEAUX, ROLES, SEUILS } from './stats.js';

const TEINTE_NIVEAU = ['teinte-ok', 'teinte-attention', 'teinte-alerte', 'teinte-alerte'];
const teinteNiveau = (d) => (d ? TEINTE_NIVEAU[NIVEAUX.indexOf(d.niveau)] : '');
const TEINTE_ETAT = { fuite: 'teinte-alerte', force: 'teinte-ok', ok: '', inconnu: '' };

const chiffreStat = (e, x = e.valeur) => avecUnite(valeur(x, e.stat.d ?? 0), e.stat.unite);
const bandeTexte = (e) => `${valeur(e.ref.bande[0], e.stat.d ?? 0)}–${valeur(e.ref.bande[1], e.stat.d ?? 0)}${e.stat.unite.trim() === '%' ? '%' : ''}`;
const refTexte = (r) => (r.n ? `${r.nom} (${r.n} ${r.quoi ?? 'players'})` : r.nom);
export const pluriel = (n, mot) => `${n} ${mot}${n === 1 ? '' : 's'}`;

// Quatre crans, allumés jusqu'au niveau (comme la barre du poker).
const crans = (d) => h('div', { class: `crans ${teinteNiveau(d)}`, 'aria-hidden': 'true' },
  NIVEAUX.map((_, i) => h('i', { class: d && i <= NIVEAUX.indexOf(d.niveau) ? 'allume' : '' })));

export function echantillon(ech) {
  if (!ech.limite && !ech.reco) return null;
  const quoi = `${duree(ech.minutes * 60000)} of fights over ${ech.nuits} ${ech.nuits > 1 ? 'nights' : 'night'}`;
  return h('section', { class: 'carte avertissement' },
    h('p', { class: 'etat attention' }, ech.limite ? 'Limited sample' : 'Small sample'),
    h('p', {}, ech.limite
      ? `This covers ${quoi}, under the ${SEUILS.minutesMin / 60} h minimum and the ${SEUILS.minutesReco / 60} h recommended. The numbers are shown, but few are solid: the overall score and the order of the leaks can still move a lot. Take them as a first hint, not a diagnosis.`
      : `This covers ${quoi}, under the ${SEUILS.minutesReco / 60} h recommended. The big leaks are real; the small ones can still move.`));
}

// Un axe : la bande du milieu, et un repère à la place du joueur (borné aux bords).
function ligneAxe(a) {
  const verdict = a.position === null ? 'Not rated'
    : Math.abs(a.position) < 0.5 ? 'In range'
      : `${Math.abs(a.position) >= 1.5 ? 'Very ' : ''}${(a.position > 0 ? a.droite : a.gauche).toLowerCase()}`;
  const place = a.position === null ? null : 50 + Math.max(-1, Math.min(1, a.position / SEUILS.ecartMax)) * 46;
  return h('div', { class: 'axe' },
    h('div', { class: 'axe-tete' }, h('span', { class: 'axe-titre' }, a.titre),
      h('span', { class: a.position === null ? 'axe-verdict doux' : 'axe-verdict' }, verdict.replace(/^./, (c) => c.toUpperCase()))),
    h('div', { class: 'piste', 'aria-hidden': 'true' }, h('i', { class: 'zone' }), place !== null && h('i', { class: 'repere', style: `left:${place}%` })),
    h('div', { class: 'axe-bords petit doux' }, h('span', {}, a.gauche), h('span', {}, a.droite)));
}

export function resume(a) {
  const d = a.deviation;
  return h('section', { class: 'carte resume' },
    h('div', { class: 'resume-gauche' },
      h('p', { class: 'etiquette' }, 'Deviation from the theory'),
      h('p', { class: `niveau ${teinteNiveau(d)}` }, d ? d.niveau : 'Not enough data'),
      crans(d),
      h('p', { class: 'petit doux' }, `${pluriel(d?.lus ?? 0, 'stat')} rated · ${duree(a.echantillon.minutes * 60000)}`)),
    h('div', { class: 'axes' }, a.axes.map(ligneAxe)));
}

// La règle d'une stat : la bande de la référence, le joueur dessus. L'échelle part de zéro (toutes les stats sont positives) ;
// un pourcentage s'arrête à 100.
function regle(e) {
  const [bas, haut] = e.ref.bande;
  const max = e.stat.unite === '%' ? 100 : Math.max(haut * 1.6, e.valeur * 1.1, 1e-9);
  const pc = (x) => `${Math.min(100, (100 * x) / max)}%`;
  return h('div', { class: 'regle', 'aria-hidden': 'true' },
    h('i', { class: 'bande', style: `left:${pc(bas)};width:calc(${pc(haut)} - ${pc(bas)})` }),
    h('i', { class: `curseur ${TEINTE_ETAT[e.etat]}`, style: `left:${pc(e.valeur)}` }));
}

function ligneStat(e) {
  return h('div', { class: 'ligne-stat' },
    h('div', { class: 'qui' }, h('span', { class: 'nom' }, e.stat.titre), h('span', { class: 'petit doux' }, e.etat === 'inconnu' ? e.raison : `vs ${refTexte(e.ref)}`)),
    e.etat === 'inconnu' ? h('span', {}) : regle(e),
    h('span', { class: `valeur-ligne ${TEINTE_ETAT[e.etat]}` }, e.valeur === null ? '—' : chiffreStat(e)),
    h('span', { class: 'petit doux cible' }, e.etat === 'inconnu' ? '' : `target ${bandeTexte(e)}`));
}

const PLACE = { fuite: 'under', force: 'above' };
function phrase(e) {
  const cote = e.stat.sens > 0 ? PLACE[e.etat] : PLACE[e.etat === 'fuite' ? 'force' : 'fuite'];
  return `You’re at ${valeur(e.valeur, e.stat.d ?? 0)}${e.stat.unite}, ${cote} the ${bandeTexte(e)} range of ${refTexte(e.ref)}.`;
}

// Un chantier : le titre et sa gravité ; déplié, le pourquoi et la règle.
export function chantier(e, rang, ouvert = false) {
  return h('details', { class: 'carte chantier', ...(ouvert && { open: '' }) },
    h('summary', {},
      rang && h('span', { class: 'rang' }, String(rang).padStart(2, '0')),
      icone(e.stat.icone),
      h('span', { class: 'chantier-titre' }, `${e.stat.titre}: ${e.stat.fuite}`),
      h('span', { class: `pastille gravite ${e.gravite}` }, e.gravite),
      h('span', { class: 'fin petit doux' }, h('span', { class: 'pastille' }, CATEGORIES[e.stat.categorie]))),
    h('p', {}, [phrase(e), e.detail, e.stat.pourquoi].filter(Boolean).join(' ')),
    h('p', { class: 'etiquette' }, 'The stat'),
    ligneStat(e));
}

export function force(e) {
  return h('li', {}, icone(e.stat.icone), h('span', {}, h('strong', {}, e.stat.titre), ' · ', phrase(e)));
}

// Un dépliant de « Go further » : le nombre en pastille, la liste dessous.
export function depliant(titre, n, genre, contenu, note) {
  return h('details', { class: 'carte depliant' },
    h('summary', {}, h('span', { class: `pastille compte ${genre}` }, String(n)), h('strong', {}, titre), note && h('span', { class: 'fin petit doux' }, note)),
    n ? contenu : h('p', { class: 'petit doux' }, 'Nothing here yet.'));
}

export function carteCategorie(c) {
  const pire = c.evals.filter((e) => e.etat === 'fuite').sort((a, b) => b.cout - a.cout)[0];
  return h('article', { class: 'carte categorie' },
    h('div', { class: 'categorie-tete' },
      h('h3', {}, c.titre),
      h('span', { class: `niveau-petit ${teinteNiveau(c.deviation)}` }, c.deviation ? c.deviation.niveau : 'Not enough data')),
    crans(c.deviation),
    h('p', { class: 'petit doux' }, pire ? `Worst: ${pire.stat.titre.toLowerCase()} · ` : '', `${pluriel(c.deviation?.lus ?? 0, 'stat')} rated`),
    h('div', { class: 'stats' }, c.evals.map(ligneStat)));
}

// La section Team : les chiffres du squad, puis ce qui décide ses fights (le taux de victoire, d'un côté et de l'autre).
const tauxTexte = (x) => (x.fights ? `${Math.round((100 * x.gagnes) / x.fights)} %` : '—');
export function equipeFaits(t) {
  const f = t.faits;
  const nuls = t.cible.fights - f.gagnes - f.perdus;
  return h('section', { class: 'carte equipe' },
    h('p', { class: 'etiquette' }, 'Your squad'),
    h('p', { class: 'doux' }, `Every fight with your tag in the base: ${pluriel(t.cible.fights, 'fight')} over ${pluriel(t.cible.nuits, 'night')}, ${duree(t.cible.ms)}. Compared with the squads of the ${t.commandants - 1} other commanders.`),
    h('div', { class: 'chiffres' },
      chiffre('Won – lost', `${f.gagnes} – ${f.perdus}`, nuls ? `${nuls} even` : null),
      chiffre('KD', f.morts ? nombre(f.kills / f.morts, 2) : '—', `${f.kills} kills · ${f.morts} deaths`),
      chiffre('Enemy size', nombre(f.ennemisMoyens), `per fight · we were ${nombre(f.squadMoyen)}`),
      f.spikeMax && chiffre('Best spike', valeur(f.spikeMax), 'damage in 3 s'),
      f.spikeSoinMax && chiffre('Best heal spike', valeur(f.spikeSoinMax), 'healing in 3 s')));
}

export function decisifs(t) {
  const cote = (x) => h('div', { class: 'cote' }, h('span', { class: 'petit doux' }, x.nom), h('strong', {}, tauxTexte(x)),
    h('span', { class: 'petit doux' }, x.fights ? `won ${x.gagnes} of ${x.fights}` : 'no fight'));
  return h('section', { class: 'carte decisifs' },
    h('h3', {}, 'What decides your fights'),
    h('p', { class: 'sous' }, 'How often your squad wins, one side and the other.'),
    h('ul', { class: 'liste' }, t.decisifs.map((d) => h('li', {}, h('span', { class: 'nom' }, d.titre), cote(d.avec), cote(d.sans)))));
}

export function entete(a, choisir) {
  const c = a.cible;
  return h('header', { class: 'joueur' },
    h('h2', {}, metier(c.profession), [...c.noms].join(' · ')),
    h('p', { class: 'doux' }, `${c.compte} · read as `, h('strong', {}, a.role.titre.toLowerCase()), ` on ${c.profession} (guessed from the numbers) · ${c.fights} fights · ${duree(c.ms)}`),
    a.profils.length > 1 && h('div', { class: 'onglets', role: 'tablist' }, a.profils.map((p) => {
      const b = h('button', { class: 'onglet', type: 'button', role: 'tab', 'aria-selected': String(p.cle === c.cle) },
        `${p.profession} · ${ROLES[p.role].titre}`, h('span', { class: 'petit doux' }, ` ${nombre(p.min)} min`));
      b.addEventListener('click', () => choisir(p.cle));
      return b;
    })));
}
