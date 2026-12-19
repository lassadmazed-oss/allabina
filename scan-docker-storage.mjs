// Look inside LOCAL Supabase storage containers (Docker) for exact copies (same size + md5) of the lost files.
// On Saif's computer this found 159 files that browsers never cached: pictures uploaded to the local dev copy.
// Read-only: it only runs `find`, `md5sum` and `cat` inside the containers. Writes only into <OUT dir>.
// Usage:  node scan-docker-storage.mjs still-missing.json <OUT dir>
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const [manifestPath, outDir] = process.argv.slice(2)
if (!manifestPath || !outDir) { console.error('usage: node scan-docker-storage.mjs still-missing.json <OUT dir>'); process.exit(1) }
const objects = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).filter((o) => o.etag && !o.etag.includes('-') && o.size > 0)
const byMd5 = new Map()
for (const o of objects) { if (!byMd5.has(o.etag)) byMd5.set(o.etag, []); byMd5.get(o.etag).push(o) }
fs.mkdirSync(outDir, { recursive: true })
const ledgerPath = path.join(outDir, 'recovered.json')
const ledger = fs.existsSync(ledgerPath) ? JSON.parse(fs.readFileSync(ledgerPath, 'utf8')) : {}
const docker = (args, big) => execFileSync('docker', args, { maxBuffer: big ? 1 << 30 : 1 << 28 })
let names
try { names = docker(['ps', '--format', '{{.Names}}']).toString().split(/\r?\n/).filter((n) => /storage/i.test(n)) }
catch { console.error('Docker is not running here: start Docker Desktop and the local Supabase projects, then run again.'); process.exit(1) }
console.log('storage containers:', names.join(', ') || '(none running)')
let found = 0
for (const c of names) {
  const root = docker(['exec', c, 'sh', '-c', 'echo ${FILE_STORAGE_BACKEND_PATH:-/mnt}']).toString().trim() || '/mnt'
  const lines = docker(['exec', c, 'sh', '-c', `find '${root}' -type f -exec md5sum {} + 2>/dev/null`]).toString().split('\n')
  console.log(`${c}: ${lines.filter(Boolean).length} files`)
  for (const line of lines) {
    const m = line.match(/^([0-9a-f]{32})\s+(.+)$/)
    if (!m) continue
    for (const o of byMd5.get(m[1]) ?? []) {
      const key = `${o.bucket}/${o.name}`
      if (ledger[key]) continue
      const bytes = docker(['exec', c, 'cat', m[2]], true)
      if (bytes.length !== o.size || crypto.createHash('md5').update(bytes).digest('hex') !== o.etag) continue
      const dest = path.join(outDir, o.bucket, ...o.name.split('/'))
      fs.mkdirSync(path.dirname(dest), { recursive: true })
      fs.writeFileSync(dest, bytes)
      ledger[key] = { bucket: o.bucket, name: o.name, size: o.size, md5: o.etag, mime: o.mime, source: `docker ${c} ${m[2]}`, how: 'exact' }
      found++
      console.log('FOUND', key)
    }
  }
}
fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 1))
const per = {}
for (const v of Object.values(ledger)) per[v.bucket] = (per[v.bucket] ?? 0) + 1
console.log(`DONE: ${found} new from Docker; recovered (all runs): ${Object.keys(ledger).length}`, per)
