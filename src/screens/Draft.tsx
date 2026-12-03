import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { audio } from '../audio/audio'
import { laneEdge, synergy } from '../ai/draftBrain'
import { fillMissingPicks } from '../ai/draftAI'
import { CHAMPIONS, CHAMP_BY_ID, TEAM_BY_ID, proName } from '../data'
import { ChampIcon, TeamBadge, TierBadge } from '../components/Portraits'
import { COMP_LABEL, analyzeComp } from '../engine/compAnalysis'
import { DRAFT_ORDER, applyAction, currentStep, isDone, skipAction, slotPlayers, swapAction, unavailable, type DraftState } from '../engine/draft'
import { readinessMap } from '../engine/condition'
import { simulateMatch } from '../engine/matchSim'
import { TIER_SCORE, tierOf } from '../engine/meta'
import { CondMeter } from '../components/Condition'
import { Rng } from '../engine/rng'
import { aiDraftStep, rosterOf, setupFromDraft } from '../engine/series'
import { currentPatch, useGame } from '../store/gameStore'
import type { Pos, Side } from '../types'
import '../styles/draft.css'

const TABS: (Pos | 'ALL')[] = ['ALL', 'TOP', 'JGL', 'MID', 'ADC', 'SUP']
const ROLE_KO: Record<Pos, string> = { TOP: '탑', JGL: '정글', MID: '미드', ADC: '원딜', SUP: '서폿' }

const draftSeconds = () => {
  const q = Number(new URLSearchParams(window.location.search).get('draftTime'))
  return q > 0 ? q : 30
}

interface Fx { key: number; kind: 'ban' | 'pick'; side: Side; slot: number; champId: string }

/** 1280x720 champion-centred art: fits the wide pick cards without cropping the face (falls back to the loading art). */
const centeredArt = (id: string) => `https://ddragon.leagueoflegends.com/cdn/img/champion/centered/${id}_0.jpg`

function BanRow({ side, d, fx, active }: { side: Side; d: DraftState; fx: Fx | null; active: boolean }) {
  const nextBan = d.bans[side].length
  return (
    <div className="flex gap-1.5">
      {[0, 1, 2, 3, 4].map((i) => {
        const id = d.bans[side][i]
        const just = fx?.kind === 'ban' && fx.side === side && fx.slot === i
        return (
          <div key={i} data-ban-slot={`${side}-${i}`} className={`ban-slot ${id ? 'filled' : id === '' ? 'skipped' : ''} ${just ? 'just' : ''} ${active && i === nextBan ? 'active' : ''}`}>
            {id ? <img src={CHAMP_BY_ID[id].icon} alt="" /> : null}
          </div>
        )
      })}
    </div>
  )
}

/**
 * Client-style ban reveal: the champion's art appears large, drains to greyscale, gets stamped with the ban sign,
 * then shrinks and flies into its ban slot (the slot itself appears when the art lands).
 */
function BanReveal({ fx }: { fx: Fx }) {
  const ref = useRef<HTMLDivElement>(null)
  const c = CHAMP_BY_ID[fx.champId]
  useLayoutEffect(() => {
    const el = ref.current, slot = document.querySelector(`[data-ban-slot="${fx.side}-${fx.slot}"]`)
    if (!el || !slot) return
    const r = slot.getBoundingClientRect()
    const h = window.innerHeight * 0.62, w = h * 0.55 // loading art is 308x560
    el.style.setProperty('--h', `${h}px`); el.style.setProperty('--w', `${w}px`)
    el.style.setProperty('--dx', `${r.left + r.width / 2 - window.innerWidth / 2}px`)
    el.style.setProperty('--dy', `${r.top + r.height / 2 - window.innerHeight * 0.47}px`)
    el.style.setProperty('--s', `${r.width / w}`)
  }, [fx.key]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!c) return null
  return (
    <div className="ban-reveal" ref={ref} aria-hidden>
      <div className="ban-reveal-dim" />
      <div className="ban-reveal-art">
        <img src={c.splash} alt="" />
        <svg className="ban-sign" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" /><line x1="22" y1="78" x2="78" y2="22" /></svg>
      </div>
      <div className="ban-reveal-name"><b>{c.name}</b><span>금지</span></div>
    </div>
  )
}

function PickColumn({ side, teamId, d, fx, active, preview, roster, canSwap, swapFrom, swapped, onSwap }: {
  side: Side; teamId: string; d: DraftState; fx: Fx | null; active: boolean; preview: string | null; roster: ReturnType<typeof rosterOf>
  canSwap: boolean; swapFrom: number | null; swapped: number[]; onSwap: (i: number) => void
}) {
  const right = side === 'red'
  const picks = d.picks[side]
  const who = slotPlayers(picks, roster, d.assign?.[side])
  const waiting = roster.filter((p) => !who.includes(p)) // players without a champion yet (role order)
  const nextSlot = picks.length
  return (
    <div className="w-64 shrink-0 space-y-2">
      <div className={`flex items-center gap-2 ${right ? 'flex-row-reverse' : ''}`}>
        <TeamBadge id={teamId} size={22} />
        <span className="lol-title text-sm font-bold">{TEAM_BY_ID[teamId].short}</span>
        <span className="text-[11px] text-[#a09b8c]">{side === 'blue' ? '블루 팀' : '레드 팀'}</span>
      </div>
      {Array.from({ length: 5 }, (_, i) => {
        const id = picks[i]
        const isNext = active && i === nextSlot
        const showPreview = isNext && !!preview
        const champ = id ? CHAMP_BY_ID[id] : showPreview ? CHAMP_BY_ID[preview!] : null
        const just = fx?.kind === 'pick' && fx.side === side && fx.slot === i
        const auto = id && d.autoFilled[side].includes(id)
        const player = id ? who[i] : waiting[i - picks.length] // empty slots show who is still to pick
        const offRole = !!(id && player && !CHAMP_BY_ID[id].positions.includes(player.role))
        return (
          <div
            key={`${i}-${id ?? ''}-${who[i]?.id ?? ''}`}
            className={`pick-card ${side} ${right ? 'right' : ''} ${champ ? '' : 'empty'} ${showPreview ? 'preview' : ''} ${isNext ? 'active' : ''} ${just ? 'just' : ''} ${swapped.includes(i) ? 'swapped' : ''} ${swapFrom === i ? 'swap-from' : ''}`}
          >
            {champ && <img className="art" src={centeredArt(champ.id)} alt="" onError={(e) => { const im = e.currentTarget; if (im.src !== champ.splash) im.src = champ.splash }} />}
            {just && <span className="ring" />}
            <div className="portrait">{champ ? <img src={champ.icon} alt="" /> : <span>{player?.role ?? ''}</span>}</div>
            <div className="meta">
              {player ? <span className="pname" title={proName(player)}><em>{TEAM_BY_ID[player.team].short}</em> {player.ign}</span> : <span className="text-xs text-[#a09b8c]">픽 {i + 1}</span>}
              {player && <span className="role-tag"><b>{ROLE_KO[player.role]}</b><CondMeter playerId={player.id} compact /></span>}
              {id ? (
                <span className="text-[12px] text-[#c8aa6e]">{CHAMP_BY_ID[id].name}{player ? ` · 숙련 ${player.pool[id] ?? '풀 밖'}` : ''}{auto ? ' · 자동 배정' : ''}{offRole ? ' · 포지션 이탈' : ''}</span>
              ) : (
                <span className="text-[11px] text-[#a09b8c]">{isNext ? (showPreview ? `${champ!.name} 선택 중...` : '선택 중...') : '대기'}</span>
              )}
            </div>
            {canSwap && id && (
              <button className="swap-btn" title={swapFrom === null ? '챔피언 교체' : swapFrom === i ? '취소' : '여기와 교체'} aria-label="챔피언 교체" onClick={() => onSwap(i)}>⇄</button>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function DraftScreen() {
  const { live, season, userTeam, condition, setDraft, finishDraft } = useGame()
  const [sel, setSel] = useState<string | null>(null)
  const [tab, setTab] = useState<Pos | 'ALL'>('ALL')
  const [q, setQ] = useState('')
  const [fx, setFx] = useState<Fx | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [swapFrom, setSwapFrom] = useState<number | null>(null)
  const [swapped, setSwapped] = useState<number[]>([])
  const DURATION = useMemo(draftSeconds, [])
  const [left, setLeft] = useState(DURATION)
  const rng = useRef(new Rng(live?.gameSeed ?? 1))
  const prev = useRef<DraftState>(live!.draft)
  const deadline = useRef(Date.now() + DURATION * 1000)
  const lastTick = useRef(-1)
  useEffect(() => { rng.current = new Rng(live?.gameSeed ?? 1) }, [live?.gameSeed])

  const d = live!.draft
  const patch = season!.patches.find((p) => p.id === live!.patchId) ?? currentPatch(season!)
  const step = currentStep(d)
  const userSide: Side = live!.blue === userTeam ? 'blue' : 'red'
  const myTurn = !!step && step.side === userSide
  const taken = unavailable(d)
  const done = isDone(d)
  const rosters = useMemo(() => ({ blue: rosterOf(live!.blue), red: rosterOf(live!.red) }), [live!.blue, live!.red]) // eslint-disable-line react-hooks/exhaustive-deps
  const mine = rosters[userSide]

  // effects and sounds for every ban/pick, whether made by the user or the AI
  useEffect(() => {
    const p = prev.current
    if (d.step > p.step) {
      const s = DRAFT_ORDER[p.step]
      const bans = d.bans[s.side], picks = d.picks[s.side]
      const gained = s.kind === 'ban' ? bans.length > p.bans[s.side].length && !!bans[bans.length - 1] : picks.length > p.picks[s.side].length
      if (gained) {
        const champId = s.kind === 'ban' ? bans[bans.length - 1] : picks[picks.length - 1]
        setFx({ key: d.step, kind: s.kind, side: s.side, slot: (s.kind === 'ban' ? bans.length : picks.length) - 1, champId })
        audio.sfx(s.kind === 'ban' ? 'ban' : 'pick')
      } else {
        setFx(null)
        if (s.side === userSide) setToast('시간 초과 — 선택하지 못하고 넘어갑니다')
      }
      setSel(null)
    }
    prev.current = d
  }, [d, userSide])
  useEffect(() => {
    if (!fx) return
    const t = setTimeout(() => setFx(null), fx.kind === 'ban' ? 1900 : 1100)
    return () => clearTimeout(t)
  }, [fx])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2000); return () => clearTimeout(t) }, [toast])

  // timer: resets on every step; the user's timeout skips the step
  useEffect(() => {
    if (done) return
    deadline.current = Date.now() + DURATION * 1000
    lastTick.current = -1
    setLeft(DURATION)
    if (myTurn) audio.sfx('turn')
    const id = setInterval(() => {
      const rem = Math.max(0, (deadline.current - Date.now()) / 1000)
      setLeft(rem)
      const whole = Math.ceil(rem)
      if (myTurn && whole <= 5 && whole > 0 && whole !== lastTick.current) { lastTick.current = whole; audio.sfx('tick') }
      if (rem <= 0 && myTurn) { clearInterval(id); setDraft(skipAction(d)) }
    }, 200)
    return () => clearInterval(id)
  }, [d.step, myTurn, done]) // eslint-disable-line react-hooks/exhaustive-deps

  // the AI "thinks" for 1-3 seconds (never longer than the timer)
  useEffect(() => {
    if (!step || myTurn) return
    const wait = Math.min(1000 + rng.current.next() * 2000, DURATION * 600)
    const id = setTimeout(() => setDraft(aiDraftStep(d, live!.blue, live!.red, patch, rng.current)), wait)
    return () => clearTimeout(id)
  }, [d.step, myTurn]) // eslint-disable-line react-hooks/exhaustive-deps

  // after the last step: fill picks that were skipped on a timeout
  useEffect(() => {
    if (done && (d.picks.blue.length < 5 || d.picks.red.length < 5)) setDraft(fillMissingPicks(d, patch, rng.current, rosters))
  }, [done]) // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => CHAMPIONS
    .filter((c) => (tab === 'ALL' || c.positions.includes(tab)) && (!q || c.name.includes(q) || c.id.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => TIER_SCORE[tierOf(patch, b.id)] - TIER_SCORE[tierOf(patch, a.id)] || a.name.localeCompare(b.name, 'ko')), [tab, q, patch])

  const onSwap = (i: number) => {
    if (swapFrom === null) { audio.sfx('select'); setSwapFrom(i); return }
    if (swapFrom !== i) {
      audio.sfx('lock')
      setDraft(swapAction(d, userSide, swapFrom, i, mine))
      setSwapped([swapFrom, i]); setTimeout(() => setSwapped([]), 700)
    }
    setSwapFrom(null)
  }
  useEffect(() => {
    if (swapFrom === null) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setSwapFrom(null)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [swapFrom])
  const confirm = () => {
    if (!sel || !myTurn) return
    audio.sfx('lock')
    setDraft(applyAction(d, sel))
  }
  const ready = done && d.picks.blue.length === 5 && d.picks.red.length === 5
  const start = () => finishDraft(simulateMatch(setupFromDraft(live!.blue, live!.red, d, patch, live!.gameSeed, {
    condition: readinessMap(condition, [live!.blue, live!.red]), focus: live!.focus,
  })))
  const best = sel ? mine.map((p) => ({ p, m: p.pool[sel] ?? 0 })).sort((a, b) => b.m - a.m)[0] : null
  const comp = (side: Side) => analyzeComp(d.picks[side])
  const banPhase = step?.kind === 'ban'
  // pro-stat hints for the champion being considered: lane matchup vs the revealed enemy laner, duo synergy with allies
  const enemySide: Side = userSide === 'blue' ? 'red' : 'blue'
  const hints: string[] = []
  if (sel && !banPhase && best) {
    const foes = slotPlayers(d.picks[enemySide], rosters[enemySide])
    const i = foes.findIndex((p) => p.role === best.p.role)
    if (i >= 0) {
      const e = laneEdge(sel, d.picks[enemySide][i], best.p.role)
      if (Math.abs(e) >= 0.01) hints.push(`라인전 vs ${CHAMP_BY_ID[d.picks[enemySide][i]].name} ${e > 0 ? '+' : ''}${(e * 100).toFixed(1)}%`)
    }
    for (const m of d.picks[userSide]) {
      const sy = synergy(sel, m)
      if (Math.abs(sy) >= 0.02) hints.push(`${CHAMP_BY_ID[m].name} 시너지 ${sy > 0 ? '+' : ''}${(sy * 100).toFixed(1)}%`)
    }
  }

  const phase = done ? '밴픽 완료' : d.step < 6 ? '밴 단계 1' : d.step < 12 ? '픽 단계 1' : d.step < 16 ? '밴 단계 2' : '픽 단계 2'
  // "블루 팀 픽 3": which side acts and which of its bans/picks this is
  const stepNo = step ? DRAFT_ORDER.slice(0, d.step).filter((s) => s.side === step.side && s.kind === step.kind).length + 1 : 0
  const stepLabel = done || !step ? '밴픽 완료' : `${step.side === 'blue' ? '블루' : '레드'} 팀 ${banPhase ? '밴' : '픽'} ${stepNo}`
  const caption = swapFrom !== null ? '교체할 챔피언을 선택하세요 (Esc: 취소)' : done ? '경기 준비 완료'
    : myTurn ? (banPhase ? '밴할 챔피언을 선택하세요' : '챔피언을 선택하세요')
    : `${TEAM_BY_ID[step!.side === 'blue' ? live!.blue : live!.red].short}가 ${banPhase ? '밴' : '픽'}하는 중...`
  // the button says what it will do right now (ban vs lock-in) and who has the turn
  const confirmLabel = !myTurn ? '상대 차례'
    : banPhase ? (sel ? '챔피언 금지' : '금지할 챔피언을 선택')
    : (sel ? '선택 확정' : '챔피언을 선택')
  const R = 32, C = 2 * Math.PI * R
  const frac = Math.max(0, Math.min(1, left / DURATION))

  return (
    <div className="lol">
      {fx?.kind === 'pick' && <div key={`f${fx.key}`} className="fx-flash" />}
      {fx?.kind === 'ban' && (<><div key={`b${fx.key}`} className="fx-flash ban" /><BanReveal key={`r${fx.key}`} fx={fx} /></>)}
      {toast && <div className="toast">{toast}</div>}

      <div className="mx-auto max-w-7xl px-4 py-3">
        {/* top bar */}
        <div className="lol-frame mb-3 flex items-center justify-between gap-3 px-4 py-2">
          <div className="flex items-center gap-3">
            <TeamBadge id={live!.blue} size={26} />
            <BanRow side="blue" d={d} fx={fx} active={!!step && step.side === 'blue' && banPhase} />
          </div>
          <div className="flex flex-col items-center">
            <span className={`lol-title step-label ${step?.side ?? ''}`}>{stepLabel}</span>
            <span className="text-[11px] text-[#a09b8c]">{phase} · {live!.games.length + 1}세트{live!.locked.length > 0 ? ` · 🔒 피어리스 ${live!.locked.length}` : ''}</span>
            <div className={`timer ${left <= 5 && !done ? 'low' : ''}`}>
              <svg viewBox="0 0 80 80"><circle cx="40" cy="40" r={R} fill="none" stroke="#1e2328" strokeWidth="5" />
                <circle cx="40" cy="40" r={R} fill="none" stroke={left <= 5 ? '#ff5c5c' : '#c8aa6e'} strokeWidth="5" strokeDasharray={C} strokeDashoffset={C * (1 - (done ? 0 : frac))} strokeLinecap="round" /></svg>
              <span className="num">{done ? '✓' : Math.ceil(left)}</span>
            </div>
            <span className="text-sm text-[#f0e6d2]">{caption}</span>
          </div>
          <div className="flex items-center gap-3">
            <BanRow side="red" d={d} fx={fx} active={!!step && step.side === 'red' && banPhase} />
            <TeamBadge id={live!.red} size={26} />
          </div>
        </div>

        <div className="flex gap-3">
          <PickColumn side="blue" teamId={live!.blue} d={d} fx={fx} active={!!step && step.side === 'blue' && !banPhase} preview={userSide === 'blue' && myTurn && !banPhase ? sel : null} roster={rosters.blue} canSwap={userSide === 'blue' && d.picks.blue.length >= 2} swapFrom={userSide === 'blue' ? swapFrom : null} swapped={userSide === 'blue' ? swapped : []} onSwap={onSwap} />

          <div className="min-w-0 flex-1">
            {ready ? (
              <div className="lol-frame p-5">
                <h2 className="lol-title mb-3 text-center text-lg">밴픽 결과</h2>
                <div className="grid gap-4 text-sm md:grid-cols-2">
                  {(['blue', 'red'] as Side[]).map((s) => (
                    <div key={s} className="space-y-1">
                      <p className="font-bold text-[#c8aa6e]">{TEAM_BY_ID[s === 'blue' ? live!.blue : live!.red].name}</p>
                      <div className="flex gap-1">{d.picks[s].map((id) => <ChampIcon key={id} id={id} size={40} />)}</div>
                      <p>조합 성향: <b className="text-[#0ac8b9]">{COMP_LABEL[comp(s).type]}</b></p>
                      <p className="text-xs text-[#a09b8c]">AP 비중 {Math.round(comp(s).ap * 100)}% · 초반 {comp(s).phase.early.toFixed(1)} · 중반 {comp(s).phase.mid.toFixed(1)} · 후반 {comp(s).phase.late.toFixed(1)}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-5 text-center"><button className="lol-btn" onClick={start}>경기 시작</button></div>
              </div>
            ) : (
              <div className="lol-frame p-3">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  {TABS.map((t) => (
                    <button key={t} onClick={() => { audio.sfx('select'); setTab(t) }} className={`border px-3 py-1 text-xs ${tab === t ? 'border-[#c8aa6e] bg-[#1e2328] text-[#f0e6d2]' : 'border-[#3c3c41] text-[#a09b8c] hover:border-[#785a28]'}`}>
                      {t === 'ALL' ? '전체' : ROLE_KO[t]}
                    </button>
                  ))}
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="챔피언 검색" className="ml-auto border border-[#3c3c41] bg-[#010a13] px-3 py-1 text-sm text-[#f0e6d2] outline-none focus:border-[#c8aa6e]" />
                </div>
                <div className="grid max-h-[52vh] grid-cols-[repeat(auto-fill,minmax(66px,1fr))] gap-1.5 overflow-y-auto p-1">
                  {list.map((c) => {
                    const off = taken.has(c.id)
                    const mm = banPhase ? 0 : mine.reduce((m, p) => Math.max(m, p.pool[c.id] ?? 0), 0) // best mastery on my roster
                    return (
                      <button key={c.id} disabled={off || !myTurn} title={mm ? `${c.name} · 내 선수 최고 숙련도 ${mm}` : c.name} onClick={() => { audio.sfx('select'); setSel(c.id) }} className={`champ-tile ${sel === c.id ? 'sel' : ''}`}>
                        <ChampIcon id={c.id} size={58} />
                        <span className="absolute right-1 top-1"><TierBadge tier={tierOf(patch, c.id)} /></span>
                        {mm > 0 && <span className={`mastery ${mm >= 85 ? 'hi' : mm >= 70 ? 'mid' : 'lo'}`} />}
                        {d.locked.includes(c.id) && <span className="lock">🔒</span>}
                        <span className="block w-full truncate text-center text-[10px] text-[#a09b8c]">{c.name}</span>
                      </button>
                    )
                  })}
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#3c3c41] pt-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {sel ? (
                      <div className="sel-banner" style={{ backgroundImage: `url(${centeredArt(sel)}), url(${CHAMP_BY_ID[sel].splash})` }}>
                        <div className="sel-info">
                          <b className="sel-name">{CHAMP_BY_ID[sel].name}</b>
                          <span className="sel-title">{CHAMP_BY_ID[sel].title}</span>
                          <span className="text-xs text-[#d7cfbd]"><TierBadge tier={tierOf(patch, sel)} /> {CHAMP_BY_ID[sel].positions.map((p) => ROLE_KO[p]).join('/')} · {CHAMP_BY_ID[sel].dmg === 'AP' ? '마법 피해' : CHAMP_BY_ID[sel].dmg === 'AD' ? '물리 피해' : '혼합 피해'}</span>
                          {best && !banPhase && <span className="text-xs text-[#d7cfbd]">숙련도 최고: {best.p.ign} ({best.m || '풀 밖'})</span>}
                          {hints.length > 0 && <span className="text-xs text-[#0ac8b9]">{hints.join(' · ')}</span>}
                        </div>
                      </div>
                    ) : <span className="text-sm text-[#a09b8c]">{myTurn ? '챔피언을 선택하세요' : '상대가 선택하는 중...'}</span>}
                  </div>
                  <button className={`lol-btn ${banPhase ? 'ban' : ''} ${myTurn && sel ? 'ready' : ''} ${myTurn ? '' : 'waiting'}`} disabled={!sel || !myTurn} onClick={confirm}>
                    {!myTurn && <span className="dots" aria-hidden />}{confirmLabel}{myTurn && sel && !banPhase ? ' 🔒' : ''}
                  </button>
                </div>
              </div>
            )}
          </div>

          <PickColumn side="red" teamId={live!.red} d={d} fx={fx} active={!!step && step.side === 'red' && !banPhase} preview={userSide === 'red' && myTurn && !banPhase ? sel : null} roster={rosters.red} canSwap={userSide === 'red' && d.picks.red.length >= 2} swapFrom={userSide === 'red' ? swapFrom : null} swapped={userSide === 'red' ? swapped : []} onSwap={onSwap} />
        </div>
      </div>
    </div>
  )
}
