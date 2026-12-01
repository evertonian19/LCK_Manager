import { PLAYER_BY_ID, TEAMS } from '../data'
import { PlayerAvatar, TeamBadge } from '../components/Portraits'
import { Btn } from '../components/ui'
import { useGame } from '../store/gameStore'

export function TeamSelect() {
  const newGame = useGame((s) => s.newGame)
  const season = useGame((s) => s.season)
  const go = useGame((s) => s.go)
  return (
    <div className="mx-auto max-w-6xl p-6">
      <h1 className="text-3xl font-black">LCK 매니저 <span className="text-sky-400">2027</span></h1>
      <p className="mt-1 text-zinc-400">팀을 고르고, 밴픽(피어리스)을 하고, 미니맵 시뮬레이션으로 승패를 가립니다.</p>
      {season && <div className="mt-4"><Btn onClick={() => go('dashboard')}>저장된 게임 이어하기</Btn></div>}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TEAMS.map((t) => {
          const ps = t.roster.map((id) => PLAYER_BY_ID[id])
          const ovr = Math.round(ps.reduce((a, p) => a + p.overall, 0) / ps.length)
          const unsure = ps.some((p) => !p.confirmed)
          return (
            <div key={t.id} className="rounded-xl border border-zinc-800 bg-zinc-900 p-4" style={{ borderTop: `4px solid ${t.color}` }}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2"><TeamBadge id={t.id} /><span className="font-bold">{t.name}</span></div>
                <span className="rounded bg-zinc-800 px-2 py-1 text-xs">OVR <b className="text-sky-300">{ovr}</b></span>
              </div>
              <div className="mt-3 flex gap-2">
                {ps.map((p) => (
                  <div key={p.id} className="flex flex-col items-center text-[11px] text-zinc-300">
                    <PlayerAvatar playerId={p.id} size={42} />
                    <span className="mt-1">{p.ign}</span><span className="text-zinc-500">{p.overall}</span>
                  </div>
                ))}
              </div>
              {unsure && <p className="mt-2 text-[11px] text-amber-400">* 일부 선수는 미확정/루머 로스터입니다 (src/data/players.json)</p>}
              <Btn className="mt-3 w-full" onClick={() => { if (!season || confirm('새 게임을 시작하면 기존 저장이 지워집니다. 계속할까요?')) newGame(t.id) }}>이 팀으로 시작</Btn>
            </div>
          )
        })}
      </div>
    </div>
  )
}
