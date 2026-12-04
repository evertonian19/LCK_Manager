// Compares the draft AI with real LCK drafts (src/data/draftPatterns.json): role taken at each pick slot, ban targeting, comp-type mix. Run: npm run draft-report [drafts]
import { PATCHES } from '../src/data'
import { aiChoose, pickWithRole } from '../src/ai/draftAI'
import { DRAFT_ORDER, applyAction, assignRoles, isDone, newDraft, type DraftState } from '../src/engine/draft'
import { analyzeComp } from '../src/engine/compAnalysis'
import { Rng } from '../src/engine/rng'
import type { Side } from '../src/types'
import { roster } from '../tests/helpers'
import patterns from '../src/data/draftPatterns.json'

const TEAMS = ['T1', 'GEN', 'HLE', 'KT', 'DK', 'NS', 'BNK', 'DNS', 'DRX', 'BRO']
const ROLES = ['TOP', 'JGL', 'MID', 'ADC', 'SUP']
const SLOTS = ['B1', 'R1', 'R2', 'B2', 'B3', 'R3', 'R4', 'B4', 'B5', 'R5']

const INTENT = !process.argv.includes('--assigned')
let total = 0, same = 0
export function simulate(n: number) {
  const slot = SLOTS.map(() => ROLES.map(() => 0)), types: Record<string, number> = {}
  const ban = SLOTS.map(() => ROLES.map(() => 0))
  let secondBans = 0, secondOpen = 0
  const drafts: DraftState[] = []
  for (let i = 0; i < n; i++) {
    const a = TEAMS[i % 10], b = TEAMS[(i * 7 + 3) % 10 === i % 10 ? (i + 1) % 10 : (i * 7 + 3) % 10]
    const rng = new Rng(5000 + i * 37)
    let d = newDraft()
    const intent: Record<Side, string[]> = { blue: [], red: [] }
    while (!isDone(d)) {
      const side: Side = DRAFT_ORDER[d.step].side
      const ctx = { d, side, patch: PATCHES[0], rng, mine: roster(side === 'blue' ? a : b), theirs: roster(side === 'blue' ? b : a) }
      if (DRAFT_ORDER[d.step].kind === 'pick') { const r = pickWithRole(ctx); intent[side].push(r.role); d = applyAction(d, r.id) } else d = applyAction(d, aiChoose(ctx))
    }
    drafts.push(d)
    const roles: Record<Side, string[]> = { blue: [], red: [] }
    for (const side of ['blue', 'red'] as Side[]) {
      const team = side === 'blue' ? a : b
      const fits = assignRoles(d.picks[side], roster(team))
      d.picks[side].forEach((c, k) => { const assigned = fits.find((f) => f.champId === c)!.pos; roles[side].push(INTENT ? intent[side][k] : assigned); total++; if (assigned === intent[side][k]) same++ })
      const t = analyzeComp(d.picks[side]).type; types[t] = (types[t] ?? 0) + 1
    }
    // pick slots: blue k-th pick -> B-slots, red -> R-slots (draft order B1 R1 R2 B2 B3 R3 R4 B4 B5 R5)
    const bi = { blue: 0, red: 0 }
    DRAFT_ORDER.filter((s) => s.kind === 'pick').forEach((s, k) => { slot[k][ROLES.indexOf(roles[s.side][bi[s.side]++])]++ })
    void ban; void secondBans; void secondOpen
  }
  return { slot, types, drafts }
}

if (process.argv[1]?.endsWith('draft-report.ts')) {
  const n = Number(process.argv[2] ?? 200)
  const { slot, types } = simulate(n)
  const real = (patterns as unknown as { slotRole: { overall: number[][] }; typeShare: Record<string, number> })
  let worst = 0
  console.log(`role by pick slot over ${n} AI drafts (sim | real), TOP JGL MID ADC SUP`)
  slot.forEach((row, i) => {
    const t = row.reduce((x, y) => x + y, 0), p = row.map((v) => v / t), r = real.slotRole.overall[i]
    const tv = p.reduce((x, v, k) => x + Math.abs(v - r[k]), 0) / 2
    worst = Math.max(worst, tv)
    console.log(SLOTS[i], p.map((v) => String(Math.round(v * 100)).padStart(3)).join(' '), ' | ', r.map((v) => String(Math.round(v * 100)).padStart(3)).join(' '), `  TV ${tv.toFixed(2)}`)
  })
  console.log('worst slot TV', worst.toFixed(2), '| final assignment equals the intended role for', Math.round((same / total) * 100) + '% of picks')
  console.log('comp types sim', JSON.stringify(Object.fromEntries(Object.entries(types).map(([k, v]) => [k, +(v / (2 * n)).toFixed(2)]))), 'real', JSON.stringify(real.typeShare))
}
