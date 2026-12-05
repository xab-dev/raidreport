// La base du Leak Finder : une fiche par fight, une ligne par membre du squad, des totaux bruts.
// Elle se remplit par `npm run base` (outils/base.mjs) ; les ratios et les rôles se font à la lecture (analyse.js).
import { ajouteFace, BOONS, instant, nouvelleFace, secondesDonnees, spike } from './rapport.js';
import { BOONS_SUPPORT, SORTS, STAB } from './reduire.js';

// Version 3 (2026-12-03) : les comptes sans leur numéro (`Nom` au lieu de `Nom.1234`).
// Version 4 (2026-12-04) : `equipe`, le fight vu du squad entier, pour la section Team (les commandants).
// Version 5 (2026-12-05) : boons donnés rapportés à la durée du fight, spikes et synchro sur les joueurs ennemis, soin aux
// autres, stab sur soi en vie, dégâts reçus hors du temps à terre (docs/METHODE.md).
// Une base d'une autre version se reconstruit depuis les logs (outils/base.mjs) : `equipe` ne se déduit pas d'une fiche.
export const VERSION = 5;
export const baseVide = () => ({ version: VERSION, fights: [], fichiers: {} });

// Le compte sans son numéro : assez pour cumuler un joueur d'une soirée à l'autre, rien de plus (Xavier, 2026-12-03).
export const sansNumero = (compte) => compte.replace(/\.\d{4}$/, '');

// Une base lue → la base, ou null si elle est d'une autre version (elle se reconstruit).
export const migrer = (base) => (base.version === VERSION ? base : null);

// Qui tombe le premier, d'après les heures du combat replay : 'nous' si c'est un ennemi, 'eux' si c'est l'un des nôtres.
// Un acteur déjà à terre ou mort quand il entre dans le log (dans sa première seconde) ne compte pas : ce n'est pas ce fight-là.
// Sans replay d'un côté ou de l'autre, ou sans personne à terre, null.
const ENTREE_MS = 1000;
const premiereFois = (acteurs, cle) => Math.min(...acteurs.flatMap(({ combatReplayData: c }) =>
  (c?.[cle] ?? []).map(([t]) => t).filter((t) => t > (c.start ?? 0) + ENTREE_MS)));
function quiTombe(membres, ennemis, cle) {
  if (!membres.some((p) => p.combatReplayData) || !ennemis.some((t) => t.combatReplayData)) return null;
  const [eux, nous] = [premiereFois(membres, cle), premiereFois(ennemis, cle)];
  return nous === eux ? null : nous < eux ? 'nous' : 'eux';
}

// La synchro du burst (Xavier, 2026-12-04) : les secondes où le squad frappe le plus fort (le cinquième le plus fort de
// celles où il frappe), et la part des dégâts de chacun qui y tombe. Un DPS hors des bombes tape ce que les heals effacent.
export const BURST = { part: 0.2 };
const parSeconde = (s) => s.slice(1).map((x, t) => x - s[t]);
function secondesDeBurst(membres) {
  const series = membres.map((p) => p.degatsSurJoueurs1S?.[0]).filter(Boolean).map(parSeconde);
  if (!series.length) return null;
  const squad = Array.from({ length: Math.max(...series.map((s) => s.length)) }, (_, t) => series.reduce((a, s) => a + (s[t] ?? 0), 0));
  const fortes = squad.map((x, t) => [x, t]).filter(([x]) => x > 0).sort((a, b) => b[0] - a[0]);
  return new Set(fortes.slice(0, Math.ceil(fortes.length * BURST.part)).map(([, t]) => t));
}
function burst(p, secondes) {
  const s = p.degatsSurJoueurs1S?.[0];
  if (!secondes || !s?.length) return { degatsBurst: 0, degatsSerie: 0 };
  return { degatsBurst: parSeconde(s).reduce((a, x, t) => a + (secondes.has(t) ? x : 0), 0), degatsSerie: s.at(-1) - s[0] };
}

// Le fight vu du squad entier : l'issue, la taille de l'ennemi, le squad face à lui, les spikes, qui tombe le premier.
function equipe(f, membres) {
  const ennemis = f.targets.filter((t) => t.enemyPlayer && !t.isFake);
  const face = nouvelleFace();
  for (const p of membres) ajouteFace(face, p);
  // Un fight réduit avant le 2026-12-04 n'a pas les evades ni les invulns de l'ennemi : sa mitigation face à la leur serait fausse.
  if (membres.some((p) => p.statsAll[0].evaded === undefined)) face.mitigation = null;
  const pic =(serie) => spike(membres.map(serie).filter(Boolean))?.valeur ?? null;
  return {
    ennemis: ennemis.length,
    kills: ennemis.reduce((a, t) => a + t.defenses[0].deadCount, 0),
    downsEnnemis: ennemis.reduce((a, t) => a + t.defenses[0].downCount, 0),
    face,
    spike: pic((p) => p.degatsSurJoueurs1S?.[0]),
    spikeSoin: pic((p) => p.soinAllies1S?.[0]),
    premierDown: quiTombe(membres, ennemis, 'down'),
    premiereMort: quiTombe(membres, ennemis, 'dead'),
  };
}

// Un patch d'équilibrage change ce qu'un rôle peut faire : seuls les fights d'après le dernier comptent.
// 10 novembre 2026, « Seared Borderlands and Balance ».
// À chaque nouveau patch, tout effacer (Firestore et sa liste de connexion, base/)
// sauf les seuils de web/leak/theorie.js : web/privacy.html le promet.
export const DERNIER_PATCH = { date: '2026-11-10', nom: 'Seared Borderlands and Balance' };
const DEPUIS = Date.parse(`${DERNIER_PATCH.date}T00:00:00Z`);

// Les boons donnés que la base garde, en secondes données au squad (même calcul que rapport.js).
const DONNES = {
  stab: { id: BOONS.stab.id, empile: true }, aegis: { id: BOONS.aegis.id }, resistance: { id: BOONS.resistance.id },
  might: { id: BOONS.might.id, empile: true }, fury: { id: BOONS.fury.id }, superspeed: { id: BOONS.superspeed.id },
  protection: { id: BOONS_SUPPORT.protection }, quickness: { id: BOONS_SUPPORT.quickness }, alacrity: { id: BOONS_SUPPORT.alacrity },
};
const WVW = 1; // `triggerID` d'Elite Insights pour un log WvW

// Les puits de corruption se posent ensemble, au call : tous dans la même fenêtre de 5 s (Xavier, 2026-12-03).
// Une salve : des puits à moins de 10 s les uns des autres.
export const PUITS = { fenetre: 5000, salve: 10000 };

const donne = (parCible, i, champ) => parCible.reduce((a, c, k) => a + (k === i ? 0 : c[0][champ]), 0);
const arrondi = (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d;
const poses = (p, id) => (p.rotation ?? []).filter((r) => r.id === id).flatMap((r) => r.skills.map((s) => s.castTime));

// Par joueur : ses puits, ceux posés dans la fenêtre de la salve, ceux posés seuls (aucun autre nécro dans la salve),
// ceux posés dans une salve mais trop tôt ou trop tard. Un nécro seul dans le squad n'a personne avec qui se caler.
export function puits(membres) {
  const compte = new Map(membres.map((p) => [p, { puits: 0, puitsSync: 0, puitsSeuls: 0, puitsDecales: 0 }]));
  const tous = membres.flatMap((p) => poses(p, SORTS.puitsCorruption).map((t) => ({ p, t }))).sort((a, b) => a.t - b.t);
  if (new Set(tous.map((x) => x.p)).size < 2) return compte;
  const salves = [];
  for (const x of tous) {
    if (!salves.length || x.t - salves.at(-1).at(-1).t > PUITS.salve) salves.push([]);
    salves.at(-1).push(x);
  }
  for (const s of salves) {
    // Le cœur de la salve : la fenêtre de 5 s qui couvre le plus de puits (à égalité, la première : le suivant est en retard).
    const dans = (debut) => s.filter((x) => x.t >= debut && x.t <= debut + PUITS.fenetre);
    const coeur = new Set(s.map((x) => dans(x.t)).reduce((a, b) => (b.length > a.length ? b : a)));
    const seule = new Set(s.map((x) => x.p)).size === 1;
    for (const x of s) {
      const c = compte.get(x.p);
      c.puits++;
      if (seule) c.puitsSeuls++;
      else if (coeur.has(x)) c.puitsSync++;
      else c.puitsDecales++;
    }
  }
  return compte;
}

// Un fight réduit (reduire.js) → sa fiche. Un log qui n'est pas du WvW, ou d'avant le dernier patch, n'entre pas.
export function ficheFight(f) {
  if (f.triggerID !== WVW) throw new Error('not a WvW log');
  const debut = instant(f.timeStartStd);
  if (debut < DEPUIS) throw new Error(`before the last balance patch (${DERNIER_PATCH.date})`);
  const membres = f.players.filter((p) => !p.notInSquad);
  const cmd = membres.find((p) => p.hasCommanderTag);
  const autres = membres.length - 1;
  // Healing stats : le soin de tout le squad est dans le log de celui qui a l'addon. Sans lui, il est inconnu, pas nul.
  const addon = membres.some((p) => p.extHealingStats);
  const index = new Map(f.players.map((p, i) => [p, i]));
  const desPuits = puits(membres);
  const bursts = secondesDeBurst(membres);
  const joueurs = membres.filter((p) => p.activeTimes[0] > 0).map((p) => {
    const ms = p.activeTimes[0];
    const [s, d, sup] = [p.statsAll[0], p.defenses[0], p.support[0]];
    const avecTag = cmd && p !== cmd;
    return {
      compte: sansNumero(p.account), nom: p.name, profession: p.profession, groupe: p.group, ms,
      tag: Boolean(p.hasCommanderTag),
      msTag: avecTag ? ms : 0, dist: avecTag ? arrondi(s.distToCom) : null,
      degats: p.dpsAll[0].damage, downContribution: s.downContribution, surDowns: s.againstDownedDamage ?? 0,
      strips: sup.boonStrips, stripsDown: sup.boonStripDownContribution ?? 0,
      cc: s.appliedCrowdControl ?? 0, ccDown: s.appliedCrowdControlDownContribution ?? 0,
      cleanses: sup.condiCleanse, res: sup.resurrects ?? 0,
      heal: addon ? donne(p.extHealingStats?.outgoingHealingAllies ?? [], index.get(p), 'healing') : null,
      barriere: addon ? donne(p.extBarrierStats?.outgoingBarrierAllies ?? [], index.get(p), 'barrier') : null,
      ...Object.fromEntries(Object.entries(DONNES).map(([k, { id, empile }]) =>
        [k, arrondi(secondesDonnees(p, id, empile, autres, f.durationMS))])),
      stabSurSoi: (p.buffUptimesActive ?? p.buffUptimes)?.find((b) => b.id === STAB)?.buffData[0].uptime ?? 0,
      // Les coups pris à terre suivent un down, déjà compté : le reçu dit où l'on se tient debout.
      morts: d.deadCount, downs: d.downCount, degatsRecus: d.damageTaken - (d.downedDamageTaken ?? 0), esquives: d.dodgeCount ?? 0, blocks: d.blockedCount,
      ...desPuits.get(p),
      ...burst(p, bursts),
    };
  });
  if (!joueurs.length) throw new Error('nobody from the squad in this log');
  const comptes = joueurs.map((j) => j.compte).sort();
  return { id: `${debut}-${comptes[0]}`, debut, fin: instant(f.timeEndStd), joueurs, equipe: equipe(f, membres) };
}

// Deux logs du même fight (deux joueurs du squad l'ont enregistré) : ils se chevauchent pour l'essentiel
// et partagent la plupart du squad. Le second ne doit pas compter deux fois chaque joueur.
export function memeFight(a, b) {
  const commun = Math.min(a.fin, b.fin) - Math.max(a.debut, b.debut);
  if (commun <= 0.5 * Math.min(a.fin - a.debut, b.fin - b.debut)) return false;
  const comptes = new Set(a.joueurs.map((j) => j.compte));
  const partages = b.joueurs.filter((j) => comptes.has(j.compte)).length;
  return partages >= 0.5 * Math.min(comptes.size, b.joueurs.length);
}

const presence = (f) => f.joueurs.reduce((a, j) => a + j.ms, 0);

// Ajoute une fiche à la base (modifiée en place). Un doublon garde le log qui a vu le plus de présence.
// Un fight `partage` (base partagée) peut être forgé : il ne remplace jamais un log, et un log le remplace toujours.
// La fiche le garde (`partage: true`) ; une fiche sans ce champ est un log.
export function ajouter(base, fiche, { partage = false } = {}) {
  if (partage) fiche.partage = true;
  const i = base.fights.findIndex((f) => memeFight(f, fiche));
  if (i < 0) {
    base.fights.push(fiche);
    base.fights.sort((a, b) => a.debut - b.debut);
    return 'ajouté';
  }
  const deja = base.fights[i];
  const meilleur = partage !== Boolean(deja.partage) ? !partage : presence(fiche) > presence(deja);
  if (!meilleur) return 'doublon';
  base.fights[i] = fiche;
  return 'remplacé';
}
