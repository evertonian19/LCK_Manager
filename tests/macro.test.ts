import { describe, expect, it } from 'vitest'
import { playGame } from './helpers'

const games = Array.from({ length: 6 }, (_, g) => playGame(['T1', 'GEN', 'HLE'][g % 3], ['KT', 'DK', 'NS'][g % 3], 5000 + g))

describe('deaths on the minimap', () => {
  it('a victim stays alive on the map in the frames before his kill, even when the kill was already decided', () => {
    let n = 0
    for (const r of games) for (const e of r.events) {
      if (e.type !== 'kill' || e.victim === undefined) continue
      const prev = [...r.frames].reverse().find((f) => f.t < e.t - 0.01)
      if (!prev || prev.deadFrom[e.victim] < e.t - 0.2) continue // an earlier death of his still showing
      expect(prev.alive[e.victim]).toBe(true)
      n++
    }
    expect(n).toBeGreaterThan(50)
  })
  it('frames mark a player dead exactly from his death time until the respawn', () => {
    for (const r of games) for (const f of r.frames) for (let i = 0; i < 10; i++) {
      const dead = f.t >= f.deadFrom[i] && f.t < f.respawnAt[i] - 0.5
      if (dead) expect(f.alive[i]).toBe(false)
    }
  })
})
