// Le rôle d'un joueur, deviné des chiffres : fight par fight dans son groupe, puis lissé sur sa soirée.
// Partagé par le report (rapport.js) et le Leak Finder (web/leak/).

// Les rôles d'un groupe opti (Xavier, 2026-12-03) : le commandant à part ; un main support (Firebrand, Luminary), un support
// secondaire (Paragon, Troubadour), un healer, deux DPS-strip (Spellbreaker, Necromancer) ; les autres DPS tapent.
export const ROLES = {
  commandant: { titre: 'Commander', pluriel: 'commanders' },
  stab: { titre: 'Main support', pluriel: 'main supports' },
  support: { titre: 'Secondary support', pluriel: 'secondary supports' },
  heal: { titre: 'Healer', pluriel: 'healers' },
  strip: { titre: 'Strip DPS', pluriel: 'strip DPS players' },
  dps: { titre: 'DPS', pluriel: 'DPS players' },
};

// Le rôle se lit fight par fight, dans son groupe : le plus soignant du groupe est le healer, le plus gros donneur de stab
// le main support (chacun s'il soigne plus qu'il ne stabilise, et inversement), puis un support secondaire si ses boons
// pèsent plus que ses dégâts ; le reste, DPS : strip ou non (STRIP).
// Un groupe mal rangé (deux healers) est rattrapé par les seuils « fort ». Échelles calées sur la soirée du 2 décembre :
// un healer ~20 000 heal et ~20 cleanses/min, une stab ~250 s/min, un DPS ~100 000 dégâts/min.
export const SEUILS_ROLES = { presenceMin: 30000, healFort: 0.7, healGroupe: 0.5, stabFort: 200, stabGroupe: 100, stripFort: 15 };
// Main support d'abord, même quand ils soignent beaucoup : leur soin est passif (Xavier, 2026-12-03, tant que la méta tient).
// Aucun autre rôle forcé : Troubadour healer ou support, Chrono et Revenant support ou DPS, les chiffres tranchent (Xavier, 2026-12-05).
const MAIN_SUPPORT = new Set(['Firebrand', 'Luminary']);
// Les DPS dont le strip est le job (Xavier, 2026-12-03) : jugés sur leurs strips même un soir où ils strippent peu, sinon
// la fuite deviendrait un rôle ; le Scourge aussi (Xavier, 2026-12-05 : plus méta, peu joué). Chrono, Mirage, Soulbeast strippent
// en bonus : DPS, sauf un build strip, lu à 15 strips/min (la médiane des strippers de la base est à 25–33 par fight ;
// Mirage et Reaper plafonnent vers 10 ; vérifié le 2026-12-05 : les autres DPS à 0,4–1,6 en médiane).
const STRIP = new Set(['Spellbreaker', 'Necromancer', 'Reaper', 'Scourge']);
const strippe = (j) => STRIP.has(j.profession) || j.strips / (j.ms / 60000) >= SEUILS_ROLES.stripFort;
const scores = (j) => {
  const m = j.ms / 60000;
  const boons = (j.aegis + j.protection + j.resistance + j.quickness + j.alacrity + j.fury + j.superspeed) / m / 300 + j.might / m / 1500;
  const heal = (j.heal ?? 0) / m / 20000 + j.cleanses / m / 20;
  return { heal, stab: j.stab / m, support: j.stab / m / 250 + boons + heal, dps: j.degats / m / 100000 };
};

// Les lignes d'un fight → Map(ligne → rôle) ; une présence de moins de 30 s ne dit rien (absente de la Map).
// Une ligne : ms, groupe, tag, degats, cleanses, heal (null sans l'addon dans le fight) et les boons donnés, en secondes.
export function rolesDuFight(joueurs) {
  const roles = new Map();
  const groupes = new Map();
  for (const j of joueurs) {
    if (j.tag) roles.set(j, 'commandant');
    else if (j.ms >= SEUILS_ROLES.presenceMin) groupes.set(j.groupe, [...(groupes.get(j.groupe) ?? []), { j, s: scores(j) }]);
  }
  const S = SEUILS_ROLES;
  for (const membres of groupes.values()) {
    const libres = () => membres.filter((x) => !roles.has(x.j));
    const meilleur = (cle) => libres().reduce((a, x) => (!a || x.s[cle] > a.s[cle] ? x : a), null);
    const stab = (x, st) => x.s.stab / 250 > x.s.dps && (x.s.stab >= S.stabFort || (x === st && x.s.stab >= S.stabGroupe));
    let st = meilleur('stab');
    for (const x of libres()) if (MAIN_SUPPORT.has(x.j.profession) && stab(x, st)) roles.set(x.j, 'stab');
    const h = meilleur('heal');
    for (const x of libres()) if (x.s.heal > x.s.dps && x.s.heal >= x.s.stab / 250 && (x.s.heal >= S.healFort || (x === h && x.s.heal >= S.healGroupe))) roles.set(x.j, 'heal');
    st = meilleur('stab');
    for (const x of libres()) if (stab(x, st)) roles.set(x.j, 'stab');
    for (const x of libres()) roles.set(x.j, x.s.support > x.s.dps ? 'support' : strippe(x.j) ? 'strip' : 'dps');
  }
  return roles;
}

// Un fight seul ment souvent (un DPS qui tape peu passe support, un Troubadour alterne stab et support) : un changement
// de rôle ne compte que s'il coupe la soirée en blocs nets : 10 min au moins dans le rôle du bloc, les trois quarts de son temps.
// Calé sur les soirées du 2 et du 3 décembre : les vrais changements (un Tempest DPS puis healer, un Druid passé Necro)
// passent, les alternances non ; à 5 min, un fight de 4 min où un Reaper tape peu faisait déjà un bloc « support ».
export const CHANGEMENT = { ms: 10 * 60000, purete: 0.75 };

// Les fights d'un joueur sur une soirée, dans l'ordre : [{ role, ms }] (role : celui de rolesDuFight, ou undefined)
// → le rôle tenu à chacun. Le commandant reste commandant ; une présence sans rôle prend celui du bloc d'avant (sinon
// d'après) ; sans aucun rôle lu, undefined.
export function rolesTenus(suite) {
  const lus = suite.map((x, i) => ({ ...x, i })).filter((x) => x.role && x.role !== 'commandant');
  const bilan = (xs) => {
    const ms = {};
    for (const x of xs) ms[x.role] = (ms[x.role] ?? 0) + x.ms;
    const [role, m] = Object.entries(ms).sort((a, b) => b[1] - a[1])[0];
    const total = xs.reduce((a, x) => a + x.ms, 0);
    return { role, tenu: m, net: m >= CHANGEMENT.ms && m >= CHANGEMENT.purete * total };
  };
  // La meilleure coupure en deux blocs nets de rôles différents, puis de même dans chaque bloc.
  const couper = (xs) => {
    let mieux = null;
    for (let k = 1; k < xs.length; k++) {
      const [a, b] = [bilan(xs.slice(0, k)), bilan(xs.slice(k))];
      if (a.net && b.net && a.role !== b.role && (!mieux || a.tenu + b.tenu > mieux.tenu)) mieux = { k, tenu: a.tenu + b.tenu };
    }
    return mieux ? [...couper(xs.slice(0, mieux.k)), ...couper(xs.slice(mieux.k))] : [xs];
  };
  const tenus = suite.map((x) => (x.role === 'commandant' ? 'commandant' : undefined));
  if (!lus.length) return tenus;
  for (const bloc of couper(lus)) {
    const { role } = bilan(bloc);
    for (const x of bloc) tenus[x.i] = role;
  }
  let avant;
  for (let i = 0; i < suite.length; i++) {
    if (suite[i].role === 'commandant') continue;
    if (tenus[i]) avant = tenus[i];
    else tenus[i] = avant;
  }
  const premier = tenus.find((r) => r && r !== 'commandant');
  return tenus.map((r) => r ?? premier);
}
