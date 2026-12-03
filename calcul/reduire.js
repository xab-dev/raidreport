// Un JSON Elite Insights (1 à 90 Mo) réduit aux seuls champs que lit rapport.js.
import { BOONS, instant, rapport } from './rapport.js';

const ids = new Set(Object.values(BOONS).map((b) => b.id));
const garde = (o, cles) => Object.fromEntries(cles.map((k) => [k, o[k]]));

// Le JSON vient de n'importe qui : seuls ces champs sont du texte, court (un compte GW2 tient en ~32 caractères) ;
// tout le reste est un nombre fini ou un booléen.
const TEXTES = new Set(['account', 'name', 'profession', 'timeStartStd', 'timeEndStd']);
const TEXTE_MAX = 64;

function verifier(v, cle) {
  if (v === undefined || v === null || typeof v === 'boolean') return;
  if (typeof v === 'number' && Number.isFinite(v)) return;
  if (typeof v === 'string' && TEXTES.has(cle) && v.length <= TEXTE_MAX) return;
  if (Array.isArray(v)) return v.forEach((x) => verifier(x, cle));
  if (typeof v === 'object') return Object.entries(v).forEach(([k, x]) => verifier(x, k));
  throw new Error(`unexpected value in "${cle}"`);
}

// `renomme(p)` → { account, name } : l'outil des fixtures y anonymise les joueurs.
export function reduire(j, renomme = (p) => ({ account: p.account, name: p.name })) {
  const r = {
    ...garde(j, ['timeStartStd', 'timeEndStd', 'durationMS']),
    players: j.players.map((p) => ({
      ...renomme(p),
      ...garde(p, ['profession', 'group', 'hasCommanderTag', 'notInSquad', 'activeTimes']),
      dpsAll: [garde(p.dpsAll[0], ['damage'])],
      statsAll: [garde(p.statsAll[0], ['distToCom', 'downContribution', 'appliedCrowdControl', 'appliedCrowdControlDownContribution', 'blocked'])],
      support: [garde(p.support[0], ['boonStrips', 'boonStripDownContribution', 'condiCleanse'])],
      defenses: [garde(p.defenses[0], ['blockedCount', 'deadCount', 'downCount', 'receivedCrowdControl', 'boonStrips', 'damageTaken'])],
      ...(p.extHealingStats && { extHealingStats: { outgoingHealingAllies: p.extHealingStats.outgoingHealingAllies.map((c) => [garde(c[0], ['healing'])]) } }),
      ...(p.extBarrierStats && { extBarrierStats: { outgoingBarrierAllies: p.extBarrierStats.outgoingBarrierAllies.map((c) => [garde(c[0], ['barrier'])]) } }),
      ...(p.squadBuffs && { squadBuffs: p.squadBuffs.filter((b) => ids.has(b.id)).map((b) => ({ id: b.id, buffData: [garde(b.buffData[0], ['generation'])] })) }),
    })),
    targets: j.targets.map((t) => ({
      ...garde(t, ['enemyPlayer', 'isFake']),
      defenses: [garde(t.defenses[0], ['downCount', 'deadCount'])],
    })),
  };
  verifier(r, '');
  for (const p of r.players) if (typeof p.account !== 'string' || typeof p.name !== 'string') throw new Error('a player has no name');
  for (const d of [r.timeStartStd, r.timeEndStd]) if (typeof d !== 'string' || !Number.isFinite(instant(d))) throw new Error('no fight date');
  rapport([r]); // un champ manquant casse ici, sur ce fight seul, et non sur la soirée entière
  return r;
}
