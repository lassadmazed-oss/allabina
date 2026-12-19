import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { calculatorMethods, DEFAULT_METHOD, pickMethod } from '@/lib/construction'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (p: string) => readFileSync(p, 'utf8')

/**
 * سيف 18/12/2026: «remove the البناء بالبلوك from the simulator completely» — الحاسبة والمحاكي بالبناء التقليدي برك،
 * والبلوك يقعد في «المنزل الاقتصادي السريع». عنوان الحاسبة «نحسبوها قبل ما نبنيوها»، والواجهة
 * «اللّبِنة — حجر الأساس لحياة تدوم.».
 */
const METHODS = [
  { code: 'traditionnel', is_active: true },
  { code: 'bloc', is_active: true },
]

describe('الحاسبة والمحاكي بالبناء التقليدي برك', () => {
  it('calculatorMethods ما يخلّي كان التقليدي، ورابط فيه البلوك يرجع للتقليدي', () => {
    expect(calculatorMethods(METHODS).map((m) => m.code)).toEqual([DEFAULT_METHOD])
    expect(pickMethod(calculatorMethods(METHODS), 'bloc')?.code).toBe('traditionnel')
    // التقليدي مسكّر من الإدارة: حتّى طريقة، موش البلوك في بلاصتو
    expect(pickMethod(calculatorMethods([{ code: 'traditionnel', is_active: false }, { code: 'bloc', is_active: true }]), 'bloc')).toBeNull()
  })

  it('الحاسبة في الصفحة الأولى: بلا «كيفاش تتبنى؟» وبلا اختيار طريقة', () => {
    const calc = read('components/ds/home/HomeCalc.tsx')
    expect(calc).not.toContain("L('كيفاش تتبنى؟'")
    expect(calc).not.toContain('methods.map')
    expect(calc).not.toContain('setMethod')
    expect(read('app/[locale]/page.tsx')).toContain('pickMethod(calculatorMethods(methods), ')
  })

  it('المحاكي: البطاقات بالتقليدي برك، وكلّ تقدير جاي من المحاكي يتحسب بالتقليدي وحيوطو', () => {
    const view = read('app/[locale]/simulateur/simulateur-view.tsx')
    expect(view).toContain('calculatorMethods(methods).map((x) => ({')
    expect(view).toContain('pickMethod(calculatorMethods(methods), one(sp.method))')
    const data = read('lib/simulator-data.ts')
    expect(data).toContain('pickMethod(raw.normalOnly ? calculatorMethods(methods) : methods, raw.method)')
    expect(data).toContain('wallsFor(raw.normalOnly ? undefined : raw.choices[HASIBA_KEYS.walls], method?.code, picked.walls)')
    for (const file of [
      'app/[locale]/simulateur/simulateur-view.tsx',
      'app/[locale]/simulateur/imprimer/page.tsx',
      'app/[locale]/simulateur/consultation/page.tsx',
      'app/[locale]/client/(espace)/demandes/nouvelle/page.tsx',
      'lib/actions/consultation.ts',
      'lib/actions/phone-code.ts',
      'lib/estimate-send.ts',
    ])
      expect(read(file), file).toContain('normalOnly: true')
    expect(read('lib/actions/citizen-portal.ts').match(/normalOnly: true/g)).toHaveLength(2)
    // المحاكي القديم (الحاسبة مسكّرة): سؤال بجواب واحد ما يتسألش
    expect(read('components/ds/wizard/SimWizard.tsx')).toContain('{methodOpts.length > 1 && methodQ(')
  })

  it('صفحة النموذج: التقدير بالتقليدي برك', () => {
    expect(read('app/[locale]/modeles/[slug]/page.tsx')).toContain('const methods = calculatorMethods(allMethods)')
  })

  it('البلوك يقعد: /methodes، لوحة الحريف وملفّ المشروع ما يمسّهمش القيد', () => {
    expect(read('app/[locale]/methodes/page.tsx')).not.toContain('calculatorMethods')
    expect(read('app/[locale]/methodes/page.tsx')).not.toContain('normalOnly')
    expect(read('lib/actions/board.ts')).not.toContain('normalOnly')
    expect(read('app/[locale]/client/(espace)/projet/page.tsx')).not.toContain('calculatorMethods')
  })
})

describe('الشعارين في بلايصهم', () => {
  it('عنوان الحاسبة «نحسبوها قبل ما نبنيوها» والكلمة الأخيرة بالأصفر', () => {
    const calc = read('components/ds/home/HomeCalc.tsx')
    expect(calc).toContain(`{L('نحسبوها قبل ما', 'On chiffre avant de')} <span className="hc-hl">{L('نبنيوها', 'construire')}</span>`)
    expect(calc).not.toContain('احسب دارك في دقيقة')
    expect(read('styles/ds-home-calc.css')).toContain('.hc-hl {')
  })

  // سيف 19/12/2026: الواجهة واسم الموقع ولّاو «اللّبِنة / نبني للحياة.» (Al-Labina / Construire pour la vie.)
  it('الواجهة: «اللّبِنة / نبني للحياة.» و«Al-Labina / Construire pour la vie.»', () => {
    const top = read('components/ds/home/HomeTop.tsx')
    const hero = top.slice(top.indexOf('<h1 className="hero-title"'), top.indexOf('</h1>'))
    for (const piece of ['<span>اللّبِنة</span>', '<span>نبني للحياة.</span>', '<span>Al-Labina</span>', '<span>Construire pour la vie.</span>'])
      expect(hero, piece).toContain(piece)
    expect(hero).not.toContain('نحسبوها')
    expect(hero).not.toContain('حجر الأساس')
    expect(`${ar.accueil.heroTitle} ${ar.accueil.heroTitleHl}.`).toBe('اللّبِنة نبني للحياة.')
    expect(`${fr.accueil.heroTitle} ${fr.accueil.heroTitleHl}.`).toBe('Al-Labina Construire pour la vie.')
  })

  it('اسم الموقع في Google وفوق الصفحة: «نبني للحياة» (سيف 19/12/2026)', () => {
    expect(ar.tagline).toBe('نبني للحياة')
    expect(fr.tagline).toBe('Construire pour la vie')
    expect(read('app/[locale]/layout.tsx')).toContain('title: { default: `${t.brand} — ${t.tagline}`')
  })
})
