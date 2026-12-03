import { PLAYER_BY_ID } from '../data'
import { condOf, type CondMap } from './condition'
import type { Coach } from '../types'
import type { PartResult } from './matchSim'
import type { Rng } from './rng'

export type Tone = 'praise' | 'calm' | 'motivate' | 'criticize'
export type PickKind = 'praise' | 'criticize' | 'lane' | 'objective'
export interface Pick { playerId: string; kind: PickKind }
export interface TalkInput {
  parts: PartResult[]          // the manager's five from the game that just ended
  won: boolean
  score: [number, number]      // series score after that game: [mine, theirs]
  bestOf: number
  /** The manager. Leadership scales how far praise/encouragement goes, discipline cushions harsh words, motivation decides whether the words land at all. */
  coach?: Coach
  cond?: CondMap
}
export interface Reaction { playerId: string; ign: string; text: string; mood: 'up' | 'neutral' | 'down'; dMorale: number; dValue: number }
export interface TalkOutcome { reactions: Reaction[]; focus: Record<string, 'lane' | 'objective'>; summary: string }

export const TONES: { id: Tone; label: string; desc: string }[] = [
  { id: 'praise', label: '칭찬', desc: '잘한 점을 짚어 자신감을 심어준다. 졌을 땐 효과가 작다.' },
  { id: 'calm', label: '진정', desc: '차분히 정리한다. 패배 후 피로와 동요를 가라앉힌다.' },
  { id: 'motivate', label: '격려', desc: '반전을 이야기하며 의욕을 끌어올린다. 멘탈 높은 선수에게 잘 먹힌다.' },
  { id: 'criticize', label: '질책', desc: '실수를 정면으로 지적한다. 멘탈이 약하거나 잘한 선수에겐 역효과.' },
]
export const PICKS: { id: PickKind; label: string; desc: string }[] = [
  { id: 'praise', label: '칭찬', desc: '이 선수만 따로 칭찬' },
  { id: 'criticize', label: '질책', desc: '이 선수의 플레이를 지적' },
  { id: 'lane', label: '라인전 집중', desc: '다음 세트 라인전 +5%' },
  { id: 'objective', label: '오브젝트 우선', desc: '다음 세트 운영·오브젝트 판단 +6%, 라인전 -2%' },
]

const BASE: Record<Tone, { w: number; l: number; value: number }> = {
  praise: { w: 0.8, l: 0.2, value: 0 },
  calm: { w: 0.1, l: 0.5, value: 4 },
  motivate: { w: 0.3, l: 0.6, value: 0 },
  criticize: { w: -0.6, l: 0.1, value: 0 },
}
const MENTAL_K: Record<Tone, number> = { praise: 0.3, calm: 0.2, motivate: 1.0, criticize: 1.2 }

const LINES = {
  up: ['네, 다음 세트는 제대로 보여드리겠습니다.', '좋아요! 흐름 가져옵시다.', '믿어주셔서 감사합니다. 해보겠습니다!', '다들 힘내자. 아직 충분히 이길 수 있어.'],
  neutral: ['알겠습니다.', '네, 다음 세트 준비하겠습니다.', '(고개를 끄덕인다)'],
  down: ['…네.', '솔직히 좀 억울하네요.', '알겠어요. 그런데 부담되네요.', '(말없이 고개를 숙인다)'],
}
const PICK_LINES: Record<PickKind, { up: string[]; down: string[] }> = {
  praise: { up: ['감독님 말씀 들으니 자신감이 생겨요.', '더 잘해서 보답할게요.'], down: ['…칭찬은 감사한데, 제 플레이엔 만족이 안 돼요.'] },
  criticize: { up: ['맞는 말씀이에요. 더 집중하겠습니다.', '제가 놓친 부분 인정합니다. 고치겠습니다.'], down: ['제 탓이라는 건 아는데… 그래도 좀 아프네요.', '알겠습니다. (표정이 굳는다)'] },
  lane: { up: ['라인전부터 확실히 눌러볼게요.'], down: ['라인전… 부담이 크네요.'] },
  objective: { up: ['오브젝트 타이밍 맞춰서 움직일게요.'], down: ['저도 하고 싶은데, 라인이 걱정돼요.'] },
}

const perfOf = (p: PartResult, avg: number) => (p.score >= avg * 1.12 ? 'good' : p.score <= avg * 0.8 || p.deaths >= 6 ? 'poor' : 'mid')

export function holdTalk(input: TalkInput, tone: Tone | null, pick: Pick | null, rng: Rng): TalkOutcome {
  const need = Math.ceil(input.bestOf / 2)
  const avg = input.parts.reduce((a, p) => a + p.score, 0) / Math.max(1, input.parts.length)
  const matchPointAgainst = input.score[1] === need - 1 && input.score[0] < need - 1
  const reactions: Reaction[] = []
  const focus: TalkOutcome['focus'] = {}

  for (const p of input.parts) {
    const mental = PLAYER_BY_ID[p.playerId]?.attrs.mental ?? 70
    const perf = perfOf(p, avg)
    let dM = 0, dV = 0
    if (tone) {
      const b = BASE[tone]
      dM = input.won ? b.w : b.l
      dV = b.value
      if (tone === 'praise') dM += perf === 'good' ? 0.4 : perf === 'poor' ? (mental >= 70 ? -0.6 : -0.3) : 0
      if (tone === 'calm') dM += perf === 'poor' ? 0.3 : 0
      if (tone === 'motivate') dM += perf === 'good' ? 0.2 : 0.1
      if (tone === 'criticize') dM += perf === 'good' ? -0.9 : perf === 'poor' ? (mental >= 65 ? 0.3 : -0.6) : 0
      dM += ((mental - 70) / 100) * MENTAL_K[tone]
      if (matchPointAgainst && (tone === 'motivate' || tone === 'calm')) dM += 0.2
    }
    let landed = true
    if (input.coach && (tone || (pick && pick.playerId === p.playerId))) {
      const { leadership, motivation, discipline } = input.coach.attrs
      dM *= dM > 0 ? 0.7 + (leadership / 100) * 0.6 : 1.3 - (discipline / 100) * 0.6
      const cv = input.cond ? condOf(input.cond, p.playerId).value : 60
      if (cv < 35) dM += tone === 'calm' ? 0.3 : tone === 'criticize' ? -0.4 : 0
      if (input.score[1] >= 2 && input.score[0] === 0 && tone === 'motivate') dM += 0.25 * (leadership / 100)
      if (input.won && tone === 'praise' && perf !== 'good') dM -= 0.15
      if (rng.chance(Math.max(0, 0.55 - motivation / 100) * 0.8)) { dM *= 0.3; landed = false }
    }
    let line: string | null = null
    if (pick && pick.playerId === p.playerId) {
      if (pick.kind === 'praise') {
        dM += 1.0 + (perf === 'good' ? 0.4 : perf === 'poor' ? (mental >= 70 ? -0.6 : 0.3) : 0)
      } else if (pick.kind === 'criticize') {
        dM += perf === 'poor' ? (mental >= 65 ? 0.5 : -0.8) : -1.0
      } else {
        dM += 0.3
        focus[p.playerId] = pick.kind
      }
    }
    const mood: Reaction['mood'] = dM >= 0.4 ? 'up' : dM <= -0.3 ? 'down' : 'neutral'
    if (pick && pick.playerId === p.playerId && mood !== 'neutral') line = rng.pick(PICK_LINES[pick.kind][mood])
    reactions.push({ playerId: p.playerId, ign: p.ign, text: !landed ? '(감독님의 말이 와닿지 않는 눈치다)' : (line ?? rng.pick(LINES[mood])), mood, dMorale: +dM.toFixed(2), dValue: dV })
  }
  const avgM = reactions.reduce((a, r) => a + r.dMorale, 0) / Math.max(1, reactions.length)
  const summary = !tone && !pick ? '대화 없이 다음 세트를 준비한다.' : avgM >= 0.5 ? '선수들의 눈빛이 달라졌다. 분위기가 살아난다.' : avgM >= 0 ? '선수들은 담담하게 받아들였다.' : '라커룸 분위기가 무겁다. 말이 지나쳤을지도 모른다.'
  return { reactions, focus, summary }
}

/** Applies the reactions to the persistent condition map. */
export function applyTalk(map: CondMap, outcome: TalkOutcome): CondMap {
  const next = { ...map }
  for (const r of outcome.reactions) {
    const c = condOf(map, r.playerId)
    next[r.playerId] = { ...c, value: Math.max(0, Math.min(100, c.value + r.dValue)), morale: Math.max(-3, Math.min(3, c.morale + r.dMorale)) }
  }
  return next
}

// ---- pre-match word (lineup screen) ----
export type PreTalk = 'motivate' | 'calm' | 'joke'
export const PRE_TALKS: { id: PreTalk; label: string; desc: string }[] = [
  { id: 'motivate', label: '격려', desc: '자신감을 끌어올린다. 멘탈이 높은 선수에게 잘 먹힌다.' },
  { id: 'calm', label: '침착', desc: '긴장을 풀고 컨디션을 조금 회복한다.' },
  { id: 'joke', label: '농담', desc: '분위기를 푼다. 효과가 들쭉날쭉하다.' },
]
const PRE_LINES: Record<PreTalk, { up: string[]; down: string[] }> = {
  motivate: { up: ['오늘 해봅시다!', '믿고 따라가겠습니다.'], down: ['…네. (조금 부담스러운 표정)'] },
  calm: { up: ['숨 돌렸어요. 차분히 할게요.', '긴장이 좀 풀리네요.'], down: ['네, 알겠습니다.'] },
  joke: { up: ['하하, 덕분에 긴장 풀렸어요.', '감독님 농담 오랜만에 웃기네요.'], down: ['…(썰렁한 분위기)', '네? 아… 네.'] },
}
/** A short word before the game: small morale change scaled by the coach's leadership; motivation decides whether it lands. */
export function preTalk(players: { id: string; ign: string }[], kind: PreTalk, coach: Coach | undefined, rng: Rng): TalkOutcome {
  const lead = (coach?.attrs.leadership ?? 60) / 100, mot = (coach?.attrs.motivation ?? 60) / 100
  const reactions: Reaction[] = players.map((pl) => {
    const mental = PLAYER_BY_ID[pl.id]?.attrs.mental ?? 65
    let dM = kind === 'motivate' ? 0.35 + (mental - 65) / 120 : kind === 'calm' ? 0.2 : rng.range(-0.3, 0.6)
    dM *= 0.7 + lead * 0.6
    if (rng.chance(Math.max(0, 0.5 - mot) * 0.8)) dM *= 0.2
    const dV = kind === 'calm' ? 3 : 0
    const mood: Reaction['mood'] = dM >= 0.25 ? 'up' : dM <= -0.1 ? 'down' : 'neutral'
    return { playerId: pl.id, ign: pl.ign, text: mood === 'neutral' ? '(고개를 끄덕인다)' : rng.pick(PRE_LINES[kind][mood]), mood, dMorale: +dM.toFixed(2), dValue: dV }
  })
  const avg = reactions.reduce((a, r) => a + r.dMorale, 0) / Math.max(1, reactions.length)
  return { reactions, focus: {}, summary: avg >= 0.3 ? '선수들의 표정이 한결 밝아졌다.' : avg >= 0.1 ? '선수들은 차분히 받아들였다.' : '말이 크게 와닿지 않은 것 같다.' }
}
