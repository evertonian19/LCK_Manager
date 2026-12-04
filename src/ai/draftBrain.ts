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

// ---- team habits and draft plans (src/data/teamDraft.json: real LCK 2025-26 pick/ban habits per team) ----
import teamDraftJson from '../data/teamDraft.json'
import { identityOf, type Concept } from '../engine/tactics'

const TD = teamDraftJson as unknown as Record<string, { games: number; pick: Record<string, number>; first: Record<string, number>; ban: Record<string, number> }>
/** Share of this team's recent games in which it picked the champion (0 when unknown). */
export const teamPick = (teamId: string, champ: string) => TD[teamId]?.pick[champ] ?? 0
/** Share of games in which the team opened its picks with the champion (its first pick / R1). */
export const teamFirst = (teamId: string, champ: string) => TD[teamId]?.first[champ] ?? 0
/** Share of games in which the team banned it in the first rotation. */
export const teamBan = (teamId: string, champ: string) => TD[teamId]?.ban[champ] ?? 0
/** How much more than the other teams this team picks the champion (its signature picks have a positive lift). */
const LIFT = new Map<string, number>()
export function teamLift(teamId: string, champ: string): number {
  const key = `${teamId}|${champ}`
  let v = LIFT.get(key)
  if (v === undefined) {
    const others = Object.keys(TD).filter((t) => t !== teamId)
    v = teamPick(teamId, champ) - others.reduce((a, t) => a + teamPick(t, champ), 0) / Math.max(1, others.length)
    LIFT.set(key, v)
  }
  return v
}

/** How much a lane is decided by the matchup (mean |lane edge| in pro games), 0..1 against the most counter-sensitive role. Counter-sensitive lanes are revealed late. */
let SPREAD: Record<string, number> | null = null
export function roleCounterability(role: Pos): number {
  if (!SPREAD) {
    const raw: Record<string, number> = {}
    for (const r of ['TOP', 'JGL', 'MID', 'ADC', 'SUP'] as Pos[]) {
      const vals = Object.values(S.lane[r] ?? {}).filter(([n]) => n >= 5).map(([, e]) => Math.abs(e))
      raw[r] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0
    }
    const mx = Math.max(...Object.values(raw), 1e-9)
    // pro convention (top and mid are decided by the matchup, support and jungle by the map) carries most of the weight: single-role lane samples are noisy
    const prior: Record<string, number> = { TOP: 1, MID: 0.9, ADC: 0.5, JGL: 0.4, SUP: 0.3 }
    SPREAD = Object.fromEntries(Object.entries(raw).map(([r, v]) => [r, 0.7 * prior[r] + 0.3 * (v / mx)]))
  }
  return SPREAD[role] ?? 0.5
}

/** How well a champion fits a draft plan (0..10): the identity score the concept cares about. */
export const planFit = (concept: Concept, champ: string): number => {
  const id = identityOf(champ)
  switch (concept) {
    case 'early': return (id.lane + id.pick) / 2
    case 'objective': return (id.obj + id.fight) / 2
    case 'scale': return id.scaling
    case 'split': return id.side
    case 'poke': return id.siege
  }
}

const hashStr = (s: string) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296 }
/**
 * The team's draft plan: a concept chosen once per game (stable for all of its picks/bans, varies by team, opponent, patch and game of the series).
 * Weighted by what the roster's best champions are good at, so teams with scaling carries lean to scale, split-pushers to split, and so on.
 */
export function draftPlan(teamId: string, oppId: string, patchId: string, locked: string[], roster: { pool: Record<string, number> }[]): Concept {
  const concepts: Concept[] = ['early', 'objective', 'scale', 'split', 'poke']
  const w = concepts.map((c) => {
    const strength = roster.reduce((a, p) => {
      const top = Object.entries(p.pool).sort((x, y) => y[1] - x[1]).slice(0, 4)
      return a + top.reduce((s, [id, m]) => s + planFit(c, id) * (m / 100), 0) / Math.max(1, top.length)
    }, 0) / Math.max(1, roster.length)
    return Math.exp(strength * 0.55)
  })
  let r = hashStr(`${teamId}|${oppId}|${patchId}|${locked.length}|${locked.join(',')}`) * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < concepts.length; i++) { r -= w[i]; if (r <= 0) return concepts[i] }
  return concepts[0]
}
