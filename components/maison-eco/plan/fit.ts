// «المنزل الاقتصادي السريع» — room label fitting for the floor plan (agent 2, 14/12). Pure, server-safe.
// v3 «Showroom»: names 16 px 700, m² 14 px; only tiny rooms shrink, never under 12 px.

export type LabelFit = { fs: number; areaFs: number; lines: string[]; rotate: boolean; area: boolean }

export const LABEL_SIZES = [16, 15, 14, 13, 12] as const
/** m² size for a name size: 14 px, a bit smaller only with a shrunk name, never under 12 px. */
export const areaSize = (fs: number) => Math.max(12, Math.min(14, fs - 2))

/**
 * Largest of 16 → 12 px that fits the room (size in screen px): one line, the name on two lines, or turned along a
 * narrow room. null = too small for any label (the room's <title> still names it on hover).
 */
export function fitLabel(name: string, wPx: number, hPx: number): LabelFit | null {
  const em = (txt: string, fs: number) => txt.length * fs * 0.6 // bold
  const words = name.split(' ')
  const cut = Math.ceil(words.length / 2)
  const two = words.length > 1 ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : null
  for (const fs of LABEL_SIZES) {
    const lh = fs * 1.2
    const af = areaSize(fs)
    const areaH = af * 1.2
    if (em(name, fs) <= wPx - 10 && hPx >= lh + 6) return { fs, areaFs: af, lines: [name], rotate: false, area: hPx >= lh + areaH + 10 }
    if (two && Math.max(em(two[0], fs), em(two[1], fs)) <= wPx - 10 && hPx >= 2 * lh + 6) {
      return { fs, areaFs: af, lines: two, rotate: false, area: hPx >= 2 * lh + areaH + 10 }
    }
    if (hPx > wPx && em(name, fs) <= hPx - 10 && wPx >= lh + 6) return { fs, areaFs: af, lines: [name], rotate: true, area: false }
  }
  return null
}
