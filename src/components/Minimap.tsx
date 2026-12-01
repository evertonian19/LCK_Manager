import { useEffect, useRef } from 'react'
import { CHAMP_BY_ID, TEAM_BY_ID } from '../data'
import { LANES, OBJ_POS, lanePos, towerPos, type XY } from '../engine/mapGeo'
import type { MatchResult } from '../engine/matchSim'

const BLUE = '#3b82f6', RED = '#ef4444'

/** Canvas minimap. `timeRef` holds the current game time (seconds) and is read every animation frame. */
export function Minimap({ result, timeRef, size = 560 }: { result: MatchResult; timeRef: { current: number }; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const imgs = useRef<Record<string, HTMLImageElement>>({})

  useEffect(() => {
    for (const p of result.parts) {
      if (imgs.current[p.champId]) continue
      const im = new Image()
      im.src = CHAMP_BY_ID[p.champId].icon
      imgs.current[p.champId] = im
    }
  }, [result])

  useEffect(() => {
    const cv = ref.current!
    const dpr = window.devicePixelRatio || 1
    cv.width = size * dpr; cv.height = size * dpr
    const ctx = cv.getContext('2d')!
    ctx.scale(dpr, dpr)
    const S = size
    const px = (p: XY): XY => [p[0] * S, p[1] * S]
    let raf = 0

    const drawMap = () => {
      const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.1, S / 2, S / 2, S * 0.75)
      g.addColorStop(0, '#1d3a2a'); g.addColorStop(1, '#10231a')
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S)
      // river
      ctx.strokeStyle = 'rgba(56,130,200,0.45)'; ctx.lineWidth = S * 0.075; ctx.lineCap = 'round'
      ctx.beginPath(); ctx.moveTo(S * 0.08, S * 0.08); ctx.lineTo(S * 0.92, S * 0.92); ctx.stroke()
      // lanes
      ctx.strokeStyle = 'rgba(190,170,110,0.55)'; ctx.lineWidth = S * 0.032
      for (const l of LANES) {
        ctx.beginPath()
        for (let i = 0; i <= 40; i++) { const [x, y] = px(lanePos(l, i / 40)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }
        ctx.stroke()
      }
      // bases
      for (const [side, c] of [['blue', BLUE], ['red', RED]] as const) {
        const [x, y] = px(side === 'blue' ? [0.09, 0.91] : [0.91, 0.09])
        ctx.fillStyle = c + '44'; ctx.beginPath(); ctx.arc(x, y, S * 0.085, 0, 7); ctx.fill()
        ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke()
      }
    }

    const draw = () => {
      const t = Math.min(timeRef.current, result.frames[result.frames.length - 1].t)
      const fi = Math.min(result.frames.length - 1, Math.floor(t / 10))
      const f0 = result.frames[fi], f1 = result.frames[Math.min(fi + 1, result.frames.length - 1)]
      const k = f1.t === f0.t ? 0 : (t - f0.t) / (f1.t - f0.t)
      ctx.clearRect(0, 0, S, S)
      drawMap()

      // towers
      for (const side of ['blue', 'red'] as const) {
        LANES.forEach((l, li) => {
          for (let tier = 0; tier < 3; tier++) {
            const alive = tier >= f0.towerDown[side][li]
            const [x, y] = px(towerPos(side, l, tier))
            ctx.fillStyle = alive ? (side === 'blue' ? BLUE : RED) : '#3f3f46'
            ctx.fillRect(x - 5, y - 5, 10, 10)
            if (!alive) { ctx.strokeStyle = '#a1a1aa'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x - 5, y + 5); ctx.stroke() }
          }
        })
      }
      // objectives
      const lastAt = (type: string, from: number) => result.events.filter((e) => e.type === type && e.t <= t).reduce((a, e) => Math.max(a, e.t), from)
      const dragonUp = t >= lastAt('dragon', -60) + 300 && f0.dragons[0] < 4 && f0.dragons[1] < 4 && t >= 300
      const baronUp = t >= Math.max(1200, lastAt('baron', -999) + 420)
      const mark = (xy: XY, label: string, on: boolean, color: string) => {
        const [x, y] = px(xy)
        ctx.globalAlpha = on ? 1 : 0.28
        ctx.fillStyle = on ? color : '#52525b'; ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.fill()
        ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x, y + 1)
        ctx.globalAlpha = 1
      }
      mark(OBJ_POS.dragon, '용', dragonUp, '#d97706'); mark(OBJ_POS.baron, t < 840 ? '유' : t < 1185 ? '전' : '남', baronUp || (t >= 360 && t < 1185), '#a855f7')

      // fight pulses
      for (const e of result.events) {
        const age = t - e.t
        if (age < 0 || age > 3.5 || (e.type !== 'kill' && !e.big)) continue
        const r = 8 + age * 14, a = 1 - age / 3.5
        const [x, y] = px([e.x, e.y])
        ctx.strokeStyle = `rgba(250,${e.type === 'kill' ? 80 : 190},60,${a})`; ctx.lineWidth = 3
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke()
      }

      // champions
      result.parts.forEach((p, i) => {
        if (!f0.alive[i] && !f1.alive[i]) return
        const a = f0.pos[i], b = f1.pos[i]
        const [x, y] = px([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k])
        const im = imgs.current[p.champId], color = p.side === 'blue' ? BLUE : RED
        const r = 15
        ctx.save()
        ctx.globalAlpha = f0.alive[i] ? 1 : 0.35
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.closePath(); ctx.clip()
        if (im?.complete && im.naturalWidth) ctx.drawImage(im, x - r, y - r, r * 2, r * 2)
        else { ctx.fillStyle = color; ctx.fill() }
        ctx.restore()
        ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke()
        ctx.fillStyle = '#fff'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'
        ctx.fillText(p.ign, x, y + r + 2)
      })
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [result, size, timeRef])

  return <canvas ref={ref} style={{ width: size, height: size, maxWidth: '100%', aspectRatio: '1' }} className="rounded-lg border border-zinc-700" />
}

export const teamLabel = (id: string) => TEAM_BY_ID[id]?.short ?? id
