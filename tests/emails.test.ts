import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildRequest, emailConfig, failureText, isEmail, parseFrom, providerMessageId, type EmailConfig } from '@/lib/email-core'
import { EMAIL_KINDS, emailWords, plainText, renderEmail, type EmailData } from '@/lib/email-templates'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * الإيميل للشركاء — «اعمل الايميل … مهمّ جدّاً: كلّهم نورمالمون عندهم لي ايميل خاطر نتعاملو مع
 * البروفيسيونال … الميل يجيه من اللَّبنة، وبطبيعة احنا نكلّموه زادة» (صاحب المشروع، 19/11/2026).
 * و«الخلاص مش عبر المنصّة، كيف ما اتّفقنا». الرسائل القصيرة مؤجَّلة بكلمته.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261127090000_emails.sql')
const EMAILS = read('lib/emails.ts')
const SITE = 'https://www.allabina.site'

const DATA: EmailData = {
  company: 'شركة التجربة',
  supplierId: '11111111-1111-4111-8111-111111111111',
  ref: 'FRN-0042',
  trade: 'موادّ البناء',
  email: 'contact@exemple.tn',
  phone: '29000001',
  pack: 'المهني',
  monthlyPrice: 119,
  startsOn: '2026-11-19',
  endsOn: '2027-11-19',
  months: 12,
  invoiceRef: 'FAC-2026-00042',
  discount: 0,
  amountHt: 1428,
  amountVat: 271.32,
  amountTtc: 1699.32,
  daysLeft: 12,
}

describe('كلّ رسالة تحمل ملخّصها كاملاً، باللغتين', () => {
  it('عشرة أنواع، ولكلٍّ اسمٌ عند الفريق باللغتين — ونفس القائمة في قيد القاعدة', () => {
    const list = SQL.match(/check \(kind in \(([\s\S]*?)\)\)/)
    expect([...list![1].matchAll(/'([a-z_.]+)'/g)].map((m) => m[1]).sort()).toEqual([...EMAIL_KINDS].sort())
    for (const dict of [ar, fr]) for (const kind of EMAIL_KINDS) expect((dict.partners.emKinds as Record<string, string>)[kind], kind).toBeTruthy()
    expect(Object.keys(emailWords('ar')).sort()).toEqual(Object.keys(emailWords('fr')).sort())
  })

  it('الاشتراك: الباك، المدّة، الفاتورة والمبالغ الثلاثة — و«الخلاص خارج المنصّة»', () => {
    for (const locale of ['ar', 'fr'] as const) {
      const mail = renderEmail('pack.subscribed', locale, DATA, SITE)
      for (const part of ['شركة التجربة', 'FRN-0042', 'المهني', 'FAC-2026-00042', '19/11/2026', '19/11/2027', '1 428,000', '271,320', '1 699,320']) {
        expect(mail.text, `${locale} text ${part}`).toContain(part)
      }
      expect(mail.subject).toContain('FAC-2026-00042')
      expect(mail.text).toContain(emailWords(locale).offPlatform)
      expect(mail.html).toContain(`${SITE}/${locale}/fournisseur/abonnement`)
      expect(mail.html).toContain(`dir="${locale === 'ar' ? 'rtl' : 'ltr'}"`)
    }
    // تخفيضٌ صفر لا يُكتب؛ تخفيضٌ موجود يُكتب
    expect(renderEmail('pack.subscribed', 'ar', DATA, SITE).text).not.toContain(`${emailWords('ar').discount}:`)
    expect(renderEmail('pack.subscribed', 'ar', { ...DATA, discount: 142.8 }, SITE).text).toContain('142,800')
  })

  it('يقرب من نهايته · انتهى · تذكير: التاريخ، الأيّام الباقية، وما العمل', () => {
    const ending = renderEmail('pack.ending', 'ar', DATA, SITE)
    expect(ending.subject).toContain('19/11/2027')
    expect(ending.text).toContain(`${emailWords('ar').daysLeft}: 12`)
    expect(ending.text).toContain(emailWords('ar').linkRenew)
    const ended = renderEmail('pack.ended', 'ar', DATA, SITE)
    expect(ended.text).toContain(emailWords('ar').endedHidden)
    expect(renderEmail('pack.ended', 'ar', { ...DATA, onFree: true }, SITE).text).toContain(emailWords('ar').endedFree)
    for (const [reminder, key] of [['never', 'reminderNever'], ['ended', 'reminderEnded'], ['ending', 'reminderEnding']] as const) {
      expect(renderEmail('pack.reminder', 'fr', { ...DATA, reminder }, SITE).text, reminder).toContain(emailWords('fr')[key])
    }
  })

  it('الترحيب والتفعيل والطلب: ما سجّله، حالة حسابه، وما الخطوة التالية', () => {
    const welcome = renderEmail('partner.welcome', 'ar', DATA, SITE)
    for (const part of ['شركة التجربة', 'FRN-0042', 'موادّ البناء', 'contact@exemple.tn', '29000001', emailWords('ar').pending]) expect(welcome.text, part).toContain(part)
    const activated = renderEmail('partner.activated', 'fr', DATA, SITE)
    expect(activated.text).toContain(emailWords('fr').activatedStep1)
    expect(activated.text).toContain(emailWords('fr').activatedStep2)
    const requested = renderEmail('pack.requested', 'ar', DATA, SITE)
    expect(requested.subject).toContain('«المهني»')
    expect(requested.text).toContain('119,000')
    // رسالة الفريق تفتح ورقة الشريك
    expect(renderEmail('team.pack_request', 'ar', DATA, SITE).text).toContain(`${SITE}/ar/admin/fournisseurs/${DATA.supplierId}#pack`)
  })

  it('أرقام لاتينية، لا رقم مقلوب، ولا علامة عزل في النصّ الخام', () => {
    for (const kind of EMAIL_KINDS) {
      for (const locale of ['ar', 'fr'] as const) {
        const mail = renderEmail(kind, locale, { ...DATA, reminder: 'ended' }, SITE)
        const all = `${mail.subject}\n${mail.text}\n${mail.html}`
        expect(all, `${kind} ${locale}`).not.toMatch(/[٠-٩۰-۹]/)
        expect(`${mail.subject}\n${mail.text}`, `${kind} ${locale}`).not.toMatch(/[⁦⁩ ]/)
        expect(mail.html, `${kind} ${locale}`).not.toMatch(/[⁦⁩]/)
        expect(mail.subject.length).toBeGreaterThan(5)
      }
    }
    expect(plainText('⁦' + '1 428,000' + '⁩ د.ت')).toBe('1 428,000 د.ت')
    // في HTML: الرقم المعزول عنصرٌ باتّجاهه
    expect(renderEmail('pack.requested', 'ar', DATA, SITE).html).toContain('<span dir="ltr" style="unicode-bidi:isolate;white-space:nowrap">119,000</span>')
  })

  it('ما يكتبه الشريك لا يصير HTML: اسم شركة فيه وسمٌ يُعرض حرفاً', () => {
    const mail = renderEmail('partner.welcome', 'fr', { ...DATA, company: '<script>alert(1)</script> & Co' }, SITE)
    expect(mail.html).not.toContain('<script>')
    expect(mail.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; Co')
  })

  it('لا رابط خلاص ولا مزوّد دفع في أيّ رسالة', () => {
    for (const file of ['lib/email-templates.ts', 'lib/emails.ts', 'lib/email-core.ts']) {
      expect(read(file), file).not.toMatch(/stripe|paymee|konnect|flouci|checkout|card_number|iban/i)
    }
  })
})

describe('النقل: المزوّد من البيئة، والمفتاح في الرأس وحده', () => {
  const config = (provider: 'brevo' | 'resend'): EmailConfig => ({ provider, apiKey: 'test-key-not-real', from: { name: 'AL LABINA', email: 'contact@allabina.site' } })
  const message = { to: { email: 'a@b.tn', name: 'شركة' }, subject: 'موضوع', text: 'نصّ', html: '<p>نصّ</p>', replyTo: 'equipe@allabina.site' }

  it('غير مهيّأ ما دام المفتاح أو عنوان المرسِل ناقصاً أو المزوّد غير معروف', () => {
    expect(emailConfig({})).toBeNull()
    expect(emailConfig({ EMAIL_API_KEY: 'k' })).toBeNull()
    expect(emailConfig({ EMAIL_API_KEY: 'k', EMAIL_FROM: 'pas-une-adresse' })).toBeNull()
    expect(emailConfig({ EMAIL_API_KEY: 'k', EMAIL_FROM: 'contact@allabina.site', EMAIL_PROVIDER: 'autre' })).toBeNull()
    expect(emailConfig({ EMAIL_API_KEY: 'k', EMAIL_FROM: 'AL LABINA <contact@allabina.site>' })).toEqual({ provider: 'brevo', apiKey: 'k', from: { name: 'AL LABINA', email: 'contact@allabina.site' } })
    expect(emailConfig({ EMAIL_API_KEY: 'k', EMAIL_FROM: 'contact@allabina.site', EMAIL_PROVIDER: 'Resend' })?.provider).toBe('resend')
    expect(parseFrom('"اللَّبنة" <contact@allabina.site>')).toEqual({ name: 'اللَّبنة', email: 'contact@allabina.site' })
    expect(isEmail('a@b.tn')).toBe(true)
    for (const bad of ['', 'a@b', 'a b@c.tn', 'a@b.tn<x>', null, undefined]) expect(isEmail(bad as string | null | undefined), String(bad)).toBe(false)
  })

  it('Brevo: مفتاحه في «api-key»، والرسالة بحقوله', () => {
    const { url, init } = buildRequest(config('brevo'), message)
    expect(url).toBe('https://api.brevo.com/v3/smtp/email')
    expect(init.headers['api-key']).toBe('test-key-not-real')
    expect(JSON.parse(init.body)).toEqual({
      sender: { name: 'AL LABINA', email: 'contact@allabina.site' },
      to: [{ email: 'a@b.tn', name: 'شركة' }],
      subject: 'موضوع',
      htmlContent: '<p>نصّ</p>',
      textContent: 'نصّ',
      replyTo: { email: 'equipe@allabina.site' },
    })
    expect(providerMessageId('brevo', { messageId: '<abc@smtp>' })).toBe('<abc@smtp>')
  })

  it('Resend: مفتاحه في «Authorization»، والرسالة بحقوله', () => {
    const { url, init } = buildRequest(config('resend'), { ...message, replyTo: null })
    expect(url).toBe('https://api.resend.com/emails')
    expect(init.headers.Authorization).toBe('Bearer test-key-not-real')
    expect(JSON.parse(init.body)).toEqual({ from: 'AL LABINA <contact@allabina.site>', to: ['a@b.tn'], subject: 'موضوع', html: '<p>نصّ</p>', text: 'نصّ' })
    expect(providerMessageId('resend', { id: 're_123' })).toBe('re_123')
    expect(providerMessageId('resend', null)).toBeNull()
  })

  it('المفتاح لا يُكتب في عنوان ولا في جسم ولا في سبب فشل', () => {
    for (const provider of ['brevo', 'resend'] as const) {
      const { url, init } = buildRequest(config(provider), message)
      expect(url).not.toContain('test-key-not-real')
      expect(init.body).not.toContain('test-key-not-real')
    }
    expect(failureText(401, '  {"message":"Key   not found"}\n')).toBe('HTTP 401: {"message":"Key not found"}')
    expect(failureText(500, 'x'.repeat(1000)).length).toBeLessThan(260)
    // ولا مفتاح في القاعدة: الجدول لا يحمله، والشفرة تقرؤه من البيئة وحدها
    expect(SQL).not.toMatch(/api_key|secret/i)
    expect(EMAILS).toContain('emailConfig(process.env)')
    // الشريك يشير إلى «users» مرّتين: العلاقة باسم قيدها، وإلّا رجعت القراءة فارغة ولم يُراسَل أحد
    expect(EMAILS).toContain('users!suppliers_user_id_fkey(email, locale)')
  })
})

describe('البعث: يُكتب قبل أن يُبعث، ولا يكسر عملية', () => {
  it('كلّ رسالة سطرٌ في القاعدة، بحالته وسببه', () => {
    expect(SQL).toContain("status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'skipped'))")
    expect(SQL).toContain('dedupe_key text unique')
    expect(SQL).toContain('alter table email_outbox enable row level security;')
    // يُكتب أوّلاً، ثمّ يُحاوَل البعث
    const send = EMAILS.slice(EMAILS.indexOf('export async function sendEmail('), EMAILS.indexOf('// ───────────────────────────────────────────────── من يُراسَل'))
    expect(send.indexOf(".from('email_outbox')")).toBeLessThan(send.indexOf('await dispatch('))
    expect(send).toContain("error.code === '23505' ? 'duplicate' : 'failed'")
    // لا يرمي خطأً: كلّ شيء داخل try
    expect(send).toMatch(/try \{[\s\S]*\} catch \{\s*return 'failed'\s*\}/)
  })

  it('غير مهيّأ أو موقوف: «لم تُبعث» بسببها — ولا تُعاد لاحقاً', () => {
    const dispatch = EMAILS.slice(EMAILS.indexOf('async function dispatch('), EMAILS.indexOf('export type EmailInput'))
    expect(dispatch).toContain("!settings.emails_enabled ? 'disabled' : !config ? 'not_configured' : null")
    expect(dispatch).toContain("update({ status: 'skipped', error: reason })")
    // الإعادة للفاشل وحده
    expect(EMAILS).toContain(".eq('status', 'failed').lt('attempts', RETRY_ATTEMPTS)")
    expect(SQL).toContain('emails_enabled boolean not null default true')
    for (const dict of [ar, fr]) {
      expect((dict.partners.emReasons as Record<string, string>).not_configured).toBeTruthy()
      expect((dict.partners.emReasons as Record<string, string>).disabled).toBeTruthy()
    }
  })

  it('الأحداث الأربعة موصولة: تسجيل، تفعيل (أوّل مرّة)، طلب باك، اشتراك', () => {
    expect(read('lib/actions/auth.ts')).toContain('await emailPartnerSignup(supplier.id)')
    expect(read('lib/actions/suppliers.ts')).toContain("if (to === 'active' && before.status === 'pending') await emailPartnerActivated(id, actor.userId)")
    const partners = read('lib/actions/partners.ts')
    expect(partners).toContain('await emailPackRequested(session.supplierId, pack)')
    expect(partners).toContain('await emailPackSubscribed(String(data), actor.userId)')
    // رسالة واحدة لكلّ حدث
    for (const key of ['`partner.welcome:${supplierId}`', '`partner.activated:${supplierId}`', '`pack.subscribed:${invoice.id}`', '`pack.ending:${c.supplierId}:${renewal.date}`', '`pack.ended:${c.supplierId}:${renewal.date}`', '`pack.reminder:${supplierId}:${todayIso()}`']) {
      expect(EMAILS, key).toContain(key)
    }
  })

  it('التذكير اليومي: مرّة في نصف ساعة على الأكثر، والعنوان يُحمى بالسرّ إن كُتب', () => {
    expect(EMAILS).toContain('.or(`emails_last_run_at.is.null,emails_last_run_at.lt.${gap}`)')
    expect(EMAILS).toContain("if (renewal.kind === 'soon' && supplier.requested_pack) continue")
    expect(EMAILS).toContain("if (renewal.kind === 'ended' && daysBetween(renewal.date, today) > ENDED_WINDOW_DAYS) continue")
    const route = read('app/api/cron/emails/route.ts')
    expect(route).toContain('if (secret && request.headers.get(\'authorization\') !== `Bearer ${secret}`)')
    expect(route).toContain('status: 401')
    expect(JSON.parse(read('vercel.json')).crons).toEqual([{ path: '/api/cron/emails', schedule: '0 7 * * *' }])
  })

  it('زرّا الفريق: تذكير من لوحة المتابعة، ورسالة تجربة — بصلاحية إدارة الشركاء، وفي التدقيق', () => {
    const partners = read('lib/actions/partners.ts')
    for (const name of ['sendPartnerReminderAction', 'sendTestEmailAction']) {
      const start = partners.indexOf(`export async function ${name}(`)
      const body = partners.slice(start, partners.indexOf('\nexport async function ', start + 10))
      expect(body, name).toContain("await requireStaff(locale, 'suppliers.manage')")
      expect(body, name).toContain("audit(actor, 'partner.email'")
    }
    // الحالة تُحسب من القاعدة، لا من النموذج
    expect(partners).toContain('const renewal = renewalOf(subscriptions, todayIso(), settings.renewal_notice_days)')
    for (const dict of [ar, fr]) {
      expect(dict.journal.actions['partner.email']).toBeTruthy()
      for (const code of ['email_logged', 'email_already', 'email_none', 'email_failed', 'email_state', 'team_email_required']) expect((dict.err as Record<string, string>)[code], code).toBeTruthy()
      expect((dict.msg as Record<string, string>).email_sent).toBeTruthy()
    }
  })

  it('لا شيء في الاختبارات ولا في البذور يبعث رسالة حقيقية', () => {
    // المفتاح لا يُكتب في ملفّ مثال البيئة: الأسماء وحدها
    const example = read('.env.example')
    for (const name of ['EMAIL_PROVIDER', 'EMAIL_API_KEY', 'EMAIL_FROM', 'CRON_SECRET']) expect(example, name).toMatch(new RegExp(`^${name}=\\s*$`, 'm'))
  })
})
