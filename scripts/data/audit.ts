// npm run audit-ratings [-- --old path/to/players.json]
// Validates ratings by prediction, not by self-consistency: ratings built from earlier games must predict later games.
//  - Train: ratings as of 2025-07-01 predict LCK games of 2025 H2 (parameters and the strength->probability slope are chosen here only).
//  - Test:  ratings as of 2026-06-01 predict later 2026 LCK games with the parameters fixed from the train period.
//  - Baseline: 50/50, and (optionally) the previous hand-derived ratings applied to the same test games (they saw the whole season, so they are favoured).
import { readFileSync, writeFileSync } from 'node:fs'
import { leagueGames } from './games'
import { DEFAULT_PARAMS, attrsOf, keyOf, rate, type PG, type Params, type Rating } from './ratings'

export const TRAIN_ASOF = '2025-07-01', TRAIN_END = '2026-01-01', TEST_ASOF = '2026-06-01'
const isLck = (g: PG) => g.page.startsWith('LCK/')
const sig = (x: number) => 1 / (1 + Math.exp(-x))

interface Game { date: string; a: PG[]; b: PG[]; aWin: boolean }
function games(pg: PG[], from: string, to: string, filter: (g: PG) => boolean): Game[] {
  const by = new Map<string, PG[]>()
  for (const g of pg) if (g.date >= from && g.date < to && filter(g)) { const a = by.get(g.gameId) ?? []; a.push(g); by.set(g.gameId, a) }
  const out: Game[] = []
  for (const rows of by.values()) {
    const t = [...new Set(rows.map((r) => r.team))]
    if (t.length !== 2) continue
    const a = rows.filter((r) => r.team === t[0]), b = rows.filter((r) => r.team === t[1])
    out.push({ date: rows[0].date, a, b, aWin: a[0].win })
  }
  return out
}
type Strength = (g: PG) => number
const diff = (gm: Game, s: Strength) => gm.a.reduce((x, g) => x + s(g), 0) - gm.b.reduce((x, g) => x + s(g), 0)
function logloss(gs: Game[], s: Strength, beta: number) {
  let ll = 0, ok = 0
  for (const g of gs) { const p = Math.min(0.999, Math.max(0.001, sig(beta * diff(g, s)))); ll -= Math.log(g.aWin ? p : 1 - p); if ((p > 0.5) === g.aWin) ok++ }
  return { ll: ll / gs.length, acc: ok / gs.length }
}
const fitBeta = (gs: Game[], s: Strength) => { let best = { b: 0.05, ll: Infinity }; for (let b = 0.02; b <= 1.2; b += 0.02) { const { ll } = logloss(gs, s, b); if (ll < best.ll) best = { b, ll } } return best.b }
const strengthOf = (r: Map<string, Rating>): Strength => (g) => r.get(keyOf(g.link, g.role))?.z ?? 0

export function tune(pg: PG[]) {
  const train = games(pg, TRAIN_ASOF, TRAIN_END, isLck)
  const grid: { p: Params; ll: number; beta: number }[] = []
  for (const preset of ['lane', 'balanced', 'impact'] as const) for (const k of [15, 30, 50]) for (const resW of [0, 0.15, 0.3]) {
    const p: Params = { ...DEFAULT_PARAMS, preset, k, resW }
    const s = strengthOf(rate(pg, TRAIN_ASOF, p)), beta = fitBeta(train, s)
    grid.push({ p, beta, ll: logloss(train, s, beta).ll })
  }
  grid.sort((a, b) => a.ll - b.ll)
  return { grid, train: train.length }
}

const pearson = (x: number[], y: number[]) => { const mx = x.reduce((a, b) => a + b, 0) / x.length, my = y.reduce((a, b) => a + b, 0) / y.length; let s = 0, a = 0, b = 0; x.forEach((v, i) => { s += (v - mx) * (y[i] - my); a += (v - mx) ** 2; b += (y[i] - my) ** 2 }); return s / Math.sqrt(a * b) }
const rank = (xs: number[]) => { const o = xs.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]); const r = new Array(xs.length); o.forEach(([, i], k) => { r[i] = k }); return r }
const spearman = (x: number[], y: number[]) => pearson(rank(x), rank(y))

export function audit(pg: PG[], oldPlayers?: { ign: string; role: string; overall: number }[]) {
  const lines: string[] = [], fails: string[] = []
  const say = (s: string) => { lines.push(s); console.log(s) }
  const { grid, train } = tune(pg)
  const best = grid[0]
  say(`# Ratings audit\n\nTrain: ${train} LCK games (2025 H2), ratings as of ${TRAIN_ASOF}. Best params ${JSON.stringify(best.p)} (logloss ${best.ll.toFixed(4)}; 50/50 = 0.6931).`)
  say('Grid (top 5): ' + grid.slice(0, 5).map((g) => `${g.p.preset}/k${g.p.k}/res${g.p.resW}=${g.ll.toFixed(4)}`).join(', '))

  const test = games(pg, TEST_ASOF, '2027-01-01', isLck), testAll = games(pg, TEST_ASOF, '2027-01-01', () => true)
  const r = rate(pg, TEST_ASOF, best.p), s = strengthOf(r)
  const res = logloss(test, s, best.beta), resAll = logloss(testAll, s, best.beta)
  say(`\nTest (ratings as of ${TEST_ASOF}, parameters frozen): LCK games ${test.length}: accuracy ${(res.acc * 100).toFixed(1)}%, logloss ${res.ll.toFixed(4)}; all events ${testAll.length}: ${(resAll.acc * 100).toFixed(1)}% / ${resAll.ll.toFixed(4)}`)
  if (res.ll >= 0.6931) fails.push(`test logloss ${res.ll.toFixed(4)} does not beat 50/50`)

  if (oldPlayers) {
    const old = new Map(oldPlayers.map((p) => [`${p.ign.toLowerCase()}|${p.role}`, (p.overall - 70) / 9]))
    const so: Strength = (g) => old.get(`${g.link.toLowerCase()}|${g.role}`) ?? 0
    const bo = fitBeta(test, so) // old ratings get their best slope on the test set itself
    const ro = logloss(test, so, bo)
    say(`Previous ratings on the same test games (slope fitted on the test set, and they saw these games): accuracy ${(ro.acc * 100).toFixed(1)}%, logloss ${ro.ll.toFixed(4)}`)
    if (res.ll > ro.ll) fails.push(`new ratings (logloss ${res.ll.toFixed(4)}) are worse than the previous ones (${ro.ll.toFixed(4)})`)
  }

  // reliability: ratings from odd games vs even games of the same players (LCK + international, all of 2025-2026)
  const recent = pg.filter((g) => g.date >= '2025-01-01')
  const odd = recent.filter((_, i) => Math.floor(i / 10) % 2 === 0), even = recent.filter((_, i) => Math.floor(i / 10) % 2 === 1)
  const fin = { ...best.p, halfLifeDays: 1e9 }
  const ro_ = rate(odd, '2027-01-01', fin), re_ = rate(even, '2027-01-01', fin)
  const keys = [...ro_.keys()].filter((k) => (ro_.get(k)!.games >= 25) && (re_.get(k)?.games ?? 0) >= 25)
  const rel = pearson(keys.map((k) => ro_.get(k)!.z), keys.map((k) => re_.get(k)!.z))
  say(`Split-half reliability of the overall rating (${keys.length} players with >=25 games per half): r = ${rel.toFixed(2)}`)
  if (rel < 0.7) fails.push(`split-half reliability ${rel.toFixed(2)} < 0.7`)

  // rank sanity: team average rating vs 2026 LCK win rate
  const lck26 = pg.filter((g) => g.page.startsWith('LCK/2026') && g.date >= '2026-01-01')
  const tw = new Map<string, { w: number; n: number; zs: number[] }>()
  for (const g of lck26) { const e = tw.get(g.team) ?? { w: 0, n: 0, zs: [] }; e.n++; e.w += g.win ? 1 : 0; e.zs.push(rate1(r, g)); tw.set(g.team, e) }
  const teams = [...tw.entries()].filter(([, e]) => e.n >= 150)
  const sp = spearman(teams.map(([, e]) => e.zs.reduce((a, b) => a + b, 0) / e.zs.length), teams.map(([, e]) => e.w / e.n))
  say(`Team average rating vs 2026 LCK win rate (${teams.length} teams, ratings as of ${TEST_ASOF}): Spearman ${sp.toFixed(2)}`)
  if (sp < 0.6) fails.push(`team rating vs win rate Spearman ${sp.toFixed(2)} < 0.6`)
  return { lines, fails, best }
}
const rate1 = (r: Map<string, Rating>, g: PG) => r.get(keyOf(g.link, g.role))?.z ?? 0

/** Checks on the written file (spread, distribution, placeholders). */
export function auditFile(players: { id: string; team: string; role: string; overall: number; attrs: Record<string, number>; placeholder: boolean; noRecord: boolean }[]) {
  const fails: string[] = [], lines: string[] = []
  const real = players.filter((p) => !p.placeholder && !p.noRecord)
  const spread = real.map((p) => { const v = Object.values(p.attrs); const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) })
  const avgSpread = spread.reduce((a, b) => a + b, 0) / spread.length
  const ov = real.map((p) => p.overall), m = ov.reduce((a, b) => a + b, 0) / ov.length, sd = Math.sqrt(ov.reduce((a, b) => a + (b - m) ** 2, 0) / ov.length)
  lines.push(`File: within-player attribute sd ${avgSpread.toFixed(1)}, OVR mean ${m.toFixed(1)} sd ${sd.toFixed(1)}, range ${Math.min(...ov)}-${Math.max(...ov)}`)
  if (avgSpread > 8) fails.push(`attribute spread ${avgSpread.toFixed(1)} > 8`)
  if (m < 64 || m > 78 || sd < 5 || sd > 12) fails.push(`OVR distribution off: mean ${m.toFixed(1)} sd ${sd.toFixed(1)}`)
  const ph = players.filter((p) => p.placeholder)
  const sig_ = new Set(ph.filter((p) => p.team).map((p) => `${p.role}|${p.overall}|${Object.values(p.attrs).join(',')}`))
  const byRole = new Map<string, string[]>()
  for (const p of ph) { const a = byRole.get(p.role) ?? []; a.push(`${p.team}:${p.overall}`); byRole.set(p.role, a) }
  for (const [role, a] of byRole) if (new Set(a.map((x) => x.split(':')[0])).size > 1 && new Set(a.map((x) => x.split(':')[1])).size === 1) fails.push(`placeholders of different teams share one rating (${role})`)
  void sig_
  return { lines, fails }
}

if (process.argv[1]?.endsWith('audit.ts')) {
  const oldIdx = process.argv.indexOf('--old')
  const old = oldIdx > 0 ? (JSON.parse(readFileSync(process.argv[oldIdx + 1], 'utf8')).players as { ign: string; role: string; overall: number }[]) : undefined
  const pg = await leagueGames()
  const a = audit(pg, old)
  const f = auditFile(JSON.parse(readFileSync('src/data/players.json', 'utf8')).players)
  for (const l of f.lines) console.log(l)
  const fails = [...a.fails, ...f.fails]
  writeFileSync('ratings-audit.md', [...a.lines, ...f.lines, '', fails.length ? `## FAILED\n${fails.map((x) => `- ${x}`).join('\n')}` : '## All gates passed'].join('\n') + '\n')
  console.log(fails.length ? `\nFAILED:\n${fails.map((x) => '  - ' + x).join('\n')}` : '\nall gates passed')
  process.exit(fails.length ? 1 : 0)
}
