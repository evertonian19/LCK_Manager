import { describe, expect, it } from 'vitest'
import { RARE, RARE_LABEL, propensity, type RareKind } from '../src/engine/rareCases'
import { PLAYERS } from '../src/data'
import { strongWinRate } from '../scripts/skill-stats'
import { rareCounts } from '../scripts/rare-report'
import { playGame } from './helpers'

describe('rare situations', () => {
  const N = 160
  const { per, games, meanMin } = rareCounts(N, 41000)
  const rate = (k: RareKind) => (per[k] ?? 0) / games
  it('fire at believable rates: some common, most uncommon, none every game', () => {
    expect(rate('firstblood')).toBeCloseTo(1, 5) // exactly one first blood per game
    expect(rate('tilt')).toBeGreaterThan(0.1); expect(rate('tilt')).toBeLessThan(1)
    expect(rate('multikill')).toBeGreaterThan(0.05); expect(rate('multikill')).toBeLessThan(1)
    expect(rate('shutdown')).toBeLessThan(2.5)
    expect(rate('smite')).toBeLessThan(0.4)
    for (const k of ['clutch', 'choke', 'vision', 'tp'] as RareKind[]) { expect(rate(k), k).toBeGreaterThan(0.02); expect(rate(k), k).toBeLessThan(0.8) }
    // at least most of the situations show up in a few hundred games
    const seen = (Object.keys(RARE_LABEL) as RareKind[]).filter((k) => (per[k] ?? 0) > 0)
    expect(seen.length).toBeGreaterThanOrEqual(15)
  }, 600000)
  it('do not change how long games last', () => {
    expect(meanMin).toBeGreaterThan(29); expect(meanMin).toBeLessThan(36)
  })
  it('every rare event carries a known tag and sensible fields', () => {
    const r = playGame('T1', 'GEN', 777)
    for (const e of r.events.filter((x) => x.rare)) {
      expect(RARE_LABEL[e.rare!]).toBeTruthy()
      expect(e.t).toBeGreaterThanOrEqual(0); expect(e.t).toBeLessThanOrEqual(r.duration + 30)
      expect(e.text.length).toBeGreaterThan(3)
      if (e.killer !== undefined) expect(e.killer).toBeGreaterThanOrEqual(0)
    }
    expect(r.events.filter((e) => e.rare === 'firstblood')).toHaveLength(1)
  })
  it('are deterministic for a seed', () => {
    const a = playGame('T1', 'GEN', 321), b = playGame('T1', 'GEN', 321)
    expect(a.events.filter((e) => e.rare).map((e) => `${e.rare}@${e.t.toFixed(1)}`)).toEqual(b.events.filter((e) => e.rare).map((e) => `${e.rare}@${e.t.toFixed(1)}`))
  })
  it('real-stat propensities are bounded around 1', () => {
    for (const p of PLAYERS) for (const v of Object.values(propensity(p))) { expect(v).toBeGreaterThanOrEqual(0.5); expect(v).toBeLessThanOrEqual(2) }
    expect(RARE.formFx).toBeLessThanOrEqual(0.08); expect(RARE.clutchFx).toBeLessThanOrEqual(0.1)
  })
})

describe('every attribute matters in its own way', () => {
  it('teamfight, mechanics and mental each help (large gap), and the all-attribute +10 gap is still decisive but not a lock', () => {
    for (const k of ['teamfight', 'mechanics', 'mental'] as const) expect(strongWinRate(60, [k], 90, 83000), k).toBeGreaterThan(0.5)
    const g10 = strongWinRate(10, undefined, 200, 84000)
    expect(g10).toBeGreaterThan(0.56); expect(g10).toBeLessThan(0.78)
  }, 900000)
})
