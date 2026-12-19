// Upload exact copies to the NEW Supabase project (yxwtinldeieomlzxqwpe) ONLY. Run it only when the owner says so.
// - never overwrites a real file (x-upsert: false);
// - replaces a stand-in (restored.json how:"stand-in", made from a smaller size) with the exact copy (x-upsert: true);
// - skips what restored.json already lists as exact;
// - checks size + md5 of every file again before sending.
// The keys are read from your local env file and never printed.
// Usage:  node upload-recovered.mjs <path to .env.production.local> <recovered dir> [--dry]
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const [envPath, dir] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const DRY = process.argv.includes('--dry')
if (!envPath || !dir) { console.error('usage: node upload-recovered.mjs <env file> <recovered dir> [--dry]'); process.exit(1) }
const env = Object.fromEntries(fs.readFileSync(envPath, 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }))
const url = env.SUPABASE_URL, key = env.SUPABASE_SECRET_KEY
if (!url?.includes('yxwtinldeieomlzxqwpe') || !key) { console.error('This env file is not the NEW project (yxwtinldeieomlzxqwpe). Nothing sent.'); process.exit(1) }
const here = path.dirname(fileURLToPath(import.meta.url))
const restored = JSON.parse(fs.readFileSync(path.join(here, 'restored.json'), 'utf8'))
const manifest = new Map(JSON.parse(fs.readFileSync(path.join(here, 'still-missing.json'), 'utf8')).map((o) => [`${o.bucket}/${o.name}`, o]))
const ledger = JSON.parse(fs.readFileSync(path.join(dir, 'recovered.json'), 'utf8'))
const h = { apikey: key, authorization: `Bearer ${key}` }
const todo = Object.entries(ledger).filter(([k]) => restored[k]?.how !== 'exact')
console.log(`to send: ${todo.length} (replacing stand-ins: ${todo.filter(([k]) => restored[k]?.how === 'stand-in').length})`)
if (DRY) { process.exitCode = 0 } else {
  const stats = { sent: 0, existed: 0, failed: 0 }
  for (const [k, v] of todo) {
    const body = fs.readFileSync(path.join(dir, v.bucket, ...v.name.split('/')))
    if (body.length !== v.size || crypto.createHash('md5').update(body).digest('hex') !== v.md5) { stats.failed++; console.log('MISMATCH, not sent:', k); continue }
    const r = await fetch(`${url}/storage/v1/object/${v.bucket}/${v.name.split('/').map(encodeURIComponent).join('/')}`, {
      method: 'POST', body,
      headers: { ...h, 'content-type': v.mime, 'cache-control': manifest.get(k)?.cache || 'max-age=3600', 'x-upsert': restored[k]?.how === 'stand-in' ? 'true' : 'false' },
    })
    const t = await r.text()
    if (r.ok) stats.sent++
    else if (/Duplicate|already exists/i.test(t)) stats.existed++
    else { stats.failed++; console.log('FAIL', k, r.status, t.slice(0, 120)) }
  }
  console.log('done', stats, '— now add these keys to restored.json (how:"exact") and commit it to this branch')
}
