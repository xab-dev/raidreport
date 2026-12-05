// JSON Elite Insights d'une soirée → le report. Fonction pure, champs décrits dans docs/METHODE.md.
import { noteCommandant } from './note.js';
import { rolesDuFight, rolesTenus } from './roles.js';

// `empile` : EI donne des stacks moyens (sinon un % du temps).
export const BOONS = {
  stab: { id: 1122, empile: true }, resistance: { id: 26980 }, aegis: { id: 743 },
  might: { id: 740, empile: true }, fury: { id: 725 }, superspeed: { id: 5974 },
};
// Hors classements : le rôle (roles.js) et le Leak Finder les lisent aussi.
export const BOONS_SUPPORT = { protection: 717, quickness: 1187, alacrity: 30328 };

const MINUTE = 60000;
export const SOIREE_MS = 12 * 3600e3; // une soirée tient en 12 h (un raid qui passe minuit reste entier)

// Médiane, pas moyenne : un mort qui revient du spawn (jusqu'à 35 000 unités) ne fait pas d'un fight raté une soirée loin du tag.
export const medianePonderee = (paires) => {
  let reste = paires.reduce((a, [, poids]) => a + poids, 0) / 2;
  return [...paires].sort((a, b) => a[0] - b[0]).find(([, poids]) => (reste -= poids) <= 0)?.[0] ?? null;
};

// "2026-12-02 17:04:14 +01:00" → ms
export const instant = (std) => Date.parse(std.replace(' ', 'T').replace(' ', ''));

const generation = (p, id) => p.squadBuffs?.find((b) => b.id === id)?.buffData[0].generation ?? 0;
// EI donne la génération moyenne par autre membre du squad, rapportée à la durée du fight (pas au temps du donneur) :
// × autres membres × durée du fight = secondes données (vérifié le 2026-12-05 contre ce que chaque receveur dit avoir reçu).
export const secondesDonnees = (p, id, empile, autres, dureeMs) => (empile ? 1 : 0.01) * generation(p, id) * autres * (dureeMs / 1000);

// Addon healing stats : soin et barrière donnés aux autres joueurs, par cible (index dans players). Sans l'addon, zéro.
const donne = (parCible, i, champ) => (parCible ?? []).reduce((a, c, k) => a + (k === i ? 0 : c[0][champ]), 0);

// Damage mitigated (Xavier, 2026-12-04) : les coups bloqués, esquivés ou pris invulnérable, comptés ;
// `defenses` pour les coups reçus, `statsAll` pour les nôtres.
const compte = (o, cles) => cles.reduce((a, k) => a + (o[k] ?? 0), 0);
const mitiges = (d) => compte(d, ['blockedCount', 'evadedCount', 'invulnedCount']);
// Le squad face à l'ennemi, donné / reçu ; mitigation : les coups ennemis qu'on évite face aux nôtres qu'ils évitent.
const FACE = {
  degats: (p) => [p.dpsAll[0].damage, p.defenses[0].damageTaken],
  strips: (p) => [p.support[0].boonStrips, p.defenses[0].boonStrips],
  cc: (p) => [p.statsAll[0].appliedCrowdControl, p.defenses[0].receivedCrowdControl],
  mitigation: (p) => [mitiges(p.defenses[0]), compte(p.statsAll[0], ['blocked', 'evaded', 'invulned'])],
};
// Un spike : le plus gros total en 3 secondes, le temps d'une bombe (un pic d'une seconde se coupe souvent entre deux
// cases d'EI) ; d'un joueur au report, du squad dans la section Team. `series` : des cumuls seconde par seconde (`damage1S` d'EI).
export const SPIKE_S = 3;
export function spike(series) {
  const n = Math.max(0, ...series.map((s) => s.length));
  const a = (s, t) => s[Math.min(t, s.length - 1)] ?? 0;
  let meilleur = null;
  for (let t = 0; t + SPIKE_S < n; t++) {
    const valeur = series.reduce((x, s) => x + a(s, t + SPIKE_S) - a(s, t), 0);
    if (valeur > (meilleur?.valeur ?? 0)) meilleur = { valeur, seconde: t };
  }
  return meilleur;
}
// Un log sans les séries (réduit avant le 2026-12-05, reduire.js) n'a pas de spike.
const pic = (serie) => spike([serie ?? []])?.valeur ?? null;
const record = (parts, champ) => Math.max(0, ...parts.map((x) => x[champ] ?? 0)) || null;

export const nouvelleFace = () => Object.fromEntries(Object.keys(FACE).map((k) => [k, { donnes: 0, recus: 0 }]));
export const ajouteFace = (face, p) => {
  for (const [k, lire] of Object.entries(FACE)) {
    const [donne, recu] = lire(p);
    face[k].donnes += donne ?? 0;
    face[k].recus += recu ?? 0;
  }
};

// Ce que fait chaque rôle tenu (roles.js). Un joueur qui a changé de rôle dans la soirée ne compte dans un classement
// que ses fights du rôle qui le fait (Xavier, 2026-12-03) ; `comme` s'affiche (« 11 min as healer »).
// Sans fight de ce rôle, ou sans changement, tous ses fights comptent.
const METIERS = [
  { comme: 'DPS', roles: ['strip', 'dps'], champs: ['downContribution', 'strips', 'cc'] },
  { comme: 'healer', roles: ['heal'], champs: ['heal', 'barriere', 'cleanses'] },
  { comme: 'support', roles: ['stab', 'support'], champs: Object.keys(BOONS) },
];
function sesFights(j, champ) {
  const m = METIERS.find((x) => x.champs.includes(champ));
  if (!m) return { parts: j.parts };
  const dedans = j.parts.filter((x) => m.roles.includes(x.tenu));
  const ailleurs = j.parts.some((x) => x.tenu && x.tenu !== 'commandant' && !m.roles.includes(x.tenu));
  return dedans.length && ailleurs ? { parts: dedans, role: m.comme } : { parts: j.parts };
}
const somme = (parts, champ) => parts.reduce((a, x) => a + (x[champ] ?? 0), 0);

export function rapport(fights) {
  const joueurs = new Map();
  const parCommandant = new Map(); // compte → ses fights à lui (un tag peut changer de main dans la soirée)
  let debut = Infinity, fin = -Infinity, morts = 0, downs = 0, downsEnnemis = 0, kills = 0;
  let gagnes = 0, perdus = 0, ennemisVus = 0, presents = 0;
  const face = nouvelleFace();

  for (const f of fights) {
    const t0 = instant(f.timeStartStd);
    debut = Math.min(debut, t0);
    fin = Math.max(fin, instant(f.timeEndStd));
    // Côté ennemi : le `killed` du squad compte aussi les PNJ.
    const ennemis = f.targets.filter((t) => t.enemyPlayer && !t.isFake);
    const fk = ennemis.reduce((a, t) => a + t.defenses[0].deadCount, 0);
    const fd = ennemis.reduce((a, t) => a + t.defenses[0].downCount, 0);
    kills += fk;
    downsEnnemis += fd;
    const squad = f.players.filter((p) => !p.notInSquad);
    const index = new Map(f.players.map((p, i) => [p, i]));
    const autres = squad.length - 1;
    const cmd = squad.find((p) => p.hasCommanderTag);
    const fm = squad.reduce((a, p) => a + p.defenses[0].deadCount, 0);
    const fdn = squad.reduce((a, p) => a + p.defenses[0].downCount, 0);
    morts += fm;
    downs += fdn;
    // Un fight gagné : plus d'ennemis tués que de morts chez nous ; à égalité (0 à 0 compris), ni l'un ni l'autre.
    if (fk > fm) gagnes++;
    else if (fk < fm) perdus++;
    // La taille : les joueurs ennemis vus dans le log, face aux nôtres présents.
    ennemisVus += ennemis.length;
    presents += squad.filter((p) => p.activeTimes[0] > 0).length;
    let tag = null;
    if (cmd) {
      tag = parCommandant.get(cmd.account) ?? { compte: cmd.account, fights: 0, ms: 0, kills: 0, morts: 0, downs: 0, downsEnnemis: 0, distances: [], squad: nouvelleFace() };
      parCommandant.set(cmd.account, tag);
      Object.assign(tag, { nom: cmd.name, profession: cmd.profession });
      tag.fights++;
      tag.ms += f.durationMS;
      tag.kills += fk;
      tag.morts += fm;
      tag.downs += fdn;
      tag.downsEnnemis += fd;
    }

    // Ce que chacun a fait ce fight-là ; son rôle se lit sur tout le groupe (roles.js), le soin y est inconnu sans l'addon.
    const addon = squad.some((p) => p.extHealingStats);
    const parts = squad.map((p) => {
      const ms = p.activeTimes[0];
      return {
        debut: t0, profession: p.profession, ms,
        downContribution: p.statsAll[0].downContribution, degats: p.dpsAll[0].damage,
        strips: p.support[0].boonStrips, stripsDown: p.support[0].boonStripDownContribution ?? 0,
        cleanses: p.support[0].condiCleanse, mitigation: mitiges(p.defenses[0]),
        cc: p.statsAll[0].appliedCrowdControl ?? 0, ccDown: p.statsAll[0].appliedCrowdControlDownContribution ?? 0,
        // Sans l'addon dans le fight, le soin est inconnu, pas nul : ces minutes-là ne comptent pas dans son ratio.
        heal: addon ? donne(p.extHealingStats?.outgoingHealingAllies, index.get(p), 'healing') : null,
        barriere: addon ? donne(p.extBarrierStats?.outgoingBarrierAllies, index.get(p), 'barrier') : null,
        spikeDegats: pic(p.degatsSurJoueurs1S?.[0]), spikeSoin: pic(p.soinAllies1S?.[0]),
        ...Object.fromEntries(Object.entries(BOONS).map(([k, { id, empile }]) => [k, secondesDonnees(p, id, empile, autres, f.durationMS)])),
      };
    });
    const entrees = squad.map((p, i) => ({
      ...parts[i], groupe: p.group, tag: Boolean(p.hasCommanderTag),
      ...Object.fromEntries(Object.entries(BOONS_SUPPORT).map(([k, id]) => [k, secondesDonnees(p, id, false, autres, f.durationMS)])),
    }));
    const roles = rolesDuFight(entrees);

    squad.forEach((p, i) => {
      const ms = p.activeTimes[0];
      const j = joueurs.get(p.account) ?? { compte: p.account, ms: 0, distances: [], parts: [] }; // distances : [distance au tag, ms] par fight
      joueurs.set(p.account, j);
      Object.assign(j, { nom: p.name, profession: p.profession });
      j.ms += ms;
      j.parts.push({ ...parts[i], role: roles.get(entrees[i]) });
      for (const cible of tag ? [face, tag.squad] : [face]) ajouteFace(cible, p);
      if (cmd && p !== cmd && ms > 0) {
        j.distances.push([p.statsAll[0].distToCom, ms]);
        tag.distances.push([p.statsAll[0].distToCom, ms]);
      }
    });
  }

  const liste = [...joueurs.values()].filter((j) => j.ms > 0);
  for (const j of liste) {
    j.parts.sort((a, b) => a.debut - b.debut);
    rolesTenus(j.parts).forEach((r, i) => (j.parts[i].tenu = r));
  }
  const ligne = (j, valeur, extra = {}) => ({ compte: j.compte, nom: j.nom, profession: j.profession, minutes: j.ms / MINUTE, valeur, ...extra });
  const parMinute = (champ, extra) => liste
    .map((j) => {
      const { parts: tous, role } = sesFights(j, champ);
      const parts = tous.filter((x) => x[champ] !== null); // le soin d'un fight sans l'addon
      const minutes = somme(parts, 'ms') / MINUTE;
      const total = somme(parts, champ);
      return { compte: j.compte, nom: j.nom, profession: role ? tous.at(-1).profession : j.profession, minutes, valeur: minutes ? total / minutes : 0, total,
        ...(role && { role }), ...extra?.(parts) };
    })
    .sort((a, b) => b.valeur - a.valeur);

  const bilanTag = ({ distances, ...t }) => {
    const distanceMediane = medianePonderee(distances);
    return { ...t, kd: t.morts ? t.kills / t.morts : null, distanceMediane, ...noteCommandant({ ...t, distanceMediane }) };
  };
  // Le commandant de la soirée : celui qui a tenu le tag le plus longtemps. Les autres se classent à la note.
  const c = [...parCommandant.values()].sort((a, b) => b.ms - a.ms)[0];
  const commandants = [...parCommandant.values()]
    .map(bilanTag)
    .sort((a, b) => b.note - a.note || b.ms - a.ms);
  const distance = liste.filter((j) => j.distances.length)
    .map((j) => ligne(j, medianePonderee(j.distances)))
    .sort((a, b) => a.valeur - b.valeur);
  const distanceMediane = medianePonderee(liste.flatMap((j) => j.distances));

  return {
    debut,
    commandant: {
      nom: c?.nom ?? null, profession: c?.profession ?? null,
      fights: fights.length, dureeMs: fin - debut,
      kills, morts, kd: morts ? kills / morts : null,
      downsNonAcheves: Math.max(0, downsEnnemis - kills),
      gagnes, perdus, ennemisMoyens: ennemisVus / fights.length, squadMoyen: presents / fights.length,
      ...noteCommandant({ kills, morts, downs, downsEnnemis, distanceMediane, squad: face }),
    },
    commandants,
    distance,
    degats: parMinute('downContribution', (ps) => ({ degatsTotaux: somme(ps, 'degats'), spike: record(ps, 'spikeDegats') })),
    strips: parMinute('strips', (ps) => ({ stripsDown: somme(ps, 'stripsDown') })),
    cleanses: parMinute('cleanses'),
    mitigation: parMinute('mitigation'),
    cc: parMinute('cc', (ps) => ({ ccDown: somme(ps, 'ccDown') })),
    // Un joueur seul pèse peu face à l'ennemi : ces chiffres se lisent en squad, donnés face à reçus.
    squad: face,
    // Seuls ceux qui ont l'addon ont un soin : les autres ne se classent pas.
    heal: parMinute('heal', (ps) => ({ spike: record(ps, 'spikeSoin') })).filter((l) => l.total > 0),
    barriere: parMinute('barriere').filter((l) => l.total > 0),
    boons: Object.fromEntries(Object.keys(BOONS).map((k) => [k, parMinute(k)])),
  };
}
