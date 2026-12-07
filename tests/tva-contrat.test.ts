import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_CONTRACT_VAT } from '@/lib/project-card'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * سيف، 30/11/2026: «خلّي الأداء الافتراضي متاع العقد يتبدّل من الإدارة». الخانة كانت تبدا بـ19 مكتوبة في الكود؛ توّا
 * تبدا بنسبة الإدارة («إعدادات الديفي»، estimate_settings.vat_rate) — نفس النسبة للديفي الجديد والمحاكي والعقد.
 */

const read = (f: string) => readFileSync(f, 'utf8')

describe('الأداء الافتراضي متاع العقد من الإدارة', () => {
  it('نسبة الإدارة في موديل وحدو، و19 احتياطي برك', () => {
    const vat = read('lib/vat-settings.ts')
    expect(vat).toContain("sb().from('estimate_settings').select('vat_rate').eq('id', true).maybeSingle()")
    expect(vat).toContain('return data && Number.isFinite(v) ? v : DEVIS_VAT_RATE')
    expect(DEFAULT_CONTRACT_VAT).toBe(19)
    expect(read('lib/bordereau-data.ts')).toContain("import { getVatRate } from '@/lib/vat-settings'")
  })

  it('الحفظ: خانة فارغة = نسبة الإدارة', () => {
    const action = read('lib/actions/projects.ts')
    expect(action).toContain('const vatRate = rateRaw ? parseDecimal(rateRaw) : await getVatRate()')
    expect(action).not.toContain('DEFAULT_CONTRACT_VAT')
  })

  it('الخانة: عقد جديد ولّا ما تكتبش يبدا بنسبة الإدارة، والعقد المكتوب يقعد بنسبتو', () => {
    expect(read('components/ProjectForm.tsx')).toContain('defaultValue={inField(values.contract_vat_rate ?? defaultVat)}')
    // V4 (agent 3): the new and edit sheets read the form data in one place
    expect(read('components/admin/projects/queries.ts')).toContain('getActiveStaff(), getVatRate(), getConstructionMethods(false)')
    expect(read('app/[locale]/admin/projets/[id]/page.tsx')).toContain(
      'contract_vat_rate: project.contract_amount === null ? form.defaultVat : Number(project.contract_vat_rate),'
    )
  })

  it('إعدادات الديفي تقول وين تخدم النسبة', () => {
    expect(read('app/[locale]/admin/devis/page.tsx')).toContain('hint={t.estimates.vatSettingHint}')
    expect(ar.estimates.vatSettingHint).toContain('العقد')
    expect(fr.estimates.vatSettingHint).toContain('contrat')
  })
})
