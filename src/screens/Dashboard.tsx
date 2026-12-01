import { PLAYER_BY_ID, TEAM_BY_ID, TEAMS } from '../data'
import { TeamBadge } from '../components/Portraits'
import { Btn, Card } from '../components/ui'
import { playableNow, seriesScore, standings } from '../engine/league'
import { currentPatch, useGame } from '../store/gameStore'
import { MiniStandings } from './Standings'

export function Dashboard() {
  const { season, userTeam, go, startNext, simulateRest, resetAll } = useGame()
  if (!season || !userTeam) return null
  const team = TEAM_BY_ID[userTeam]
  const patch = currentPatch(season)
  const rows = standings(season.regular, TEAMS.map((t) => t.id))
  const rank = rows.findIndex((r) => r.teamId === userTeam) + 1

  const myNext = season.stage === 'regular'
    ? season.regular.find((s) => s.round === season.round && (s.a === userTeam || s.b === userTeam))
    : playableNow(season.playoffs).find((s) => s.a === userTeam || s.b === userTeam)
  const opp = myNext ? (myNext.a === userTeam ? myNext.b : myNext.a) : null
  const all = [...season.regular, ...season.playoffs]
  const recent = all.filter((s) => s.winner && (s.a === userTeam || s.b === userTeam)).slice(-5).reverse()
  const stageLabel = season.stage === 'regular' ? `정규시즌 ${Math.min(season.round, 18)}/18 라운드` : season.stage === 'playoffs' ? '플레이오프' : '시즌 종료'

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <TeamBadge id={userTeam} size={36} />
          <div><h1 className="text-2xl font-black">{team.name}</h1><p className="text-sm text-zinc-400">{stageLabel} · 패치 {patch.id} · 현재 {rank}위</p></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn kind="ghost" onClick={() => go('standings')}>순위/일정</Btn>
          <Btn kind="ghost" onClick={() => go('roster')}>로스터</Btn>
          <Btn kind="ghost" onClick={() => go('meta')}>메타/티어</Btn>
          <Btn kind="ghost" onClick={() => { if (confirm('팀 선택 화면으로 돌아갑니다.')) go('title') }}>팀 변경</Btn>
        </div>
      </header>

      {season.stage === 'done' && (
        <Card className="text-center">
          <p className="text-sm text-zinc-400">2027 시즌 우승</p>
          <p className="mt-1 text-3xl font-black text-amber-300">{TEAM_BY_ID[season.champion!].name}</p>
          {season.champion === userTeam && <p className="mt-1 text-emerald-400">축하합니다! 우승했습니다 🏆</p>}
          <Btn className="mt-3" onClick={resetAll}>새 시즌 시작</Btn>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="다음 경기" className="lg:col-span-2">
          {season.stage !== 'done' && myNext && opp ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4 text-xl font-bold"><TeamBadge id={userTeam} size={32} /> vs <TeamBadge id={opp} size={32} /><span className="text-base text-zinc-400">{TEAM_BY_ID[opp].name}</span></div>
              <div className="text-sm text-zinc-400">{myNext.label} · Bo{myNext.bestOf} 피어리스</div>
              <Btn onClick={startNext}>경기 시작 (밴픽)</Btn>
            </div>
          ) : season.stage !== 'done' ? (
            <div className="flex items-center justify-between">
              <p className="text-zinc-400">{season.stage === 'regular' ? '이번 라운드는 휴식입니다.' : '이번 플레이오프 경기에는 참가하지 않습니다.'}</p>
              <Btn onClick={simulateRest}>{season.stage === 'regular' ? '라운드 진행' : '플레이오프 진행'}</Btn>
            </div>
          ) : <p className="text-zinc-400">시즌이 끝났습니다.</p>}
          {season.stage === 'playoffs' && !myNext && <p className="mt-2 text-xs text-zinc-500">남은 경기는 자동으로 진행됩니다.</p>}
        </Card>
        <Card title="최근 결과">
          {recent.length === 0 && <p className="text-sm text-zinc-500">아직 경기가 없습니다.</p>}
          <ul className="space-y-1 text-sm">
            {recent.map((s) => {
              const [a, b] = seriesScore(s)
              const won = s.winner === userTeam
              return <li key={s.id} className="flex justify-between"><span>{s.label} vs {TEAM_BY_ID[s.a === userTeam ? s.b! : s.a!].short}</span><span className={won ? 'text-emerald-400' : 'text-red-400'}>{won ? '승' : '패'} {s.a === userTeam ? `${a}:${b}` : `${b}:${a}`}</span></li>
            })}
          </ul>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="순위"><MiniStandings highlight={userTeam} /></Card>
        <Card title="주목 선수">
          <ul className="space-y-1 text-sm">
            {team.roster.map((id) => PLAYER_BY_ID[id]).map((p) => <li key={p.id} className="flex justify-between"><span>{p.role} · {p.ign}</span><span className="text-sky-300">{p.overall}</span></li>)}
          </ul>
        </Card>
      </div>
    </div>
  )
}
