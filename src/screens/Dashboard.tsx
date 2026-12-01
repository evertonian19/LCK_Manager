import { PLAYER_BY_ID, TEAM_BY_ID, TEAMS } from '../data'
import { PlayerAvatar, TeamBadge, TeamLogo } from '../components/Portraits'
import { audio } from '../audio/audio'
import { Btn, Card } from '../components/ui'
import { playableNow, seriesScore, standings } from '../engine/league'
import { useGame } from '../store/gameStore'
import { MiniStandings } from './Standings'

export function Dashboard() {
  const { season, userTeam, go, startNext, simulateRest, resetAll } = useGame()
  if (!season || !userTeam) return null
  const team = TEAM_BY_ID[userTeam]
  const rows = standings(season.regular, TEAMS.map((t) => t.id))
  const rank = rows.findIndex((r) => r.teamId === userTeam) + 1

  const myNext = season.stage === 'regular'
    ? season.regular.find((s) => s.round === season.round && (s.a === userTeam || s.b === userTeam))
    : playableNow(season.playoffs).find((s) => s.a === userTeam || s.b === userTeam)
  const opp = myNext ? (myNext.a === userTeam ? myNext.b : myNext.a) : null
  const all = [...season.regular, ...season.playoffs]
  const recent = all.filter((s) => s.winner && (s.a === userTeam || s.b === userTeam)).slice(-5).reverse()
  const stageLabel = season.stage === 'regular' ? `정규시즌 ${Math.min(season.round, 18)}/18 라운드` : season.stage === 'playoffs' ? '플레이오프' : '시즌 종료'

  const total = 18, prog = season.stage === 'regular' ? Math.min(season.round - 1, total) / total : 1
  const play = () => { audio.sfx('lock'); startNext() }
  const hot = (c: string) => ({ ['--hero-a' as string]: team.color + '55', ['--hero-b' as string]: c + '55' })

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      {season.stage === 'done' ? (
        <section className="lol-hero">
          <div className="lol-trophy">🏆</div>
          <p className="meta mt-2">2027 시즌 우승</p>
          <p className="mt-1 text-4xl font-black text-[#f0e6d2]">{TEAM_BY_ID[season.champion!].name}</p>
          {season.champion === userTeam && <p className="mt-1 text-[#0ac8b9]">축하합니다! 우승했습니다</p>}
          <button className="lol-btn lol-play mt-5" onClick={resetAll}>새 시즌 시작</button>
        </section>
      ) : myNext && opp ? (
        <section className="lol-hero" style={hot(TEAM_BY_ID[opp].color)}>
          <p className="meta">{stageLabel} · {myNext.label} · Bo{myNext.bestOf} 피어리스</p>
          <div className="sides">
            <div className="side"><div className="logo-glow"><TeamLogo id={userTeam} size={120} /></div><b>{team.name}</b></div>
            <div className="vs">VS</div>
            <div className="side"><div className="logo-glow"><TeamLogo id={opp} size={120} /></div><b>{TEAM_BY_ID[opp].name}</b></div>
          </div>
          <button className="lol-btn ready lol-play" onClick={play}>경기 시작</button>
          <p className="meta mt-3">밴픽 단계부터 시작합니다</p>
        </section>
      ) : (
        <section className="lol-hero">
          <p className="meta">{stageLabel}</p>
          <p className="my-5 text-xl text-[#f0e6d2]">{season.stage === 'regular' ? '이번 라운드는 휴식입니다.' : '이번 플레이오프 경기에는 참가하지 않습니다.'}</p>
          <button className="lol-btn lol-play" onClick={simulateRest}>{season.stage === 'regular' ? '라운드 진행' : '플레이오프 진행'}</button>
          {season.stage === 'playoffs' && <p className="meta mt-3">남은 경기는 자동으로 진행됩니다</p>}
        </section>
      )}

      <div>
        <div className="mb-1 flex justify-between text-xs tracking-widest text-[#a09b8c]"><span>{stageLabel}</span><span>현재 {rank}위</span></div>
        <div className="lol-progress"><i style={{ width: `${Math.round(prog * 100)}%` }} /></div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="최근 결과">
          {recent.length === 0 && <p className="text-sm text-[#a09b8c]">아직 경기가 없습니다.</p>}
          <ul>
            {recent.map((s) => {
              const [a, b] = seriesScore(s)
              const won = s.winner === userTeam
              return (
                <li key={s.id} className="lol-row text-sm">
                  <span className="flex items-center gap-2"><TeamBadge id={s.a === userTeam ? s.b! : s.a!} size={22} />{s.label}</span>
                  <span className="flex items-center gap-2"><span className="text-[#a09b8c]">{s.a === userTeam ? `${a}:${b}` : `${b}:${a}`}</span><span className={`result-chip ${won ? 'win' : 'loss'}`}>{won ? '승' : '패'}</span></span>
                </li>
              )
            })}
          </ul>
        </Card>
        <Card title="순위"><MiniStandings highlight={userTeam} /></Card>
        <Card title="선발 로스터">
          <ul>
            {team.roster.map((id) => PLAYER_BY_ID[id]).map((p) => (
              <li key={p.id} className="lol-row text-sm">
                <span className="flex items-center gap-2"><PlayerAvatar playerId={p.id} size={30} /><span className="w-9 text-xs text-[#a09b8c]">{p.role}</span><b className="text-[#f0e6d2]">{p.ign}</b></span>
                <span className="font-bold text-[#0ac8b9]">{p.overall}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 text-right"><Btn kind="ghost" onClick={() => { if (confirm('팀 선택 화면으로 돌아갑니다.')) go('title') }}>팀 변경</Btn></div>
        </Card>
      </div>
    </div>
  )
}
