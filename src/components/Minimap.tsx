import { useEffect, useRef } from 'react'
import { CHAMP_BY_ID, DDRAGON_VERSION, TEAM_BY_ID } from '../data'
import { BASE, LANES, OBJ_POS, jungleCamps, lanePos, towerPos, type XY } from '../engine/mapGeo'
import type { MatchResult } from '../engine/matchSim'

const BLUE = '#3b82f6', RED = '#ef4444'
const CDN = 'https://raw.communitydragon.org/latest/game/assets/ux/minimap/icons'
const MAP_URL = `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/img/map/map11.png`
const ICONS = ['dragon_infernal', 'dragon_mountain', 'dragon_ocean', 'dragon_cloud', 'dragon_hextech', 'dragon_chemtech', 'dragon_elder', 'baron', 'grub', 'riftherald',
  'icon_ui_tower_minimap', 'icon_ui_inhibitor_minimap_v2', 'icon_ui_nexus_minimap_v2', 'blue', 'flamered']
const DRAGONS = ['infernal', 'mountain', 'ocean', 'cloud', 'hextech', 'chemtech']
const ready = (im?: HTMLImageElement): im is HTMLImageElement => !!im && im.complete && im.naturalWidth > 0

// shared across minimaps so the map and icons load once
const assets: { map?: HTMLImageElement; icons: Record<string, HTMLImageElement> } = { icons: {} }
function loadAssets() {
  if (!assets.map) { assets.map = new Image(); assets.map.crossOrigin = 'anonymous'; assets.map.src = MAP_URL }
  for (const n of ICONS) if (!assets.icons[n]) { const im = new Image(); im.src = `${CDN}/${n}.png`; assets.icons[n] = im }
}

/** Canvas minimap. `timeRef` holds the current game time (seconds) and is read every animation frame. */
export function Minimap({ result, timeRef, size = 560 }: { result: MatchResult; timeRef: { current: number }; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const imgs = useRef<Record<string, HTMLImageElement>>({})

  useEffect(() => { loadAssets() }, [])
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
      if (ready(assets.map)) { ctx.drawImage(assets.map, 0, 0, S, S); return }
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

      const icon = (name: string, xy: XY, size: number, opts: { ring?: string; dim?: boolean } = {}) => {
        const [x, y] = px(xy), im = assets.icons[name]
        ctx.save()
        if (opts.dim) { ctx.globalAlpha = 0.4; ctx.filter = 'grayscale(1)' }
        if (opts.ring) { ctx.fillStyle = opts.ring + '55'; ctx.strokeStyle = opts.ring; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, size * 0.62, 0, 7); ctx.fill(); ctx.stroke() }
        if (ready(im)) ctx.drawImage(im, x - size / 2, y - size / 2, size, size)
        else { ctx.fillStyle = opts.ring ?? '#d4d4d8'; ctx.fillRect(x - size / 4, y - size / 4, size / 2, size / 2) }
        ctx.restore()
      }
      // jungle camps (buffs only; the rest are implied by the map art)
      for (const side of ['blue', 'red'] as const) {
        const camps = jungleCamps(side)
        icon(side === 'blue' ? 'blue' : 'flamered', camps[0], S * 0.032, { dim: true })
        icon(side === 'blue' ? 'flamered' : 'blue', camps[4], S * 0.032, { dim: true })
      }
      // nexus, inhibitors and towers
      for (const side of ['blue', 'red'] as const) {
        const color = side === 'blue' ? BLUE : RED
        icon('icon_ui_nexus_minimap_v2', BASE[side], S * 0.075, { ring: color, dim: f0.towerDown[side].every((d) => d >= 4) })
        LANES.forEach((l, li) => {
          for (let tier = 0; tier < 3; tier++) {
            const alive = tier >= f0.towerDown[side][li]
            const at = towerPos(side, l, tier)
            icon('icon_ui_tower_minimap', at, S * 0.034, { ring: alive ? color : undefined, dim: !alive })
            if (tier === 2) { // inhibitor sits just behind its tower, towards the base
              const b = BASE[side], k = 0.1
              icon('icon_ui_inhibitor_minimap_v2', [at[0] + (b[0] - at[0]) * k, at[1] + (b[1] - at[1]) * k], S * 0.032, { ring: alive ? color : undefined, dim: !alive })
            }
          }
        })
      }
      // objectives: icon shows the real spawn state, greyed while respawning
      const lastAt = (type: string, from: number) => result.events.filter((e) => e.type === type && e.t <= t).reduce((a, e) => Math.max(a, e.t), from)
      const dragonUp = t >= lastAt('dragon', -60) + 300 && f0.dragons[0] < 4 && f0.dragons[1] < 4 && t >= 300
      const baronUp = t >= Math.max(1200, lastAt('baron', -999) + 420)
      const soul = f0.dragons[0] >= 4 || f0.dragons[1] >= 4
      const seedSum = [...result.parts.map((p) => p.champId).join('')].reduce((a, c) => a + c.charCodeAt(0), 0)
      const dragonIcon = soul ? 'dragon_elder' : `dragon_${DRAGONS[(seedSum + f0.dragons[0] + f0.dragons[1]) % DRAGONS.length]}`
      icon(dragonIcon, OBJ_POS.dragon, S * 0.075, { dim: !dragonUp && !soul })
      const earlyBaron = t >= 360 && t < 1185 // grubs, then herald, replace baron until it spawns
      icon(t >= 1185 || baronUp ? 'baron' : t < 840 ? 'grub' : 'riftherald', OBJ_POS.baron, S * 0.075, { dim: !(baronUp || earlyBaron) })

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
