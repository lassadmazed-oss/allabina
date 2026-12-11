import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { amountWords } from '@/lib/amount-words'
import { rangeWords } from '@/lib/ds/copy'
import { parsePrice } from '@/lib/ds/prix'

/**
 * 11/12/2026 («كمّل لوّج على حاجات أخرى ما تركبش»): «من اثنان وثلاثون ديناراً إلى خمسون ديناراً» في مرصد الأسوام ومراحل البناء.
 * بعد «من» و«إلى» العدد مجرور: المثنّى وجمع العقود بالياء، والتمييز المنصوب ما يتبدّلش.
 */
describe('المبلغ بالحروف بعد «من … إلى …»', () => {
  it('المثنّى وجمع العقود بالياء', () => {
    expect(rangeWords(32, 50, 'ar')).toBe('من اثنين وثلاثين ديناراً إلى خمسين ديناراً')
    expect(rangeWords(2750, 3050, 'ar')).toBe('من ألفين وسبعمائة وخمسين ديناراً إلى ثلاثة آلاف وخمسين ديناراً')
    expect(rangeWords(1.35, 2.4, 'ar')).toBe('من دينار واحد وثلاثمائة وخمسين ملّيماً إلى دينارين وأربعمائة ملّيم')
    expect(rangeWords(5400, 7200, 'ar')).toBe('من خمسة آلاف وأربعمائة دينار إلى سبعة آلاف ومائتي دينار')
    expect(rangeWords(195, 235, 'ar')).toBe('من مائة وخمسة وتسعين ديناراً إلى مائتين وخمسة وثلاثين ديناراً')
    expect(rangeWords(200, 2000, 'ar')).toBe('من مائتي دينار إلى ألفي دينار')
    expect(rangeWords(2_000_000, 12_000_000, 'ar')).toBe('من مليوني دينار إلى اثني عشر مليون دينار')
  })

  it('المبلغ وحدو يقعد مرفوع، والفرنسي ما يتبدّلش', () => {
    expect(amountWords(2750, 'ar')).toBe('ألفان وسبعمائة وخمسون ديناراً')
    expect(amountWords(32, 'ar')).toBe('اثنان وثلاثون ديناراً')
    expect(amountWords(32, 'fr', { afterPreposition: true })).toBe(amountWords(32, 'fr'))
    expect(rangeWords(32, 50, 'fr')).toBe('de trente-deux dinars à cinquante dinars')
  })

  it('صفحة النماذج تكتب «من … إلى …» بنفس الطريقة', () => {
    const src = readFileSync('components/ds/modeles/ModelsDs.tsx', 'utf8')
    expect(src).toContain('amountWords(Math.round(v / 1000) * 1000, locale, { afterPreposition: true })')
  })
})

describe('مرصد الأسوام بالملّيم', () => {
  it('«1.35 – 2.40» يولّي «1,350 – 2,400»، والقيمة هي هي', () => {
    expect(parsePrice('بلوك: 1.35 – 2.40 د.ت')).toMatchObject({ amount: '1,350 – 2,400', lo: 1.35, hi: 2.4 })
    expect(parsePrice('13,200 – 14,500 د.ت')).toMatchObject({ amount: '13,200 – 14,500' })
    expect(parsePrice('2 750 – 3 050 د.ت')).toMatchObject({ amount: '2 750 – 3 050', lo: 2750 })
    expect(parsePrice('9 – 25 د.ت (بلاستيك)')).toMatchObject({ amount: '9 – 25' })
    expect(parsePrice('+18 – 25 د.ت/م³').amount).toBe('+18 – 25')
  })
})
