// Le Leak Finder en ligne : la base reste sur le PC, seules les analyses de chaque joueur sont publiées (leak/resultats.json).
// Fonctions pures : outils/leak.mjs fabrique le fichier, la page le relit, les tests vérifient l'aller-retour.
import { analyse, resumeBase } from './analyse.js';
import { ROLES, STATS } from './stats.js';

export const VERSION_RESULTATS = 1;
const STAT = new Map(STATS.map((s) => [s.cle, s]));

// Une stat porte des fonctions : elle voyage par sa clé, la page la retrouve dans son propre catalogue.
const plate = ({ stat, ...e }) => ({ ...e, stat: stat.cle });
const pleines = (evals) => evals.filter((e) => STAT.has(e.stat)).map((e) => ({ ...e, stat: STAT.get(e.stat) }));

function aplatir(a) {
  const c = a.cible;
  return {
    cible: { cle: c.cle, compte: c.compte, noms: [...c.noms], profession: c.profession, role: c.role, fights: c.fights, ms: c.ms, min: c.min },
    profils: a.profils, deviation: a.deviation, axes: a.axes, echantillon: a.echantillon,
    // Fuites et forces sont aussi dans les catégories : leurs clés suffisent, dans leur ordre.
    fuites: a.fuites.map((e) => e.stat.cle), forces: a.forces.map((e) => e.stat.cle),
    categories: a.categories.map((x) => ({ ...x, evals: x.evals.map(plate) })),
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
  return { version: VERSION_RESULTATS, base: resumeBase(base), joueurs };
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
  const categories = a.categories.map((x) => ({ ...x, evals: pleines(x.evals) }));
  const parCle = new Map(categories.flatMap((x) => x.evals).map((e) => [e.stat.cle, e]));
  const retrouver = (cles) => cles.map((k) => parCle.get(k)).filter(Boolean);
  return { ...a, role: ROLES[a.cible.role], fuites: retrouver(a.fuites), forces: retrouver(a.forces), categories };
}
