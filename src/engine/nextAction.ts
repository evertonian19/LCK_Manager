import { TEAM_BY_ID } from '../data'
import type { Season } from '../store/gameStore'
import { playableNow } from './league'

export interface NextAction {
  kind: 'newSeason' | 'match' | 'sim'
  label: string
  sub: string
  /** Opponent team id for a match. */
  opponent?: string
}

/** What the big "continue" button does right now (shared by the top bar and the home screen). */
export function nextAction(season: Season, userTeam: string): NextAction {
  if (season.stage === 'done') return { kind: 'newSeason', label: '새 시즌', sub: '시즌이 끝났습니다' }
  const mine = season.stage === 'regular'
    ? season.regular.find((s) => s.round === season.round && (s.a === userTeam || s.b === userTeam) && !s.winner)
    : playableNow(season.playoffs).find((s) => s.a === userTeam || s.b === userTeam)
  if (mine) {
    const opp = mine.a === userTeam ? mine.b! : mine.a!
    return { kind: 'match', label: `경기 시작 vs ${TEAM_BY_ID[opp].short}`, sub: `${mine.label} · Bo${mine.bestOf} 피어리스`, opponent: opp }
  }
  return season.stage === 'regular'
    ? { kind: 'sim', label: '라운드 진행', sub: `${Math.min(season.round, 18)}라운드는 휴식입니다` }
    : { kind: 'sim', label: '플레이오프 진행', sub: '이번 경기에는 참가하지 않습니다' }
}
