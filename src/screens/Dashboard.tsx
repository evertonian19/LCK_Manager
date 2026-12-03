import { PLAYER_BY_ID, TEAM_BY_ID } from '../data'
import { AppShell, useContinue } from '../components/AppShell'
import { PlayerAvatar, TeamBadge, TeamLogo } from '../components/Portraits'
import { Btn, Card } from '../components/ui'
import { buildInbox } from '../engine/inbox'
import { seriesScore, standings } from '../engine/league'
import { TEAMS } from '../data'
import { CoachCard } from '../components/CoachCard'
import { CondMeter } from '../components/Condition'
import { coachOf } from '../engine/coach'
import { condOf } from '../engine/condition'
import { effectiveOverall, potentialOf, stars } from '../engine/development'
import { clubPlayers, useGame } from '../store/gameStore'
import { MiniStandings } from './Standings'

export function Dashboard() {
  const { season, userTeam, go, inboxRead, devLog, year, growth, condition, rookies } = useGame()
  const cont = useContinue()
  if (!season || !userTeam || !cont) return null
  const { act, run } = cont
  const team = TEAM_BY_ID[userTeam]
  const coach = coachOf(userTeam)
  const prospects = clubPlayers(userTeam, rookies).filter((p) => p.squad === 'academy').sort((a, b) => potentialOf(b, year) - potentialOf(a, year)).slice(0, 3)
  const lastDev = devLog[devLog.length - 1]
  const rank = standings(season.regular, TEAMS.map((t) => t.id)).findIndex((r) => r.teamId === userTeam) + 1
  const mine = [...season.regular, ...season.playoffs].filter((s) => s.a === userTeam || s.b === userTeam)
  const upcoming = mine.filter((s) => !s.winner && s.a && s.b).slice(0, 4)
  const msgs = buildInbox(season, userTeam, devLog, year).slice(0, 4)
  const stageLabel = season.stage === 'regular' ? `정규시즌 ${Math.min(season.round, 18)}/18 라운드` : season.stage === 'playoffs' ? '플레이오프' : '시즌 종료'
  const prog = season.stage === 'regular' ? Math.min(season.round - 1, 18) / 18 : 1
  const hot = { ['--hero-a' as string]: team.color + '55', ['--hero-b' as string]: (act.opponent ? TEAM_BY_ID[act.opponent].color : '#be1e37') + '55' }

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-5 p-6">
        {act.kind === 'newSeason' ? (
          <section className="lol-hero">
            <div className="lol-trophy">🏆</div>
            <p className="meta mt-2">시즌 우승</p>
            <p className="mt-1 text-4xl font-black text-[#f0e6d2]">{TEAM_BY_ID[season.champion!].name}</p>
            {season.champion === userTeam && <p className="mt-1 text-[#0ac8b9]">축하합니다! 우승했습니다</p>}
            <button className="lol-btn lol-play mt-5" onClick={run}>새 시즌 시작</button>
          </section>
        ) : act.kind === 'match' && act.opponent ? (
          <section className="lol-hero" style={hot}>
            <p className="meta">{stageLabel} · {act.sub}</p>
            <div className="sides">
              <div className="side"><div className="logo-glow"><TeamLogo id={userTeam} size={120} /></div><b>{team.name}</b></div>
              <div className="vs">VS</div>
              <div className="side"><div className="logo-glow"><TeamLogo id={act.opponent} size={120} /></div><b>{TEAM_BY_ID[act.opponent].name}</b></div>
            </div>
            <button className="lol-btn ready lol-play" onClick={run}>경기 시작</button>
            <div className="mt-3 flex justify-center gap-2"><Btn kind="ghost" onClick={() => go('opposition')}>상대 분석 보기</Btn></div>
          </section>
        ) : (
          <section className="lol-hero">
            <p className="meta">{stageLabel}</p>
            <p className="my-5 text-xl text-[#f0e6d2]">{act.sub}</p>
            <button className="lol-btn lol-play" onClick={run}>{act.label}</button>
          </section>
        )}

        <div>
          <div className="mb-1 flex justify-between text-xs tracking-widest text-[#a09b8c]"><span>{stageLabel}</span><span>현재 {rank}위</span></div>
          <div className="lol-progress"><i style={{ width: `${Math.round(prog * 100)}%` }} /></div>
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          <Card title="받은편지함">
            <ul>
              {msgs.map((m) => (
                <li key={m.id} className="lol-row cursor-pointer text-sm" onClick={() => go('inbox')}>
                  <span className="flex min-w-0 items-center gap-2">{!inboxRead.includes(m.id) && <i className="h-2 w-2 shrink-0 rounded-full bg-[#c1444a]" />}<span className="truncate">{m.title}</span></span>
                </li>
              ))}
            </ul>
            <div className="mt-2 text-right"><Btn kind="ghost" onClick={() => go('inbox')}>전체 보기</Btn></div>
          </Card>
          <Card title="다가오는 경기">
            {upcoming.length === 0 && <p className="text-sm text-[#a09b8c]">예정된 경기가 없습니다.</p>}
            <ul>
              {upcoming.map((s) => {
                const opp = s.a === userTeam ? s.b! : s.a!
                return <li key={s.id} className="lol-row text-sm"><span className="flex items-center gap-2"><TeamBadge id={opp} size={22} />{TEAM_BY_ID[opp].name}</span><span className="text-[#a09b8c]">{s.label}</span></li>
              })}
            </ul>
            <div className="mt-2 text-right"><Btn kind="ghost" onClick={() => go('fixtures')}>전체 일정</Btn></div>
          </Card>
          <Card title="선발 로스터">
            <ul>
              {team.roster.map((id) => PLAYER_BY_ID[id]).map((p) => (
                <li key={p.id} className="lol-row cursor-pointer text-sm" onClick={() => go('squad')}>
                  <span className="flex items-center gap-2"><PlayerAvatar playerId={p.id} size={30} /><span className="w-9 text-xs text-[#a09b8c]">{p.role}</span><b className="text-[#f0e6d2]">{p.ign}</b></span>
                  <span className="flex items-center gap-3"><CondMeter cond={condOf(condition, p.id)} /><span className="w-7 text-right font-bold text-[#0ac8b9]">{effectiveOverall(p, growth)}</span></span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          {coach && <Card title="감독"><CoachCard coach={coach} /></Card>}
          <Card title="육성 하이라이트">
            <ul>
              {prospects.map((p) => (
                <li key={p.id} className="lol-row cursor-pointer text-sm" onClick={() => go('academy')}>
                  <span className="flex items-center gap-2"><PlayerAvatar playerId={p.id} size={28} /><span className="w-9 text-xs text-[#a09b8c]">{p.role}</span><b className="text-[#f0e6d2]">{p.ign}</b></span>
                  <span className="flex items-center gap-3"><span className="text-[#c8aa6e]">{'★'.repeat(Math.floor(stars(potentialOf(p, year))))}</span><span className="font-bold text-[#0ac8b9]">{effectiveOverall(p, growth)}</span></span>
                </li>
              ))}
            </ul>
            {lastDev && <p className="mt-2 text-xs text-[#a09b8c]">최근 훈련: {lastDev.lines.slice(0, 3).join(' · ')}</p>}
            <div className="mt-2 text-right"><Btn kind="ghost" onClick={() => go('academy')}>육성 관리</Btn></div>
          </Card>
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="순위"><MiniStandings highlight={userTeam} /></Card>
          <Card title="최근 결과">
            {mine.filter((s) => s.winner).length === 0 && <p className="text-sm text-[#a09b8c]">아직 경기가 없습니다.</p>}
            <ul>
              {mine.filter((s) => s.winner).slice(-5).reverse().map((s) => {
                const [a, b] = seriesScore(s), won = s.winner === userTeam
                return (
                  <li key={s.id} className="lol-row text-sm">
                    <span className="flex items-center gap-2"><TeamBadge id={s.a === userTeam ? s.b! : s.a!} size={22} />{s.label}</span>
                    <span className="flex items-center gap-2"><span className="text-[#a09b8c]">{s.a === userTeam ? `${a}:${b}` : `${b}:${a}`}</span><span className={`result-chip ${won ? 'win' : 'loss'}`}>{won ? '승' : '패'}</span></span>
                  </li>
                )
              })}
            </ul>
          </Card>
        </div>
      </div>
    </AppShell>
  )
}
