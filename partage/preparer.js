// Un fight réduit (reduire.js) → ce qu'on envoie à la base partagée du Leak Finder (Firestore).
// Fonction pure : la page et les tests la partagent. N'envoie que ce que la base lit, avec le moins de données personnelles :
// les comptes du squad sans leur numéro, les joueurs hors squad sans nom (ils restent pour garder l'ordre des
// cibles de soin de l'addon healing stats).
import { ficheFight, sansNumero } from '../calcul/base.js';

// Version de ce qu'on envoie : la lecture (outils/collecte.mjs) la vérifie.
export const VERSION_ENVOI = 1;
// Firestore refuse un document de plus de 1 Mio ; un fight réduit fait ~85 Ko, un très gros ~300 Ko, et ses séries
// seconde par seconde grossissent avec sa durée : 50 joueurs pendant 20 min en font près d'1 Mo à elles seules.
export const TAILLE_MAX = 900000;
// Trop gros : le fight part sans ses séries (spikes et synchro du burst inconnus) plutôt que pas du tout.
function sansSeries(f) {
  for (const p of f.players) {
    delete p.damage1S;
    if (p.extHealingStats) delete p.extHealingStats.healing1S;
  }
  return f;
}

// Lève une erreur (en anglais : la page l'affiche) si le fight n'a rien à faire dans la base.
export function preparer(fight) {
  const f = structuredClone(fight);
  for (const p of f.players) {
    if (p.notInSquad) Object.assign(p, { account: '-', name: '-' });
    else p.account = sansNumero(p.account);
  }
  ficheFight(f); // WvW, d'après le dernier patch, un squad présent
  let json = JSON.stringify(f);
  if (json.length > TAILLE_MAX) json = JSON.stringify(sansSeries(f));
  if (json.length > TAILLE_MAX) throw new Error('fight too big to share');
  return { version: VERSION_ENVOI, json };
}
