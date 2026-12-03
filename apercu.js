// L'aperçu dans Discord : une petite page par soirée publiée, avec les balises Open Graph que lit Discord.
// Discord ne lance pas le JavaScript et ignore `?raid=` : sans cette page, le lien n'aurait pas de carte.
// Un visiteur, lui, est renvoyé aussitôt vers la page du report.
import { PALIERS_NOTE } from './calcul/note.js';
import { duree, kd, LANGUE, note } from './vue/dom.js';

// La barre de couleur de la carte suit la note, comme le cadran de la page (couleurs d'état de Foudre, nuit).
const COULEURS = ['#ff7f7f', '#ffc24a', '#7fe0a6'];

const echapper = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// `site` : l'adresse du site, terminée par « / ».
export function pageApercu(r, date, site) {
  const c = r.commandant;
  const jour = new Date(r.debut).toLocaleDateString(LANGUE, { weekday: 'long', day: 'numeric', month: 'long' });
  const titre = `Raid of ${jour}${c.nom ? ` · ${c.nom}` : ''}`;
  const description = [
    `Tag rating ${note(c.note)}/20. ${c.verdict}`,
    `${c.fights} fights · ${duree(c.dureeMs)} · KD ${kd(c.kd)} (${c.kills} kills, ${c.morts} deaths) · ${r.degats.length} players`,
  ].join('\n');
  const couleur = COULEURS[PALIERS_NOTE.filter((p) => c.note >= p).length];
  const report = `${site}?raid=${date}`;
  const meta = (attr, cle, valeur) => `<meta ${attr}="${cle}" content="${echapper(valeur)}">`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${echapper(titre)} · RaidReport</title>
${meta('property', 'og:site_name', 'RaidReport · WvW')}
${meta('property', 'og:type', 'website')}
${meta('property', 'og:title', titre)}
${meta('property', 'og:description', description)}
${meta('property', 'og:url', `${site}raids/${date}.html`)}
${meta('property', 'og:image', `${site}apple-touch-icon.png`)}
${meta('name', 'theme-color', couleur)}
<meta http-equiv="refresh" content="0; url=${echapper(report)}">
</head>
<body><p><a href="${echapper(report)}">Open the report</a></p></body>
</html>
`;
}
