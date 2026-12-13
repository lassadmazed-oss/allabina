// «المنزل الاقتصادي السريع» — room label fitting for the v2 floor plan (agent 2, 14/12). Pure, server-safe.

export type LabelFit = { fs: number; lines: string[]; rotate: boolean; area: boolean }

/**
 * Largest of 12 → 9 px that fits the room (size in screen px): one line, the name on two lines, or turned along a
 * narrow room. null = too small for any label (the room's <title> still names it on hover).
 */
export function fitLabel(name: string, wPx: number, hPx: number): LabelFit | null {
  const em = (txt: string, fs: number) => txt.length * fs * 0.56
  const words = name.split(' ')
  const cut = Math.ceil(words.length / 2)
  const two = words.length > 1 ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : null
  for (const fs of [12, 11, 10, 9]) {
    const lh = fs * 1.2
    const areaH = fs * 1.15
    if (em(name, fs) <= wPx - 8 && hPx >= lh + 4) return { fs, lines: [name], rotate: false, area: hPx >= lh + areaH + 8 }
    if (two && Math.max(em(two[0], fs), em(two[1], fs)) <= wPx - 8 && hPx >= 2 * lh + 4) {
      return { fs, lines: two, rotate: false, area: hPx >= 2 * lh + areaH + 8 }
    }
    if (hPx > wPx && em(name, fs) <= hPx - 8 && wPx >= lh + 4) return { fs, lines: [name], rotate: true, area: false }
  }
  return null
}
