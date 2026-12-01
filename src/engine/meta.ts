import type { Champion, Patch, Tier, Traits } from '../types'

export const TIER_POWER: Record<Tier, number> = { S: 1.08, A: 1.04, B: 1.0, C: 0.96, D: 0.91 }
export const TIER_SCORE: Record<Tier, number> = { S: 4, A: 3, B: 2, C: 1, D: 0 }

export const tierOf = (patch: Patch, champId: string): Tier => patch.tiers[champId] ?? 'C'
export const tierPower = (patch: Patch, champId: string) => TIER_POWER[tierOf(patch, champId)]

/** How much the current patch favors a champion's traits (-1..1 scale, small). */
export function metaFit(patch: Patch, c: Champion): number {
  let s = 0
  for (const [k, w] of Object.entries(patch.metaBias)) s += ((c.traits[k as keyof Traits] - 5) / 5) * (w ?? 0)
  return s
}
