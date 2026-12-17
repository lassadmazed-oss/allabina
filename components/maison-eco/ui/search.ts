/**
 * The search box above the houses (Saif 15/12/2026: «add a search bar in the page»). A house answers to its name in
 * both languages (طبرقة / Tabarka), its look, its kind, its m², its plot, its rooms (S+3, «3 بيوت نوم»), its floors; every word typed must
 * be found. Arabic is compared without short vowels or tatweel, with one alef, ة as ه and ى as ي; French without accents.
 */
import { HOUSES, type House } from './data'
import { TEXTS } from './texts'

/** Text as the search compares it: lower case, no accents, no Arabic short vowels or tatweel, one alef, ة→ه, ى→ي, × as x. */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u064b-\u0655\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[²]/g, '2')
    .replace(/[×*]/g, 'x')
    .replace(/\s+/g, ' ')
    .trim()
}

/** What a house answers to, in both languages: its name, its look, its kind, its m², its plot, its rooms (S+3), its floors. */
function haystack(h: House): string {
  const parts: string[] = [h.name.ar, h.name.fr, h.look.ar, h.look.fr, `${h.size}`, `${h.size} m2`, `${h.size} م2`, `S+${h.bedrooms / h.units}`, `${h.plot.w}x${h.plot.h}`, `${h.plot.w * h.plot.h}`]
  if (h.pool) parts.push('مسبح', 'piscine')
  for (const l of ['ar', 'fr'] as const) parts.push(TEXTS[l].types[h.type], TEXTS[l].levels(h.levels), TEXTS[l].beds(h.bedrooms))
  return fold(parts.join(' | '))
}
const HAY = new Map(HOUSES.map((h) => [h.id, haystack(h)]))

/** A number is found whole: «80» finds the 80 m² house, not the 180 m² one. */
const found = (hay: string, w: string): boolean => (/^\d+$/.test(w) ? new RegExp(`(^|\\D)${w}(\\D|$)`).test(hay) : hay.includes(w))

/** Every word typed must be found (villa 220 → the 220 m² villa). */
export function matches(h: House, q: string): boolean {
  const words = fold(q).split(' ').filter(Boolean)
  if (!words.length) return true
  const hay = HAY.get(h.id) ?? haystack(h)
  return words.every((w) => found(hay, w))
}
