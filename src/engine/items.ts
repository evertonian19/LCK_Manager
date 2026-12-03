import type { Champion, Pos } from '../types'

// Item ids / costs are Summoner's Rift (map 11) values from Data Dragon 16.23.1.
type Kind = 'boots' | 'ad' | 'ap' | 'tank' | 'heal'
interface Item { name: string; cost: number; kind: Kind }

export const ITEMS: Record<number, Item> = {
  // boots
  3006: { name: "Berserker's Greaves", cost: 1100, kind: 'boots' }, 3009: { name: 'Boots of Swiftness', cost: 1000, kind: 'boots' },
  3047: { name: 'Plated Steelcaps', cost: 1200, kind: 'boots' }, 3111: { name: "Mercury's Treads", cost: 1250, kind: 'boots' },
  3158: { name: 'Ionian Boots of Lucidity', cost: 900, kind: 'boots' }, 3020: { name: "Sorcerer's Shoes", cost: 1100, kind: 'boots' },
  // marksman
  6672: { name: 'Kraken Slayer', cost: 3000, kind: 'ad' }, 3031: { name: 'Infinity Edge', cost: 3500, kind: 'ad' },
  3046: { name: 'Phantom Dancer', cost: 2650, kind: 'ad' }, 3036: { name: "Lord Dominik's Regards", cost: 3300, kind: 'ad' },
  3072: { name: 'Bloodthirster', cost: 3400, kind: 'ad' }, 3026: { name: 'Guardian Angel', cost: 3200, kind: 'ad' },
  3032: { name: 'Yun Tal Wildarrows', cost: 3000, kind: 'ad' }, 3085: { name: "Runaan's Hurricane", cost: 2650, kind: 'ad' },
  3094: { name: 'Rapid Firecannon', cost: 2650, kind: 'ad' }, 6673: { name: 'Immortal Shieldbow', cost: 3000, kind: 'ad' },
  // mage / ap
  6655: { name: "Luden's Echo", cost: 2750, kind: 'ap' }, 4645: { name: 'Shadowflame', cost: 3200, kind: 'ap' },
  3089: { name: "Rabadon's Deathcap", cost: 3500, kind: 'ap' }, 3157: { name: "Zhonya's Hourglass", cost: 3250, kind: 'ap' },
  3135: { name: 'Void Staff', cost: 3000, kind: 'ap' }, 6653: { name: "Liandry's Torment", cost: 3000, kind: 'ap' },
  4628: { name: 'Horizon Focus', cost: 2700, kind: 'ap' }, 4629: { name: 'Cosmic Drive', cost: 3000, kind: 'ap' },
  3102: { name: "Banshee's Veil", cost: 3000, kind: 'ap' }, 3100: { name: 'Lich Bane', cost: 2900, kind: 'ap' },
  3152: { name: 'Hextech Rocketbelt', cost: 2650, kind: 'ap' }, 4633: { name: 'Riftmaker', cost: 3100, kind: 'ap' },
  3116: { name: "Rylai's Crystal Scepter", cost: 2600, kind: 'ap' },
  // ad assassin / bruiser
  3142: { name: "Youmuu's Ghostblade", cost: 2800, kind: 'ad' }, 6699: { name: 'Voltaic Cyclosword', cost: 3000, kind: 'ad' },
  6694: { name: "Serylda's Grudge", cost: 3000, kind: 'ad' }, 3814: { name: 'Edge of Night', cost: 3000, kind: 'ad' },
  3078: { name: 'Trinity Force', cost: 3333, kind: 'ad' }, 3053: { name: "Sterak's Gage", cost: 3200, kind: 'ad' },
  6333: { name: "Death's Dance", cost: 3300, kind: 'ad' }, 3156: { name: 'Maw of Malmortius', cost: 3100, kind: 'ad' },
  3071: { name: 'Black Cleaver', cost: 3000, kind: 'ad' }, 6631: { name: 'Stridebreaker', cost: 3300, kind: 'ad' },
  // tank
  3084: { name: 'Heartsteel', cost: 3000, kind: 'tank' }, 6665: { name: "Jak'Sho, The Protean", cost: 3200, kind: 'tank' },
  3075: { name: 'Thornmail', cost: 2450, kind: 'tank' }, 3143: { name: "Randuin's Omen", cost: 2700, kind: 'tank' },
  3083: { name: "Warmog's Armor", cost: 3100, kind: 'tank' }, 3068: { name: 'Sunfire Aegis', cost: 2800, kind: 'tank' },
  2504: { name: 'Kaenic Rookern', cost: 2900, kind: 'tank' }, 2502: { name: 'Unending Despair', cost: 2800, kind: 'tank' },
  3110: { name: 'Frozen Heart', cost: 2500, kind: 'tank' }, 3065: { name: 'Spirit Visage', cost: 2700, kind: 'tank' },
  // support
  6617: { name: 'Moonstone Renewer', cost: 2200, kind: 'heal' }, 3504: { name: 'Ardent Censer', cost: 2200, kind: 'heal' },
  6616: { name: 'Staff of Flowing Water', cost: 2250, kind: 'heal' }, 3107: { name: 'Redemption', cost: 2300, kind: 'heal' },
  3222: { name: "Mikael's Blessing", cost: 2300, kind: 'heal' }, 2065: { name: "Shurelya's Battlesong", cost: 2200, kind: 'heal' },
  6620: { name: 'Echoes of Helia', cost: 2200, kind: 'heal' }, 3190: { name: 'Locket of the Iron Solari', cost: 2200, kind: 'tank' },
  3050: { name: "Zeke's Convergence", cost: 2200, kind: 'tank' }, 3109: { name: "Knight's Vow", cost: 2300, kind: 'tank' },
  // components shown while a player is saving up for the next item
  1001: { name: 'Boots', cost: 300, kind: 'boots' }, 1036: { name: 'Long Sword', cost: 350, kind: 'ad' },
  1052: { name: 'Amplifying Tome', cost: 435, kind: 'ap' }, 1029: { name: 'Cloth Armor', cost: 300, kind: 'tank' },
  3114: { name: 'Forbidden Idol', cost: 800, kind: 'heal' },
}

const COMPONENT: Record<Kind, number> = { boots: 1001, ad: 1036, ap: 1052, tank: 1029, heal: 3114 }
/** Finished item (not boots) that counts as a power spike. */
export const CORE_COST = 2150
export const isCore = (id: number) => ITEMS[id]?.kind !== 'boots' && (ITEMS[id]?.cost ?? 0) >= CORE_COST
export const itemName = (id: number) => ITEMS[id]?.name ?? String(id)
export const itemIcon = (id: number, version: string) => `https://ddragon.leagueoflegends.com/cdn/${version}/img/item/${id}.png`

// ---- builds: purchase order, boots placed where pros usually buy them ----
const MARKSMAN = [
  [6672, 3006, 3031, 3046, 3036, 3026], // Kraken crit
  [3032, 3006, 3031, 3085, 3036, 3072],
  [6672, 3006, 3085, 3094, 3031, 3026], // on-hit / rapid fire
]
const MAGE = [
  [6655, 3020, 4645, 3089, 3157, 3135],
  [6653, 3020, 4628, 3089, 3157, 3135],
  [4629, 3020, 3089, 3157, 4645, 3102],
]
const AP_ASSASSIN = [[3100, 3020, 4645, 3089, 3157, 3135], [3152, 3020, 4645, 3089, 3157, 3135]]
const AD_ASSASSIN = [[3142, 3158, 6699, 6694, 3814, 3036], [6699, 3158, 3142, 3814, 6694, 3036]]
const BRUISER = [[3078, 3047, 3053, 6333, 3156, 3026], [3071, 3111, 3078, 3053, 6333, 3156], [6631, 3047, 3053, 6333, 3071, 3026]]
const AP_FIGHTER = [[6653, 3020, 4633, 3089, 3157, 3135], [4633, 3020, 3116, 3089, 3157, 3135]]
const TANK = [[3084, 3047, 6665, 3075, 3143, 3083], [3068, 3047, 6665, 3143, 2504, 3083], [2502, 3111, 3084, 3110, 3065, 3083]]
const ENCHANTER = [[6617, 3158, 3504, 6616, 3107, 3222], [2065, 3158, 6620, 3107, 3222, 6616]]
const ENGAGE_SUP = [[3190, 3047, 3050, 3109, 3107, 3143]]

const hash = (s: string) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0)
const pickVariant = (list: number[][], id: string) => list[hash(id) % list.length]

// ---- off-meta builds: lower pick rate but seen in real pro games (sensible for the champion's class) ----
const ALT: Record<string, number[][]> = {
  MARKSMAN: [[6673, 3006, 3031, 3046, 3026, 3036], [3094, 3006, 6672, 3031, 3026, 3036], [6672, 3111, 3031, 3085, 3036, 3026]],
  MAGE: [[3157, 3020, 6655, 3089, 3135, 3102], [4628, 3158, 4645, 3089, 3157, 3135], [6655, 3111, 3089, 3157, 3135, 3102]],
  AP_ASSASSIN: [[3152, 3158, 4645, 3089, 3157, 3102], [3100, 3020, 3157, 3089, 4645, 3135]],
  AD_ASSASSIN: [[6694, 3047, 3142, 6699, 3814, 3036], [3142, 3111, 6694, 3814, 6699, 3036]],
  BRUISER: [[3053, 3111, 3078, 6333, 3156, 3026], [6631, 3047, 3071, 3053, 3156, 3026]],
  AP_FIGHTER: [[3116, 3020, 6653, 3089, 3157, 3135]],
  TANK: [[3075, 3047, 3084, 6665, 3143, 3083], [3110, 3111, 3084, 6665, 3065, 3083]],
  ENCHANTER: [[3504, 3158, 6617, 3107, 3222, 6620], [6620, 3158, 3504, 6616, 3222, 3107]],
  ENGAGE_SUP: [[3050, 3111, 3190, 3109, 3143, 3107]],
}

function classOf(ch: Champion, role: Pos): { main: number[][]; key: string } {
  const first = ch.tags[0], ap = ch.dmg === 'AP'
  const pick = (key: string, main: number[][]) => ({ key, main })
  if (role === 'SUP') return first === 'Tank' || ch.tags.includes('Tank') ? pick('ENGAGE_SUP', ENGAGE_SUP) : pick('ENCHANTER', ENCHANTER)
  if (first === 'Marksman') return ap ? pick('MAGE', MAGE) : pick('MARKSMAN', MARKSMAN)
  if (first === 'Mage') return ap || ch.dmg === 'MIXED' ? pick('MAGE', MAGE) : pick('MARKSMAN', MARKSMAN)
  if (first === 'Assassin') return ap ? pick('AP_ASSASSIN', AP_ASSASSIN) : pick('AD_ASSASSIN', AD_ASSASSIN)
  if (first === 'Fighter') return ap ? pick('AP_FIGHTER', AP_FIGHTER) : pick('BRUISER', BRUISER)
  if (first === 'Tank') return pick('TANK', TANK)
  return role === 'ADC' ? pick('MARKSMAN', MARKSMAN) : pick('BRUISER', BRUISER)
}

/** Build path (purchase order) for a champion played in a role. */
export function buildFor(ch: Champion, role: Pos): number[] {
  return pickVariant(classOf(ch, role).main, ch.id)
}

/** An unusual but sensible build for the same champion class (used by eccentric players). */
export function altBuildFor(ch: Champion, role: Pos, pickIdx: number): number[] {
  const c = classOf(ch, role)
  const list = ALT[c.key]
  return list[pickIdx % list.length]
}

export interface Purchase { owned: number[]; partial: number | null; spent: number }

/** What a player holds when he can spend `avail` gold on `build`: finished items in order, plus a component icon if saving up. */
export function purchases(build: number[], avail: number): Purchase {
  const owned: number[] = []
  let spent = 0
  for (const id of build) {
    const c = ITEMS[id].cost
    if (spent + c > avail) break
    owned.push(id); spent += c
  }
  const next = build[owned.length]
  let partial: number | null = null
  if (next !== undefined) {
    const comp = COMPONENT[ITEMS[next].kind]
    if (avail - spent >= ITEMS[comp].cost) partial = comp
  }
  return { owned, partial, spent }
}
