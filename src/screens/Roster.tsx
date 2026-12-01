import { useState } from 'react'
import { PLAYER_BY_ID, TEAMS, TEAM_BY_ID } from '../data'
import { ChampIcon, PlayerAvatar, TeamBadge } from '../components/Portraits'
import { Btn, Card } from '../components/ui'
import { useGame } from '../store/gameStore'

const LABEL: Record<string, string> = { laning: '라인전', teamfight: '한타', macro: '운영', mechanics: '피지컬', mental: '멘탈', consistency: '일관성', aggression: '공격성' }

export function Roster() {
  const { userTeam, go } = useGame()
  const [teamId, setTeamId] = useState(userTeam!)
  const team = TEAM_BY_ID[teamId]
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-black">로스터</h1>
        <div className="flex gap-2">
          <select value={teamId} onChange={(e) => setTeamId(e.target.value)} className="rounded bg-zinc-800 px-2 py-1 text-sm">
            {TEAMS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <Btn kind="ghost" onClick={() => go('dashboard')}>← 돌아가기</Btn>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {team.roster.map((id) => PLAYER_BY_ID[id]).map((p) => (
          <Card key={p.id}>
            <div className="flex items-center gap-3">
              <PlayerAvatar playerId={p.id} size={56} />
              <div className="flex-1">
                <p className="text-lg font-bold">{p.ign} <span className="text-sm font-normal text-zinc-500">{p.role}</span></p>
                <p className="text-xs text-zinc-400"><TeamBadge id={team.id} size={16} /> {!p.confirmed && <span className="ml-1 text-amber-400">미확정</span>}</p>
              </div>
              <div className="text-right"><p className="text-xs text-zinc-500">OVR</p><p className="text-2xl font-black text-sky-300">{p.overall}</p></div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1">
              {Object.entries(p.attrs).map(([k, v]) => (
                <div key={k} className="flex items-center gap-2 text-xs"><span className="w-12 text-zinc-400">{LABEL[k]}</span>
                  <div className="h-1.5 flex-1 rounded bg-zinc-800"><div className="h-1.5 rounded bg-sky-500" style={{ width: `${v}%` }} /></div><span className="w-6 text-right">{v}</span></div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {Object.entries(p.pool).sort((a, b) => b[1] - a[1]).map(([cid, m]) => (
                <div key={cid} className="relative"><ChampIcon id={cid} size={34} /><span className="absolute -bottom-1 right-0 rounded bg-black/80 px-0.5 text-[9px] text-amber-300">{m}</span></div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
