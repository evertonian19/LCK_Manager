import { CHAMPIONS, CHAMP_BY_ID } from '../data'
import { analyzeComp, typeMatchup } from '../engine/compAnalysis'
import { currentStep, unavailable, type DraftState } from '../engine/draft'
import { TIER_SCORE, metaFit, tierOf } from '../engine/meta'
import type { Rng } from '../engine/rng'
import type { Patch, Player, Pos, Side } from '../types'

type Roster = Player[]

const fit = (champId: string, p: Player) => {
  const c = CHAMP_BY_ID[champId]
  const posFit = c.positions[0] === p.role ? 1 : c.positions.includes(p.role) ? 0.85 : 0.3
  const mastery = p.pool[champId] ?? Math.max(20, p.overall - 50)
  return (mastery / 100) * posFit
}

/** Roles that existing picks have not yet claimed (greedy best-fit assignment). */
function openPlayers(picks: string[], roster: Roster): Roster {
  const left = [...roster]
  for (const id of picks) {
    let bi = 0, bs = -1
    left.forEach((p, i) => { const s = fit(id, p); if (s > bs) { bs = s; bi = i } })
    left.splice(bi, 1)
  }
  return left
}

export interface AiCtx {
  d: DraftState; side: Side; patch: Patch; rng: Rng
  mine: Roster; theirs: Roster
}

export function aiChoose({ d, side, patch, rng, mine, theirs }: AiCtx): string {
  const step = currentStep(d)!
  const taken = unavailable(d)
  const enemy: Side = side === 'blue' ? 'red' : 'blue'
  const pool = CHAMPIONS.filter((c) => !taken.has(c.id))

  if (step.kind === 'ban') {
    // Ban what the opponent plays best: tier x their best mastery, plus a small chance of a meta ban.
    const scored = pool.map((c) => {
      const bestFit = Math.max(...theirs.map((p) => fit(c.id, p)))
      const mine_ = Math.max(...mine.map((p) => fit(c.id, p)))
      return { id: c.id, s: TIER_SCORE[tierOf(patch, c.id)] * 0.6 + bestFit * 3.2 - mine_ * 0.8 + rng.range(0, 0.6) }
    })
    return scored.sort((a, b) => b.s - a.s)[0].id
  }

  const open = openPlayers(d.picks[side], mine)
  const myPicks = d.picks[side]
  const theirPicks = d.picks[enemy]
  const candidates = pool.map((c) => {
    const roleFit = Math.max(...open.map((p) => fit(c.id, p)))
    const comp = analyzeComp([...myPicks, c.id])
    const opp = theirPicks.length ? analyzeComp(theirPicks) : null
    const s =
      roleFit * 4 +
      TIER_SCORE[tierOf(patch, c.id)] * 0.55 +
      metaFit(patch, c) * 1.2 +
      comp.dmgBalance * (myPicks.length >= 2 ? 1.2 : 0.2) +
      (opp ? typeMatchup(comp.type, opp.type) * 14 : 0) +
      rng.range(0, 0.5)
    return { id: c.id, s }
  })
  return candidates.sort((a, b) => b.s - a.s)[0].id
}

export type { Pos }
