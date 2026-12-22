import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { blocDays, durationOf } from '@/lib/hasiba'
import { DAYS } from '@/lib/maison-eco/houses'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/** سيف 22/12/2026: «اكتب 60 – 90 يوم للبلوك نصف جاهز» — في النتيجة والطباعة والمطلب والتقدير الحيني، من بلاصة وحدة. */
describe('مدّة البلوك نصف جاهز: 60 – 90 يوم', () => {
  const months = { min: 6, max: 8 }
  it('أرضي ولّا بطابق 60 – 90، وبطابقين كيما ديار البلوك', () => {
    expect(blocDays('blocs', 'semi_fini', 1)).toEqual({ min: 60, max: 90 })
    expect(blocDays('blocs', 'semi_fini', 2)).toEqual({ min: DAYS.rdc.min, max: DAYS.r1.max })
    expect(blocDays('blocs', 'semi_fini', 3)).toEqual(DAYS.r2)
  })
  it('التقليدي، ولّا مرحلة أخرى: بالأشهر كيما قبل', () => {
    expect(blocDays('briques', 'semi_fini', 1)).toBeNull()
    expect(blocDays('blocs', 'fini', 1)).toBeNull()
    expect(blocDays('blocs', 'gros_oeuvre', 1)).toBeNull()
    expect(durationOf({ months }, ar.hasiba)).toEqual({ min: 6, max: 8, unit: 'شهر', note: ar.hasiba.durationNote })
  })
  it('اليوم مكتوب بالعربي وبالفرنسي', () => {
    const days = { min: 60, max: 90 }
    expect(durationOf({ months, days }, ar.hasiba).unit).toBe('يوم')
    expect(durationOf({ months, days }, fr.hasiba).unit).toBe('jours')
  })
  it('كلّ صفحة تورّي المدّة تاخذها من durationOf', () => {
    for (const f of ['app/[locale]/simulateur/simulateur-view.tsx', 'app/[locale]/simulateur/imprimer/page.tsx', 'components/HasibaRequestBlock.tsx', 'components/HasibaResult.tsx', 'components/ds/wizard/SimWizard.tsx', 'components/espaces/client/SendAnswers.tsx']) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).toContain('durationOf(')
      expect(src, f).not.toContain('.months.min}')
    }
  })
})
