import { allSeries } from '../engine/calendar'
import { TEAM_BY_ID } from '../data'
import { ChampIcon, TeamBadge } from '../components/Portraits'
import { Btn, Card, fmtDur, k } from '../components/ui'
import { COMP_LABEL } from '../engine/compAnalysis'
import { PlayerAvatar } from '../components/Portraits'
import { applyGame, condOf } from '../engine/condition'
import { MOOD_COLOR, commentOf, matchRating, moodOf, personalityOf } from '../engine/psyche'
import { PLAYER_BY_ID } from '../data'
import { KillMap } from '../components/KillMap'
import { RARE_LABEL } from '../engine/rareCases'
import { useGame } from '../store/gameStore'
import '../styles/postmatch.css'

export function PostMatch() {
  const { result: r, live, userTeam, finishGame, condition } = useGame()
  if (!r || !live) return null
  const f = r.frames[r.frames.length - 1]
  const winTeam = r.winner === 'blue' ? r.blueTeamId : r.redTeamId
  const games = [...live.games.map((g) => g.winner), winTeam]
  const wins = (id: string) => games.filter((w) => w === id).length
  const series = useGame.getState().season
  const s = (series ? allSeries(series.cal) : []).find((x) => x.id === live.seriesId)
  const need = s ? Math.ceil(s.bestOf / 2) : 2
  const over = wins(live.blue) >= need || wins(live.red) >= need
  const maxDmg = Math.max(...r.parts.map((p) => p.dmgDealt))
  const mvp = r.parts[r.mvp]
  const rating = (i: number) => matchRating(r.parts[i], r.parts, r.mvp)
  const mySide = userTeam === r.blueTeamId ? 'blue' : userTeam === r.redTeamId ? 'red' : null
  const after = applyGame(condition, r.parts, r.winner, r.duration / 60)
  // highlights: first blood, triple kills or better, the first three shutdowns and every rare scene, in time order
  let shutdowns = 0, teleports = 0, flashes = 0
  const moments = r.events.filter((e) => {
    if (!e.rare) return false
    if (e.rare === 'shutdown') return ++shutdowns <= 3
    if (e.rare === 'tp') return ++teleports <= 2
    if (e.rare === 'flash') return ++flashes <= 2
    return true
  }).sort((a, b) => a.t - b.t)
  const tagsOf = (idx: number) => r.events.filter((e) => e.rare && e.rare !== 'firstblood' && e.rare !== 'shutdown' && e.killer === idx).map((e) => RARE_LABEL[e.rare!])
  const rc = (v: number) => (v >= 8 ? '#3ee0d1' : v >= 7 ? '#7bd88f' : v >= 6 ? '#e0bf7a' : '#ff8a91')

  const rows = (side: 'blue' | 'red') => r.parts.filter((p) => p.side === side).map((p) => (
    <tr key={p.idx} className={`border-t border-zinc-800 ${p.idx === r.mvp ? 'bg-amber-900/20' : ''}`}>
      <td className="py-1.5"><ChampIcon id={p.champId} size={30} /></td>
      <td className="font-semibold">{p.ign}{p.idx === r.mvp && <span className="ml-1 rounded bg-amber-500 px-1 text-[10px] text-black">MVP</span>}</td>
      <td className="text-center">{p.kills}/{p.deaths}/{p.assists}</td>
      <td className="text-center text-zinc-400">{((p.kills + p.assists) / Math.max(1, p.deaths)).toFixed(1)}</td>
      <td className="text-center">{p.cs}</td><td className="text-center text-amber-300">{k(p.gold)}</td>
      <td className="w-40"><div className="flex items-center gap-1"><div className="h-2 flex-1 rounded bg-zinc-800"><div className="h-2 rounded bg-rose-500" style={{ width: `${(p.dmgDealt / maxDmg) * 100}%` }} /></div><span className="w-10 text-right text-xs">{k(p.dmgDealt)}</span></div></td>
      <td className="text-center text-xs text-zinc-400">{Math.round(p.dmgShare * 100)}%</td>
      <td className="text-center text-xs text-zinc-400">{k(p.dmgTaken)}</td><td className="text-center text-xs">{Math.round(p.killParticipation * 100)}%</td><td className="text-center text-xs">{p.vision}</td>
      <td className="text-center font-bold" style={{ color: rc(rating(p.idx)) }}>{rating(p.idx).toFixed(1)}</td>
    </tr>
  ))
  const head = <thead className="text-xs text-zinc-500"><tr><th /><th className="text-left">선수</th><th>K/D/A</th><th>KDA</th><th>CS</th><th>골드</th><th className="text-left">딜량</th><th>딜비중</th><th>받은피해</th><th>킬관여</th><th>시야</th><th>평점</th></tr></thead>

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <Card className="text-center">
        <p className="text-sm text-zinc-400">{live.games.length + 1}세트 결과 · {fmtDur(r.duration)} · 패치 {r.patchId}</p>
        <p className={`mt-1 text-3xl font-black ${winTeam === userTeam ? 'text-emerald-400' : 'text-red-400'}`}>{TEAM_BY_ID[winTeam].name} 승리</p>
        <p className="mt-1 text-zinc-400">시리즈 {TEAM_BY_ID[live.blue].short} {wins(live.blue)} : {wins(live.red)} {TEAM_BY_ID[live.red].short}</p>
        <p className="mt-1 text-sm text-amber-300">MVP: {mvp.ign}</p>
      </Card>
      <Card>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center text-sm">
          <div className="flex items-center justify-end gap-2"><b className="text-sky-300">{TEAM_BY_ID[r.blueTeamId].name}</b><TeamBadge id={r.blueTeamId} /></div><span className="text-zinc-500">vs</span>
          <div className="flex items-center gap-2"><TeamBadge id={r.redTeamId} /><b className="text-red-300">{TEAM_BY_ID[r.redTeamId].name}</b></div>
          <b>{f.teamKills[0]}</b><span className="text-zinc-500">킬</span><b>{f.teamKills[1]}</b>
          <b>{k(f.teamGold[0])}</b><span className="text-zinc-500">골드</span><b>{k(f.teamGold[1])}</b>
          <b>{f.towers[0]}</b><span className="text-zinc-500">타워</span><b>{f.towers[1]}</b>
          <b>{f.dragons[0]} {r.dragonTypes.length ? '' : ''}</b><span className="text-zinc-500">드래곤</span><b>{f.dragons[1]}</b>
          <b>{f.barons[0]}</b><span className="text-zinc-500">바론</span><b>{f.barons[1]}</b>
          <b>{COMP_LABEL[r.comp.blue.type]}</b><span className="text-zinc-500">조합</span><b>{COMP_LABEL[r.comp.red.type]}</b>
        </div>
      </Card>
      {moments.length > 0 && (
        <Card title="하이라이트 · 희귀 장면">
          <ul className="space-y-1 text-sm">
            {moments.map((e, i) => (
              <li key={i} className="flex gap-3"><span className="w-12 shrink-0 text-right text-zinc-500">{fmtDur(e.t)}</span>
                <span className={e.side === 'blue' ? 'text-sky-300' : 'text-red-300'}>{e.rare === 'firstblood' ? `🩸 퍼스트 블러드 - ${e.text}` : e.text}</span></li>
            ))}
          </ul>
        </Card>
      )}
      {mySide && (
        <Card title="우리 선수 평점 · 심리 상태">
          <div className="grid gap-3 sm:grid-cols-5">
            {r.parts.filter((p) => p.side === mySide).map((p) => {
              const v = rating(p.idx), pl = PLAYER_BY_ID[p.playerId]
              const before = condOf(condition, p.playerId), now = condOf(after, p.playerId)
              const mood = moodOf(now, v), pers = pl ? personalityOf(pl) : null, dm = now.morale - before.morale
              return (
                <div key={p.playerId} className="rate-card">
                  <div className="flex items-center gap-2"><PlayerAvatar playerId={p.playerId} size={40} /><div><b>{p.ign}</b><small>{p.role} · {p.kills}/{p.deaths}/{p.assists}</small></div></div>
                  <div className="rate-num" style={{ color: rc(v) }}>{v.toFixed(1)}{p.idx === r.mvp && <i>MVP</i>}</div>
                  <span className="rate-mood" style={{ color: MOOD_COLOR[mood], borderColor: MOOD_COLOR[mood] }}>{mood}</span>
                  <small className={dm >= 0 ? 'up' : 'down'}>사기 {dm >= 0 ? '▲' : '▼'} {Math.abs(dm).toFixed(1)}{pers ? ` · ${pers.label}` : ''}</small>
                  <p>{commentOf(p, v)}</p>
                  {tagsOf(p.idx).length > 0 && <small title={tagsOf(p.idx).map((t) => t.name).join(', ')}>{tagsOf(p.idx).map((t) => t.icon).join(' ')}</small>}
                </div>
              )
            })}
          </div>
        </Card>
      )}
      <Card title={`${TEAM_BY_ID[r.blueTeamId].name} (블루)`}><table className="w-full text-sm">{head}<tbody>{rows('blue')}</tbody></table></Card>
      <Card title={`${TEAM_BY_ID[r.redTeamId].name} (레드)`}><table className="w-full text-sm">{head}<tbody>{rows('red')}</tbody></table></Card>
      <Card title="킬 히트맵"><KillMap result={r} /></Card>
      <div className="text-center"><Btn onClick={finishGame}>{over ? '시리즈 종료 → 라커룸' : '라커룸으로 →'}</Btn></div>
    </div>
  )
}
