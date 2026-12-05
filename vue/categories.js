// Les classements, dans l'ordre de la page ; la recherche les reprend tous.
import { chiffre, court, h, nombre, PALIERS_RATIO, teinte } from './dom.js';

// Un joueur seul pèse peu ; ce que dit le chiffre, c'est le squad face à l'ennemi. Les soirées d'avant le 3 décembre n'ont que le CC.
const squad = (cle, donne, recu, ecrit = nombre) => (r) => {
  const s = r.squad?.[cle];
  return s && h('div', { class: 'squad-face' },
    chiffre(donne, ecrit(s.donnes), s.recus ? ['ratio ', h('span', { class: teinte(s.donnes / s.recus, PALIERS_RATIO) }, nombre(s.donnes / s.recus, 2))] : null),
    chiffre(recu, ecrit(s.recus)));
};

// Sous le chiffre de chacun, en petit : son total de la soirée, et son spike (ses 3 meilleures secondes, calcul/rapport.js).
// Une soirée publiée avant le 2026-12-04 n'a pas de spike ; avant le 3 décembre, pas de strips suivis d'un down.
const enPetit = (...morceaux) => morceaux.filter(Boolean).join(' · ');
const spike = (l) => l.spike && `${court(l.spike)} spike`;

export const CATEGORIES = [
  { cle: 'distance', titre: 'Distance to tag', lignes: (r) => r.distance, unite: '', jauge: false },
  { cle: 'degats', titre: 'Down contribution', lignes: (r) => r.degats, unite: '/min',
    sous: 'Damage that put an enemy down, per minute present. Spike: best 3 seconds of damage on enemy players.',
    extra: (l) => enPetit(`${court(l.degatsTotaux)} total damage`, spike(l)),
    entete: squad('degats', 'Damage dealt', 'Damage taken', court) },
  { cle: 'strips', titre: 'Strips', lignes: (r) => r.strips, d: 1, unite: '/min', sous: 'Boons removed or corrupted, per minute present.',
    extra: (l) => enPetit(`${nombre(l.total)} in total`, l.stripsDown !== undefined && `${nombre(l.stripsDown)} led to a down`),
    entete: squad('strips', 'Squad strips', 'Strips taken') },
  { cle: 'cc', titre: 'Crowd control', lignes: (r) => r.cc, d: 1, unite: '/min', sous: 'Stuns, knockdowns, pushes, pulls… all CC together, per minute present.',
    extra: (l) => `${nombre(l.ccDown)} led to a down`, entete: squad('cc', 'Squad CC given', 'Squad CC taken') },
  { cle: 'stab', titre: 'Stability', lignes: (r) => r.boons.stab, unite: ' s/min', sous: 'Seconds of stability given to the squad per minute (one stack for one second = 1).' },
  { cle: 'resistance', titre: 'Resistance', lignes: (r) => r.boons.resistance, unite: ' s/min', sous: 'Seconds of resistance given to the squad per minute.' },
  { cle: 'aegis', titre: 'Aegis', lignes: (r) => r.boons.aegis, unite: ' s/min', sous: 'Seconds of aegis given to the squad per minute.' },
  { cle: 'mitigation', icone: 'blocks', titre: 'Damage mitigated', lignes: (r) => r.mitigation, d: 1, unite: '/min',
    sous: 'Enemy hits blocked, evaded or taken while invulnerable, per minute present.', extra: (l) => `${nombre(l.total)} in total`,
    entete: squad('mitigation', 'Enemy hits we mitigated', 'Our hits they mitigated') },
  // Une soirée publiée avant damage mitigated (2026-12-04) n'a que les blocks.
  { cle: 'blocks', titre: 'Blocks', lignes: (r) => r.blocks, d: 1, unite: '/min', sous: 'Hits blocked per minute present.', extra: (l) => `${nombre(l.total)} in total`,
    entete: squad('blocks', 'Enemy hits we blocked', 'Our hits they blocked') },
  { cle: 'might', titre: 'Might', lignes: (r) => r.boons.might, unite: ' s/min', sous: 'Seconds of might given to the squad per minute (one stack for one second = 1).' },
  { cle: 'fury', titre: 'Fury', lignes: (r) => r.boons.fury, unite: ' s/min', sous: 'Seconds of fury given to the squad per minute.' },
  { cle: 'superspeed', titre: 'Superspeed', lignes: (r) => r.boons.superspeed, unite: ' s/min', sous: 'Seconds of superspeed given to the squad per minute.' },
  { cle: 'heal', titre: 'Healing', lignes: (r) => r.heal, unite: '/min', sous: 'Healing given to others, per minute present in fights logged with the addon. Spike: best 3 seconds.', addon: true,
    extra: (l) => enPetit(`${court(l.total)} in total`, spike(l)) },
  { cle: 'barriere', titre: 'Barrier', lignes: (r) => r.barriere, unite: '/min', sous: 'Barrier given to others, per minute present in fights logged with the addon.', addon: true,
    extra: (l) => `${court(l.total)} in total` },
  { cle: 'cleanses', titre: 'Cleanses', lignes: (r) => r.cleanses, d: 1, unite: '/min', sous: 'Conditions removed from others, per minute present.',
    extra: (l) => `${nombre(l.total)} in total` },
];
export const categorie = (cle) => CATEGORIES.find((c) => c.cle === cle);

// Les sections de la page ; le report perso reprend le même découpage. Une catégorie absente de la soirée ne s'affiche pas.
export const SECTIONS = [
  { titre: 'The fight', cles: ['degats', 'strips', 'cc', 'mitigation', 'blocks'], classe: 'paire' },
  { titre: 'Boons', cles: ['stab', 'resistance', 'aegis', 'might', 'fury', 'superspeed'] },
  { titre: 'Support', cles: ['heal', 'barriere', 'cleanses'] },
];
