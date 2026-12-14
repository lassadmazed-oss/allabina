import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import {
  ANNUAL_MONTHS,
  FOLLOWUP_KINDS,
  PACK_AUDIENCES,
  TRADES,
  daysBetween,
  followupOf,
  packAudience,
  packCodeOf,
  packFits,
  packFitsAudience,
  quoteSubscription,
  renewalOf,
} from '@/lib/partners'

/**
 * «نزيدو نجتهدو أكثر في لي باك باش ما نضيّعو حدّ» (صاحب المشروع، 19/11/2026).
 * أربعة أبواب اختارها كلّها: المتابعة، لغة كلّ مهنة، الدخول المجّاني، ومستويات وأثمان جديدة.
 * القاعدة الثابتة: لا رقم تجاري من عندنا يُعلَن — ما زيد يبدأ مطفأً أو صفراً.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261126090000_packs_suivi.sql')
const ACTIONS = read('lib/actions/partners.ts')
const bodyOf = (name: string) => {
  const start = ACTIONS.indexOf(`export async function ${name}(`)
  const next = ACTIONS.indexOf('\nexport async function ', start + 10)
  return ACTIONS.slice(start, next < 0 ? undefined : next)
}
const TODAY = '2026-11-19'

describe('لا وعد تجاري من عندنا: ما زيد يبدأ مطفأً أو صفراً', () => {
  it('المستوى المجّاني مزروع غير مفعَّل، ثمنه صفر، وواحد على الأكثر', () => {
    const row = SQL.match(/\('gratuit',\s+'[^']+',\s+'[^']+',\s+(\d+),\s+(\d+),\s+(\d+),\s+(true|false),\s+(true|false),\s+(\d+),\s+(true|false),\s+(true|false)\)/)
    expect(row).toBeTruthy()
    expect(Number(row![1])).toBe(0)
    // is_active = false · is_free = true
    expect(row![7]).toBe('false')
    expect(row![8]).toBe('true')
    // بلا هاتف ظاهر وبلا تقدّم في الدليل
    expect(row![4]).toBe('false')
    expect(row![5]).toBe('false')
    expect(SQL).toContain('create unique index packs_one_free_idx on packs (is_free) where is_free;')
    expect(SQL).toContain('check (not is_free or monthly_price = 0)')
  })

  it('التخفيض السنوي صفر إلى أن يُكتب، ولا يُعلَن إلّا موجباً', () => {
    expect(SQL).toMatch(/annual_discount_rate numeric\(5, 2\) not null default 0/)
    for (const file of ['app/[locale]/fournisseur/(portal)/abonnement/packs/page.tsx', 'components/PartnerPackCard.tsx']) {
      expect(read(file), file).toContain('settings.annual_discount_rate > 0 && (')
    }
    // الصفحة العمومية (packs.html، 07/12/2026): «عام كامل −…» ما يتكتبش كان التخفيض موجب (الإدارة ولّا ثمن العام المكتوب)
    expect(read('app/[locale]/packs/packs-view.tsx')).toContain('const yearOff = settings.annual_discount_rate > 0 || written ? ')
    expect(read('components/ds/packs/PacksDs.tsx')).toContain("{offPct > 0 && <b dir=\"ltr\">−{offPct}%</b>}")
  })

  it('ولا رقم مكتوب في الصفحات: الأثمان والنسب من الإدارة', () => {
    for (const file of ['app/[locale]/packs/packs-view.tsx', 'components/ds/packs/PacksDs.tsx', 'components/ds/packs/perks.ts', 'components/PackBenefits.tsx', 'components/RenewalNotice.tsx', 'components/PartnerSteps.tsx']) {
      expect(read(file), file).not.toMatch(/\b(59|119|199)\b/)
      expect(read(file), file).not.toMatch(/\d+\s*%/)
    }
  })
})

describe('الدخول المجّاني: من يظهر، وبأيّ حدود', () => {
  it('النظرة تقرّر: باك جارٍ، وإلّا المستوى المجّاني إن كان مشغَّلاً ومعروضاً للمهنة', () => {
    expect(SQL).toContain('create or replace view partner_directory')
    expect(SQL).toContain('left join lateral (')
    expect(SQL).toContain('(select f.code from packs f where f.is_free and f.is_active and (f.trades is null or s.trade = any (f.trades)) limit 1)')
    expect(SQL).toContain("where s.status = 'active';")
    // العمود الجديد في آخر النظرة: ما يقرأ منها يبقى كما هو
    expect(SQL).toMatch(/as logo_media_id,\s+p\.is_free\s+from suppliers s/)
  })

  it('الكاتالوج يعرض ما يسمح به مستوى الشريك اليوم، لا أكثر', () => {
    expect(SQL).toContain('row_number() over (partition by a.supplier_id order by a.created_at, a.id) as rank_in_partner')
    expect(SQL).toContain('where x.rank_in_partner <= x.max_articles;')
  })

  it('لا اشتراك في المجّاني ولا طلب له: يُعطى بلا طلب', () => {
    expect(SQL).toContain("raise exception 'free level needs no subscription'")
    const request = bodyOf('requestPackAction')
    expect(request).toContain('if (!row || row.is_free) redirect(')
    expect(read('components/PartnerPackCard.tsx')).toContain('x.is_active && !x.is_free && packFits(x, supplier.trade)')
    // ثمنه لا يُكتب من النموذج
    // the trial pack too (14/12/2026): fixed = is_free || is_trial
    expect(bodyOf('savePackAction')).toContain('const fixed = !!before.is_free || !!before.is_trial')
    expect(bodyOf('savePackAction')).toContain('monthly_price: fixed ? 0 : price')
  })
})

describe('الباك يحكي بلغة كلّ مهنة', () => {
  it('أربعة جماهير: المزوّد، المعماري، المعماري الداخلي، والبنك — ولا «مهني» بينها', () => {
    expect([...PACK_AUDIENCES]).toEqual(['catalogue', 'architect', 'interior', 'bank'])
    expect(packAudience('architecte')).toBe('architect')
    expect(packAudience('architecteinterieur')).toBe('interior')
    expect(packAudience('banque')).toBe('bank')
    for (const trade of TRADES.filter((x) => x !== 'architecte' && x !== 'architecteinterieur' && x !== 'banque')) expect(packAudience(trade), trade).toBe('catalogue')
    // «في ليزوفر ما فمّاش مهني»: المزوّد يُسمّى مزوّداً، لا «مزوّد أو حرفي»
    expect(ar.partners.audiences.catalogue).toBe('مزوّد')
    expect(JSON.stringify(ar.partners)).not.toContain('حرفي')
    expect(packAudience(null)).toBe('catalogue')
    for (const dict of [ar, fr]) {
      for (const a of PACK_AUDIENCES) {
        expect(dict.partners.audiences[a], a).toBeTruthy()
        expect(dict.partners.bPhotos[a], a).toBeTruthy()
        expect(dict.partners.bFeatured[a], a).toBeTruthy()
      }
    }
  })

  it('المعماري لا يقرأ «قطعاً في الكاتالوج»، والبنك يقرأ طلبات التمويل', () => {
    const benefits = read('components/PackBenefits.tsx')
    expect(benefits).toContain("audience === 'catalogue' && pack.max_articles > 0 && (")
    expect(benefits).toContain("audience === 'architect' || audience === 'interior' ? p.bArchLeads : audience === 'bank' ? p.bBankLeads : p.bCatLeads")
    expect(ar.partners.bBankLeads).toContain('التمويل')
    expect(ar.partners.bArchLeads).toContain('الاستشارة')
    // نفس المكوّن في الصفحة العمومية وفي فضاء الشريك
    expect(read('app/[locale]/fournisseur/(portal)/abonnement/packs/page.tsx')).toContain('<PackBenefits pack={pack} audience={audience}')
    // الصفحة العمومية (packs.html، 07/12/2026) تحكي بنفس القواعد في components/ds/packs/perks.ts
    const perks = read('components/ds/packs/perks.ts')
    expect(perks).toContain("if (audience === 'catalogue' && pack.max_articles > 0) {")
    expect(perks).toContain("if (audience === 'bank') rows.push({ ic: 'wallet', t: L('طلبات التمويل توصل لفضاءك")
    expect(perks).toContain("else rows.push({ ic: 'mail', t: L('طلبات الاستشارة توصل لفضاءك'")
    const ds = read('components/ds/packs/PacksDs.tsx')
    expect(ds).toContain('const rows = perkRows(')
    for (const k of ['max_photos: p.photos,', 'max_articles: p.articles,', 'shows_phone: p.showsPhone,', 'has_banner: p.hasBanner,', 'featured: p.featured,', 'max_projects: p.projects,', 'service_ar: p.service,']) expect(ds).toContain(k)
    // «كروت أبسط» (12/12/2026): the same rules, through perkPack, in the short mode (the figures are in the card's table)
    expect(ds).toContain("perkRows(perkPack(p), aud, locale, price.per === 'year', true)")
  })

  it('باكٌ قد يُخصَّص لمهن: لا يُعرض ولا يُطلب ولا يُشترك فيه لغيرها', () => {
    expect(packFits({ trades: null }, 'banque')).toBe(true)
    expect(packFits({ trades: ['banque'] }, 'banque')).toBe(true)
    expect(packFits({ trades: ['banque'] }, 'peinture')).toBe(false)
    // زائر لم يختر مهنة: يرى الكلّ
    expect(packFits({ trades: ['banque'] }, null)).toBe(true)
    expect(packFitsAudience({ trades: ['peinture', 'jardin'] }, 'catalogue')).toBe(true)
    expect(packFitsAudience({ trades: ['peinture', 'jardin'] }, 'bank')).toBe(false)
    expect(packFitsAudience({ trades: null }, 'architect')).toBe(true)
    expect(SQL).toContain("raise exception 'pack not offered to this trade'")
    expect(bodyOf('requestPackAction')).toContain("redirect(withFlash(page, 'err', 'pack_trade'))")
  })

  it('الباكات بلا مهنة (24/11/2026): الإدارة ما تخصّصش، والحفظ يكتب لكلّ المهن', () => {
    const admin = read('app/[locale]/admin/packs/page.tsx')
    expect(admin).not.toContain('TradePicker')
    expect(admin).not.toContain('name="trades"')
    expect(read('lib/actions/partners.ts').match(/    trades: null,/g)).toHaveLength(2)
    const sql = read('supabase/migrations/20261230090000_sans_metiers.sql')
    expect(sql).toContain('update packs set trades = null where trades is not null;')
    expect(sql).toContain('add constraint packs_trades_check check (trades is null);')
    for (const page of ['app/[locale]/packs/packs-view.tsx', 'app/[locale]/fournisseur/(portal)/abonnement/page.tsx']) expect(read(page), page).not.toContain('p.onlyFor')
  })
})

describe('مستويات وأثمان جديدة: يكتبها صاحب المشروع', () => {
  it('الباك الجديد: رمزه من اسمه الفرنسي، وثمنه موجب يُكتب باليد', () => {
    expect(packCodeOf('Artisan Plus')).toBe('artisan-plus')
    expect(packCodeOf('  Très Grand — Société  ')).toBe('tres-grand-societe')
    expect(packCodeOf('باك')).toBe('')
    const create = bodyOf('createPackAction')
    expect(create).toContain("await requireStaff(locale, 'suppliers.packs')")
    expect(create).toContain('if (price === null || price <= 0 || price > 100_000) redirect(')
    expect(create).toContain("if (rows.some((r) => r.code === code)) redirect(fail('pack_exists'))")
    // لا مستوى مجّاني ثانٍ من النموذج
    expect(create).not.toContain('is_free')
  })

  it('الاشتراك السنوي: تخفيضه على المدّة كلّها، ولا يُجمع مع عرض الانطلاق — الأكبر وحده', () => {
    expect(ANNUAL_MONTHS).toBe(12)
    // 119 × 12 = 1 428 · سنوي 10 % = 142,800
    expect(quoteSubscription(119, 12, 19, null, 10)).toEqual({ freeMonths: 0, full: 1428, discount: 142.8, branches: 0, ht: 1285.2, vat: 244.188, ttc: 1529.388, discountMonths: 12, kind: 'annual' })
    // أقلّ من عام: لا تخفيض سنوي
    expect(quoteSubscription(119, 6, 19, null, 10).discount).toBe(0)
    expect(quoteSubscription(119, 6, 19, null, 10).kind).toBeNull()
    // عرض الانطلاق 50 % × 3 أشهر = 178,500 أكبر من السنوي 142,800: هو الذي يُطبَّق
    expect(quoteSubscription(119, 12, 19, { rate: 50, months: 3 }, 10)).toMatchObject({ discount: 178.5, discountMonths: 3, kind: 'launch' })
    // سنوي 20 % = 285,600 أكبر من عرض الانطلاق: يعوّضه
    expect(quoteSubscription(119, 12, 19, { rate: 50, months: 3 }, 20)).toMatchObject({ discount: 285.6, discountMonths: 12, kind: 'annual' })
    // نسبة صفر (الحال يوم الزرع): لا شيء يتبدّل
    expect(quoteSubscription(119, 12, 19, null, 0)).toMatchObject({ discount: 0, kind: null })
    // ونفس الحساب في القاعدة
    expect(SQL).toContain('if p_months >= 12 and st.annual_discount_rate > 0 then')
    expect(SQL).toContain('v_annual := round(pk.monthly_price * p_months * st.annual_discount_rate / 100, 3);')
    expect(SQL).toContain('if v_annual > v_discount then')
    // والفاتورة تسمّي التخفيض باسمه
    expect(read('components/PackInvoice.tsx')).toContain('sub && !sub.launch_offer ? p.discountAnnual : p.discount')
  })
})

describe('المتابعة: حتّى لا يُنسى أحد', () => {
  const sub = (starts_on: string, ends_on: string, status = 'active') => ({ status, pack_code: 'pro', starts_on, ends_on })
  const active = { status: 'active', requested_pack: null }

  it('من ينتظر ماذا', () => {
    // حساب ينتظر التفعيل
    expect(followupOf({ status: 'pending', requested_pack: null }, [], TODAY, 30)).toEqual({ kind: 'pending', date: null })
    // موقوف: خارج المتابعة
    expect(followupOf({ status: 'suspended', requested_pack: null }, [], TODAY, 30)).toBeNull()
    // مفعَّل ولم يأخذ باكاً قطّ
    expect(followupOf(active, [], TODAY, 30)).toEqual({ kind: 'never', date: null })
    // طلب باكاً
    expect(followupOf({ status: 'active', requested_pack: 'pro' }, [], TODAY, 30)).toEqual({ kind: 'requested', date: null })
    // اشتراك بعيد النهاية: لا متابعة
    expect(followupOf(active, [sub('2026-06-01', '2027-06-01')], TODAY, 30)).toBeNull()
    // ينتهي داخل المهلة
    expect(followupOf(active, [sub('2025-12-01', '2026-12-01')], TODAY, 30)).toEqual({ kind: 'ending', date: '2026-12-01' })
    // …لكنّ التجديد مبرمج بعده: لا متابعة
    expect(followupOf(active, [sub('2025-12-01', '2026-12-01'), sub('2026-12-01', '2027-12-01')], TODAY, 30)).toBeNull()
    // انتهى ولا شيء جارٍ
    expect(followupOf(active, [sub('2025-10-01', '2026-10-01')], TODAY, 30)).toEqual({ kind: 'ended', date: '2026-10-01' })
    // أُوقف: يُتابَع كمن انتهى
    expect(followupOf(active, [sub('2026-06-01', '2027-06-01', 'cancelled')], TODAY, 30)?.kind).toBe('ended')
  })

  it('المهلة من الإعدادات، لا من الشفرة', () => {
    const ending = [sub('2025-12-29', '2026-12-29')]
    expect(followupOf(active, ending, TODAY, 30)).toBeNull()
    expect(followupOf(active, ending, TODAY, 45)?.kind).toBe('ending')
    expect(SQL).toMatch(/renewal_notice_days smallint not null default 30 check \(renewal_notice_days between 1 and 120\)/)
    expect(daysBetween('2026-11-19', '2026-12-19')).toBe(30)
    expect(daysBetween('2026-11-19', '2026-11-19')).toBe(0)
    expect(daysBetween('2026-11-19', '2026-11-12')).toBe(-7)
    // عبور شهر فيفري وسنة جديدة
    expect(daysBetween('2026-12-31', '2027-03-01')).toBe(60)
  })

  it('كلّ حالة لها اسم باللغتين', () => {
    for (const dict of [ar, fr]) for (const kind of FOLLOWUP_KINDS) expect(dict.partners.fuKinds[kind], kind).toBeTruthy()
  })

  it('الاتّصال يُكتب ولا يُمحى، بصلاحية إدارة الشركاء، ويُسجَّل في التدقيق', () => {
    const body = bodyOf('addPartnerFollowupAction')
    expect(body).toContain("await requireStaff(locale, 'suppliers.followup')")
    expect(body).toContain("from('partner_followups').insert(")
    expect(body).toContain("audit(actor, 'partner.followup'")
    expect(ACTIONS).not.toMatch(/from\('partner_followups'\)\.(delete|update)/)
    // العودة إلى صفحتين معروفتين فقط
    expect(body).toContain("const fromBoard = str(form, 'from') === 'packs'")
    expect(SQL).toContain('alter table partner_followups enable row level security;')
    for (const dict of [ar, fr]) {
      expect(dict.journal.actions['partner.followup']).toBeTruthy()
      expect(dict.journal.actions['pack.create']).toBeTruthy()
    }
  })

  it('الشريك نفسه يُنبَّه: قبل النهاية بالمهلة، ويوم تنتهي', () => {
    expect(renewalOf([sub('2025-12-01', '2026-12-01')], TODAY, 30)).toEqual({ kind: 'soon', date: '2026-12-01', daysLeft: 12, pack_code: 'pro' })
    expect(renewalOf([sub('2026-06-01', '2027-06-01')], TODAY, 30)).toBeNull()
    expect(renewalOf([sub('2025-12-01', '2026-12-01'), sub('2026-12-01', '2027-12-01')], TODAY, 30)).toBeNull()
    expect(renewalOf([sub('2025-10-01', '2026-10-01')], TODAY, 30)).toEqual({ kind: 'ended', date: '2026-10-01', pack_code: 'pro' })
    // لم يشترك قطّ، أو أوقفته الإدارة بسبب: لا «انتهى اشتراكك»
    expect(renewalOf([], TODAY, 30)).toBeNull()
    expect(renewalOf([sub('2026-06-01', '2027-06-01', 'cancelled')], TODAY, 30)).toBeNull()
    // التنبيه في لوحته وفي صفحة اشتراكه، وزرّه يطلب الباك كأيّ طلب: لا دفع من هنا
    for (const file of ['app/[locale]/fournisseur/(portal)/page.tsx', 'app/[locale]/fournisseur/(portal)/abonnement/page.tsx']) expect(read(file), file).toContain('<RenewalNotice state={renewal}')
    const notice = read('components/RenewalNotice.tsx')
    expect(notice).toContain('<form action={requestPackAction}>')
    expect(notice).not.toMatch(/stripe|paymee|konnect|flouci|checkout|card_number|iban/i)
  })
})
