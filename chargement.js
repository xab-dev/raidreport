// « Load my logs » : les JSON Elite Insights se lisent ici, les .zevtc passent par dps.report.
// Rien ne part sans le clic de l'utilisateur ; `montrer(report)` reçoit la soirée lue.
import { rapport } from './calcul/rapport.js';
import { reduire } from './calcul/reduire.js';
import { convertir } from './dpsreport.js';
import { $, etat, h } from './vue/dom.js';

const SOIREE_MS = 12 * 3600e3; // une soirée = les logs des 12 h avant le plus récent (un raid qui passe minuit reste entier)
const LOG = /\.(zevtc|evtc|evtc\.zip)$/i;
// Un JSON EI fait jusqu'à ~90 Mo, un .zevtc WvW quelques dizaines ; une grosse soirée, une centaine de fights.
// Au-delà, ce n'est pas une soirée.
const JSON_MAX = 200e6;
const LOG_MAX = 100e6;
const FICHIERS_MAX = 300;

// Un fichier qui n'est pas un JSON EI est sauté et nommé ; les autres passent.
async function charger(fichiers, montrer) {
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
  montrer(rapport(fights));
  etat(echecs.length ? `${echecs.length} files skipped: ${echecs.join(', ')}` : null, 'attention');
}

// Envoyer à dps.report rend chaque fight public : la page le dit et attend le clic.
function proposerEnvoi(logs, montrer) {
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
    montrer(rapport(resultat.fights));
    etat(resultat.echecs.length ? `${resultat.echecs.length} fights skipped: ${resultat.echecs.join(', ')}` : null, 'attention');
  }, { once: true });
}

function lireDossier(fichiers, montrer) {
  $('envoi').hidden = true;
  const json = fichiers.filter((f) => /\.json$/i.test(f.name));
  const logs = fichiers.filter((f) => LOG.test(f.name)).sort((a, b) => a.name.localeCompare(b.name));
  const lot = json.length ? json : logs;
  if (!lot.length) return etat('No logs here.', 'attention');
  if (lot.length > FICHIERS_MAX) return etat(`${lot.length} files: more than one raid night. Pick a smaller folder.`, 'alerte');
  const max = json.length ? JSON_MAX : LOG_MAX;
  const gros = lot.find((f) => f.size > max);
  if (gros) return etat(`${gros.name} is too big for a fight log.`, 'alerte');
  return json.length ? charger(json, montrer) : proposerEnvoi(logs, montrer);
}

async function parcourir(dossier, profondeur = 0, trouves = []) {
  for await (const e of dossier.values()) {
    if (e.kind === 'directory' && profondeur < 2) await parcourir(e, profondeur + 1, trouves);
    else if (e.kind === 'file' && (/\.json$/i.test(e.name) || LOG.test(e.name))) trouves.push(await e.getFile());
  }
  return trouves;
}

// Le dossier des logs : Chrome rouvre le sélecteur là où on l'a laissé (même `id`).
async function choisirDossier(montrer) {
  if (!window.showDirectoryPicker) return $('fichiers').click();
  let dossier;
  try {
    dossier = await showDirectoryPicker({ id: 'logs-raidreport', startIn: 'documents' });
  } catch {
    return; // fermé sans choisir
  }
  const tous = await parcourir(dossier);
  const dernier = Math.max(...tous.map((f) => f.lastModified));
  lireDossier(tous.filter((f) => f.lastModified >= dernier - SOIREE_MS), montrer);
}

export function brancherChargement(montrer) {
  $('charger').addEventListener('click', () => choisirDossier(montrer));
  $('fichiers').addEventListener('change', (e) => e.target.files.length && lireDossier([...e.target.files], montrer));
}
