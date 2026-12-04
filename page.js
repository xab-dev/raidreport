// La page : l'état, l'affichage d'ensemble, la recherche, le menu et le démarrage.
// Les morceaux sont dans vue/ (affichage) et chargement.js (« Load my logs »).
import { brancherChargement } from './chargement.js';
import { brancherPartage } from './partage/partage.js';
import { DATE } from './publier.js';
import { SECTIONS } from './vue/categories.js';
import { $, etat, h, LANGUE } from './vue/dom.js';
import { cartePublier } from './vue/publication.js';
import { carteCategorie, commandant, commandants, historique, pack, personnel } from './vue/rapport.js';

let r = null;        // le report affiché
let moi = null;      // le compte cherché dans la barre de recherche
let tesLogs = false; // le report vient de logs chargés ici (et non d'une soirée publiée) : il peut se publier
let index = null;    // les soirées publiées (raids/index.json)

// Deux vues sur une page : l'accueil (sans ?raid=) et un report ; raidreport.css montre `.accueil-seul` ou `.rapport-seul`.
const vue = (nom) => { document.body.dataset.vue = nom; };

function afficher() {
  vue('rapport');
  const date = new Date(r.debut);
  $('titre').replaceChildren(h('span', { class: 'avant' }, 'Raid of '), date.toLocaleDateString(LANGUE, { weekday: 'long', day: 'numeric', month: 'long' }));
  $('resume').replaceChildren(h('strong', {}, String(r.degats.length)), ' players in the squad · started ',
    h('strong', {}, date.toLocaleTimeString(LANGUE, { hour: '2-digit', minute: '2-digit' })));
  $('pseudos').replaceChildren(...r.degats.map((l) => h('option', { value: l.nom })));
  $('rapport').replaceChildren(...[
    moi && personnel(r, moi),
    commandant(r.commandant),
    commandants(r.commandants),
    pack(r, moi),
    SECTIONS.map((s) => [
      h('h2', { class: 'titre-section' }, s.titre),
      h('div', { class: `grille ${s.classe ?? ''}` }, s.cles.map((cle) => carteCategorie(cle, r, moi))),
    ]),
    tesLogs && cartePublier(r, index, afficher),
    historique(index, { joueur: moi }),
  ].flat(2).filter(Boolean));
}

brancherPartage();
brancherChargement((report) => {
  r = report;
  tesLogs = true;
  afficher();
});

$('recherche').addEventListener('input', (e) => {
  if (!r) return;
  const cherche = e.target.value.trim().toLowerCase();
  const tous = r.degats;
  const exact = tous.find((l) => l.nom.toLowerCase() === cherche || l.compte.toLowerCase() === cherche);
  const debuts = tous.filter((l) => l.nom.toLowerCase().startsWith(cherche) || l.compte.toLowerCase().startsWith(cherche));
  const trouve = cherche ? exact ?? (debuts.length === 1 ? debuts[0] : null) : null;
  // Un joueur reconnu : le Leak Finder devient l'action à faire.
  $('leak').classList.toggle('discret', !trouve);
  $('leak').classList.toggle('principal', !!trouve);
  if ((trouve?.compte ?? null) === moi) return;
  moi = trouve?.compte ?? null;
  afficher();
});

// Le Leak Finder : un nom déjà tapé y mène droit, sinon sa fenêtre le demande.
const versLeak = (nom) => (location.href = `leak/?player=${encodeURIComponent(nom)}`);
$('leak').addEventListener('click', () => {
  const nom = moi ?? $('recherche').value.trim();
  if (nom) return versLeak(nom);
  $('aide-leak').showModal();
});
$('leak-cherche').addEventListener('submit', (e) => {
  e.preventDefault();
  if ($('leak-nom').value.trim()) versLeak($('leak-nom').value.trim());
});

$('theme').addEventListener('click', () => {
  const clair = document.documentElement.dataset.theme !== 'clair';
  document.documentElement.dataset.theme = clair ? 'clair' : '';
  $('theme').setAttribute('aria-checked', String(clair));
});

// Le menu : les fenêtres d'aide d'index.html, et un saut aux soirées passées.
for (const b of document.querySelectorAll('[data-fenetre]')) b.addEventListener('click', () => $(`aide-${b.dataset.fenetre}`).showModal());
for (const b of document.querySelectorAll('dialog .fermer')) b.addEventListener('click', () => b.closest('dialog').close());
$('aller-passes').addEventListener('click', () => $('passes')?.scrollIntoView({ behavior: 'smooth' }));

const lireJson = async (chemin) => {
  try {
    const rep = await fetch(chemin, { cache: 'no-cache' });
    return rep.ok ? await rep.json() : null;
  } catch {
    return null;
  }
};
// Une soirée publiée avant le 3 décembre n'a que le CC du squad.
const soireeLisible = (f) => f?.version === 1 && Array.isArray(f.rapport?.degats) ? { squad: { cc: f.rapport.ccSquad }, ...f.rapport } : null;

// `?raid=AAAA-MM-JJ` : la soirée publiée, en lecture seule (le lien collé dans Discord).
// Sans lui : l'accueil, les dernières soirées et « Load my logs » pour celle de ce soir.
const params = new URLSearchParams(location.search);
const raid = params.get('raid');
const joueur = params.get('player');
vue(raid === null ? 'accueil' : 'rapport');
index = await lireJson('raids/index.json');
$('aller-passes').hidden = !index?.raids?.length;
if (raid !== null) {
  $('charger').hidden = true;
  r = DATE.test(raid) ? soireeLisible(await lireJson(`raids/${raid}.json`)) : null;
  if (!r) etat('This raid is not online yet. GitHub takes about a minute after publishing: reload in a moment.', 'attention');
}
if (r) afficher();
else if (raid === null && !tesLogs) {
  const passes = historique(index, { titre: 'Latest raids', joueur });
  if (passes) $('rapport').replaceChildren(passes);
  else etat('No raid published yet. Load your logs to see tonight’s report.');
}
// `?share` (lien du Leak Finder) ouvre la fenêtre de partage.
if (params.has('share') && !$('aller-partage').hidden) $('aide-partage').showModal();
// `?player=Name` ouvre directement un report perso.
if (joueur && r) {
  $('recherche').value = joueur;
  $('recherche').dispatchEvent(new Event('input'));
}
