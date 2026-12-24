export const SITE_TYPES = ['PARK', 'SUMMIT', 'WATER', 'STREET', 'BALCONY'] as const;
export type SiteType = (typeof SITE_TYPES)[number];

export const MODES = ['SSB', 'CW', 'FM', 'FT8', 'FT4', 'RTTY', 'SSTV', 'AM', 'DIGITAL'] as const;

export const TIERS = [
  { key: 'bronze', minPoints: 50, minSites: 0, minSummits: 0, minWaters: 0 },
  { key: 'silver', minPoints: 200, minSites: 0, minSummits: 0, minWaters: 0 },
  { key: 'gold', minPoints: 500, minSites: 10, minSummits: 0, minWaters: 0 },
  { key: 'platinum', minPoints: 1500, minSites: 30, minSummits: 1, minWaters: 1 },
] as const;

export type TierKey = (typeof TIERS)[number]['key'] | 'none';

export interface ScoreInput {
  siteType: SiteType;
  qsoCount: number;
  colorQsos: number;
  attire: 'casual' | 'non_everyday';
  powered: 'portable' | 'mains';
  antenna: 'commercial' | 'homebrew';
}

export interface ScoreBreakdown {
  base: number;
  bonus: number;
  total: number;
}

export function computeActivationPoints(input: ScoreInput): ScoreBreakdown {
  const base = 10 + Math.max(0, input.qsoCount);
  let bonus = Math.max(0, Math.min(input.colorQsos, input.qsoCount));
  if (input.attire === 'non_everyday') bonus += 2;
  if (input.siteType === 'SUMMIT' || input.siteType === 'WATER') bonus += 5;
  if (input.powered === 'portable') bonus += 3;
  if (input.antenna === 'homebrew') bonus += 1;
  let total = base + bonus;
  if (input.siteType === 'BALCONY') total = Math.floor(total / 2);
  return { base, bonus, total };
}

export function computeHunterPoints(outfitColor: string | null | undefined, p2p = false): number {
  return 1 + (outfitColor && outfitColor.trim() ? 1 : 0) + (p2p ? 1 : 0);
}

export interface TierStats {
  points: number;
  sites: number;
  summits: number;
  waters: number;
}

export function meetsTier(tier: (typeof TIERS)[number], stats: TierStats): boolean {
  return (
    stats.points >= tier.minPoints &&
    stats.sites >= tier.minSites &&
    stats.summits >= tier.minSummits &&
    stats.waters >= tier.minWaters
  );
}

export function tierFor(stats: TierStats): { current: number; next: number | null } {
  let current = -1;
  for (let i = 0; i < TIERS.length; i++) {
    if (meetsTier(TIERS[i], stats)) current = i;
  }
  return { current, next: current + 1 < TIERS.length ? current + 1 : null };
}
