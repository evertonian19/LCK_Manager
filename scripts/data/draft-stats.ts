// Derives pro-draft statistics (priority, flex, lane counters, synergies) from Leaguepedia pick/ban records.
// Output: src/data/draftStats.json (derived numbers only). Run: npm run sync-draft
import { writeFileSync } from 'node:fs'
import { cargo } from './util'
import { champNameToId } from './sources'
import championsJson from '../../src/data/champions.json'

const ROLE: Record<string, string> = { Top: 'TOP', Jungle: 'JGL', Mid: 'MID', Bot: 'ADC', Support: 'SUP' }
const ROLES = ['TOP', 'JGL', 'MID', 'ADC', 'SUP']
// pick order of the draft: blue = Team1, red = Team2 (B1 R1 R2 B2 B3 R3 R4 B4 B5 R5)
const SLOT = { 1: [0, 3, 4, 7, 8], 2: [1, 2, 5, 6, 9] } as const
const K = 20 // shrinkage: prior of K games at 50%

const WHERE = [
  'OverviewPage LIKE "LCK/202%"', 'OverviewPage LIKE "LPL/202%"', 'OverviewPage LIKE "LEC/202%"', 'OverviewPage LIKE "LCS/202%"',
  'OverviewPage LIKE "LTA%202%"', 'OverviewPage LIKE "LCP/202%"', 'OverviewPage LIKE "%World Championship%"', 'OverviewPage LIKE "%Mid-Season Invitational%"',
  'OverviewPage LIKE "%First Stand%"', 'OverviewPage LIKE "%Asia Masters%"',
].join(' OR ')

/** How much a game counts: LCK now matters most; older seasons and other regions less; internationals fully. */
function weight(page: string): number {
  const y = page.includes('2026') ? 2026 : page.includes('2025') ? 2025 : 0
  if (!y) return 0
  if (/World Championship|Mid-Season|First Stand|Asia Masters/.test(page)) return y === 2026 ? 1 : 0.8
  if (page.startsWith('LCK/')) return y === 2026 ? 1 : 0.7
  return y === 2026 ? 0.6 : 0.4
}

interface Acc { g: number; w: number; raw: number }
const bump = (m: Map<string, Acc>, key: string, wt: number, win: boolean) => {
  const a = m.get(key) ?? { g: 0, w: 0, raw: 0 }
  a.g += wt; a.w += win ? wt : 0; a.raw++
  m.set(key, a)
}
const edge = (a: Acc) => (a.w + K / 2) / (a.g + K) - 0.5

async function main() {
  const ids = await champNameToId(championsJson.version)
  const f = ['Team1', 'Team2'].flatMap((t) => [1, 2, 3, 4, 5].flatMap((k) => [`${t}Pick${k}=${t}P${k}`, `${t}Role${k}=${t}R${k}`, `${t}Ban${k}=${t}B${k}`]))
  const rows = await cargo('PicksAndBansS7', [...f, 'Winner=win', 'OverviewPage=op', 'IsComplete=done'].join(','), `(${WHERE}) AND (OverviewPage LIKE "%2025%" OR OverviewPage LIKE "%2026%")`)
  const unknown = new Map<string, number>()
  const id = (n: string) => { if (!n) return ''; const r = ids[n]; if (!r) unknown.set(n, (unknown.get(n) ?? 0) + 1); return r ?? '' }

  const champ = new Map<string, { g: number; w: number; picks: number; bans: number; ban1: number; slot: number; roles: Record<string, number> }>()
  const get = (c: string) => { let v = champ.get(c); if (!v) { v = { g: 0, w: 0, picks: 0, bans: 0, ban1: 0, slot: 0, roles: {} }; champ.set(c, v) } return v }
  const lane = new Map<string, Acc>(), syn = new Map<string, Acc>()
  let games = 0, wsum = 0

  for (const r of rows) {
    const wt = weight(r.op), win = r.win === '1' ? 1 : r.win === '2' ? 2 : 0
    if (!wt || !win) continue
    const teams = [1, 2].map((t) => [1, 2, 3, 4, 5].map((k) => ({ c: id(r[`Team${t}P${k}`]), role: ROLE[r[`Team${t}R${k}`]], slot: SLOT[t as 1 | 2][k - 1] })))
    if (teams.some((t) => t.some((p) => !p.c || !p.role)) || teams.some((t) => new Set(t.map((p) => p.role)).size !== 5)) continue
    games++; wsum += wt
    for (const t of [1, 2]) {
      const won = win === t
      for (const k of [1, 2, 3, 4, 5]) {
        const b = id(r[`Team${t}B${k}`]); if (!b) continue
        const v = get(b); v.bans += wt; if (k <= 3) v.ban1 += wt
      }
      for (const p of teams[t - 1]) {
        const v = get(p.c); v.g += wt; v.w += won ? wt : 0; v.picks += wt; v.slot += p.slot * wt; v.roles[p.role] = (v.roles[p.role] ?? 0) + wt
      }
      const ps = teams[t - 1]
      for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) bump(syn, [ps[i].c, ps[j].c].sort().join('|'), wt, won)
    }
    for (const role of ROLES) {
      const a = teams[0].find((p) => p.role === role)!, b = teams[1].find((p) => p.role === role)!
      bump(lane, `${role}|${a.c}|${b.c}`, wt, win === 1)
      bump(lane, `${role}|${b.c}|${a.c}`, wt, win === 2)
    }
  }

  const champs: Record<string, unknown> = {}
  for (const [c, v] of [...champ].sort()) {
    const tot = v.picks || 1
    champs[c] = {
      pres: +((v.picks + v.bans) / wsum).toFixed(3), ban: +(v.bans / wsum).toFixed(3), ban1: +(v.ban1 / Math.max(0.01, v.bans)).toFixed(2),
      wr: +((v.w + K / 2) / (v.g + K)).toFixed(3), slot: +(v.slot / tot).toFixed(1), games: Math.round(v.picks),
      roles: Object.fromEntries(Object.entries(v.roles).map(([r, n]) => [r, +(n / tot).toFixed(2)])),
    }
  }
  const laneOut: Record<string, Record<string, [number, number]>> = {}
  for (const [k, a] of lane) {
    if (a.raw < 3) continue
    const [role, x, y] = k.split('|')
    ;(laneOut[role] ??= {})[`${x}|${y}`] = [a.raw, +edge(a).toFixed(3)]
  }
  const synOut: Record<string, [number, number]> = {}
  for (const [k, a] of syn) if (a.raw >= 4) synOut[k] = [a.raw, +edge(a).toFixed(3)]

  writeFileSync('src/data/draftStats.json', JSON.stringify({ games, champs, lane: laneOut, syn: synOut }))
  const c = Object.entries(champs) as [string, { pres: number; games: number }][]
  console.log(`games ${games} (weight ${wsum.toFixed(0)}), champions ${c.length}, lane pairs ${Object.values(laneOut).reduce((a, m) => a + Object.keys(m).length, 0)}, synergy pairs ${Object.keys(synOut).length}`)
  console.log('unmapped names', JSON.stringify([...unknown]))
  console.log('top presence', c.sort((a, b) => b[1].pres - a[1].pres).slice(0, 12).map(([n, v]) => `${n} ${(v.pres * 100).toFixed(0)}%`).join(', '))
  const lanes = Object.entries(laneOut).flatMap(([r, m]) => Object.entries(m).map(([k, v]) => [r, k, v] as const)).filter((x) => x[2][0] >= 8).sort((a, b) => b[2][1] - a[2][1])
  console.log('top lane edges', lanes.slice(0, 8).map(([r, k, v]) => `${r} ${k.replace('|', ' > ')} n${v[0]} ${(v[1] * 100).toFixed(1)}`).join(' / '))
  const sy = Object.entries(synOut).filter((x) => x[1][0] >= 12).sort((a, b) => b[1][1] - a[1][1])
  console.log('top synergies', sy.slice(0, 8).map(([k, v]) => `${k.replace('|', '+')} n${v[0]} ${(v[1] * 100).toFixed(1)}`).join(' / '))
}
main().catch((e) => { console.error(e); process.exit(1) })
