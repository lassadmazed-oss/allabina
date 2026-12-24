import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PLAN_SEED_IGNORE, SIM_SEED_IGNORE, wizardSeed, wizardSeedOf } from '@/lib/ds/wizard-memory'

/**
 * سيف 22/12/2026: «i changed the language i lost all my progress … make sure I don't lose any data in the simulator».
 * المحاكي اللي يتحلّ بأجوبة في العنوان (الحاسبة في الصفحة الأولى ?…&edit=1، نموذج، «بدّل») كان ياخذ أجوبة العنوان ديما:
 * تبديل اللغة ولّا إعادة التحميل يرجّعو للسؤال الأوّل باللي كان في الرابط، وكلّ ما بدّل الزائر من بعد يضيع.
 * توّا الذاكرة تتحفظ مع بصمة العنوان: نفس البصمة (اللغة الأخرى، إعادة التحميل) = الأجوبة المحفوظة ترجع كلّها والسؤال
 * اللي وقف فيه؛ رابط بأجوبة أخرى = أجوبتو هي اللي تبدا (كيف قبل).
 */
const read = (f: string) => readFileSync(f, 'utf8')

describe('بصمة العنوان (lib/ds/wizard-memory.ts)', () => {
  const link = '?kind=construction&type=villa&area=150&floors=1&stage=fini&method=bloc&edit=1'

  it('نفس الأجوبة = نفس البصمة، مهما كان الترتيب والترميز و«بدّل» والعرض', () => {
    const a = wizardSeed(link, SIM_SEED_IGNORE)
    expect(a).toBe('area=150&floors=1&kind=construction&method=bloc&stage=fini&type=villa')
    expect(wizardSeed('kind=construction&method=bloc&type=villa&floors=1&stage=fini&area=150', SIM_SEED_IGNORE)).toBe(a)
    expect(wizardSeed(`${link}&offre=bloc`, SIM_SEED_IGNORE)).toBe(a)
    // المدينة بالعربي: «+» ولّا «%20» نفس الشيء
    expect(wizardSeed('ville=%D9%82%D8%B5%D9%88%D8%B1+%D8%A7%D9%84%D8%B3%D8%A7%D9%81')).toBe(wizardSeed('ville=%D9%82%D8%B5%D9%88%D8%B1%20%D8%A7%D9%84%D8%B3%D8%A7%D9%81'))
    // صفحة في قيمة (next=/ar/…): اللغة ما تبدّلش البصمة، كيما LangLink يبدّلها
    expect(wizardSeed('next=/ar/projet')).toBe(wizardSeed('next=/fr/projet'))
  })

  it('أجوبة أخرى = بصمة أخرى', () => {
    expect(wizardSeed(link, SIM_SEED_IGNORE)).not.toBe(wizardSeed(link.replace('area=150', 'area=200'), SIM_SEED_IGNORE))
    expect(wizardSeed('?type=extension&gov=51', PLAN_SEED_IGNORE)).not.toBe(wizardSeed('?type=extension&gov=53', PLAN_SEED_IGNORE))
  })

  it('الخادم (searchParams) والمتصفّح (العنوان) يعطيو نفس البصمة', () => {
    const sp = { kind: 'construction', type: 'villa', area: '150', floors: '1', stage: 'fini', method: 'bloc', edit: '1', empty: undefined }
    expect(wizardSeedOf(sp, SIM_SEED_IGNORE)).toBe(wizardSeed(link, SIM_SEED_IGNORE))
    expect(wizardSeedOf({ type: 'extension', ville: 'قصور الساف', etape: 'recap' }, PLAN_SEED_IGNORE)).toBe(wizardSeed('type=extension&ville=%D9%82%D8%B5%D9%88%D8%B1+%D8%A7%D9%84%D8%B3%D8%A7%D9%81', PLAN_SEED_IGNORE))
    expect(SIM_SEED_IGNORE).toEqual(['edit', 'offre'])
    expect(PLAN_SEED_IGNORE).toEqual(['etape'])
  })
})

describe('المحاكي ما يضيّعش الأجوبة كي تتبدّل اللغة', () => {
  const sim = read('components/ds/wizard/SimWizard.tsx')
  const view = read('app/[locale]/simulateur/simulateur-view.tsx')

  it('الرجوع للذاكرة: ديما كي العنوان فارغ، وكي البصمة هي هي', () => {
    expect(sim).not.toMatch(/restored\.current = true\s*\n\s*if \(!fresh\) return/)
    expect(sim).toContain('if (!fresh && saved.seed !== seed) return')
    expect(sim).toContain('fac: fac ?? undefined, seed })')
    // البصمة من الخادم، موش من العنوان في المتصفّح (Next يبدّلو بعد)
    expect(view).toContain('seed={wizardSeedOf(sp, SIM_SEED_IGNORE)}')
    expect(view).toContain("import { SIM_SEED_IGNORE, wizardSeedOf } from '@/lib/ds/wizard-memory'")
  })

  it('السؤال، الطريقة، المسبح والخلاص يرجعو زادة', () => {
    for (const k of ['setStep(saved.step)', 'setPool(', 'setPay(', 'setFac(']) expect(sim, k).toContain(k)
  })
})

describe('«ديفي على البلان» زادة', () => {
  const plan = read('components/ds/wizard/PlanWizard.tsx')
  const start = read('app/[locale]/commencer/commencer-view.tsx')

  it('البصمة تتبع «الملخّص»، والرجوع مرّة وحدة (الكتابة الأولى ما تمسحش اللي باش يرجع)', () => {
    expect(plan).toContain('if (!fresh && saved.seed !== seed) return')
    expect(plan).toContain('here.current = wizardSeed(q.toString(), PLAN_SEED_IGNORE)')
    expect(plan).toContain('if (restored.current) writeWizard(KEY, { s, step, done, seed: here.current })')
    expect(plan).toMatch(/if \(restored\.current\) return\s*\n\s*restored\.current = true/)
    expect(start).toContain('seed={wizardSeedOf(sp, PLAN_SEED_IGNORE)}')
  })
})
