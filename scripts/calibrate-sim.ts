// Prints the simulator's pacing next to real LCK numbers. Run: npm run calibrate-sim [-- 300]
import bench from '../src/data/proBenchmarks.json'
import { measure } from './sim-stats'

const n = +(process.argv[2] ?? 300) || 300
const s = measure(n), r = bench.lck
const row = (name: string, sim: number, real: number | string) => console.log(`${name.padEnd(26)} sim ${sim.toFixed(2).padStart(7)}   real ${String(typeof real === 'number' ? real.toFixed(2) : real).padStart(7)}`)
console.log(`${n} simulated games vs ${r.games} real LCK games (2025-26)`)
for (const k of ['mean', 'p10', 'p25', 'p50', 'p75', 'p90'] as const) row(`length ${k} (min)`, s.minutes[k], r.minutes[k])
row('under 25 min', s.under25, r.under25); row('over 40 min', s.over40, r.over40)
row('kills / game', s.kills, r.kills); row('kills / min', s.killsPerMin, r.killsPerMin)
row('towers', s.towers, r.towers); row('dragons', s.dragons, r.dragons); row('barons', s.barons, r.barons)
row('inhibitors', s.inhibitors, r.inhibitors); row('heralds', s.heralds, r.heralds); row('winner with fewer kills', s.winnerFewerKills, r.winnerFewerKills)
row('first tower (min)', s.firstTower, '11-14'); row('first dragon (min)', s.firstDragon, '6-8'); row('first baron (min)', s.firstBaron, '~25'); row('games with a baron', s.baronGames, '-'); row('blue win rate', s.blueWin, '~0.50')
