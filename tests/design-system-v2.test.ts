import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (p: string) => readFileSync(p, 'utf8')

describe('تطبيق الهوية الموحّدة 60/30/10 + التصغير التلقائي + اقتراحي + مهام بالكعبة', () => {
  it('الألوان الموحّدة وإصلاح السهم المزدوج وتحديد الخطوة 4 في globals.css', () => {
    const css = read('app/globals.css')
    // ألوان التصميم الجديد (06/12/2026، allabina-desing): الأرضية #F7F5EF، الفحمي #14171A، الأصفر #F6C324
    expect(css).toContain('--color-ground: #f7f5ef;')
    expect(css).toContain('--color-ink: #14171a;')
    expect(css).toContain('--color-surface: #ffffff;')
    expect(css).toContain('--color-gold-light: #f6c324;')
    expect(css).toContain('appearance: none !important;')
    expect(css).toContain('.sim-choice-on')
  })

  it('إصلاح زرّ التالي (Step 3 -> Step 4) بمفتاح مستقلّ في StepForm وHasibaForm', () => {
    const sf = read('components/StepForm.tsx')
    const hf = read('components/HasibaForm.tsx')
    expect(sf).toContain('key="wiz-next"')
    expect(sf).toContain('key="wiz-submit"')
    expect(hf).toContain('key="hasiba-next"')
    expect(hf).toContain('key="hasiba-submit"')
    expect(hf).toContain('sim-choice-on')
  })

  it('التصغير التلقائي للصور مفعّل عالمياً في UploadLimit مع احترام data-own-size', () => {
    const ul = read('components/UploadLimit.tsx')
    expect(ul).toContain("import { shrink } from '@/lib/photo-shrink'")
    expect(ul).toContain('compressImageFile')
    expect(ul).toContain('OWN_SIZE_ATTRIBUTE')
  })

  it('«اقتراحي وتجربتي» مربوطة في فضاء الحريف وفي المونتاج مع ترحيلة الإضافة فقط', () => {
    expect(existsSync('supabase/migrations/20270329090000_iqtirahi.sql')).toBe(true)
    // order F (07/12): «اقتراحي وتجربتي» left the first screen; its page is one tap from the home («⋯») and under «حسابي»
    const cit = read('app/[locale]/citoyen/(espace)/avis/page.tsx')
    const mon = read('app/[locale]/admin/montage/page.tsx')
    expect(cit).toContain('<IqtirahiCard')
    expect(read('app/[locale]/citoyen/(espace)/page.tsx')).toContain("{ id: 'more-voice', href: `${base}/avis`, label: d.doors.voice }")
    expect(read('app/[locale]/citoyen/(espace)/layout.tsx')).toContain('also: [`${base}/avis`]')
    expect(mon).toContain('id="montage-iqtirahi"')
    expect(ar.iqtirahi.title).toBeTruthy()
    expect(fr.iqtirahi.title).toBeTruthy()
  })

  it('شريط توزيع المهام بالكعبة مركّب في بطاقة صلاحيات الشخص وباللغتين', () => {
    const page = read('app/[locale]/admin/utilisateurs/[id]/page.tsx')
    expect(page).toContain('<TaskPresetPicker formId="rights-form"')
    const keys = ['photo', 'montage', 'commercial', 'khlas', 'needs', 'report', 'purchases', 'devis'] as const
    for (const k of keys) {
      expect(ar.rights.taskPresets.items[k], `ar.${k}`).toBeTruthy()
      expect(fr.rights.taskPresets.items[k], `fr.${k}`).toBeTruthy()
    }
  })
})
