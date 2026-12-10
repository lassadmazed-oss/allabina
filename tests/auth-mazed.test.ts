import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (p: string) => readFileSync(p, 'utf8')
// التصميم (connexion.html وinscription.html، 07/12/2026): الإطار والفورمولارين في components/ds/auth
const SHELL = read('components/ds/auth/AuthShell.tsx')
const LOGIN = read('components/ds/auth/LoginFormDs.tsx')
const DOOR = read('components/ds/auth/SignupFormDs.tsx')
const ACTION = read('lib/actions/phone-code.ts')
const KEEP = read('lib/door-signup.ts')
const PHONE_LOGIN = read('lib/phone-login.ts')

/** الدخول والتسجيل على طريقة مزاد — صاحب المشروع، 03/12/2026: «حتى ليتاب نتاع لا كرياسيون دو كونت نحبها كيما مزاد» */
describe('شاشة الدخول والتسجيل', () => {
  it('كارت واحد في الوسط، بلا رسمة على جنب؛ النقاط حاجات موجودة، بلا أرقام', () => {
    // النقاط الثلاثة (PhoneDoor): حاجات موجودة، بلا أرقام
    expect(ar.authScreen.points).toHaveLength(3)
    for (const p of [...ar.authScreen.points, ...fr.authScreen.points]) expect(p.title + p.body).not.toMatch(/\d{3,}/)
    // ما بقاتش شاشة على AuthScreen (07/12/2026): التسجيل بكلمة السرّ، «نسيت كلمة السرّ» والشريك زادة في إطار التصميم
    expect(existsSync('components/AuthScreen.tsx')).toBe(false)
    // 08/12/2026 (صاحب المشروع: «no need for the side animation thing, simple center look and compact clean look»):
    // الدخول والتسجيل الكلّ في كارت واحد في الوسط — الرسمة اللي على جنب (AuthArt) وحركتها في AuthRuntime تنحّاو
    expect(SHELL).toContain('<div className="ax ax--one">')
    expect(SHELL).toContain('<main className="ax-main" id="ax-main">')
    expect(SHELL).toContain("import '@/styles/v4/auth-center.css'")
    expect(SHELL).not.toContain('{art}')
    expect(existsSync('components/ds/auth/AuthArt.tsx')).toBe(false)
    expect(read('components/ds/auth/AuthRuntime.tsx')).not.toContain('ax-art')
    expect(read('styles/v4/auth-center.css')).toContain(':where(.ds-c-auth) .ax--one .ax-main {')
    // حسابات التجربة (جهاز التطوير) تحت الكارت، صغار
    expect(read('app/[locale]/connexion/page.tsx')).toContain('<AuthShell locale={locale} flow="login" after={quick}>')
    for (const f of [
      'app/[locale]/connexion/page.tsx',
      'app/[locale]/citoyen/entrer/page.tsx',
      'app/[locale]/citoyen/entrer/code/page.tsx',
      'app/[locale]/citoyen/entrer/email/page.tsx',
      'app/[locale]/citoyen/inscription/page.tsx',
      'app/[locale]/citoyen/mot-de-passe/page.tsx',
      'app/[locale]/fournisseur/inscription/page.tsx',
    ]) {
      expect(read(f), f).toContain('<AuthShell')
    }
  })

  it('الدخول: التليفون بـ+216، والإيميل بنقرة (فريق اللَّبنة) — نفس الخانة للخادم', () => {
    expect(LOGIN).toMatch(/<use href=\{iconHref\('tn'\)\} \/>\s+<\/svg>\s+\+216\s+<\/span>/)
    // زوز خيارات (ax-seg): الخانة المخبّية مسكّرة، ما تتبعثش
    expect(LOGIN).toContain('<input type="radio" name="by" value="mail" defaultChecked={byMail} />')
    expect(LOGIN).toContain('disabled={byMail}')
    expect(LOGIN).toContain('disabled={!byMail}')
    expect(LOGIN.split('name="email"').length - 1).toBe(2)
    // V4: نفس loginAction، ملفوف في «خلّيني داخل» (lib/ds/login-action.ts)
    expect(LOGIN).toContain('useActionState<LoginState, FormData>(loginRememberAction, {})')
    expect(ar.authScreen.welcome).toBe('مرحبا بيك في اللَّبنة')
  })
})

describe('«أنشئ حسابك» ثمّ الكود', () => {
  it('النموذج الكامل: الاسم، +216، الولاية، كلمة السرّ (8+)، والموافقة واجبة', () => {
    expect(DOOR).toContain('action={requestPhoneCodeAction}')
    expect(DOOR).toContain('<input type="hidden" name="door" value="full" />')
    expect(DOOR).toContain('name="governorate" required')
    expect(DOOR).toContain('name="password" type="password" dir="ltr" required minLength={8} maxLength={72}')
    expect(DOOR).toContain('type="checkbox" name="accepted" required')
    // الاسم واللقب في خانتين (التصميم)، والخادم يلمّهم في اسم واحد بنفس الحدّ (حرفين على الأقلّ)
    expect(DOOR).toContain('name="first" required minLength={2}')
    expect(DOOR).toContain('name="last" required minLength={2}')
    expect(ACTION).toContain("const fullName = (str(form, 'full_name') || `${str(form, 'first')} ${str(form, 'last')}`.trim()).slice(0, 120)")
    expect(read('app/[locale]/citoyen/entrer/page.tsx')).toContain('<SignupFormDs locale={locale} next={next} governorates={govs} company={company} />')
  })

  it('الخادم يثبّت قبل ما يخرج أيّ كود: كلمة السرّ والموافقة', () => {
    expect(ACTION).toContain("if (full && (password.length < 8 || password.length > 72)) redirect(withFlash(door, 'err', 'password_short'))")
    expect(ACTION).toContain("if (full && str(form, 'accepted') !== 'on') redirect(withFlash(door, 'err', 'terms_required'))")
    expect(ar.err.terms_required).toBeTruthy()
    expect(fr.err.terms_required).toBeTruthy()
  })

  it('كلمة السرّ بين النموذج والكود: كوكي مشفّرة httpOnly، ربع ساعة، مربوطة بطلب الكود — لا في القاعدة ولا في عنوان', () => {
    expect(KEEP).toContain("import 'server-only'")
    expect(KEEP).toContain('sealWith(secret(), JSON.stringify(value))')
    expect(KEEP).toContain('httpOnly: true')
    expect(KEEP).toContain('const TTL_SECONDS = 15 * 60')
    expect(KEEP).toContain('if (v.codeId !== codeId')
    // «عاود ابعث» ينقلها للكود الجديد
    expect(ACTION).toContain('if (kept) await keepDoorSignup({ ...kept, codeId: asked.id })')
  })

  it('بعد الكود: الحساب الجديد برك ياخذ كلمة السرّ والولاية، والجلسة تتحلّ من جديد', () => {
    expect(ACTION).toContain('await clearDoorSignup()')
    expect(ACTION).toContain('if (signup && login.created) {')
    expect(ACTION).toContain('await setFirstPassword(userId, pending.phone, signup.password)')
    expect(ACTION).toContain("if (signup.governorate && !file?.governorate_code) {")
    expect(PHONE_LOGIN).toContain('await client.auth.signInWithPassword({ email: phoneAlias(phone), password })')
  })
})
