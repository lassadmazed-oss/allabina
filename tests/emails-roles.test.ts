import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { directData, type DirectTarget } from '@/lib/direct-email-data'
import { buildRequest, sameDomain, senderOf, smtpMail, type SmtpEmailConfig } from '@/lib/email-core'
import { CLIENT_TOPICS, PARTNER_TOPICS, SENDER_TOPICS, cleanRoleEmail, senderFromRole, topicOfKind } from '@/lib/email-senders'
import { EMAIL_KINDS, renderEmail } from '@/lib/email-templates'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * كلّ دور وإيميلو (21/11/2026): «every role fill its own email … its to the clients from us». الإيميلات اللي
 * تخرج للحريف وللشريك تخرج من عنوان الدور، والإيميل المكتوب باليد من الإدارة، والتجربة لأيّ عنوان.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20261216090000_emails_roles.sql')
const SMTP: SmtpEmailConfig = { provider: 'smtp', host: 'smtp.hostinger.com', port: 465, user: 'contact@allabina.site', password: 'x', from: { name: 'اللَّبنة — AL LABINA', email: 'contact@allabina.site' } }
const COMMERCIAL = { code: 'agent_commercial', name_ar: 'عون تجاري', name_fr: 'Agent commercial', email: 'commercial@allabina.site' }

describe('العشرة عناوين اللي عملهم في Hostinger', () => {
  it('كلّ دور موظّف بعنوانو، ورئيس الحضيرة على projets@', () => {
    for (const [code, email] of [
      ['super_admin', 'direction'],
      ['admin', 'administration'],
      ['resp_financier', 'finance'],
      ['resp_technique', 'technique'],
      ['ingenieur', 'ingenieur'],
      ['resp_achats', 'achats'],
      ['agent_commercial', 'commercial'],
      ['chef_projet', 'projets'],
      ['chef_chantier', 'projets'],
      ['architecte', 'architecte'],
      ['architecte_interieur', 'interieur'],
    ])
      expect(SQL).toMatch(new RegExp(`\\('${code}',\\s+'${email}@allabina\\.site'\\)`))
    // ما يكتبش فوق عنوان تبدّل من الشاشة
    expect(SQL).toContain('and r.email is null')
  })

  it('خمس حالات، وكلّ وحدة بدورها، والجدول مسكّر', () => {
    expect([...CLIENT_TOPICS, ...PARTNER_TOPICS].sort()).toEqual([...SENDER_TOPICS].sort())
    for (const topic of SENDER_TOPICS) {
      expect(SQL).toContain(`'${topic}'`)
      expect(ar.mailbox.topics[topic], topic).toBeTruthy()
      expect(fr.mailbox.topics[topic], topic).toBeTruthy()
    }
    expect(SQL).toContain("('client.offer',    'agent_commercial')")
    expect(SQL).toContain("('partner.packs',   'resp_financier')")
    expect(SQL).toContain('alter table email_senders enable row level security;')
  })
})

describe('من أنا دور يخرج كلّ إيميل', () => {
  it('للشريك: الحساب، الباكات، الحرفاء؛ للحريف: العرض وإلّا متابعة المطلب؛ للفريق: لا شيء', () => {
    expect(topicOfKind('partner.welcome')).toBe('partner.account')
    expect(topicOfKind('partner.activated')).toBe('partner.account')
    for (const k of ['pack.requested', 'pack.subscribed', 'pack.ending', 'pack.ended', 'pack.reminder'] as const) expect(topicOfKind(k)).toBe('partner.packs')
    expect(topicOfKind('notify.partner', 'chosen')).toBe('partner.leads')
    expect(topicOfKind('notify.client', 'offer_sent')).toBe('client.offer')
    expect(topicOfKind('notify.client', 'request_status')).toBe('client.request')
    expect(topicOfKind('notify.client', 'details_request')).toBe('client.request')
    for (const k of EMAIL_KINDS.filter((k) => k.startsWith('team.') || k === 'notify.team' || k.startsWith('direct.'))) expect(topicOfKind(k), k).toBeNull()
  })

  it('الاسم بجانب العنوان والإمضاء تحت الرسالة، بلغة الرسالة', () => {
    expect(senderFromRole(COMMERCIAL, 'ar')).toEqual({ roleCode: 'agent_commercial', email: 'commercial@allabina.site', name: 'اللَّبنة — عون تجاري', signature: 'عون تجاري — فريق اللَّبنة' })
    expect(senderFromRole(COMMERCIAL, 'fr')?.name).toBe('AL LABINA — Agent commercial')
    expect(senderFromRole({ ...COMMERCIAL, email: null }, 'ar')).toBeNull()
    expect(senderFromRole(undefined, 'ar')).toBeNull()
  })

  it('خانة الإيميل: فارغة = بلا عنوان، غلطة = مرفوضة، والحروف الكبيرة تصغر', () => {
    expect(cleanRoleEmail('  Finance@AllaBina.site ')).toEqual({ ok: true, email: 'finance@allabina.site' })
    expect(cleanRoleEmail('')).toEqual({ ok: true, email: null })
    expect(cleanRoleEmail('finance@')).toEqual({ ok: false })
  })
})

describe('النقل: يخرج من عنوان الدور، ولا عنوان من نطاق آخر', () => {
  it('SMTP: «من» عنوان الدور، والجواب يرجع لنفس العنوان', () => {
    const mail = smtpMail(SMTP, { to: { email: 'client@gmail.com' }, subject: 's', text: 't', html: 'h', from: { name: 'اللَّبنة — عون تجاري', email: 'commercial@allabina.site' }, replyTo: 'commercial@allabina.site' })
    expect(mail.from).toEqual({ name: 'اللَّبنة — عون تجاري', address: 'commercial@allabina.site' })
    expect(mail.replyTo).toBe('commercial@allabina.site')
  })

  it('بلا دور: عنوان الصندوق كيف قبل', () => {
    expect(smtpMail(SMTP, { to: { email: 'a@b.tn' }, subject: 's', text: 't', html: 'h' }).from).toEqual({ name: 'اللَّبنة — AL LABINA', address: 'contact@allabina.site' })
  })

  it('عنوان من نطاق آخر ما يُجرَّبش: يخرج من عنوان الصندوق', () => {
    expect(senderOf(SMTP, { from: { name: 'x', email: 'someone@gmail.com' } })).toEqual(SMTP.from)
    expect(sameDomain('finance@allabina.site', 'contact@AllaBina.site')).toBe(true)
    expect(sameDomain('finance@gmail.com', 'contact@allabina.site')).toBe(false)
  })

  it('Brevo وResend زادة', () => {
    const from = { name: 'AL LABINA — Responsable financier', email: 'finance@allabina.site' }
    const brevo = JSON.parse(buildRequest({ provider: 'brevo', apiKey: 'k', from: { name: 'n', email: 'contact@allabina.site' } }, { to: { email: 'a@b.tn' }, subject: 's', text: 't', html: 'h', from }).init.body)
    expect(brevo.sender).toEqual(from)
    const resend = JSON.parse(buildRequest({ provider: 'resend', apiKey: 'k', from: { name: 'n', email: 'contact@allabina.site' } }, { to: { email: 'a@b.tn' }, subject: 's', text: 't', html: 'h', from }).init.body)
    expect(resend.from).toBe('AL LABINA — Responsable financier <finance@allabina.site>')
  })
})

describe('الإيميل المكتوب باليد', () => {
  const target: DirectTarget = {
    audience: 'client',
    id: '00000000-0000-0000-0000-000000000001',
    name: 'حريف التجربة',
    email: 'client@example.com',
    locale: 'ar',
    recap: [
      ['المرجع', 'CIT-0007'],
      ['آخر مطلب', 'DEM-0012'],
      ['الحالة', 'قيد الدراسة'],
    ],
    link: ['ادخل لفضائك', 'https://www.allabina.site/ar/citoyen'],
  }

  it('رسالة الفريق، ثمّ ملخّص ملفّو كاملاً، ثمّ الرابط، والإمضاء متاع الدور', () => {
    const data = directData(target, 'موعد زيارة الأرض', 'السلام عليكم،\n\nنحبّو نجيو نشوفو الأرض نهار السبت.\n', 'عون تجاري — فريق اللَّبنة')
    expect(data.notice?.intro).toEqual(['السلام عليكم،', 'نحبّو نجيو نشوفو الأرض نهار السبت.'])
    const mail = renderEmail('direct.client', 'ar', data, 'https://www.allabina.site')
    expect(mail.subject).toBe('موعد زيارة الأرض')
    for (const part of ['مرحباً حريف التجربة', 'نحبّو نجيو نشوفو الأرض نهار السبت.', 'المرجع: CIT-0007', 'آخر مطلب: DEM-0012', 'الحالة: قيد الدراسة', 'ادخل لفضائك: https://www.allabina.site/ar/citoyen', 'عون تجاري — فريق اللَّبنة']) expect(mail.text, part).toContain(part)
    expect(mail.text).not.toContain('\nفريق اللَّبنة\n')
  })

  it('بلا دور: «فريق اللَّبنة» كيف قبل', () => {
    expect(renderEmail('direct.partner', 'fr', directData({ ...target, locale: 'fr', name: 'Société test' }, 'Objet', 'Message'), 'https://www.allabina.site').text).toContain('L’équipe AL LABINA')
  })

  it('التجربة تقول من أنا عنوان خرجت وإلى من', () => {
    const mail = renderEmail('team.test', 'ar', { company: '', sentFrom: 'finance@allabina.site', sentTo: 'me@gmail.com' }, 'https://www.allabina.site')
    expect(mail.subject).toContain('finance@allabina.site')
    expect(mail.text).toContain('بُعثت من: finance@allabina.site')
    expect(mail.text).toContain('إلى: me@gmail.com')
  })

  it('الملخّص يتحسب من القاعدة، والإيميل يخرج بلغة الحريف، والنتيجة ترجع فوق ورقتو', () => {
    const action = read('lib/actions/emails.ts')
    expect(action).toContain('const target = audience === \'client\' ? await clientTarget(id) : await partnerTarget(id)')
    expect(action).toContain('locale: target.locale,')
    expect(action).toContain('`${sheet}?mail=${mailId}#mail-result`')
    // الإعادة غداً تخرج من نفس العنوان: المرسِل محفوظ في السطر
    const emails = read('lib/emails.ts')
    expect(emails).toContain("const OUTBOX_ROW = 'id, to_email, to_name, subject, body_text, body_html, attempts, from_email, from_name'")
    expect(emails).toContain('replyTo: row.from_email ?? settings.team_email')
  })
})
