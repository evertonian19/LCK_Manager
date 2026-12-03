import { describe, expect, it } from 'vitest'
import { PLAYERS } from '../src/data'
import { START_COND } from '../src/engine/condition'
import { commentOf, matchRating, moodOf, personalityOf } from '../src/engine/psyche'
import { playGame } from './helpers'

describe('match ratings', () => {
  const games = Array.from({ length: 24 }, (_, i) => playGame(['T1', 'HLE', 'KT', 'DK'][i % 4], ['GEN', 'NS', 'BNK', 'DRX'][i % 4], 500 + i))
  const all = games.flatMap((g) => g.parts.map((p) => ({ p, g, r: matchRating(p, g.parts, g.mvp) })))
  it('stay in range, centre near 6.5 and give the MVP at least 8', () => {
    for (const x of all) { expect(x.r).toBeGreaterThanOrEqual(3); expect(x.r).toBeLessThanOrEqual(10) }
    const mean = all.reduce((a, x) => a + x.r, 0) / all.length
    expect(mean).toBeGreaterThan(6.2); expect(mean).toBeLessThan(7.2)
    for (const g of games) expect(matchRating(g.parts[g.mvp], g.parts, g.mvp)).toBeGreaterThanOrEqual(8)
  })
  it('a better score never rates lower within one game', () => {
    const g = games[0], sorted = [...g.parts].sort((a, b) => a.score - b.score)
    for (let i = 1; i < sorted.length; i++) expect(matchRating(sorted[i], g.parts)).toBeGreaterThanOrEqual(matchRating(sorted[i - 1], g.parts))
    expect(typeof commentOf(sorted[9], 9.2)).toBe('string')
  })
})

describe('personality and mood', () => {
  it('personality is deterministic, bounded, and steadier minds are more resilient', () => {
    const a = personalityOf(PLAYERS[0]), b = personalityOf(PLAYERS[0])
    expect(a).toEqual(b)
    for (const p of PLAYERS) { const q = personalityOf(p); for (const v of [q.temper, q.resilience, q.ambition, q.ego]) { expect(v).toBeGreaterThanOrEqual(5); expect(v).toBeLessThanOrEqual(95) } }
    const hi = personalityOf({ ign: 'x', attrs: { ...PLAYERS[0].attrs, mental: 95 } }), lo = personalityOf({ ign: 'x', attrs: { ...PLAYERS[0].attrs, mental: 45 } })
    expect(hi.resilience).toBeGreaterThan(lo.resilience)
  })
  it('mood follows morale, a grudge overrides it, and old saves without upset work', () => {
    expect(moodOf({ ...START_COND, morale: 2.5 })).toBe('자신감 충만')
    expect(moodOf({ ...START_COND, morale: -2.8 })).toBe('좌절')
    expect(moodOf({ value: 80, morale: 2.5, upset: 2 })).toBe('불만')
    expect(moodOf(START_COND)).toBe('안정')
  })
})
