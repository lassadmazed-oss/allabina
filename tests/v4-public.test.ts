import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { planWantedStart } from '@/lib/ds/plan-start'
import { parseWantedStart } from '@/lib/wanted-start'
import { PHOTOS, photoFile, type PhotoName } from '@/components/ds/v4/photos'
import { NEW_PROJECT_QUERY, resumeTarget } from '@/lib/ds/journey-resume'
import { HINT_COOKIE, SHORT_SESSION_COOKIE, hintOptions, isSessionCookie, sessionOnly, wantsShortSession } from '@/lib/ds/remember'
import { SESSION_COOKIE_OPTIONS } from '@/lib/session-cookie'

/**
 * V4، المسار 1 (الصفحات العمومية): اللي لازم يقعد صحيح في كلّ صفحة تتعاود تتبنى.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const form = (entries: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(entries)) f.set(k, v)
  return f
}

describe('«خلّيني داخل في الجهاز هذا» (الدخول)', () => {
  it('محلولة = تقعد كيما قبل؛ منحّية = جلسة المتصفّح برك', () => {
    expect(wantsShortSession(form({ remember_shown: '1', remember: 'on' }))).toBe(false)
    expect(wantsShortSession(form({ remember_shown: '1' }))).toBe(true)
    // فورمولار قديم (بلا الخانة): ما يتبدّل شيء
    expect(wantsShortSession(form({}))).toBe(false)
  })

  it('كعكة الجلسة وقطعها، وبلا مدّة', () => {
    expect(isSessionCookie('labina-session')).toBe(true)
    expect(isSessionCookie('labina-session.0')).toBe(true)
    expect(isSessionCookie('labina-session-x')).toBe(false)
    expect(isSessionCookie(SHORT_SESSION_COOKIE)).toBe(false)
    const { name: _n, ...base } = SESSION_COOKIE_OPTIONS
    const out = sessionOnly({ ...base, maxAge: 400 * 86400, expires: new Date() })
    expect(out).not.toHaveProperty('maxAge')
    expect(out).not.toHaveProperty('expires')
    expect(out).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/' })
  })

  it('الخانة في الفورمولار، محلولة افتراضياً، والدخول نفسو ما تبدّلش', () => {
    const f = read('components/ds/auth/LoginFormDs.tsx')
    expect(f).toContain('<input type="hidden" name="remember_shown" value="1" />')
    expect(f).toContain('<input type="checkbox" name="remember" defaultChecked />')
    const a = read('lib/ds/login-action.ts')
    expect(a).toContain('return await loginAction(prev, form)')
    expect(a).toContain('throw error')
  })

  it('الدخول يحطّ علامة «عندو حساب» بنفسو (Next يرمي كعكات الصفحة اللي بعد العملية)، بنفس خصائص الـmiddleware', () => {
    expect(HINT_COOKIE).toBe('labina-hint')
    expect(hintOptions(false)).toMatchObject({ path: '/', sameSite: 'lax', httpOnly: false, maxAge: 60 * 60 * 24 * 30 })
    expect(hintOptions(true)).not.toHaveProperty('maxAge')
    expect(hintOptions(true)).toMatchObject({ path: '/', httpOnly: false })
    expect(read('lib/ds/login-action.ts')).toContain("store.set(HINT_COOKIE, '1', hintOptions(short))")
    // نفس العلامة اللي يحطّها الـmiddleware (withHint): كان تتبدّل غادي، تتبدّل هنا زادة
    expect(read('middleware.ts')).toContain("response.cookies.set(ACCOUNT_HINT_COOKIE, '1', { path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production', httpOnly: false, maxAge: 60 * 60 * 24 * 30 })")
  })
})

describe('لبنات V4 (components/ds/v4)', () => {
  it('كلّ تصويرة في PHOTOS موجودة بكلّ عروضها (webp، وavif وين مكتوب)', () => {
    for (const [name, p] of Object.entries(PHOTOS)) {
      for (const w of p.widths) {
        expect(existsSync(`public${photoFile(name as PhotoName, w, 'webp')}`), `${name}-${w}.webp`).toBe(true)
        if (p.avif) expect(existsSync(`public${photoFile(name as PhotoName, w, 'avif')}`), `${name}-${w}.avif`).toBe(true)
      }
    }
  })

  it('«ما لقيناهاش» بسيطة بلا تصاور و«ممنوع» شاشة «باب» بالتصويرة: زرّ رئيسي واحد، وبلا جلسة في الخادم', () => {
    const nf = read('components/ds/v4/NotFoundV4.tsx')
    expect(nf.split('btn btn-primary').length - 1).toBe(1)
    // صاحب المشروع 09/12: «simpler, no images, we need to save energy» — لا تصويرة، لا أيقونة 3D، والأبواب روابط كلام
    expect(nf).not.toMatch(/<Photo|<TileGrid|<DoorScreen|Ic3d/)
    expect(nf).toContain('{doorTiles(locale, x.doors).map((d) => (')
    // الشريحة (32 KB) في قطعة وحدها، تتحمّل كي الرابط المكسور تحت قسم عمومي برك؛ ولا في not-found.tsx (يتبعث مع كلّ صفحة)
    expect(nf).toContain("dynamic(() => import('@/components/ds/parts').then((m) => m.DsSprite))")
    expect(nf).toContain('{isPublicPath(pathname) && <LazySprite />}')
    expect(read('app/[locale]/not-found.tsx')).not.toContain('DsSprite')
    const forbidden = read('app/[locale]/interdit/page.tsx')
    expect(forbidden).toContain('photo="phase-structure"')
    expect(forbidden).not.toMatch(/getSession|cookies\(|headers\(/)
  })
})

describe('«المسار المسكّر» (أمر صاحب المشروع، 07/12): الأجوبة تقعد، و«ابدأ مشروعك» يكمّل', () => {
  it('«ابدأ مشروعك» يرجع للخطوة الجاية اللي ما كمّلهاش، موش من الصفر', () => {
    const send = '/ar/client/demandes/nouvelle?travaux=construction&projet=1'
    expect(resumeTarget('ar', { who: 'citizen', draft: { work_kind: 'construction', details_confirmed: true, picks: 0 }, carried: false })).toBe(send)
    expect(resumeTarget('ar', { who: 'citizen', draft: { work_kind: 'construction', details_confirmed: true, picks: 3 }, carried: false })).toBe(send)
    expect(resumeTarget('ar', { who: 'citizen', draft: { work_kind: 'amenagement', details_confirmed: true, picks: 2 }, carried: false })).toBe('/ar/client/projet')
    expect(resumeTarget('ar', { who: 'citizen', draft: { work_kind: 'construction', details_confirmed: false, picks: 2 }, carried: false })).toBe('/ar/client/projet')
    expect(resumeTarget('fr', { who: 'citizen', draft: null, carried: true })).toBe('/fr/client/projet')
    // لوحة فارغة بلا دار، ولّا ما عندو شيء: البداية العادية
    expect(resumeTarget('ar', { who: 'citizen', draft: { work_kind: 'construction', details_confirmed: false, picks: 0 }, carried: false })).toBeNull()
    expect(resumeTarget('ar', { who: 'citizen', draft: null, carried: false })).toBeNull()
    expect(resumeTarget('ar', { who: 'visitor', carried: true, picks: 0 })).toBe('/ar/projet')
    expect(resumeTarget('ar', { who: 'visitor', carried: false, picks: 4 })).toBe('/ar/projet')
    expect(resumeTarget('ar', { who: 'visitor', carried: false, picks: 0 })).toBeNull()
    expect(resumeTarget('ar', { who: 'other' })).toBeNull()
  })

  it('الصفحة «/commencer/suite» تحوّل ولّا ترسم البداية، و«مشروع آخر» ديما للبداية', () => {
    const page = read('app/[locale]/commencer/suite/page.tsx')
    expect(page).toContain('if (target) redirect(target)')
    expect(page).toContain('<StartView locale={locale} sp={{}} session={session} />')
    expect(page).toContain('robots: { index: false, follow: false }')
    expect(NEW_PROJECT_QUERY).toBe('nouveau=1')
    // روابط «نوع آخر / مشروع آخر / احسب دارك»: البداية ديما (ما يرجعوش لـ«كمّل»)
    const sim = read('app/[locale]/simulateur/simulateur-view.tsx')
    expect(sim).toContain('const startNew = `${start}?${NEW_PROJECT_QUERY}`')
    expect(sim).not.toMatch(/href=\{start\}|href: start\b|startHref=\{start\}/)
    expect(read('app/[locale]/projet/page.tsx')).toContain('href={`/${locale}/commencer?${NEW_PROJECT_QUERY}`}')
    const plan = read('components/ds/wizard/PlanWizard.tsx')
    expect(plan).toContain('const startNew = `${path}?${NEW_PROJECT_QUERY}`')
    expect(plan).not.toMatch(/href=\{path\}|href: path\b/)
    const choix = read('app/[locale]/choix/choix-view.tsx')
    expect(choix).toContain('const startHouse = `/${locale}/commencer?${NEW_PROJECT_QUERY}`')
    expect(choix).not.toContain('href={`/${locale}/commencer`}')
  })

  it('«مشروعك»: دار بلا قطع توصل لـ«ابعثلنا» بداره في العنوان (التسجيل ما يفتحش لوحة بلا قطع)', () => {
    const page = read('app/[locale]/projet/page.tsx')
    expect(page).toMatch(/board\.lines\.length > 0\s*\?\s*`\/\$\{locale\}\/client\/demandes\/nouvelle\?travaux=construction&projet=1`\s*:\s*`\/\$\{locale\}\/client\/demandes\/nouvelle\?\$\{sendQuery\(house\)\}`/)
  })

  it('«مشروعك»: دار محسوبة بلا قطع تبان باللوحة (دارو، مجموعها، «ابعثلنا») — موش «ما اخترت شي» (08/12/2026)', () => {
    // «ابدأ مشروعك» يرجّع الزائر اللي حسب دارو لـ/projet: كانت تورّيلو الصفحة الفارغة وتنسى دارو
    expect(read('app/[locale]/projet/page.tsx')).toContain('if (session || (board.lines.length === 0 && !house)) {')
    // واللوحة ما تورّيش قائمة «اختياراتي» فارغة
    expect(read('components/ds/v4/BoardV4.tsx')).toMatch(/\{lines\.length > 0 && \(\s*<section className="v4-sec" aria-labelledby="pj-picks">/)
    // واجهة هي آخر قسم: الفوتر (margin-top: -40px) ما يغطّيش آخر سطر
    expect(read('styles/ds-v4.css')).toContain(':where(.ds) main > .v4-hero:last-child .v4-hero-in { padding-bottom: 80px; }')
  })

  it('أجوبة المعالجين في localStorage 30 يوم (sessionStorage تتمسح كي تتسكّر الصفحة)', () => {
    for (const f of ['components/ds/wizard/SimWizard.tsx', 'components/ds/wizard/PlanWizard.tsx']) {
      const src = read(f)
      expect(src, f).not.toContain('sessionStorage')
      expect(src, f).toMatch(/import \{ forgetWizard,[^}]*\breadWizard,[^}]*\bwriteWizard \} from '@\/lib\/ds\/wizard-memory'/)
    }
  })
})

describe('«وقتاش تحبّ تبدا؟» يوصل لـ«ابعثلنا» (الحلقة المسكّرة، 08/12/2026)', () => {
  const now = new Date('2026-12-15T12:00:00Z')
  it('في أقرب وقت = هذا الشهر، 3 شهور = +3، 6 شهور = +6، «مازلت نخمّم» = بلا تاريخ', () => {
    expect(['now', 'm3', 'm6', 'later', '', 'x'].map((v) => planWantedStart(v, now))).toEqual(['2026-12', '2027-03', '2027-06', null, null, null])
    // نفس الصيغة اللي يقبلها «ابعثلنا» (lib/wanted-start.ts)
    for (const v of ['now', 'm3', 'm6']) expect(parseWantedStart(planWantedStart(v, now), now)).toMatch(/^\d{4}-\d{2}-01$/)
  })
  it('المعالج يحطّو في رابط «ابعثلنا» مع البقيّة (carry)', () => {
    const src = read('components/ds/wizard/PlanWizard.tsx')
    expect(src).toMatch(/const month = planWantedStart\(s\.start\)\s+if \(month\) q\.set\('wanted_start', month\)/)
    expect(src).toContain("const target = `/${locale}/client/demandes/nouvelle?${new URLSearchParams([['travaux', kind], ...carry(), ['note', note()]]).toString()}`")
  })
})
