import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { FREE_PHOTOS, SUBSCRIPTION_MONTHS, TRADES, isRunning, isTrade, launchLeft, launchOpen, partnerSlug, phoneLabel, photoAllowance, quoteSubscription, refFromSlug } from '@/lib/partners'

/**
 * الشركاء والباكات — المرحلة 1 من وجهة صاحب المشروع (18/11/2026):
 * «اللي ياخذ عندنا باك عندو اكسيسيبيليتي» · «3 مستويات … من 59 حتّى لـ200 دينار كلّ شهر» ·
 * «أوّل 100 شركة عندهم أوفر» · «الفاكتير تخرج أوتوماتيك … والخلاص موش داخل المنصّة».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261122090000_partenaires_packs.sql')
const ACTIONS = read('lib/actions/partners.ts')
const bodyOf = (name: string) => {
  const start = ACTIONS.indexOf(`export async function ${name}(`)
  const next = ACTIONS.indexOf('\nexport async function ', start + 10)
  return ACTIONS.slice(start, next < 0 ? undefined : next)
}

describe('الباكات: ثلاثة مستويات، بين 59 و200 دينار للشهر', () => {
  const rows = [...SQL.matchAll(/\('(essentiel|pro|premium)',\s+'[^']+',\s+'[^']+',\s+(\d+),\s+(\d+),\s+(\d+),\s+(true|false),\s+(true|false),\s+(\d)\)/g)]

  it('ثلاثة باكات مزروعة، أثمانها تصاعدية داخل ما قاله', () => {
    expect(rows.map((r) => r[1])).toEqual(['essentiel', 'pro', 'premium'])
    const prices = rows.map((r) => Number(r[2]))
    expect(prices[0]).toBe(59)
    expect(prices[2]).toBeLessThanOrEqual(200)
    expect([...prices].sort((a, b) => a - b)).toEqual(prices)
    // الأعلى يعطي أكثر: صور، قطع، هاتف ظاهر، وتقدّم في الدليل
    expect(rows.map((r) => Number(r[3]))).toEqual([...rows.map((r) => Number(r[3]))].sort((a, b) => a - b))
    expect(rows[2][6]).toBe('true')
  })

  it('الأثمان والحدود تُدار من الإدارة، ولا ثمن مكتوب في صفحة', () => {
    for (const file of ['app/[locale]/packs/packs-view.tsx', 'app/[locale]/fournisseur/(portal)/abonnement/page.tsx', 'components/PartnerPackCard.tsx']) {
      expect(read(file), file).not.toMatch(/\b(59|119|199)\b/)
    }
    expect(bodyOf('savePackAction')).toContain("requireStaff(locale, 'suppliers.packs')")
  })
})

describe('عرض الانطلاق: «أوّل 100 شركة» — والشروط يكتبها صاحب المشروع', () => {
  it('مئة مكان، ولا تخفيض مزروع: لا وعد تجاري يُعلَن قبل أن يكتبه', () => {
    expect(SQL).toMatch(/launch_slots int not null default 100/)
    expect(SQL).toMatch(/launch_discount_rate numeric\(5, 2\) not null default 0/)
    expect(SQL).toMatch(/launch_months smallint not null default 0/)
    expect(launchOpen({ slots: 100, used: 0, rate: 0, months: 0 })).toBe(false)
    expect(launchOpen({ slots: 100, used: 0, rate: 50, months: 0 })).toBe(false)
    expect(launchOpen({ slots: 100, used: 0, rate: 50, months: 3 })).toBe(true)
    expect(launchOpen({ slots: 100, used: 100, rate: 50, months: 3 })).toBe(false)
    expect(launchLeft({ slots: 100, used: 37, rate: 50, months: 3 })).toBe(63)
    // الصفحة العمومية لا تعرض العرض إلّا مفتوحاً
    expect(read('app/[locale]/packs/packs-view.tsx')).toContain('launch={launchOpen(offer) ? { rate: offer.rate, months: offer.months, left: launchLeft(offer) } : null}')
    expect(read('components/ds/packs/PacksDs.tsx')).toContain('{launch && (')
  })

  it('لأوّل اشتراكٍ لشريك فقط، وما دامت الأماكن لم تنفد — في القاعدة', () => {
    expect(SQL).toContain('and not exists (select 1 from partner_subscriptions where supplier_id = p_supplier)')
    expect(SQL).toContain('(select count(distinct supplier_id) from partner_subscriptions where launch_offer) < st.launch_slots')
  })
})

describe('الفاتورة: تخرج مع الاشتراك، بثلاثة أرقام، ولا تتبدّل', () => {
  it('نفس حساب القاعدة: التخفيض على الأشهر الأولى، والأداء على ما بعده', () => {
    // 119 × 12 = 1 428 · تخفيض 50 % على 3 أشهر = 178,500 · دون أداء 1 249,500 · أداء 19 % = 237,405
    expect(quoteSubscription(119, 12, 19, { rate: 50, months: 3 })).toEqual({ freeMonths: 0, full: 1428, discount: 178.5, branches: 0, ht: 1249.5, vat: 237.405, ttc: 1486.905, discountMonths: 3, kind: 'launch' })
    expect(quoteSubscription(59, 1, 19, null)).toEqual({ freeMonths: 0, full: 59, discount: 0, branches: 0, ht: 59, vat: 11.21, ttc: 70.21, discountMonths: 0, kind: null })
    // مدّة أقصر من أشهر العرض: التخفيض على ما اشتُرك فيه فقط
    expect(quoteSubscription(199, 2, 19, { rate: 25, months: 6 }).discountMonths).toBe(2)
    for (const months of SUBSCRIPTION_MONTHS) {
      const q = quoteSubscription(119, months, 19, { rate: 33.33, months: 3 })
      expect(Math.round((q.ht + q.vat) * 1000), String(months)).toBe(Math.round(q.ttc * 1000))
      expect(Math.round((q.full - q.discount) * 1000)).toBe(Math.round(q.ht * 1000))
    }
    expect(SQL).toContain('v_discount := round(pk.monthly_price * v_dmonths * v_rate / 100, 3);')
    expect(SQL).toContain('v_vat := round(v_ht * st.vat_rate / 100, 3);')
    expect(SQL).toContain('check (amount_ttc = amount_ht + amount_vat)')
  })

  it('اشتراكٌ وفاتورته في عملية واحدة، والفاتورة تحفظ أرقامها', () => {
    // دالّة وحدة للاشتراك: من ورقة الشريك ومن قبول الطلب (21/11/2026)
    expect(read('lib/actions/partners.ts')).toContain("const { data, error } = await sb().rpc('subscribe_partner', { p_supplier: supplierId, p_pack: pack, p_start: start, p_months: months, p_actor: actorId })")
    expect(bodyOf('subscribePartnerAction')).toContain('await subscribe(supplierId, pack, start, months, actor.userId)')
    expect(SQL).toContain("raise exception 'pack_invoices: an issued invoice keeps its figures'")
    expect(SQL).toContain("raise exception 'pack_invoices: no delete — cancel it with a reason'")
    expect(SQL).toContain('before update or delete on pack_invoices')
    // اشتراك واحد جارٍ في الوقت
    expect(SQL).toContain("raise exception 'subscription overlaps a running one'")
  })

  it('الخلاص يُسجَّل باليد: لا دفع على المنصّة', () => {
    const pay = bodyOf('markPackInvoicePaidAction')
    expect(pay).toContain("requireStaff(locale, 'suppliers.invoices')")
    expect(pay).toContain("status: 'paid'")
    expect(pay).toContain("eq('status', 'issued')")
    // لا مزوّد دفع، ولا بطاقة، ولا رابط خلاص في أيّ ملفّ من ملفّات الباكات
    for (const file of ['lib/actions/partners.ts', 'app/[locale]/packs/packs-view.tsx', 'app/[locale]/fournisseur/(portal)/abonnement/page.tsx', 'components/PackInvoice.tsx']) {
      expect(read(file), file).not.toMatch(/stripe|paymee|konnect|flouci|checkout|card_number|iban/i)
    }
    expect(ar.partners.offPlatform).toContain('خارج المنصّة')
  })
})

describe('الظهور: حساب مفعَّل + باك جارٍ اليوم', () => {
  it('القاعدة تقرّره في نظرة واحدة، والصفحات تقرأ منها', () => {
    expect(SQL).toMatch(/create view partner_directory\s+with \(security_invoker = true\)/)
    expect(SQL).toContain("where s.status = 'active';")
    expect(SQL).toContain("x.status = 'active' and current_date >= x.starts_on and current_date < x.ends_on")
    expect(SQL).toContain('case when p.shows_phone then s.phone end as phone')
    const queries = read('lib/partner-queries.ts')
    expect(queries.match(/from\('partner_directory'\)/g)?.length).toBeGreaterThanOrEqual(3)
    // الصفحة العمومية لا تقرأ جدول الشركاء مباشرةً: غير الظاهر = غير موجود
    for (const file of ['app/[locale]/partenaires/partenaires-view.tsx', 'app/[locale]/partenaires/[ref]/page.tsx']) {
      expect(read(file), file).not.toContain("from('suppliers')")
    }
  })

  it('«ends_on» أوّل يوم خارج الاشتراك', () => {
    const sub = { status: 'active', starts_on: '2026-11-18', ends_on: '2027-11-18' }
    expect(isRunning(sub, '2026-11-18')).toBe(true)
    expect(isRunning(sub, '2027-11-17')).toBe(true)
    expect(isRunning(sub, '2027-11-18')).toBe(false)
    expect(isRunning(sub, '2026-11-17')).toBe(false)
    expect(isRunning({ ...sub, status: 'cancelled' }, '2026-12-01')).toBe(false)
  })

  it('المهن: نفس القائمة في الشفرة وقيد القاعدة والنصوص', () => {
    // القيد أُعيدت كتابته عدّة مرّات (بنك، المعماري الداخلي…، ثمّ «مزوّد» بلا مهنة نهار 24/11): القائمة الجارية في آخر ترحيل
    const list = read('supabase/migrations/20261231090000_categories_fournisseurs.sql').match(/check \(trade in \(([\s\S]*?)\)\)/)
    expect(list).toBeTruthy()
    expect([...list![1].matchAll(/'([a-z]+)'/g)].map((m) => m[1])).toEqual([...TRADES])
    // ولا مهنة سُحبت: كلّ ما كان في القيد الأوّل باقٍ
    const first = SQL.match(/check \(trade in \(([\s\S]*?)\)\)/)
    for (const m of first![1].matchAll(/'([a-z]+)'/g)) expect(TRADES as readonly string[], m[1]).toContain(m[1])
    for (const trade of TRADES) {
      expect(ar.partners.trades[trade], trade).toBeTruthy()
      expect(fr.partners.trades[trade], trade).toBeTruthy()
    }
    expect(isTrade('architecte')).toBe(true)
    expect(isTrade('banque')).toBe(true)
    expect(isTrade('notaire')).toBe(false)
  })

  it('رابط الشريك من مرجعه، ولا شيء آخر يُقبل في العنوان', () => {
    expect(partnerSlug('FRN-0003')).toBe('frn-0003')
    expect(refFromSlug('frn-0003')).toBe('FRN-0003')
    expect(refFromSlug('FRN-12345')).toBe('FRN-12345')
    for (const bad of ['', 'frn-3', '../admin', 'frn-0003/x', "frn-0003' or 1=1"]) expect(refFromSlug(bad), bad).toBeNull()
    expect(phoneLabel('29000001')).toBe('29 000 001')
  })
})

describe('الشريك يتصرّف في صفحته هو', () => {
  it('معرّف الشركة من الجلسة، لا من النموذج', () => {
    for (const name of ['savePartnerProfileAction', 'uploadPartnerPhotoAction', 'removePartnerPhotoAction', 'requestPackAction', 'markLeadsSeenAction']) {
      const body = bodyOf(name)
      expect(body, name).toContain('await requireSupplier(locale)')
      expect(body, name).toContain('session.supplierId')
      expect(body, name).not.toMatch(/str\(form, 'supplier_id'\)|form\.get\('supplier_id'\)/)
    }
    // حذف صورة: المعرّف يُقرن بشركة الجلسة في نفس الطلب
    expect(bodyOf('removePartnerPhotoAction')).toContain(".eq('id', id).eq('supplier_id', session.supplierId)")
    // وفاتورة شريكٍ آخر لا تُفتح
    expect(read('app/[locale]/fournisseur/(portal)/abonnement/facture/[id]/page.tsx')).toContain('invoice.supplier_id !== session.supplierId')
  })

  it('عدد الصور محدود بالباك؛ وبلا باك يحضّر صفحته بعدد قليل', () => {
    const body = bodyOf('uploadPartnerPhotoAction')
    expect(body).toContain('photoAllowance(pack, settings.free_photos)')
    expect(photoAllowance(null)).toBe(FREE_PHOTOS)
    expect(photoAllowance({ max_photos: 20 })).toBe(20)
    // المستوى المجّاني قد يُظهر أقلّ، لكنّه لا يمنع تحضير الصفحة
    expect(photoAllowance({ max_photos: 0, is_free: true })).toBe(FREE_PHOTOS)
    expect(body.indexOf('photo_limit')).toBeLessThan(body.indexOf("storeUpload('partner'"))
    expect(FREE_PHOTOS).toBeGreaterThan(0)
    expect(FREE_PHOTOS).toBeLessThanOrEqual(6)
  })
})

describe('طلب الاتّصال من زائرٍ بلا حساب', () => {
  const body = bodyOf('sendPartnerLeadAction')

  it('لا يُكتب إلّا لشريكٍ ظاهر، برقمٍ مضبوط ونصٍّ مقصوص', () => {
    expect(body).toContain("from('partner_directory').select('supplier_id, trade').eq('ref', ref)")
    expect(body).toContain('normalizePhone(')
    expect(body).toMatch(/slice\(0, 600\)/)
    expect(body).toMatch(/slice\(0, 120\)/)
  })

  it('خانة خفيّة للروبوت، وحدٌّ لما يُبعث من نفس الرقم — والجواب واحد', () => {
    expect(body).toContain("str(form, 'company_url') !== ''")
    expect(body).toContain('LEADS_PER_HOUR')
    // من تجاوز الحدّ أو ملأ الخانة يرى جواب النجاح نفسه، ولا يُكتب شيء
    expect(body.indexOf("if (str(form, 'company_url') !== '') redirect(done)")).toBeLessThan(body.indexOf("from('partner_leads').insert"))
    // الفورم متاع partenaire.html (PartnerAsk) والمعماري (ArchitectAsk)
    for (const f of ['components/ds/partenaire/PartnerAsk.tsx', 'components/ds/architecte/ArchitectAsk.tsx']) expect(read(f), f).toContain('name="company_url"')
  })
})
