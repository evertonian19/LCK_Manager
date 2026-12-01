export type Pos = 'TOP' | 'JGL' | 'MID' | 'ADC' | 'SUP'
export const ROLES: Pos[] = ['TOP', 'JGL', 'MID', 'ADC', 'SUP']
export type Tier = 'S' | 'A' | 'B' | 'C' | 'D'
export type Side = 'blue' | 'red'

export interface Traits {
  engage: number; peel: number; poke: number; pick: number; splitPush: number
  scaling: number; early: number; burst: number; sustain: number; objective: number
}

export interface Champion {
  id: string; name: string; title: string; tags: string[]
  positions: Pos[]; dmg: 'AP' | 'AD' | 'MIXED'; traits: Traits
  icon: string; splash: string
}

export interface PlayerAttrs {
  laning: number; teamfight: number; macro: number; mechanics: number
  mental: number; consistency: number; aggression: number
}

export interface Player {
  id: string; ign: string; team: string; role: Pos; overall: number
  attrs: PlayerAttrs; pool: Record<string, number>; form: number; confirmed: boolean
}

export interface Team { id: string; name: string; short: string; color: string; roster: string[] }

export interface Patch {
  id: string; note: string; tiers: Record<string, Tier>
  changes?: { champId: string; from: Tier; to: Tier }[]
  metaBias: Partial<Record<keyof Traits, number>>
}

/** Real-world facts, filled only when verified from a source (null = unknown). */
export interface PlayerProfileData { realName?: string | null; birthYear?: number | null; nationality?: string | null }
