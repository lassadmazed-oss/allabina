import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { companySignupPath, ownCompany, spaceHref, spaceLinks, spacesOf } from '@/lib/spaces'
import { phoneAlias, phoneOfAlias } from '@/lib/citizens'
import { citizenNext } from '@/lib/form'
import type { Session } from '@/lib/auth'

/**
 * الحساب الواحد (26/11/2026، صاحب المشروع: «when a comeny hit hte سجل شركتك he get the thign … ask to chnge acout
 * … the same account can be a cleint an admin a copmy it dose not matterr jsut egester it with his number»).
 *
 * - الفضاءات تُحسب بما هو مربوط بالحساب (ملفّ حريف، شركة)، موش بنوع الحساب؛ الإدارة لنوع «فريق» وحدو.
 * - «سجّل شركتك» وهو داخل: استمارة الشركة برك، والشركة تتربط بنفس الحساب — ما عادش «اخرج وادخل بحساب آخر».
 * - «فضاءاتك» في هيكل كلّ فضاء: ضغطة من فضاء لفضاء.
 * - عضو الفريق ما يقرّرش في شركتو هو.
 */

const read = (f: string) => readFileSync(f, 'utf8')

const session = (over: Partial<Session>): Session => ({
  userId: 'u1',
  kind: 'citizen',
  fullName: 'Test',
  email: null,
  roles: [],
  permissions: new Set<string>(),
  supplierId: null,
  supplierStatus: null,
  citizenId: null,
  mustChangePassword: false,
  ...over,
})

describe('فضاءات الحساب', () => {
  it('حريف عندو شركة: الحريف والشركة، بنفس الحساب', () => {
    const s = session({ citizenId: 'c1', supplierId: 's1', permissions: new Set(['supplier.self']) })
    expect(spacesOf(s)).toEqual(['client', 'company'])
  })

  it('عضو فريق جاء من حساب عادي وعندو شركة: الثلاثة، بالترتيب الحريف · الشركة · الإدارة', () => {
    const s = session({ kind: 'staff', citizenId: 'c1', supplierId: 's1', permissions: new Set(['supplier.self', 'users.manage']) })
    expect(spacesOf(s)).toEqual(['client', 'company', 'admin'])
    const links = spaceLinks(s, 'ar', ar.spaces, 'company')
    expect(links.map((l) => [l.href, l.label, l.current])).toEqual([
      ['/ar/client', 'الحريف', false],
      ['/ar/fournisseur', 'الشركة', true],
      ['/ar/admin', 'الإدارة', false],
    ])
  })

  it('شركة بلا دور المزوّد ما تبانش؛ والإدارة لنوع «فريق» وحدو', () => {
    expect(spacesOf(session({ supplierId: 's1' }))).toEqual([])
    expect(spacesOf(session({ kind: 'supplier', supplierId: 's1', permissions: new Set(['supplier.self']) }))).toEqual(['company'])
    expect(spacesOf(session({ kind: 'citizen', permissions: new Set(['users.manage']) }))).toEqual([])
    expect(spaceHref('admin', 'fr')).toBe('/fr/admin')
  })

  it('الجلسة تقرا الشركة والملفّ مهما كان نوع الحساب، والحرّاس ما يفحصوش النوع', () => {
    const auth = read('lib/auth.ts')
    expect(auth).toContain("const company = supplier && permissions.has('supplier.self') ? supplier : null")
    expect(auth).toContain('const citizenId: string | null = (citizen?.id as string | undefined) ?? null')
    expect(auth).not.toContain("profile.kind === 'supplier' ?")
    expect(auth).not.toContain("profile.kind === 'citizen' ?")
    expect(auth).toContain("if (!session.supplierId || !session.permissions.has('supplier.self')) redirect(`/${locale}/interdit`)")
    // بلا ملفّ: «افتح فضاء الحريف» في نفس الحساب (الدفعة الثانية)، موش «ممنوع»
    expect(auth).toContain('if (!session.citizenId) redirect(`/${locale}/client/inscription`)')
    // الإدارة: نوع الحساب كيما قبل
    expect(auth).toContain("if (session.kind !== 'staff') redirect(`/${locale}/interdit`)")
  })

  it('ما بقاتش بلاصة تفرز الحريف ولّا الشركة بنوع الحساب', () => {
    for (const f of [
      'app/api/files/[kind]/[id]/route.ts',
      'app/[locale]/choix/choix-view.tsx',
      'app/[locale]/choix/[ref]/page.tsx',
      'app/[locale]/choix/[ref]/devis/quote-view.tsx',
      'app/[locale]/commencer/page.tsx',
      'app/[locale]/contact/page.tsx',
      'app/[locale]/modeles/[slug]/page.tsx',
      'app/[locale]/offres/page.tsx',
      'app/[locale]/packs/page.tsx',
      'app/[locale]/partenaires/[ref]/page.tsx',
      'app/[locale]/projet/page.tsx',
      'app/[locale]/simulateur/simulateur-view.tsx',
      'app/[locale]/client/entrer/page.tsx',
      'app/[locale]/client/entrer/code/page.tsx',
      'lib/actions/basket.ts',
      'lib/actions/board.ts',
      'lib/actions/partners.ts',
      'lib/actions/quotes.ts',
      'components/PublicHeader.tsx',
      'components/AccountGate.tsx',
    ]) {
      expect(read(f), f).not.toMatch(/(session|viewer)\??\.kind [!=]== '(citizen|supplier)'/)
    }
  })
})

describe('«سجّل شركتك» وهو داخل', () => {
  const page = read('app/[locale]/fournisseur/inscription/page.tsx')
  const action = read('lib/actions/company-link.ts')

  it('ما عادش «اخرج وادخل بحساب آخر»: استمارة الشركة، وعندو شركة يمشي لفضاءها', () => {
    expect(page).not.toContain('AlreadyIn')
    expect(page).toContain("if (session && owned) redirect(`/${locale}/fournisseur`)")
    // «افتح شركتك» في زوز خطوات (على طريقة مزاد، 03/12/2026): نفس الحفظ، بلا كلمة سرّ
    expect(page).toContain('if (session) {')
    // «افتح شركتك» في إطار الدخول (07/12/2026): الصفحة تحضّر، والعرض يحطّ الويزارد
    expect(page).toContain('<CompanySignupView')
    expect(read('components/ds/auth/CompanySignupView.tsx')).toContain('<CompanyWizard {...wizard} title={title} titleOffice={titleOffice} invitedFor={invitedFor} />')
    expect(page).toContain("contact: invited?.contact_name ?? session.fullName,")
    // بلا كلمة سرّ ولا إيميل دخول
    const form = read('components/CompanyWizard.tsx')
    expect(form).not.toMatch(/name="password"/)
    // الإيميل لازم وظاهر (صاحب المشروع، 10/12/2026: «make it NECESSARY, even at the account creation phase»)
    expect(form).toContain('id="cw-email" name="email" type="email" dir="ltr" required')
    expect(form).not.toContain('{labels.email}</span> {optional}')
    expect(form).not.toContain('cw-email-add')
  })

  it('الشركة تتربط بالحساب اللي هو داخل بيه، تستنّى التفعيل، والفريق يتنبّه', () => {
    expect(action).toContain('const session = await requireSession(locale)')
    expect(action).toContain('user_id: session.userId,')
    expect(action).toContain("status: 'pending',")
    // ما فمّا حتّى حساب جديد يتحلّ
    expect(action).not.toMatch(/createUser|from\('users'\)\.insert/)
    // شركة وحدة للحساب
    expect(action).toContain("const { data: existing } = await sb().from('suppliers').select('id').eq('user_id', session.userId).maybeSingle()")
    expect(action).toContain("if (supplierError?.code === '23505') redirect(space)")
    expect(action).toContain("from('user_roles').upsert({ user_id: session.userId, role_id: role.id }")
    expect(action).toContain('await emailPartnerSignup(supplier.id as string)')
    expect(action).toContain("takeFormSlot('partner_signup')")
    expect(action).toContain("redirect(withFlash(space, 'ok', 'company_linked'))")
  })

  it('الكلام بالزوز لغات', () => {
    for (const dict of [ar, fr]) {
      expect(dict.portal.linkLede && dict.portal.linkSubmit && dict.portal.linkAccount && dict.portal.companyEmail && dict.portal.companyPhone).toBeTruthy()
      expect(dict.msg.company_linked && dict.err.own_company).toBeTruthy()
      expect(dict.spaces.title && dict.spaces.client && dict.spaces.company && dict.spaces.admin).toBeTruthy()
    }
  })
})

describe('«فضاءاتك» في الهيكل', () => {
  it('الفضاءات الثلاثة تعطي أبوابها للهيكل، والهيكل يورّيها كان فمّا أكثر من واحد', () => {
    // ومن 04/12/2026 كلّ باب بعدد إشعاراتو اللي ما تقراوش (tests/notifs-espace.test.ts)
    // V4 (07/12/2026): the admin has its own frame; the spaces stream into its account sheet
    expect(read('app/[locale]/admin/layout.tsx')).toContain("spaceLinks(session, locale, t.spaces, 'admin', elsewhere)")
    expect(read('components/admin/AdminShell.tsx')).toContain('if (list.length < 2) return null')
    // «مهامي» comes with spaceLinks itself (stored tasks, origin/v1 07/12/2026): tests/v4-espaces-homes.test.ts
    expect(read('app/[locale]/fournisseur/(portal)/layout.tsx')).toContain("spaces={spaceLinks(session, locale, t.spaces, 'company', elsewhere)}")
    expect(read('app/[locale]/client/(espace)/layout.tsx')).toContain("spaces={spaceLinks(session, locale, t.spaces, 'client', elsewhere)}")
    const shell = read('components/Shell.tsx')
    expect(shell).toContain('const many = spaces && spaces.length > 1 ? spaces : null')
    expect(shell).toContain('id="space-switch"')
    expect(shell).toContain('id="space-switch-phone"')
  })

  it('تحت الاسم في الإدارة، أدوار الفريق برك', () => {
    // V4 (agent 3): read once per request in lib/auth.ts, shared by the frame and «اليوم»
    const admin = read('app/[locale]/admin/layout.tsx')
    expect(admin).toContain("getStaffRoleNames().then((names) => names.map((r) => nameOf(locale, r)).join(' · '))")
    const auth = read('lib/auth.ts')
    expect(auth).toContain('export const getStaffRoleNames = cache(async ()')
    expect(auth).toContain('const staffRoles = (session?.roles ?? []).filter((r) => (STAFF_ROLES as readonly string[]).includes(r))')
    expect(auth).toContain(".in('code', staffRoles)")
  })
})

describe('شركة عضو الفريق: واحد آخر يقرّر فيها', () => {
  it('ownCompany: شركتو هو برك', () => {
    const s = session({ kind: 'staff', supplierId: 's1', permissions: new Set(['supplier.self']) })
    expect(ownCompany(s, 's1')).toBe(true)
    expect(ownCompany(s, 's2')).toBe(false)
    expect(ownCompany(s, null)).toBe(false)
    expect(ownCompany(session({ kind: 'staff' }), 's1')).toBe(false)
  })

  it('كلّ قرار على شريك يفحصها قبل ما يكتب', () => {
    const cases: [string, string, string][] = [
      ['lib/actions/suppliers.ts', 'setSupplierStatusAction', "if (ownCompany(actor, id)) redirect(withFlash(`${base}/${id}`, 'err', 'own_company'))"],
      ['lib/actions/suppliers.ts', 'verifySupplierAction', "if (ownCompany(actor, id)) redirect(withFlash(`${base}/${id}`, 'err', 'own_company'))"],
      ['lib/actions/partners.ts', 'subscribePartnerAction', "if (ownCompany(actor, supplierId)) redirect(withFlash(page, 'err', 'own_company'))"],
      ['lib/actions/partners.ts', 'approvePackRequestAction', "if (ownCompany(actor, supplierId)) redirect(fail('own_company'))"],
      ['lib/actions/partners.ts', 'markPackInvoicePaidAction', "if (ownCompany(actor, invoice.supplier_id as string)) redirect(withFlash(page, 'err', 'own_company'))"],
      ['lib/actions/partners.ts', 'cancelPackInvoiceAction', "if (ownCompany(actor, invoice.supplier_id as string)) redirect(withFlash(page, 'err', 'own_company'))"],
      ['lib/actions/partners.ts', 'decideBannerSloganAction', "if (ownCompany(actor, supplierId)) redirect(`${withFlash(page, 'err', 'own_company')}#bannieres`)"],
      ['lib/actions/articles.ts', 'decideArticleAction', "if (ownCompany(actor, article.supplier_id as string | null)) redirect(withFlash(page, 'err', 'own_company'))"],
      ['lib/actions/prices.ts', 'decidePriceAction', "if (ownCompany(actor, before.supplier_id as string | null)) redirect(withFlash(page, 'err', 'own_company'))"],
      ['lib/actions/missions.ts', 'createMissionAction', "if (ownCompany(actor, supplierId)) redirect(withFlash(back, 'err', 'own_company'))"],
      ['lib/actions/missions.ts', 'decideMissionAction', "if (ownCompany(actor, mission.supplier_id)) redirect(withFlash(page, 'err', 'own_company'))"],
      ['lib/actions/models.ts', 'setModelStatusAction', "if (ownCompany(actor, before.architect_id as string | null)) redirect(withFlash(page, 'err', 'own_company'))"],
    ]
    for (const [file, name, guard] of cases) {
      const src = read(file)
      const start = src.indexOf(`export async function ${name}(`)
      const end = src.indexOf('\nexport async function ', start + 10)
      const body = src.slice(start, end === -1 ? undefined : end)
      expect(start, name).toBeGreaterThan(-1)
      expect(body, name).toContain(guard)
      // قبل أوّل كتابة
      const write = body.search(/\.(update|insert|upsert|delete)\(|\.rpc\(|await subscribe\(/)
      expect(body.indexOf(guard), name).toBeLessThan(write)
    }
  })

  it('تبديل أدوار الفريق ولّا سكّان الإدارة ما ينحّيش دور المزوّد متاع شركتو', () => {
    const users = read('lib/actions/users.ts')
    expect(users).toContain("    .in('role_id', staffIds)\n    .not('role_id', 'in', `(${ids.join(',')})`)")
    const team = read('lib/actions/team.ts')
    expect(team).toContain("if (staffIds.length) await sb().from('user_roles').delete().eq('user_id', userId).in('role_id', staffIds)")
  })
})

// ───────────────────────────────── الدفعة الثانية: الزائر بالرقم، وفضاء الحريف لحساب داخل

const body = (file: string, name: string) => {
  const src = read(file)
  const start = src.indexOf(`export async function ${name}(`)
  const next = src.indexOf('\nexport async function', start + 10)
  return src.slice(start, next < 0 ? undefined : next)
}

describe('الرقم هو الحساب', () => {
  it('الرقم يتقرا من عنوان الدخول، وحساب بالإيميل ما عندوش', () => {
    expect(phoneOfAlias(phoneAlias('98124111'))).toBe('98124111')
    expect(phoneOfAlias('contact@allabina.site')).toBeNull()
    expect(phoneOfAlias('tn98124111@citoyen.labina.invalid.evil.example')).toBeNull()
    expect(phoneOfAlias(null)).toBeNull()
  })

  it('«ادخل برقمك» يرجّع لاستمارة الشركة، بالدعوة والصنف — وحاجة أخرى ما تتعدّاش', () => {
    expect(companySignupPath('ar')).toBe('/ar/fournisseur/inscription')
    expect(companySignupPath('ar', 'AbC_123-xyz', 'architecte')).toBe('/ar/fournisseur/inscription?invitation=AbC_123-xyz&metier=architecte')
    expect(companySignupPath('fr', 'x&y=1', 'A B')).toBe('/fr/fournisseur/inscription')
    expect(citizenNext('/ar/fournisseur/inscription?invitation=abc', 'ar')).toBe('/ar/fournisseur/inscription?invitation=abc')
    expect(citizenNext('/ar/fournisseur', 'ar')).toBe('/ar/client')
    expect(citizenNext('/ar/fournisseur/inscription//evil.example', 'ar')).toBe('/ar/client')
  })
})

describe('«سجّل شركتك» للزائر بالرقم', () => {
  const signup = body('lib/actions/auth.ts', 'supplierSignupAction')

  it('كود SMS محلول: الحساب يتفتح بالكود وحدو، قبل أيّ خانة', () => {
    // 19/12/2026: the trial asked goes through the code door and back
    expect(signup.indexOf('if (await codeFlow()) redirect(clientDoor(locale, companySignupPath(locale, invitation, undefined, trial ? { pack: TRIAL_PACK } : undefined), true))')).toBeGreaterThan(-1)
    expect(signup.indexOf('if (await codeFlow())')).toBeLessThan(signup.indexOf('const values = {'))
    const page = read('app/[locale]/fournisseur/inscription/page.tsx')
    expect(page).toContain('if (!session && (await codeFlow())) redirect(clientDoor(locale, back, true))')
  })

  it('رقم عندو ملفّ ولّا حساب: يدخل بيه، والحساب ما يتفتحش', () => {
    expect(signup.indexOf("if (known) return { error: 'phone_known', values }")).toBeGreaterThan(-1)
    expect(signup.indexOf("if (known) return { error: 'phone_known', values }")).toBeLessThan(signup.indexOf('sb().auth.admin.createUser('))
    expect(read('components/SignupForm.tsx')).toContain("{state.error === 'phone_known' && (")
    expect(read('app/[locale]/fournisseur/inscription/page.tsx')).toContain('const loginHref = `/${locale}/connexion?next=${encodeURIComponent(back)}`')
  })

  it('نفس الحساب: دور المزوّد ودور الحريف، ملفّ حريف، والشركة «تستنّى» — وأيّ فشل يمحي الكلّ', () => {
    expect(signup).toContain("kind: 'supplier', full_name: values.contact, phone, locale")
    expect(signup).toContain(".in('code', ['fournisseur', 'citoyen'])")
    expect(signup).toContain(".from('citizens')\n    .insert({ user_id: userId,")
    expect(signup).toContain("status: 'pending',")
    const fail = signup.slice(signup.indexOf('const fail = async'), signup.indexOf('const { error: profileError }'))
    expect(fail).toContain(".from('suppliers').delete().eq('user_id', userId)")
    expect(fail).toContain(".from('citizens').delete().eq('user_id', userId)")
    expect(fail).toContain('sb().auth.admin.deleteUser(userId)')
  })

  it('الاستمارة: الرقم لازم، الإيميل لازم (10/12/2026)، كلمة السرّ مرّتين', () => {
    const form = read('components/SignupForm.tsx')
    expect(form).toContain('<input id="su-phone" name="phone" type="tel" dir="ltr" required')
    expect(form).toContain('<input id="su-email" name="email" type="email" dir="ltr" required maxLength={254}')
    expect(form).toContain('id="su-password2" name="password2"')
    expect(signup).toContain("if (password !== String(form.get('password2') ?? '')) return { error: 'password_mismatch', values }")
  })

  it('شركة تسجّلت بالرقم تدخل بكود SMS كي يتشعّل؛ حساب بالإيميل لا', () => {
    const login = read('lib/phone-login.ts')
    expect(login).toContain("if (profile.kind === 'staff') return { ok: false, error: 'team' }")
    // a team account isn't «stopped»: it gets its own message (team_password), a company still has to be the same number
    expect(login).toContain("if (auth.user?.email !== phoneAlias(input.phone)) return { ok: false, error: 'suspended' }")
  })
})

describe('فضاء الحريف لحساب داخل', () => {
  const link = body('lib/actions/client-link.ts', 'openClientSpaceAction')

  it('أيّ حساب داخل؛ عندو ملفّ يمشي للشاشة اللي يقصدها', () => {
    expect(link).toContain('const session = await requireSession(locale)')
    expect(link).toContain('if (session.citizenId) redirect(next)')
    expect(link).toContain("const next = citizenNext(str(form, 'next'), locale)")
  })

  it('حساب بالرقم: نفس الرقم؛ رقم عندو ملفّ ما يتربطش', () => {
    expect(link).toContain('const phone = phoneOfAlias(auth.user?.email) ?? normalizePhone(values.phone)')
    expect(link).toContain("if (taken) return { error: 'phone_known', values }")
    expect(link.indexOf('if (taken) return')).toBeLessThan(link.indexOf(".from('citizens')\n    .insert("))
    expect(link).toContain('insert({ user_id: session.userId, full_name: values.fullName, phone,')
  })

  it('الصفحات: «افتح فضاء الحريف» بلاصة «اخرج وادخل بحساب آخر»', () => {
    const signupPage = read('app/[locale]/client/inscription/page.tsx')
    expect(signupPage.indexOf('if (session && !session.citizenId) return <OpenClientSpace')).toBeGreaterThan(-1)
    expect(signupPage.indexOf('if (session && !session.citizenId) return <OpenClientSpace')).toBeLessThan(signupPage.indexOf('if (session) return <AlreadyIn'))
    expect(read('app/[locale]/client/entrer/page.tsx')).toContain('if (session) redirect(clientDoor(locale, next, false))')
    expect(read('lib/auth.ts')).toContain('if (!session.citizenId) redirect(`/${locale}/client/inscription`)')
    expect(read('components/AccountGate.tsx')).toContain('{next && !session.citizenId && (')
  })

  it('الكلمات بالعربي والفرنسي', () => {
    for (const dict of [ar, fr]) {
      expect(dict.space.linkTitle.length).toBeGreaterThan(5)
      expect(dict.space.linkSubmit.length).toBeGreaterThan(5)
      expect(dict.space.linkPhoneLocked.length).toBeGreaterThan(5)
      expect(dict.auth.openClient.length).toBeGreaterThan(5)
      expect(dict.portal.phoneLoginHint.length).toBeGreaterThan(5)
      expect(dict.portal.phoneKnownLogin.length).toBeGreaterThan(5)
      expect(dict.msg.company_signed_up.length).toBeGreaterThan(5)
      expect(dict.msg.client_linked.length).toBeGreaterThan(5)
    }
    expect(ar.portal.signupLede).not.toContain('إيميلك')
  })
})
