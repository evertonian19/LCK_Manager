import { describe, expect, it } from 'vitest'
import { PATCHES, TEAMS } from '../src/data'
import { buildInbox, unreadCount } from '../src/engine/inbox'
import { buildRegularSchedule } from '../src/engine/league'
import { nextAction } from '../src/engine/nextAction'
import { simulateAutoSeries } from '../src/engine/series'
import { useGame, type Season } from '../src/store/gameStore'

const ids = TEAMS.map((t) => t.id)
const fresh = (): Season => ({ seed: 7, regular: buildRegularSchedule(ids, 7), playoffs: [], round: 1, stage: 'regular', patches: [PATCHES[0]], champion: null })

function playRound(s: Season, round: number): Season {
  const regular = s.regular.map((x) => {
    if (x.round !== round) return x
    const games = simulateAutoSeries(x.a!, x.b!, x.bestOf, PATCHES[0], 5 + round)
    const wins = (t: string) => games.filter((g) => g.winner === t).length
    return { ...x, games, winner: wins(x.a!) > wins(x.b!) ? x.a! : x.b! }
  })
  return { ...s, regular, round: round + 1 }
}

describe('nextAction', () => {
  it('match when the user has a series, sim when resting, new season when done', () => {
    const s = fresh()
    const a = nextAction(s, 'T1')
    expect(a.kind).toBe('match')
    expect(a.opponent).toBeTruthy()
    expect(a.label).toContain('경기 시작')
    // a round without the user's series (all of T1's are played) -> sim
    const played = { ...s, regular: s.regular.map((x) => (x.a === 'T1' || x.b === 'T1' ? { ...x, winner: x.a! } : x)) }
    expect(nextAction(played, 'T1').kind).toBe('sim')
    expect(nextAction({ ...s, stage: 'done' }, 'T1').kind).toBe('newSeason')
  })
})

describe('inbox', () => {
  it('fresh season: welcome + next opponent', () => {
    const m = buildInbox(fresh(), 'T1')
    expect(m.map((x) => x.cat).sort()).toEqual(['league', 'next'])
    expect(m[0].id.startsWith('next:')).toBe(true) // newest first
  })
  it('a played round adds a result message; ids are stable', () => {
    const s = playRound(fresh(), 1)
    const a = buildInbox(s, 'T1'), b = buildInbox(s, 'T1')
    expect(a.map((x) => x.id)).toEqual(b.map((x) => x.id))
    expect(new Set(a.map((x) => x.id)).size).toBe(a.length)
    const res = a.filter((x) => x.cat === 'result')
    expect(res).toHaveLength(1)
    expect(res[0].title).toMatch(/승리|패배/)
    expect(res[0].body.length).toBeGreaterThan(2)
  })
  it('patch message per extra patch; unread math', () => {
    const p2 = { ...PATCHES[0], id: '16.24', note: 'test', changes: [{ champId: 'Ahri', from: 'S' as const, to: 'A' as const }] }
    const m = buildInbox({ ...fresh(), patches: [PATCHES[0], p2] }, 'T1')
    expect(m.find((x) => x.id === 'patch:16.24')?.body.join(' ')).toContain('하향')
    expect(unreadCount(m, [])).toBe(m.length)
    expect(unreadCount(m, [m[0].id, 'welcome'])).toBe(m.length - 2)
  })
})

describe('history', () => {
  it('go / back / forward walk shell screens and ignore flow screens', () => {
    const g = () => useGame.getState()
    useGame.setState({ screen: 'dashboard', history: [], fwd: [] })
    g().go('squad'); g().go('roster') // alias of squad: no-op
    expect(g().screen).toBe('squad')
    g().go('inbox'); g().go('standings')
    expect(g().screen).toBe('competition')
    g().back(); expect(g().screen).toBe('inbox')
    g().back(); expect(g().screen).toBe('squad')
    g().forward(); expect(g().screen).toBe('inbox')
    g().go('meta'); expect(g().fwd).toHaveLength(0)
    g().go('draft'); expect(g().history).toHaveLength(0) // leaving the shell resets history
  })
})
