// La note du commandant, sur 20 : subjective et pour rire (docs/SPEC.md, « La note »).
// Trois composantes autour d'une base de 10 ; chaque seuil a son pourquoi ici, et nulle part ailleurs.

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

// KD : 1 = neutre ; chaque doublement (ou division par deux) vaut 4 points, plafonné à ±5.
const kd = ({ kills, morts }) => (morts ? clamp(4 * Math.log2(Math.max(kills, 0.5) / morts), -5, 5) : kills ? 5 : 0);
// Finition : 70 % des ennemis à terre achevés, c'est la norme d'un raid correct ; ±3 au plus.
const finition = ({ kills, downsEnnemis }) => (downsEnnemis ? clamp((kills / downsEnnemis - 0.7) * 10, -3, 3) : 0);
// Pack : la moitié du squad à moins de 400 du tag = neutre (la portée de la plupart des soutiens) ; 200 = +2, 800 = −2 ; ±3 au plus.
const pack = ({ distanceMediane }) => (distanceMediane ? clamp(2 * Math.log2(400 / distanceMediane), -3, 3) : 0);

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
};

export function noteCommandant(stats) {
  const parts = { kd: kd(stats), finition: finition(stats), pack: pack(stats) };
  const note = clamp(Math.round((10 + parts.kd + parts.finition + parts.pack) * 2) / 2, 0, 20);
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
