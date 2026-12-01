import { useState } from 'react'
import { TEAMS, TEAM_BY_ID } from '../data'
import { Btn } from '../components/ui'
import { PlayerProfile } from '../components/PlayerProfile'
import { useGame } from '../store/gameStore'
import '../styles/draft.css'

export function Roster() {
  const { userTeam, go } = useGame()
  const [teamId, setTeamId] = useState(userTeam!)
  const team = TEAM_BY_ID[teamId]
  return (
    <div className="lol">
      <div className="mx-auto max-w-6xl space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="lol-title text-2xl font-black">로스터 — {team.name}</h1>
          <div className="flex gap-2">
            <select value={teamId} onChange={(e) => setTeamId(e.target.value)} className="border border-[#3c3c41] bg-[#010a13] px-2 py-1 text-sm">
              {TEAMS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <Btn kind="ghost" onClick={() => go('dashboard')}>← 돌아가기</Btn>
          </div>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          {team.roster.map((id) => <PlayerProfile key={id} playerId={id} />)}
        </div>
      </div>
    </div>
  )
}
