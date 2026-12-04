// Le catalogue du Leak Finder : les stats lues, les rôles, les seuils. Les textes sont un premier jet de Claude (docs/A_TRANCHER.md).
// Une valeur se lit dans l'unité affichée ; `poids` par rôle : une stat sans poids pour un rôle n'est pas jugée chez lui
// (un healer ne se juge pas sur ses strips). `applicable` : sinon la stat n'existe pas pour ce joueur (un puits chez un
// gardien) ; `assez` : remplace le minimum de minutes quand la stat se compte en actions.

const parMin = (champ) => (p) => p[champ] / p.min;
const parHeure = (champ) => (p) => (60 * p[champ]) / p.min;
const part = (champ, total) => (p) => (p[total] ? (100 * p[champ]) / p[total] : null);
const TOUS = (x) => ({ heal: x, stab: x, support: x, strip: x, dps: x });
// Le joueur face au squad : `<champ>Squad` est ce qu'il aurait eu au rythme des autres, fight par fight (analyse.js).
const SQUAD = '× squad';
const face = (champ) => (p) => (p[`${champ}Squad`] ? p[champ] / p[`${champ}Squad`] : null);
const assezFace = (champ) => (p) => p.min >= SEUILS.minutesStat && p[`${champ}Squad`] >= 1;

export const CATEGORIES = {
  offense: 'Offense', boons: 'Boons', soins: 'Sustain', survie: 'Survival', position: 'Positioning',
};

export const STATS = [
  { cle: 'downContribution', titre: 'Down contribution', icone: 'degats', categorie: 'offense', sens: 1, unite: '/min', valeur: parMin('downContribution'),
    poids: { dps: 3, strip: 1.5 }, fuite: 'your damage puts too few enemies down',
    pourquoi: 'Down contribution is the damage that actually drops enemies: hit the blob on the commander’s push, with the others, not stragglers or walls.' },
  { cle: 'efficacite', titre: 'Damage efficiency', icone: 'degats', categorie: 'offense', sens: 1, unite: '%', d: 1, valeur: part('downContribution', 'degats'),
    poids: { dps: 1, strip: 0.5 }, fuite: 'too much of your damage is wasted',
    pourquoi: 'A low share means your damage lands where it downs nobody: outside the team burst, on targets healed back up, or on players safe behind their blob.' },
  { cle: 'surDowns', titre: 'Cleave on downs', icone: 'degats', categorie: 'offense', sens: 1, unite: '/min', valeur: parMin('surDowns'),
    poids: { dps: 1, strip: 1 }, fuite: 'you leave downed enemies alone',
    pourquoi: 'A downed enemy who gets rallied or rezzed undoes the push. Cleave the downs before moving on.' },
  { cle: 'strips', titre: 'Strips', icone: 'strips', categorie: 'offense', sens: 1, unite: '/min', d: 1, valeur: parMin('strips'),
    poids: { strip: 3 }, fuite: 'you don’t strip enough',
    pourquoi: 'Every boon left on the enemy is stability or protection that keeps them standing through our bombs.' },
  { cle: 'stripsDown', titre: 'Strips into downs', icone: 'strips', categorie: 'offense', sens: 1, unite: '%', d: 1, valeur: part('stripsDown', 'strips'),
    poids: { strip: 1 }, fuite: 'your strips land outside the burst',
    pourquoi: 'A strip only pays when the damage follows right after: strip with the squad’s burst, not before or after it.' },
  { cle: 'puits', titre: 'Wells in sync', icone: 'puits', categorie: 'offense', sens: 1, unite: '%', valeur: part('puitsSync', 'puits'),
    applicable: (p) => p.puits > 0, assez: (p) => p.puits >= 5,
    detail: (p) => `${p.puitsSync} of ${p.puits} wells of corruption landed with the others; ${p.puitsSeuls} went alone, ${p.puitsDecales} a few seconds early or late.`,
    poids: { strip: 2 }, fuite: 'your wells of corruption land out of sync',
    pourquoi: 'Wells strip a blob only when they land together, on the call: all within the same 5 seconds. A lone or late well strips little and warns them.' },
  { cle: 'cc', titre: 'Crowd control', icone: 'cc', categorie: 'offense', sens: 1, unite: '/min', d: 1, valeur: parMin('cc'),
    poids: { dps: 1, strip: 1 }, fuite: 'you don’t CC enough',
    pourquoi: 'CC lands once their stability is gone: chain it right after the strips to set up the spike.' },
  { cle: 'ccDown', titre: 'CC into downs', icone: 'cc', categorie: 'offense', sens: 1, unite: '%', d: 1, valeur: part('ccDown', 'cc'),
    poids: { dps: 0.5, strip: 0.5 }, fuite: 'your CC lands outside the burst',
    pourquoi: 'CC that isn’t followed by damage only moves them around: keep it for the moment the squad bursts.' },

  { cle: 'stab', titre: 'Stability given', icone: 'stab', categorie: 'boons', sens: 1, unite: ' s/min', valeur: parMin('stab'),
    poids: { stab: 3, support: 1 }, fuite: 'your group lacks stability',
    pourquoi: 'Stab is what lets the melee survive a push. Time the pulses with the commander’s calls.' },
  { cle: 'aegis', titre: 'Aegis given', icone: 'aegis', categorie: 'boons', sens: 1, unite: ' s/min', valeur: parMin('aegis'),
    poids: { stab: 1.5 }, fuite: 'you give too little aegis',
    pourquoi: 'Aegis eats the first big hit of an enemy bomb. Refresh it before contact.' },
  { cle: 'protection', titre: 'Protection given', icone: 'protection', categorie: 'boons', sens: 1, unite: ' s/min', valeur: parMin('protection'),
    poids: { stab: 1, support: 1.5, heal: 1 }, fuite: 'you give too little protection',
    pourquoi: 'Protection cuts a third of incoming strike damage: the cheapest life your group gets.' },
  { cle: 'resistance', titre: 'Resistance given', icone: 'resistance', categorie: 'boons', sens: 1, unite: ' s/min', valeur: parMin('resistance'),
    poids: { stab: 1, support: 1.5, heal: 0.5 }, fuite: 'you give too little resistance',
    pourquoi: 'Resistance shuts down condition bombs while the cleanses catch up.' },
  { cle: 'quickness', titre: 'Quickness given', icone: 'quickness', categorie: 'boons', sens: 1, unite: ' s/min', valeur: parMin('quickness'),
    poids: { stab: 0.5, support: 1 }, fuite: 'you give too little quickness',
    pourquoi: 'Quickness speeds up every cast in the group, stab and bombs included.' },
  { cle: 'alacrity', titre: 'Alacrity given', icone: 'alacrity', categorie: 'boons', sens: 1, unite: ' s/min', valeur: parMin('alacrity'),
    poids: { support: 1 }, fuite: 'you give too little alacrity',
    pourquoi: 'Alacrity brings the group’s big skills back sooner: more stab, more bombs per fight.' },
  { cle: 'might', titre: 'Might given', icone: 'might', categorie: 'boons', sens: 1, unite: ' s/min', valeur: parMin('might'),
    poids: { support: 1 }, fuite: 'you give too little might',
    pourquoi: 'Might is the group’s damage: 25 stacks on the DPS is part of every burst.' },
  { cle: 'fury', titre: 'Fury given', icone: 'fury', categorie: 'boons', sens: 1, unite: ' s/min', valeur: parMin('fury'),
    poids: { support: 0.5 }, fuite: 'you give too little fury',
    pourquoi: 'Fury makes the burst crit: the DPS count on it.' },
  { cle: 'superspeed', titre: 'Superspeed given', icone: 'superspeed', categorie: 'boons', sens: 1, unite: ' s/min', valeur: parMin('superspeed'),
    poids: { support: 0.5, heal: 0.5 }, fuite: 'you give too little superspeed',
    pourquoi: 'Superspeed lets the group reposition and catch the push or get out of a bomb.' },
  { cle: 'heal', titre: 'Healing', icone: 'heal', categorie: 'soins', sens: 1, unite: '/min', valeur: (p) => p.heal / p.minHeal, minutes: (p) => p.minHeal,
    poids: { heal: 3, support: 1 }, fuite: 'you heal too little',
    pourquoi: 'Healing keeps the group off the floor between pushes: stay where your group fights.' },
  { cle: 'barriere', titre: 'Barrier', icone: 'barriere', categorie: 'soins', sens: 1, unite: '/min', valeur: (p) => p.barriere / p.minHeal, minutes: (p) => p.minHeal,
    poids: { heal: 0.5 }, fuite: 'you give too little barrier',
    pourquoi: 'Barrier lands ahead of the hit: healing that arrives before the damage.' },
  { cle: 'cleanses', titre: 'Cleanses', icone: 'cleanses', categorie: 'soins', sens: 1, unite: '/min', d: 1, valeur: parMin('cleanses'),
    poids: { heal: 2, stab: 1, support: 1 }, fuite: 'you cleanse too little',
    pourquoi: 'Conditions left on the group turn into downs: cleanse right after the enemy bombs land.' },
  { cle: 'res', titre: 'Resurrects', icone: 'heal', categorie: 'soins', sens: 1, unite: '/h', d: 1, valeur: parHeure('res'),
    poids: { heal: 1, stab: 0.5, support: 0.5, strip: 0.5, dps: 0.5 }, fuite: 'you rarely pick up allies',
    pourquoi: 'A downed ally picked up is a player who doesn’t run back from spawn.' },

  // La survie face au squad du même fight (Xavier, 2026-12-03) : 1 = autant que les autres ce fight-là ; un soir de défaite
  // ne fait fuir personne. Morts et downs se jugent dès qu'une entière était attendue au rythme du squad.
  { cle: 'morts', titre: 'Deaths', icone: 'morts', categorie: 'survie', sens: -1, unite: SQUAD, d: 1, valeur: face('morts'),
    assez: assezFace('morts'), poids: TOUS(2.5), fuite: 'you die more than the squad',
    pourquoi: 'Every death is a player out until the run back. Most come from being out of the stab or too far from the tag.' },
  // Les downs recoupent les morts (une mort passe presque toujours par un down) : poids réduit, pour ne pas compter deux fois.
  { cle: 'downs', titre: 'Times downed', icone: 'morts', categorie: 'survie', sens: -1, unite: SQUAD, d: 1, valeur: face('downs'),
    assez: assezFace('downs'), poids: TOUS(1), fuite: 'you go down more than the squad',
    pourquoi: 'Each down pulls the supports onto you and opens a window for the enemy.' },
  { cle: 'degatsRecus', titre: 'Damage taken', icone: 'blocks', categorie: 'survie', sens: -1, unite: SQUAD, d: 1, valeur: face('degatsRecus'),
    poids: TOUS(1), fuite: 'you take more damage than the squad',
    pourquoi: 'Taking more than the others in the same fights usually means the wrong spot: ahead of the tag, or standing in enemy fields.' },
  { cle: 'esquives', titre: 'Dodges', icone: 'blocks', categorie: 'survie', sens: 1, unite: '/min', d: 1, valeur: parMin('esquives'),
    poids: TOUS(0.5), fuite: 'you don’t dodge enough',
    pourquoi: 'A dodge avoids the big hits stab can’t save you from. Keep endurance for the enemy bombs.' },

  { cle: 'dist', titre: 'Distance to tag', icone: 'distance', categorie: 'position', sens: -1, unite: '', valeur: (p) => p.dist, minutes: (p) => p.minTag,
    poids: { heal: 2, stab: 2, support: 2, strip: 1.5, dps: 1.5 }, fuite: 'you’re too far from the tag',
    pourquoi: 'Boons, heals and stab only reach those close to the commander: away from the tag, you fight alone.' },
  { cle: 'stabSurSoi', titre: 'Stability on you', icone: 'stab', categorie: 'position', sens: 1, unite: ' stacks', d: 1, valeur: (p) => p.stabSurSoi,
    poids: TOUS(1), fuite: 'you’re often out of the stab',
    pourquoi: 'Little stability on you means your supports’ pulses miss you: stick to your group.' },
];

// Les rôles, devinés des chiffres : web/calcul/roles.js, partagé avec le report.
export { ROLES, rolesDuFight, SEUILS_ROLES } from '../calcul/roles.js';

// Les axes du résumé (comme Tight / Loose au poker) : `stats` donne le sens de chaque stat sur l'axe.
export const AXES = [
  { cle: 'aggression', titre: 'Aggression', gauche: 'Passive', droite: 'Aggressive', stats: { downContribution: 1, surDowns: 1, strips: 1, cc: 1 } },
  { cle: 'position', titre: 'Positioning', gauche: 'Stacked', droite: 'Loose', stats: { dist: 1, stabSurSoi: -1 } },
  { cle: 'survie', titre: 'Survival', gauche: 'Careful', droite: 'Reckless', stats: { morts: 1, downs: 1, degatsRecus: 1, esquives: -1 } },
  { cle: 'soutien', titre: 'Support', gauche: 'Selfish', droite: 'Generous',
    stats: { stab: 1, aegis: 1, protection: 1, resistance: 1, quickness: 1, alacrity: 1, might: 1, heal: 1, cleanses: 1, res: 1 } },
];

export const SEUILS = {
  // Sous 10 minutes, une stat tient à un ou deux fights : elle n'est pas lue, ni chez le joueur ni dans la référence.
  minutesStat: 10,
  // Une bande se tire d'au moins 5 joueurs ; en dessous, un seul joueur ferait la norme.
  referenceMin: 5,
  // L'échantillon d'un joueur : sous 1 h, une première indication ; dès 5 h, des bandes qui ne bougent plus guère.
  minutesMin: 60, minutesReco: 300,
  // La bande visée : le quart du milieu de la référence (du 25e au 75e centile).
  bande: [0.25, 0.75],
  // Un écart se mesure en largeurs de bande : au-delà d'une, la fuite est critique ; plafonné à 3 dans le coût.
  critique: 1, ecartMax: 3,
  // La déviation (coût moyen par poids) : sous 0,15 faible, 0,35 modérée, 0,7 importante ; au-delà, très importante.
  deviation: [0.15, 0.35, 0.7],
};
export const NIVEAUX = ['Low', 'Moderate', 'High', 'Very high'];
