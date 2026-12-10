import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { EQUIPE } from '@/lib/i18n/esp-equipe'
import { TACHE_KEYS } from '@/lib/tache'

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
    // speed 10/12/2026: the old simulator form's rules moved to styles/v4/sim-legacy.css
    expect(read('styles/v4/sim-legacy.css')).toContain('.sim-choice-on')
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
    // owner, 08/12/2026 23:15 («remove this»): gone from the client space; the old address lands on «مشروعي», nothing
    // links to it, and what was already sent stays for the team (montage)
    expect(cit).toContain('redirect(')
    expect(cit).not.toContain('IqtirahiCard')
    expect(existsSync('components/IqtirahiCard.tsx')).toBe(false)
    expect(read('components/espaces/client/ProjectsHome.tsx')).not.toContain('/avis')
    expect(read('app/[locale]/citoyen/(espace)/layout.tsx')).not.toContain('/avis')
    expect(mon).toContain('id="montage-iqtirahi"')
    expect(ar.iqtirahi.title).toBeTruthy()
    expect(fr.iqtirahi.title).toBeTruthy()
  })

  it('«المهام بالكعبة» (T0) مركّبة في بطاقة الشخص وباللغتين — تزيد المهام برك، ما تمسّش الصلاحيات (07/12/2026)', () => {
    const page = read('app/[locale]/admin/utilisateurs/[id]/page.tsx')
    expect(page).toContain('<TaskPanel')
    expect(page).not.toContain('TaskPresetPicker')
    expect(existsSync('components/TaskPresetPicker.tsx')).toBe(false)
    for (const dict of [EQUIPE.ar, EQUIPE.fr]) for (const k of TACHE_KEYS) expect(dict.tasks[k].label, k).toBeTruthy()
  })
})
