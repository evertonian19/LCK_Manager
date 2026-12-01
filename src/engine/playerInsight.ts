import { CHAMP_BY_ID, PLAYERS } from '../data'
import type { Player, PlayerAttrs } from '../types'

export const ATTR_LABEL: Record<keyof PlayerAttrs, string> = {
  laning: '라인전', teamfight: '한타', macro: '운영', mechanics: '피지컬', mental: '멘탈', consistency: '일관성', aggression: '공격성',
}
const STRONG: Record<keyof PlayerAttrs, string> = {
  laning: '라인전 강자', teamfight: '한타 설계자', macro: '운영의 달인', mechanics: '피지컬 괴물', mental: '강철 멘탈', consistency: '안정적', aggression: '공격적인 플레이',
}
const WEAK: Record<keyof PlayerAttrs, string> = {
  laning: '라인전 약함', teamfight: '한타 판단 아쉬움', macro: '운영 아쉬움', mechanics: '피지컬 부족', mental: '멘탈 흔들림', consistency: '기복 있음', aggression: '소극적인 플레이',
}
const KEYS = Object.keys(ATTR_LABEL) as (keyof PlayerAttrs)[]

export interface Tag { text: string; kind: 'strength' | 'weakness' | 'info' }

/** Strengths/weaknesses come from how each attribute compares with the player's own average and with players in the same role. */
export function playerTags(p: Player): Tag[] {
  const mean = KEYS.reduce((a, k) => a + p.attrs[k], 0) / KEYS.length
  const sameRole = PLAYERS.filter((x) => x.role === p.role)
  const roleAvg = (k: keyof PlayerAttrs) => sameRole.reduce((a, x) => a + x.attrs[k], 0) / sameRole.length
  const score = (k: keyof PlayerAttrs) => (p.attrs[k] - mean) * 0.6 + (p.attrs[k] - roleAvg(k)) * 0.4
  const ranked = [...KEYS].sort((a, b) => score(b) - score(a))
  const tags: Tag[] = []
  for (const k of ranked.slice(0, 3)) if (score(k) >= 2.5) tags.push({ text: STRONG[k], kind: 'strength' })
  for (const k of [...ranked].reverse().slice(0, 2)) if (score(k) <= -3) tags.push({ text: WEAK[k], kind: 'weakness' })
  const n = Object.keys(p.pool).length
  if (n >= 12) tags.push({ text: '챔프폭 넓음', kind: 'strength' })
  else if (n <= 7) tags.push({ text: '챔프폭 좁음', kind: 'weakness' })
  if (!tags.length) tags.push({ text: '밸런스형', kind: 'info' })
  return tags
}

export function signature(p: Player, n = 3) {
  return Object.entries(p.pool).sort((a, b) => b[1] - a[1]).slice(0, n).map(([champId, mastery]) => ({ champId, mastery }))
}

export interface FormDetail { form: number; poolSize: number; topAvg: number; roleFit: number; peak: number }
export function formDetail(p: Player): FormDetail {
  const list = Object.entries(p.pool).sort((a, b) => b[1] - a[1])
  const top = list.slice(0, 5)
  const roleFit = list.length ? list.filter(([id]) => CHAMP_BY_ID[id]?.positions[0] === p.role).length / list.length : 0
  return { form: p.form, poolSize: list.length, topAvg: top.length ? Math.round(top.reduce((a, [, m]) => a + m, 0) / top.length) : 0, roleFit, peak: list[0]?.[1] ?? 0 }
}
