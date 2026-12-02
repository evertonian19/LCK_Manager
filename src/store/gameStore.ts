import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { PATCHES, TEAMS } from '../data'
import { champion as champOf, buildPlayoffs, buildRegularSchedule, loserOf, playableNow, resolvePlayoffs, seriesScore, standings, type Series } from '../engine/league'
import { lockAfterGame, newDraft, type DraftState } from '../engine/draft'
import { generatePatch } from '../engine/meta'
import type { MatchResult } from '../engine/matchSim'
import { Rng, newSeed } from '../engine/rng'
import { simulateAutoSeries, summarize, type GameSummary } from '../engine/series'
import type { Patch } from '../types'

export type Screen = 'title' | 'dashboard' | 'draft' | 'match' | 'post' | 'inbox' | 'squad' | 'opposition' | 'fixtures' | 'competition' | 'meta' | 'scouting'
  | 'standings' | 'roster' | 'schedule' // legacy ids (old saves / links) map to the new ones in go()
/** Screens inside the management shell (the only ones the back/forward history tracks). */
export const SHELL_SCREENS: Screen[] = ['dashboard', 'inbox', 'squad', 'opposition', 'fixtures', 'competition', 'meta', 'scouting']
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
}

interface State {
  screen: Screen
  userTeam: string | null
  season: Season | null
  live: Live | null
  result: MatchResult | null // not persisted
  history: Screen[]; fwd: Screen[] // not persisted
  inboxRead: string[]
  go: (s: Screen) => void
  back: () => void
  forward: () => void
  markRead: (id: string) => void
  newGame: (teamId: string) => void
  resetAll: () => void
  startNext: () => void
  setDraft: (d: DraftState) => void
  finishDraft: (r: MatchResult) => void
  finishGame: () => void       // post-game: either next game of the series or close the series
  simulateRest: () => void     // when the user has no series: sim current round/playoff day
}

export const currentPatch = (s: Season) => s.patches[s.patches.length - 1]

const winnerOfSeries = (a: string, b: string, games: GameSummary[], bestOf: number) => {
  const need = Math.ceil(bestOf / 2)
  const wa = games.filter((g) => g.winner === a).length, wb = games.filter((g) => g.winner === b).length
  return wa >= need ? a : wb >= need ? b : undefined
}

function simulateSeries(s: Series, patch: Patch, seedBase: number): Series {
  const games = simulateAutoSeries(s.a!, s.b!, s.bestOf, patch, seedBase + s.id.length * 7 + s.round * 131)
  return { ...s, games, winner: winnerOfSeries(s.a!, s.b!, games, s.bestOf) }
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
      screen: 'title', userTeam: null, season: null, live: null, result: null, history: [], fwd: [], inboxRead: [],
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
      resetAll: () => set({ screen: 'title', userTeam: null, season: null, live: null, result: null, history: [], fwd: [], inboxRead: [] }),
      newGame: (teamId) => {
        const seed = newSeed()
        set({
          userTeam: teamId, live: null, result: null, screen: 'dashboard', history: [], fwd: [], inboxRead: [],
          season: { seed, regular: buildRegularSchedule(ids, seed), playoffs: [], round: 1, stage: 'regular', patches: [PATCHES[0]], champion: null },
        })
      },

      startNext: () => {
        const { season, userTeam } = get()
        if (!season || !userTeam) return
        const patch = currentPatch(season)
        let regular = season.regular, playoffs = season.playoffs
        let mine: Series | undefined
        if (season.stage === 'regular') {
          regular = regular.map((s) => (s.round === season.round && s.a !== userTeam && s.b !== userTeam && !s.winner ? simulateSeries(s, patch, season.seed) : s))
          mine = regular.find((s) => s.round === season.round && (s.a === userTeam || s.b === userTeam))
        } else if (season.stage === 'playoffs') {
          const now = playableNow(playoffs)
          const myId = now.find((s) => s.a === userTeam || s.b === userTeam)?.id
          playoffs = playoffs.map((s) => (now.some((n) => n.id === s.id) && s.id !== myId ? simulateSeries(s, patch, season.seed) : s))
          mine = playoffs.find((s) => s.id === myId)
        }
        const next: Season = { ...season, regular, playoffs }
        if (!mine || mine.winner) {
          set({ season: afterSeries(next, new Rng(season.seed + season.round)), screen: 'dashboard' })
          return
        }
        const rng = new Rng(season.seed + mine.id.length + mine.round * 17)
        const blue = rng.chance(0.5) ? mine.a! : mine.b!
        set({
          season: next, result: null, screen: 'draft',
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
        if (!winner) {
          // next game: loser picks blue
          const loser = g.winner === live.blue ? live.red : live.blue
          const locked = lockAfterGame(live.locked, g.picks.blue, g.picks.red)
          set({
            result: null, screen: 'draft',
            live: { ...live, games, locked, blue: loser, red: loser === live.blue ? live.red : live.blue, draft: newDraft(locked), gameSeed: newSeed() },
          })
          return
        }
        const done: Series = { ...series, games, winner }
        const upd = (list: Series[]) => list.map((s) => (s.id === done.id ? done : s))
        const next = afterSeries({ ...season, regular: upd(season.regular), playoffs: upd(season.playoffs) }, new Rng(season.seed + season.round * 3))
        void userTeam
        set({ season: next, live: null, result: null, screen: 'dashboard' })
      },

      simulateRest: () => {
        const { season, userTeam } = get()
        if (!season) return
        const patch = currentPatch(season)
        let regular = season.regular, playoffs = season.playoffs
        if (season.stage === 'regular') regular = regular.map((s) => (s.round === season.round && !s.winner ? simulateSeries(s, patch, season.seed) : s))
        else if (season.stage === 'playoffs') {
          const now = playableNow(playoffs).map((s) => s.id)
          playoffs = playoffs.map((s) => (now.includes(s.id) ? simulateSeries(s, patch, season.seed) : s))
        }
        void userTeam
        set({ season: afterSeries({ ...season, regular, playoffs }, new Rng(season.seed + season.round)) })
      },
    }),
    {
      name: 'lck-manager-save-v2',
      partialize: (s) => ({ userTeam: s.userTeam, season: s.season, inboxRead: s.inboxRead, screen: s.screen === 'title' ? 'title' : 'dashboard' }),
    },
  ),
)

export { loserOf, seriesScore }
