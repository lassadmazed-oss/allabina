import { existsSync, readFileSync, readdirSync } from 'node:fs'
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
  door: 'app/[locale]/client/entrer/page.tsx',
  code: 'app/[locale]/client/entrer/code/page.tsx',
  email: 'app/[locale]/client/entrer/email/page.tsx',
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

  it('«كيف تشتغل» مخفّفة (صاحب المشروع 08/12/2026): الواجهة، الخطوات في الوسط، وبطاقة «أوّل خطوة» برك', () => {
    const src = read(PAGES.comment)
    const css = read('styles/ds/comment.css')
    for (const gone of ['cm-strip', 'cm-promises', 'cm-file', 'cm-ask', 'data-keydemo', 'publicStories']) {
      expect(src, gone).not.toContain(gone)
      expect(css, gone).not.toContain(`.${gone}`)
    }
    expect(src).toContain('<ol className="cm-steps" data-steps>')
    expect(src).toContain('className="cm-legend"')
    expect(src).toContain('<div className="cm-go"')
    expect(css).toMatch(/\.cm-steps \{[^}]*max-width: 760px; margin: 0 auto;/)
    // الشيفرة تشعّل الخطوات برك
    const runtime = read('components/ds/comment/CommentRuntime.tsx')
    expect(runtime).not.toMatch(/data-file|keydemo|status|say/)
    expect(runtime).toContain("'is-on'")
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
  // الشاشتين في LoginViews (السرعة #4، 10/12/2026): الصفحة الحيّة ونسختها المخبّية connexion/porte يستعملوها
  const views = read(`${AUTH}/LoginViews.tsx`)

  it('loginAction كيما قبل: الوجهة في خانة مخفيّة والخادم يتثبّت منها، والغلطات الأربعة', () => {
    expect(LOGIN_FORM).toContain("import type { LoginState } from '@/lib/actions/auth'")
    // V4: loginAction ملفوف في «خلّيني داخل في الجهاز هذا»
    expect(LOGIN_FORM).toContain("import { loginRememberAction } from '@/lib/ds/login-action'")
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
    expect(views).toMatch(/\{withCode && \(/)
    // «نسيتها؟»: الرقم ولّا الإيميل — نفس الفورمولار هنا وفي أوّل /client/mot-de-passe (ResetRequestFormDs)
    expect(views).toContain('<ResetRequestFormDs locale={locale} />')
    const reset = read(`${AUTH}/ResetRequestFormDs.tsx`)
    expect(reset).toContain('<form className="ax-form" data-form="reset" action={requestPasswordResetAction}>')
    expect(reset.match(/<Turnstile \/>/g)).toHaveLength(1)
    expect(page).not.toContain('<Turnstile />')
    expect(views).not.toContain('<Turnstile />')
    // بلا سكريبت: «نسيتها؟» صفحة الاسترجاع؛ بالسكريبت: الشاشة هنا
    expect(views).toContain('forgotHref={`/${locale}/client/mot-de-passe`}')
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
    expect(src).toContain('if (session?.citizenId) redirect(next || `/${locale}/client`)')
    expect(src).toContain('if (session) redirect(clientDoor(locale, next, false))')
    // السرعة 18 (21/12/2026): «الكود مفتوح؟» يتقرا مع الجلسة، والتحويل هو هو
    expect(src).toContain('if (!flow) redirect(clientDoor(locale, next, false))')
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
    // shown once, masked; the other is the server lookup for «ابعثلي الكود بالإيميل» (14/12/2026)
    expect(src.match(/pending\.phone/g)).toHaveLength(2)
    expect(src).toContain('pending.email ? phoneKnown(pending.phone) : Promise.resolve(false)')
    expect(src).toContain('phoneKnown: known')
    expect(src).toContain('<form id="code-form" className="ax-form" data-form="code" action={verifyPhoneCodeAction}>')
    expect(src).toContain('<form id="code-resend-form" action={resendPhoneCodeAction}>')
    expect(src.match(/<Turnstile \/>/g)).toHaveLength(1)
    expect(src).toContain('const [devCode, known] = await Promise.all([devCodeFor(pending), ')
    expect(src).toContain("robots: { index: false, follow: false }")
  })

  it('الإيميل: الحريف وحدو، الإيميل من القاعدة (موش من العنوان)', () => {
    const src = read(PAGES.email)
    expect(src).toContain('const session = await requireCitizen(locale)')
    expect(src).toContain('action={saveDoorEmailAction}')
    expect(src).toContain("const saved = sp.etape === 'ok' && email !== null")
  })

  it('الشيفرة تمنع الإرسال كي الخانات غالطة، وما تبعثش وحدها كان الزرّ يخدم', () => {
    // الكود متاع SMS برك يتبعث وحدو كي يكمل؛ رمز الاسترجاع يستنّى كلمة السرّ الجديدة والزرّ
    expect(RUNTIME).toContain("if (v.length === N && f && f.dataset.form === 'code')")
    expect(RUNTIME).toContain("if (codeDigits(box.value, N).length === N && !f.querySelector('.ax-btn.is-busy')) f.requestSubmit()")
    // خانة وحدة (صاحب المشروع 08/12/2026): الكود الكلّ في ضربة، بأيّ سرعة — tests/champs-chiffres.test.ts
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

describe('الشاشات اللي كانت على AuthScreen (07/12/2026): نفس الأفعال ونفس الحماية في إطار التصميم', () => {
  const RESET = read('app/[locale]/client/mot-de-passe/page.tsx')
  const SIGNUP = read('app/[locale]/client/inscription/page.tsx')
  const PRO = read('app/[locale]/fournisseur/inscription/page.tsx')
  const PORTAL = read('lib/actions/citizen-portal.ts')

  it('AuthScreen والفورمولارات القدام تنحّاو، وما عادش حتّى صفحة تستعملهم', () => {
    for (const f of ['components/AuthScreen.tsx', 'components/CitizenForms.tsx', 'components/ClientLinkForm.tsx']) expect(existsSync(f), f).toBe(false)
    for (const src of [RESET, SIGNUP, PRO]) {
      expect(src).toContain('<AuthShell')
      expect(src).toContain("<AuthRuntime fr={locale === 'fr'} />")
    }
  })

  it('«نسيت كلمة السرّ»: نفس الأفعال، والجلسة تمشي لفضاءها، والصفحة ما تقرا شيء من القاعدة', () => {
    expect(RESET).toContain('if (session) redirect(homeOf(session, locale))')
    expect(RESET).toContain('<ResetRequestFormDs locale={locale} idPrefix="fp" />')
    expect(RESET.match(/action=\{resetByAgentAction\}/g)).toHaveLength(2)
    expect(RESET).toContain('action={resetByEmailAction}')
    expect(RESET).not.toMatch(/sb\(\)|from\('/)
    // «عندي رمز» شاشة وحدها، بلا طلب في العنوان
    expect(RESET).toContain("const haveCode = !forAccount && !id && sp.etape === 'code'")
  })

  it('الرمز (ثمانية أرقام) وكلمة السرّ الجديدة في فورمولار واحد؛ الخادم يلمّ الخانات', () => {
    const redeem = read(`${AUTH}/RedeemFormDs.tsx`)
    expect(redeem).toContain('useActionState<RedeemState, FormData>(redeemCodeAction, {})')
    expect(redeem).toContain('digits = 8')
    expect(redeem).toContain('<PassField id="rc-password2" name="password2"')
    expect(PORTAL).toMatch(/const code = form\s+\.getAll\('code'\)/)
    expect(PORTAL).toContain("const slot = await takeFormSlot('password_reset')")
    // خانة وحدة (صاحب المشروع 08/12/2026): الطول من data-codebox
    expect(redeem).toContain('<CodeField id="rc-code" n={digits} describedBy="rc-otp-hint rc-otp-err" />')
    expect(RUNTIME).toContain('const N = Number(box.dataset.codebox) || 6')
  })

  it('التسجيل بكلمة السرّ: الاسم واللقب يتلمّو، الكود محلول يحوّل للباب، والغلطات اللي تلزم برك للمتصفّح', () => {
    expect(PORTAL).toContain("const fullName = str(form, 'full_name') || `${str(form, 'first')} ${str(form, 'last')}`.trim()")
    expect(PORTAL).toContain("if (str(form, 'company_url') !== '') return { error: 'generic', values }")
    expect(SIGNUP).toContain("if (await codeFlow()) redirect(clientDoor(locale, asked !== '' && citizenNext(asked, locale) === asked ? asked : '', true))")
    expect(SIGNUP).toContain('const next = citizenNext(asked, locale)')
    expect(SIGNUP).toContain("errors={errsOf(t, ['citizen_name'")
    expect(read(`${AUTH}/AuthShell.tsx`)).toContain("[...keys, 'generic']")
    const link = read(`${AUTH}/ClientLinkFormDs.tsx`)
    expect(link).toContain('useActionState')
    expect(link).toContain('openClientSpaceAction')
  })

  it('«سجّل شركتك» للزائر: نفس الفعل، الخانة المخبّية وTurnstile، والغلطات من الخادم', () => {
    const form = read('components/SignupForm.tsx')
    expect(form).toContain('useActionState<SignupState, FormData>(supplierSignupAction, {})')
    expect(form).toContain('data-form="company"')
    expect(PRO).toContain('if (!session && (await codeFlow())) redirect(clientDoor(locale, back, true))')
    expect(PRO).toContain("errors={errsOf(t, ['company_required'")
    expect(RUNTIME).toContain("company: (form) => {")
  })

  it('الولاية والنوع والصنف: «الاختيار» متاع التصميم فوق <select> عادي (لوحة المفاتيح وقارئ الشاشة)', () => {
    const picker = read('lib/ds/picker.ts')
    expect(picker).toContain("btn.setAttribute('aria-haspopup', 'listbox')")
    expect(picker).toContain("sel.setAttribute('aria-hidden', 'true')")
    expect(picker).toContain('role="listbox"')
    expect(read(`${AUTH}/fields.tsx`)).toContain('<div className="ax-f" data-picker>')
    expect(read(`${AUTH}/SignupFormDs.tsx`)).toContain('<div className="ax-f" data-picker>')
    expect(read(`${AUTH}/AuthShell.tsx`)).toContain('<div className="ds ds-c-auth ds-c-picker">')
    expect(read(`${AUTH}/AuthShell.tsx`)).toContain("import '@/styles/ds/picker.css'")
    expect(RUNTIME).toContain(".filter((el) => !el.parentElement?.closest('[data-picker]'))")
    expect(RUNTIME).toContain('pickers.forEach((off) => off())')
  })
})
