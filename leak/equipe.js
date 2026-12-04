// La section Team du Leak Finder (Xavier, 2026-12-04) : le squad d'un commandant sur tous ses fights avec le tag,
// face aux squads des autres commandants de la base. Remplace, pour le commandant, l'analyse individuelle.
// Fonction pure, comme analyse.js : la page, outils/leak.mjs et les tests la partagent.
import { medianePonderee } from '../calcul/rapport.js';
import { deviation, evaluer, nuit, valeurDe } from './analyse.js';
import { CATEGORIES_EQUIPE, SEUILS, STATS_EQUIPE } from './stats.js';

const MINUTE = 60000;
const issue = () => ({ fights: 0, gagnes: 0 });
const mediane = (xs) => medianePonderee(xs.map((x) => [x, 1]));

// Une équipe par compte qui a tenu le tag : ses fights, sommés. Un fight lu avant la base 4 (sans `equipe`) n'y entre pas.
export function equipes(base) {
  const parCompte = new Map();
  for (const f of base.fights) {
    const tag = f.joueurs.find((j) => j.tag);
    if (!tag || !f.equipe) continue;
    const e = parCompte.get(tag.compte) ?? {
      cle: `${tag.compte}|equipe`, compte: tag.compte, role: 'commandant', profession: null, noms: new Set(), nuits: new Set(),
      fights: 0, ms: 0, gagnes: 0, perdus: 0, kills: 0, morts: 0, downs: 0, downsEnnemis: 0, ennemis: 0, presents: 0,
      face: Object.fromEntries(Object.keys(f.equipe.face).map((k) => [k, { donnes: 0, recus: 0 }])),
      spikes: [], spikeMax: 0, spikeSoinMax: 0, distances: [],
      tagMort: issue(), tagVivant: issue(),
      premierDown: { nous: issue(), eux: issue() }, premiereMort: { nous: issue(), eux: issue() },
    };
    parCompte.set(tag.compte, e);
    const q = f.equipe;
    const morts = f.joueurs.reduce((a, j) => a + j.morts, 0);
    // Gagné comme au report : plus d'ennemis tués que de morts chez nous.
    const gagne = q.kills > morts;
    e.noms.add(tag.nom);
    e.nuits.add(nuit(f.debut));
    e.fights++;
    e.ms += tag.ms;
    e.gagnes += gagne;
    e.perdus += q.kills < morts;
    e.kills += q.kills;
    e.morts += morts;
    e.downs += f.joueurs.reduce((a, j) => a + j.downs, 0);
    e.downsEnnemis += q.downsEnnemis;
    e.ennemis += q.ennemis;
    e.presents += f.joueurs.length;
    for (const [k, v] of Object.entries(q.face)) if (v) Object.assign(e.face[k], { donnes: e.face[k].donnes + v.donnes, recus: e.face[k].recus + v.recus });
    if (q.spike !== null) e.spikes.push(q.spike / f.joueurs.length);
    e.spikeMax = Math.max(e.spikeMax, q.spike ?? 0);
    e.spikeSoinMax = Math.max(e.spikeSoinMax, q.spikeSoin ?? 0);
    for (const j of f.joueurs) if (j.msTag) e.distances.push([j.dist, j.msTag]);
    const compter = (x) => { x.fights++; x.gagnes += gagne; };
    compter(tag.morts > 0 ? e.tagMort : e.tagVivant);
    if (q.premierDown) compter(e.premierDown[q.premierDown]);
    if (q.premiereMort) compter(e.premiereMort[q.premiereMort]);
  }
  return [...parCompte.values()].map((e) => {
    const q = { ...e, min: e.ms / MINUTE, dist: medianePonderee(e.distances), spikeMedian: e.spikes.length ? mediane(e.spikes) : null };
    q.valeurs = Object.fromEntries(STATS_EQUIPE.map((s) => [s.cle, valeurDe(s, q)]));
    return q;
  });
}

// Ce qui décide les fights : le taux de victoire selon que le tag meurt ou non, que le premier down ou le premier kill soit à nous.
const decisif = (cle, titre, avec, sans, [oui, non]) => ({ cle, titre, avec: { ...avec, nom: oui }, sans: { ...sans, nom: non } });

// L'analyse de l'équipe d'un compte, ou null s'il n'a jamais tenu le tag dans la base.
export function analyseEquipe(base, compte) {
  const tous = equipes(base);
  const cible = tous.find((e) => e.compte === compte);
  if (!cible) return null;
  const evals = STATS_EQUIPE.filter((s) => cible.valeurs[s.cle] !== undefined).map((s) => evaluer(tous, cible, s));
  const parCout = (a, b) => b.cout - a.cout || b.ecart - a.ecart;
  return {
    cible: { cle: cible.cle, compte, noms: [...cible.noms], fights: cible.fights, ms: cible.ms, nuits: cible.nuits.size },
    faits: {
      gagnes: cible.gagnes, perdus: cible.perdus, kills: cible.kills, morts: cible.morts,
      ennemisMoyens: cible.ennemis / cible.fights, squadMoyen: cible.presents / cible.fights,
      spikeMax: cible.spikeMax || null, spikeSoinMax: cible.spikeSoinMax || null,
    },
    decisifs: [
      decisif('tagMort', 'When the tag dies', cible.tagMort, cible.tagVivant, ['Tag died', 'Tag survived']),
      decisif('premierDown', 'First down', cible.premierDown.nous, cible.premierDown.eux, ['Ours', 'Theirs']),
      decisif('premiereMort', 'First kill', cible.premiereMort.nous, cible.premiereMort.eux, ['Ours', 'Theirs']),
    ],
    commandants: tous.length,
    deviation: deviation(evals),
    fuites: evals.filter((e) => e.etat === 'fuite').sort(parCout),
    forces: evals.filter((e) => e.etat === 'force').sort((a, b) => b.ecart * b.poids - a.ecart * a.poids),
    categories: Object.entries(CATEGORIES_EQUIPE).map(([cle, titre]) => {
      const siennes = evals.filter((e) => e.stat.categorie === cle);
      return { cle, titre, evals: siennes, deviation: deviation(siennes) };
    }).filter((c) => c.evals.length),
    echantillon: { minutes: cible.min, fights: cible.fights, nuits: cible.nuits.size, limite: cible.min < SEUILS.minutesMin, reco: cible.min < SEUILS.minutesReco },
  };
}
