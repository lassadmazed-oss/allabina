import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (p: string) => readFileSync(p, 'utf8')
const SCREEN = read('components/AuthScreen.tsx')
const LOGIN = read('components/LoginForm.tsx')
const DOOR = read('components/PhoneDoor.tsx')
const ACTION = read('lib/actions/phone-code.ts')
const KEEP = read('lib/door-signup.ts')
const PHONE_LOGIN = read('lib/phone-login.ts')

/** الدخول والتسجيل على طريقة مزاد — صاحب المشروع، 03/12/2026: «حتى ليتاب نتاع لا كرياسيون دو كونت نحبها كيما مزاد» */
describe('شاشة الدخول والتسجيل', () => {
  it('تصويرة على جنب (فوق في التليفون) والكارت على الجنب الآخر؛ النقاط حاجات موجودة، بلا أرقام', () => {
    expect(SCREEN).toContain('lg:grid lg:grid-cols-2')
    expect(SCREEN).toContain('src="/accueil/maison.webp"')
    expect(ar.authScreen.points).toHaveLength(3)
    for (const p of [...ar.authScreen.points, ...fr.authScreen.points]) expect(p.title + p.body).not.toMatch(/\d{3,}/)
    for (const f of ['app/[locale]/connexion/page.tsx', 'app/[locale]/citoyen/entrer/page.tsx', 'app/[locale]/citoyen/entrer/code/page.tsx', 'app/[locale]/citoyen/entrer/email/page.tsx', 'app/[locale]/citoyen/inscription/page.tsx']) {
      expect(read(f), f).toContain('<AuthScreen')
    }
  })

  it('الدخول: التليفون بـ+216، والإيميل بنقرة (فريق اللَّبنة) — نفس الخانة للخادم', () => {
    expect(LOGIN).toContain('>+216</span>')
    expect(LOGIN).toContain('onClick={() => setByEmail((v) => !v)}')
    expect(LOGIN.split('name="email"').length - 1).toBe(2)
    expect(ar.authScreen.welcome).toBe('مرحبا بيك في اللَّبنة')
  })
})

describe('«أنشئ حسابك» ثمّ الكود', () => {
  it('النموذج الكامل: الاسم، +216، الولاية، كلمة السرّ (8+)، والموافقة واجبة', () => {
    expect(DOOR).toContain('<input type="hidden" name="door" value="full" />')
    expect(DOOR).toContain('name="governorate" required')
    expect(DOOR).toContain('name="password" type="password" dir="ltr" required minLength={8}')
    expect(DOOR).toContain('type="checkbox" name="accepted" required')
    expect(read('app/[locale]/citoyen/entrer/page.tsx')).toContain('<PhoneDoor locale={locale} t={t} next={next} full governorates={govs} />')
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
