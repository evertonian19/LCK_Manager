import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { saveAvatar } from './crop'
import { fandom } from './fandom'
import { lolesports } from './lolesports'
import { downloadImage, type Found, type PhotoSource, type PlayerRef } from './types'
import { wikimedia } from './wikimedia'

export const SOURCES: PhotoSource[] = [lolesports, fandom, wikimedia]

export interface Deps {
  /** Downloads and saves one photo; throws on failure. */
  save: (found: Found, ign: string) => Promise<void>
  log: (s: string) => void
}

export interface Report { got: Record<string, Found>; missing: string[]; perSource: Record<string, number>; failedSources: string[] }

/** First source that yields a photo that can actually be downloaded and decoded wins for each player. */
export async function runPipeline(players: PlayerRef[], sources: PhotoSource[], deps: Deps): Promise<Report> {
  const got: Record<string, Found> = {}
  const perSource: Record<string, number> = {}
  const failedSources: string[] = []
  let remaining = [...players]
  for (const src of sources) {
    if (!remaining.length) break
    deps.log(`\n[${src.name}] looking up ${remaining.length} player(s)...`)
    let found: Map<string, Found>
    try { found = await src.find(remaining) } catch (e) {
      deps.log(`  ${src.name} unavailable: ${(e as Error).message}`)
      failedSources.push(src.name); perSource[src.name] = 0; continue
    }
    deps.log(`  ${found.size} candidate(s)`)
    let ok = 0
    for (const p of remaining) {
      const f = found.get(p.ign)
      if (!f) continue
      try { await deps.save(f, p.ign); got[p.ign] = f; ok++; deps.log(`  ✓ ${p.ign}`) } catch (e) {
        deps.log(`  ✗ ${p.ign}: ${(e as Error).message}`)
      }
    }
    perSource[src.name] = ok
    remaining = remaining.filter((p) => !got[p.ign])
  }
  return { got, missing: remaining.map((p) => p.ign), perSource, failedSources }
}

export async function main(argv = process.argv.slice(2)) {
  const force = argv.includes('--force')
  const only = argv.find((a) => a.startsWith('--only='))?.slice(7).split(',').map((s) => s.trim().toLowerCase())
  const players: { ign: string }[] = JSON.parse(readFileSync('src/data/players.json', 'utf8')).players
  const profiles: Record<string, { realName?: string | null }> = JSON.parse(readFileSync('src/data/profiles.json', 'utf8'))
  mkdirSync('public/photos', { recursive: true })

  const todo: PlayerRef[] = players
    .filter((p) => !only || only.includes(p.ign.toLowerCase()))
    .filter((p) => force || !existsSync(`public/photos/${p.ign.toLowerCase()}.jpg`))
    .map((p) => ({ ign: p.ign, realName: profiles[p.ign]?.realName ?? null }))
  if (!todo.length) { console.log('All photos already present. Use --force to refresh.'); return }

  const report = await runPipeline(todo, SOURCES, {
    log: console.log,
    save: async (f, ign) => { await saveAvatar(await downloadImage(f.url), ign) },
  })

  const file = 'public/photos/_sources.json'
  const prev = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  for (const [ign, f] of Object.entries(report.got)) prev[ign] = { source: f.source, credit: f.credit, url: f.url }
  writeFileSync(file, JSON.stringify(prev, null, 1))

  console.log('\n===== Photo report =====')
  console.log(`Photos saved: ${Object.keys(report.got).length}/${todo.length}`)
  for (const s of SOURCES) console.log(`  ${s.name.padEnd(10)} ${report.perSource[s.name] ?? '-'}${report.failedSources.includes(s.name) ? '  (unavailable)' : ''}`)
  console.log(`No photo (initials avatar): ${report.missing.join(', ') || 'none'}`)
  if (report.missing.length) console.log('Manual fallback: put an image at public/photos/<ign in lowercase>.jpg (it is gitignored).')
}
