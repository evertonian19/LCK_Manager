import { allSeries } from '../engine/calendar'
import { useMemo, useState } from 'react'
import { TEAM_BY_ID } from '../data'
import { coachOf } from '../engine/coach'
import { condOf } from '../engine/condition'
import { MOOD_COLOR, matchRating, moodOf, personalityOf } from '../engine/psyche'
import { PLAYER_BY_ID } from '../data'
import { Rng } from '../engine/rng'
import { PICKS, REACTION_LABEL, TONES, holdTalk, type PickKind, type Tone, type TalkOutcome } from '../engine/teamTalk'
import { CondMeter } from '../components/Condition'
import { ChampIcon, PlayerAvatar, TeamBadge } from '../components/Portraits'
import { fmtDur } from '../components/ui'
import { useGame } from '../store/gameStore'
import '../styles/draft.css'
import '../styles/locker.css'

/** Between sets of a series: the manager talks to the team. Condition/morale carry into the next game. */
export function LockerRoom() {
  const { live, wrap, season, userTeam, condition, holdTalk: apply, leaveLocker } = useGame()
  const [before] = useState(condition) // morale before the talk, to show the mood change
  const [tone, setTone] = useState<Tone | null>(null)
  const [target, setTarget] = useState<string | null>(null)
  const [kind, setKind] = useState<PickKind | null>(null)
  const [outcome, setOutcome] = useState<TalkOutcome | null>(null)

  const g = live ? live.games[live.games.length - 1] : wrap?.game
  const series = useMemo(() => (season ? allSeries(season.cal) : []).find((s) => s.id === live?.seriesId), [season, live?.seriesId])
  if (!g || !userTeam || (!live && !wrap)) return null
  const bestOf = live ? series?.bestOf ?? 3 : wrap!.bestOf
  const seed = (live ? live.gameSeed : wrap!.seed) + 7

  const mySide = g.blueTeam === userTeam ? 'blue' : 'red'
  const opp = g.blueTeam === userTeam ? g.redTeam : g.blueTeam
  const parts = g.parts.filter((p) => p.side === mySide)
  const won = g.winner === userTeam
  const mine = live ? live.games.filter((x) => x.winner === userTeam).length : wrap!.mine, theirs = live ? live.games.length - mine : wrap!.theirs
  const need = Math.ceil(bestOf / 2)
  const finished = !live
  const reactionOf = (id: string) => outcome?.reactions.find((r) => r.playerId === id)

  const talk = () => {
    const input = { parts, won, score: [mine, theirs] as [number, number], bestOf: bestOf, coach: coachOf(userTeam), cond: before }
    const o = holdTalk(input, tone, target && kind ? { playerId: target, kind } : null, new Rng(seed))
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
            {mine + theirs}세트 {won ? <em className="win">승리</em> : <em className="loss">패배</em>} · {fmtDur(g.duration)} · Bo{bestOf}
            {finished ? <strong className={won ? 'good' : 'warn'}> · {won ? '시리즈 승리' : '시리즈 패배'}</strong> : theirs === need - 1 && mine < need - 1 ? <strong className="warn"> · 매치 포인트 위기</strong> : mine === need - 1 && theirs < need - 1 ? <strong className="good"> · 매치 포인트</strong> : null}
          </div>
        </div>
        <div className="lr-side"><b>{TEAM_BY_ID[opp].name}</b><TeamBadge id={opp} size={44} /></div>
      </div>

      <div className="lr-grid">
        {parts.map((p) => {
          const r = reactionOf(p.playerId)
          const sel = target === p.playerId
          const pl = PLAYER_BY_ID[p.playerId], pers = pl ? personalityOf(pl) : null
          const rating = matchRating(p, g.parts, g.mvp)
          const from = moodOf(condOf(before, p.playerId), rating)
          const to = r ? moodOf(condOf(condition, p.playerId), rating) : null
          return (
            <div key={p.playerId} className={`lr-card ${sel ? 'sel' : ''} ${outcome ? 'done' : ''}`} onClick={() => !outcome && setTarget(sel ? null : p.playerId)}>
              <div className="lr-role">{p.role}</div>
              <PlayerAvatar playerId={p.playerId} size={64} />
              <b className="lr-ign">{p.ign}</b>
              <div className="lr-champ"><ChampIcon id={p.champId} size={26} /><span>{p.kills}/{p.deaths}/{p.assists}</span></div>
              <div className="lr-stat">CS {p.cs} · 평점 <b>{rating.toFixed(1)}</b>{pers ? ` · ${pers.label}` : ''}</div>
              <div className="lr-mood">
                <span style={{ color: MOOD_COLOR[from], borderColor: MOOD_COLOR[from] }}>{from}</span>
                {to && to !== from && <><i>→</i><span style={{ color: MOOD_COLOR[to], borderColor: MOOD_COLOR[to] }}>{to}</span></>}
              </div>
              <CondMeter cond={condOf(condition, p.playerId)} showMorale />
              {outcome && r && (
                <div className={`lr-bubble ${r.mood}`}>
                  <span className="lr-delta">{r.kind !== 'none' && <em className={`lr-kind ${r.kind}`}>{REACTION_LABEL[r.kind]}</em>}{r.dMorale >= 0 ? '▲' : '▼'} 사기 {r.dMorale > 0 ? '+' : ''}{r.dMorale.toFixed(1)}</span>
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
            <button className="lol-sbtn" onClick={() => { apply(holdTalk({ parts, won, score: [mine, theirs], bestOf: bestOf, coach: coachOf(userTeam), cond: before }, null, null, new Rng(seed))); leaveLocker() }}>대화 없이 진행</button>
            <button className="lol-btn" disabled={nothingChosen} onClick={talk}>대화하기</button>
          </div>
        </div>
      ) : (
        <div className="lr-panel lol-frame lr-result">
          <p>{outcome.summary}</p>
          <button className="lol-btn" onClick={leaveLocker}>{finished ? '대시보드로 →' : '다음 세트 픽창으로 →'}</button>
        </div>
      )}
    </div>
  )
}
