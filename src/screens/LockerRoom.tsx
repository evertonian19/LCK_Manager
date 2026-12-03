import { useMemo, useState } from 'react'
import { TEAM_BY_ID } from '../data'
import { coachOf } from '../engine/coach'
import { condOf } from '../engine/condition'
import { Rng } from '../engine/rng'
import { PICKS, TONES, holdTalk, type PickKind, type Tone, type TalkOutcome } from '../engine/teamTalk'
import { CondMeter } from '../components/Condition'
import { ChampIcon, PlayerAvatar, TeamBadge } from '../components/Portraits'
import { fmtDur } from '../components/ui'
import { useGame } from '../store/gameStore'
import '../styles/draft.css'
import '../styles/locker.css'

/** Between sets of a series: the manager talks to the team. Condition/morale carry into the next game. */
export function LockerRoom() {
  const { live, season, userTeam, condition, holdTalk: apply, leaveLocker } = useGame()
  const [tone, setTone] = useState<Tone | null>(null)
  const [target, setTarget] = useState<string | null>(null)
  const [kind, setKind] = useState<PickKind | null>(null)
  const [outcome, setOutcome] = useState<TalkOutcome | null>(null)

  const g = live?.games[live.games.length - 1]
  const series = useMemo(() => [...(season?.regular ?? []), ...(season?.playoffs ?? [])].find((s) => s.id === live?.seriesId), [season, live?.seriesId])
  if (!live || !g || !userTeam || !series) return null

  const mySide = g.blueTeam === userTeam ? 'blue' : 'red'
  const opp = g.blueTeam === userTeam ? g.redTeam : g.blueTeam
  const parts = g.parts.filter((p) => p.side === mySide)
  const won = g.winner === userTeam
  const mine = live.games.filter((x) => x.winner === userTeam).length, theirs = live.games.length - mine
  const need = Math.ceil(series.bestOf / 2)
  const reactionOf = (id: string) => outcome?.reactions.find((r) => r.playerId === id)

  const talk = () => {
    const input = { parts, won, score: [mine, theirs] as [number, number], bestOf: series.bestOf, coach: coachOf(userTeam), cond: condition }
    const o = holdTalk(input, tone, target && kind ? { playerId: target, kind } : null, new Rng(live.gameSeed + 7))
    apply(o)
    setOutcome(o)
  }
  const nothingChosen = !tone && !(target && kind)

  return (
    <div className="lol lr-wrap">
      <div className="lr-head lol-frame">
        <div className="lr-side"><TeamBadge id={userTeam} size={44} /><b>{TEAM_BY_ID[userTeam].name}</b></div>
        <div className="lr-center">
          <div className="lol-title">라커룸</div>
          <div className="lr-score"><span className={mine > theirs ? 'lead' : ''}>{mine}</span><i>:</i><span className={theirs > mine ? 'lead' : ''}>{theirs}</span></div>
          <div className="lr-sub">
            {live.games.length}세트 {won ? <em className="win">승리</em> : <em className="loss">패배</em>} · {fmtDur(g.duration)} · Bo{series.bestOf}
            {theirs === need - 1 && mine < need - 1 ? <strong className="warn"> · 매치 포인트 위기</strong> : mine === need - 1 && theirs < need - 1 ? <strong className="good"> · 매치 포인트</strong> : null}
          </div>
        </div>
        <div className="lr-side"><b>{TEAM_BY_ID[opp].name}</b><TeamBadge id={opp} size={44} /></div>
      </div>

      <div className="lr-grid">
        {parts.map((p) => {
          const r = reactionOf(p.playerId)
          const sel = target === p.playerId
          return (
            <div key={p.playerId} className={`lr-card ${sel ? 'sel' : ''} ${outcome ? 'done' : ''}`} onClick={() => !outcome && setTarget(sel ? null : p.playerId)}>
              <div className="lr-role">{p.role}</div>
              <PlayerAvatar playerId={p.playerId} size={64} />
              <b className="lr-ign">{p.ign}</b>
              <div className="lr-champ"><ChampIcon id={p.champId} size={26} /><span>{p.kills}/{p.deaths}/{p.assists}</span></div>
              <div className="lr-stat">CS {p.cs} · 평점 {p.score.toFixed(1)}</div>
              <CondMeter cond={condOf(condition, p.playerId)} showMorale />
              {outcome && r && (
                <div className={`lr-bubble ${r.mood}`}>
                  <span className="lr-delta">{r.dMorale >= 0 ? '▲' : '▼'} 사기 {r.dMorale > 0 ? '+' : ''}{r.dMorale.toFixed(1)}</span>
                  “{r.text}”
                </div>
              )}
              {outcome?.focus[p.playerId] && <div className="lr-focus">{outcome.focus[p.playerId] === 'lane' ? '라인전 집중' : '오브젝트 우선'}</div>}
            </div>
          )
        })}
      </div>

      {!outcome ? (
        <div className="lr-panel lol-frame">
          <div className="lr-step">
            <h3>① 팀 전체에게 한마디</h3>
            <div className="lr-opts">
              {TONES.map((t) => (
                <button key={t.id} className={`lr-opt ${tone === t.id ? 'on' : ''}`} onClick={() => setTone(tone === t.id ? null : t.id)}>
                  <b>{t.label}</b><span>{t.desc}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="lr-step">
            <h3>② 선수 개별 지시 <small>{target ? `— ${parts.find((p) => p.playerId === target)?.ign}` : '(위 카드에서 선수 선택, 선택 사항)'}</small></h3>
            <div className="lr-opts">
              {PICKS.map((k) => (
                <button key={k.id} disabled={!target} className={`lr-opt ${kind === k.id && target ? 'on' : ''}`} onClick={() => setKind(kind === k.id ? null : k.id)}>
                  <b>{k.label}</b><span>{k.desc}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="lr-actions">
            <button className="lol-sbtn" onClick={() => { apply(holdTalk({ parts, won, score: [mine, theirs], bestOf: series.bestOf, coach: coachOf(userTeam), cond: condition }, null, null, new Rng(live.gameSeed + 7))); leaveLocker() }}>대화 없이 진행</button>
            <button className="lol-btn" disabled={nothingChosen} onClick={talk}>대화하기</button>
          </div>
        </div>
      ) : (
        <div className="lr-panel lol-frame lr-result">
          <p>{outcome.summary}</p>
          <button className="lol-btn" onClick={leaveLocker}>다음 세트 픽창으로 →</button>
        </div>
      )}
    </div>
  )
}
