import { CHAMPIONS, CHAMP_BY_ID } from '../data'
import { analyzeComp, typeMatchup } from '../engine/compAnalysis'
import { currentStep, unavailable, type DraftState, type StepKind } from '../engine/draft'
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
export function openPlayers(picks: string[], roster: Roster): Roster {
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
  /** Overrides the current draft step (used to fill skipped picks after the draft ended). */
  kind?: StepKind
  mine: Roster; theirs: Roster
}

const canPlay = (champId: string, p: Player) => CHAMP_BY_ID[champId].positions.includes(p.role)

/**
 * Role- and comp-aware ban. Only champions the opponent can still use matter: once they have locked a role
 * (e.g. their support), champions that only fit that role are worthless to ban. Late bans focus on the open
 * roles and on champions that would complete a comp that counters ours.
 */
export function banChoice({ d, side, patch, rng, mine, theirs }: Omit<AiCtx, 'kind'>): string {
  const enemy: Side = side === 'blue' ? 'red' : 'blue'
  const taken = unavailable(d)
  const theirPicks = d.picks[enemy], myPicks = d.picks[side]
  const theirOpen = openPlayers(theirPicks, theirs)
  const myOpen = openPlayers(myPicks, mine)
  const late = theirPicks.length >= 2
  const theirComp = theirPicks.length ? analyzeComp(theirPicks) : null
  const myComp = myPicks.length >= 2 ? analyzeComp(myPicks) : null
  let pool = CHAMPIONS.filter((c) => !taken.has(c.id))
  const relevant = pool.filter((c) => theirOpen.some((p) => canPlay(c.id, p)))
  if (relevant.length) pool = relevant // never spend a ban on a champion only their filled roles could play

  const scored = pool.map((c) => {
    // how well the enemy's open players can use it (only roles it can actually be played in)
    const usable = theirOpen.filter((p) => canPlay(c.id, p))
    const enemyUse = Math.max(0, ...usable.map((p) => fit(c.id, p)))
    // in the late phase the thinner a role's pool is, the more a ban there hurts
    const scarcity = late && usable.length ? 1 + 0.3 * (1 - Math.min(1, theirOpen.length / 3)) : 1
    const own = Math.max(0, ...myOpen.filter((p) => canPlay(c.id, p)).map((p) => fit(c.id, p)))
    let s = TIER_SCORE[tierOf(patch, c.id)] * (late ? 0.4 : 0.6) + enemyUse * 3.2 * scarcity - own * 0.8
    if (late && theirComp) {
      const withC = analyzeComp([...theirPicks, c.id])
      s += (withC.dmgBalance - theirComp.dmgBalance) * 1.2 // completes their damage mix
      if (myComp) s += typeMatchup(withC.type, myComp.type) * 4 // makes their comp counter ours
    }
    return { id: c.id, s: s + rng.range(0, 0.6) }
  })
  return scored.sort((a, b) => b.s - a.s)[0].id
}

export function aiChoose({ d, side, patch, rng, mine, theirs, kind }: AiCtx): string {
  const step = { kind: kind ?? currentStep(d)!.kind }
  const taken = unavailable(d)
  const enemy: Side = side === 'blue' ? 'red' : 'blue'
  const pool = CHAMPIONS.filter((c) => !taken.has(c.id))

  if (step.kind === 'ban') return banChoice({ d, side, patch, rng, mine, theirs })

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

/** After the draft: every team that skipped a pick gets the AI's best available champion for each missing slot. */
export function fillMissingPicks(d: DraftState, patch: Patch, rng: Rng, rosters: Record<Side, Roster>): DraftState {
  let cur = d
  for (const side of ['blue', 'red'] as Side[]) {
    while (cur.picks[side].length < 5) {
      const enemy: Side = side === 'blue' ? 'red' : 'blue'
      const id = aiChoose({ d: cur, side, patch, rng, mine: rosters[side], theirs: rosters[enemy], kind: 'pick' })
      cur = {
        ...cur, picks: { ...cur.picks, [side]: [...cur.picks[side], id] },
        autoFilled: { ...cur.autoFilled, [side]: [...cur.autoFilled[side], id] },
      }
    }
  }
  return cur
}
