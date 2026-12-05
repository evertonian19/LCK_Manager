import { describe, expect, it } from 'vitest'
import { STYLE_EDGE } from '../src/engine/compAnalysis'
import { playGame } from './helpers'

const teams = ['T1', 'GEN', 'HLE', 'KT', 'DK', 'NS', 'BNK', 'DNS', 'DRX', 'BRO']
const games = Array.from({ length: 40 }, (_, i) => playGame(teams[i % 10], teams[(i * 3 + 1) % 10 === i % 10 ? (i + 2) % 10 : (i * 3 + 1) % 10], 70000 + i * 19))

describe('comp styles play differently without deciding games', () => {
  it('style edges stay small: styles win in their own way, not by a different strength', () => {
    for (const v of Object.values(STYLE_EDGE)) { expect(v).toBeGreaterThan(0.9); expect(v).toBeLessThan(1.12) }
  })
  it('poke comps open objective fights with a poke edge that shows in the log', () => {
    const lines = games.flatMap((g) => g.events.filter((e) => e.text.includes('포킹으로 오브젝트')))
    expect(lines.length).toBeGreaterThan(0)
    expect(lines.length).toBeLessThan(games.length * 4) // clear cases only, not every pit
  })
  it('deterministic: the same seed gives the same game', () => {
    const a = playGame('T1', 'GEN', 4242), b = playGame('T1', 'GEN', 4242)
    expect(a.events.map((e) => `${e.t.toFixed(1)}${e.type}${e.text}`)).toEqual(b.events.map((e) => `${e.t.toFixed(1)}${e.type}${e.text}`))
  })
})
