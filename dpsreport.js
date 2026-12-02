// dps.report convertit chaque log ArcDPS avec Elite Insights ; chaque fight y devient un lien public (docs/METHODE.md).
import { reduire } from './calcul/reduire.js';

const API = 'https://dps.report';
const ECART_MS = 2500; // dps.report accepte 25 envois par minute
const MEMOIRE = 'raidreport.dpsreport'; // log déjà envoyé → son id, pour ne jamais l'envoyer deux fois

const cle = (f) => `${f.name}|${f.size}|${f.lastModified}`;
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function envoyer(fichier) {
  const corps = new FormData();
  corps.append('file', fichier);
  const rep = await fetch(`${API}/uploadContent?json=1&detailedwvw=true`, { method: 'POST', body: corps });
  const r = await rep.json().catch(() => ({}));
  if (!rep.ok || r.error || !r.id) throw new Error(r.error ?? `HTTP ${rep.status}`);
  return { id: r.id };
}

function relireMemoire() {
  try {
    return JSON.parse(localStorage.getItem(MEMOIRE) ?? '{}') ?? {};
  } catch {
    return {}; // mémoire abîmée : on renvoie les logs plutôt que de bloquer
  }
}

async function lire(id) {
  const rep = await fetch(`${API}/getJson?id=${encodeURIComponent(id)}`);
  if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
  return reduire(await rep.json());
}

// Les envois partent tous les ECART_MS sans attendre que dps.report ait fini le précédent :
// sa conversion (plusieurs secondes par fight) se chevauche. `progres(fait, total)` suit l'avancée.
export async function convertir(fichiers, progres) {
  const memoire = relireMemoire();
  let fait = 0, prochainEnvoi = 0;
  progres(0, fichiers.length);
  const resultats = await Promise.all(fichiers.map(async (f) => {
    let log = memoire[cle(f)];
    const attente = log ? 0 : Math.max(0, prochainEnvoi - Date.now());
    if (!log) prochainEnvoi = Date.now() + attente + ECART_MS;
    try {
      if (!log) {
        await pause(attente);
        log = await envoyer(f);
        memoire[cle(f)] = log;
        localStorage.setItem(MEMOIRE, JSON.stringify(memoire));
      }
      return { fight: await lire(log.id) };
    } catch (err) {
      return { echec: `${f.name} (${err.message})` };
    } finally {
      progres(++fait, fichiers.length);
    }
  }));
  return {
    fights: resultats.filter((r) => r.fight).map((r) => r.fight),
    echecs: resultats.filter((r) => r.echec).map((r) => r.echec),
  };
}
