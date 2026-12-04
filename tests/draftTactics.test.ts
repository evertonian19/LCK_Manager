import { describe, it, expect } from 'vitest'
import { PATCHES } from '../src/data'
import { aiChoose } from '../src/ai/draftAI'
import { draftPlan, pickSlot, roleCounterability, teamLift, teamPick } from '../src/ai/draftBrain'
import { DRAFT_ORDER, applyAction, assignRoles, isDone, newDraft, type DraftState } from '../src/engine/draft'
import { Rng } from '../src/engine/rng'
import type { Side } from '../src/types'
import { roster } from './helpers'
import teamDraft from '../src/data/teamDraft.json'

const draft = (a: string, b: string, seed: number): DraftState => {
  const rng = new Rng(seed)
  let d = newDraft()
  while (!isDone(d)) { const side: Side = DRAFT_ORDER[d.step].side; d = applyAction(d, aiChoose({ d, side, patch: PATCHES[0], rng, mine: roster(side === 'blue' ? a : b), theirs: roster(side === 'blue' ? b : a) })) }
  return d
}
const PAIRS: [string, string][] = [['T1', 'GEN'], ['HLE', 'DK'], ['KT', 'NS'], ['BNK', 'DRX'], ['BRO', 'DNS']]
const drafts = PAIRS.flatMap(([a, b]) => Array.from({ length: 12 }, (_, i) => ({ a, b, d: draft(a, b, 700 + i * 31) })))

describe('draft tactics', () => {
  it('blue opens with a priority pick (a champion pros take early)', () => {
    const slot = (xs: string[]) => xs.reduce((s, c) => s + pickSlot(c), 0) / xs.length
    const blueFirst = drafts.map((x) => x.d.picks.blue[0]), blueLast = drafts.map((x) => x.d.picks.blue[4])
    expect(slot(blueFirst)).toBeLessThan(slot(blueLast))
  })
  it('counter-sensitive lanes are revealed later than robust lanes', () => {
    const when: Record<string, number[]> = {}
    for (const { a, b, d } of drafts) for (const [side, team] of [['blue', a], ['red', b]] as const) {
      const fits = assignRoles(d.picks[side], roster(team))
      d.picks[side].forEach((c, i) => { const role = fits.find((f) => f.champId === c)!.pos; (when[role] ??= []).push(i) })
    }
    const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
    const sens = (['TOP', 'JGL', 'MID', 'ADC', 'SUP'] as const).sort((x, y) => roleCounterability(y) - roleCounterability(x))
    // the most counter-sensitive role is picked later on average than the least sensitive one
    expect(avg(when[sens[0]])).toBeGreaterThan(avg(when[sens[4]]))
  })
  it('teams show their own habits', () => {
    const habit = (team: string) => {
      const fav = Object.keys((teamDraft as Record<string, { pick: Record<string, number> }>)[team].pick).sort((x, y) => teamLift(team, y) - teamLift(team, x)).slice(0, 6)
      return (t: string) => {
        let n = 0, k = 0
        for (const { a, b, d } of drafts) { if (a === t) { n++; k += d.picks.blue.filter((c) => fav.includes(c)).length } if (b === t) { n++; k += d.picks.red.filter((c) => fav.includes(c)).length } }
        return k / Math.max(1, n)
      }
    }
    // each team picks its own favourites more often than the other teams do, on average
    let own = 0, others = 0
    for (const [t] of PAIRS) { const h = habit(t); own += h(t); others += PAIRS.map(([x]) => x).filter((x) => x !== t).reduce((s, x) => s + h(x), 0) / (PAIRS.length - 1) }
    expect(own).toBeGreaterThan(others)
    expect(teamPick('T1', 'XinZhao')).toBeGreaterThan(0.05)
  })
  it('the draft plan varies by team and opponent but is stable within a draft', () => {
    const seen = new Set<string>()
    for (const [a, b] of PAIRS) { seen.add(draftPlan(a, b, PATCHES[0].id, [], roster(a))); seen.add(draftPlan(b, a, PATCHES[0].id, [], roster(b))) }
    expect(seen.size).toBeGreaterThan(1)
    expect(draftPlan('T1', 'GEN', PATCHES[0].id, [], roster('T1'))).toBe(draftPlan('T1', 'GEN', PATCHES[0].id, [], roster('T1')))
  })
  it('the same matchup still drafts differently across seeds', () => {
    const sig = (d: DraftState) => [...d.picks.blue, ...d.picks.red].sort().join()
    expect(new Set(Array.from({ length: 8 }, (_, i) => sig(draft('T1', 'GEN', 40 + i * 13)))).size).toBeGreaterThan(5)
  })
})
