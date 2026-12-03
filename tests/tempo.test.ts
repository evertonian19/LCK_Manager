import { describe, it, expect } from 'vitest'
import bench from '../src/data/proBenchmarks.json'
import { measure } from '../scripts/sim-stats'

// Pacing is calibrated against real LCK 2025-26 games (npm run calibrate-sim prints the full comparison).
describe('pro-like game pacing', () => {
  const s = measure(150)
  it('game length follows real LCK games (they used to end after ~18-28 minutes)', () => {
    expect(s.minutes.mean).toBeGreaterThan(bench.lck.minutes.mean - 1.5)
    expect(s.minutes.mean).toBeLessThan(bench.lck.minutes.mean + 3.5)
    expect(s.minutes.p10).toBeGreaterThan(23)
    expect(s.under25).toBeLessThan(0.13)
  })
  it('objectives and structures come at pro tempo', () => {
    expect(s.firstDragon).toBeGreaterThan(6); expect(s.firstDragon).toBeLessThan(8.5)
    expect(s.firstTower).toBeGreaterThan(11); expect(s.firstTower).toBeLessThan(15.5)
    expect(s.firstBaron).toBeGreaterThan(23); expect(s.firstBaron).toBeLessThan(27.5)
    expect(s.dragons).toBeGreaterThan(bench.lck.dragons - 0.8); expect(s.dragons).toBeLessThan(bench.lck.dragons + 0.8)
    expect(s.barons).toBeGreaterThan(0.9); expect(s.barons).toBeLessThan(bench.lck.barons + 0.7)
    expect(s.inhibitors).toBeGreaterThan(1.2); expect(s.inhibitors).toBeLessThan(2.1)
    expect(s.towers).toBeGreaterThan(8); expect(s.towers).toBeLessThan(12.5)
  })
  it('kill volume is near real games and sides are balanced', () => {
    expect(s.kills).toBeGreaterThan(bench.lck.kills - 3); expect(s.kills).toBeLessThan(bench.lck.kills + 8)
    expect(s.blueWin).toBeGreaterThan(0.4); expect(s.blueWin).toBeLessThan(0.62)
  })
}, 300000)
