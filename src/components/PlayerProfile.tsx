import { CHAMP_BY_ID, PROFILES, SEASON, TEAM_BY_ID, PLAYER_BY_ID } from '../data'
import { formDetail, playerTags, signature, ATTR_LABEL } from '../engine/playerInsight'
import { useState } from 'react'
import { ChampIcon, PlayerAvatar, TeamBadge } from './Portraits'
import { AttrRadar } from './RadarChart'
import type { PlayerAttrs } from '../types'

const ROLE_KO: Record<string, string> = { TOP: '탑', JGL: '정글', MID: '미드', ADC: '원딜', SUP: '서폿' }
const TAG_STYLE = { strength: 'border-[#0ac8b9] text-[#0ac8b9]', weakness: 'border-[#c1444a] text-[#ff8a8a]', info: 'border-[#785a28] text-[#c8aa6e]' }

const Fact = ({ label, value }: { label: string; value: string | number | null | undefined }) => (
  <div><p className="text-[10px] uppercase tracking-wider text-[#a09b8c]">{label}</p><p className="text-sm font-semibold text-[#f0e6d2]">{value ?? '-'}</p></div>
)

export function PlayerProfile({ playerId, compact = false, onClose }: { playerId: string; compact?: boolean; onClose?: () => void }) {
  const p = PLAYER_BY_ID[playerId]
  if (!p) return null
  const team = TEAM_BY_ID[p.team]
  const info = PROFILES[p.id] ?? PROFILES[p.ign] ?? {}
  const tags = playerTags(p)
  const sig = signature(p, 3)
  const f = formDetail(p)
  const pool = Object.entries(p.pool).sort((a, b) => b[1] - a[1])
  const age = info.birthYear ? SEASON - info.birthYear : null

  return (
    <div className="lol-frame relative p-4 text-[#f0e6d2]">
      {onClose && <button onClick={onClose} aria-label="닫기" className="absolute right-3 top-3 text-[#a09b8c] hover:text-[#f0e6d2]">✕</button>}
      <div className="flex items-center gap-4">
        {compact ? <PlayerAvatar playerId={p.id} size={64} /> : <ProfilePhoto ign={p.ign} fallback={<PlayerAvatar playerId={p.id} size={84} />} />}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2"><TeamBadge id={team.id} size={20} /><span className="text-xs text-[#a09b8c]">{team.name}</span></div>
          <h3 className="text-2xl font-black">{p.ign} <span className="text-sm font-normal text-[#c8aa6e]">{ROLE_KO[p.role]}</span></h3>
          {!p.confirmed && <span className="text-[11px] text-amber-400">로스터 미확정</span>}
        </div>
        <div className={`text-right ${onClose ? "mr-7" : ""}`}><p className="text-[10px] tracking-widest text-[#a09b8c]">OVR</p><p className="text-5xl font-black leading-none text-[#c8aa6e]">{p.overall}</p></div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-3 border-y border-[#3c3c41] py-2">
        <Fact label="본명" value={info.realName} />
        <Fact label="나이" value={age !== null ? `${age}세 (${info.birthYear}년생)` : null} />
        <Fact label="국적" value={info.nationality} />
      </div>

      <div className={`mt-3 grid gap-3 ${compact ? '' : 'md:grid-cols-2'}`}>
        <div>
          <AttrRadar attrs={p.attrs} height={compact ? 190 : 230} color={team.color} />
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            {(Object.keys(ATTR_LABEL) as (keyof PlayerAttrs)[]).map((k) => (
              <div key={k} className="flex items-center gap-2 text-xs"><span className="w-12 text-[#a09b8c]">{ATTR_LABEL[k]}</span>
                <div className="h-1.5 flex-1 bg-[#1e2328]"><div className="h-1.5" style={{ width: `${p.attrs[k]}%`, background: team.color }} /></div><span className="w-6 text-right">{p.attrs[k]}</span></div>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <p className="mb-1 text-[10px] uppercase tracking-wider text-[#a09b8c]">강점 / 약점</p>
            <div className="flex flex-wrap gap-1.5">{tags.map((t) => <span key={t.text} className={`border px-2 py-0.5 text-xs ${TAG_STYLE[t.kind]}`}>{t.text}</span>)}</div>
          </div>
          <div>
            <p className="mb-1 text-[10px] uppercase tracking-wider text-[#a09b8c]">시그니처 챔피언</p>
            <div className="flex gap-3">
              {sig.map((s) => (
                <div key={s.champId} className="text-center"><ChampIcon id={s.champId} size={52} ring="#c8aa6e" />
                  <p className="mt-1 text-[11px]">{CHAMP_BY_ID[s.champId]?.name}</p><p className="text-[11px] font-bold text-[#c8aa6e]">{s.mastery}</p></div>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 text-[10px] uppercase tracking-wider text-[#a09b8c]">{ROLE_KO[p.role]} 포지션 상세</p>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[['현재 폼', f.form], ['챔프폭', `${f.poolSize}개`], ['TOP5 평균 숙련', f.topAvg], ['최고 숙련', f.peak], ['포지션 적합', `${Math.round(f.roleFit * 100)}%`]].map(([l, v]) => (
                <div key={String(l)} className="border border-[#3c3c41] py-1"><p className="text-[10px] text-[#a09b8c]">{l}</p><p className="text-sm font-bold">{v}</p></div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {!compact && (
        <div className="mt-3">
          <p className="mb-1 text-[10px] uppercase tracking-wider text-[#a09b8c]">챔피언 풀</p>
          <div className="flex flex-wrap gap-1.5">
            {pool.map(([cid, m]) => <div key={cid} className="relative"><ChampIcon id={cid} size={36} /><span className="absolute -bottom-1 right-0 bg-black/80 px-0.5 text-[9px] text-[#c8aa6e]">{m}</span></div>)}
          </div>
        </div>
      )}
    </div>
  )
}

/** Original-ratio photo (public/photos/original/<ign>.jpg); falls back to the round avatar when it is missing. */
function ProfilePhoto({ ign, fallback }: { ign: string; fallback: React.ReactNode }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <>{fallback}</>
  return (
    <img src={`/photos/original/${encodeURIComponent(ign.toLowerCase())}.jpg`} alt={ign} onError={() => setFailed(true)}
      className="h-28 w-24 rounded-md border border-[#785a28] object-cover" style={{ objectPosition: 'center 20%' }} />
  )
}
