import { useEffect, useMemo, useRef, useState } from 'react'
import { CHAMP_BY_ID, TEAM_BY_ID } from '../data'
import { ChampIcon, TeamBadge } from '../components/Portraits'
import { GoldGraph } from '../components/GoldGraph'
import { Minimap } from '../components/Minimap'
import { Btn, Card, fmtDur, k } from '../components/ui'
import { useGame } from '../store/gameStore'

const SPEEDS = [1, 2, 4, 8]

export function MatchScreen() {
  const { result, go } = useGame()
  const timeRef = useRef(0)
  const [, force] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const r = result!
  const end = r.duration

  useEffect(() => {
    let last = performance.now(), raf = 0, lastUi = 0
    const loop = (now: number) => {
      const dt = (now - last) / 1000; last = now
      if (playing && timeRef.current < end) timeRef.current = Math.min(end, timeRef.current + dt * 10 * speed) // 1x: 1 game minute = 6 real seconds
      if (now - lastUi > 200) { lastUi = now; force((x) => x + 1) }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, end])

  const t = timeRef.current
  const fi = Math.min(r.frames.length - 1, Math.floor(t / 10))
  const f = r.frames[fi]
  const feed = useMemo(() => r.events.filter((e) => e.t <= t).slice(-40).reverse(), [r, Math.floor(t)]) // eslint-disable-line react-hooks/exhaustive-deps
  const finished = t >= end
  const nm = (i: number) => r.parts[i]

  const table = (side: 'blue' | 'red') => {
    const off = side === 'blue' ? 0 : 5
    return (
      <table className="w-full text-xs">
        <tbody>
          {Array.from({ length: 5 }, (_, i) => off + i).map((i) => (
            <tr key={i} className={`border-t border-zinc-800 ${f.alive[i] ? '' : 'opacity-40'}`}>
              <td className="py-1"><ChampIcon id={nm(i).champId} size={26} /></td>
              <td className="px-1 font-semibold">{nm(i).ign}</td><td className="text-zinc-500">{f.level[i]}</td>
              <td className="px-1 text-center">{f.kills[i]}/{f.deaths[i]}/{f.assists[i]}</td>
              <td className="text-right text-zinc-400">{f.cs[i]}</td><td className="px-1 text-right text-amber-300">{k(f.gold[i])}</td>
              <td className="text-right text-rose-300">{k(f.dmg[i])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  const stat = (label: string, a: number | string, b: number | string) => (
    <div className="flex items-center gap-3 text-sm"><b className="w-14 text-right text-sky-300">{a}</b><span className="w-14 text-center text-xs text-zinc-500">{label}</span><b className="w-14 text-red-300">{b}</b></div>
  )

  return (
    <div className="mx-auto max-w-7xl space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-zinc-900 p-3">
        <div className="flex items-center gap-2"><TeamBadge id={r.blueTeamId} size={26} /><span className="font-bold text-sky-300">{TEAM_BY_ID[r.blueTeamId].name}</span></div>
        <div className="text-center"><div className="text-2xl font-black tabular-nums">{f.teamKills[0]} : {f.teamKills[1]}</div><div className="text-sm text-zinc-400">{fmtDur(t)} / {fmtDur(end)}</div></div>
        <div className="flex items-center gap-2"><span className="font-bold text-red-300">{TEAM_BY_ID[r.redTeamId].name}</span><TeamBadge id={r.redTeamId} size={26} /></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn kind="ghost" onClick={() => setPlaying((p) => !p)}>{playing ? '⏸ 일시정지' : '▶ 재생'}</Btn>
        {SPEEDS.map((s) => <Btn key={s} kind={speed === s ? 'primary' : 'ghost'} onClick={() => setSpeed(s)}>{s}x</Btn>)}
        <Btn kind="ghost" onClick={() => { timeRef.current = end }}>⏭ 스킵</Btn>
        <div className="ml-auto"><Btn disabled={!finished} onClick={() => go('post')}>{finished ? '경기 결과 보기' : '경기 진행 중...'}</Btn></div>
      </div>
      <div className="grid gap-3 lg:grid-cols-[auto_1fr]">
        <Minimap result={r} timeRef={timeRef} size={560} />
        <div className="space-y-3">
          <Card title="팀 현황">
            <div className="space-y-1">
              {stat('글로벌 골드', k(f.teamGold[0]), k(f.teamGold[1]))}
              {stat('골드 차', f.teamGold[0] >= f.teamGold[1] ? `+${k(f.teamGold[0] - f.teamGold[1])}` : '', f.teamGold[1] > f.teamGold[0] ? `+${k(f.teamGold[1] - f.teamGold[0])}` : '')}
              {stat('타워', f.towers[0], f.towers[1])}{stat('드래곤', f.dragons[0], f.dragons[1])}{stat('바론', f.barons[0], f.barons[1])}{stat('유충', f.grubs[0], f.grubs[1])}
            </div>
          </Card>
          <Card title="킬 로그" className="h-56 overflow-y-auto">
            <ul className="space-y-1 text-xs">
              {feed.map((e, i) => (
                <li key={i} className={`flex gap-2 ${e.big ? 'font-bold text-amber-300' : e.side === 'blue' ? 'text-sky-200' : 'text-red-200'}`}>
                  <span className="w-10 shrink-0 text-zinc-500">{fmtDur(e.t)}</span>
                  {e.killer !== undefined && <ChampIcon id={nm(e.killer).champId} size={16} />}<span>{e.text}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="글로벌 골드 차이 (블루 − 레드)"><GoldGraph result={r} upTo={t} /></Card>
        <Card title="선수 지표 (레벨 · KDA · CS · 골드 · 딜량)">{table('blue')}<div className="my-1 border-t-2 border-zinc-700" />{table('red')}</Card>
      </div>
      <p className="text-center text-[11px] text-zinc-600">{CHAMP_BY_ID[r.parts[0].champId].name} 외 9명 · 패치 {r.patchId} · 시드 {r.seed}</p>
    </div>
  )
}
