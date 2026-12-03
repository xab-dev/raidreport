// « Load your logs » dans « Record your own logs » : un joueur partage ses fights avec la base du Leak Finder.
// Connexion Google (contre les robots), puis chaque fight réduit et préparé (preparer.js) part dans Firestore.
// Les .zevtc passent d'abord par dps.report, comme « Load my logs » ; la fenêtre le dit avant le clic.
import { reduire } from '../calcul/reduire.js';
import { convertir } from '../dpsreport.js';
import { $ } from '../vue/dom.js';
import { APP_CHECK, FIREBASE, VERSION_SDK } from './config.js';
import { preparer } from './preparer.js';

const LOG = /\.(zevtc|evtc|evtc\.zip)$/i;
const FICHIERS_MAX = 300; // une grosse soirée, une centaine de fights : au-delà, ce n'est pas un dossier de logs
const JSON_MAX = 200e6;
const sdk = (m) => import(`https://www.gstatic.com/firebasejs/${VERSION_SDK}/firebase-${m}.js`);

let fb = null; // { auth, db, et les fonctions du SDK }, une fois chargé
let chargement = null;

// Chargé dès que la fenêtre s'ouvre, session relue comprise : au clic, la fenêtre Google part tout de suite
// (après une attente réseau, le navigateur la bloquerait), et un joueur déjà connecté ne se reconnecte pas.
function firebase() {
  chargement ??= (async () => {
    const [{ initializeApp }, auth, store, appCheck] = await Promise.all([sdk('app'), sdk('auth'), sdk('firestore'), sdk('app-check')]);
    const app = initializeApp(FIREBASE);
    // App Check : Firestore n'accepte que les écritures venues de cette page, pas d'un script avec un compte Google.
    // En local, reCAPTCHA refuse l'attestation : un jeton de débogage, enregistré dans la console (docs/FIREBASE.md).
    if (['localhost', '127.0.0.1'].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    appCheck.initializeAppCheck(app, { provider: new appCheck.ReCaptchaEnterpriseProvider(APP_CHECK), isTokenAutoRefreshEnabled: true });
    const f = { ...auth, ...store, auth: auth.getAuth(app), db: store.getFirestore(app) };
    await f.auth.authStateReady();
    fb = f;
    if (f.auth.currentUser) {
      $('partage-charger').textContent = 'Load your logs';
      $('partage-effacer').hidden = false;
    }
    return f;
  })();
  return chargement;
}

async function connecte() {
  const f = await firebase();
  if (!f.auth.currentUser) await f.signInWithPopup(f.auth, new f.GoogleAuthProvider());
  return f;
}

const dire = (texte) => ($('partage-etat').textContent = texte);

async function lireFichiers(fichiers) {
  const json = fichiers.filter((f) => /\.json$/i.test(f.name) && f.size <= JSON_MAX);
  const logs = fichiers.filter((f) => LOG.test(f.name));
  const fights = [], echecs = [];
  for (const f of json) {
    try {
      fights.push(reduire(JSON.parse(await f.text())));
    } catch (err) {
      echecs.push(`${f.name} (${err.message})`);
    }
  }
  if (logs.length) {
    const r = await convertir(logs, (fait, total) => dire(`Converting on dps.report: ${fait} of ${total} fights…`));
    fights.push(...r.fights);
    echecs.push(...r.echecs);
  }
  return { fights, echecs };
}

async function partager(fichiers) {
  if (fichiers.length > FICHIERS_MAX) return dire(`${fichiers.length} files: pick one night or a few at a time.`);
  try {
    const f = await connecte();
    const { fights, echecs } = await lireFichiers(fichiers);
    let envoyes = 0;
    for (const fight of fights) {
      try {
        const { version, json } = preparer(fight);
        await f.addDoc(f.collection(f.db, 'fights'), { uid: f.auth.currentUser.uid, envoye: f.serverTimestamp(), version, json });
        dire(`Sharing: ${++envoyes} of ${fights.length} fights…`);
      } catch (err) {
        echecs.push(err.message);
      }
    }
    dire(`${envoyes} ${envoyes === 1 ? 'fight' : 'fights'} shared, thank you.` + (echecs.length ? ` ${echecs.length} skipped: ${[...new Set(echecs)].slice(0, 3).join('; ')}.` : ''));
    $('partage-effacer').hidden = false;
  } catch (err) {
    dire(`Nothing shared: ${err.message}`);
  }
}

async function effacer() {
  try {
    const f = await connecte();
    const mes = await f.getDocs(f.query(f.collection(f.db, 'fights'), f.where('uid', '==', f.auth.currentUser.uid)));
    await Promise.all(mes.docs.map((d) => f.deleteDoc(d.ref)));
    dire(`${mes.size} shared ${mes.size === 1 ? 'fight' : 'fights'} deleted.`);
  } catch (err) {
    dire(`Could not delete: ${err.message}`);
  }
}

// La connexion (une fenêtre Google) et le choix des fichiers demandent chacun un vrai clic : deux temps.
async function boutonCharger() {
  if (fb?.auth.currentUser) return $('partage-fichiers').click();
  try {
    await connecte();
    $('partage-charger').textContent = 'Load your logs';
    $('partage-effacer').hidden = false;
    dire(`Signed in. Now pick your logs.`);
  } catch (err) {
    dire(`Sign-in failed: ${err.message}`);
  }
}

export function brancherPartage() {
  if (!FIREBASE) return; // pas encore de projet Firebase : la section reste cachée
  $('partage').hidden = false;
  // La fenêtre « Record your own logs » s'ouvre par le menu ou sous la carte Healing : on guette son ouverture.
  new MutationObserver(() => $('aide-logs').open && firebase().catch((err) => dire(`Sharing unavailable: ${err.message}`)))
    .observe($('aide-logs'), { attributes: true, attributeFilter: ['open'] });
  $('partage-charger').addEventListener('click', boutonCharger);
  $('partage-fichiers').addEventListener('change', (e) => e.target.files.length && partager([...e.target.files]));
  $('partage-effacer').addEventListener('click', effacer);
}
