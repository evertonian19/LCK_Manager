// Minimap geometry in 0..1 coordinates. Blue base is bottom-left, red base is top-right.
export type Lane = 'TOP' | 'MID' | 'BOT'
export const LANES: Lane[] = ['TOP', 'MID', 'BOT']
export type XY = [number, number]

export const BASE: Record<'blue' | 'red', XY> = { blue: [0.09, 0.91], red: [0.91, 0.09] }

const PATHS: Record<Lane, XY[]> = {
  TOP: [[0.12, 0.86], [0.07, 0.55], [0.07, 0.2], [0.2, 0.07], [0.55, 0.07], [0.88, 0.12]],
  MID: [[0.12, 0.88], [0.5, 0.5], [0.88, 0.12]],
  BOT: [[0.12, 0.9], [0.45, 0.93], [0.8, 0.93], [0.93, 0.8], [0.93, 0.45], [0.88, 0.12]],
}

/** Position along a lane, p=0 at the blue base end, p=1 at the red base end. */
export function lanePos(lane: Lane, p: number): XY {
  const pts = PATHS[lane]
  const lens = pts.slice(1).map((pt, i) => Math.hypot(pt[0] - pts[i][0], pt[1] - pts[i][1]))
  const total = lens.reduce((a, b) => a + b, 0)
  let d = Math.max(0, Math.min(1, p)) * total
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i] || i === lens.length - 1) {
      const f = lens[i] === 0 ? 0 : Math.min(1, d / lens[i])
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]
    }
    d -= lens[i]
  }
  return pts[pts.length - 1]
}

/** Tower progress along its lane for tiers 0 (outer) .. 2 (inhibitor tower). */
export const TOWER_P = {
  blue: [0.4, 0.27, 0.15],
  red: [0.6, 0.73, 0.85],
}
export const towerPos = (side: 'blue' | 'red', lane: Lane, tier: number): XY => lanePos(lane, TOWER_P[side][tier])

export const OBJ_POS = { dragon: [0.7, 0.68] as XY, baron: [0.3, 0.32] as XY }

const JUNGLE_BLUE: XY[] = [[0.24, 0.68], [0.2, 0.5], [0.34, 0.76], [0.36, 0.56], [0.28, 0.42], [0.46, 0.66]]
export const jungleCamps = (side: 'blue' | 'red'): XY[] =>
  side === 'blue' ? JUNGLE_BLUE : JUNGLE_BLUE.map(([x, y]) => [1 - x, 1 - y] as XY)
