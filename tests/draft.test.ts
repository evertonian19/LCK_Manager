import { describe, expect, it } from 'vitest'
import { PLAYERS, PATCHES } from '../src/data'
import { aiChoose } from '../src/ai/draftAI'
import { DRAFT_ORDER, applyAction, assignRoles, canSelect, isDone, lockAfterGame, newDraft } from '../src/engine/draft'
import { Rng } from '../src/engine/rng'
import type { Side } from '../src/types'

const roster = (t: string) => PLAYERS.filter((p) => p.team === t)

function runDraft(locked: string[], seed: number) {
  let d = newDraft(locked)
  const rng = new Rng(seed)
  while (!isDone(d)) {
    const side: Side = DRAFT_ORDER[d.step].side
    const mine = roster(side === 'blue' ? 'T1' : 'GEN'), theirs = roster(side === 'blue' ? 'GEN' : 'T1')
    d = applyAction(d, aiChoose({ d, side, patch: PATCHES[0], rng, mine, theirs }))
  }
  return d
}

describe('draft', () => {
  it('has 20 steps: 10 bans and 10 picks', () => {
    expect(DRAFT_ORDER).toHaveLength(20)
    expect(DRAFT_ORDER.filter((s) => s.kind === 'ban')).toHaveLength(10)
    expect(DRAFT_ORDER.filter((s) => s.kind === 'pick')).toHaveLength(10)
  })
  it('AI drafts a legal game with no duplicates', () => {
    const d = runDraft([], 1)
    const all = [...d.bans.blue, ...d.bans.red, ...d.picks.blue, ...d.picks.red]
    expect(new Set(all).size).toBe(20)
    expect(d.picks.blue).toHaveLength(5)
  })
  it('fearless: previous picks are locked for both teams', () => {
    const g1 = runDraft([], 2)
    const locked = lockAfterGame([], g1.picks.blue, g1.picks.red)
    expect(locked).toHaveLength(10)
    const g2 = runDraft(locked, 3)
    for (const c of [...g2.picks.blue, ...g2.picks.red, ...g2.bans.blue, ...g2.bans.red]) expect(locked).not.toContain(c)
    expect(canSelect(newDraft(locked), locked[0])).toBe(false)
  })
  it('assigns every player a distinct champion', () => {
    const d = runDraft([], 4)
    const fits = assignRoles(d.picks.blue, roster('T1'))
    expect(new Set(fits.map((f) => f.champId)).size).toBe(5)
  })
})
