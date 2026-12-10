import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { awaitsDetails, citizenVisibleHistory, type HistoryRow } from '@/lib/citizens'
import { simulate } from '@/lib/simulator'
import { midRange, suggestedRate, validPrice } from '@/lib/work-items'

/**
 * المرحلة 4 — الشطر 2، وطلبات صاحب المشروع يوم 17/11/2026:
 * قوائم أسعاره من الأرشيف، ملفّ المواطن «المختصر المفيد» والتكملة لاحقاً،
 * جهة المزوّد (§2.3 · §4.2 · §12.3)، والعروض السكنية (§12.1).
 */

const read = (p: string) => readFileSync(p, 'utf8')
const PRICES = read('supabase/migrations/20261119090000_prix_reference.sql')
const COMPLEMENT = read('supabase/migrations/20261119100000_complement_citoyen.sql')
const QUOTES = read('supabase/migrations/20261119110000_offres_fournisseurs.sql')
const OFFERS = read('supabase/migrations/20261119120000_offres_logement.sql')
const PORTAL = read('lib/actions/citizen-portal.ts')
const RFQ = read('lib/supplier-rfq.ts')

const walk = (dir: string, out: string[] = []): string[] => {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p.replace(/\\/g, '/'))
  }
  return out
}

const bodyOf = (source: string, name: string): string => {
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport ', start + 10)
  return source.slice(start, next === -1 ? undefined : next)
}

// ───────────────────────────────────────────────── قائمة اليد العاملة

/** سطور البذرة: ('1.6', 'fondations', 'عربي', 'français', 'm3', 110, 150, 160) */
const seeded = [...PRICES.matchAll(/^\s*\('([\d.]+)',\s+'([a-z-]+)',\s+'((?:[^']|'')*)',\s+'((?:[^']|'')*)',\s+'(\w+)',\s+([\d.]+),\s+([\d.]+),\s+(\d+)\)/gm)].map((m) => ({
  code: m[1],
  lot: m[2],
  name_ar: m[3],
  name_fr: m[4],
  unit: m[5],
  min: Number(m[6]),
  max: Number(m[7]),
}))

describe('مكتبة البنود: قائمة صاحب المشروع كما هي', () => {
  it('أربعة وثلاثون بنداً في ستّة لوطات من القائمة، بأرقامها', () => {
    expect(seeded.length).toBe(34)
    expect(new Set(seeded.map((s) => s.code)).size).toBe(34)
    const byLot = (n: string) => seeded.filter((s) => s.code.startsWith(`${n}.`)).length
    expect([1, 2, 3, 4, 5, 6].map((n) => byLot(String(n)))).toEqual([13, 4, 7, 3, 3, 4])
  })

  it('المدى كما في القائمة: الأدنى أصغر من الأقصى، وبنود معروفة بأرقامها', () => {
    for (const s of seeded) expect(s.min, s.code).toBeLessThan(s.max)
    const of = (code: string) => seeded.find((s) => s.code === code)
    expect(of('1.6')).toMatchObject({ unit: 'm3', min: 110, max: 150, lot: 'fondations' })
    expect(of('1.11')).toMatchObject({ unit: 'm2', min: 16, max: 22, lot: 'maconnerie' })
    expect(of('3.2')).toMatchObject({ unit: 'm2', min: 15, max: 24, lot: 'revetements' })
    expect(of('6.2')).toMatchObject({ unit: 'forfait', min: 250, max: 450 })
    expect(of('6.3')).toMatchObject({ unit: 'u', min: 80, max: 130, lot: 'plomberie' })
  })

  it('السعر المعتمَد لا يُزرع: القائمة تركته فارغاً، فتكتبه الإدارة', () => {
    const insert = PRICES.slice(PRICES.indexOf('insert into work_items'), PRICES.indexOf('as v (code, lot'))
    expect(insert).toContain('(code, work_category_id, name_ar, name_fr, unit, labor_min, labor_max, source, sort)')
    expect(insert).not.toContain('labor_rate')
  })

  it('الأسماء العربية بلا حروف لاتينية: رقمٌ بجانبها لا ينقلب', () => {
    for (const s of seeded) expect(s.name_ar, s.code).not.toMatch(/[A-Za-z]/)
  })

  it('ما دام المعتمَد فارغاً يُقترح منتصف المدى؛ ومتى كُتب يسبق', () => {
    expect(midRange({ labor_min: 110, labor_max: 150 })).toBe(130)
    expect(midRange({ labor_min: 2.5, labor_max: 4.5 })).toBe(3.5)
    expect(midRange({ labor_min: null, labor_max: 150 })).toBeNull()
    expect(suggestedRate({ labor_min: 16, labor_max: 22, labor_rate: null })).toEqual({ rate: 19, origin: 'mid' })
    expect(suggestedRate({ labor_min: 16, labor_max: 22, labor_rate: 21.5 })).toEqual({ rate: 21.5, origin: 'retained' })
    expect(suggestedRate({ labor_min: null, labor_max: null, labor_rate: null })).toBeNull()
  })

  it('مدىً مقلوب أو سعر سالب يُرفض', () => {
    expect(validPrice({ labor_min: 10, labor_max: 15, labor_rate: null })).toBe(true)
    expect(validPrice({ labor_min: 15, labor_max: 10, labor_rate: null })).toBe(false)
    expect(validPrice({ labor_min: null, labor_max: null, labor_rate: -1 })).toBe(false)
  })

  it('البند يُنسخ في الديفي ولا يُربط بالمكتبة: تعديلها لا يبدّل ديفي موجوداً', () => {
    const add = bodyOf(read('lib/actions/estimates.ts'), 'addItemAction')
    expect(add).toContain("from('work_items')")
    // 26/11/2026: الأسوام وحالتها تتنسخ؛ الربط (work_item_id) يخدم «حدّث الأسوام» على المسوّدة برك
    expect(add).toContain('...libraryPrices(library)')
    expect(PRICES).not.toMatch(/alter table estimate_items/)
  })
})

// ───────────────────────────────────────────────── أسعار المتر للمحاكي

describe('المحاكي: مرجع أسعار المتر المربّع من كرّاس 2026', () => {
  const rows = [...PRICES.matchAll(/\('(economique|standard|superieur)',\s+(\d+),\s+(\d+),\s+(\d+),\s+(\d+),\s+(\d+)\)/g)].map((m) => ({
    code: m[1],
    rates: { gros_oeuvre_m2: Number(m[2]), second_oeuvre_m2: Number(m[3]), finitions_m2: Number(m[4]), labor_m2: Number(m[5]), extras_m2: Number(m[6]) },
  }))
  const total = (r: (typeof rows)[number]['rates']) => r.gros_oeuvre_m2 + r.second_oeuvre_m2 + r.finitions_m2 + r.labor_m2 + r.extras_m2

  it('مجموع السطور الخمسة = سعر المتر المعلَن: 1 200 · 1 400 · 1 800', () => {
    expect(rows.map((r) => [r.code, total(r.rates)])).toEqual([
      ['economique', 1200],
      ['standard', 1400],
      ['superieur', 1800],
    ])
  })

  it('120 م² بتشطيب كامل وطابق واحد = 168 000، والمدى بهامش 10 % — أسعار المراحل من «المتوسّط»', () => {
    // منذ 18/11/2026 المحاكي بمراحل الإنجاز: ثلاثة أقسام شاملة اليد العاملة، مجموعها سعر «المتوسّط»
    const stages = read('supabase/migrations/20261121090000_simulateur_etapes.sql').match(/set gros_oeuvre_m2 = (\d+), second_oeuvre_m2 = (\d+), finitions_m2 = (\d+)/)
    expect(stages).toBeTruthy()
    const rates = { gros_oeuvre_m2: Number(stages![1]), second_oeuvre_m2: Number(stages![2]), finitions_m2: Number(stages![3]) }
    const standard = rows.find((r) => r.code === 'standard')
    expect(rates.gros_oeuvre_m2 + rates.second_oeuvre_m2 + rates.finitions_m2).toBe(total(standard!.rates))
    const r = simulate({ area: 120, floors: 1, stage: 'fini', choices: {} }, { rates, typeFactor: 1, floorExtraRate: 0, marginRate: 10, options: [] })
    expect(r.total).toBe(168000)
    expect(r.perM2).toBe(1400)
    expect([r.low, r.high]).toEqual([151200, 184800])
    expect(r.stages.map((x) => x.perM2)).toEqual([650, 990, 1400])
  })

  it('الترحيل لا يدهس ما كتبته الإدارة، ولا ينشر المحاكي', () => {
    expect(PRICES).toMatch(/and r\.gros_oeuvre_m2 = 0 and r\.second_oeuvre_m2 = 0 and r\.finitions_m2 = 0 and r\.labor_m2 = 0/)
    expect(PRICES).not.toMatch(/published\s*=\s*true/)
    // أثمان الخيارات ليست في أيّ قائمة: تبقى صفراً، فلا تُعرض للمواطن حتّى تُكتب
    expect(PRICES).not.toMatch(/update simulator_options/)
    expect(read('app/[locale]/simulateur/simulateur-view.tsx')).toContain('o.is_active && o.amount > 0')
  })

  it('المواطن يُقال له: بالأداء أم دونه', () => {
    expect(PRICES).toMatch(/tax_mode text not null default 'ht' check \(tax_mode in \('ht', 'ttc'\)\)/)
    expect(read('app/[locale]/simulateur/simulateur-view.tsx')).toMatch(/tax_mode === 'ttc' \? t\.sim\.taxTtc : t\.sim\.taxHt/)
  })

  it('بذرة التجربة لا تحمل أرقام محاكي: تنشر محلّياً فقط', () => {
    const seed = read('scripts/seed-demo.mjs')
    expect(seed).not.toMatch(/gros_oeuvre_m2:\s*\w/)
    expect(seed).not.toMatch(/simulator_options'\)\.update/)
  })
})

// ───────────────────────────────────────────────── ملفّ المواطن: المختصر أوّلاً

describe('ملفّ المواطن: «المختصر المفيد» عند الإيداع (قرار 17/11/2026)', () => {
  const FINANCE_FIELDS = /name="(income|spouse_income|charges|personal_contribution|family_status|dependents)"/

  it('التسجيل: اسم، هاتف، ولاية، كلمة سرّ — لا غير', () => {
    // في شكل inscription.html (07/12/2026): الاسم واللقب (الخادم يلمّهم)، والخانات من components/ds/auth/fields.tsx
    // بأساميهم العاديين: phone (TelField)، password (PassField) وemail (MailField)
    const signup = read('components/ds/auth/SignupPassFormDs.tsx')
    // company_url: الخانة المخبّية للروبوت (السبام، 24/11/2026، BotField) — ما يشوفهاش الحريف، موش سؤال
    const names = [...signup.matchAll(/name="(\w+)"/g)].map((m) => m[1]).sort()
    expect(names).toEqual(['first', 'governorate_code', 'last', 'locale', 'next', 'password2'])
    expect(signup).toContain('<TelField id="cs-phone"')
    expect(signup).toContain('<PassField id="cs-password" ')
    // والإيميل لازم (صاحب المشروع، 10/12/2026: «make it NECESSARY, even at the account creation phase»؛ قبل: اختياري، 21/11)
    expect(signup).toMatch(/<MailField id="cs-email"[^>]* required \/>/)
    expect(signup).toContain('<BotField />')
  })

  it('إيداع المطلب ومعطياتي: بلا أيّ سؤال عن المداخيل أو العائلة', () => {
    for (const page of ['app/[locale]/citoyen/(espace)/demandes/nouvelle/page.tsx', 'components/espaces/client/SendView.tsx', 'app/[locale]/citoyen/(espace)/profil/page.tsx', 'app/[locale]/citoyen/inscription/page.tsx']) {
      expect(read(page), page).not.toMatch(FINANCE_FIELDS)
    }
  })

  it('النموذج التكميلي يُفتح لمطلبٍ طُلبت له التكملة فقط', () => {
    const page = read('app/[locale]/citoyen/(espace)/demandes/[id]/complement/page.tsx')
    expect(page).toMatch(FINANCE_FIELDS)
    expect(page).toMatch(/if \(!request\.details_requested_at \|\| !isOpenRequest\(request\.status as string\)\) redirect\(tracking\)/)
    expect(page).toMatch(/\.eq\('id', id\)\s*\.eq\('citizen_id', session\.citizenId\)/)
  })

  it('والقاعدة ترفض الكتابة إن لم تُطلب، أو لم يكن مطلبه، أو أُغلق', () => {
    const fn = COMPLEMENT.slice(COMPLEMENT.indexOf('create function submit_citizen_details'))
    expect(fn).toContain('where id = p_request and citizen_id = p_citizen')
    expect(fn).toContain("raise exception 'details were not requested'")
    expect(fn).toContain("raise exception 'request is closed'")
    // والمعطيات تُكتب بعد الفحوص الثلاثة
    expect(fn.indexOf('insert into financial_profiles')).toBeGreaterThan(fn.indexOf("raise exception 'request is closed'"))
  })

  it('الفريق يطلب التكملة بصلاحيته، والمواطن يُبلَّغ داخل المنصّة — لا SMS', () => {
    const body = bodyOf(read('lib/actions/citizens.ts'), 'requestCitizenDetailsAction')
    expect(body).toContain("await requireStaff(locale, 'citizens.requests')")
    const fn = COMPLEMENT.slice(COMPLEMENT.indexOf('create function request_citizen_details'), COMPLEMENT.indexOf('create function submit_citizen_details'))
    expect(fn).toContain("values (v_user, 'details_request', p_request, jsonb_build_object('ref', r.ref))")
    // طلبٌ جديد يعيد الانتظار: الجواب السابق لا يُحسب جواباً عنه
    expect(fn).toContain('details_submitted_at = null')
    expect(read('package.json')).not.toMatch(/twilio|winsms|vonage|messagebird/i)
  })

  it('سجلّ التدقيق يشهد أنّه كمّل — ولا يحمل أرقامه', () => {
    const body = bodyOf(PORTAL, 'submitComplementAction')
    expect(body).toMatch(/await audit\(session, 'request\.details_submit', 'housing_request', requestId\)\n/)
  })

  it('متى ينتظر الفريق جواب المواطن', () => {
    const base = { details_requested_at: '2026-11-18T10:00:00Z', details_submitted_at: null, status: 'under_study' }
    expect(awaitsDetails(base)).toBe(true)
    expect(awaitsDetails({ ...base, details_submitted_at: '2026-11-19T10:00:00Z' })).toBe(false)
    expect(awaitsDetails({ ...base, details_requested_at: null })).toBe(false)
    expect(awaitsDetails({ ...base, status: 'refused' })).toBe(false)
  })

  it('طلب التكملة وجوابه في تاريخ المواطن؛ الملاحظات الداخلية تبقى خارجه', () => {
    const row = (over: Partial<HistoryRow>): HistoryRow => ({ id: 1, kind: 'status', from_status: null, to_status: 'new', note: null, created_at: '2026-11-17T10:00:00Z', ...over })
    const visible = citizenVisibleHistory([
      row({ id: 1, kind: 'details_request', note: 'آخر ثلاث بطاقات خلاص' }),
      row({ id: 2, kind: 'details_submitted' }),
      row({ id: 3, kind: 'note', note: 'داخلية' }),
    ])
    expect(visible.map((r) => [r.id, r.note])).toEqual([
      [1, 'آخر ثلاث بطاقات خلاص'],
      [2, null],
    ])
  })
})

// ───────────────────────────────────────────────── المزوّد وطلبات الأسعار

describe('طلب السعر كما يراه المزوّد (§2.3 · §10.3)', () => {
  it('المسودّة لا تُرى؛ والعرض يُرسَل ما دام المطلب مفتوحاً', () => {
    expect(RFQ).toMatch(/RFQ_VISIBLE = \['submitted', 'validated', 'ordered', 'refused', 'cancelled'\]/)
    expect(RFQ).toMatch(/RFQ_OPEN = \['submitted', 'validated'\]/)
  })

  it('لا اسم مشروع ولا مرجعه، لا ميزانية ولا كلفة تقديرية، ولا مزوّد غيره', () => {
    // كلّ ما يُختار من المشروع: ولايته
    const projectSelects = [...RFQ.matchAll(/projects\(([^)]*)\)/g)].map((m) => m[1])
    expect(projectSelects.length).toBeGreaterThan(2)
    for (const fields of projectSelects) expect(fields).toBe('governorate_code')
    expect(RFQ).not.toMatch(/estimated_amount|budget|decision_note|reason|company_name/)
    // وعروض المزوّدين تُقرأ دائماً بمعرّف صاحب الجلسة
    for (const m of RFQ.matchAll(/from\('supplier_quotes'\)[\s\S]*?(?=\n {4}sb\(\)|\n {2}\]\)|\.maybeSingle\(\))/g)) {
      expect(m[0]).toMatch(/\.eq\('supplier_id', supplierId\)/)
    }
    expect(RFQ.match(/from\('purchase_orders'\)[\s\S]*?\.maybeSingle\(\)/)?.[0]).toMatch(/\.eq\('supplier_id', supplierId\)\s*\.neq\('status', 'draft'\)/)
  })

  it('طلبٌ لم يُستشَر فيه «غير موجود» عنده — في الصفحة وفي القاعدة', () => {
    const get = RFQ.slice(RFQ.indexOf('export async function getRfq('), RFQ.indexOf('// ───────────────────────────────────────────────── طلبياته'))
    expect(get.indexOf("from('purchase_request_suppliers')")).toBeLessThan(get.indexOf("from('purchase_requests')"))
    expect(get).toContain('if (!consulted) return null')
    const fn = QUOTES.slice(QUOTES.indexOf('create function submit_supplier_quote'), QUOTES.indexOf('create or replace function create_purchase_order'))
    expect(fn).toMatch(/if not exists \(select 1 from purchase_request_suppliers where request_id = p_request and supplier_id = p_supplier\) then\s+raise exception 'request not found'/)
    expect(fn).toContain("if r.status not in ('submitted', 'validated') then")
    expect(fn).toContain("if not found or s.status <> 'active' then")
    expect(fn).toContain("raise exception 'quote is decided'")
    // سطرٌ من مطلب آخر لا يدخل العرض
    expect(fn).toContain('join purchase_request_items i on i.id = (x->>\'item\')::uuid and i.request_id = p_request')
  })

  it('فضاء المزوّد: كلّ صفحة بـrequireSupplier، ومعرّف الشركة من الجلسة', () => {
    const pages = walk('app/[locale]/fournisseur/(portal)').filter((f) => /(demandes|commandes).*page\.tsx$/.test(f))
    expect(pages.length).toBe(4)
    for (const f of pages) {
      const src = read(f)
      expect(src, f).toContain('await requireSupplier(locale)')
      expect(src, f).toContain('session.supplierId')
      expect(src, f).not.toMatch(/from\('(purchase_requests|purchase_orders|supplier_quotes|projects)'\)/)
    }
    const action = bodyOf(read('lib/actions/portal.ts'), 'submitQuoteAction')
    expect(action).toContain('p_supplier: session.supplierId')
    expect(action).not.toMatch(/str\(form, 'supplier_id'\)/)
  })

  it('عرضٌ واحد لكلّ مزوّد على كلّ مطلب، وسطوره تُقفل بعد القرار', () => {
    expect(QUOTES).toContain('unique (request_id, supplier_id)')
    expect(QUOTES).toMatch(/create trigger supplier_quote_items_guard_trg before insert or update or delete on supplier_quote_items/)
    expect(QUOTES).toContain("raise exception 'quote is decided — its lines are kept'")
  })

  it('الطلبية تأخذ سعر العرض أوّلاً، ثمّ سعر الكاتالوج المصادَق عليه', () => {
    const fn = QUOTES.slice(QUOTES.indexOf('create or replace function create_purchase_order'), QUOTES.indexOf('create function purchase_request_status_notify'))
    expect(fn).toContain('coalesce(qi.unit_price, c.amount, 0)')
    expect(fn).toContain("if r.status <> 'validated' then")
    // المختار يُقبل، والباقون يُغلق عرضهم — وكلٌّ يُبلَّغ
    expect(fn).toMatch(/case when o\.supplier_id = p_supplier then 'accepted' else 'declined' end/)
    expect(fn).toMatch(/case when o\.supplier_id = p_supplier then 'quote_accepted' else 'quote_declined' end/)
  })

  it('لا اختيار آلي: «أرخص عرض» لا يُعلَّم ولا يُرتَّب به (§4.3)', () => {
    const page = read('app/[locale]/admin/achats/[id]/page.tsx')
    const table = page.slice(page.indexOf('{/* ── 3. عروض المستشارين'), page.indexOf('{/* ── 3 مكرّر.'))
    expect(table.length).toBeGreaterThan(500)
    expect(table).not.toMatch(/Math\.min|sort\(|cheapest|best/)
  })

  it('الإشعارات: طلب سعر جديد، قرار العرض، وطلبية مرسَلة', () => {
    expect(QUOTES).toMatch(/if new\.status = 'submitted' and old\.status = 'draft' then\s+insert into notifications \(user_id, kind, payload\)\s+select su\.user_id, 'rfq'/)
    expect(QUOTES).toMatch(/if new\.status = 'sent' and old\.status = 'draft' then/)
    expect(QUOTES).toContain("'order_sent'")
  })
})

// ───────────────────────────────────────────────── العروض السكنية

describe('العروض السكنية (§12.1)', () => {
  it('لا عرض يُزرع من ترحيل: الصفحة لا تعرض إلّا ما كتبه إنسان ونشره', () => {
    expect(OFFERS).not.toMatch(/insert into housing_offers/)
    expect(OFFERS).toContain("status housing_offer_status not null default 'draft'")
  })

  it('الصفحة العمومية تقرأ المنشور فقط', () => {
    const page = read('app/[locale]/offres/page.tsx')
    expect(page).toMatch(/from\('housing_offers'\)[\s\S]*?\.eq\('status', 'published'\)/)
    expect(page).not.toMatch(/'use client'/)
  })

  it('مطلبٌ على عرض: العرض منشورٌ فعلاً، وإلّا يُرفض', () => {
    const body = bodyOf(PORTAL, 'depositRequestAction')
    expect(body).toMatch(/from\('housing_offers'\)\.select\('id'\)\.eq\('id', offerId\)\.eq\('status', 'published'\)/)
  })

  it('إدارتها بصلاحية معالجة المطالب، والنشر قرار ظاهر', () => {
    const src = read('lib/actions/offers.ts')
    for (const name of ['saveOfferAction', 'setOfferStatusAction']) expect(bodyOf(src, name), name).toContain("await requireStaff(locale, 'citizens.models')")
    // الحفظ لا ينشر: الحالة تتبدّل من عمليتها وحدها
    expect(bodyOf(src, 'saveOfferAction')).not.toMatch(/status:/)
  })
})

describe('الجداول الجديدة مغلقة على المفتاح العمومي', () => {
  it('RLS مفعَّل على كلّ جدول أُنشئ في ترحيلات هذا الشطر', () => {
    for (const sql of [PRICES, QUOTES, OFFERS]) {
      const tables = [...sql.matchAll(/^create table (\w+)/gm)].map((m) => m[1])
      expect(tables.length).toBeGreaterThan(0)
      for (const table of tables) expect(sql, table).toContain(`alter table ${table} enable row level security;`)
      expect(sql).toContain('revoke all on all tables in schema public from anon, authenticated;')
    }
    for (const sql of [COMPLEMENT, QUOTES]) expect(sql).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })
})
