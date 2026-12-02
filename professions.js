// Spécialisation (le champ `profession` d'Elite Insights) → profession de base, qui donne la couleur de l'icône.
// Tirée de l'API officielle (/v2/specializations) ; une spécialisation absente n'a pas d'icône.
export const PROFESSIONS = {
  Guardian: 'guardian', Dragonhunter: 'guardian', Firebrand: 'guardian', Willbender: 'guardian', Luminary: 'guardian',
  Warrior: 'warrior', Berserker: 'warrior', Spellbreaker: 'warrior', Bladesworn: 'warrior', Paragon: 'warrior',
  Engineer: 'engineer', Scrapper: 'engineer', Holosmith: 'engineer', Mechanist: 'engineer', Amalgam: 'engineer',
  Ranger: 'ranger', Druid: 'ranger', Soulbeast: 'ranger', Untamed: 'ranger', Galeshot: 'ranger',
  Thief: 'thief', Daredevil: 'thief', Deadeye: 'thief', Specter: 'thief', Antiquary: 'thief',
  Elementalist: 'elementalist', Tempest: 'elementalist', Weaver: 'elementalist', Catalyst: 'elementalist', Evoker: 'elementalist',
  Mesmer: 'mesmer', Chronomancer: 'mesmer', Mirage: 'mesmer', Virtuoso: 'mesmer', Troubadour: 'mesmer',
  Necromancer: 'necromancer', Reaper: 'necromancer', Scourge: 'necromancer', Harbinger: 'necromancer', Ritualist: 'necromancer',
  Revenant: 'revenant', Herald: 'revenant', Renegade: 'revenant', Vindicator: 'revenant', Conduit: 'revenant',
};
