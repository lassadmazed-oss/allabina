import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SIGNUP_BRANCHES, branchDraftsFrom } from '@/lib/branch-drafts'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { extraBranches, quoteSubscription, tradeHasBranches } from '@/lib/partners'
import { prospectHasBranches } from '@/lib/prospects'

/**
 * الفروع (المقرّات) للشركات والبنوك (04/12/2026). كلام صاحب المشروع: «عنده في صفاقس وعنده في تونس نتصور تتعدى،
 * اما عنده صفاقس وتونس وسوسة وكلهم نفس السوم في بالي لا»؛ «الارشيتيكت… يخدم بالسافوار فير نتاعو»؛ مكاتب
 * الدراسات «خليها هكاكا»؛ «البنوك… خلي يزيدوا فروع… ماهيش مشكل».
 */
const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270317090000_fourou.sql')
const form = (fields: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

describe('شكون عندو فروع', () => {
  it('الشركات والبنوك إيه، المعماري لا؛ وفي الاستكشاف مكاتب الدراسات لا', () => {
    for (const trade of ['fournisseur', 'materiaux', 'menuiserie', 'banque']) expect(tradeHasBranches(trade), trade).toBe(true)
    for (const trade of ['architecte', 'architecteinterieur']) expect(tradeHasBranches(trade), trade).toBe(false)
    expect(prospectHasBranches(null)).toBe(true)
    expect(prospectHasBranches('banque')).toBe(true)
    for (const trade of ['architecte', 'architecteinterieur', 'genie_civil', 'topographe']) expect(prospectHasBranches(trade), trade).toBe(false)
    // نفس القاعدة في القاعدة
    expect(SQL).toContain("select coalesce(p_trade, '') not in ('architecte', 'architecteinterieur')")
  })
})

describe('السوم: الباك فيه المقرّ وفرع، والزايد بسوم الإدارة', () => {
  it('فارغ ولّا صفر = بلاش؛ وإلّا اللي فوق المحسوبين', () => {
    expect(extraBranches(3, 1, null)).toBe(0)
    expect(extraBranches(3, 1, 0)).toBe(0)
    expect(extraBranches(1, 1, 20)).toBe(0)
    expect(extraBranches(2, 1, 20)).toBe(1)
    expect(extraBranches(3, 1, 20)).toBe(2)
    expect(extraBranches(0, 1, 20)).toBe(0)
  })

  it('الفاتورة: العدد × الأشهر × السوم، بلا تخفيض، قبل الأداء (نفس حساب subscribe_partner)', () => {
    // باك 100 في الشهر، 12 شهر، تخفيض عام 20 %، فرعين زايدين بـ 25
    const q = quoteSubscription(100, 12, 19, null, 20, null, { count: 2, monthlyPrice: 25 })
    expect(q.full).toBe(1200)
    expect(q.discount).toBe(240)
    expect(q.branches).toBe(600)
    expect(q.ht).toBe(1560)
    expect(q.vat).toBe(296.4)
    expect(q.ttc).toBe(1856.4)
    // بلا فروع: كيف قبل
    const before = quoteSubscription(100, 12, 19, null, 20, null)
    expect(before.branches).toBe(0)
    expect(before.ht).toBe(960)
  })

  it('القاعدة: الإعدادات، سطر الفاتورة، الحساب، والحارس', () => {
    expect(SQL).toContain('add column if not exists branches_included smallint not null default 1')
    expect(SQL).toContain('add column if not exists branch_monthly_price numeric(12, 3) check (branch_monthly_price is null or branch_monthly_price >= 0)')
    expect(SQL).toContain('add column if not exists branches_amount numeric(14, 3) not null default 0')
    expect(SQL).toContain('if trade_has_branches(v_trade) and coalesce(st.branch_monthly_price, 0) > 0 then')
    expect(SQL).toContain('v_extra := greatest(v_branches - st.branches_included, 0);')
    expect(SQL).toContain('v_branches_amount := round(v_branch_price * v_extra * p_months, 3);')
    expect(SQL).toContain('v_ht := v_full - v_discount + v_branches_amount;')
    // الأرقام الجديدة ما تتبدّلش بعد الصدور
    expect(SQL).toContain('or new.branches_amount is distinct from old.branches_amount then')
    expect(SQL).toContain('alter table partner_prospect_branches enable row level security;')
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })

  it('الإدارة تكتب السوم، وقبول الباك والفاتورة يبيّنو السطر بحروفو', () => {
    expect(read('app/[locale]/admin/packs/page.tsx')).toContain('name="branch_monthly_price"')
    // per pack since 10/12/2026 (owner): the pack editor writes it
    expect(read('lib/actions/partners.ts')).toContain('branches_included: branchesIncluded, branch_monthly_price: branchPrice')
    const approve = read('components/ApproveRequestForm.tsx')
    expect(approve).toContain('<AmountWords amount={quote.branches} locale={locale} />')
    const invoice = read('components/PackInvoice.tsx')
    expect(invoice).toContain('<AmountWords amount={invoice.branches_amount} locale={locale} />')
    expect(read('components/PartnerPackCard.tsx')).toContain('<AmountWords amount={b.monthly} locale={locale} />')
  })
})

describe('«عندك شي مقرّ آخر؟»', () => {
  it('التسجيل: «إيه» برك يقرا الفروع؛ السطر الفارغ يتنحّى؛ اسم ناقص = غلطة', () => {
    expect(branchDraftsFrom(form({ branch_label_0: 'فرع صفاقس' }))).toEqual({ drafts: [], error: null })
    const ok = branchDraftsFrom(form({ has_branches: 'on', branch_label_0: ' فرع  صفاقس ', branch_gov_0: '61', branch_address_0: 'طريق تونس', branch_label_1: '' }))
    expect(ok).toEqual({ drafts: [{ label: 'فرع صفاقس', governorate: '61', address: 'طريق تونس' }], error: null })
    expect(branchDraftsFrom(form({ has_branches: 'on', branch_gov_0: '61' })).error).toBe('branch_label')
    expect(branchDraftsFrom(form({ has_branches: 'on', branch_label_0: 'سوسة', branch_gov_0: 'x1' })).drafts[0].governorate).toBe('')
    expect(SIGNUP_BRANCHES).toBe(3)
  })

  it('الزوز استمارات يسألو، للشركات والبنوك برك، والفعلين يكتبو الفروع بعد الشركة', () => {
    for (const file of ['components/SignupForm.tsx', 'components/CompanyWizard.tsx']) expect(read(file), file).toMatch(/\{tradeHasBranches\(kind\) && \(?\s*<BranchFields/)
    for (const file of ['lib/actions/auth.ts', 'lib/actions/company-link.ts']) {
      const src = read(file)
      expect(src, file).toContain("if (branchDraftsFrom(form).error) return { error: 'branch_label', values }")
      // as many as the pack chosen takes (10/12/2026; signup-branches-pack.test.ts)
      expect(src, file).toContain('await saveSignupBranches(supplier.id as string, tradeForKind(values.trade, values.category), values.branches.slice(0, ')
    }
    expect(read('lib/signup-branches.ts')).toContain('if (!tradeHasBranches(trade) || drafts.length === 0) return')
  })

  it('الاستكشاف: الفريق يكتب الفروع، والدعوة تعمّرهم', () => {
    const actions = read('lib/actions/prospects.ts')
    expect(actions).toContain("if (!prospectHasBranches(prospect.trade as string | null)) redirect(flash(page, 'err', 'branches_trade'))")
    expect(actions).toContain(".delete().eq('id', branchId).eq('prospect_id', id)")
    // V4: the branches open from the file's "more", only where the trade has branches
    expect(read('components/admin/areas/partners/PartnerFile.tsx')).toContain('branches: !!prospect && prospectHasBranches(prospect.trade),')
    expect(read('app/[locale]/fournisseur/inscription/page.tsx')).toContain('branches: invitedBranches')
  })
})

describe('الظهور والبحث', () => {
  it('فضاء الشريك والصفحة العمومية: المعماري ما عندوش فروع (القديمة تقعد محفوظة)', () => {
    // الفروع في الخطوة 2 «أوقات العمل والموقع» (P2، 07/12/2026)
    expect(read('app/[locale]/fournisseur/(portal)/vitrine/lieu/page.tsx')).toContain('{tradeHasBranches(trade) && (')
    expect(read('lib/actions/partners.ts')).toContain("if (!tradeHasBranches(me?.trade as string | undefined)) redirect(at(withFlash(page, 'err', 'branches_trade')))")
    expect(read('lib/partner-queries.ts')).toContain('tradeHasBranches(row.trade) ? getPartnerBranches(row.supplier_id) : Promise.resolve([] as PartnerBranch[])')
  })

  it('البحث بالولاية يلقى الشركة بولاية أيّ فرع', () => {
    const view = read('app/[locale]/partenaires/partenaires-view.tsx')
    // التصميم الجديد (07/12/2026): الولايات (المقرّ + الفروع) تمشي مع كلّ شريك، والمتصفّح يفرز بيها
    expect(view).toContain('zones: zonesOf(x),')
    expect(read('components/ds/partenaires/filter.ts')).toContain('(!F.zone || p.zones.includes(F.zone))')
    expect(view).toContain('const present = new Set(everyone.flatMap(zonesOf))')
  })

  it('النصوص: بلا أرقام في الجمل (ما تتقلبش)، وبالزوز لغات', () => {
    const texts = [
      ar.partners.branchPriceHint,
      ar.partners.branchesIncluded,
      ar.fiche.branchesLede,
      ar.fiche.branchExtraPrice,
      ar.err.branches_full,
      ar.err.branches_trade,
      ar.portal.branchQuestion,
      ar.portal.branchHint,
      ar.prospects.branches.hint,
    ]
    for (const text of texts) expect(text).not.toMatch(/\d/)
    expect(ar.portal.branchQuestion).toBe('عندك شي مقرّ آخر؟')
    expect(fr.portal.branchQuestion).toBeTruthy()
    expect(fr.prospects.branches.title).toBeTruthy()
  })
})
