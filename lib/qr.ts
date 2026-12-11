/**
 * رمز QR (ISO/IEC 18004) لـ«بطاقة اللّبنة» — القطعة الثانية (11/12/2026). مكتوب هوني بلا مكتبة: الرابط اللي على البطاقة
 * قصير (≤ 106 حرف)، فيكفي نمط البايت، مستوى التصحيح M (يتقرا حتّى كان 15 % من الرمز مخدوش) والنسخ من 1 إلى 6 (بلا
 * «معلومات النسخة» اللي تبدا من 7). الطريقة متاع المولّدات المعروفة: البيانات ← كتل + Reed-Solomon ← التشبيك ← الوضع في
 * المصفوفة ← أحسن قناع من الثمانية (أقلّ عقوبة) ← بتات الشكل.
 *
 * `qrMatrix(text)` ترجّع المصفوفة (true = مربّع أكحل، [y][x]) و`qrPath` تحوّلها لمسار SVG. القارئ اللي في الاختبار
 * (tests/qr.test.ts) يقرا المصفوفة ويرجّع النصّ، ويتثبّت من Reed-Solomon ومن بتات الشكل بقيم معروفة.
 */

/** M: النسخ 1..6 — عدد كلمات التصحيح في كلّ كتلة، وعدد الكتل */
const ECC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16] as const
const BLOCKS = [0, 1, 1, 1, 2, 2, 4] as const
export const QR_MAX_VERSION = 6
/** بتّا مستوى التصحيح في بتات الشكل: L=01، M=00، Q=11، H=10 */
const ECC_M_BITS = 0

export type QrMatrix = boolean[][]

export const qrSize = (version: number): number => version * 4 + 17

/** عدد المربّعات اللي تحمل البيانات (بلا الأنماط الثابتة وبتات الشكل) */
export function rawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2
    result -= (25 * align - 10) * align - 55
  }
  return result
}

/** كلمات البيانات (بلا التصحيح) في نسخة بمستوى M */
export const dataCodewords = (version: number): number => Math.floor(rawDataModules(version) / 8) - ECC_PER_BLOCK[version] * BLOCKS[version]

/** أكبر عدد بايتات في نسخة: 4 بتات للنمط + 8 للعدد */
export const byteCapacity = (version: number): number => Math.floor((dataCodewords(version) * 8 - 12) / 8)

/** مراكز أنماط المحاذاة (النسخة 1 ما عندهاش) */
export function alignmentPositions(version: number): number[] {
  if (version === 1) return []
  const count = Math.floor(version / 7) + 2
  const size = qrSize(version)
  const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2
  const result = [6]
  for (let pos = size - 7; result.length < count; pos -= step) result.splice(1, 0, pos)
  return result
}

/** الضرب في GF(2^8) بكثير الحدود 0x11D */
export function gfMultiply(x: number, y: number): number {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z & 0xff
}

function rsDivisor(degree: number): number[] {
  const result: number[] = new Array(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMultiply(result[j], root)
      if (j + 1 < result.length) result[j] ^= result[j + 1]
    }
    root = gfMultiply(root, 0x02)
  }
  return result
}

/** كلمات التصحيح Reed-Solomon متاع كتلة */
export function rsRemainder(data: readonly number[], degree: number): number[] {
  const divisor = rsDivisor(degree)
  const result: number[] = new Array(degree).fill(0)
  for (const b of data) {
    const factor = b ^ (result.shift() as number)
    result.push(0)
    divisor.forEach((coef, i) => {
      result[i] ^= gfMultiply(coef, factor)
    })
  }
  return result
}

/** 15 بتّ الشكل لمستوى M والقناع: 5 بتات + 10 BCH، ثمّ XOR 0x5412 */
export function formatBits(mask: number): number {
  const data = (ECC_M_BITS << 3) | mask
  let rem = data
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
  return ((data << 10) | (rem & 0x3ff)) ^ 0x5412
}

/** نصّ ← بايتات UTF-8 ← كلمات البيانات (النمط، العدد، البايتات، النهاية، الحشو) */
function encodeData(bytes: readonly number[], version: number): number[] {
  const bits: number[] = []
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  put(0b0100, 4)
  put(bytes.length, 8)
  for (const b of bytes) put(b, 8)
  const capacity = dataCodewords(version) * 8
  put(0, Math.min(4, capacity - bits.length))
  put(0, (8 - (bits.length % 8)) % 8)
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) put(pad, 8)
  const words: number[] = []
  for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((acc, bit) => (acc << 1) | bit, 0))
  return words
}

/** البيانات في كتل، كلّ كتلة بتصحيحها، ثمّ التشبيك كلمة كلمة */
export function interleave(data: readonly number[], version: number): number[] {
  const blocks = BLOCKS[version]
  const ecc = ECC_PER_BLOCK[version]
  const raw = Math.floor(rawDataModules(version) / 8)
  const shortBlocks = blocks - (raw % blocks)
  const shortLength = Math.floor(raw / blocks)
  const all: number[][] = []
  for (let i = 0, k = 0; i < blocks; i++) {
    const chunk = data.slice(k, k + shortLength - ecc + (i < shortBlocks ? 0 : 1))
    k += chunk.length
    const block = [...chunk]
    if (i < shortBlocks) block.push(0)
    all.push(block.concat(rsRemainder(chunk, ecc)))
  }
  const result: number[] = []
  for (let i = 0; i < all[0].length; i++) {
    all.forEach((block, j) => {
      if (i !== shortLength - ecc || j >= shortBlocks) result.push(block[i])
    })
  }
  return result
}

/** القناع رقم m على المربّع (x, y) */
export function maskHit(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0:
      return (x + y) % 2 === 0
    case 1:
      return y % 2 === 0
    case 2:
      return x % 3 === 0
    case 3:
      return (x + y) % 3 === 0
    case 4:
      return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0
    case 5:
      return ((x * y) % 2) + ((x * y) % 3) === 0
    case 6:
      return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0
    default:
      return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
  }
}

type Grid = { size: number; dark: boolean[][]; fixed: boolean[][] }

function blank(version: number): Grid {
  const size = qrSize(version)
  return {
    size,
    dark: Array.from({ length: size }, () => new Array<boolean>(size).fill(false)),
    fixed: Array.from({ length: size }, () => new Array<boolean>(size).fill(false)),
  }
}

const setFixed = (g: Grid, x: number, y: number, dark: boolean) => {
  g.dark[y][x] = dark
  g.fixed[y][x] = true
}

/** بتات الشكل في بلاصتيها (حذا النمط الفوقاني على اليسار، وموزّعة على الزوز الآخرين) + المربّع الأكحل الثابت */
function drawFormat(g: Grid, mask: number): void {
  const bits = formatBits(mask)
  const bit = (i: number) => ((bits >>> i) & 1) === 1
  for (let i = 0; i <= 5; i++) setFixed(g, 8, i, bit(i))
  setFixed(g, 8, 7, bit(6))
  setFixed(g, 8, 8, bit(7))
  setFixed(g, 7, 8, bit(8))
  for (let i = 9; i < 15; i++) setFixed(g, 14 - i, 8, bit(i))
  for (let i = 0; i < 8; i++) setFixed(g, g.size - 1 - i, 8, bit(i))
  for (let i = 8; i < 15; i++) setFixed(g, 8, g.size - 15 + i, bit(i))
  setFixed(g, 8, g.size - 8, true)
}

/** الأنماط الثابتة: التوقيت، الثلاثة أنماط الكبار بفواصلها، المحاذاة، وبلاصة بتات الشكل */
export function functionGrid(version: number): Grid {
  const g = blank(version)
  const { size } = g
  for (let i = 0; i < size; i++) {
    setFixed(g, 6, i, i % 2 === 0)
    setFixed(g, i, 6, i % 2 === 0)
  }
  for (const [cx, cy] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx
        const y = cy + dy
        if (x < 0 || y < 0 || x >= size || y >= size) continue
        const d = Math.max(Math.abs(dx), Math.abs(dy))
        setFixed(g, x, y, d !== 2 && d !== 4)
      }
    }
  }
  const align = alignmentPositions(version)
  const last = align.length - 1
  align.forEach((ax, i) => {
    align.forEach((ay, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setFixed(g, ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    })
  })
  drawFormat(g, 0)
  return g
}

/** ترتيب المربّعات اللي تحمل البيانات: عمودين عمودين من اليمين، طالع ونازل، والعمود 6 (التوقيت) يتعدّى */
export function dataOrder(g: Pick<Grid, 'size' | 'fixed'>): Array<[number, number]> {
  const order: Array<[number, number]> = []
  for (let right = g.size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < g.size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const upward = ((right + 1) & 2) === 0
        const y = upward ? g.size - 1 - vert : vert
        if (!g.fixed[y][x]) order.push([x, y])
      }
    }
  }
  return order
}

/** العقوبة متاع القناع (القواعد الأربعة): الأقلّ يتقرا أسهل */
export function penalty(dark: readonly (readonly boolean[])[]): number {
  const size = dark.length
  let score = 0
  const lines: boolean[][] = []
  for (let i = 0; i < size; i++) {
    lines.push([...dark[i]])
    lines.push(dark.map((row) => row[i]))
  }
  const finderA = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0]
  const finderB = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1]
  for (const line of lines) {
    let run = 1
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) run++
      else {
        if (run >= 5) score += 3 + (run - 5)
        run = 1
      }
    }
    for (let i = 0; i + 11 <= size; i++) {
      const hit = (p: number[]) => p.every((v, k) => (v === 1) === line[i + k])
      if (hit(finderA) || hit(finderB)) score += 40
    }
  }
  for (let y = 0; y + 1 < size; y++) {
    for (let x = 0; x + 1 < size; x++) {
      const c = dark[y][x]
      if (c === dark[y][x + 1] && c === dark[y + 1][x] && c === dark[y + 1][x + 1]) score += 3
    }
  }
  const total = size * size
  const black = dark.reduce((n, row) => n + row.filter(Boolean).length, 0)
  score += (Math.ceil(Math.abs(black * 20 - total * 10) / total) - 1) * 10
  return score
}

/** أصغر نسخة تساع النصّ؛ أكثر من 106 بايت = غلطة (الرابط متاعنا ما يوصلش لهنا) */
export function qrVersionFor(byteLength: number): number {
  for (let v = 1; v <= QR_MAX_VERSION; v++) if (byteLength <= byteCapacity(v)) return v
  throw new Error(`QR: ${byteLength} بايت أكثر من اللازم (الحدّ ${byteCapacity(QR_MAX_VERSION)})`)
}

/** النصّ ← المصفوفة. `mask` اختياري (للاختبار)؛ من غيرو نختارو الأقلّ عقوبة */
export function qrMatrix(text: string, mask?: number): QrMatrix {
  const bytes = [...new TextEncoder().encode(text)]
  const version = qrVersionFor(bytes.length)
  const codewords = interleave(encodeData(bytes, version), version)
  const base = functionGrid(version)
  const order = dataOrder(base)
  const filled = base.dark.map((row) => [...row])
  order.forEach(([x, y], i) => {
    filled[y][x] = i < codewords.length * 8 ? ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) === 1 : false
  })

  const build = (m: number): boolean[][] => {
    const g: Grid = { size: base.size, dark: filled.map((row) => [...row]), fixed: base.fixed.map((row) => [...row]) }
    for (const [x, y] of order) if (maskHit(m, x, y)) g.dark[y][x] = !g.dark[y][x]
    drawFormat(g, m)
    return g.dark
  }
  if (mask !== undefined) return build(mask)
  let best = build(0)
  let bestScore = penalty(best)
  for (let m = 1; m < 8; m++) {
    const candidate = build(m)
    const s = penalty(candidate)
    if (s < bestScore) {
      best = candidate
      bestScore = s
    }
  }
  return best
}

/** المصفوفة ← مسار SVG (كلّ سطر مربّعات كحلة متلاصقة = مستطيل واحد)، بهامش `quiet` مربّعات من كلّ جيهة */
export function qrPath(matrix: QrMatrix, quiet = 4): string {
  const parts: string[] = []
  matrix.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue
      let end = x
      while (end + 1 < row.length && row[end + 1]) end++
      parts.push(`M${x + quiet} ${y + quiet}h${end - x + 1}v1h-${end - x + 1}z`)
      x = end
    }
  })
  return parts.join('')
}
