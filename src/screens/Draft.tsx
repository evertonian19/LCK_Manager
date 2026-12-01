import { useEffect, useMemo, useRef, useState } from 'react'
import { aiDraftStep, rosterOf, setupFromDraft } from '../engine/series'
import { CHAMPIONS, CHAMP_BY_ID, TEAM_BY_ID } from '../data'
import { ChampIcon, TeamBadge, TierBadge } from '../components/Portraits'
import { Btn, Card } from '../components/ui'
import { COMP_LABEL, analyzeComp } from '../engine/compAnalysis'
import { DRAFT_ORDER, applyAction, currentStep, isDone, unavailable, type DraftState } from '../engine/draft'
import { simulateMatch } from '../engine/matchSim'
import { TIER_SCORE, tierOf } from '../engine/meta'
import { Rng } from '../engine/rng'
import { currentPatch, useGame } from '../store/gameStore'
import type { Pos, Side } from '../types'

const TABS: (Pos | 'ALL')[] = ['ALL', 'TOP', 'JGL', 'MID', 'ADC', 'SUP']

function Column({ side, teamId, d, active }: { side: Side; teamId: string; d: DraftState; active: boolean }) {
  const color = side === 'blue' ? '#3b82f6' : '#ef4444'
  return (
    <div className="w-44 shrink-0 space-y-2">
      <div className="flex items-center gap-2 rounded-lg p-2" style={{ background: color + '22', outline: active ? `2px solid ${color}` : 'none' }}>
        <TeamBadge id={teamId} size={22} /><span className="text-sm font-bold">{TEAM_BY_ID[teamId].short}</span><span className="text-xs text-zinc-400">{side === 'blue' ? '블루' : '레드'}</span>
      </div>
      {Array.from({ length: 5 }, (_, i) => d.picks[side][i]).map((id, i) => (
        <div key={i} className="flex h-14 items-center gap-2 rounded-lg bg-zinc-900 p-1" style={{ border: `1px solid ${color}55` }}>
          {id ? (<><ChampIcon id={id} size={48} /><span className="text-xs">{CHAMP_BY_ID[id].name}</span></>) : <span className="px-2 text-xs text-zinc-600">픽 {i + 1}</span>}
        </div>
      ))}
      <div className="flex flex-wrap gap-1">
        {Array.from({ length: 5 }, (_, i) => d.bans[side][i]).map((id, i) => (
          <div key={i} className="h-8 w-8 rounded bg-zinc-900">{id ? <ChampIcon id={id} size={32} dim /> : null}</div>
        ))}
      </div>
    </div>
  )
}

export function DraftScreen() {
  const { live, season, userTeam, setDraft, finishDraft } = useGame()
  const [sel, setSel] = useState<string | null>(null)
  const [tab, setTab] = useState<Pos | 'ALL'>('ALL')
  const [q, setQ] = useState('')
  const rng = useRef(new Rng(live?.gameSeed ?? 1))
  useEffect(() => { rng.current = new Rng(live?.gameSeed ?? 1) }, [live?.gameSeed])

  const d = live!.draft
  const patch = season!.patches.find((p) => p.id === live!.patchId) ?? currentPatch(season!)
  const step = currentStep(d)
  const userSide: Side = live!.blue === userTeam ? 'blue' : 'red'
  const myTurn = !!step && step.side === userSide
  const taken = unavailable(d)

  useEffect(() => {
    if (!step || myTurn) return
    const id = setTimeout(() => setDraft(aiDraftStep(d, live!.blue, live!.red, patch, rng.current)), 600)
    return () => clearTimeout(id)
  }, [d.step, myTurn]) // eslint-disable-line react-hooks/exhaustive-deps

  const mine = useMemo(() => rosterOf(userTeam!), [userTeam])
  const list = useMemo(() => CHAMPIONS
    .filter((c) => (tab === 'ALL' || c.positions.includes(tab)) && (!q || c.name.includes(q) || c.id.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => TIER_SCORE[tierOf(patch, b.id)] - TIER_SCORE[tierOf(patch, a.id)] || a.name.localeCompare(b.name, 'ko')), [tab, q, patch])

  const confirm = () => { if (sel && myTurn) { setDraft(applyAction(d, sel)); setSel(null) } }
  const done = isDone(d)
  const start = () => finishDraft(simulateMatch(setupFromDraft(live!.blue, live!.red, d, patch, live!.gameSeed)))
  const best = sel ? mine.map((p) => ({ p, m: p.pool[sel] ?? 0 })).sort((a, b) => b.m - a.m)[0] : null
  const seriesScore = [live!.games.filter((g) => g.winner === live!.blue).length, live!.games.filter((g) => g.winner === live!.red).length]
  const comp = (side: Side) => analyzeComp(d.picks[side])

  return (
    <div className="mx-auto max-w-7xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-black">밴픽 — {live!.games.length + 1}세트 {live!.locked.length > 0 && <span className="ml-2 text-sm font-normal text-amber-400">피어리스: {live!.locked.length}챔피언 사용 불가</span>}</h1>
        <div className="text-sm text-zinc-300">
          {done ? '밴픽 완료' : step ? <>현재: <b style={{ color: step.side === 'blue' ? '#60a5fa' : '#f87171' }}>{step.side === 'blue' ? '블루' : '레드'}</b> {step.kind === 'ban' ? '밴' : '픽'} ({d.step + 1}/{DRAFT_ORDER.length}) {myTurn ? '— 당신의 차례' : '— AI 진행 중...'}</> : null}
          {live!.games.length > 0 && <span className="ml-3 text-zinc-500">시리즈 {live!.games.filter((g) => g.winner === userTeam).length}:{live!.games.filter((g) => g.winner !== userTeam).length}</span>}
        </div>
      </div>
      <div className="flex gap-3">
        <Column side="blue" teamId={live!.blue} d={d} active={step?.side === 'blue'} />
        <div className="min-w-0 flex-1 space-y-2">
          {done ? (
            <Card title="밴픽 결과">
              <div className="grid gap-4 md:grid-cols-2 text-sm">
                {(['blue', 'red'] as Side[]).map((s) => (
                  <div key={s}>
                    <p className="font-bold">{TEAM_BY_ID[s === 'blue' ? live!.blue : live!.red].name}</p>
                    <p>조합 성향: <b className="text-sky-300">{COMP_LABEL[comp(s).type]}</b></p>
                    <p>AP 비중 {Math.round(comp(s).ap * 100)}% · 초반 {comp(s).phase.early.toFixed(1)} · 중반 {comp(s).phase.mid.toFixed(1)} · 후반 {comp(s).phase.late.toFixed(1)}</p>
                  </div>
                ))}
              </div>
              <Btn className="mt-4" onClick={start}>경기 시작 ▶</Btn>
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={`rounded px-3 py-1 text-xs ${tab === t ? 'bg-sky-600' : 'bg-zinc-800 hover:bg-zinc-700'}`}>{t === 'ALL' ? '전체' : t}</button>)}
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="챔피언 검색" className="ml-auto rounded bg-zinc-800 px-2 py-1 text-sm outline-none" />
              </div>
              <div className="grid max-h-[56vh] grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-1.5 overflow-y-auto rounded-lg bg-zinc-900/60 p-2">
                {list.map((c) => {
                  const off = taken.has(c.id)
                  const locked = d.locked.includes(c.id)
                  return (
                    <button key={c.id} disabled={off || !myTurn} onClick={() => setSel(c.id)} title={c.name}
                      className={`relative flex flex-col items-center rounded p-1 text-[10px] ${sel === c.id ? 'bg-sky-700' : 'hover:bg-zinc-800'} ${off ? 'opacity-30' : ''}`}>
                      <ChampIcon id={c.id} size={48} dim={off} />
                      <span className="absolute right-1 top-1"><TierBadge tier={tierOf(patch, c.id)} /></span>
                      {locked && <span className="absolute left-1 top-1 text-xs">🔒</span>}
                      <span className="mt-0.5 w-full truncate text-center">{c.name}</span>
                    </button>
                  )
                })}
              </div>
              <div className="flex items-center gap-3 rounded-lg bg-zinc-900 p-3">
                {sel ? (<>
                  <ChampIcon id={sel} size={44} />
                  <div className="flex-1 text-sm"><b>{CHAMP_BY_ID[sel].name}</b> <TierBadge tier={tierOf(patch, sel)} /> <span className="text-zinc-400">{CHAMP_BY_ID[sel].positions.join('/')}</span>
                    {best && <p className="text-xs text-zinc-400">우리팀 숙련도 최고: {best.p.ign} ({best.m || '풀 밖'})</p>}</div>
                </>) : <span className="flex-1 text-sm text-zinc-500">{myTurn ? '챔피언을 선택하세요' : 'AI가 선택하는 중...'}</span>}
                <Btn disabled={!sel || !myTurn} onClick={confirm} kind={step?.kind === 'ban' ? 'danger' : 'primary'}>{step?.kind === 'ban' ? '밴' : '픽'} 확정</Btn>
              </div>
            </>
          )}
        </div>
        <Column side="red" teamId={live!.red} d={d} active={step?.side === 'red'} />
      </div>
      <p className="mt-2 text-center text-xs text-zinc-600">{seriesScore[0] + seriesScore[1] > 0 ? `이전 세트 결과: 블루측 팀 ${seriesScore[0]} - ${seriesScore[1]}` : ''}</p>
    </div>
  )
}
