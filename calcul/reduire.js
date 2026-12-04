// Un JSON Elite Insights (1 à 90 Mo) réduit aux seuls champs que lisent rapport.js et le Leak Finder.
import { BOONS, BOONS_SUPPORT, instant, rapport } from './rapport.js';

// Le Leak Finder (web/leak/) lit aussi la stab sur soi (être dans la stab, c'est être dans le pack).
export { BOONS_SUPPORT };
export const STAB = BOONS.stab.id;
const ids = new Set([...Object.values(BOONS).map((b) => b.id), ...Object.values(BOONS_SUPPORT)]);
// Les compétences dont le Leak Finder lit l'heure (`rotation` d'EI, en français ou en anglais selon le log : on lit l'id).
export const SORTS = { puitsCorruption: 10545 };
const sorts = new Set(Object.values(SORTS));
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

// Les heures des downs et des morts (combat replay d'EI) : qui tombe le premier, pour la section Team du Leak Finder.
const replay = (x) => x.combatReplayData && { combatReplayData: garde(x.combatReplayData, ['start', 'down', 'dead']) };

// `renomme(p)` → { account, name } : l'outil des fixtures y anonymise les joueurs.
export function reduire(j, renomme = (p) => ({ account: p.account, name: p.name })) {
  const r = {
    ...garde(j, ['timeStartStd', 'timeEndStd', 'durationMS', 'triggerID']),
    players: j.players.map((p) => ({
      ...renomme(p),
      ...garde(p, ['profession', 'group', 'hasCommanderTag', 'notInSquad', 'activeTimes']),
      dpsAll: [garde(p.dpsAll[0], ['damage'])],
      statsAll: [garde(p.statsAll[0], ['distToCom', 'stackDist', 'downContribution', 'appliedCrowdControl', 'appliedCrowdControlDownContribution',
        'blocked', 'evaded', 'invulned', 'againstDownedDamage', 'killed', 'downed', 'interrupts'])],
      support: [garde(p.support[0], ['boonStrips', 'boonStripDownContribution', 'condiCleanse', 'resurrects', 'resurrectTime'])],
      defenses: [garde(p.defenses[0], ['blockedCount', 'deadCount', 'downCount', 'receivedCrowdControl', 'boonStrips', 'damageTaken',
        'dodgeCount', 'evadedCount', 'invulnedCount', 'downDuration', 'deadDuration'])],
      ...(p.rotation && { rotation: p.rotation.filter((r) => sorts.has(r.id)).map((r) => ({ id: r.id, skills: r.skills.map((s) => garde(s, ['castTime'])) })) }),
      ...(p.buffUptimes && { buffUptimes: p.buffUptimes.filter((b) => b.id === STAB).map((b) => ({ id: b.id, buffData: [garde(b.buffData[0], ['uptime'])] })) }),
      // Les spikes : dégâts et soin cumulés seconde par seconde, pour le squad seulement (~50 Ko par fight).
      ...(!p.notInSquad && p.damage1S && { damage1S: [p.damage1S[0]] }),
      ...(!p.notInSquad && replay(p)),
      ...(p.extHealingStats && { extHealingStats: { outgoingHealingAllies: p.extHealingStats.outgoingHealingAllies.map((c) => [garde(c[0], ['healing'])]),
        ...(!p.notInSquad && p.extHealingStats.healing1S && { healing1S: [p.extHealingStats.healing1S[0]] }) } }),
      ...(p.extBarrierStats && { extBarrierStats: { outgoingBarrierAllies: p.extBarrierStats.outgoingBarrierAllies.map((c) => [garde(c[0], ['barrier'])]) } }),
      ...(p.squadBuffs && { squadBuffs: p.squadBuffs.filter((b) => ids.has(b.id)).map((b) => ({ id: b.id, buffData: [garde(b.buffData[0], ['generation'])] })) }),
    })),
    targets: j.targets.map((t) => ({
      ...garde(t, ['enemyPlayer', 'isFake']),
      defenses: [garde(t.defenses[0], ['downCount', 'deadCount'])],
      ...(t.enemyPlayer && replay(t)),
    })),
  };
  verifier(r, '');
  for (const p of r.players) if (typeof p.account !== 'string' || typeof p.name !== 'string') throw new Error('a player has no name');
  for (const d of [r.timeStartStd, r.timeEndStd]) if (typeof d !== 'string' || !Number.isFinite(instant(d))) throw new Error('no fight date');
  rapport([r]); // un champ manquant casse ici, sur ce fight seul, et non sur la soirée entière
  return r;
}
