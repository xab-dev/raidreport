// La note du commandant, sur 20 : subjective et pour rire (docs/SPEC.md, « La note »).
// Chaque critère donne un score de −1 à +1, 0 pour « un raid correct » ; la note vaut 10 + Σ poids × score, les poids font 10.
// Les neutres sont calés à l'instinct sur la seule soirée du 2 décembre : à revoir après quelques soirées.

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

// Donnés face à reçus : 1 = neutre, 2 = +1, 0,5 = −1.
const face = (s) => (s?.recus ? clamp(Math.log2(s.donnes / s.recus), -1, 1) : s?.donnes ? 1 : 0);

const CRITERES = {
  // KD : 1 = neutre, 4 = +1, 0,25 = −1.
  kd: [3, ({ kills, morts }) => (morts ? clamp(Math.log2(kills / morts) / 2, -1, 1) : kills ? 1 : 0)],
  // Finition : 70 % des ennemis à terre achevés, la norme d'un raid correct ; 90 % = +1, 50 % = −1.
  finition: [2, ({ kills, downsEnnemis }) => (downsEnnemis ? clamp((kills / downsEnnemis - 0.7) / 0.2, -1, 1) : 0)],
  // Pack : la moitié du squad à moins de 400 du tag (la portée de la plupart des soutiens) ; 200 = +1, 800 = −1.
  pack: [1.5, ({ distanceMediane }) => (distanceMediane ? clamp(Math.log2(400 / distanceMediane), -1, 1) : 0)],
  cc: [1.5, ({ squad }) => face(squad?.cc)],
  strips: [1.5, ({ squad }) => face(squad?.strips)],
  // Relevés : la part de nos downs qui ne finit pas morte ; 30 % deviné, 50 % = +1, 10 % = −1.
  releves: [0.5, ({ morts, downs }) => (downs ? clamp((1 - morts / downs - 0.3) / 0.2, -1, 1) : 0)],
};

// La couleur de la note suit les verdicts : rouge sous « Decent », vert dès « Solid ».
export const PALIERS_NOTE = [9, 13];
const VERDICTS = [
  [17, 'Tag legend. The enemy is still talking about it on their Discord.'],
  [PALIERS_NOTE[1], 'Solid. The squad follows, the bags drop.'],
  [PALIERS_NOTE[0], 'Decent. Seen worse, seen better, mostly seen walls.'],
  [5, 'Rough night. The tag went sightseeing.'],
  [0, 'The tag was last seen charging a 60-man zerg alone.'],
];
const PIQUES = {
  kd: ['Spawn knows you by name.', 'Bags were raining all night.'],
  finition: ['Lots of enemies downed… who got up and thanked you.', 'Nobody got back up. Nobody.'],
  pack: ['The pack scattered like breadcrumbs.', 'A pack so tight it looked like one player.'],
  cc: ['Pushed, pulled, stunned: the enemy played ping-pong with us.', 'The enemy spent the night on the floor.'],
  strips: ['Our boons went home with the enemy.', 'Enemy boons evaporated on contact.'],
  releves: ['Downed meant dead. Nobody came back.', 'Down, up, again: this squad refused to die.'],
};

export function noteCommandant(stats) {
  const parts = Object.fromEntries(Object.entries(CRITERES).map(([k, [poids, score]]) => [k, poids * score(stats)]));
  const somme = Object.values(parts).reduce((a, x) => a + x, 10);
  const note = clamp(Math.round(somme * 2) / 2, 0, 20);
  const triees = Object.entries(parts).sort((a, b) => a[1] - b[1]);
  // La pire composante si elle coûte des points, sinon la meilleure.
  const [cle, valeur] = triees[0][1] < 0 ? triees[0] : triees.at(-1);
  return {
    note,
    verdict: VERDICTS.find(([seuil]) => note >= seuil)[1],
    pique: valeur ? PIQUES[cle][valeur < 0 ? 0 : 1] : null,
    parts,
  };
}
