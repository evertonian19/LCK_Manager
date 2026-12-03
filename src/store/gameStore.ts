import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { ACADEMY, PATCHES, PLAYERS, TEAMS } from '../data'
import { champion as champOf, buildPlayoffs, buildRegularSchedule, loserOf, playableNow, resolvePlayoffs, seriesScore, standings, type Series } from '../engine/league'
import { lockAfterGame, newDraft, type DraftState } from '../engine/draft'
import { generatePatch } from '../engine/meta'
import type { MatchResult } from '../engine/matchSim'
import { Rng, newSeed } from '../engine/rng'
import { simulateAutoSeries, summarize, type GameSummary } from '../engine/series'
import { applyGame, restRound, type CondMap } from '../engine/condition'
import { applyTalk, type TalkOutcome } from '../engine/teamTalk'
import { coachOf } from '../engine/coach'
import { developRound, type Growth, type TrainFocus } from '../engine/development'
import { hashStr, makeRookie, rookieRealName } from '../engine/rookies'
import { ROLES, type Patch, type Player } from '../types'

export type Screen = 'title' | 'dashboard' | 'draft' | 'match' | 'post' | 'locker' | 'inbox' | 'squad' | 'opposition' | 'fixtures' | 'competition' | 'meta' | 'scouting'
  | 'academy'
  | 'standings' | 'roster' | 'schedule' // legacy ids (old saves / links) map to the new ones in go()
/** Screens inside the management shell (the only ones the back/forward history tracks). */
export const SHELL_SCREENS: Screen[] = ['dashboard', 'inbox', 'squad', 'academy', 'opposition', 'fixtures', 'competition', 'meta', 'scouting']
const ALIAS: Partial<Record<Screen, Screen>> = { standings: 'competition', roster: 'squad', schedule: 'fixtures' }
const ids = TEAMS.map((t) => t.id)
export const PATCH_EVERY = 3 // rounds

export interface Season {
  seed: number; regular: Series[]; playoffs: Series[]; round: number
  stage: 'regular' | 'playoffs' | 'done'; patches: Patch[]; champion: string | null
}
export interface Live {
  seriesId: string; blue: string; red: string; locked: string[]; games: GameSummary[]
  draft: DraftState; gameSeed: number; patchId: string
  /** Locker-room instructions for the coming game (player id -> focus). */
  focus?: Record<string, 'lane' | 'objective'>
}

/** The game that just ended a series: the locker room still opens for it (after-match talk), then the dashboard follows. */
export interface Wrap { game: GameSummary; mine: number; theirs: number; bestOf: number; seed: number }

interface State {
  screen: Screen
  userTeam: string | null
  season: Season | null
  condition: CondMap // per player id; missing = START_COND
  growth: Growth // training gains per player id (user's club)
  training: Record<string, TrainFocus>
  rookies: Player[] // prospects generated at each new season
  year: number // seasons completed in this save (ages everyone)
  devLog: { id: string; round: number; year: number; lines: string[] }[]
  live: Live | null
  wrap: Wrap | null // not persisted
  result: MatchResult | null // not persisted
  history: Screen[]; fwd: Screen[] // not persisted
  inboxRead: string[]
  go: (s: Screen) => void
  back: () => void
  forward: () => void
  markRead: (id: string) => void
  newGame: (teamId: string) => void
  resetAll: () => void
  nextSeason: () => void
  setTraining: (playerId: string, f: TrainFocus) => void
  startNext: () => void
  setDraft: (d: DraftState) => void
  finishDraft: (r: MatchResult) => void
  finishGame: () => void       // post-game: either the locker room before the next game or close the series
  holdTalk: (o: TalkOutcome) => void // locker room: apply the manager's talk to morale/condition and the next game's focus
  preTalk: (o: TalkOutcome) => void // lineup screen: a short word before the game (condition only)
  leaveLocker: () => void      // locker room -> draft of the next game
  simulateRest: () => void     // when the user has no series: sim current round/playoff day
}

export const currentPatch = (s: Season) => s.patches[s.patches.length - 1]

const winnerOfSeries = (a: string, b: string, games: GameSummary[], bestOf: number) => {
  const need = Math.ceil(bestOf / 2)
  const wa = games.filter((g) => g.winner === a).length, wb = games.filter((g) => g.winner === b).length
  return wa >= need ? a : wb >= need ? b : undefined
}

/** Simulates a series the user does not play; the players' condition carries in and the games wear it down. */
function simulateSeries(s: Series, patch: Patch, seedBase: number, cond: CondMap): { series: Series; cond: CondMap } {
  const games = simulateAutoSeries(s.a!, s.b!, s.bestOf, patch, seedBase + s.id.length * 7 + s.round * 131, cond)
  let next = cond
  for (const g of games) next = applyGame(next, g.parts, g.winnerSide, g.duration / 60)
  return { series: { ...s, games, winner: winnerOfSeries(s.a!, s.b!, games, s.bestOf) }, cond: next }
}

/** A finished game day: players recover (every round in the regular season, every playoff day). */
const withRest = (prev: Season, next: Season, c: CondMap) => (next.round !== prev.round || next.stage !== prev.stage || next.stage === 'playoffs' ? restRound(c) : c)

/** Squad of the user's club that trains: first team + academy + prospects. */
export const clubPlayers = (team: string, rookies: Player[]): Player[] => [...PLAYERS, ...ACADEMY, ...rookies].filter((p) => p.team === team)

/** After a game day: players rest, then the user's club trains (growth, tiredness) and the round is logged for the inbox. */
function afterDay(st: State, prev: Season, next: Season, c: CondMap): Pick<State, 'condition' | 'growth' | 'devLog'> {
  const rested = withRest(prev, next, c)
  if (!st.userTeam || rested === c) return { condition: rested, growth: st.growth, devLog: st.devLog }
  const rng = new Rng(hashStr(`dev:${prev.seed}:${prev.round}:${prev.stage}:${st.year}`))
  const r = developRound(clubPlayers(st.userTeam, st.rookies), st.growth, st.training, rested, coachOf(st.userTeam), st.year, rng)
  const id = `dev:${st.year}:${prev.stage}:${prev.round}`
  const devLog = r.lines.length && !st.devLog.some((d) => d.id === id) ? [...st.devLog, { id, round: prev.stage === 'regular' ? prev.round : 19, year: st.year, lines: r.lines }].slice(-24) : st.devLog
  return { condition: r.cond, growth: r.growth, devLog }
}

/** Advance season state after a round of regular play or playoff day. */
function afterSeries(season: Season, rng: Rng): Season {
  let s = { ...season }
  if (s.stage === 'regular') {
    const open = s.regular.filter((x) => x.round === s.round && !x.winner)
    if (!open.length) {
      s.round++
      if (s.round > 18) {
        const top6 = standings(s.regular, ids).slice(0, 6).map((r) => r.teamId)
        s.playoffs = buildPlayoffs(top6); s.stage = 'playoffs'
      } else if ((s.round - 1) % PATCH_EVERY === 0) {
        s.patches = [...s.patches, generatePatch(currentPatch(s), rng, s.patches.length)]
      }
    }
  } else if (s.stage === 'playoffs') {
    const seeds = standings(s.regular, ids).slice(0, 6).map((r) => r.teamId)
    s.playoffs = resolvePlayoffs(s.playoffs, seeds)
    const c = champOf(s.playoffs)
    if (c) { s.champion = c; s.stage = 'done' }
  }
  return s
}

export const useGame = create<State>()(
  persist(
    (set, get) => ({
      screen: 'title', userTeam: null, season: null, condition: {}, growth: {}, training: {}, rookies: [], year: 0, devLog: [], live: null, wrap: null, result: null, history: [], fwd: [], inboxRead: [],
      go: (to) => set((st) => {
        const screen = ALIAS[to] ?? to
        if (screen === st.screen) return st
        const track = SHELL_SCREENS.includes(st.screen) && SHELL_SCREENS.includes(screen)
        return { screen, history: track ? [...st.history, st.screen].slice(-30) : [], fwd: [] }
      }),
      back: () => set((st) => {
        const prev = st.history[st.history.length - 1]
        return prev ? { screen: prev, history: st.history.slice(0, -1), fwd: [...st.fwd, st.screen] } : st
      }),
      forward: () => set((st) => {
        const next = st.fwd[st.fwd.length - 1]
        return next ? { screen: next, fwd: st.fwd.slice(0, -1), history: [...st.history, st.screen] } : st
      }),
      markRead: (id) => set((st) => (st.inboxRead.includes(id) ? st : { inboxRead: [...st.inboxRead, id] })),
      resetAll: () => set({ screen: 'title', userTeam: null, season: null, condition: {}, growth: {}, training: {}, rookies: [], year: 0, devLog: [], live: null, wrap: null, result: null, history: [], fwd: [], inboxRead: [] }),
      newGame: (teamId) => {
        const seed = newSeed()
        set({
          userTeam: teamId, condition: {}, growth: {}, training: {}, rookies: [], year: 0, devLog: [], live: null, wrap: null, result: null, screen: 'dashboard', history: [], fwd: [], inboxRead: [],
          season: { seed, regular: buildRegularSchedule(ids, seed), playoffs: [], round: 1, stage: 'regular', patches: [PATCHES[0]], champion: null },
        })
      },

      nextSeason: () => {
        const st = get()
        if (!st.userTeam) return
        const year = st.year + 1, seed = newSeed()
        // every club signs a new prospect for the coming season
        const fresh = TEAMS.map((t) => {
          const role = ROLES[hashStr(`${t.id}:${year}`) % 5]
          const r = makeRookie({ seed: hashStr(`rk:${t.id}:${year}`), team: t.id, role, mains: PLAYERS.filter((p) => p.team === t.id), year, index: 10 + year })
          return { ...r, realName: `${rookieRealName(hashStr(`rn:${t.id}:${year}`))}` }
        })
        set({
          year, rookies: [...st.rookies, ...fresh], condition: {}, live: null, wrap: null, result: null, screen: 'dashboard', history: [], fwd: [], inboxRead: [],
          season: { seed, regular: buildRegularSchedule(ids, seed), playoffs: [], round: 1, stage: 'regular', patches: [PATCHES[0]], champion: null },
        })
      },
      setTraining: (id, f) => set((st) => ({ training: { ...st.training, [id]: f } })),

      startNext: () => {
        const { season, userTeam } = get()
        if (!season || !userTeam) return
        const patch = currentPatch(season)
        let regular = season.regular, playoffs = season.playoffs
        let cond = get().condition
        const sim = (s: Series) => { const r = simulateSeries(s, patch, season.seed, cond); cond = r.cond; return r.series }
        let mine: Series | undefined
        if (season.stage === 'regular') {
          regular = regular.map((s) => (s.round === season.round && s.a !== userTeam && s.b !== userTeam && !s.winner ? sim(s) : s))
          mine = regular.find((s) => s.round === season.round && (s.a === userTeam || s.b === userTeam))
        } else if (season.stage === 'playoffs') {
          const now = playableNow(playoffs)
          const myId = now.find((s) => s.a === userTeam || s.b === userTeam)?.id
          playoffs = playoffs.map((s) => (now.some((n) => n.id === s.id) && s.id !== myId ? sim(s) : s))
          mine = playoffs.find((s) => s.id === myId)
        }
        const next: Season = { ...season, regular, playoffs }
        if (!mine || mine.winner) {
          const after = afterSeries(next, new Rng(season.seed + season.round))
          set({ season: after, ...afterDay(get(), season, after, cond), screen: 'dashboard' })
          return
        }
        const rng = new Rng(season.seed + mine.id.length + mine.round * 17)
        const blue = rng.chance(0.5) ? mine.a! : mine.b!
        set({
          season: next, condition: cond, result: null, screen: 'draft',
          live: { seriesId: mine.id, blue, red: blue === mine.a ? mine.b! : mine.a!, locked: [], games: [], draft: newDraft([]), gameSeed: newSeed(), patchId: patch.id },
        })
      },

      setDraft: (d) => set((st) => (st.live ? { live: { ...st.live, draft: d } } : st)),
      finishDraft: (r) => set((st) => (st.live ? { result: r, screen: 'match' } : st)),

      finishGame: () => {
        const { live, result, season, userTeam } = get()
        if (!live || !result || !season) return
        const g = summarize(result, live.draft)
        const games = [...live.games, g]
        const all = [...season.regular, ...season.playoffs]
        const series = all.find((s) => s.id === live.seriesId)!
        const winner = winnerOfSeries(series.a!, series.b!, games, series.bestOf)
        // everyone who played is tired and the result moves morale
        const played = applyGame(get().condition, g.parts, g.winnerSide, g.duration / 60)
        if (!winner) {
          // next game: loser picks blue; the manager talks to the team in the locker room first
          const loser = g.winner === live.blue ? live.red : live.blue
          const locked = lockAfterGame(live.locked, g.picks.blue, g.picks.red)
          set({
            result: null, screen: 'locker', condition: played,
            live: { ...live, games, locked, blue: loser, red: loser === live.blue ? live.red : live.blue, draft: newDraft(locked), gameSeed: newSeed(), focus: undefined },
          })
          return
        }
        const done: Series = { ...series, games, winner }
        const upd = (list: Series[]) => list.map((s) => (s.id === done.id ? done : s))
        const next = afterSeries({ ...season, regular: upd(season.regular), playoffs: upd(season.playoffs) }, new Rng(season.seed + season.round * 3))
        void userTeam
        const mineW = games.filter((x) => x.winner === userTeam).length
        set({ season: next, ...afterDay(get(), season, next, played), live: null, result: null, screen: 'locker', wrap: { game: g, mine: mineW, theirs: games.length - mineW, bestOf: series.bestOf, seed: live.gameSeed } })
      },

      holdTalk: (o) => set((st) => ({ condition: applyTalk(st.condition, o), live: st.live ? { ...st.live, focus: o.focus } : st.live })),
      preTalk: (o) => set((st) => ({ condition: applyTalk(st.condition, o) })),
      leaveLocker: () => set((st) => (st.live ? { screen: 'draft' } : { screen: 'dashboard', wrap: null })),

      simulateRest: () => {
        const { season, userTeam } = get()
        if (!season) return
        const patch = currentPatch(season)
        let regular = season.regular, playoffs = season.playoffs
        let cond = get().condition
        const sim = (s: Series) => { const r = simulateSeries(s, patch, season.seed, cond); cond = r.cond; return r.series }
        if (season.stage === 'regular') regular = regular.map((s) => (s.round === season.round && !s.winner ? sim(s) : s))
        else if (season.stage === 'playoffs') {
          const now = playableNow(playoffs).map((s) => s.id)
          playoffs = playoffs.map((s) => (now.includes(s.id) ? sim(s) : s))
        }
        void userTeam
        const after = afterSeries({ ...season, regular, playoffs }, new Rng(season.seed + season.round))
        set({ season: after, ...afterDay(get(), season, after, cond) })
      },
    }),
    {
      name: 'lck-manager-save-v2',
      partialize: (s) => ({ userTeam: s.userTeam, season: s.season, condition: s.condition, growth: s.growth, training: s.training, rookies: s.rookies, year: s.year, devLog: s.devLog, inboxRead: s.inboxRead, screen: s.screen === 'title' ? 'title' : 'dashboard' }),
    },
  ),
)

export { loserOf, seriesScore }
