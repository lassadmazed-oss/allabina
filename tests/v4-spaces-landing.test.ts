import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AUTH_PATHS, parentOf } from '@/lib/back'
import { v4publicAr, v4publicFr } from '@/lib/i18n/v4/public'

const read = (p: string) => readFileSync(p, 'utf8')

/**
 * الدخول والفضاءات (المدير، 08/12/2026): رأس /connexion محايد، حساب بأكثر من فضاء يختار «فضاءاتك» بعد الدخول ومن «فضائي»
 * في الرأس، وفضاء واحد يدخل مباشرة كيما قبل. نفس قائمة AlreadyInDs (نفس الكلمات: t.spaces).
 */
describe('V4 الدخول: «ادخل لفضائك» و«فضاءاتك»', () => {
  it('رأس /connexion: نفس الجملة للكلّ، بالعربي وبالفرنسي', () => {
    expect(v4publicAr.login.kick).toBe('ادخل لفضائك')
    expect(v4publicFr.login.kick).toBe('Accédez à votre espace')
    expect(Object.keys(v4publicFr.login).sort()).toEqual(Object.keys(v4publicAr.login).sort())
    // الشاشتين في LoginViews (السرعة #4، 10/12/2026): الصفحة الحيّة ونسختها المخبّية connexion/porte يستعملوها
    const page = read('components/ds/auth/LoginViews.tsx')
    expect(page).toContain('{t.v4public.login.kick}')
    // الكلام الظاهر (موش الملاحظات): ما عادش «فضاء الحريف» للكلّ
    expect(page.replace(/\{\/\*[\s\S]*?\*\/\}/g, '')).not.toMatch(/فضاء الحريف|Espace client/)
  })

  it('/connexion/espaces: بلا جلسة ← الدخول؛ فضاء واحد ← يدخلو مباشرة؛ أكثر ← القائمة', () => {
    const page = read('app/[locale]/connexion/espaces/page.tsx')
    expect(page).toContain('if (!session) redirect(`/${locale}/connexion`)')
    expect(page).toContain('if (spacesOf(session).length < 2) redirect(homeOf(session, locale))')
    expect(page).toContain('<AlreadyInDs locale={locale} t={getDict(locale)} session={session} back="connexion" choose />')
    // بلا رأس كيما الدخول، و«رجوع للموقع» يرجّع للموقع موش لـ/connexion (هو داخل أصلاً)
    expect(AUTH_PATHS).toContain('/connexion/espaces')
    expect(parentOf('/ar/connexion/espaces')).toBe('/ar')
    expect(parentOf('/fr/connexion/espaces')).toBe('/fr')
  })

  it('AlreadyInDs choose: العنوان «فضاءاتك» والجملة متاع «وين تحبّ تدخل»، والباقي كيما قبل', () => {
    const src = read('components/ds/auth/AlreadyInDs.tsx')
    expect(src).toContain('choose ? t.spaces.title : t.auth.alreadyTitle')
    expect(src).toContain('choose ? t.v4public.login.chooseSub : t.auth.alreadyBody')
  })

  it('loginAction: أكثر من فضاء وبلا وجهة ← «فضاءاتك»، قبل الوجهة حسب النوع', () => {
    const src = read('lib/actions/auth.ts')
    const login = src.slice(src.indexOf('export async function loginAction'), src.indexOf('async function spaceCount'))
    const pick = "if (asked === '' && (await spaceCount(data.user.id, profile.kind)) > 1) redirect(`/${locale}/connexion/espaces`)"
    expect(login).toContain("const asked = String(form.get('next') ?? '')")
    expect(login).toContain(pick)
    // لوحة Prospection (10/12): الفريق يوصل لـ/admin، والعون التجاري وحدو للوحة (staffStart)
    expect(login.indexOf(pick)).toBeLessThan(login.indexOf("profile.kind === 'staff'\n      ? await staffStart(data.user.id, locale)"))
    // الدمج مع النسخة الحيّة (08/12): «فضاءاتك» قبل تحويل الحساب اللي عندو مهام لـ/tache (فضاء واحد فقط يوصل لهنا)
    expect(login.indexOf(pick)).toBeLessThan(login.indexOf('redirect(`/${locale}/tache`)'))
    // بعد التثبّتات الكلّ (موقوف، إيميل ما تأكّدش) وبعد سلّة الزائر
    expect(login.indexOf(pick)).toBeGreaterThan(login.indexOf('await adoptVisitorBasket('))
    expect(src).toContain("return (kind === 'staff' ? 1 : 0) + (citizen ? 1 : 0) + (company ? 1 : 0)")
  })

  it('«فضائي» في الرأس: أكثر من فضاء ← القائمة، فضاء واحد ← homeOf', () => {
    expect(read('lib/header-account.ts')).toContain('home: spacesOf(session).length > 1 ? `/${locale}/connexion/espaces` : homeOf(session, locale),')
  })
})
