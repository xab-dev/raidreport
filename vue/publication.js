// La carte « Publish » : mettre le report de ce soir en ligne dans le dépôt du site.
// Publier demande une clé d'écriture sur ce dépôt : sans elle, personne ne remplit l'historique.
import { dateSoiree, depotDuSite, ecrireConfig, lienSoiree, lireConfig, publier } from '../publier.js';
import { carte, h } from './dom.js';

// `redessiner` : la page se réaffiche une fois la clé gardée ou oubliée.
export function cartePublier(r, index, redessiner) {
  const config = lireConfig();
  const retour = h('p', { class: 'petit', hidden: '' });
  const dire = (texte, genre = 'info') => Object.assign(retour, { hidden: false, className: `etat retour ${genre}`, textContent: texte });
  const reglages = h('div', { class: 'reglages', hidden: '' });
  const ouvrirReglages = h('button', { class: 'bouton discret', type: 'button' }, config ? 'Settings' : 'Set up publishing');
  ouvrirReglages.addEventListener('click', () => {
    reglages.replaceChildren(...formulaire(config, redessiner));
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

function formulaire(config, redessiner) {
  const depot = h('input', { class: 'champ', type: 'text', placeholder: 'owner/raidreport', autocomplete: 'off' });
  const jeton = h('input', { class: 'champ', type: 'password', placeholder: 'github_pat_…', autocomplete: 'off' });
  depot.value = config?.depot ?? depotDuSite(location.href);
  jeton.value = config?.jeton ?? ''; // la propriété, pas l'attribut : la clé ne s'écrit pas dans le DOM
  const garder = h('button', { class: 'bouton principal', type: 'button' }, 'Save');
  const oublier = h('button', { class: 'bouton discret', type: 'button' }, 'Forget the key');
  garder.addEventListener('click', () => {
    // Une clé fine-grained seulement : une clé classic ouvre tous les dépôts du compte, privés compris.
    jeton.setCustomValidity(/^github_pat_\w+$/.test(jeton.value.trim()) ? '' : 'A fine-grained key (github_pat_…), limited to this repository.');
    if (!/^[\w.-]+\/[\w.-]+$/.test(depot.value.trim()) || !jeton.reportValidity()) return;
    ecrireConfig({ depot: depot.value.trim(), jeton: jeton.value.trim() });
    redessiner();
  });
  oublier.addEventListener('click', () => {
    ecrireConfig(null);
    redessiner();
  });
  return [
    h('label', { class: 'petit doux' }, 'Site repository', depot),
    h('label', { class: 'petit doux' }, 'GitHub key (fine-grained, Contents: read and write on this repository only). It stays in this browser.', jeton),
    h('div', { class: 'gestes' }, garder, config && oublier),
  ];
}
