import { rapport } from './calcul/rapport.js';
import { PALIERS_NOTE } from './calcul/note.js';
import { PROFESSIONS } from './professions.js';
import { reduire } from './calcul/reduire.js';
import { convertir } from './dpsreport.js';
import { DATE, dateSoiree, depotDuSite, ecrireConfig, lireConfig, publier } from './publier.js';

const SOIREE_MS = 12 * 3600e3; // une soirée = les logs des 12 h avant le plus récent (un raid qui passe minuit reste entier)
const LANGUE = 'en-GB';
const $ = (id) => document.getElementById(id);
let r = null;     // le report affiché
let moi = null;   // le compte cherché dans la barre de recherche
let tesLogs = false; // le report vient de logs chargés ici (et non d'une soirée publiée) : il peut se publier
let index = null;    // les soirées publiées (raids/index.json)

// Les noms viennent des logs : jamais d'innerHTML.
function h(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v; // la CSP de index.html refuse l'attribut style
    else e.setAttribute(k, v);
  }
  e.append(...enfants.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const nombre = (x, d = 0) => new Intl.NumberFormat(LANGUE, { maximumFractionDigits: d, minimumFractionDigits: d }).format(x);
const court = (x) => new Intl.NumberFormat(LANGUE, { notation: 'compact', maximumFractionDigits: 1 }).format(x);
// Au-delà de 10 000, les chiffres se lisent en milliers (122.1K) : six chiffres et un /min, l'œil décroche.
const valeur = (x, d = 0) => (x >= 1e4 ? court(x) : nombre(x, d));
const pourcent =(x) => new Intl.NumberFormat(LANGUE, { style: 'percent' }).format(x);
const duree = (ms) => {
  const min = Math.round(ms / 60000);
  return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min} min`;
};
// Icônes du jeu, copiées dans icones/ (la CSP refuse les images d'ailleurs).
const icone = (nom) => h('img', { class: 'icone', src: `icones/${nom}.png`, alt: '', width: '20', height: '20' });
// L'icône de profession sert de masque, peint à la couleur de sa profession de base (raidreport.css).
function metier(profession) {
  const base = Object.hasOwn(PROFESSIONS, profession) ? PROFESSIONS[profession] : null;
  if (!base) return null;
  const masque = `url("icones/${profession.toLowerCase()}.png")`;
  return h('span', { class: `icone metier ${base}`, title: profession, 'aria-hidden': 'true', style: `-webkit-mask-image:${masque};mask-image:${masque}` });
}
// Les couleurs vont aux chiffres, jamais aux pseudos : on ne cible personne (Xavier, 2026-12-02).
// KD : sous 1, le squad meurt plus qu'il ne tue ; dès 2, la soirée roule.
const PALIERS_KD = [1, 2];
const teinte = (x, [bas, haut]) => (x === null ? '' : x < bas ? 'teinte-alerte' : x < haut ? 'teinte-attention' : 'teinte-ok');
const rangTexte = (n) => n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');

// Les classements, dans l'ordre de la page ; la recherche les reprend tous.
const CATEGORIES = [
  { cle: 'distance', titre: 'Distance to tag', lignes: (r) => r.distance, unite: '', jauge: false },
  { cle: 'degats', titre: 'Down contribution', lignes: (r) => r.degats, unite: '/min', sous: 'Damage that put an enemy down, per minute present. The % is the share of all damage that did.',
    extra: (l) => `${l.efficacite === null ? '—' : pourcent(l.efficacite)} · ${court(l.degatsTotaux)} total damage` },
  { cle: 'strips', titre: 'Strips', lignes: (r) => r.strips, d: 1, unite: '/min', sous: 'Boons removed or corrupted, per minute present.' },
  { cle: 'cc', titre: 'Crowd control', lignes: (r) => r.cc, d: 1, unite: '/min', sous: 'Stuns, knockdowns, pushes, pulls… all CC together, per minute present.',
    extra: (l) => `${nombre(l.ccDown)} led to a down`, entete: (r) => ccSquad(r.ccSquad) },
  { cle: 'stab', icone: 'stab', titre: 'Stability', lignes: (r) => r.boons.stab, unite: ' s/min', sous: 'Seconds of stability given to the squad per minute (one stack for one second = 1).' },
  { cle: 'resistance', icone: 'resistance', titre: 'Resistance', lignes: (r) => r.boons.resistance, unite: ' s/min', sous: 'Seconds of resistance given to the squad per minute.' },
  { cle: 'aegis', icone: 'aegis', titre: 'Aegis', lignes: (r) => r.boons.aegis, unite: ' s/min', sous: 'Seconds of aegis given to the squad per minute.' },
  { cle: 'blocks', titre: 'Blocks', lignes: (r) => r.blocks, d: 1, unite: '/min', sous: 'Hits blocked per minute present.' },
  { cle: 'might', icone: 'might', titre: 'Might', lignes: (r) => r.boons.might, unite: ' s/min', sous: 'Seconds of might given to the squad per minute (one stack for one second = 1).' },
  { cle: 'fury', icone: 'fury', titre: 'Fury', lignes: (r) => r.boons.fury, unite: ' s/min', sous: 'Seconds of fury given to the squad per minute.' },
  { cle: 'superspeed', icone: 'superspeed', titre: 'Superspeed', lignes: (r) => r.boons.superspeed, unite: ' s/min', sous: 'Seconds of superspeed given to the squad per minute.' },
  { cle: 'heal', titre: 'Healing', lignes: (r) => r.heal, unite: '/min', sous: 'Healing given to others, per minute present.', addon: true },
  { cle: 'barriere', titre: 'Barrier', lignes: (r) => r.barriere, unite: '/min', sous: 'Barrier given to others, per minute present.', addon: true },
  { cle: 'cleanses', titre: 'Cleanses', lignes: (r) => r.cleanses, d: 1, unite: '/min', sous: 'Conditions removed from others, per minute present.' },
];
const categorie = (cle) => CATEGORIES.find((c) => c.cle === cle);
// Les sections de la page ; le report perso reprend le même découpage. Blocks va avec le combat (Xavier, 2026-12-03).
const SECTIONS = [
  { titre: 'The fight', cles: ['degats', 'strips', 'cc', 'blocks'], classe: 'paire' },
  { titre: 'Boons', cles: ['stab', 'resistance', 'aegis', 'might', 'fury', 'superspeed'] },
  { titre: 'Support', cles: ['heal', 'barriere', 'cleanses'] },
];

const qui = (l) => h('div', { class: 'qui' }, h('span', { class: 'nom' }, l.nom), h('span', { class: 'petit doux' }, `${l.profession} · ${nombre(l.minutes, 1)} min`));

const rangCase = (rang) => h('span', { class: rang === 1 ? 'rang premier' : 'rang' }, String(rang));

function ligne(l, rang, max, { d = 0, unite = '', extra, jauge = true }) {
  return h('li', { class: l.compte === moi ? 'moi' : '' },
    rangCase(rang),
    metier(l.profession),
    qui(l),
    h('span', { class: 'valeur-ligne' }, `${valeur(l.valeur, d)}${unite}`),
    extra && h('span', { class: 'extra petit doux' }, extra(l)),
    jauge && h('div', { class: 'jauge', 'aria-hidden': 'true' }, h('i', { style: `width:${max ? (100 * l.valeur) / max : 0}%` })),
  );
}

// Un top 3 ; le joueur cherché s'ajoute dessous s'il n'y est pas ; « See all » déplie le reste.
function classement(lignes, opts = {}) {
  if (!lignes.length) return h('p', { class: 'petit doux' }, 'Nobody in the logs.');
  const max = lignes[0].valeur;
  const rangMoi = lignes.findIndex((l) => l.compte === moi);
  const tete = h('ul', { class: 'liste classement' }, lignes.slice(0, 3).map((l, i) => ligne(l, i + 1, max, opts)),
    rangMoi >= 3 && ligne(lignes[rangMoi], rangMoi + 1, max, opts));
  if (lignes.length <= 3) return tete;
  const reste = h('div', { class: 'tout', hidden: '' }, h('ul', { class: 'liste classement compact' },
    lignes.slice(3).map((l, i) => ligne(l, i + 4, max, opts))));
  const libelle = `See the whole squad (${lignes.length})`;
  const bouton = h('button', { class: 'bouton discret deplier', type: 'button', 'aria-expanded': 'false' }, libelle);
  const boite = h('div', {}, tete, reste, bouton);
  bouton.addEventListener('click', () => {
    const ouvrir = bouton.getAttribute('aria-expanded') === 'false';
    bouton.setAttribute('aria-expanded', String(ouvrir));
    bouton.textContent = ouvrir ? 'Fold' : libelle;
    window.Foudre ? Foudre.deplier(boite, reste, ouvrir) : (reste.hidden = !ouvrir);
  });
  return boite;
}

const carte = (titre, sous, ...corps) => h('article', { class: 'carte' }, h('h3', {}, ...[titre].flat()), sous && h('p', { class: 'sous' }, sous), ...corps);
const carteCategorie = (cle) => {
  const c = categorie(cle);
  // L'addon ne compte que chez qui l'a : sans le dire, un healer croirait qu'il ne soigne rien.
  return carte(c.icone ? [icone(c.icone), c.titre] : c.titre, c.sous, c.entete?.(r), classement(c.lignes(r), c),
    c.addon && h('p', { class: 'petit doux' }, "Not in this ranking? You probably don't have the arcdps healing stats addon. ", boutonFenetre('logs', 'How to install it')));
};
// Les fenêtres d'aide sont écrites dans index.html ; un bouton n'a qu'à les ouvrir.
function boutonFenetre(id, texte) {
  const b = h('button', { class: 'lien', type: 'button' }, texte);
  b.addEventListener('click', () => $(`aide-${id}`).showModal());
  return b;
}
const chiffre = (nom, valeur, detail, classe = '') => h('div', { class: 'chiffre' }, h('div', { class: 'nom' }, nom), h('div', { class: `valeur ${classe}` }, valeur), detail && h('div', { class: 'detail' }, detail));
// Un joueur seul fait peu de CC ; ce que dit le chiffre, c'est le squad face à l'ennemi.
const ccSquad = ({ donnes, recus }) => h('div', { class: 'cc-squad' },
  chiffre('Squad CC given', nombre(donnes), recus ? `${nombre(donnes / recus, 2)} per CC taken` : null),
  chiffre('Squad CC taken', nombre(recus)));
const kd = (x) => (x === null ? '—' : nombre(x, 2));
const note = (n) => nombre(n, n % 1 ? 1 : 0);

function commandant(c) {
  // La note est ce dont on parlera sur Discord : elle va à côté du nom, les chiffres dessous.
  return h('section', { class: 'carte commandant' },
    h('div', {}, h('p', { class: 'petit doux' }, 'Commander'), h('h2', {}, metier(c.profession), c.nom ?? 'No tag'), h('p', { class: 'doux' }, c.profession ?? '')),
    h('div', { class: 'note' },
      h('div', { class: `note-chiffre ${teinte(c.note, PALIERS_NOTE)}` }, note(c.note), h('span', {}, '/20')),
      h('div', {}, h('p', { class: 'petit doux' }, 'Tag rating, highly subjective'), h('p', { class: 'verdict' }, c.verdict), c.pique && h('p', { class: 'doux' }, c.pique)),
    ),
    h('div', { class: 'chiffres' },
      chiffre('Fights', String(c.fights)),
      chiffre('Raid length', duree(c.dureeMs), 'breaks included'),
      chiffre('KD', kd(c.kd), `${c.kills} kills · ${c.morts} deaths`, teinte(c.kd, PALIERS_KD)),
      chiffre('Not finished', String(c.downsNonAcheves), 'downed enemies who got back up'),
    ));
}

// Plusieurs tags dans la soirée : chacun noté sur ses propres fights.
function commandants(liste) {
  if (liste.length < 2) return null;
  return carte('The commanders', 'The tag changed hands tonight: each commander rated on their own fights.',
    h('ul', { class: 'liste classement' }, liste.map((t, i) => h('li', {},
      rangCase(i + 1),
      metier(t.profession),
      h('div', { class: 'qui' }, h('span', { class: 'nom' }, t.nom), h('span', { class: 'petit doux' }, `${t.profession} · ${t.fights} fights · ${duree(t.ms)}`)),
      h('span', { class: `valeur-ligne ${teinte(t.note, PALIERS_NOTE)}` }, `${note(t.note)}/20`,
        h('small', {}, 'KD ', h('span', { class: teinte(t.kd, PALIERS_KD) }, kd(t.kd))))))));
}

function pack() {
  const lignes = r.distance;
  const opts = { jauge: false };
  const sous = 'Average distance to the tag, in game units. The commander is left out.';
  if (!lignes.length) return carte('The pack', sous, classement(lignes));
  return carte('The pack', sous,
    h('div', { class: 'deux' },
      h('div', {}, h('h4', {}, 'Tightest'), classement(lignes, opts)),
      h('div', {}, h('h4', {}, 'Furthest'), classement([...lignes].reverse(), opts))));
}

// Le report personnel : la place du joueur cherché dans chaque classement.
// Groupé comme la page, le podium marqué : on voit d'un coup d'œil où l'on brille.
function personnel() {
  const place = (cle) => {
    const c = categorie(cle);
    const lignes = c.lignes(r);
    const i = lignes.findIndex((l) => l.compte === moi);
    return i < 0 ? null : { c, l: lignes[i], rang: i + 1, sur: lignes.length };
  };
  const groupes = [{ titre: 'The pack', cles: ['distance'] }, ...SECTIONS]
    .map((s) => ({ titre: s.titre, places: s.cles.map(place).filter(Boolean) }))
    .filter((g) => g.places.length);
  if (!groupes.length) return null;
  const { l } = groupes[0].places[0];
  // Zéro : pas son rôle ce soir, un rang n'y voudrait rien dire.
  const tuile = ({ c, l, rang, sur }) => h('li', { class: !l.valeur ? 'vide' : rang <= 3 ? 'podium' : '' },
    h('span', { class: 'petit doux' }, c.icone && icone(c.icone), c.titre),
    h('strong', {}, l.valeur ? `${valeur(l.valeur, c.d ?? 0)}${c.unite}` : '—'),
    h('span', { class: 'petit rang-perso' }, l.valeur ? `${rangTexte(rang)} of ${sur}` : 'not your role tonight'));
  return h('section', { class: 'carte personnel' },
    h('p', { class: 'petit doux' }, 'Your report'),
    h('h2', {}, metier(l.profession), l.nom), h('p', { class: 'doux' }, `${l.profession} · ${nombre(l.minutes, 1)} min present`),
    groupes.map((g) => h('div', { class: 'groupe' }, h('h4', {}, g.titre), h('ul', { class: 'places' }, g.places.map(tuile)))));
}

function afficher() {
  const date = new Date(r.debut);
  $('titre').textContent = `Raid of ${date.toLocaleDateString(LANGUE, { weekday: 'long', day: 'numeric', month: 'long' })}`;
  $('resume').textContent = `${r.degats.length} players in the squad · started ${date.toLocaleTimeString(LANGUE, { hour: '2-digit', minute: '2-digit' })}`;
  $('pseudos').replaceChildren(...r.degats.map((l) => h('option', { value: l.nom })));
  $('rapport').replaceChildren(...[
    moi && personnel(),
    commandant(r.commandant),
    commandants(r.commandants),
    pack(),
    SECTIONS.map((s) => [
      h('h2', { class: 'titre-section' }, s.titre),
      h('div', { class: `grille ${s.classe ?? ''}` }, s.cles.map(carteCategorie)),
    ]),
    tesLogs && cartePublier(),
    historique(),
  ].flat(2).filter(Boolean));
}

// Le lien de la soirée : l'adresse du site sur GitHub Pages, même si l'on publie depuis la page locale.
const lienSoiree = (depot, date) => {
  const [owner, nom] = depot.split('/');
  return `https://${owner.toLowerCase()}.github.io/${nom}/?raid=${date}`;
};

// Publier demande une clé d'écriture sur le dépôt du site : sans elle, personne ne remplit l'historique.
function cartePublier() {
  const config = lireConfig();
  const retour = h('p', { class: 'petit', hidden: '' });
  const dire = (texte, genre = 'info') => Object.assign(retour, { hidden: false, className: `etat retour ${genre}`, textContent: texte });
  const reglages = h('div', { class: 'reglages', hidden: '' });
  const ouvrirReglages = h('button', { class: 'bouton discret', type: 'button' }, config ? 'Settings' : 'Set up publishing');
  ouvrirReglages.addEventListener('click', () => {
    reglages.replaceChildren(...formulaire(config));
    reglages.hidden = false;
  });
  if (!config) {
    return carte('Publish', 'Put this report online at its own address, for the whole alliance. Only the owner of the site can.', ouvrirReglages, reglages);
  }
  const date = dateSoiree(r.debut);
  // Deux raids le même jour : le second remplace le premier, le bouton le dit.
  const existe = index?.raids?.some((x) => x.date === date);
  const bouton = h('button', { class: 'bouton principal', type: 'button' }, existe ? `Replace the raid of ${date}` : 'Publish tonight');
  bouton.addEventListener('click', async () => {
    if (bouton.disabled) return;
    bouton.disabled = true;
    const lien = lienSoiree(config.depot, date);
    // Copier d'abord : le presse-papiers veut le clic tout frais, pas après l'attente de GitHub.
    const copie = await navigator.clipboard?.writeText(lien).then(() => true, () => false);
    dire('Publishing…');
    try {
      await publier(r, config);
      dire(copie ? `Published. Link copied, paste it in Discord: ${lien}. It is online in about a minute.` : `Published. Copy the link: ${lien}. It is online in about a minute.`, 'ok');
    } catch (err) {
      dire(`Not published: ${err.message}.${copie ? ' The copied link does not work yet.' : ''}`, 'alerte');
    } finally {
      bouton.disabled = false;
    }
  });
  return carte('Publish', `Tonight's report goes online at its own address (${date}), the link is copied for Discord. Publishing again the same night replaces it.`,
    h('div', { class: 'gestes' }, bouton, ouvrirReglages), retour, reglages);
}

function formulaire(config) {
  const depot = h('input', { class: 'champ', type: 'text', placeholder: 'owner/raidreport', autocomplete: 'off' });
  const jeton = h('input', { class: 'champ', type: 'password', placeholder: 'github_pat_…', autocomplete: 'off' });
  depot.value = config?.depot ?? depotDuSite(location.href);
  jeton.value = config?.jeton ?? ''; // la propriété, pas l'attribut : la clé ne s'écrit pas dans le DOM
  const garder = h('button', { class: 'bouton principal', type: 'button' }, 'Save');
  const oublier = h('button', { class: 'bouton discret', type: 'button' }, 'Forget the key');
  garder.addEventListener('click', () => {
    if (!/^[\w.-]+\/[\w.-]+$/.test(depot.value.trim()) || !jeton.value.trim()) return;
    ecrireConfig({ depot: depot.value.trim(), jeton: jeton.value.trim() });
    afficher();
  });
  oublier.addEventListener('click', () => {
    ecrireConfig(null);
    afficher();
  });
  return [
    h('label', { class: 'petit doux' }, 'Site repository', depot),
    h('label', { class: 'petit doux' }, 'GitHub key (fine-grained, Contents: read and write on this repository only). It stays in this browser.', jeton),
    h('div', { class: 'gestes' }, garder, config && oublier),
  ];
}

function historique() {
  if (!index?.raids?.length) return null;
  const passes = carte('Past raids', null, h('ul', { class: 'liste raids' }, index.raids.filter((x) => DATE.test(x.date)).map((x) => {
    const k = x.morts ? x.kills / x.morts : null;
    return h('li', {},
      h('a', { href: `?raid=${x.date}` }, new Date(`${x.date}T12:00`).toLocaleDateString(LANGUE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })),
      h('span', { class: 'petit doux' }, `${x.commandant ?? 'No tag'} · ${x.fights} fights · KD `, h('span', { class: teinte(k, PALIERS_KD) }, kd(k))));
  })));
  passes.id = 'passes';
  return passes;
}

function etat(texte, genre = 'info') {
  $('etat').hidden = !texte;
  $('etat').className = `etat ${genre}`;
  $('etat').textContent = texte ?? '';
}

// Un fichier qui n'est pas un JSON EI est sauté et nommé ; les autres passent.
async function charger(fichiers) {
  etat(`Reading ${fichiers.length} files…`);
  const fights = [], echecs = [];
  for (const f of fichiers) {
    try {
      fights.push(reduire(JSON.parse(await f.text())));
    } catch (err) {
      echecs.push(`${f.name} (${err.message})`);
    }
  }
  if (!fights.length) return etat(`These files don't read as Elite Insights JSON: ${echecs[0] ?? ''}`, 'alerte');
  r = rapport(fights);
  tesLogs = true;
  afficher();
  etat(echecs.length ? `${echecs.length} files skipped: ${echecs.join(', ')}` : null, 'attention');
}

// Envoyer à dps.report rend chaque fight public : la page le dit et attend le clic.
function proposerEnvoi(logs) {
  etat(null);
  const bouton = h('button', { class: 'bouton principal', type: 'button' }, `Upload ${logs.length} fights`);
  $('envoi').replaceChildren(
    h('p', {}, `${logs.length} ArcDPS logs from tonight. To read them, each fight is uploaded to dps.report and gets a public link there.`),
    bouton);
  $('envoi').hidden = false;
  bouton.addEventListener('click', async () => {
    $('envoi').hidden = true;
    const resultat = await convertir(logs, (fait, total) => etat(`Uploading to dps.report: ${fait} of ${total} fights…`));
    if (!resultat.fights.length) return etat(`No fight could be converted: ${resultat.echecs[0] ?? ''}`, 'alerte');
    r = rapport(resultat.fights);
    tesLogs = true;
    afficher();
    etat(resultat.echecs.length ? `${resultat.echecs.length} fights skipped: ${resultat.echecs.join(', ')}` : null, 'attention');
  }, { once: true });
}

const LOG = /\.(zevtc|evtc|evtc\.zip)$/i;
// Bornes de « Load my logs » : un JSON EI fait jusqu'à ~90 Mo, un .zevtc WvW quelques dizaines ;
// une grosse soirée, une centaine de fights. Au-delà, ce n'est pas une soirée.
const JSON_MAX = 200e6;
const LOG_MAX = 100e6;
const FICHIERS_MAX = 300;

async function lireDossier(fichiers) {
  $('envoi').hidden = true;
  const json = fichiers.filter((f) => /\.json$/i.test(f.name));
  const logs = fichiers.filter((f) => LOG.test(f.name)).sort((a, b) => a.name.localeCompare(b.name));
  const lot = json.length ? json : logs;
  if (!lot.length) return etat('No logs here.', 'attention');
  if (lot.length > FICHIERS_MAX) return etat(`${lot.length} files: more than one raid night. Pick a smaller folder.`, 'alerte');
  const max = json.length ? JSON_MAX : LOG_MAX;
  const gros = lot.find((f) => f.size > max);
  if (gros) return etat(`${gros.name} is too big for a fight log.`, 'alerte');
  return json.length ? charger(json) : proposerEnvoi(logs);
}

async function parcourir(dossier, profondeur = 0, trouves = []) {
  for await (const e of dossier.values()) {
    if (e.kind === 'directory' && profondeur < 2) await parcourir(e, profondeur + 1, trouves);
    else if (e.kind === 'file' && (/\.json$/i.test(e.name) || LOG.test(e.name))) trouves.push(await e.getFile());
  }
  return trouves;
}

// Le dossier des logs : Chrome rouvre le sélecteur là où on l'a laissé (même `id`).
async function choisirDossier() {
  if (!window.showDirectoryPicker) return $('fichiers').click();
  let dossier;
  try {
    dossier = await showDirectoryPicker({ id: 'logs-raidreport', startIn: 'documents' });
  } catch {
    return; // fermé sans choisir
  }
  const tous = await parcourir(dossier);
  const dernier = Math.max(...tous.map((f) => f.lastModified));
  lireDossier(tous.filter((f) => f.lastModified >= dernier - SOIREE_MS));
}

$('charger').addEventListener('click', choisirDossier);
$('fichiers').addEventListener('change', (e) => e.target.files.length && lireDossier([...e.target.files]));

$('recherche').addEventListener('input', (e) => {
  if (!r) return;
  const cherche = e.target.value.trim().toLowerCase();
  const tous = r.degats;
  const exact = tous.find((l) => l.nom.toLowerCase() === cherche || l.compte.toLowerCase() === cherche);
  const debuts = tous.filter((l) => l.nom.toLowerCase().startsWith(cherche) || l.compte.toLowerCase().startsWith(cherche));
  const trouve = cherche ? exact ?? (debuts.length === 1 ? debuts[0] : null) : null;
  if ((trouve?.compte ?? null) === moi) return;
  moi = trouve?.compte ?? null;
  afficher();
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
const soireeLisible = (f) => f?.version === 1 && Array.isArray(f.rapport?.degats) ? f.rapport : null;

// `?raid=AAAA-MM-JJ` : la soirée publiée, en lecture seule (le lien collé dans Discord).
// Sans lui : la dernière soirée publiée, et « Load my logs » pour celle de ce soir.
const params = new URLSearchParams(location.search);
const raid = params.get('raid');
index = await lireJson('raids/index.json');
$('aller-passes').hidden = !index?.raids?.length;
if (raid !== null) {
  $('charger').hidden = true;
  r = DATE.test(raid) ? soireeLisible(await lireJson(`raids/${raid}.json`)) : null;
  if (!r) etat('This raid is not online yet. GitHub takes about a minute after publishing: reload in a moment.', 'attention');
} else {
  // La plus récente qui se lit : juste après une publication, GitHub Pages peut servir l'index avant le report.
  for (const x of (index?.raids ?? []).filter((x) => DATE.test(x.date)).slice(0, 3)) {
    r = soireeLisible(await lireJson(`raids/${x.date}.json`));
    if (r) break;
  }
  if (!r) etat('No raid published yet. Load your logs to see tonight’s report.');
}
if (r) afficher();
else $('rapport').replaceChildren(...[historique()].filter(Boolean));
// `?player=Name` ouvre directement un report perso.
const joueur = params.get('player');
if (joueur && r) {
  $('recherche').value = joueur;
  $('recherche').dispatchEvent(new Event('input'));
}
