// Pro-draft knowledge used by the draft AI: priority, flex, lane counters, synergies and comp needs.
// Numbers come from real pro games (scripts/data/draft-stats.ts -> src/data/draftStats.json).
import { CHAMP_BY_ID } from '../data'
import stats from '../data/draftStats.json'
import type { Pos } from '../types'

interface ChampStat { pres: number; ban: number; ban1: number; wr: number; slot: number; games: number; roles: Record<string, number> }
const S = stats as unknown as {
  games: number; champs: Record<string, ChampStat>
  lane: Record<string, Record<string, [number, number]>>; syn: Record<string, [number, number]>
}
export const DRAFT_GAMES = S.games

const cs = (id: string): ChampStat | undefined => S.champs[id]

/** How contested the champion is in pro play (pick + ban rate, 0..~0.6). */
export const presence = (id: string) => cs(id)?.pres ?? 0
export const banRate = (id: string) => cs(id)?.ban ?? 0
/** Average draft slot it gets picked at (0 = first pick .. 9 = last pick); 4.5 when unknown. */
export const pickSlot = (id: string) => cs(id)?.slot ?? 4.5

/** Share of pro games in which the champion is played in this role (falls back to its listed positions). */
export function roleProb(id: string, role: Pos): number {
  const r = cs(id)?.roles
  if (r && (cs(id)?.games ?? 0) >= 8) return r[role] ?? 0
  const pos = CHAMP_BY_ID[id]?.positions ?? []
  return pos.includes(role) ? 1 / pos.length : 0
}
/** 0 = locked into one role, up to ~0.7 for true flex picks. */
export function flex(id: string): number {
  const roles = (['TOP', 'JGL', 'MID', 'ADC', 'SUP'] as Pos[]).map((r) => roleProb(id, r))
  return 1 - roles.reduce((a, p) => a + p * p, 0)
}

const EDGE_SCALE = 0.55, EDGE_CAP = 0.12 // lane stats also contain raw champion strength: damp them
/** Win-rate edge of champion `a` against `b` in the same lane (positive = a is favoured). */
export function laneEdge(a: string, b: string, role: Pos): number {
  const m = S.lane[role]
  if (!m) return 0
  const d = m[`${a}|${b}`]?.[1] ?? (m[`${b}|${a}`] ? -m[`${b}|${a}`][1] : 0)
  return Math.max(-EDGE_CAP, Math.min(EDGE_CAP, d * EDGE_SCALE))
}
/** Win-rate edge of playing the two champions on the same team. */
export function synergy(a: string, b: string): number {
  const d = S.syn[[a, b].sort().join('|')]?.[1] ?? 0
  return Math.max(-EDGE_CAP, Math.min(EDGE_CAP, d * EDGE_SCALE))
}

/** Plausible opponents in a lane: the most-played champions of that role (cheap pool for counter lookups). */
const LANE_POOL: Record<string, string[]> = {}
export function lanePool(role: Pos): string[] {
  return (LANE_POOL[role] ??= Object.keys(S.champs).filter((c) => roleProb(c, role) >= 0.25 && (cs(c)?.games ?? 0) >= 10).sort((a, b) => presence(b) - presence(a)).slice(0, 30))
}

/** How well a set of picks covers what a pro comp needs: frontline, hard engage, balanced damage. Higher is better. */
export function compNeeds(picks: string[]): number {
  const cs_ = picks.map((id) => CHAMP_BY_ID[id]).filter(Boolean)
  if (!cs_.length) return 0
  const tanks = cs_.filter((c) => c.tags.includes('Tank')).length + 0.5 * cs_.filter((c) => c.tags.includes('Fighter')).length
  const engage = cs_.filter((c) => c.traits.engage >= 7).length
  const ap = cs_.reduce((a, c) => a + (c.dmg === 'AP' ? 1 : c.dmg === 'MIXED' ? 0.5 : 0), 0) / cs_.length
  const bal = 1 - Math.abs(ap - 0.4) / 0.6
  const late = picks.length >= 4 ? 1.6 : picks.length >= 3 ? 0.9 : 0.25 // the gaps matter more as the draft closes
  return 0.7 * Math.min(2, tanks) + 0.6 * Math.min(2, engage) + late * Math.max(0, bal)
}
