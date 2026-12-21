// Writes public/ds/i/<id>.svg from public/ds/sprite.svg (scripts/lib/sprite-split.mjs). Run after the sprite changes:
//   node scripts/split-sprite.mjs
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { splitSprite } from './lib/sprite-split.mjs'

const files = splitSprite(readFileSync('public/ds/sprite.svg', 'utf8'))
mkdirSync('public/ds/i', { recursive: true })
for (const name of readdirSync('public/ds/i')) if (!files[name.replace(/\.svg$/, '')]) rmSync(`public/ds/i/${name}`)
for (const [id, svg] of Object.entries(files)) writeFileSync(`public/ds/i/${id}.svg`, svg)
console.log(`public/ds/i: ${Object.keys(files).length} icons`)
