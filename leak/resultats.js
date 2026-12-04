// Le Leak Finder en ligne : la base reste sur le PC, seules les analyses de chaque joueur sont publiées (leak/resultats.json).
// Fonctions pures : outils/leak.mjs fabrique le fichier, la page le relit, les tests vérifient l'aller-retour.
import { analyse, resumeBase } from './analyse.js';
import { analyseEquipe, equipes } from './equipe.js';
import { ROLES, STATS, STATS_EQUIPE } from './stats.js';

// Version 2 (2026-12-04) : la section Team des commandants (`equipes`).
export const VERSION_RESULTATS = 2;
const catalogue = (stats) => new Map(stats.map((s) => [s.cle, s]));
const STAT = catalogue(STATS);
const STAT_EQUIPE = catalogue(STATS_EQUIPE);

// Une stat porte des fonctions : elle voyage par sa clé, la page la retrouve dans son propre catalogue.
const plate = ({ stat, ...e }) => ({ ...e, stat: stat.cle });
const pleines = (evals, cat = STAT) => evals.filter((e) => cat.has(e.stat)).map((e) => ({ ...e, stat: cat.get(e.stat) }));
const aplatirCategories = (a) => ({
  fuites: a.fuites.map((e) => e.stat.cle), forces: a.forces.map((e) => e.stat.cle),
  categories: a.categories.map((x) => ({ ...x, evals: x.evals.map(plate) })),
});
// Fuites, forces et catégories remises en stats pleines.
function relireCategories(a, cat) {
  const categories = a.categories.map((x) => ({ ...x, evals: pleines(x.evals, cat) }));
  const parCle = new Map(categories.flatMap((x) => x.evals).map((e) => [e.stat.cle, e]));
  const retrouver = (cles) => cles.map((k) => parCle.get(k)).filter(Boolean);
  return { fuites: retrouver(a.fuites), forces: retrouver(a.forces), categories };
}

function aplatir(a) {
  const c = a.cible;
  return {
    cible: { cle: c.cle, compte: c.compte, noms: [...c.noms], profession: c.profession, role: c.role, fights: c.fights, ms: c.ms, min: c.min },
    profils: a.profils, deviation: a.deviation, axes: a.axes, echantillon: a.echantillon,
    // Fuites et forces sont aussi dans les catégories : leurs clés suffisent, dans leur ordre.
    ...aplatirCategories(a),
  };
}

export function resultats(base) {
  const comptes = [...new Set(base.fights.flatMap((f) => f.joueurs.map((j) => j.compte)))];
  const joueurs = comptes.map((compte) => {
    const premiere = analyse(base, compte);
    if (!premiere) return null;
    const analyses = premiere.profils.map((p) => aplatir(p.cle === premiere.cible.cle ? premiere : analyse(base, compte, p.cle)));
    return { compte, noms: [...new Set(analyses.flatMap((a) => a.cible.noms))], analyses };
  }).filter(Boolean);
  const teams = equipes(base).map((e) => {
    const a = analyseEquipe(base, e.compte);
    return { ...a, ...aplatirCategories(a) };
  });
  return { version: VERSION_RESULTATS, base: resumeBase(base), joueurs, equipes: teams };
}

// La section Team d'un compte, telle que la rend analyseEquipe(), ou null s'il n'a pas tenu le tag.
export function relireEquipe(r, compte) {
  const a = r.equipes.find((e) => e.cible.compte === compte);
  return a ? { ...a, ...relireCategories(a, STAT_EQUIPE) } : null;
}

// Comme trouver() d'analyse.js : personnage, compte, ou compte tapé avec son numéro ; la casse ne compte pas.
export function trouverJoueur(r, texte) {
  const t = texte.trim().toLowerCase().replace(/\.\d{4}$/, '');
  if (!t) return null;
  return r.joueurs.find((j) => j.compte.toLowerCase() === t || j.noms.some((n) => n.toLowerCase() === t)) ?? null;
}

// Le profil demandé (sinon le plus joué), avec ses stats et son rôle remis : la forme que rend analyse().
export function relire(joueur, cle = null) {
  const a = joueur.analyses.find((x) => x.cible.cle === cle) ?? joueur.analyses[0];
  return { ...a, role: ROLES[a.cible.role], ...relireCategories(a, STAT) };
}
