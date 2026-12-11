import { describe, expect, it } from 'vitest'
import {
  byteCapacity,
  dataOrder,
  formatBits,
  functionGrid,
  maskHit,
  qrMatrix,
  qrPath,
  qrSize,
  qrVersionFor,
  rawDataModules,
  rsRemainder,
} from '@/lib/qr'

/**
 * رمز QR متاع «بطاقة اللّبنة» (lib/qr.ts، القطعة الثانية 11/12/2026): قيم معروفة من المعيار (بتات الشكل، Reed-Solomon
 * متاع «HELLO WORLD» 1-M، السعة)، وقارئ صغير هوني يقرا المصفوفة من جديد — القناع من بتات الشكل، الكتل، والتصحيح —
 * ويرجّع نفس النصّ، بكلّ قناع من الثمانية.
 */

// جداول المعيار لمستوى M (مكتوبة هوني من جديد، موش مأخوذة من lib/qr.ts)
const ECC = [0, 10, 16, 26, 18, 24, 16]
const BLOCKS = [0, 1, 1, 1, 2, 2, 4]

function readQr(m: boolean[][]): string {
  const size = m.length
  const version = (size - 17) / 4
  expect(Number.isInteger(version)).toBe(true)

  // بتات الشكل: النسخة الأولى، والثانية لازم تكون نفسها
  const first: Array<[number, number]> = []
  for (let i = 0; i <= 5; i++) first.push([8, i])
  first.push([8, 7], [8, 8], [7, 8])
  for (let i = 9; i < 15; i++) first.push([14 - i, 8])
  const second: Array<[number, number]> = []
  for (let i = 0; i < 8; i++) second.push([size - 1 - i, 8])
  for (let i = 8; i < 15; i++) second.push([8, size - 15 + i])
  const read = (coords: Array<[number, number]>) => coords.reduce((acc, [x, y], i) => acc | ((m[y][x] ? 1 : 0) << i), 0)
  const bits = read(first)
  expect(read(second)).toBe(bits)
  const mask = [0, 1, 2, 3, 4, 5, 6, 7].find((k) => formatBits(k) === bits)
  expect(mask).toBeDefined()
  expect(m[size - 8][8]).toBe(true)

  // الأنماط الكبار في الثلاث زوايا: 7×7، إطار أكحل، ثمّ أبيض، ثمّ 3×3 أكحل
  for (const [ox, oy] of [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ]) {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3))
        expect(m[oy + y][ox + x]).toBe(ring !== 2)
      }
    }
  }

  // البتات بالترتيب، بلا القناع
  const order = dataOrder(functionGrid(version))
  const stream = order.map(([x, y]) => m[y][x] !== maskHit(mask as number, x, y))
  const raw = Math.floor(rawDataModules(version) / 8)
  const words: number[] = []
  for (let i = 0; i < raw; i++) words.push(stream.slice(i * 8, i * 8 + 8).reduce((acc, b) => (acc << 1) | (b ? 1 : 0), 0))

  // فكّ التشبيك وتثبّت من التصحيح كتلة كتلة
  const blocks = BLOCKS[version]
  const ecc = ECC[version]
  const shortBlocks = blocks - (raw % blocks)
  const shortData = Math.floor(raw / blocks) - ecc
  const lens = Array.from({ length: blocks }, (_, j) => shortData + (j < shortBlocks ? 0 : 1))
  const data: number[][] = lens.map(() => [])
  let k = 0
  for (let i = 0; i < Math.max(...lens); i++) {
    for (let j = 0; j < blocks; j++) if (i < lens[j]) data[j].push(words[k++])
  }
  const eccs: number[][] = lens.map(() => [])
  for (let i = 0; i < ecc; i++) for (let j = 0; j < blocks; j++) eccs[j].push(words[k++])
  data.forEach((d, j) => expect(rsRemainder(d, ecc)).toEqual(eccs[j]))

  // نمط البايت (0100)، العدد في 8 بتات، والبايتات
  const all = data.flat()
  const bitAt = (i: number) => (all[i >>> 3] >>> (7 - (i & 7))) & 1
  const take = (from: number, n: number) => Array.from({ length: n }, (_, i) => bitAt(from + i)).reduce((acc, b) => (acc << 1) | b, 0)
  expect(take(0, 4)).toBe(0b0100)
  const count = take(4, 8)
  const bytes = Array.from({ length: count }, (_, i) => take(12 + i * 8, 8))
  return new TextDecoder().decode(new Uint8Array(bytes))
}

describe('رمز QR (lib/qr.ts)', () => {
  it('بتات الشكل لمستوى M: نفس جدول المعيار', () => {
    const table = ['101010000010010', '101000100100101', '101111001111100', '101101101001011', '100010111111001', '100000011001110', '100111110010111', '100101010100000']
    table.forEach((bits, mask) => expect(formatBits(mask).toString(2).padStart(15, '0')).toBe(bits))
  })

  it('Reed-Solomon: «HELLO WORLD» 1-M يعطي كلمات التصحيح المعروفة', () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17]
    expect(rsRemainder(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23])
  })

  it('السعة بالبايت لمستوى M، والنسخة الصغرى اللي تساع', () => {
    expect([1, 2, 3, 4, 5, 6].map(byteCapacity)).toEqual([14, 26, 42, 62, 84, 106])
    expect([1, 2, 3, 4, 5, 6].map(qrSize)).toEqual([21, 25, 29, 33, 37, 41])
    expect(qrVersionFor(14)).toBe(1)
    expect(qrVersionFor(15)).toBe(2)
    expect(qrVersionFor(62)).toBe(4)
    expect(() => qrVersionFor(107)).toThrow()
  })

  it('رابط البطاقة يتقرا من جديد بكلّ قناع من الثمانية، والقناع المختار زادة', () => {
    const texts = [
      'https://www.allabina.site/ar/carte-labina/v/AbCdEfGhIjKlMnOp',
      'https://www.allabina.site/fr/carte-labina/v/x_y-Z0123456789a',
      'A',
      'بطاقة اللّبنة',
      'LB-00001',
      'x'.repeat(106),
    ]
    for (const text of texts) {
      for (let mask = 0; mask < 8; mask++) expect(readQr(qrMatrix(text, mask))).toBe(text)
      expect(readQr(qrMatrix(text))).toBe(text)
    }
  })

  it('رابط البطاقة (60 حرف) = النسخة 4: 33 مربّع', () => {
    const m = qrMatrix('https://www.allabina.site/ar/carte-labina/v/AbCdEfGhIjKlMnOp')
    expect(m.length).toBe(33)
    expect(m.every((row) => row.length === 33)).toBe(true)
  })

  it('مسار SVG: كلّ سطر أكحل مستطيل، بهامش 4 مربّعات', () => {
    expect(qrPath([[true, true, false, true]], 4)).toBe('M4 4h2v1h-2zM7 4h1v1h-1z')
    expect(qrPath([[false]], 0)).toBe('')
  })
})
