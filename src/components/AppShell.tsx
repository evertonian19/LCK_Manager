import type { ReactNode } from 'react'
import { audio } from '../audio/audio'
import { TEAM_BY_ID } from '../data'
import { TeamBadge } from './Portraits'
import { currentPatch, useGame, type Screen } from '../store/gameStore'
import '../styles/draft.css'
import '../styles/lobby.css'

const TABS: { id: Screen; label: string }[] = [
  { id: 'dashboard', label: '홈' }, { id: 'standings', label: '순위·일정' }, { id: 'roster', label: '로스터' }, { id: 'meta', label: '메타' },
]

/** Client-style frame for every management screen: themed background, top bar with crest, tabs and patch chip. */
export function AppShell({ children }: { children: ReactNode }) {
  const { screen, season, userTeam, go } = useGame()
  const team = userTeam ? TEAM_BY_ID[userTeam] : null
  const stage = !season ? '' : season.stage === 'regular' ? `정규시즌 ${Math.min(season.round, 18)}/18` : season.stage === 'playoffs' ? '플레이오프' : '시즌 종료'
  return (
    <div className="lol lol-app-bg">
      <nav className="lol-nav">
        {team && (
          <div className="crest">
            <TeamBadge id={team.id} size={34} />
            <div><b>{team.name}</b><small>{stage}</small></div>
          </div>
        )}
        {TABS.map((t) => (
          <button key={t.id} className={`lol-tab ${screen === t.id || (t.id === 'standings' && screen === 'schedule') ? 'on' : ''}`}
            onClick={() => { audio.sfx('select'); go(t.id) }}>{t.label}</button>
        ))}
        {season && <span className="lol-chip">패치 {currentPatch(season).id}</span>}
      </nav>
      {children}
    </div>
  )
}
