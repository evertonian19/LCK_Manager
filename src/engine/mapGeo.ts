// Minimap geometry in 0..1 coordinates, derived from real Summoner's Rift game coordinates.
// Blue base is bottom-left, red base is top-right (matches Data Dragon map11.png).
export type Lane = 'TOP' | 'MID' | 'BOT'
export const LANES: Lane[] = ['TOP', 'MID', 'BOT']
export type XY = [number, number]

const W = 14870, H = 14980
/** game units -> minimap 0..1 (y is flipped: game y grows upward). */
export const fromGame = ([x, y]: XY): XY => [x / W, 1 - y / H]
const mirror = ([x, y]: XY): XY => [W - x, H - y]

export const BASE: Record<'blue' | 'red', XY> = { blue: fromGame([1300, 1400]), red: fromGame(mirror([1300, 1400])) }

// Blue half of each lane, from the base outwards: inhibitor tower, inner tower, outer tower, then the lane's middle point.
// Red towers are the point mirror of blue ones: red TOP = mirror of blue BOT and vice versa.
const HALF: Record<Lane, { towers: [XY, XY, XY]; mid: XY }> = {
  TOP: { towers: [[1169, 4287], [1512, 6699], [981, 10441]], mid: [1500, 13200] },
  MID: { towers: [[3651, 3696], [5048, 4812], [5846, 6396]], mid: [7435, 7490] },
  BOT: { towers: [[4281, 1253], [6919, 1483], [10504, 1029]], mid: [13300, 1500] },
}
const OPPOSITE: Record<Lane, Lane> = { TOP: 'BOT', MID: 'MID', BOT: 'TOP' }

const PATHS = {} as Record<Lane, XY[]>
/** Progress (0..1 along the lane, by length) of tower tiers 0 (outer) .. 2 (inhibitor tower). */
export const TOWER_P = { blue: [0, 0, 0], red: [0, 0, 0] }
const TOWER_XY = {} as Record<'blue' | 'red', Record<Lane, XY[]>>
TOWER_XY.blue = {} as Record<Lane, XY[]>; TOWER_XY.red = {} as Record<Lane, XY[]>

const towerProgress: Record<Lane, { blue: number[]; red: number[] }> = {} as never
for (const l of LANES) {
  const b = HALF[l], r = HALF[OPPOSITE[l]]
  const redTowers = r.towers.map(mirror) // red inhib, inner, outer
  const baseB = [1300, 1400] as XY, baseR = mirror(baseB)
  // blue base -> blue inhib, inner, outer -> middle -> red outer, inner, inhib -> red base
  const pts: XY[] = [baseB, ...b.towers, b.mid, ...[...redTowers].reverse(), baseR]
  PATHS[l] = pts.map(fromGame)
  const lens = PATHS[l].slice(1).map((p, i) => Math.hypot(p[0] - PATHS[l][i][0], p[1] - PATHS[l][i][1]))
  const total = lens.reduce((a, c) => a + c, 0)
  const cum = (idx: number) => lens.slice(0, idx).reduce((a, c) => a + c, 0) / total
  // vertex indices: 0 base, 1-3 blue inhib/inner/outer, 4 mid, 5-7 red outer/inner/inhib, 8 base
  towerProgress[l] = { blue: [cum(3), cum(2), cum(1)], red: [cum(5), cum(6), cum(7)] }
  TOWER_XY.blue[l] = [b.towers[2], b.towers[1], b.towers[0]].map(fromGame)
  TOWER_XY.red[l] = [redTowers[2], redTowers[1], redTowers[0]].map(fromGame)
}
// kept for callers that want a lane-independent default (mid lane)
TOWER_P.blue = towerProgress.MID.blue; TOWER_P.red = towerProgress.MID.red

export const lanePaths = PATHS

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

/** Real tower position: tier 0 = outer, 1 = inner, 2 = inhibitor tower. */
export const towerPos = (side: 'blue' | 'red', lane: Lane, tier: number): XY => TOWER_XY[side][lane][tier]
/** Progress along the lane of a tower (lanes differ in length, so it is per lane). */
export const towerP = (side: 'blue' | 'red', lane: Lane, tier: number): number => towerProgress[lane][side][tier]

export const OBJ_POS = { dragon: fromGame([9866, 4414]), baron: fromGame([5007, 10471]) }

// blue-side jungle (blue buff, gromp, wolves, raptors, red buff, krugs); red side is the point mirror
const JUNGLE_BLUE: XY[] = ([[3821, 7901], [2112, 8372], [3800, 6500], [6830, 5410], [7762, 3994], [8400, 2700]] as XY[]).map(fromGame)
export const jungleCamps = (side: 'blue' | 'red'): XY[] =>
  side === 'blue' ? JUNGLE_BLUE : JUNGLE_BLUE.map(([x, y]) => [1 - x, 1 - y] as XY)

export type CampKind = 'blue' | 'gromp' | 'wolves' | 'raptors' | 'red' | 'krugs' | 'scuttle'
const CAMP_KINDS: CampKind[] = ['blue', 'gromp', 'wolves', 'raptors', 'red', 'krugs']
// river scuttle crabs: one by the baron pit (top river), one by the dragon pit (bot river)
const SCUTTLE: XY[] = ([[4400, 9600], [W - 4400, H - 9600]] as XY[]).map(fromGame)
/** All 14 camps: 0-5 blue-side jungle, 6-11 red-side jungle (same order), 12-13 scuttle crabs. */
export const CAMPS: { kind: CampKind; pos: XY; side: 'blue' | 'red' | null }[] = [
  ...jungleCamps('blue').map((pos, i) => ({ kind: CAMP_KINDS[i], pos, side: 'blue' as const })),
  ...jungleCamps('red').map((pos, i) => ({ kind: CAMP_KINDS[i], pos, side: 'red' as const })),
  ...SCUTTLE.map((pos) => ({ kind: 'scuttle' as const, pos, side: null })),
]
// first spawn (s) and respawn (s): buffs 5:00, other camps 2:15, scuttle first at 3:30 and every 2:30
export const CAMP_FIRST: number[] = CAMPS.map((c) => (c.kind === 'scuttle' ? 210 : 90))
export const CAMP_RESPAWN: number[] = CAMPS.map((c) => (c.kind === 'scuttle' ? 150 : c.kind === 'blue' || c.kind === 'red' ? 300 : 135))

// ---- navigation graph: lane points, jungle camps, river and objective pits. Champions walk along it instead of straight through walls. ----
const NAV: XY[] = []
const near = (p: XY, q: XY) => Math.hypot(p[0] - q[0], p[1] - q[1])
const addNav = (p: XY) => { const i = NAV.findIndex((q) => near(p, q) < 0.012); if (i >= 0) return i; NAV.push(p); return NAV.length - 1 }
const NAV_EDGES: [number, number][] = []
for (const l of LANES) { const ids = PATHS[l].map(addNav); for (let i = 1; i < ids.length; i++) NAV_EDGES.push([ids[i - 1], ids[i]]) }
CAMPS.forEach((c) => addNav(c.pos))
addNav(OBJ_POS.dragon); addNav(OBJ_POS.baron)
// river between the baron and dragon pits plus points inside each jungle quadrant
;([[6200, 8900], [7435, 7490], [8700, 6100], [3000, 5300], [5400, 7000], [9500, 9200], [11800, 7000], [11800, 9700], [3000, 9800], [5600, 3300], [9300, 5600], [7700, 11800], [7100, 2900]] as XY[]).forEach((g) => addNav(fromGame(g)))
{
  const K = 4
  NAV.forEach((p, i) => {
    NAV.map((q, j) => [j, near(p, q)] as [number, number]).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, K).forEach(([j]) => NAV_EDGES.push([i, j]))
  })
}
const NN = NAV.length
const DIST: number[][] = Array.from({ length: NN }, (_, i) => Array.from({ length: NN }, (_, j) => (i === j ? 0 : Infinity)))
const NEXT: number[][] = Array.from({ length: NN }, (_, i) => Array.from({ length: NN }, (_, j) => (i === j ? j : -1)))
for (const [a, b] of NAV_EDGES) { const d = near(NAV[a], NAV[b]); if (d < DIST[a][b]) { DIST[a][b] = DIST[b][a] = d; NEXT[a][b] = b; NEXT[b][a] = a } }
for (let k = 0; k < NN; k++) for (let i = 0; i < NN; i++) for (let j = 0; j < NN; j++) {
  if (DIST[i][k] + DIST[k][j] < DIST[i][j]) { DIST[i][j] = DIST[i][k] + DIST[k][j]; NEXT[i][j] = NEXT[i][k] }
}
const nearestNav = (p: XY) => { let b = 0, bd = Infinity; for (let i = 0; i < NN; i++) { const d = near(p, NAV[i]); if (d < bd) { bd = d; b = i } } return b }

/** Waypoints (ending at `to`) for walking from `from` to `to` over the navigation graph. */
export function route(from: XY, to: XY): XY[] {
  const a = nearestNav(from), b = nearestNav(to)
  const pts: XY[] = []
  for (let c = a; c !== b && c >= 0; c = NEXT[c][b]) pts.push(NAV[c])
  pts.push(NAV[b])
  // drop leading nodes that are behind us (we are already past them on the way to the next one) and trailing ones past the target
  while (pts.length > 1 && near(from, pts[1]) < near(pts[0], pts[1])) pts.shift()
  while (pts.length > 1 && near(to, pts[pts.length - 2]) < near(pts[pts.length - 1], pts[pts.length - 2])) pts.pop()
  return [...pts, to]
}
/** Walking distance (map units) along `route(from, to)`. */
export function routeLength(from: XY, to: XY): number {
  let d = 0, p = from
  for (const q of route(from, to)) { d += near(p, q); p = q }
  return d
}
