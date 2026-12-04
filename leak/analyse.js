// La base → l'analyse d'un joueur : ses stats face à celles des joueurs du même rôle, ses fuites, ses forces.
// Fonction pure : la page (leak.js) et les tests la partagent.
import { medianePonderee } from '../calcul/rapport.js';
import { rolesTenus } from '../calcul/roles.js';
import { AXES, CATEGORIES, NIVEAUX, ROLES, rolesDuFight, SEUILS, STATS } from './stats.js';
import { THEORIE } from './theorie.js';

const MINUTE = 60000;
const SOMMES = ['ms', 'msTag', 'degats', 'downContribution', 'surDowns', 'strips', 'stripsDown', 'cc', 'ccDown', 'cleanses', 'res',
  'stab', 'aegis', 'resistance', 'might', 'fury', 'superspeed', 'protection', 'quickness', 'alacrity',
  'morts', 'downs', 'degatsRecus', 'esquives', 'blocks', 'puits', 'puitsSync', 'puitsSeuls', 'puitsDecales', 'degatsBurst', 'degatsSerie'];
const FACE_SQUAD = ['morts', 'downs', 'degatsRecus'];

// La valeur d'une stat chez un profil : undefined si elle ne le concerne pas, null si l'échantillon est trop mince.
export function valeurDe(s, q) {
  if (s.applicable && !s.applicable(q)) return undefined;
  const assez = s.assez ? s.assez(q) : (s.minutes ?? ((x) => x.min))(q) >= SEUILS.minutesStat;
  return assez ? s.valeur(q) : null;
}

// Une soirée qui passe minuit reste la même nuit.
export const nuit = (debut) => new Date(debut - 6 * 3600e3).toISOString().slice(0, 10);
export const resumeBase = (base) => ({
  fights: base.fights.length,
  nuits: new Set(base.fights.map((f) => nuit(f.debut))).size,
  joueurs: new Set(base.fights.flatMap((f) => f.joueurs.map((j) => j.compte))).size,
});

// Le rôle tenu à chaque ligne de la base : lu fight par fight, lissé sur tous les fights du joueur sur ce perso (roles.js).
// Pas nuit par nuit : une nuit bruitée (un DPS lu support un fight sur deux) prendrait tout entière le rôle du bruit.
// Pas d'un perso à l'autre : un Paragon joué après une heure de Spellbreaker prendrait son rôle de strip.
function rolesDeLaBase(base) {
  const suites = new Map();
  for (const f of base.fights) {
    const roles = rolesDuFight(f.joueurs);
    for (const j of f.joueurs) {
      const cle = `${j.compte}|${j.profession}`;
      if (!suites.has(cle)) suites.set(cle, []);
      suites.get(cle).push({ j, role: roles.get(j), ms: j.ms });
    }
  }
  const tenus = new Map();
  for (const suite of suites.values()) rolesTenus(suite).forEach((r, i) => tenus.set(suite[i].j, r ?? 'dps'));
  return tenus;
}

// Un profil : un compte sur une profession dans un rôle, toutes soirées confondues. Un joueur qui passe healer
// en cours de soirée a deux profils (« Tempest · Healer », « Tempest · DPS »), chacun jugé dans son rôle.
export function profils(base) {
  const parCle = new Map();
  const tenus = rolesDeLaBase(base);
  for (const f of base.fights) {
    const total = Object.fromEntries(['ms', ...FACE_SQUAD].map((k) => [k, f.joueurs.reduce((a, j) => a + j[k], 0)]));
    for (const j of f.joueurs) {
      const role = tenus.get(j);
      const cle = `${j.compte}|${j.profession}|${role}`;
      const p = parCle.get(cle) ?? { cle, compte: j.compte, profession: j.profession, role, noms: new Set(), fights: 0, nuits: new Set(),
        msHeal: 0, msSerie: 0, heal: 0, barriere: 0, stabSurSoi: 0, distances: [], ...Object.fromEntries(SOMMES.map((k) => [k, 0])),
        ...Object.fromEntries(FACE_SQUAD.map((k) => [`${k}Squad`, 0])) };
      // Ce qu'il aurait eu au rythme des autres membres du fight, lui exclu.
      const autres = total.ms - j.ms;
      if (autres > 0) for (const k of FACE_SQUAD) p[`${k}Squad`] += ((total[k] - j[k]) / autres) * j.ms;
      parCle.set(cle, p);
      p.noms.add(j.nom);
      p.fights++;
      p.nuits.add(nuit(f.debut));
      for (const k of SOMMES) p[k] += j[k] ?? 0;
      if (j.heal !== null) Object.assign(p, { msHeal: p.msHeal + j.ms, heal: p.heal + j.heal, barriere: p.barriere + j.barriere });
      if (j.degatsSerie) p.msSerie += j.ms; // un vieux log partagé n'a pas la série seconde par seconde
      if (j.msTag) p.distances.push([j.dist, j.msTag]);
      p.stabSurSoi += j.stabSurSoi * j.ms;
    }
  }
  return [...parCle.values()].filter((p) => p.ms > 0).map((p) => {
    const q = { ...p, min: p.ms / MINUTE, minTag: p.msTag / MINUTE, minHeal: p.msHeal / MINUTE, minSerie: p.msSerie / MINUTE,
      dist: medianePonderee(p.distances), stabSurSoi: p.stabSurSoi / p.ms };
    q.valeurs = Object.fromEntries(STATS.map((s) => [s.cle, valeurDe(s, q)]));
    return q;
  });
}

// Quantile à interpolation linéaire, sur des valeurs triées.
const quantile = (tri, q) => {
  const i = (tri.length - 1) * q;
  const bas = Math.floor(i);
  return tri[bas] + (tri[Math.min(bas + 1, tri.length - 1)] - tri[bas]) * (i - bas);
};

// La bande visée : écrite dans theorie.js, sinon tirée des autres joueurs du même rôle (de la même profession s'ils sont assez).
// Une équipe (equipe.js) n'a pas de profession : elle se compare aux squads des autres commandants.
function reference(tous, cible, stat) {
  const ecrite = THEORIE[`${cible.profession}/${cible.role}`]?.[stat.cle] ?? THEORIE[cible.role]?.[stat.cle];
  if (ecrite) return { bande: ecrite, mediane: (ecrite[0] + ecrite[1]) / 2, nom: 'our theory', n: null };
  const pairs = tous.filter((q) => q !== cible && q.role === cible.role && q.valeurs[stat.cle] != null);
  const metier = cible.profession ? pairs.filter((q) => q.profession === cible.profession) : [];
  const groupe = metier.length >= SEUILS.referenceMin ? metier : pairs;
  if (groupe.length < SEUILS.referenceMin) return null;
  const tri = groupe.map((q) => q.valeurs[stat.cle]).sort((a, b) => a - b);
  const role = ROLES[cible.role].pluriel;
  return {
    bande: SEUILS.bande.map((x) => quantile(tri, x)), mediane: quantile(tri, 0.5), n: groupe.length,
    nom: groupe === metier ? `${cible.profession} ${role}` : `other ${role}`,
    ...(!cible.profession && { quoi: 'squads' }),
  };
}

export function evaluer(tous, cible, stat) {
  const base = { stat, poids: stat.poids[cible.role], valeur: cible.valeurs[stat.cle], detail: stat.detail?.(cible) ?? null };
  if (base.valeur === null) return { ...base, etat: 'inconnu', raison: stat.assez ? 'Too few to judge yet' : 'Not enough minutes' };
  const ref = reference(tous, cible, stat);
  if (!ref) return { ...base, etat: 'inconnu', raison: `Not enough ${cible.profession ? 'players' : 'squads'} to compare` };
  const [bas, haut] = ref.bande;
  // Une stat que la moitié du rôle ne donne pas ne dit rien de ce rôle : le moindre gramme serait une force.
  if (stat.sens > 0 && ref.mediane <= 0) return { ...base, etat: 'inconnu', raison: `Most ${ref.quoi ?? 'players'} here don’t give it` };
  // L'écart se compte en largeurs de bande ; une bande nulle (tous à zéro) prend un dixième de la médiane.
  const largeur = Math.max(haut - bas, Math.abs(ref.mediane) * 0.1, 1e-9);
  const v = base.valeur;
  const [mauvais, bon] = stat.sens > 0 ? [(bas - v) / largeur, (v - haut) / largeur] : [(v - haut) / largeur, (bas - v) / largeur];
  const etat = mauvais > 0 ? 'fuite' : bon > 0 ? 'force' : 'ok';
  return {
    ...base, ref, etat, ecart: Math.max(mauvais, bon, 0), z: (v - ref.mediane) / largeur,
    gravite: etat === 'fuite' ? (mauvais >= SEUILS.critique ? 'critical' : 'important') : null,
    cout: etat === 'fuite' ? base.poids * Math.min(mauvais, SEUILS.ecartMax) : 0,
  };
}

const niveau = (x) => NIVEAUX[SEUILS.deviation.filter((s) => x >= s).length];
export function deviation(evals) {
  const lus = evals.filter((e) => e.etat !== 'inconnu');
  if (!lus.length) return null;
  const valeur = lus.reduce((a, e) => a + e.cout, 0) / lus.reduce((a, e) => a + e.poids, 0);
  return { valeur, niveau: niveau(valeur), lus: lus.length };
}

// Un axe : la moyenne des écarts à la médiane de ses stats, orientés vers sa droite. Sans stat lue, rien.
// Chaque écart est borné : une bande étroite ferait d'une seule stat tout l'axe.
const borne = (x) => Math.max(-SEUILS.ecartMax, Math.min(SEUILS.ecartMax, x));
function axe(a, evals) {
  const lus = evals.filter((e) => e.etat !== 'inconnu' && a.stats[e.stat.cle]);
  if (!lus.length) return { ...a, position: null };
  return { ...a, position: lus.reduce((s, e) => s + a.stats[e.stat.cle] * borne(e.z), 0) / lus.length, lus: lus.length };
}

// Un nom tapé → le compte. Personnage, compte, ou compte sans son numéro ; la casse ne compte pas.
export function trouver(base, texte) {
  const t = texte.trim().toLowerCase();
  if (!t) return null;
  for (const f of base.fights) {
    for (const j of f.joueurs) {
      const compte = j.compte.toLowerCase();
      if (j.nom.toLowerCase() === t || compte === t || compte.replace(/\.\d{4}$/, '') === t) return j.compte;
    }
  }
  return null;
}

// L'analyse d'un compte, sur son profil le plus joué (ou celui demandé, par sa clé).
export function analyse(base, compte, cle = null) {
  const tous = profils(base);
  const siens = tous.filter((p) => p.compte === compte).sort((a, b) => b.ms - a.ms);
  const cible = siens.find((p) => p.cle === cle) ?? siens[0];
  if (!cible) return null;
  const evals = STATS.filter((s) => s.poids[cible.role] && cible.valeurs[s.cle] !== undefined).map((s) => evaluer(tous, cible, s));
  const parCout = (a, b) => b.cout - a.cout || b.ecart - a.ecart;
  return {
    // Un profil joué quelques minutes (un changement de perso) n'a rien à montrer.
    cible, profils: siens.filter((p) => p === cible || p.min >= SEUILS.minutesStat).map((p) => ({ cle: p.cle, profession: p.profession, min: p.min, role: p.role })),
    role: ROLES[cible.role],
    deviation: deviation(evals),
    axes: AXES.map((a) => axe(a, evals)),
    fuites: evals.filter((e) => e.etat === 'fuite').sort(parCout),
    forces: evals.filter((e) => e.etat === 'force').sort((a, b) => b.ecart * b.poids - a.ecart * a.poids),
    categories: Object.entries(CATEGORIES).map(([cle, titre]) => {
      const siennes = evals.filter((e) => e.stat.categorie === cle);
      return { cle, titre, evals: siennes, deviation: deviation(siennes) };
    }).filter((c) => c.evals.length),
    echantillon: {
      minutes: cible.min, fights: cible.fights, nuits: cible.nuits.size,
      limite: cible.min < SEUILS.minutesMin, reco: cible.min < SEUILS.minutesReco,
      base: resumeBase(base),
    },
  };
}
