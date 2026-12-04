// Les classements, dans l'ordre de la page ; la recherche les reprend tous.
import { chiffre, court, h, heure, nombre, PALIERS_RATIO, teinte } from './dom.js';

// Le meilleur spike du squad dans la soirée (calcul/rapport.js) ; une soirée publiée avant le 2026-12-04 n'en a pas.
const pic = (r, cle) => {
  const s = r.spikes?.[cle];
  return s && chiffre('Best spike', court(s.valeur), `in ${r.spikes.secondes} s · at ${heure(s.quand)}`);
};

// Un joueur seul pèse peu ; ce que dit le chiffre, c'est le squad face à l'ennemi. Les soirées d'avant le 3 décembre n'ont que le CC.
const squad = (cle, donne, recu, ecrit = nombre, spike = null) => (r) => {
  const s = r.squad?.[cle];
  return s && h('div', { class: 'squad-face' },
    chiffre(donne, ecrit(s.donnes), s.recus ? ['ratio ', h('span', { class: teinte(s.donnes / s.recus, PALIERS_RATIO) }, nombre(s.donnes / s.recus, 2))] : null),
    chiffre(recu, ecrit(s.recus)),
    spike && pic(r, spike));
};

// Le soutien n'a pas d'en face : le total du squad, et le spike du soin. Une rangée de cartes garde ses classements alignés.
const total = (nom, lignes, detail, ecrit = nombre, spike = null) => (r) =>
  h('div', { class: 'squad-face' }, chiffre(nom, ecrit(lignes(r).reduce((a, l) => a + l.total, 0)), detail), spike && pic(r, spike));

export const CATEGORIES = [
  { cle: 'distance', titre: 'Distance to tag', lignes: (r) => r.distance, unite: '', jauge: false },
  { cle: 'degats', titre: 'Down contribution', lignes: (r) => r.degats, unite: '/min', sous: 'Damage that put an enemy down, per minute present.',
    extra: (l) => `${court(l.degatsTotaux)} total damage`,
    // Trois chiffres sur la largeur d'une carte : des étiquettes courtes, sur une ligne, gardent les classements alignés.
    entete: squad('degats', 'Damage dealt', 'Damage taken', court, 'degats') },
  { cle: 'strips', titre: 'Strips', lignes: (r) => r.strips, d: 1, unite: '/min', sous: 'Boons removed or corrupted, per minute present.',
    // Une soirée publiée avant le 3 décembre n'a pas les strips suivis d'un down.
    extra: (l) => (l.stripsDown === undefined ? null : `${nombre(l.stripsDown)} led to a down`),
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
  { cle: 'heal', titre: 'Healing', lignes: (r) => r.heal, unite: '/min', sous: 'Healing given to others, per minute present.', addon: true,
    entete: total('Squad healing', (r) => r.heal, 'to others, all night', court, 'soin') },
  { cle: 'barriere', titre: 'Barrier', lignes: (r) => r.barriere, unite: '/min', sous: 'Barrier given to others, per minute present.', addon: true,
    entete: total('Squad barrier', (r) => r.barriere, 'to others, all night', court) },
  { cle: 'cleanses', titre: 'Cleanses', lignes: (r) => r.cleanses, d: 1, unite: '/min', sous: 'Conditions removed from others, per minute present.',
    entete: total('Squad cleanses', (r) => r.cleanses, 'on others, all night') },
];
export const categorie = (cle) => CATEGORIES.find((c) => c.cle === cle);

// Les sections de la page ; le report perso reprend le même découpage. Une catégorie absente de la soirée ne s'affiche pas.
export const SECTIONS = [
  { titre: 'The fight', cles: ['degats', 'strips', 'cc', 'mitigation', 'blocks'], classe: 'paire' },
  { titre: 'Boons', cles: ['stab', 'resistance', 'aegis', 'might', 'fury', 'superspeed'] },
  { titre: 'Support', cles: ['heal', 'barriere', 'cleanses'] },
];
