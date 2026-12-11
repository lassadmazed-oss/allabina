import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { localizedLink, notificationLine, PARTNER_NOTIFICATION_KINDS, STAFF_NOTIFICATION_KINDS } from '@/lib/notifications'
import { buildNotice } from '@/lib/notify-email-text'

/**
 * الإشعارات — المرحلة الثانية من خطّة 21/11/2026: «ميل لينا احنا وميل للحريف، وفما بوب اب بتاع
 * النوتيفيكاسيون … يحلّ هو البلاتفورم يلقاها». لا SMS.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261215090000_notifications.sql')
const LRI = '⁦'

describe('القاعدة', () => {
  it('الفريق يُبلَّغ حسب صلاحيته: موظّف مفعَّل عنده الصلاحية، لا غير', () => {
    const fn = SQL.slice(SQL.indexOf('create function notify_staff('), SQL.indexOf('create function queue_email('))
    expect(fn).toContain("where u.kind = 'staff' and u.status = 'active' and rp.permission_code = p_permission")
  })

  it('كلّ حدث مكتوب بـtrigger: لا عملية تنساه مهما كان طريقها', () => {
    for (const trg of [
      'housing_requests_notify_trg after insert on housing_requests',
      'housing_requests_architect_trg after insert or update of architect_id on housing_requests',
      'partner_leads_notify_trg after insert on partner_leads',
      'client_offers_sent_trg after insert on client_offers',
      'client_offers_answered_trg after update of status on client_offers',
      'application_history_notify_trg after insert on application_history',
      'pro_applications_notify_trg after insert on pro_applications',
      'ad_requests_notify_trg after insert on ad_requests',
      'suppliers_notify_trg after insert or update of requested_pack on suppliers',
      'site_reports_notify_trg after update of status on site_reports',
      'estimate_versions_notify_trg after update of status on estimate_versions',
    ]) {
      expect(SQL, trg).toContain(`create trigger ${trg}`)
    }
  })

  it('من يُبلَّغ بماذا: المطالب لمن يعالجها، الأجوبة على العروض لمن يقرّر، التقارير والديفيات لمن يصادق', () => {
    expect(SQL).toContain("notify_staff('citizens.manage', 'staff.request_new'")
    expect(SQL).toContain("notify_staff('citizens.decide', 'staff.offer_answered'")
    expect(SQL).toContain("notify_staff('sites.validate', 'staff.report_submitted'")
    expect(SQL).toContain("notify_staff('estimates.validate', 'staff.estimate_submitted'")
  })

  it('أنواع الإشعار القديمة تبقى، والجديدة نفس القائمة في الكود', () => {
    // النوع المضاف بعدها (استرجاع كلمة السرّ، 23/11/2026) يعيد كتابة القيد كاملاً في ترحيله
    const RESET = readFileSync('supabase/migrations/20261219090000_recuperation_email.sql', 'utf8')
    // طلب سلعة من حضيرة (24/11/2026) أُضيف بعد الاثنين: قيده في ترحيله
    // واستلام السلعة من الحضيرة (25/11/2026) بعدهم كلّهم: قيده في ترحيله (tests/reception-chantier.test.ts)
    const before = (x: string) => x !== 'staff.site_need' && x !== 'staff.site_delivery' && x !== 'staff.site_transport' && x !== 'staff.report_issue' && x !== 'staff.site_need_approved' && x !== 'staff.purchase_submitted' && x !== 'staff.purchase_validated' && x !== 'staff.invoice_recorded' && x !== 'staff.price_proposed' && x !== 'staff.material_proposed' && x !== 'staff.article_pending' && x !== 'staff.banner_pending' && x !== 'staff.model_submitted' && x !== 'staff.client_document' && x !== 'staff.estimate_validated' && x !== 'staff.metre_validated' && x !== 'staff.prospect_referred' && x !== 'staff.story_media' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report' && x !== 'staff.consultation'
    for (const k of ['request_status', 'client_offer', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.citizen_new' && before(x)), ...PARTNER_NOTIFICATION_KINDS].filter((x) => x !== 'staff.mission' && x !== 'partner.mission')) expect(RESET, k).toContain(`'${k}'`)
    // وبعده كود SMS (23/11/2026): قائمته تحمل الكلّ، ومنها نوع الاسترجاع — لا ترحيل يرفض ما كتبه الآخر
    const CODE = readFileSync('supabase/migrations/20261220090000_code_sms.sql', 'utf8')
    for (const k of ['request_status', 'client_offer', ...STAFF_NOTIFICATION_KINDS.filter(before), ...PARTNER_NOTIFICATION_KINDS].filter((x) => x !== 'staff.mission' && x !== 'partner.mission')) expect(CODE, k).toContain(`'${k}'`)
    // والأخير يحمل الكلّ: لا ترحيل يرفض ما كتبه الذي قبله
    const NEED = readFileSync('supabase/migrations/20270103093000_chef_jour.sql', 'utf8')
    for (const k of ['request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.site_delivery' && x !== 'staff.site_transport' && x !== 'staff.report_issue' && x !== 'staff.site_need_approved' && x !== 'staff.purchase_submitted' && x !== 'staff.purchase_validated' && x !== 'staff.invoice_recorded' && x !== 'staff.price_proposed' && x !== 'staff.material_proposed' && x !== 'staff.article_pending' && x !== 'staff.banner_pending' && x !== 'staff.model_submitted' && x !== 'staff.client_document' && x !== 'staff.estimate_validated' && x !== 'staff.metre_validated' && x !== 'staff.prospect_referred' && x !== 'staff.story_media' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report'), ...PARTNER_NOTIFICATION_KINDS].filter((x) => x !== 'staff.mission' && x !== 'partner.mission')) expect(NEED, k).toContain(`'${k}'`)
    for (const k of ['request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.password_reset' && x !== 'staff.citizen_new' && before(x)), ...PARTNER_NOTIFICATION_KINDS].filter((x) => x !== 'staff.mission' && x !== 'partner.mission')) {
      expect(SQL, k).toContain(`'${k}'`)
    }
  })

  it('المعماري المختار: طلب اتّصال مربوط بالمطلب، بلا رقم ملصوق في جملة', () => {
    const fn = SQL.slice(SQL.indexOf('create function on_request_architect()'), SQL.indexOf('create trigger housing_requests_architect_trg'))
    expect(fn).toContain("values (new.architect_id, c.id, new.id, 'chosen', c.full_name, c.phone, left(new.description, 1000))")
    expect(fn).not.toMatch(/\|\| new\.ref|desired_area_m2::text/)
    expect(SQL).toContain("check (kind in ('contact', 'consultation', 'financing', 'chosen'))")
  })

  it('الإيميل: طابور يُكتب في القاعدة، وثلاثة أنواع جديدة في الصندوق', () => {
    expect(SQL).toContain("audience text not null check (audience in ('team', 'citizen', 'partner'))")
    expect(SQL).toContain("'notify.team', 'notify.client', 'notify.partner'")
    expect(SQL).toContain('create index notification_emails_pending_idx')
  })
})

describe('النصّ والرابط', () => {
  const base = { id: 1, request_id: null, read_at: null, created_at: '2026-11-21T10:00:00Z' }

  it('الرابط بلا لغة ← بلغة القارئ؛ رابط خارجي أو غريب يُرمى', () => {
    expect(localizedLink('/admin/demandes/x', 'ar')).toBe('/ar/admin/demandes/x')
    expect(localizedLink('//evil.example', 'ar')).toBeNull()
    expect(localizedLink('https://evil.example', 'fr')).toBeNull()
    expect(localizedLink(null, 'ar')).toBeNull()
  })

  it('المرجع وحده، والجملة بلغة القارئ', () => {
    const line = notificationLine({ ...base, kind: 'staff.request_new', payload: { ref: 'DEM-00012' }, link: '/admin/demandes/x' }, ar, 'ar')
    expect(line.text).toBe(ar.notify.kinds['staff.request_new'])
    expect(line.ref).toBe('DEM-00012')
    expect(line.href).toBe('/ar/admin/demandes/x')
    const answered = notificationLine({ ...base, kind: 'staff.offer_answered', payload: { ref: 'DEM-1', status: 'declined' }, link: null }, fr, 'fr')
    expect(answered.text).toBe(fr.notify.kinds.offer_declined)
  })

  it('الإشعارات القديمة بلا رابط تلقى رابطها', () => {
    const old = notificationLine({ ...base, request_id: 'r1', kind: 'client_offer', payload: { ref: 'DEM-1' }, link: null }, ar, 'ar')
    expect(old.href).toBe('/ar/citoyen/demandes/r1#offre')
  })

  it('كلّ نوع له جملة باللغتين، ولا رقم في الجمل العربية', () => {
    expect(Object.keys(ar.notify.kinds).sort()).toEqual(Object.keys(fr.notify.kinds).sort())
    expect(Object.keys(ar.notify.email).sort()).toEqual(Object.keys(fr.notify.email).sort())
    for (const k of [...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report'), ...PARTNER_NOTIFICATION_KINDS]) expect((ar.notify.kinds as Record<string, string>)[k], k).toBeTruthy()
    const walk = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(walk) : [])
    for (const s of walk(ar.notify)) expect(s, s).not.toMatch(/[0-9]/)
  })
})

describe('الإيميل: ملخّص كامل قبل أيّ بعث', () => {
  const ctx = { t: ar, locale: 'ar' as const, site: 'https://www.allabina.site', governorate: (c: string) => (c === '61' ? 'صفاقس' : null), name: 'حريف' }

  it('للفريق: المطلب، الحريف وهاتفه، وكلّ ما قاله — والأرقام معزولة', () => {
    const n = buildNotice({ audience: 'team', kind: 'request_new', link: '/admin/demandes/x', payload: { ref: 'DEM-00012', work_kind: 'immeuble', governorate: '61', area: 480, floors: 4, budget: 200000, has_plan: false, client: 'حريف', phone: '29000001' } }, ctx)!
    const labels = n.recap.map(([l]) => l)
    for (const l of [ar.notify.email.request, ar.notify.email.client, ar.notify.email.phone, ar.notify.email.kind, ar.notify.email.governorate, ar.notify.email.area, ar.notify.email.floors, ar.notify.email.budget, ar.notify.email.plan]) expect(labels, l).toContain(l)
    expect(n.recap.find(([l]) => l === ar.notify.email.request)![1].startsWith(LRI)).toBe(true)
    expect(n.link).toEqual([ar.notify.email.open, 'https://www.allabina.site/ar/admin/demandes/x'])
  })

  it('للحريف: العرض بمبلغه وتاريخه ورابطه', () => {
    const n = buildNotice({ audience: 'citizen', kind: 'offer_sent', link: '/citoyen/demandes/r/offre/o', payload: { ref: 'DEM-1', offer: 'OFT-1', amount: 1000, valid_until: '2026-12-31' } }, ctx)!
    expect(n.recap.map(([l]) => l)).toEqual([ar.notify.email.request, ar.notify.email.offer, ar.notify.email.amountHt, ar.notify.email.validUntil])
    expect(n.link?.[1]).toBe('https://www.allabina.site/ar/citoyen/demandes/r/offre/o')
  })

  it('نوع مجهول لا يُبعث', () => {
    expect(buildNotice({ audience: 'team', kind: 'nothing', link: null, payload: {} }, ctx)).toBeNull()
  })
})

describe('الشاشات', () => {
  it('الجرس والنافذة في الفضاءات الثلاثة', () => {
    expect(read('components/Shell.tsx')).toContain('<NotificationCenter')
    // كلّ فضاء جرسو (04/12/2026، «الجرس كلّ فضاء وحدو» — tests/notifs-espace.test.ts)
    for (const [f, space] of [
      ['app/[locale]/admin/layout.tsx', 'admin'],
      ['app/[locale]/citoyen/(espace)/layout.tsx', 'client'],
      ['app/[locale]/fournisseur/(portal)/layout.tsx', 'company'],
    ]) {
      expect(read(f), f).toContain(`getBell(session.userId, t, locale, '${space}')`)
    }
  })

  it('الإشعار الجديد يرنّ مرّة (سطر قصير، والنافذة ما تطلعش وحدها، 09/12/2026) — التذكّر في القاعدة من 29/11 (tests/notifs-maqrouwa.test.ts)', () => {
    const c = read('components/NotificationCenter.tsx')
    expect(c).toContain('setToast({ text: toastText, ids: freshKey })')
    expect(c).not.toContain('ref.current.showModal()')
    expect(c).toContain('!x.seen')
  })

  it('الإيميلات تُبعث بعد كلّ عملية فيها حدث، وبعد الصفحة، ومن الـcron', () => {
    const after = 'after(() => flushNotificationEmails())'
    for (const [f, fns] of Object.entries({
      'lib/actions/citizen-portal.ts': ['depositRequestAction', 'submitComplementAction'],
      'lib/actions/client-offers.ts': ['sendClientOfferAction', 'respondClientOfferAction'],
      'lib/actions/citizens.ts': ['requestCitizenDetailsAction', 'moveHousingRequestAction', 'decideHousingRequestAction'],
      'lib/actions/partners.ts': ['sendPartnerLeadAction'],
      'lib/actions/ads.ts': ['submitAdRequestAction'],
      'lib/actions/board.ts': ['sendBoardAction'],
    })) {
      const src = read(f)
      for (const fn of fns) {
        const start = src.indexOf(`export async function ${fn}(`)
        expect(src.slice(start, start + 500), `${f}: ${fn}`).toContain(after)
      }
    }
    expect(read('lib/notification-queries.ts')).toContain(after)
    expect(read('app/api/cron/emails/route.ts')).toContain('flushNotificationEmails(200)')
  })

  it('حجم الملفّات: حارس واحد في كلّ صفحة، تحت سقف الاستضافة', () => {
    expect(read('components/UploadLimit.tsx')).toContain('export const UPLOAD_FORM_MAX_BYTES = 4 * 1024 * 1024')
    expect(read('app/[locale]/layout.tsx')).toContain('<UploadLimit message={getDict(locale).notify.uploadTooBig} />')
  })

  it('الحريف: الإيميل لازم عند التسجيل (10/12/2026)، وصالح', () => {
    const src = read('lib/actions/citizen-portal.ts')
    // signupEmailError → isEmailAddress: 254 حرف على الأكثر قبل النمط (السيكيوريتي، 24/11/2026)
    expect(src).toContain('const mailError = signupEmailError(values.email)')
    expect(src).toContain('if (mailError) return { error: mailError, values }')
    expect(src).toContain('email: values.email || null')
  })
})

describe('قرارات 21/11/2026 بعد المراجعة', () => {
  it('«العروض السكنية نخبيوها»: الصفحة غير موجودة، ولا رابط لها، والمعطيات باقية', () => {
    expect(read('lib/public-paths.ts')).toContain('export const HOUSING_OFFERS_VISIBLE = false')
    expect(read('app/[locale]/offres/page.tsx')).toContain('if (!HOUSING_OFFERS_VISIBLE) notFound()')
    for (const f of ['app/[locale]/page.tsx', 'components/PublicHeader.tsx', 'app/[locale]/admin/layout.tsx']) {
      expect(read(f), f).not.toMatch(/\/offres[`'"]/)
    }
  })

  it('الملفّ العائلي والمالي في طلب التمويل وحده: مخبّى من مسار المطلب', () => {
    expect(read('lib/citizens.ts')).toContain('export const FAMILY_FINANCE_FILE = false')
    expect(read('app/[locale]/admin/demandes/[id]/page.tsx')).toContain('{FAMILY_FINANCE_FILE && (')
    expect(read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')).toContain('{FAMILY_FINANCE_FILE && request.details_requested_at')
    expect(read('app/[locale]/citoyen/(espace)/demandes/[id]/complement/page.tsx')).toContain('if (!FAMILY_FINANCE_FILE || !isUuid(id)) notFound()')
    expect(read('app/[locale]/admin/citoyens/[id]/page.tsx')).toContain("const canFinance = FAMILY_FINANCE_FILE && has('citizens.finance')")
  })

  it('قرار 21/11 (تليفون الحريف للبنك والمعماري برك) كان في ترحيل الإشعارات، وتبدّل في 04/12 (tests/devis-direct.test.ts)', () => {
    // الأصل يقعد كيف ما هو في الترحيل القديم؛ الترحيل الجديد يعاود يكتب الدالّة
    expect(SQL).toContain("v_direct := s.trade in ('architecte', 'architecteinterieur', 'banque');")
    expect(read('lib/partners.ts')).not.toContain('DIRECT_CONTACT_TRADES')
    expect(read('lib/partner-queries.ts')).not.toContain('withPhone')
    // V4 (07/12/2026): the company's own requests, by tab (components/espaces/server/leads.ts)
    expect(read('app/[locale]/fournisseur/(portal)/contacts/page.tsx')).toContain('getPartnerLeads(session.supplierId, tab)')
  })

  it('تليفون الشريك للعموم في الباكات الكلّ («خليه للباكيت الكل»)، والخانة تقعد في الإدارة', () => {
    const sql = read('supabase/migrations/20261215100000_telephone_partenaires.sql')
    expect(sql).toContain('update packs set shows_phone = true where not shows_phone;')
    expect(sql).toContain('alter table packs alter column shows_phone set default true;')
    expect(read('app/[locale]/admin/packs/page.tsx')).toContain("['shows_phone', p.showsPhone, true],")
  })
})

describe('رابط «تقرير ورشة يستنّى المصادقة» (25/11/2026: كان يحلّ صفحة 404)', () => {
  const FIX = read('supabase/migrations/20270111090000_lien_rapport.sql')
  const LINK = "'/admin/chantiers/' || new.project_id || '/rapport/' || to_char(new.report_date, 'YYYY-MM-DD') || '?step=envoi'"

  it('الرابط بالتاريخ، كيما الصفحة /rapport/[date] — موش برقم التقرير', () => {
    expect(existsSync('app/[locale]/admin/chantiers/[id]/rapport/[date]/page.tsx')).toBe(true)
    const report = read('app/[locale]/admin/chantiers/[id]/rapport/[date]/page.tsx')
    expect(report).toContain('const valid = isUuid(id) && isIsoDate(date)')
    expect(report.indexOf("const session = await requireStaff(locale, 'sites.work')")).toBeLessThan(report.indexOf('if (!valid) notFound()'))
    expect(FIX).toContain('create or replace function on_report_submitted()')
    expect(FIX).toContain(LINK)
    expect(FIX).not.toContain("'/rapport/' || new.id")
  })

  it('آخر تعريف للدالّة هو المصلَّح', () => {
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    const last = files.filter((f) => read(`supabase/migrations/${f}`).includes('function on_report_submitted()')).pop()
    expect(last).toBe('20270111090000_lien_rapport.sql')
  })

  it('الإشعارات اللي تبعثت قبل تتصلّح، نفس التقرير', () => {
    expect(FIX).toContain("where n.kind = 'staff.report_submitted'")
    expect(FIX).toContain("and n.link = '/admin/chantiers/' || r.project_id || '/rapport/' || r.id;")
    expect(FIX).toContain("set link = '/admin/chantiers/' || r.project_id || '/rapport/' || to_char(r.report_date, 'YYYY-MM-DD') || '?step=envoi'")
  })
})
