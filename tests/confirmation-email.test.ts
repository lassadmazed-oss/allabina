import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AUTH_PATHS, parentOf } from '@/lib/back'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * تأكيد إيميل الشريك (24/11/2026، «إيه، ابدا بتأكيد الإيميل للشريك»): «سجّل شركتك» يفتح الحساب «يستنّى
 * تأكيد الإيميل». يوصلو رابط مع ملخّص تسجيلو؛ ما يدخل، ما يتنبّه الفريق، وما يتبعث الترحيب كان كي يضغط.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20261227090000_confirmation_email.sql')
const LIB = read('lib/partner-confirm.ts')
const ACTIONS = read('lib/actions/partner-confirm.ts')
const AUTH = read('lib/actions/auth.ts')
const CONFIRM_PAGE = read('app/[locale]/fournisseur/confirmer/page.tsx')
const VERIFY_PAGE = read('app/[locale]/fournisseur/inscription/verifier/page.tsx')
const bodyOf = (src: string, name: string) => {
  const start = src.indexOf(`function ${name}(`)
  const next = src.indexOf('\nexport async function', start + 10)
  const nextLocal = src.indexOf('\nasync function', start + 10)
  const ends = [next, nextLocal].filter((i) => i > -1)
  return src.slice(start, ends.length ? Math.min(...ends) : undefined)
}

describe('القاعدة', () => {
  it('الموجودين تأكّدو، والجديد من الموقع فارغ صراحة', () => {
    expect(SQL).toContain('update suppliers set email_confirmed_at = created_at where email_confirmed_at is null;')
    expect(SQL).toContain('alter table suppliers alter column email_confirmed_at set default now();')
    // التسجيل من الموقع ولّا بالرقم (الحساب الواحد، الدفعة الثانية، 26/11/2026): ما فمّاش إيميل دخول يستنّى رابط
    expect(AUTH).not.toContain('email_confirmed_at: null,')
    expect(AUTH).toContain('email_confirmed_at: new Date().toISOString(),')
  })

  it('الرابط: بصمتو وحدها، فريدة، والجدول مقفول', () => {
    expect(SQL).toContain("token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$')")
    expect(SQL).toContain('alter table email_confirmations enable row level security;')
    expect(SQL).not.toMatch(/\btoken text\b/)
    expect(SQL).not.toMatch(/security definer/i)
  })

  it('الفريق يتنبّه كي يتأكّد الإيميل، موش كي يتكتب الفورم', () => {
    const fn = SQL.slice(SQL.indexOf('create or replace function on_supplier_event()'), SQL.indexOf('end $$;'))
    expect(fn).toContain("if tg_op = 'INSERT' then\n    if new.email_confirmed_at is not null then")
    expect(fn).toContain('elsif old.email_confirmed_at is null and new.email_confirmed_at is not null then')
    // طلب الباك ما زال يتنبّه
    expect(fn).toContain("'staff.pack_request'")
    expect(SQL).toContain('after insert or update of requested_pack, email_confirmed_at on suppliers')
  })
})

describe('التسجيل', () => {
  const signup = bodyOf(AUTH, 'supplierSignupAction')
  // الحساب الواحد (الدفعة الثانية، 26/11/2026، «jsut egester it with his number»): الزائر يسجّل برقمو — الحساب
  // بالرقم يتحلّ توّا، بلا رابط. من 12/12/2026 الترحيب يمشي للإيميل المكتوب كيما «افتح شركتك» (قبل: الفريق برك)
  it('التسجيل بالرقم: الحساب يتحلّ توّا، بلا رابط، والترحيب يمشي بعد الردّ', () => {
    expect(signup).toContain('sb().auth.admin.createUser({ email: phoneAlias(phone), password, email_confirm: true })')
    expect(signup).not.toContain('email_confirm: false')
    expect(signup).not.toContain('sendPartnerConfirmation')
    expect(signup).toContain('after(() => emailPartnerSignup(signedUp).catch(() => undefined))')
    expect(signup).not.toContain('{ welcome: false }')
    expect(signup).toContain("redirect(withFlash(`/${locale}/fournisseur`, 'ok', 'company_signed_up'))")
    expect(AUTH).not.toContain('signupAgain')
  })

  it('الروابط اللي خرجت قبل: الحساب اللي ما تأكّدش يطلب رابط جديد، والمأكّد يبقى «مستعمل»', () => {
    expect(ACTIONS).toContain('const account = await unconfirmedPartnerByEmail(email)')
    expect(LIB).toContain(".is('email_confirmed_at', null).maybeSingle()")
  })

  it('الرابط يتحلّ على الشاشة في جهاز التطوير وحدو', () => {
    // الرابط يرجع للشاشة كان ما خرجش وفي جهاز التطوير (sendPartnerConfirmation تبطلو في غير ذلك)
    expect(LIB).toContain("if (outcome !== 'sent' && !(await onDevMachine())) {")
    expect(LIB).toContain("export const onDevMachine = async (): Promise<boolean> => devLoginEnabled((await headers()).get('host'))")
  })
})

describe('الرابط والإيميل', () => {
  it('32 بايت، يومين، مرّة واحدة، والجديد يبطل القديم', () => {
    expect(LIB).toContain("randomBytes(32).toString('base64url')")
    expect(LIB).toContain('export const CONFIRM_TTL_HOURS = 48')
    const send = bodyOf(LIB, 'sendPartnerConfirmation')
    expect(send.indexOf(".update({ used_at: now.toISOString() }).eq('user_id', account.userId).is('used_at', null)")).toBeLessThan(send.indexOf('.insert('))
    const consume = bodyOf(LIB, 'consumeConfirmation')
    expect(consume).toContain(".is('used_at', null)")
    expect(consume).toContain(".gt('expires_at', new Date().toISOString())")
  })

  it('الإيميل يحمل ملخّص التسجيل كامل، والسجلّ يحفظ نسخة بلا الرابط', () => {
    const send = bodyOf(LIB, 'sendPartnerConfirmation')
    for (const label of ['mailCompany', 'mailContact', 'mailPhone', 'mailTrade', 'mailGovernorate', 'mailLogin', 'mailState', 'mailValid']) expect(send, label).toContain(`c.${label}`)
    expect(send).toContain('await sendSecretEmail({')
    expect(send).toContain('data: { company, notice: notice(`${siteUrl()}${verifyPage(account.locale)}`) }')
    expect(send).toContain('secretData: { company, notice: notice(`${siteUrl()}${confirmPage(account.locale, token)}`) }')
  })

  it('الحلّان ما يأكّدش: الصفحة تورّي الشركة، والضغطة هي اللي تأكّد', () => {
    expect(CONFIRM_PAGE).toContain('await peekConfirmation(token)')
    expect(CONFIRM_PAGE).not.toContain('consumeConfirmation')
    expect(CONFIRM_PAGE).toContain('<form action={confirmPartnerEmailAction}')
    expect(CONFIRM_PAGE).toContain('<bdi className="font-semibold text-ink">{pending.company}</bdi>')
  })

  it('الضغطة: الإيميل هو نفسو، الحساب شريك، يتأكّد ثمّ يدخل', () => {
    const confirm = bodyOf(ACTIONS, 'confirmPartnerEmailAction')
    expect(confirm).toContain('!sameEmail(user.email as string, used.email)')
    expect(confirm).toContain("user.kind !== 'supplier' || user.status !== 'active'")
    expect(confirm.indexOf('await confirmPartnerAccount(')).toBeLessThan(confirm.indexOf('await openSessionFor('))
  })

  it('«ابعثلي رابط جديد»: حدّ للجهاز وللحساب، نفس الجواب، والبعث بعد الردّ', () => {
    const resend = bodyOf(ACTIONS, 'resendPartnerConfirmAction')
    expect(resend).toContain("await takeFormSlot('partner_confirm')")
    expect(resend).toContain("(await resendDecision(account.userId)) !== 'send'")
    expect(resend).toContain('after(async () => {')
    expect(resend.match(/redirect\(withFlash\(page, 'ok', 'confirm_resent'\)\)/g)).toHaveLength(1)
    expect(LIB).toContain('export const RESENDS_PER_HOUR = 3')
  })
})

describe('التأكيد من بلايص أخرى', () => {
  it('الفريق يفعّل بعد ما كلّمو: الإيميل يتأكّد زادة (وإلّا حساب مفعَّل ما يدخلش)', () => {
    expect(read('lib/actions/suppliers.ts')).toContain("if (to === 'active') await confirmPartnerAccount(id, { welcome: false })")
  })

  it('رمز «نسيت كلمة السرّ» على إيميل الدخول يأكّد زادة', () => {
    const portal = read('lib/actions/citizen-portal.ts')
    const redeem = portal.slice(portal.indexOf('async function redeemAccountCode('), portal.indexOf('export async function redeemCodeAction('))
    expect(redeem.indexOf('await spendUserCode(codeRow)')).toBeLessThan(redeem.indexOf('await confirmPartnerAccount('))
  })

  it('الدخول قبل التأكيد: يتقالو، ويلقى منين يطلب رابط', () => {
    expect(AUTH).toContain("if (error?.code === 'email_not_confirmed') return { error: 'unconfirmed', email }")
    // وحتّى كان خادم التوثيق خلّاه يدخل: الشفرة تخرّجو
    const login = bodyOf(AUTH, 'loginAction')
    expect(login).toContain('if (partner && !partner.email_confirmed_at) {')
    expect(login.indexOf("await client.auth.signOut({ scope: 'local' })")).toBeGreaterThan(login.indexOf('if (partner && !partner.email_confirmed_at) {'))
    expect(login.indexOf("return { error: 'unconfirmed', email }", login.indexOf('if (partner && !partner.email_confirmed_at) {'))).toBeGreaterThan(-1)
    expect(read('components/ds/auth/LoginFormDs.tsx')).toContain('/fournisseur/inscription/verifier#resend')
  })

  it('الإدارة تشوف «الإيميل ما تأكّدش»', () => {
    // V4 (agent 4): the list is now the Partners board; the view carries the flag, the row shows it
    expect(read('supabase/migrations/20270409090004_v4_4_admin_areas_partner_flow.sql')).toContain('(s.user_id is not null and s.email_confirmed_at is null) as email_unconfirmed')
    const board = read('components/admin/areas/partners/PartnersBoard.tsx')
    expect(board).toContain('r.email_unconfirmed ? (')
    expect(board).toContain('{t.suppliers.emailUnconfirmed}')
    expect(read('components/admin/areas/partners/PartnerFile.tsx')).toContain('<span id="supplier-email-unconfirmed">')
  })
})

describe('الصفحات والكلمات', () => {
  it('صفحتين بلا رأس، و«رجوع» منهم للتسجيل', () => {
    expect(AUTH_PATHS).toContain('/fournisseur/inscription/verifier')
    expect(AUTH_PATHS).toContain('/fournisseur/confirmer')
    expect(parentOf('/ar/fournisseur/confirmer')).toBe('/ar/fournisseur/inscription/verifier')
    expect(VERIFY_PAGE).toContain('robots: { index: false }')
    expect(CONFIRM_PAGE).toContain('robots: { index: false }')
    // لا إيميل في العنوان
    expect(VERIFY_PAGE).not.toMatch(/searchParams: Promise<\{[^}]*email/)
  })

  it('بالعربي والفرنسي، بنفس المفاتيح', () => {
    expect(Object.keys(fr.confirm).sort()).toEqual(Object.keys(ar.confirm).sort())
    for (const dict of [ar, fr]) {
      for (const v of Object.values(dict.confirm)) expect(v).toBeTruthy()
      const msg = dict.msg as Record<string, string>
      const err = dict.err as Record<string, string>
      for (const k of ['confirm_sent', 'confirm_resent', 'email_confirmed', 'confirm_dev']) expect(msg[k], k).toBeTruthy()
      for (const k of ['confirm_not_sent', 'confirm_invalid']) expect(err[k], k).toBeTruthy()
      expect(dict.auth.unconfirmed).toBeTruthy()
      expect(dict.suppliers.emailUnconfirmed).toBeTruthy()
    }
  })
})
