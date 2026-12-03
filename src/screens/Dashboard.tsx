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
  const table = standings(season.regular, TEAMS.map((t) => t.id))
  const rank = table.findIndex((r) => r.teamId === userTeam) + 1
  const rec = table[rank - 1]
  const mine = [...season.regular, ...season.playoffs].filter((s) => s.a === userTeam || s.b === userTeam)
  const upcoming = mine.filter((s) => !s.winner && s.a && s.b).slice(0, 4)
  const msgs = buildInbox(season, userTeam, devLog, year).slice(0, 4)
  const stageLabel = season.stage === 'regular' ? `정규시즌 ${Math.min(season.round, 18)}/18 라운드` : season.stage === 'playoffs' ? '플레이오프' : '시즌 종료'
  const prog = season.stage === 'regular' ? Math.min(season.round - 1, 18) / 18 : 1
  const hot = { ['--hero-a' as string]: team.color + '55', ['--hero-b' as string]: (act.opponent ? TEAM_BY_ID[act.opponent].color : '#be1e37') + '55' }

  const unread = msgs.filter((m) => !inboxRead.includes(m.id)).length
  const recent = mine.filter((s) => s.winner).slice(-5).reverse()
  const form = recent.map((s) => s.winner === userTeam)

  return (
    <AppShell>
      <div className="home mx-auto max-w-6xl p-6">
        <div className="home-stats">
          <div><small>순위</small><b>{rank}<em>위</em></b></div>
          <div><small>전적</small><b>{rec?.w ?? 0}<em>승</em> {rec?.l ?? 0}<em>패</em></b></div>
          <div><small>세트 득실</small><b>{(rec?.diff ?? 0) > 0 ? '+' : ''}{rec?.diff ?? 0}</b></div>
          <div className="grow"><small>{stageLabel}</small><div className="lol-progress mt-2"><i style={{ width: `${Math.round(prog * 100)}%` }} /></div></div>
          <div><small>최근 폼</small><span className="home-form">{form.length ? form.map((w, i) => <i key={i} className={w ? 'w' : 'l'}>{w ? '승' : '패'}</i>) : <em>-</em>}</span></div>
        </div>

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
            <p className="meta">다음 경기 · {act.sub}</p>
            <div className="sides">
              <div className="side"><div className="logo-glow"><TeamLogo id={userTeam} size={104} /></div><b>{team.name}</b></div>
              <div className="vs">VS</div>
              <div className="side"><div className="logo-glow"><TeamLogo id={act.opponent} size={104} /></div><b>{TEAM_BY_ID[act.opponent].name}</b></div>
            </div>
            <div className="home-cta">
              <button className="lol-btn ready lol-play" onClick={run}>경기 시작</button>
              <Btn kind="ghost" onClick={() => go('opposition')}>상대 분석</Btn>
            </div>
          </section>
        ) : (
          <section className="lol-hero">
            <p className="meta">{stageLabel}</p>
            <p className="my-5 text-xl text-[#f0e6d2]">{act.sub}</p>
            <button className="lol-btn lol-play" onClick={run}>{act.label}</button>
          </section>
        )}

        <div className="home-cols">
          <div className="home-col">
            <Card title="선발 로스터">
              <ul>
                {team.roster.map((id) => PLAYER_BY_ID[id]).map((p) => (
                  <li key={p.id} className="lol-row cursor-pointer" onClick={() => go('squad')}>
                    <span className="flex items-center gap-3"><PlayerAvatar playerId={p.id} size={34} /><span className="home-role">{p.role}</span><b>{p.ign}</b></span>
                    <span className="flex items-center gap-4"><CondMeter cond={condOf(condition, p.id)} /><span className="home-ovr">{effectiveOverall(p, growth)}</span></span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title="순위"><MiniStandings highlight={userTeam} /></Card>
          </div>
          <div className="home-col">
            <Card title={`받은편지함${unread ? ` · 새 소식 ${unread}` : ''}`}>
              <ul>
                {msgs.map((m) => (
                  <li key={m.id} className="lol-row cursor-pointer" onClick={() => go('inbox')}>
                    <span className="flex min-w-0 items-center gap-2">{!inboxRead.includes(m.id) && <i className="h-2 w-2 shrink-0 rounded-full bg-[#ff6b73]" />}<span className="truncate">{m.title}</span></span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 text-right"><Btn kind="ghost" onClick={() => go('inbox')}>전체 보기</Btn></div>
            </Card>
            <Card title="다가오는 경기">
              {upcoming.length === 0 && <p className="home-muted">예정된 경기가 없습니다.</p>}
              <ul>
                {upcoming.map((s) => {
                  const opp = s.a === userTeam ? s.b! : s.a!
                  return <li key={s.id} className="lol-row"><span className="flex items-center gap-3"><TeamBadge id={opp} size={26} />{TEAM_BY_ID[opp].name}</span><span className="home-muted">{s.label}</span></li>
                })}
              </ul>
              <div className="mt-2 text-right"><Btn kind="ghost" onClick={() => go('fixtures')}>전체 일정</Btn></div>
            </Card>
            <Card title="최근 결과">
              {recent.length === 0 && <p className="home-muted">아직 경기가 없습니다.</p>}
              <ul>
                {recent.map((s) => {
                  const [a, b] = seriesScore(s), won = s.winner === userTeam
                  return (
                    <li key={s.id} className="lol-row">
                      <span className="flex items-center gap-3"><TeamBadge id={s.a === userTeam ? s.b! : s.a!} size={26} />{s.label}</span>
                      <span className="flex items-center gap-3"><span className="home-muted">{s.a === userTeam ? `${a}:${b}` : `${b}:${a}`}</span><span className={`result-chip ${won ? 'win' : 'loss'}`}>{won ? '✓ 승' : '✕ 패'}</span></span>
                    </li>
                  )
                })}
              </ul>
            </Card>
            {coach && <Card title="감독"><CoachCard coach={coach} /></Card>}
            <Card title="육성 하이라이트">
              <ul>
                {prospects.map((p) => (
                  <li key={p.id} className="lol-row cursor-pointer" onClick={() => go('academy')}>
                    <span className="flex items-center gap-3"><PlayerAvatar playerId={p.id} size={30} /><span className="home-role">{p.role}</span><b>{p.ign}</b></span>
                    <span className="flex items-center gap-3"><span className="text-[#e0bf7a]">{'★'.repeat(Math.floor(stars(potentialOf(p, year))))}</span><span className="home-ovr">{effectiveOverall(p, growth)}</span></span>
                  </li>
                ))}
              </ul>
              {lastDev && <p className="home-muted mt-2">최근 훈련: {lastDev.lines.slice(0, 3).join(' · ')}</p>}
              <div className="mt-2 text-right"><Btn kind="ghost" onClick={() => go('academy')}>육성 관리</Btn></div>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  )
}
