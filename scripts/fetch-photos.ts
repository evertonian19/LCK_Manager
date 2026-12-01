// Downloads player photos from Leaguepedia into public/photos/ (gitignored, local use only).
// Usage: npm run fetch-photos [-- --force]
// Photos are copyrighted by their owners (Riot Games / teams / photographers); never commit or redistribute them.
// Only a handful of API calls are made (one batched lookup, one batched URL query) to respect rate limits.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const API = 'https://lol.fandom.com/api.php'
const UA = 'LCKManagerLocal/1.0 (personal offline fan project)'
const force = process.argv.includes('--force')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function api(params: Record<string, string>, retries = 4): Promise<any> {
  const url = `${API}?${new URLSearchParams({ format: 'json', ...params })}`
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } })
    const json: any = res.ok ? await res.json() : { error: { code: `http${res.status}` } }
    if (!json.error) return json
    console.log(`  API ${json.error.code}, retrying in ${(i + 1) * 20}s...`)
    await sleep((i + 1) * 20000)
  }
  throw new Error('Leaguepedia API unavailable, try again later')
}

const players: { ign: string }[] = JSON.parse(readFileSync('src/data/players.json', 'utf8')).players
mkdirSync('public/photos', { recursive: true })
const todo = players.filter((p) => force || !existsSync(`public/photos/${p.ign.toLowerCase()}.jpg`))
if (!todo.length) { console.log('All photos already present. Use --force to refresh.'); process.exit(0) }

// 1) newest image file per player (newest year in the tournament name, LCK preferred)
const where = `Link IN (${todo.map((p) => `"${p.ign}"`).join(',')})`
const cargo = await api({ action: 'cargoquery', tables: 'PlayerImages', fields: 'FileName,Link,Tournament', where, limit: '500' })
const best: Record<string, { file: string; score: number }> = {}
for (const r of cargo.cargoquery ?? []) {
  const { FileName, Link, Tournament } = r.title as { FileName: string; Link: string; Tournament: string }
  const score = Number(/(20\d\d)/.exec(Tournament ?? '')?.[1] ?? 0) + (/LCK/.test(Tournament ?? '') ? 0.5 : 0)
  if (!best[Link] || score > best[Link].score) best[Link] = { file: FileName, score }
}

// 2) direct image URLs, 40 titles per request
const urls: Record<string, string> = {}
const files = [...new Set(Object.values(best).map((b) => b.file))]
for (let i = 0; i < files.length; i += 40) {
  const q = await api({ action: 'query', prop: 'imageinfo', iiprop: 'url', iiurlwidth: '320', titles: files.slice(i, i + 40).map((f) => `File:${f}`).join('|') })
  for (const page of Object.values<any>(q.query?.pages ?? {})) {
    const info = page.imageinfo?.[0]
    if (info) urls[String(page.title).replace(/^File:/, '')] = info.thumburl ?? info.url
  }
  await sleep(1000)
}

// 3) download from the static host
let ok = 0
const missing: string[] = []
for (const { ign } of todo) {
  const url = best[ign] && urls[best[ign].file]
  if (!url) { missing.push(ign); continue }
  try {
    const img = await fetch(url, { headers: { 'User-Agent': UA } })
    if (!img.ok || !(img.headers.get('content-type') ?? '').startsWith('image/')) throw new Error(String(img.status))
    writeFileSync(`public/photos/${ign.toLowerCase()}.jpg`, Buffer.from(await img.arrayBuffer()))
    ok++
    console.log(`✓ ${ign}  <- ${best[ign].file}`)
  } catch {
    missing.push(ign)
  }
  await sleep(300)
}
console.log(`\nDownloaded ${ok}/${todo.length}. No photo (avatar fallback): ${missing.join(', ') || 'none'}`)
if (ok === 0) {
  console.log('\nNo photo could be downloaded (the host may rate-limit or block automated clients).')
  console.log('Manual fallback: save images as public/photos/<ign in lowercase>.jpg, e.g. public/photos/faker.jpg.')
}
