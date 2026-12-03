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
