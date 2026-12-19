// allabina file recovery — scan a computer for exact copies of the old Supabase files.
//
// The old project (cssdvlhluaogdjcgnnga) blocks every download, but we know each file's size and MD5
// fingerprint (storage.objects.metadata.eTag). This script walks folders, and:
//   1. any file whose size AND md5 equal an old object is an exact copy of it;
//   2. inside browser caches (Cache_Data, CacheStorage) it also cuts out pictures/PDFs/videos stored
//      inside bigger cache files and checks those the same way;
//   3. in every git repository it meets (a «.git» folder), it checks every version ever stored.
// Every exact copy is written to OUT/<bucket>/<path> (the same layout as Supabase), and listed in
// OUT/recovered.json. Nothing is uploaded and nothing outside OUT is changed.
//
// Usage:  node recover-scan.mjs <storage-objects.json> <OUT dir> <folder> [<folder> …]
// Needs only Node 18+ (no packages).

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const [manifestPath, outDir, ...roots] = process.argv.slice(2)
if (!manifestPath || !outDir || roots.length === 0) {
  console.error('usage: node recover-scan.mjs <storage-objects.json> <OUT dir> <folder> [<folder> …]')
  process.exit(1)
}

const objects = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).filter((o) => o.etag && !o.etag.includes('-') && o.size > 0)
const bySize = new Map()
const byMd5 = new Map()
for (const o of objects) {
  if (!bySize.has(o.size)) bySize.set(o.size, [])
  bySize.get(o.size).push(o)
  if (!byMd5.has(o.etag)) byMd5.set(o.etag, [])
  byMd5.get(o.etag).push(o)
}
const maxSize = Math.max(...objects.map((o) => o.size))

fs.mkdirSync(outDir, { recursive: true })
const ledgerPath = path.join(outDir, 'recovered.json')
const ledger = fs.existsSync(ledgerPath) ? JSON.parse(fs.readFileSync(ledgerPath, 'utf8')) : {}
const already = new Set(Object.keys(ledger))

const SKIP_DIRS = new Set(['node_modules', '.git', '.next', '$Recycle.Bin', 'System Volume Information', 'WinSxS'])
const outAbs = path.resolve(outDir)
let filesSeen = 0, hashed = 0, carvedFiles = 0, found = 0

function md5(buf) {
  return crypto.createHash('md5').update(buf).digest('hex')
}

function keep(buf, digest, source) {
  for (const o of byMd5.get(digest) ?? []) {
    const key = `${o.bucket}/${o.name}`
    if (already.has(key)) continue
    const dest = path.join(outDir, o.bucket, ...o.name.split('/'))
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, buf)
    ledger[key] = { bucket: o.bucket, name: o.name, size: o.size, md5: digest, mime: o.mime, source, how: 'exact' }
    already.add(key)
    found++
    console.log(`FOUND ${key}  ←  ${source}`)
  }
}

function hashFile(file, size) {
  const candidates = bySize.get(size)
  if (!candidates || candidates.every((o) => already.has(`${o.bucket}/${o.name}`))) return
  let buf
  try { buf = fs.readFileSync(file) } catch { return }
  hashed++
  const digest = md5(buf)
  if (byMd5.has(digest)) keep(buf, digest, file)
}

// ---- carving inside cache files -------------------------------------------------------------
function tryCut(buf, start, len, source) {
  if (len <= 0 || start + len > buf.length || !bySize.has(len)) return
  const piece = buf.subarray(start, start + len)
  const digest = md5(piece)
  if (byMd5.has(digest)) keep(Buffer.from(piece), digest, `${source} @${start}`)
}

function indexAll(buf, needle, from, to) {
  const out = []
  let i = buf.indexOf(needle, from)
  while (i !== -1 && i < to && out.length < 400) { out.push(i); i = buf.indexOf(needle, i + 1) }
  return out
}

const JPEG = Buffer.from([0xff, 0xd8, 0xff])
const JPEG_END = Buffer.from([0xff, 0xd9])
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const IEND = Buffer.from('IEND')
const RIFF = Buffer.from('RIFF')
const FTYP = Buffer.from('ftyp')
const PDF = Buffer.from('%PDF-')
const EOF = Buffer.from('%%EOF')

function carve(file) {
  let buf
  try { buf = fs.readFileSync(file) } catch { return }
  carvedFiles++
  const limit = (s) => Math.min(buf.length, s + maxSize)
  for (const s of indexAll(buf, JPEG, 0, buf.length)) {
    for (const e of indexAll(buf, JPEG_END, s + 3, limit(s))) tryCut(buf, s, e + 2 - s, file)
  }
  for (const s of indexAll(buf, PNG, 0, buf.length)) {
    for (const e of indexAll(buf, IEND, s + 8, limit(s))) tryCut(buf, s, e + 8 - s, file)
  }
  for (const s of indexAll(buf, RIFF, 0, buf.length)) {
    if (s + 12 > buf.length) continue
    tryCut(buf, s, buf.readUInt32LE(s + 4) + 8, file)
  }
  for (const f of indexAll(buf, FTYP, 4, buf.length)) {
    // ISO media (mp4, mov, m4a, avif): add box sizes from the start
    const s = f - 4
    let at = s, boxes = 0
    while (at + 8 <= buf.length && boxes < 64) {
      let size = buf.readUInt32BE(at)
      if (size === 1 && at + 16 <= buf.length) size = Number(buf.readBigUInt64BE(at + 8))
      if (size < 8 || at + size > buf.length) break
      at += size; boxes++
      tryCut(buf, s, at - s, file)
    }
  }
  for (const s of indexAll(buf, PDF, 0, buf.length)) {
    for (const e of indexAll(buf, EOF, s + 5, limit(s))) for (const extra of [5, 6, 7]) tryCut(buf, s, e + extra - s, file)
  }
}

function isCacheFile(dir, name) {
  return /(Cache_Data|CacheStorage|Code Cache|GPUCache|Cache)$/i.test(path.basename(dir)) || /[\\/](Cache_Data|CacheStorage)[\\/]/i.test(dir)
    ? /^(data_[0-9]+|f_[0-9a-f]+|[0-9a-f]{16}_[0-9s])$/i.test(name) || /CacheStorage/i.test(dir)
    : false
}

// A git repository (an «allabina-app» copy) may hold old pictures in its history: check every stored version.
function scanGit(repoDir) {
  let list
  try {
    list = execFileSync('git', ['-C', repoDir, 'cat-file', '--batch-all-objects', '--batch-check=%(objectname) %(objecttype) %(objectsize)'], { maxBuffer: 1 << 30 }).toString()
  } catch { return }
  console.log(`git history: ${repoDir}`)
  for (const line of list.split('\n')) {
    const [sha, type, sz] = line.split(' ')
    const size = Number(sz)
    if (type !== 'blob' || !bySize.has(size)) continue
    if (bySize.get(size).every((o) => already.has(`${o.bucket}/${o.name}`))) continue
    let buf
    try { buf = execFileSync('git', ['-C', repoDir, 'cat-file', 'blob', sha], { maxBuffer: 1 << 30 }) } catch { continue }
    hashed++
    const digest = md5(buf)
    if (byMd5.has(digest)) keep(buf, digest, `git ${repoDir} blob ${sha}`)
  }
}

function walk(dir) {
  if (path.resolve(dir).startsWith(outAbs)) return
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const e of entries) {
    const p = path.join(dir, e.name)
    if (e.isSymbolicLink()) continue
    if (e.isDirectory() && e.name === '.git') { scanGit(dir); continue }
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(p); continue }
    if (!e.isFile()) continue
    filesSeen++
    if (filesSeen % 50000 === 0) console.log(`… ${filesSeen} files looked at, ${found} found so far`)
    let size
    try { size = fs.statSync(p).size } catch { continue }
    if (bySize.has(size)) hashFile(p, size)
    if (size > 0 && size < 512 * 1024 * 1024 && isCacheFile(dir, e.name)) carve(p)
  }
}

for (const root of roots) {
  console.log(`scanning ${root}`)
  walk(root)
  fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 1))
}
fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 1))

const perBucket = {}
for (const v of Object.values(ledger)) perBucket[v.bucket] = (perBucket[v.bucket] ?? 0) + 1
console.log(`DONE: ${filesSeen} files looked at, ${hashed} fingerprinted, ${carvedFiles} cache files searched inside`)
console.log(`recovered (all runs): ${Object.keys(ledger).length} of ${objects.length} old files`, perBucket)
