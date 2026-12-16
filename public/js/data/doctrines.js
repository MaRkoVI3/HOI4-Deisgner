// Land doctrines. Each tier offers one or two options; only one option per tier
// can be researched. Tiers after an unresearched tier do not count.
//
// Bonus keys (used by every calc engine):
//   org            flat organization
//   armorSpeed     % speed for armored battalions / tanks
//   defense        % defense
//   orgRecovery    % organization recovery (battle sim)
//   breakthrough   % breakthrough
//   softAttack     % soft attack
//   hardAttack     % hard attack
//   artilleryAttack% soft attack of artillery-type battalions
//   supplyUse      % supply use
//   tacticChoice   % tactic choice (battle sim recon bonus)
//   planningSpeed  % planning speed (battle sim opening bonus)
//   maxEntrenchment flat max entrenchment
//   reinforce      % combat width / reinforce (battle sim frontage bonus)

export const BONUS_LABELS = {
  planningSpeed: { label: 'Planning speed', pct: true },
  reinforce: { label: 'Combat width / reinforce', pct: true },
  maxEntrenchment: { label: 'Max entrenchment', pct: false },
  org: { label: 'Organization', pct: false },
  armorSpeed: { label: 'Armor speed', pct: true },
  defense: { label: 'Defense', pct: true },
  orgRecovery: { label: 'Org recovery', pct: true },
  breakthrough: { label: 'Breakthrough', pct: true },
  softAttack: { label: 'Soft attack', pct: true },
  artilleryAttack: { label: 'Artillery attack', pct: true },
  hardAttack: { label: 'Hard attack', pct: true },
  tacticChoice: { label: 'Tactic choice', pct: true },
  supplyUse: { label: 'Supply use', pct: true, lowerIsBetter: true },
};

export const DOCTRINES = [
  {
    id: 'mw', name: 'Mobile Warfare', blurb: 'Speed, armor and breakthrough.',
    tiers: [
      { name: 'Mobile Warfare', options: [
        { id: 'mw1', name: 'Mobile Warfare', desc: 'Armor organization and speed.', bonus: { org: 5, armorSpeed: 5 } },
      ] },
      { name: 'Delay', options: [
        { id: 'mw2a', name: 'Delay', desc: 'Fight while pulling back.', bonus: { defense: 5, orgRecovery: 5 } },
        { id: 'mw2b', name: 'Elastic Defence', desc: 'Give ground, keep the army.', bonus: { orgRecovery: 10 } },
      ] },
      { name: 'Blitzkrieg', options: [
        { id: 'mw3', name: 'Blitzkrieg', desc: 'Armor punches through.', bonus: { breakthrough: 15, armorSpeed: 5 } },
      ] },
      { name: 'Mobile Infantry', options: [
        { id: 'mw4a', name: 'Mobile Infantry', desc: 'Motorized units keep up.', bonus: { softAttack: 5, org: 5 } },
        { id: 'mw4b', name: 'Kampfgruppe', desc: 'Mixed battle groups.', bonus: { hardAttack: 5, tacticChoice: 10 } },
      ] },
      { name: 'Breakthrough', options: [
        { id: 'mw5', name: 'Breakthrough Priority', desc: 'Concentrate on the weak point.', bonus: { breakthrough: 20, supplyUse: -5 } },
      ] },
    ],
  },
  {
    id: 'sf', name: 'Superior Firepower', blurb: 'Overwhelm them with guns and support.',
    tiers: [
      { name: 'Superior Firepower', options: [
        { id: 'sf1', name: 'Superior Firepower', desc: 'More fire from every unit.', bonus: { softAttack: 10 } },
      ] },
      { name: 'Firepower Focus', options: [
        { id: 'sf2a', name: 'Infantry Support', desc: 'Infantry weapons hit harder.', bonus: { softAttack: 5, defense: 5 } },
        { id: 'sf2b', name: 'Artillery Focus', desc: 'The guns win battles.', bonus: { artilleryAttack: 15 } },
      ] },
      { name: 'Concentrated Fire', options: [
        { id: 'sf3', name: 'Concentrated Fire Plans', desc: 'Coordinated barrages.', bonus: { artilleryAttack: 10, breakthrough: 5 } },
      ] },
      { name: 'Integrated Support', options: [
        { id: 'sf4a', name: 'Integrated Support', desc: 'Support companies everywhere.', bonus: { orgRecovery: 10, supplyUse: 5 } },
        { id: 'sf4b', name: 'Dispersed Support', desc: 'Harder to hit, lighter supply.', bonus: { defense: 10, supplyUse: -5 } },
      ] },
      { name: 'Overwhelming Fire', options: [
        { id: 'sf5', name: 'Overwhelming Fire', desc: 'Hours of shelling before the push.', bonus: { softAttack: 15, hardAttack: 10 } },
      ] },
    ],
  },
  {
    id: 'gbp', name: 'Grand Battleplan', blurb: 'Plan, dig in, then strike.',
    tiers: [
      { name: 'Grand Battleplan', options: [
        { id: 'gbp1', name: 'Grand Battleplan', desc: 'Careful preparation.', bonus: { planningSpeed: 20 } },
      ] },
      { name: 'Trench Warfare', options: [
        { id: 'gbp2a', name: 'Trench Warfare', desc: 'Dig in deep.', bonus: { maxEntrenchment: 5, defense: 10 } },
        { id: 'gbp2b', name: 'Assault Infantry', desc: 'Infantry leads the assault.', bonus: { breakthrough: 10 } },
      ] },
      { name: 'Infiltration', options: [
        { id: 'gbp3', name: 'Infiltration Assault', desc: 'Break in where they are weak.', bonus: { softAttack: 5, tacticChoice: 10 } },
      ] },
      { name: 'Prepared Defence', options: [
        { id: 'gbp4a', name: 'Prepared Defence', desc: 'Every hill a fortress.', bonus: { defense: 15, maxEntrenchment: 5 } },
        { id: 'gbp4b', name: 'Static Operations', desc: 'Grind them slowly.', bonus: { artilleryAttack: 10, orgRecovery: 5 } },
      ] },
      { name: 'Overwhelming Planning', options: [
        { id: 'gbp5', name: 'Overwhelming Planning', desc: 'Maximum planning bonus.', bonus: { planningSpeed: 30, org: 10 } },
      ] },
    ],
  },
  {
    id: 'ma', name: 'Mass Assault', blurb: 'Manpower is a weapon.',
    tiers: [
      { name: 'Mass Assault', options: [
        { id: 'ma1', name: 'Mass Assault', desc: 'Cheap, numerous infantry.', bonus: { reinforce: 10, supplyUse: -5 } },
      ] },
      { name: 'Mobile Defence', options: [
        { id: 'ma2a', name: 'Mobile Defence', desc: 'Fall back, regroup, return.', bonus: { orgRecovery: 10, defense: 5 } },
        { id: 'ma2b', name: 'Deep Battle', desc: 'Strike the rear.', bonus: { breakthrough: 10, planningSpeed: 10 } },
      ] },
      { name: 'Human Wave', options: [
        { id: 'ma3', name: 'Human Wave', desc: 'Overwhelm by numbers.', bonus: { reinforce: 15, org: 5 } },
      ] },
      { name: 'Guerrilla', options: [
        { id: 'ma4a', name: 'Guerrilla Warfare', desc: 'Fight anywhere.', bonus: { softAttack: 5, supplyUse: -10 } },
        { id: 'ma4b', name: 'Attrition', desc: 'Trade space for time.', bonus: { defense: 10, reinforce: 5 } },
      ] },
      { name: "People's Army", options: [
        { id: 'ma5', name: "People's Army", desc: 'The whole nation fights.', bonus: { reinforce: 20, orgRecovery: 10 } },
      ] },
    ],
  },
];

export const doctrineById = (id) => DOCTRINES.find((d) => d.id === id) ?? DOCTRINES[0];

/** Default research state: every tier researched with its first option. */
export function defaultDoctrineState() {
  const research = {};
  for (const d of DOCTRINES) research[d.id] = d.tiers.map((t) => t.options[0].id);
  return { active: 'mw', research };
}
