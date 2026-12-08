/**
 * الـCRM، الدفعة الرابعة (25/11/2026): «نطلق الإحالات: كل شريك ينجم يعرّفنا على شريك آخر»، و«وقتاش نفتحو للعموم؟ …
 * عندنا مزوّدين بدلاء في الأصناف الأساسية، معماريين متاحين حسب الخدمة المطلوبة، والكاتالوج ما فيهش منتجات أو شركاء
 * وهميين ظاهرين كعروض حقيقية. وقبل الحملة نجرّبوا عمليًا طلب سعر لمزوّد ومهمة لمعماري».
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import {
  ALTERNATES,
  REFERRAL_DAILY_LIMIT,
  architectCoverage,
  categoryCoverage,
  isExampleName,
  isReady,
  openingChecks,
  referralProblem,
  referralSource,
  type OpeningPartner,
} from '@/lib/opening'

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270116090000_parrainage_ouverture.sql')
const ACTIONS = read('lib/actions/referrals.ts')
const QUERIES = read('lib/opening-queries.ts')
const PORTAL = read('app/[locale]/fournisseur/(portal)/layout.tsx')
/** V4 (agent 4): the CRM card and the account are one partner file now (both addresses render PartnerFile) */
const CARD = [read('app/[locale]/admin/prospection/[ref]/page.tsx'), read('components/admin/areas/partners/PartnerFile.tsx'), read('components/admin/areas/partners/FileSection.tsx')].join('\n')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

const partner = (over: Partial<OpeningPartner>): OpeningPartner => ({ trade: 'ciment', activated: true, governorates: ['61'], mission_types: [], availability: null, ...over })

describe('جاهزية الفتح', () => {
  it('الأصناف الأساسية: زوز مفعّلين على الأقل، في الولاية كي تتختار، والناقص الأوّل', () => {
    const partners = [partner({}), partner({}), partner({ trade: 'materiaux' }), partner({ trade: 'materiaux', activated: false }), partner({ trade: 'materiaux', governorates: ['11'] })]
    expect(ALTERNATES).toBe(2)
    expect(categoryCoverage(['ciment', 'materiaux'], partners, null)).toEqual([
      { trade: 'ciment', active: 2, ok: true },
      { trade: 'materiaux', active: 2, ok: true },
    ])
    expect(categoryCoverage(['ciment', 'materiaux'], partners, '61')).toEqual([
      { trade: 'materiaux', active: 1, ok: false },
      { trade: 'ciment', active: 2, ok: true },
    ])
  })

  it('المعماريين: مفعّل، ياخذ النوع، وموش «مشغول»', () => {
    const partners = [
      partner({ trade: 'architecte', mission_types: ['etude', 'suivi'], availability: 'available' }),
      partner({ trade: 'architecteinterieur', mission_types: ['coordination'], availability: 'busy' }),
      partner({ trade: 'architecte', mission_types: ['coordination'], availability: 'limited', activated: false }),
    ]
    expect(architectCoverage(partners, null)).toEqual([
      { type: 'avant_projet', available: 0, ok: false },
      { type: 'etude', available: 1, ok: true },
      { type: 'design_interieur', available: 0, ok: false },
      { type: 'coordination', available: 0, ok: false },
      { type: 'suivi', available: 1, ok: true },
    ])
  })

  it('الشروط الأربعة: والأصناف الأساسية لازم تتختار قبل', () => {
    const base = { basic: ['ciment'], categories: [{ ok: true }], architects: [{ ok: true }], visibleExamples: 0, visibleExampleArticles: 0, visibleTestAds: 0, acceptedQuotes: 1, workedMissions: 1 }
    expect(isReady(openingChecks(base))).toBe(true)
    expect(isReady(openingChecks({ ...base, basic: [], categories: [] }))).toBe(false)
    expect(openingChecks({ ...base, visibleTestAds: 1 }).find((c) => c.key === 'examples')?.ok).toBe(false)
    expect(openingChecks({ ...base, acceptedQuotes: 0 }).find((c) => c.key === 'trial_quote')?.ok).toBe(false)
    expect(openingChecks({ ...base, workedMissions: 0 }).find((c) => c.key === 'trial_mission')?.ok).toBe(false)
  })

  it('«مثال»: الاسم يوفى بـ«(مثال)»', () => {
    expect(isExampleName('مكتب الدار للعمارة (مثال)')).toBe(true)
    expect(isExampleName('شركة حقيقية')).toBe(false)
    expect(QUERIES).toContain(".eq('is_test', true).eq('is_active', true)")
    expect(QUERIES).toContain(".from('supplier_quotes').select('id', { count: 'exact', head: true }).eq('status', 'accepted')")
  })

  it('الأصناف الأساسية: سطر واحد في القاعدة، يختارها المنسّق من أصناف المزوّدين برك', () => {
    expect(SQL).toContain('id boolean primary key default true check (id)')
    expect(SQL).toContain('alter table opening_settings enable row level security;')
    const body = bodyOf(ACTIONS, 'saveOpeningSettingsAction')
    expect(body).toContain("await requireStaff(locale, 'suppliers.followup')")
    expect(body).toContain('.filter((c) => (SUPPLIER_CATEGORIES as readonly string[]).includes(c))')
  })
})

describe('الإحالات', () => {
  it('الاسم، وتليفون ولّا إيميل على الأقل', () => {
    const ok = { name: 'Dépôt X', rawPhone: '74000000', phone: '74000000', email: null, emailOk: false, trade: '', tradeOk: true }
    expect(referralProblem(ok)).toBeNull()
    expect(referralProblem({ ...ok, name: 'X' })).toBe('name')
    expect(referralProblem({ ...ok, rawPhone: '', phone: null })).toBe('contact')
    expect(referralProblem({ ...ok, rawPhone: '12', phone: null })).toBe('phone')
    expect(referralProblem({ ...ok, email: 'bad', emailOk: false })).toBe('email')
    expect(referralProblem({ ...ok, trade: 'xx', tradeOk: false })).toBe('trade')
    expect(referralSource('FRN-0005')).toBe('إحالة من FRN-0005')
  })

  it('الشريك من فضاءو: بطاقة «جديد» بلا مسؤول، مصدرها الإحالة، وما تتزادش كي عندنا من قبل', () => {
    const body = bodyOf(ACTIONS, 'referPartnerAction')
    expect(body).toContain('const session = await requireSupplier(locale)')
    expect(body).toContain('referred_by: session.supplierId')
    expect(body).not.toContain('owner_id')
    expect(body).toContain("if (findDuplicates({ name, phone, email }, await getDuplicateCandidates()).length > 0) redirect(withFlash(page, 'ok', 'referral_known'))")
    expect(body).toContain('(await countReferralsToday(session.supplierId)) >= REFERRAL_DAILY_LIMIT')
    expect(REFERRAL_DAILY_LIMIT).toBe(20)
    expect(SQL).toContain('alter table partner_prospects add column referred_by uuid references suppliers (id) on delete set null;')
  })

  it('في فضاء كلّ شريك، وفي البطاقة «جات بإحالة من»؛ لا وعد ولا مقابل', () => {
    // V4 (07/12/2026): referring lives in the «Pack & account» door
    expect(PORTAL).toContain('also: [`${base}/parrainage`]')
    // تحت باب «الباك والفواتير» (P5، 07/12/2026): الرابط الشخصي في /abonnement، والاستمارة في /parrainage
    expect(read('lib/esp-partenaire.ts')).toContain("also: [`${base}/parrainage`]")
    expect(read('app/[locale]/fournisseur/(portal)/abonnement/page.tsx')).toContain('<Link id="to-referral-form" href={`${portal}/parrainage`}')
    expect(CARD).toContain('id="prospect-referrer"')
    expect(ar.referral.noPromise).toContain('ما فمّا حتّى وعد ولا مقابل')
    expect(fr.referral.noPromise).toContain('Aucune promesse')
    // لا نوع إشعار جديد: الإحالة تبان في الـCRM
    expect(SQL).not.toContain('notifications_kind_check')
  })
})
