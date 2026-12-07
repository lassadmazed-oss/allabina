import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { tileClasses } from '@/components/ds/realisations/days'

/**
 * نقل التصميم، الدفعة 4 (07/12/2026، صاحب المشروع: «استعمل كلّ تصميم عملتو كيما هو … زيد كان اللي ناقص، واربط
 * الخلفية بنظافة»): الصفحات العمومية الثمانية (الشروط، الخصوصية، اتّصل بنا، كيف تشتغل، من نحن، قصص النجاح وصفحة
 * القصّة) والدخول و«أنشئ حسابك» بخطواتو. هنا اللي لازم يقعد: الحافظة، ربط الخلفية، والحماية كيما كانت.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const PAGES = {
  conditions: 'app/[locale]/conditions/page.tsx',
  privacy: 'app/[locale]/confidentialite/page.tsx',
  contact: 'app/[locale]/contact/page.tsx',
  comment: 'app/[locale]/comment-ca-marche/page.tsx',
  about: 'app/[locale]/presentation/page.tsx',
  stories: 'app/[locale]/realisations/page.tsx',
  story: 'app/[locale]/realisations/[slug]/page.tsx',
  login: 'app/[locale]/connexion/page.tsx',
  door: 'app/[locale]/citoyen/entrer/page.tsx',
  code: 'app/[locale]/citoyen/entrer/code/page.tsx',
  email: 'app/[locale]/citoyen/entrer/email/page.tsx',
}
const AUTH = 'components/ds/auth'
const LOGIN_FORM = read(`${AUTH}/LoginFormDs.tsx`)
const SIGNUP_FORM = read(`${AUTH}/SignupFormDs.tsx`)
const RUNTIME = read(`${AUTH}/AuthRuntime.tsx`)
const ACTION = read('lib/actions/phone-code.ts')

describe('الصفحات العمومية: مخبّية، بلا جلسة، وبستايل التصميم', () => {
  it('الحافظة 5 دقايق، والرأس بلا جلسة (الحساب في المتصفّح)', () => {
    for (const key of ['conditions', 'privacy', 'contact', 'comment', 'about', 'stories'] as const) {
      const src = read(PAGES[key])
      expect(src, key).toContain('export const revalidate = 300')
      expect(src, key).not.toMatch(/getSession\(|cookies\(\)|headers\(\)/)
      expect(src, key).toContain("import '@/styles/ds-b4.css'")
    }
  })

  it('صفحة القصّة ما تتخبّاش (روابط الفيديو الموقّعة تفوت)، أما ما تقراش الجلسة', () => {
    const src = read(PAGES.story)
    expect(src).toContain("export const dynamic = 'force-dynamic'")
    expect(src).toContain('await videoLinks(')
    expect(src).not.toMatch(/getSession\(|cookies\(\)/)
    expect(src).toContain('publicStory(slug)')
  })

  it('اتّصل بنا: كلّ رقم وعنوان من lib/company.ts — لا رقم مكتوب باليد', () => {
    const src = read(PAGES.contact)
    expect(src).toContain("from '@/lib/company'")
    expect(src).toContain('href={companyPhoneHref()}')
    expect(src).not.toMatch(/\b\d{2} \d{3} \d{3}\b/)
  })

  it('من نحن: التصويرة الحقيقية وحدها تتوصف بفريق اللَّبنة', () => {
    const src = read(PAGES.about)
    expect(src).toContain('{TEAM_PHOTO.isTeam ? (')
    expect(src).toContain('alt={t.accueil.teamPhotoAlt}')
  })

  it('قصص النجاح: ترتيب التصاور كيما التصميم (الأولى كبيرة، والصفّ الأخير يتعبّى)', () => {
    expect(tileClasses(1)).toEqual(['rz-ph rz-ph--big'])
    const four = tileClasses(4)
    expect(four[0]).toContain('rz-ph--big')
    expect(four[3]).toContain('rz-ph--wide')
    for (const n of [1, 2, 3, 5, 8, 13]) expect(tileClasses(n)).toHaveLength(n)
  })

  it('كلّ صفحة فيها شيفرتها (Runtime) في ملفّ client وحدو', () => {
    expect(read(PAGES.comment)).toContain('<CommentRuntime')
    expect(read(PAGES.about)).toContain('<PresentationRuntime')
    expect(read(PAGES.stories)).toContain('<RealisationsRuntime')
    expect(read(PAGES.conditions)).toContain('<LegalRuntime')
    expect(read(PAGES.privacy)).toContain('<LegalRuntime')
  })
})

describe('الدخول (connexion.html): نفس الخلفية، نفس الحماية', () => {
  const page = read(PAGES.login)

  it('loginAction كيما قبل: الوجهة في خانة مخفيّة والخادم يتثبّت منها، والغلطات الأربعة', () => {
    expect(LOGIN_FORM).toContain("import { loginAction, type LoginState } from '@/lib/actions/auth'")
    expect(LOGIN_FORM).toContain('{next && <input type="hidden" name="next" value={next} />}')
    expect(page).toContain('next={typeof next === \'string\' ? next : undefined}')
    for (const e of ["state.error === 'unconfirmed'", "state.error === 'suspended'", "state.error === 'too_many'"]) expect(LOGIN_FORM).toContain(e)
    expect(LOGIN_FORM).toContain('<p id="login-error" className="ax-alert ax-alert--bad" role="alert">')
  })

  it('حسابات التجربة على جهاز التطوير وحدو، و«أنت داخل بهذا الحساب» لصاحب الجلسة', () => {
    expect(page).toContain("devLoginEnabled((await headers()).get('host')) ? <DevLogin")
    expect(page).toContain('<AlreadyInDs locale={locale} t={t} session={session} back="connexion"')
    expect(page).not.toMatch(/redirect\(homeOf\(/)
  })

  it('«ادخل بكود SMS» كي يكون الكود محلول برك؛ «نسيتها؟» للاسترجاع الحقيقي بـTurnstile', () => {
    expect(page).toContain('const withCode = (await codeFlow()) !== null')
    expect(page).toMatch(/\{withCode && \(/)
    expect(page).toContain('<form className="ax-form" data-form="reset" action={requestPasswordResetAction}>')
    expect(page.match(/<Turnstile \/>/g)).toHaveLength(1)
    // بلا سكريبت: «نسيتها؟» صفحة الاسترجاع؛ بالسكريبت: الشاشة هنا
    expect(page).toContain('forgotHref={`/${locale}/citoyen/mot-de-passe`}')
  })

  it('الفلاش الطاير متاع الرجوع يتخبّى في إطار التصميم (رجوع واحد)', () => {
    expect(read('styles/ds-b4.css')).toContain('body:has(.ds-c-auth .ax-back) > .no-print.fixed:has(> a[data-back]) { display: none; }')
    expect(read(`${AUTH}/AuthShell.tsx`)).toContain('<BackArrow label=')
  })
})

describe('«أنشئ حسابك» ثمّ الكود ثمّ الإيميل (inscription.html)', () => {
  it('الباب: نفس الوجهة ونفس التحويلات (داخل، بلا ملفّ حريف، الكود مسكّر)', () => {
    const src = read(PAGES.door)
    expect(src).toContain("const next = asked !== '' && citizenNext(asked, locale) === asked ? asked : ''")
    expect(src).toContain('if (session?.citizenId) redirect(next || `/${locale}/citoyen`)')
    expect(src).toContain('if (session) redirect(clientDoor(locale, next, false))')
    expect(src).toContain('if (!(await codeFlow())) redirect(clientDoor(locale, next, false))')
  })

  it('الفورمولار: الباب الكامل، خانة الروبوت، الموافقة، كلمة السرّ 8–72، وTurnstile', () => {
    expect(SIGNUP_FORM).toContain('action={requestPhoneCodeAction}')
    expect(SIGNUP_FORM).toContain('<input type="hidden" name="door" value="full" />')
    expect(SIGNUP_FORM).toContain('<input name="company_url" tabIndex={-1} autoComplete="off" />')
    expect(SIGNUP_FORM).toContain('name="accepted" required')
    expect(SIGNUP_FORM).toContain('minLength={8} maxLength={72}')
    expect(SIGNUP_FORM.match(/<Turnstile \/>/g)).toHaveLength(1)
    // الخادم ما تبدّلش في الحماية: نفس الشروط قبل ما يخرج أيّ كود
    expect(ACTION).toContain("if (full && (password.length < 8 || password.length > 72)) redirect(withFlash(door, 'err', 'password_short'))")
    expect(ACTION).toContain("if (full && str(form, 'accepted') !== 'on') redirect(withFlash(door, 'err', 'terms_required'))")
  })

  it('الاسم واللقب يتلمّو في الخادم؛ الخانات الستّة متاع الكود تتلمّ', () => {
    expect(ACTION).toContain("`${str(form, 'first')} ${str(form, 'last')}`.trim()")
    expect(ACTION).toMatch(/\.getAll\('code'\)\s+\.map\(\(v\) => String\(v\)\)\s+\.join\(''\)/)
  })

  it('الكود: المعرّف وحدو في العنوان، الرقم مخبّي، «عاود ابعثو» بفورمولار وحدو بـTurnstile', () => {
    const src = read(PAGES.code)
    expect(src).toContain('const masked = ltr(maskPhone(pending.phone))')
    expect(src.match(/pending\.phone/g)).toHaveLength(1)
    expect(src).toContain('<form id="code-form" className="ax-form" data-form="code" action={verifyPhoneCodeAction}>')
    expect(src).toContain('<form id="code-resend-form" action={resendPhoneCodeAction}>')
    expect(src.match(/<Turnstile \/>/g)).toHaveLength(1)
    expect(src).toContain('const devCode = await devCodeFor(pending)')
    expect(src).toContain("robots: { index: false, follow: false }")
  })

  it('الإيميل: الحريف وحدو، الإيميل من القاعدة (موش من العنوان)', () => {
    const src = read(PAGES.email)
    expect(src).toContain('const session = await requireCitizen(locale)')
    expect(src).toContain('action={saveDoorEmailAction}')
    expect(src).toContain("const saved = sp.etape === 'ok' && email !== null")
  })

  it('الشيفرة تمنع الإرسال كي الخانات غالطة، وما تبعثش وحدها كان الزرّ يخدم', () => {
    expect(RUNTIME).toContain("if (f && !f.querySelector('.ax-btn.is-busy')) f.requestSubmit()")
    // الكود الكلّ في ضربة (تعبئة التليفون من الرسالة) يتفرّق على الخانات؛ رقم فوق رقم يقعد الجديد
    expect(RUNTIME).toContain("if (v.length > 1 && (e as InputEvent).inputType === 'insertText' && typed.length <= 1) v = v.slice(-1)")
    expect(RUNTIME).toMatch(/e\.preventDefault\(\)/)
  })
})

describe('ملفّات المتصفّح ما تجبدش شريحة الأيقونات (32 KB)', () => {
  it("لا ملفّ 'use client' في components/ds يستورد components/ds/parts", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : d.name.endsWith('.tsx') || d.name.endsWith('.ts') ? [`${dir}/${d.name}`] : []))
    const clients = walk('components/ds').filter((f) => /^'use client'/.test(read(f)))
    expect(clients.length).toBeGreaterThan(3)
    for (const f of clients) expect(read(f), f).not.toContain("from '@/components/ds/parts'")
  })
})
