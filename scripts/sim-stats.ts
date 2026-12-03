// Plays many AI-drafted games and summarizes them in the same terms as src/data/proBenchmarks.json (real pro games).
import { TEAMS } from '../src/data'
import { playGame } from '../tests/helpers'

const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); const i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo) }
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1)
const first = (ev: { t: number; type: string }[], type: string) => ev.find((e) => e.type === type)?.t

export function measure(n: number, seed0 = 9000) {
  const ids = TEAMS.map((t) => t.id)
  const g = Array.from({ length: n }, (_, i) => {
    const a = ids[i % ids.length], b = ids[(i * 7 + 3) % ids.length === i % ids.length ? (i + 1) % ids.length : (i * 7 + 3) % ids.length]
    const r = playGame(a, b, seed0 + i * 13)
    const f = r.frames[r.frames.length - 1]
    const win = r.winner === 'blue' ? 0 : 1
    return {
      min: r.duration / 60, k: f.teamKills[0] + f.teamKills[1], t: f.towers[0] + f.towers[1], d: f.dragons[0] + f.dragons[1], b: f.barons[0] + f.barons[1],
      h: f.heralds[0] + f.heralds[1], inh: r.events.filter((e) => e.type === 'inhib').length, fewer: f.teamKills[win] < f.teamKills[1 - win], blueWin: win === 0,
      ft: first(r.events, 'tower'), fd: first(r.events, 'dragon'), fb: first(r.events, 'baron'),
    }
  })
  const m = g.map((x) => x.min)
  const opt = (k: 'ft' | 'fd' | 'fb') => g.map((x) => x[k]).filter((x): x is number => x !== undefined).map((x) => x / 60)
  return {
    games: n, minutes: { mean: mean(m), p10: q(m, 0.1), p25: q(m, 0.25), p50: q(m, 0.5), p75: q(m, 0.75), p90: q(m, 0.9) },
    under25: m.filter((x) => x < 25).length / n, over40: m.filter((x) => x > 40).length / n,
    kills: mean(g.map((x) => x.k)), killsPerMin: mean(g.map((x) => x.k / x.min)), towers: mean(g.map((x) => x.t)), dragons: mean(g.map((x) => x.d)), barons: mean(g.map((x) => x.b)),
    inhibitors: mean(g.map((x) => x.inh)), heralds: mean(g.map((x) => x.h)), winnerFewerKills: g.filter((x) => x.fewer).length / n, blueWin: g.filter((x) => x.blueWin).length / n,
    firstTower: mean(opt('ft')), firstDragon: mean(opt('fd')), firstBaron: mean(opt('fb')), baronGames: opt('fb').length / n,
  }
}
