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

// Les séries des spikes et de la synchro, cumulées seconde par seconde, pour le squad seulement (~50 Ko par fight).
// `damage1S` et `healing1S` d'EI comptent aussi les clones, les familiers et le soin sur soi (20 à 40 % d'un spike de
// dégâts, vu le 2026-12-05) : on garde les dégâts sur les joueurs ennemis et le soin donné aux autres.
// Un fight déjà réduit (partagé, relu) n'a plus les séries d'EI : il garde les siennes.
// Le JSON vient de n'importe qui : une série est un vrai tableau de nombres, une case par seconde du fight au plus,
// vérifié avant d'être lu (un `{ length: 1e9 }` ferait tourner la base des heures). Sinon, pas de série.
const sure = (s, max) => (Array.isArray(s) && s.length <= max && s.every(Number.isFinite) ? s : null);
// Des cumuls : une série plus courte garde sa dernière valeur.
const somme1S = (series) => Array.from({ length: Math.max(0, ...series.map((s) => s.length)) },
  (_, t) => series.reduce((a, s) => a + (s[Math.min(t, s.length - 1)] ?? 0), 0));
function series(p, i, j) {
  if (p.notInSquad) return {};
  const max = Number.isFinite(j.durationMS) ? j.durationMS / 1000 + 2 : 0;
  const lire = (liste) => {
    const lues = liste.map((s) => sure(s, max));
    return lues.every(Boolean) ? [somme1S(lues)] : undefined;
  };
  const ennemis = j.targets.flatMap((t, k) => (t.enemyPlayer && !t.isFake ? [k] : []));
  const cibles = p.targetDamage1S, allies = p.extHealingStats?.alliedHealing1S;
  return {
    degatsSurJoueurs1S: Array.isArray(cibles) ? lire(ennemis.map((k) => cibles[k]?.[0] ?? [])) : lire([p.degatsSurJoueurs1S?.[0]]),
    soinAllies1S: Array.isArray(allies) ? lire(allies.filter((_, k) => k !== i).map((c) => c?.[0] ?? [])) : lire([p.soinAllies1S?.[0]]),
  };
}

// `renomme(p)` → { account, name } : l'outil des fixtures y anonymise les joueurs.
export function reduire(j, renomme = (p) => ({ account: p.account, name: p.name })) {
  const r = {
    ...garde(j, ['timeStartStd', 'timeEndStd', 'durationMS', 'triggerID']),
    players: j.players.map((p, i) => ({
      ...renomme(p),
      ...garde(p, ['profession', 'group', 'hasCommanderTag', 'notInSquad', 'activeTimes']),
      dpsAll: [garde(p.dpsAll[0], ['damage'])],
      statsAll: [garde(p.statsAll[0], ['distToCom', 'stackDist', 'downContribution', 'appliedCrowdControl', 'appliedCrowdControlDownContribution',
        'blocked', 'evaded', 'invulned', 'againstDownedDamage', 'killed', 'downed', 'interrupts'])],
      support: [garde(p.support[0], ['boonStrips', 'boonStripDownContribution', 'condiCleanse', 'resurrects', 'resurrectTime'])],
      defenses: [garde(p.defenses[0], ['blockedCount', 'deadCount', 'downCount', 'receivedCrowdControl', 'boonStrips', 'damageTaken',
        'downedDamageTaken', 'dodgeCount', 'evadedCount', 'invulnedCount', 'downDuration', 'deadDuration'])],
      ...(p.rotation && { rotation: p.rotation.filter((r) => sorts.has(r.id)).map((r) => ({ id: r.id, skills: r.skills.map((s) => garde(s, ['castTime'])) })) }),
      // La stab sur soi : `Active`, sur le temps en vie (comme les ratios) ; l'autre, sur tout le fight, d'un fight réduit avant le 2026-12-05.
      ...Object.fromEntries(['buffUptimes', 'buffUptimesActive'].filter((k) => p[k])
        .map((k) => [k, p[k].filter((b) => b.id === STAB).map((b) => ({ id: b.id, buffData: [garde(b.buffData[0], ['uptime'])] }))])),
      ...series(p, i, j),
      ...(!p.notInSquad && replay(p)),
      ...(p.extHealingStats && { extHealingStats: { outgoingHealingAllies: p.extHealingStats.outgoingHealingAllies.map((c) => [garde(c[0], ['healing'])]) } }),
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
