// Notre « GTO » : les bandes visées que l'équipe arrête à la main. Tant qu'une bande n'est pas écrite ici,
// elle se tire de la base (le quart du milieu des joueurs du même rôle) ; écrite, elle passe devant la base.
// Clé : un rôle (`stab`, `support`, `heal`, `strip`, `dps`) ou une profession dans un rôle (`Firebrand/stab`), la seconde passe devant.
// Valeur : { stat: [bas, haut] }, dans l'unité affichée par la page.
export const THEORIE = {
  // Les puits de corruption tous dans la même fenêtre de 5 s, 75 % visés (Xavier, 2026-12-03) : les nécros de la base
  // sont à 64–77 %, un puits part parfois seul quand l'autre nécro est mort ou à terre.
  strip: { puits: [75, 100] },
};
