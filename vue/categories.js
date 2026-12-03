// Les classements, dans l'ordre de la page ; la recherche les reprend tous.
import { chiffre, court, h, nombre, pourcent } from './dom.js';

// Un joueur seul fait peu de CC ; ce que dit le chiffre, c'est le squad face à l'ennemi.
const ccSquad = ({ donnes, recus }) => h('div', { class: 'cc-squad' },
  chiffre('Squad CC given', nombre(donnes), recus ? `${nombre(donnes / recus, 2)} per CC taken` : null),
  chiffre('Squad CC taken', nombre(recus)));

export const CATEGORIES = [
  { cle: 'distance', titre: 'Distance to tag', lignes: (r) => r.distance, unite: '', jauge: false },
  { cle: 'degats', titre: 'Down contribution', lignes: (r) => r.degats, unite: '/min', sous: 'Damage that put an enemy down, per minute present. The % is the share of all damage that did.',
    extra: (l) => `${l.efficacite === null ? '—' : pourcent(l.efficacite)} · ${court(l.degatsTotaux)} total damage` },
  { cle: 'strips', titre: 'Strips', lignes: (r) => r.strips, d: 1, unite: '/min', sous: 'Boons removed or corrupted, per minute present.' },
  { cle: 'cc', titre: 'Crowd control', lignes: (r) => r.cc, d: 1, unite: '/min', sous: 'Stuns, knockdowns, pushes, pulls… all CC together, per minute present.',
    extra: (l) => `${nombre(l.ccDown)} led to a down`, entete: (r) => ccSquad(r.ccSquad) },
  { cle: 'stab', titre: 'Stability', lignes: (r) => r.boons.stab, unite: ' s/min', sous: 'Seconds of stability given to the squad per minute (one stack for one second = 1).' },
  { cle: 'resistance', titre: 'Resistance', lignes: (r) => r.boons.resistance, unite: ' s/min', sous: 'Seconds of resistance given to the squad per minute.' },
  { cle: 'aegis', titre: 'Aegis', lignes: (r) => r.boons.aegis, unite: ' s/min', sous: 'Seconds of aegis given to the squad per minute.' },
  { cle: 'blocks', titre: 'Blocks', lignes: (r) => r.blocks, d: 1, unite: '/min', sous: 'Hits blocked per minute present.' },
  { cle: 'might', titre: 'Might', lignes: (r) => r.boons.might, unite: ' s/min', sous: 'Seconds of might given to the squad per minute (one stack for one second = 1).' },
  { cle: 'fury', titre: 'Fury', lignes: (r) => r.boons.fury, unite: ' s/min', sous: 'Seconds of fury given to the squad per minute.' },
  { cle: 'superspeed', titre: 'Superspeed', lignes: (r) => r.boons.superspeed, unite: ' s/min', sous: 'Seconds of superspeed given to the squad per minute.' },
  { cle: 'heal', titre: 'Healing', lignes: (r) => r.heal, unite: '/min', sous: 'Healing given to others, per minute present.', addon: true },
  { cle: 'barriere', titre: 'Barrier', lignes: (r) => r.barriere, unite: '/min', sous: 'Barrier given to others, per minute present.', addon: true },
  { cle: 'cleanses', titre: 'Cleanses', lignes: (r) => r.cleanses, d: 1, unite: '/min', sous: 'Conditions removed from others, per minute present.' },
];
export const categorie = (cle) => CATEGORIES.find((c) => c.cle === cle);

// Les sections de la page ; le report perso reprend le même découpage. Blocks n'est pas un boon : il va avec le combat.
export const SECTIONS = [
  { titre: 'The fight', cles: ['degats', 'strips', 'cc', 'blocks'], classe: 'paire' },
  { titre: 'Boons', cles: ['stab', 'resistance', 'aegis', 'might', 'fury', 'superspeed'] },
  { titre: 'Support', cles: ['heal', 'barriere', 'cleanses'] },
];
