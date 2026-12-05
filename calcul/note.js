// La note du commandant, sur 20 : subjective et pour rire (docs/SPEC.md, « La note »).
// Chaque critère donne un score de −1 à +1, 0 pour « un raid correct » ; la note vaut 10 + Σ poids × score, les poids font 10.
// Neutres et poids recalés le 2026-12-05 sur 12 soirées de tag de la base (le pack pesait trop, le CC prédisait peu).

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

// Donnés face à reçus : 1 = neutre, 2 = +1, 0,5 = −1.
const face = (s) => (s?.recus ? clamp(Math.log2(s.donnes / s.recus), -1, 1) : s?.donnes ? 1 : 0);

const CRITERES = {
  // KD : 1 = neutre, 4 = +1, 0,25 = −1.
  kd: [3, ({ kills, morts }) => (morts ? clamp(Math.log2(kills / morts) / 2, -1, 1) : kills ? 1 : 0)],
  // Finition : 70 % des ennemis à terre achevés, la norme d'un raid correct ; 90 % = +1, 50 % = −1.
  finition: [2, ({ kills, downsEnnemis }) => (downsEnnemis ? clamp((kills / downsEnnemis - 0.7) / 0.2, -1, 1) : 0)],
  // Pack : la distance médiane au tag ; 800, la médiane des soirées de la base ; 400 (la portée des soutiens) = +1, 1600 = −1.
  pack: [2, ({ distanceMediane }) => (distanceMediane ? clamp(Math.log2(800 / distanceMediane), -1, 1) : 0)],
  cc: [1, ({ squad }) => face(squad?.cc)],
  strips: [1, ({ squad }) => face(squad?.strips)],
  // Relevés : la part de nos downs qui ne finit pas morte ; 30 %, la médiane des soirées ; 50 % = +1, 10 % = −1.
  releves: [1, ({ morts, downs }) => (downs ? clamp((1 - morts / downs - 0.3) / 0.2, -1, 1) : 0)],
};

// La couleur de la note suit les verdicts : rouge sous « Decent », vert dès « Solid ».
export const PALIERS_NOTE = [9, 13];
const VERDICTS = [
  [17, ['Tag legend. The enemy is still talking about it on their Discord.',
    'Tag legend. Somewhere, an enemy commander is rethinking their life.',
    'Tag legend. Map chat is begging for mercy.']],
  [PALIERS_NOTE[1], ['Solid. The squad follows, the bags drop.',
    'Solid. Clean pushes, full bags, nobody lost in a keep.',
    'Solid. Not a highlight reel, but the loot bags disagree.']],
  [PALIERS_NOTE[0], ['Decent. Seen worse, seen better, mostly seen walls.',
    'Decent. Some good pushes, some scenic tours of the borderland.',
    'Decent. Good pushes, bad pushes, and the lag took the blame for the rest.']],
  [5, ['Rough night. The tag went sightseeing.',
    'Rough night. The waypoint saw more action than the fights.',
    'Rough night. Even the dolyaks had better positioning.']],
  [0, ['The tag was last seen charging a 60-man zerg alone.',
    'The enemy has asked for this tag to lead every night.',
    'Spawn camping, but the wrong way round.']],
];
// Par critère : [quand il coûte des points, quand il en rapporte].
const PIQUES = {
  kd: [['Spawn knows you by name.', 'The enemy says thanks for the free loot.', 'The respawn timer became a social event.'],
    ['Bags were raining all night.', 'Inventory full by the second fight.', 'The enemy spawn had a queue tonight.']],
  finition: [['Lots of enemies downed… who got up and thanked you.', 'Downed is not dead. Someone tell the squad.', 'Enemies hit the floor, then rallied off our own deaths.'],
    ['Downs turned into bags, fast.', 'Down meant done. Cleaves on point.', 'Cleave on the downs: textbook.']],
  pack: [['The pack scattered like breadcrumbs.', 'Some followed the tag, others followed their dreams.', 'Stack on tag? The squad read it as a suggestion.'],
    ['A pack so tight it looked like one player.', 'Stacked like a well-sorted inventory.', 'Boons reached everyone. Even the shy ones.']],
  cc: [['Pushed, pulled, stunned: the enemy played ping-pong with us.', 'We spent more time in the air than on the ground.', 'Stability? Never heard of her.'],
    ['The enemy spent the night on the floor.', 'Their stability melted, their frontline flew.', 'Pull, push, launch: the enemy got the full theme park.']],
  strips: [['Our boons went home with the enemy.', 'The enemy kept their boons and took ours as souvenirs.', 'Their boons stayed shiny all night.'],
    ['Enemy boons evaporated on contact.', 'The enemy walked in buffed and left naked.', 'Not a single boon survived the push.']],
  releves: [['Downed meant dead. Nobody came back.', 'Rez button? Must be on someone else’s bar.', 'Every down was a one-way ticket to spawn.'],
    ['Down, up, again: this squad refused to die.', 'The healers had the busiest night of their lives.', 'Downstate was just a short nap.']],
};

export function noteCommandant(stats) {
  const parts = Object.fromEntries(Object.entries(CRITERES).map(([k, [poids, score]]) => [k, poids * score(stats)]));
  const somme = Object.values(parts).reduce((a, x) => a + x, 10);
  const note = clamp(Math.round(somme * 2) / 2, 0, 20);
  const triees = Object.entries(parts).sort((a, b) => a[1] - b[1]);
  // La pire composante si elle coûte des points, sinon la meilleure.
  const [cle, valeur] = triees[0][1] < 0 ? triees[0] : triees.at(-1);
  // Le tirage vient des chiffres du raid : la même soirée garde ses phrases à chaque affichage, une autre en change.
  const graine = [stats.kills, stats.morts, stats.downs, stats.downsEnnemis].reduce((h, x) => (h * 31 + (x | 0)) >>> 0, 7);
  const tire = (liste, decalage) => liste[(graine + decalage) % liste.length];
  return {
    note,
    verdict: tire(VERDICTS.find(([seuil]) => note >= seuil)[1], 0),
    pique: valeur ? tire(PIQUES[cle][valeur < 0 ? 0 : 1], 1) : null,
    parts,
  };
}
