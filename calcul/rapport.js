// JSON Elite Insights d'une soirée → le report. Fonction pure, champs décrits dans docs/METHODE.md.
import { noteCommandant } from './note.js';

// `empile` : EI donne des stacks moyens (sinon un % du temps).
export const BOONS = {
  stab: { id: 1122, empile: true }, resistance: { id: 26980 }, aegis: { id: 743 },
  might: { id: 740, empile: true }, fury: { id: 725 }, superspeed: { id: 5974 },
};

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

// Addon healing stats : soin et barrière donnés aux autres joueurs, par cible (index dans players). Sans l'addon, zéro.
const donne = (parCible, i, champ) => (parCible ?? []).reduce((a, c, k) => a + (k === i ? 0 : c[0][champ]), 0);

// Le squad face à l'ennemi, donné / reçu ; blocks : les coups ennemis qu'on bloque face aux nôtres qu'ils bloquent.
const FACE = {
  degats: (p) => [p.dpsAll[0].damage, p.defenses[0].damageTaken],
  strips: (p) => [p.support[0].boonStrips, p.defenses[0].boonStrips],
  cc: (p) => [p.statsAll[0].appliedCrowdControl, p.defenses[0].receivedCrowdControl],
  blocks: (p) => [p.defenses[0].blockedCount, p.statsAll[0].blocked],
};
const nouvelleFace = () => Object.fromEntries(Object.keys(FACE).map((k) => [k, { donnes: 0, recus: 0 }]));
const ajouteFace = (face, p) => {
  for (const [k, lire] of Object.entries(FACE)) {
    const [donne, recu] = lire(p);
    face[k].donnes += donne ?? 0;
    face[k].recus += recu ?? 0;
  }
};

function nouveauJoueur(p) {
  return {
    compte: p.account, nom: p.name, profession: p.profession, ms: 0,
    downContribution: 0, degats: 0, strips: 0, stripsDown: 0, cleanses: 0, blocks: 0, cc: 0, ccDown: 0, heal: 0, barriere: 0,
    distances: [], // [distance au tag, ms] par fight
    boons: Object.fromEntries(Object.keys(BOONS).map((k) => [k, 0])),
  };
}

export function rapport(fights) {
  const joueurs = new Map();
  const parCommandant = new Map(); // compte → ses fights à lui (un tag peut changer de main dans la soirée)
  let debut = Infinity, fin = -Infinity, morts = 0, downs = 0, downsEnnemis = 0, kills = 0;
  const face = nouvelleFace();

  for (const f of fights) {
    debut = Math.min(debut, instant(f.timeStartStd));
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

    for (const p of squad) {
      const ms = p.activeTimes[0];
      const j = joueurs.get(p.account) ?? nouveauJoueur(p);
      joueurs.set(p.account, j);
      Object.assign(j, { nom: p.name, profession: p.profession });
      j.ms += ms;
      j.downContribution += p.statsAll[0].downContribution;
      j.degats += p.dpsAll[0].damage;
      j.strips += p.support[0].boonStrips;
      j.stripsDown += p.support[0].boonStripDownContribution ?? 0;
      j.cleanses += p.support[0].condiCleanse;
      j.blocks += p.defenses[0].blockedCount;
      j.cc += p.statsAll[0].appliedCrowdControl ?? 0;
      j.ccDown += p.statsAll[0].appliedCrowdControlDownContribution ?? 0;
      for (const cible of tag ? [face, tag.squad] : [face]) ajouteFace(cible, p);
      j.heal += donne(p.extHealingStats?.outgoingHealingAllies, index.get(p), 'healing');
      j.barriere += donne(p.extBarrierStats?.outgoingBarrierAllies, index.get(p), 'barrier');
      if (cmd && p !== cmd && ms > 0) {
        j.distances.push([p.statsAll[0].distToCom, ms]);
        tag.distances.push([p.statsAll[0].distToCom, ms]);
      }
      // EI donne la génération moyenne par autre membre du squad : × autres membres × durée = secondes données.
      for (const [k, { id, empile }] of Object.entries(BOONS)) {
        j.boons[k] += (empile ? 1 : 0.01) * generation(p, id) * autres * (ms / 1000);
      }
    }
  }

  const liste = [...joueurs.values()].filter((j) => j.ms > 0);
  const ligne = (j, valeur, extra = {}) => ({ compte: j.compte, nom: j.nom, profession: j.profession, minutes: j.ms / MINUTE, valeur, ...extra });
  const parMinute = (champ, extra) => liste
    .map((j) => ligne(j, j[champ] / (j.ms / MINUTE), { total: j[champ], ...extra?.(j) }))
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
      ...noteCommandant({ kills, morts, downs, downsEnnemis, distanceMediane, squad: face }),
    },
    commandants,
    distance,
    // Efficacité : la part des dégâts qui a mis quelqu'un à terre.
    degats: parMinute('downContribution', (j) => ({ degatsTotaux: j.degats, efficacite: j.degats ? j.downContribution / j.degats : null })),
    strips: parMinute('strips', (j) => ({ stripsDown: j.stripsDown })),
    cleanses: parMinute('cleanses'),
    blocks: parMinute('blocks'),
    cc: parMinute('cc', (j) => ({ ccDown: j.ccDown })),
    // Un joueur seul pèse peu face à l'ennemi : ces chiffres se lisent en squad, donnés face à reçus.
    squad: face,
    // Seuls ceux qui ont l'addon ont un soin : les autres ne se classent pas.
    heal: parMinute('heal').filter((l) => l.total > 0),
    barriere: parMinute('barriere').filter((l) => l.total > 0),
    boons: Object.fromEntries(Object.keys(BOONS).map((k) => [k, liste
      .map((j) => ligne(j, j.boons[k] / (j.ms / MINUTE)))
      .sort((a, b) => b.valeur - a.valeur)])),
  };
}
