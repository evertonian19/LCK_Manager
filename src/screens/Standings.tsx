import { TEAM_BY_ID, TEAMS } from '../data'
import { TeamBadge } from '../components/Portraits'
import { AppShell } from '../components/AppShell'
import { Card } from '../components/ui'
import { seriesScore, standings, type Series } from '../engine/league'
import { useGame } from '../store/gameStore'

export function MiniStandings({ highlight }: { highlight?: string }) {
  const season = useGame((s) => s.season)!
  const rows = standings(season.regular, TEAMS.map((t) => t.id))
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-zinc-500"><tr><th className="w-8 text-left">#</th><th className="text-left">팀</th><th>승</th><th>패</th><th>세트</th><th>득실</th></tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.teamId} className={`border-t border-zinc-800 ${r.teamId === highlight ? 'bg-sky-900/30 font-bold' : ''} ${i === 5 ? 'border-b-2 border-b-amber-600' : ''}`}>
            <td className="py-1">{i + 1}</td><td><TeamBadge id={r.teamId} size={20} /> <span className="ml-1">{TEAM_BY_ID[r.teamId].name}</span></td>
            <td className="text-center">{r.w}</td><td className="text-center">{r.l}</td><td className="text-center">{r.gw}-{r.gl}</td><td className="text-center">{r.diff > 0 ? `+${r.diff}` : r.diff}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export const Row = ({ s, user }: { s: Series; user: string }) => {
  const [a, b] = seriesScore(s)
  const mine = s.a === user || s.b === user
  return (
    <div className={`flex items-center justify-between rounded px-2 py-1 text-sm ${mine ? 'bg-sky-900/30' : ''}`}>
      <span className="w-40">{s.a ? TEAM_BY_ID[s.a].short : '미정'}</span>
      <span className={`w-16 text-center font-bold ${s.winner ? '' : 'text-zinc-500'}`}>{s.winner ? `${a} : ${b}` : 'vs'}</span>
      <span className="w-40 text-right">{s.b ? TEAM_BY_ID[s.b].short : '미정'}</span>
    </div>
  )
}

export function StandingsScreen() {
  const { season, userTeam } = useGame()
  if (!season || !userTeam) return null
  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-5 p-6">
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="정규시즌 순위 (상위 6팀 플레이오프)"><MiniStandings highlight={userTeam} /></Card>
          {season.playoffs.length > 0 ? (
            <Card title="플레이오프 (더블 엘리미네이션 Bo5)">
              <div className="space-y-1">{season.playoffs.map((s) => <div key={s.id}><span className="text-xs text-[#785a28]">{s.label}</span><Row s={s} user={userTeam} /></div>)}</div>
            </Card>
          ) : <Card title="플레이오프"><p className="text-sm text-[#a09b8c]">정규시즌 종료 후 상위 6팀이 진출합니다.</p></Card>}
        </div>
      </div>
    </AppShell>
  )
}
