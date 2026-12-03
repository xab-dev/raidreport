// Publier une soirée : le report va dans le dépôt GitHub du site (raids/AAAA-MM-JJ.json + raids/index.json),
// GitHub Pages le sert ensuite à tous. Seul qui a une clé d'écriture sur ce dépôt peut publier.
import { pageApercu } from './apercu.js';
import { SOIREE_MS } from './calcul/rapport.js';

const VERSION = 1;
const API = 'https://api.github.com';
const CONFIG = 'raidreport.publication';

// Une soirée = la date (heure locale) de son premier fight ; republier le même soir remplace.
export const dateSoiree = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Le compte se publie sans son numéro (Xavier, 2026-12-02).
const sansNumero = (o) => Array.isArray(o) ? o.map(sansNumero)
  : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'compte' && typeof v === 'string' ? v.replace(/\.\d+$/, '') : sansNumero(v)]))
  : o;

export const fichierSoiree = (r) => ({ version: VERSION, date: dateSoiree(r.debut), rapport: sansNumero(r) });

// L'index : une ligne par soirée, la plus récente en haut.
export function ajouterAIndex(index, r) {
  const date = dateSoiree(r.debut);
  const ligne = { date, commandant: r.commandant.nom, fights: r.commandant.fights, kills: r.commandant.kills, morts: r.commandant.morts };
  const raids = (index?.raids ?? []).filter((x) => x.date !== date);
  return { version: VERSION, raids: [ligne, ...raids].sort((a, b) => b.date.localeCompare(a.date)) };
}

// Le dépôt du site se déduit de son adresse : owner.github.io/depot/ → owner/depot.
export function depotDuSite(adresse) {
  const u = new URL(adresse);
  const owner = u.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1];
  const depot = u.pathname.split('/')[1];
  return owner && depot ? `${owner}/${depot}` : '';
}

// L'adresse du site sur GitHub Pages, même si l'on publie depuis la page locale.
export const adresseSite = (depot) => {
  const [owner, nom] = depot.split('/');
  return `https://${owner.toLowerCase()}.github.io/${nom}/`;
};
// Le lien à coller dans Discord : la page d'aperçu, qui renvoie au report.
export const lienSoiree = (depot, date) => `${adresseSite(depot)}raids/${date}.html`;

export const lireConfig = () => {
  try {
    return JSON.parse(localStorage.getItem(CONFIG)) ?? null;
  } catch {
    return null;
  }
};
export const ecrireConfig = (c) => (c ? localStorage.setItem(CONFIG, JSON.stringify(c)) : localStorage.removeItem(CONFIG));

const base64 = (texte) => {
  const octets = new TextEncoder().encode(texte);
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
};
const texte = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), (c) => c.charCodeAt(0)));

function github({ depot, jeton }) {
  const appel = async (chemin, options = {}) => {
    const rep = await fetch(`${API}/repos/${depot}/contents/${chemin}`, {
      cache: 'no-store', // GitHub dit max-age=60 : relu du cache, un sha périmé ferait échouer une republication
      ...options,
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${jeton}`, ...options.headers },
    });
    if (rep.status === 404 && !options.method) return null;
    if (!rep.ok) {
      const r = await rep.json().catch(() => ({}));
      throw new Error(rep.status === 401 || rep.status === 403 ? 'the GitHub key is refused (expired, or no write access to this repository)' : r.message ?? `HTTP ${rep.status}`);
    }
    return rep.json();
  };
  return {
    // Au-delà de 1 Mo, l'API ne rend pas le contenu : seul l'index (petit) se lit, le report ne donne que son sha.
    sha: async (chemin) => (await appel(chemin))?.sha,
    lire: async (chemin) => {
      const f = await appel(chemin);
      return f && { sha: f.sha, json: JSON.parse(texte(f.content)) };
    },
    ecrire: (chemin, objet, sha, message) => appel(chemin, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, content: base64(typeof objet === 'string' ? objet : JSON.stringify(objet)), ...(sha && { sha }) }),
    }),
  };
}

// → la date publiée. Le report d'abord : un index qui pointerait vers un report absent serait pire.
export async function publier(r, config) {
  // Un log d'une autre nuit glissé dans le lot ferait viser sa date, et remplacer la soirée déjà publiée ce jour-là.
  if (r.commandant.dureeMs > SOIREE_MS) throw new Error('these logs span more than one night, load a single night');
  const gh = github(config);
  const fichier = fichierSoiree(r);
  const chemin = `raids/${fichier.date}.json`;
  await gh.ecrire(chemin, fichier, await gh.sha(chemin), `Raid of ${fichier.date}`);
  const apercu = `raids/${fichier.date}.html`;
  await gh.ecrire(apercu, pageApercu(r, fichier.date, adresseSite(config.depot)), await gh.sha(apercu), `Raid of ${fichier.date}: Discord preview`);
  const index = await gh.lire('raids/index.json');
  await gh.ecrire('raids/index.json', ajouterAIndex(index?.json, r), index?.sha, `Raid of ${fichier.date}: index`);
  return fichier.date;
}
