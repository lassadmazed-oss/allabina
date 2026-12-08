import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HASIBA_DEFAULTS, computeHasiba } from '@/lib/hasiba'
import { METHOD_ORIGINAL } from '@/lib/ds/methods-original'

/**
 * البناء بالبلوك أقلّ بـ7 % — صاحب المشروع (08/12/2026): «أقل بالبلوك أقل ب7%». على الأشغال الكبرى برك (الهيكل في
 * الحاسبة)، كيما قالها على الـ15 %: «الباقي الكلّ كيف كيف».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const migration = read('supabase/migrations/20270411090000_bloc_moins_7.sql')
const before = read('supabase/migrations/20270319090000_bloc_meme_cout.sql')

describe('القاعدة: البلوك 7', () => {
  it('الترحيل يحطّ 7 للبلوك برك، وما يمسّش ربح الوقت', () => {
    expect(migration).toMatch(/update construction_methods set\s+discount_rate = 7,/)
    expect(migration.trim().endsWith("where code = 'bloc';")).toBe(true)
    expect(migration).not.toMatch(/duration_gain_rate/)
  })

  it('جملة «بنفس كلفة البناء التقليدي» تتبدّل، وهي بالضبط اللي كتبها الترحيل القديم — والنسخة الأصلية في الكود نفس الجملة الجديدة', () => {
    for (const [old, now] of [
      ['الإنجاز أسرع، بنفس كلفة البناء التقليدي.', 'الإنجاز أسرع، والأشغال الكبرى أقلّ كلفة من البناء التقليدي.'],
      ['L’exécution est plus rapide, pour le même coût que la construction traditionnelle.', 'L’exécution est plus rapide, et le gros œuvre coûte moins cher que la construction traditionnelle.'],
    ]) {
      expect(before, old).toContain(`'${old}')`)
      expect(migration).toContain(`'${old}', '${now}'`)
    }
    const bloc = METHOD_ORIGINAL.bloc
    expect(bloc.principle_ar.endsWith('الإنجاز أسرع، والأشغال الكبرى أقلّ كلفة من البناء التقليدي.')).toBe(true)
    expect(bloc.principle_fr.endsWith('L’exécution est plus rapide, et le gros œuvre coûte moins cher que la construction traditionnelle.')).toBe(true)
  })
})

describe('الحاسبة: النسبة على الهيكل برك', () => {
  const house = { ...HASIBA_DEFAULTS.defaults, area: 120, floors: 1, wilaya: '61' }
  const plain = computeHasiba(house, HASIBA_DEFAULTS, 19)
  const bloc = computeHasiba(house, HASIBA_DEFAULTS, 19, 7)

  it('الهيكل ناقص 7 % بالضبط، والتجهيز والتشطيب كيف كيف', () => {
    expect(bloc.ht.p1).toBeCloseTo(plain.ht.p1 * 0.93, 2)
    expect(bloc.ttc.p1).toBeCloseTo(plain.ttc.p1 * 0.93, 2)
    expect([bloc.ht.p2, bloc.ht.p3, bloc.ttc.p2, bloc.ttc.p3]).toEqual([plain.ht.p2, plain.ht.p3, plain.ttc.p2, plain.ttc.p3])
    expect(bloc.quantities).toEqual(plain.quantities)
    expect(bloc.months).toEqual(plain.months)
  })

  it('بلا نسبة (ولّا نسبة مكسورة) = التقليدي بالضبط', () => {
    expect(computeHasiba(house, HASIBA_DEFAULTS, 19, 0)).toEqual(plain)
    expect(computeHasiba(house, HASIBA_DEFAULTS, 19, Number.NaN)).toEqual(plain)
  })

  it('الخادم والمتصفّح يعطيو نفس الرقم: runSimulation والمعالج يعدّيو نسبة الطريقة', () => {
    expect(read('lib/simulator-data.ts')).toContain('computeHasiba(hInput, params, config.settings.vat_rate, rate)')
    expect(read('components/ds/wizard/SimWizard.tsx')).toContain('hasiba.params, vatRate, methodRate)')
    expect(read('app/[locale]/simulateur/simulateur-view.tsx')).toContain('rate: x.discount_rate,')
  })
})
