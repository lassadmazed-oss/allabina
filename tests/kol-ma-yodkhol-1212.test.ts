import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * «اختار كلّ ما يدخل دارك» (Saif، 12/12/2026: «change anything that says تشطيبات, the one اختار تشطيباتك»، والزرّ
 * «اختار التشطيبات» زادة، والفرنسية «tout ce qui entre chez moi / vous»). الكلمة التقنية «التشطيب» (مرحلة الأشغال،
 * مستوى التشطيب في الحاسبة) تقعد.
 */
const K = 'كلّ ما يدخل دارك'
const read = (p: string) => readFileSync(p, 'utf8')
const SOURCES = [
  'lib/i18n/ar.ts',
  'lib/i18n/fr.ts',
  'lib/i18n/v4/espaces.ts',
  'app/[locale]/methodes/page.tsx',
  'app/[locale]/presentation/page.tsx',
  'components/ds/home/HomeMiddle.tsx',
  'public/presentations/client-ar.html',
  'public/presentations/client.html',
]

describe('«اختار كلّ ما يدخل دارك» عوض «اختار التشطيبات / تشطيباتك»', () => {
  it('حتّى نصّ يبان ما يقول «اختار التشطيبات» ولا «تشطيباتك»', () => {
    for (const p of SOURCES) {
      const visible = read(p).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n')
      expect(visible, p).not.toMatch(/اختار التشطيبات|اختر التشطيبات|تشطيباتك|تختار التشطيبات|تختار التشطيب والمعماري/)
      expect(visible, p).not.toMatch(/Choisir (mes|les) finitions|Choisissez (vos|les) finitions|choisir (vos|les) finitions|choisissez vos finitions|Sélectionnez vos finitions/)
    }
  })
  it('الأزرار والعناوين بالعربي', () => {
    expect(ar.build.chooseFinishes).toBe(`اختار ${K}`)
    expect(ar.journey.nextChoices).toBe(`اختار ${K}`)
    expect(ar.v4espaces.cx.fin.pick).toBe(`اختار ${K}`)
    expect(ar.v4espaces.cx.fin.forTitle).toBe(`اختار ${K} لـ {ref}`)
    expect(ar.v4espaces.cx.hints.noChoices).toBe(`اختار ${K}`)
  })
  it('وبالفرنسي', () => {
    expect(fr.build.chooseFinishes).toBe('Choisir tout ce qui entre chez moi')
    expect(fr.v4espaces.cx.fin.pick).toBe('Choisir tout ce qui entre chez moi')
    expect(fr.v4espaces.cx.fin.forTitle).toBe('Choisir tout ce qui entre chez moi pour {ref}')
    expect(fr.v4espaces.cx.hints.noChoices).toBe('Choisissez tout ce qui entre chez vous')
  })
})
