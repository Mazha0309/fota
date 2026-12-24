export type AchievementGroup = 'act' | 'hunt' | 'p2p' | 'rover' | 'repeat';

export interface AchievementDef {
  key: string;
  group: AchievementGroup;
  target: number;
  order: number;
}

export const SITE_TIERS = [
  { key: 'bronze', target: 10 },
  { key: 'silver', target: 20 },
  { key: 'gold', target: 30 },
  { key: 'platinum', target: 40 },
  { key: 'diamond', target: 50 },
  { key: 'sapphire', target: 75 },
] as const;

export const P2P_TIERS = [
  { key: 'first', target: 1 },
  { key: 'regular', target: 10 },
  { key: 'veteran', target: 25 },
] as const;

export const ROVER_TIERS = [
  { key: 'r5', target: 5 },
  { key: 'r10', target: 10 },
  { key: 'r15', target: 15 },
] as const;

export const REPEAT_TIERS = [{ key: 'oasis', target: 20 }] as const;

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  ...SITE_TIERS.map((t, i) => ({ key: `act.${t.key}`, group: 'act' as const, target: t.target, order: i })),
  ...SITE_TIERS.map((t, i) => ({ key: `hunt.${t.key}`, group: 'hunt' as const, target: t.target, order: i })),
  ...P2P_TIERS.map((t, i) => ({ key: `p2p.${t.key}`, group: 'p2p' as const, target: t.target, order: i })),
  ...ROVER_TIERS.map((t, i) => ({ key: `rover.${t.key}`, group: 'rover' as const, target: t.target, order: i })),
  ...REPEAT_TIERS.map((t, i) => ({ key: `repeat.${t.key}`, group: 'repeat' as const, target: t.target, order: i })),
];

export const ACHIEVEMENT_GROUPS: { group: AchievementGroup; defs: AchievementDef[] }[] = [
  { group: 'act', defs: ACHIEVEMENT_DEFS.filter((d) => d.group === 'act') },
  { group: 'hunt', defs: ACHIEVEMENT_DEFS.filter((d) => d.group === 'hunt') },
  { group: 'p2p', defs: ACHIEVEMENT_DEFS.filter((d) => d.group === 'p2p') },
  { group: 'rover', defs: ACHIEVEMENT_DEFS.filter((d) => d.group === 'rover') },
  { group: 'repeat', defs: ACHIEVEMENT_DEFS.filter((d) => d.group === 'repeat') },
];
