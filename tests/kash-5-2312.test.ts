import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ecoHero } from '@/components/maison-eco/hero'
import { FACILITE_DEFAULTS, facilitePlan, fullCash, readFacilite, type FaciliteSettings } from '@/lib/facilite'
import { HASIBA_DEFAULTS } from '@/lib/hasiba'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { TAQSIT_TEXTS } from '@/lib/i18n/taqsit'
import { ecoRates, ordinaryRates } from '@/lib/maison-eco/rates'
import { taqsitCards } from '@/lib/taqsit'

/**
 * سيف 23/12/2026: «add remise 5% for full payment كاش». اللي يخلّص الكلّ مرّة وحدة عندو تنقيص 5 % على نفس الأشغال اللي تتقسّط؛
 * السوم العادي والتقسيط ما يتبدّلوش. (المكوّنات tsx ما ترسمش في التستات: نقراو نصّهم.) الأرقام هي اللي في الفيديوات: دار 100 م² بالبلوك، 113 705 ← 108 020.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const pricing = (facilite: FaciliteSettings) => ({ rates: ecoRates(HASIBA_DEFAULTS, 19, -5), ordinary: ordinaryRates(HASIBA_DEFAULTS, 19), vat: 19, facilite })
const none: FaciliteSettings = { ...FACILITE_DEFAULTS, cashOff: 0 }
const plain = (text: string) => text.replace(/[\u2066-\u2069]/g, '').replace(/[\s\u00a0\u202f]+/g, ' ')

describe('الحساب', () => {
  it('5 % بالدينار الصحيح، والتقسيط والسوم العادي كيما هوما', () => {
    expect(fullCash(113_705, FACILITE_DEFAULTS)).toBe(108_020)
    expect(fullCash(108_290, FACILITE_DEFAULTS)).toBe(102_876)
    expect(facilitePlan(113_705, { down: 40, months: 18 }, 0)).toMatchObject({ cash: 113_705, total: 113_705, advance: 45_485, monthly: 3_790, extra: 0 })
    expect(taqsitCards(pricing(FACILITE_DEFAULTS)).map((c) => [c.way, c.cash, c.full])).toEqual([['traditionnel', 108_290, 102_876], ['bloc', 113_705, 108_020]])
  })

  it('صفر، ولّا العرض مسكّر، ولّا بلا سوم ← بلا تنقيص', () => {
    expect(fullCash(113_705, none)).toBeNull()
    expect(fullCash(113_705, { ...FACILITE_DEFAULTS, enabled: false })).toBeNull()
    expect(fullCash(0, FACILITE_DEFAULTS)).toBeNull()
  })

  it('من الإدارة: 0 لـ30، والخربان يرجع للأصل؛ العمود في القاعدة بنفس الحدود', () => {
    expect(readFacilite({ facilite_on: true, facilite_cash_off: 0 }).cashOff).toBe(0)
    expect(readFacilite({ facilite_on: true, facilite_cash_off: 7 }).cashOff).toBe(7)
    expect(readFacilite({ facilite_on: true, facilite_cash_off: 90 }).cashOff).toBe(5)
    const sql = read('supabase/migrations/20270515090000_kash_5.sql')
    expect(sql).toContain('add column if not exists facilite_cash_off smallint not null default 5')
    expect(sql).toContain('between 0 and 30')
    expect(read('lib/simulator-data.ts')).toContain('facilite_cash_off')
    expect(read('app/[locale]/admin/simulateur/page.tsx')).toContain('name="facilite_cash_off"')
    expect(read('lib/actions/simulator.ts')).toContain("count('facilite_cash_off', FACILITE_LIMITS.cashOff.max)")
  })
})

describe('اللي يبان للحريف', () => {
  it('قسم التقسيط: السومين في كلّ كارطة، وما عادش يقول «نفس السوم الحاضر»', () => {
    const board = read('components/ds/home/TaqsitBoard.tsx')
    expect(board).toContain('{c.full !== null && (')
    expect(board).toContain('t.kash(facilite.cashOff)')
    expect(board).toContain("amount(c.full, false, ' TTC')")
    expect(board).toContain('t.same(facilite.cashOff)')
    expect(plain(TAQSIT_TEXTS.ar.kash(5))).toBe('الكلّ كاش، تنقيص 5 %')
    expect(plain(TAQSIT_TEXTS.fr.kash(5))).toBe('Tout au comptant, remise de 5 %')
    expect(plain(TAQSIT_TEXTS.ar.same(5))).toBe('بلا زيادة: مجموع الأقساط هو السوم المكتوب. والكاش مرّة وحدة، تنقيص 5 %.')
    expect(TAQSIT_TEXTS.fr.same(5)).not.toContain('même prix qu’au comptant')
    // بلا تنقيص: كيما كان
    expect(TAQSIT_TEXTS.ar.same(0)).toContain('نفس السوم الحاضر')
  })

  it('الحاسبة ونافذة الدار: سطر الكاش بالمبلغ وحروفو، في العادي وفي التقسيط', () => {
    const note = read('components/FullCashNote.tsx')
    for (const x of ['if (full === null) return null', 't.fullCash(settings.cashOff)', 'amountWords(full, locale)', 't.insteadOf(formatNumber(price))', 't.fullCashScope']) expect(note).toContain(x)
    const panel = read('components/FacilitePanel.tsx')
    expect(panel).toContain('{full !== null && (')
    expect(panel).toContain('{words(full)}')
    expect(read('components/ds/wizard/SimWizard.tsx')).toContain("pay === 'cash' && <FullCashNote")
    expect(read('app/[locale]/simulateur/simulateur-view.tsx')).toContain('id="sim-full-cash"')
    expect(read('components/maison-eco/ui/MaisonEco.tsx')).toContain('<FullCashNote')
    expect(plain(FACILITE_TEXTS.ar.fullCash(5))).toBe('الكلّ كاش مرّة وحدة، تنقيص 5 %')
    // السوم العادي والتقسيط واحد، والكاش أقلّ: ما عادش «حاضر ولّا بالتقسيط» على سوم واحد
    expect(FACILITE_TEXTS.ar.same).toBe('السوم العادي وبالتقسيط')
  })

  it('«دار صحيحة»: المثال فيه السومين (قانون 98-39، الفصل 12)', () => {
    const line = (s: FaciliteSettings) => plain(ecoHero('ar', { rates: pricing(s).rates, vat: 19, facilite: s }).example!.line)
    expect(line(FACILITE_DEFAULTS)).toContain('السوم بالتقسيط 113 705 د.ت TTC، والكلّ كاش 108 020 د.ت (تنقيص 5 %)')
    expect(line(none)).toContain('حاضر ولّا بالتقسيط')
  })

  it('السؤال الجديد في /taqsit، بنفس الشكل في اللغتين', () => {
    expect(TAQSIT_TEXTS.ar.asks.kash(5).a).toContain('مرّة وحدة')
    expect(Object.keys(TAQSIT_TEXTS.ar.asks)).toEqual(Object.keys(TAQSIT_TEXTS.fr.asks))
    expect(Object.keys(FACILITE_TEXTS.ar).sort()).toEqual(Object.keys(FACILITE_TEXTS.fr).sort())
    expect(read('app/[locale]/taqsit/page.tsx')).toContain('x.asks.kash(cashOff)')
  })
})
