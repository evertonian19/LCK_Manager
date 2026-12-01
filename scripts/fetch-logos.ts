// Downloads team logos from Leaguepedia into public/logos/<teamId>.png (gitignored, local use only).
// Usage: npm run fetch-logos [-- --force]
// Logos are trademarks of their owners; never commit or redistribute them.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'

const API = 'https://lol.fandom.com/api.php'
const UA = 'LCKManagerLocal/1.0 (personal offline fan project)'
const force = process.argv.includes('--force')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// game team id -> Leaguepedia team name
const NAMES: Record<string, string> = {
  T1: 'T1', GEN: 'Gen.G', HLE: 'Hanwha Life Esports', KT: 'KT Rolster', DK: 'Dplus Kia',
  NS: 'Nongshim RedForce', BNK: 'BNK FEARX', DNS: 'DN SOOPers', DRX: 'DRX', BRO: 'HANJIN BRION',
}

async function api(params: Record<string, string>, retries = 3): Promise<any> {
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

mkdirSync('public/logos', { recursive: true })
const todo = Object.keys(NAMES).filter((id) => force || !existsSync(`public/logos/${id}.png`))
if (!todo.length) { console.log('All logos already present. Use --force to refresh.'); process.exit(0) }

const where = `Name IN (${todo.map((id) => `"${NAMES[id]}"`).join(',')})`
const cargo = await api({ action: 'cargoquery', tables: 'Teams', fields: 'Name,Image', where, limit: '50' })
const imageOf: Record<string, string> = {}
for (const r of cargo.cargoquery ?? []) imageOf[r.title.Name] = r.title.Image

const q = await api({ action: 'query', prop: 'imageinfo', iiprop: 'url', iiurlwidth: '256', titles: Object.values(imageOf).filter(Boolean).map((f) => `File:${f}`).join('|') })
const urlOf: Record<string, string> = {}
for (const page of Object.values<any>(q.query?.pages ?? {})) {
  const info = page.imageinfo?.[0]
  if (info) urlOf[String(page.title).replace(/^File:/, '')] = info.thumburl ?? info.url
}

let ok = 0
const missing: string[] = []
for (const id of todo) {
  const url = imageOf[NAMES[id]] && urlOf[imageOf[NAMES[id]]]
  if (!url) { missing.push(id); continue }
  try {
    const img = await fetch(url, { headers: { 'User-Agent': UA } })
    if (!img.ok || !(img.headers.get('content-type') ?? '').startsWith('image/')) throw new Error(String(img.status))
    writeFileSync(`public/logos/${id}.png`, Buffer.from(await img.arrayBuffer()))
    ok++
    console.log(`✓ ${id}  <- ${imageOf[NAMES[id]]}`)
  } catch (e) {
    missing.push(id)
  }
  await sleep(300)
}
console.log(`\nDownloaded ${ok}/${todo.length}. Colored badge fallback: ${missing.join(', ') || 'none'}`)
if (ok === 0) {
  console.log('\nNo logo could be downloaded (the host may rate-limit or block automated clients).')
  console.log('Manual fallback: save each logo as public/logos/<teamId>.png, e.g. public/logos/T1.png, GEN.png, HLE.png, KT.png, DK.png, NS.png, BNK.png, DNS.png, DRX.png, BRO.png')
}
