import { CHAMP_BY_ID, PLAYERS } from '../data'
import type { Player, PlayerAttrs } from '../types'

export const ATTR_LABEL: Record<keyof PlayerAttrs, string> = {
  laning: '라인전', teamfight: '한타', macro: '운영', mechanics: '피지컬', mental: '멘탈', consistency: '일관성', aggression: '공격성',
}
const STRONG: Record<keyof PlayerAttrs, string> = {
  laning: '라인전존나쎔', teamfight: '한타도사', macro: '뇌지컬갑', mechanics: '손가락미쳤음', mental: '멘탈갑', consistency: '안전빵', aggression: '들이박기장인',
}
const WEAK: Record<keyof PlayerAttrs, string> = {
  laning: '라인전호구', teamfight: '한타좆병신', macro: '운영뇌절', mechanics: '손가락굳음', mental: '유리멘탈', consistency: '롤러코스터', aggression: '새가슴',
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
  if (n >= 12) tags.push({ text: '챔프폭바다', kind: 'strength' })
  else if (n <= 7) tags.push({ text: '원챔충', kind: 'weakness' })
  if (!tags.length) tags.push({ text: '육각형', kind: 'info' })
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
