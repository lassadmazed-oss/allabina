// One small SVG file per icon, cut from public/ds/sprite.svg (speed round 18, 21/12/2026).
// Chrome reads an external <use href="file.svg#id"> as a whole SVG document, once per #id: a page with 17 icons parsed
// the 29 KB sprite 17 times (~9 ms each on a phone, measured). One icon per file = a 300-byte parse.
// Used by scripts/split-sprite.mjs (writes public/ds/i/) and tests/vitesse-18.test.ts (the files = the sprite).

/** id → the file for that icon: its <symbol>, plus the gradients/patterns it points at with url(#…) */
export function splitSprite(sprite) {
  const defs = new Map()
  for (const m of sprite.matchAll(/<(linearGradient|radialGradient|pattern)\b[^>]*\bid="([^"]+)"[\s\S]*?<\/\1>/g)) defs.set(m[2], m[0])
  const out = {}
  for (const m of sprite.matchAll(/<symbol\b[^>]*\bid="i-([a-z0-9-]+)"[\s\S]*?<\/symbol>/g)) {
    const used = [...new Set([...m[0].matchAll(/url\(#([^)]+)\)/g)].map((u) => u[1]))].filter((id) => defs.has(id))
    const head = used.length ? `<defs>${used.map((id) => defs.get(id)).join('')}</defs>\n` : ''
    out[m[1]] = `<svg xmlns="http://www.w3.org/2000/svg">\n${head}${m[0]}\n</svg>\n`
  }
  return out
}
