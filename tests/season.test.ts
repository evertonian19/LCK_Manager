import { describe, expect, it } from 'vitest'
import { useGame } from '../src/store/gameStore'

describe('full season', () => {
  it('runs 18 rounds and playoffs to a champion, with virtual patches', () => {
    const g = useGame.getState()
    g.newGame('T1')
    let guard = 0
    while (useGame.getState().season!.stage !== 'done' && guard++ < 60) useGame.getState().simulateRest()
    const s = useGame.getState().season!
    expect(s.stage).toBe('done')
    expect(s.champion).toBeTruthy()
    expect(s.regular.every((x) => x.winner)).toBe(true)
    expect(s.playoffs.every((x) => x.winner)).toBe(true)
    expect(s.patches.length).toBe(6) // base + patches at rounds 4,7,10,13,16
    expect(s.playoffs.length).toBe(10)
  }, 300000)
})
