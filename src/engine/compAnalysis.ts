import { CHAMP_BY_ID } from '../data'
import type { Traits } from '../types'

export type CompType = 'teamfight' | 'pick' | 'split' | 'poke' | 'snowball' | 'scaling'
export const COMP_LABEL: Record<CompType, string> = {
  teamfight: '한타', pick: '픽/암살', split: '스플릿', poke: '포킹', snowball: '초반 스노우볼', scaling: '후반 스케일링',
}
// Rock-paper-scissors style edges: key beats values (bonus applied to the key side).
const BEATS: Record<CompType, CompType[]> = {
  teamfight: ['poke', 'split'],
  pick: ['teamfight', 'scaling'],
  split: ['pick', 'scaling'],
  poke: ['pick', 'scaling'],
  snowball: ['scaling', 'poke'],
  scaling: ['teamfight', 'snowball'],
}

export interface CompProfile {
  traits: Traits               // per-champion average
  ap: number                   // share of AP damage 0..1
  type: CompType
  phase: { early: number; mid: number; late: number }
  dmgBalance: number           // 0 (one-dimensional) .. 1 (balanced)
}

export function analyzeComp(champIds: string[]): CompProfile {
  const keys: (keyof Traits)[] = ['engage', 'peel', 'poke', 'pick', 'splitPush', 'scaling', 'early', 'burst', 'sustain', 'objective']
  const traits = Object.fromEntries(keys.map((k) => [k, 0])) as unknown as Traits
  let ap = 0
  const n = Math.max(1, champIds.length)
  for (const id of champIds) {
    const c = CHAMP_BY_ID[id]
    if (!c) continue
    for (const k of keys) traits[k] += c.traits[k] / n
    ap += c.dmg === 'AP' ? 1 : c.dmg === 'MIXED' ? 0.5 : 0
  }
  const apShare = ap / n
  const dmgBalance = 1 - Math.abs(apShare - 0.4) / 0.6 // ideal ~40% AP

  const scores: Record<CompType, number> = {
    teamfight: traits.engage * 1.2 + traits.peel * 0.5 + traits.scaling * 0.3,
    pick: traits.pick * 1.4 + traits.burst * 0.6,
    split: traits.splitPush * 1.8 + traits.scaling * 0.3,
    poke: traits.poke * 1.5 + traits.objective * 0.3,
    snowball: traits.early * 1.5 + traits.burst * 0.4,
    scaling: traits.scaling * 1.4 + traits.peel * 0.4,
  }
  // Normalise each style by its typical score so that no single style dominates by construction.
  const NORM: Record<CompType, number> = { teamfight: 9, pick: 10.5, split: 9, poke: 10, snowball: 11, scaling: 12 }
  const type = (Object.keys(scores) as CompType[]).sort((a, b) => scores[b] / NORM[b] - scores[a] / NORM[a])[0]
  const phase = {
    early: traits.early * 0.7 + traits.burst * 0.2 + traits.pick * 0.1,
    mid: traits.engage * 0.3 + traits.objective * 0.3 + traits.pick * 0.2 + traits.poke * 0.2,
    late: traits.scaling * 0.6 + traits.peel * 0.2 + traits.sustain * 0.2,
  }
  return { traits, ap: apShare, type, phase, dmgBalance: Math.max(0, Math.min(1, dmgBalance)) }
}

/** Positive when comp A has the stylistic edge over comp B. Range about -0.04..0.04. */
export function typeMatchup(a: CompType, b: CompType): number {
  if (BEATS[a].includes(b)) return 0.035
  if (BEATS[b].includes(a)) return -0.035
  return 0
}
