import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  REQUEST_STATUSES,
  canMove,
  displayPhone,
  financialSummary,
  isDecision,
  isFinancialDocument,
  isOpenRequest,
  needsNote,
  nextStatuses,
  normalizePhone,
} from '@/lib/citizens'
import { ROLE_MATRIX } from '@/lib/rbac'

/**
 * المواطنون ومطالب السكن — كرّاس الشروط §9 و§10.3
 * («Aucune donnée financière ou personnelle d'un citoyen ne doit être
 * accessible à un fournisseur»).
 */

const SQL = readFileSync('supabase/migrations/20261118100000_citoyens.sql', 'utf8')

const walk = (dir: string, out: string[] = []): string[] => {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p.replace(/\\/g, '/'))
  }
  return out
}

describe('حالات المطلب الثماني (§9)', () => {
  it('الطريق: جديد ← دراسة ← (وثائق ناقصة) ← انتظار القرار ← قرار ← إنجاز ← نهاية', () => {
    expect(nextStatuses('new')).toEqual(['under_study'])
    expect(nextStatuses('under_study')).toEqual(['missing_documents', 'pending_decision'])
    expect(nextStatuses('missing_documents')).toEqual(['under_study'])
    expect(nextStatuses('pending_decision')).toEqual(['under_study', 'accepted_conditional', 'refused'])
    expect(nextStatuses('accepted_conditional')).toEqual(['in_progress'])
    expect(nextStatuses('in_progress')).toEqual(['completed'])
    expect(nextStatuses('refused')).toEqual([])
    expect(nextStatuses('completed')).toEqual([])
  })

  it('لا قرار بلا مرور بالدراسة وانتظار القرار', () => {
    for (const from of ['new', 'under_study', 'missing_documents']) {
      expect(canMove(from, 'accepted_conditional'), from).toBe(false)
      expect(canMove(from, 'refused'), from).toBe(false)
    }
    expect(canMove('refused', 'under_study')).toBe(false)
    expect(canMove('new', 'in_progress')).toBe(false)
  })

  it('القرار نوعان، وكلاهما بملاحظة؛ والوثائق الناقصة كذلك', () => {
    expect(REQUEST_STATUSES.filter(isDecision)).toEqual(['accepted_conditional', 'refused'])
    expect(REQUEST_STATUSES.filter(needsNote)).toEqual(['missing_documents', 'accepted_conditional', 'refused'])
    expect(REQUEST_STATUSES.filter((s) => !isOpenRequest(s))).toEqual(['refused', 'completed'])
  })

  it('نفس الانتقالات في القاعدة', () => {
    expect(SQL).toMatch(/r\.status = 'new' and p_to = 'under_study'/)
    expect(SQL).toMatch(/r\.status = 'under_study' and p_to in \('missing_documents', 'pending_decision'\)/)
    expect(SQL).toMatch(/r\.status = 'pending_decision' and p_to in \('under_study', 'accepted_conditional', 'refused'\)/)
    expect(SQL).toMatch(/r\.status = 'accepted_conditional' and p_to = 'in_progress'/)
    expect(SQL).toMatch(/this status needs a note/)
  })
})

describe('القرار بيد إنسان له صلاحيته (§9)', () => {
  const src = readFileSync('lib/actions/citizens.ts', 'utf8')

  it('عملية الدراسة ترفض أن تكتب قراراً', () => {
    const move = src.slice(src.indexOf('export async function moveHousingRequestAction'), src.indexOf('export async function decideHousingRequestAction'))
    expect(move).toMatch(/if \(isDecision\(to\) \|\| !canMove\(request\.status, to\)\)/)
    expect(move).toMatch(/requireStaff\(locale, 'citizens\.requests'\)/)
  })

  it('والقرار بصلاحية القرار وبملاحظة', () => {
    const decide = src.slice(src.indexOf('export async function decideHousingRequestAction'), src.indexOf('export async function saveHousingRequestAction'))
    expect(decide).toMatch(/requireStaff\(locale, 'citizens\.decide'\)/)
    expect(decide).toMatch(/if \(!note \|\| note\.length < 3\)/)
  })

  it('العون التجاري يسجّل ويدرس ولا يقرّر؛ القرار عند المدير', () => {
    // «يسجّل ويدرس» صارا علامتين (25/11/2026)، والعون يحملهما معاً
    expect(ROLE_MATRIX.agent_commercial).toContain('citizens.register')
    expect(ROLE_MATRIX.agent_commercial).toContain('citizens.requests')
    expect(ROLE_MATRIX.agent_commercial).not.toContain('citizens.decide')
    const deciders = (Object.keys(ROLE_MATRIX) as (keyof typeof ROLE_MATRIX)[]).filter((r) => ROLE_MATRIX[r].includes('citizens.decide'))
    expect(deciders).toEqual(['super_admin', 'admin'])
  })

  it('القاعدة ترفض تبديل الحالة من خارج دالّتها، وحذف المطلب، وتعديل تاريخه', () => {
    expect(SQL).toMatch(/status changes go through set_housing_request_status/)
    expect(SQL).toMatch(/housing_requests: no delete/)
    expect(SQL).toMatch(/before update or delete on application_history\s+for each row execute function append_only_guard/)
    expect(SQL).toMatch(/before update or delete on application_documents\s+for each row execute function append_only_guard/)
    // لا شفرة تكتب الحالة مباشرةً
    expect(src).not.toMatch(/from\('housing_requests'\)[\s\S]{0,200}status:/)
    expect(src).not.toMatch(/from\('(housing_requests|application_history|application_documents|citizens)'\)[\s\S]{0,80}\.delete\(/)
  })
})

describe('المعطيات المالية والعائلية محميّة', () => {
  it('جدول وحدها، وصلاحية وحدها', () => {
    expect(SQL).toMatch(/create table financial_profiles/)
    expect(SQL).toMatch(/'citizens\.finance'/)
    // جدول المواطن نفسه لا يحمل دخلاً ولا حالة عائلية
    const start = SQL.indexOf('create table citizens (')
    const citizensTable = SQL.slice(start, SQL.indexOf('\n);', start))
    expect(citizensTable).toMatch(/full_name/)
    expect(citizensTable).not.toMatch(/income|charges|family_status|contribution/)
  })

  it('المسؤول التقني يرى الملفّ ولا يرى المداخيل', () => {
    expect(ROLE_MATRIX.resp_technique).toContain('citizens.read')
    expect(ROLE_MATRIX.resp_technique).not.toContain('citizens.finance')
    for (const role of ['ingenieur', 'resp_achats'] as const) {
      for (const p of ROLE_MATRIX[role]) expect(p.startsWith('citizens.'), `${role}: ${p}`).toBe(false)
    }
  })

  it('الجدول لا يُقرأ إلّا خلف الصلاحية', () => {
    const readers = [...walk('app'), ...walk('lib'), ...walk('components')].filter((f) => /\.tsx?$/.test(f) && readFileSync(f, 'utf8').includes("from('financial_profiles')"))
    expect(readers.sort()).toEqual([
      'app/[locale]/admin/citoyens/[id]/page.tsx',
      'app/[locale]/citoyen/(espace)/demandes/[id]/complement/page.tsx',
      'lib/actions/citizens.ts',
    ])
    // المواطن يقرأ سطره هو في نموذجه التكميلي: بمعرّف ملفّه القادم من الجلسة، لا غير.
    // ويكتبه عبر دالّة القاعدة submit_citizen_details، التي ترفض مطلب غيره.
    const own = readFileSync('app/[locale]/citoyen/(espace)/demandes/[id]/complement/page.tsx', 'utf8')
    expect(own).toMatch(/\.eq\('citizen_id', session\.citizenId\)\s*\.maybeSingle\(\)\s*\n\s*\n\s*return/)
    const portal = readFileSync('lib/actions/citizen-portal.ts', 'utf8')
    expect(portal).not.toContain("from('financial_profiles')")
    expect(portal).toMatch(/rpc\('submit_citizen_details', \{\s*p_request: requestId,\s*p_citizen: session\.citizenId,/)
    const page = readFileSync('app/[locale]/admin/citoyens/[id]/page.tsx', 'utf8')
    expect(page).toMatch(/canFinance \? sb\(\)\.from\('financial_profiles'\)/)
    const action = readFileSync('lib/actions/citizens.ts', 'utf8')
    const save = action.slice(action.indexOf('export async function saveFinancialProfileAction'), action.indexOf('export async function createHousingRequestAction'))
    expect(save).toMatch(/requireStaff\(locale, 'citizens\.finance'\)/)
  })

  it('سجلّ التدقيق يشهد أنّها عُدِّلت — ولا يحمل أرقامها ولا معطيات المواطن', () => {
    const action = readFileSync('lib/actions/citizens.ts', 'utf8')
    expect(action).toMatch(/await audit\(actor, 'citizen\.finance_update', 'citizen', citizenId\)\n/)
    expect(action).toMatch(/await audit\(actor, 'citizen\.update', 'citizen', id\)\n/)
    expect(action).not.toMatch(/audit\([^)]*(income|charges|phone|full_name)/)
  })

  it('وثيقة المداخيل: تُرفع وتُفتح بصلاحية المعطيات المالية وحدها', () => {
    expect(isFinancialDocument('revenus')).toBe(true)
    expect(isFinancialDocument('identite')).toBe(false)
    const route = readFileSync('app/api/files/[kind]/[id]/route.ts', 'utf8')
    const branch = route.slice(route.indexOf("if (kind === 'citizen')"), route.indexOf("if (kind === 'project')"))
    // بابان فقط: موظّف بصلاحية المواطنين، أو المواطن صاحب المطلب (المرحلة 4)
    expect(branch).toMatch(/const asStaff = session\.kind === 'staff' && session\.permissions\.has\('citizens\.read'\)/)
    expect(branch).toMatch(/const asOwner = !!session\.citizenId/)
    expect(branch).toMatch(/if \(!asStaff && !asOwner\) return notFound\(\)/)
    expect(branch).toMatch(/isFinancialDocument\(doc\.kind\) && !session\.permissions\.has\('citizens\.finance'\)/)
    expect(branch).toMatch(/no-store/)
  })

  it('الملخّص المالي جمعٌ وطرحٌ ونسبة — بلا قاعدة تمويل مفترَضة', () => {
    expect(financialSummary({ income: 1800, spouse_income: 950.5, charges: 420 })).toEqual({ household: 2750.5, available: 2330.5, chargeRatio: 15.3 })
    expect(financialSummary({ income: null, spouse_income: null, charges: null })).toEqual({ household: 0, available: 0, chargeRatio: null })
    expect(financialSummary({ income: 0.1, spouse_income: 0.2, charges: 0 }).household).toBe(0.3)
    const lib = readFileSync('lib/citizens.ts', 'utf8')
    expect(lib).not.toMatch(/0\.4\b|40 ?%|taux d'endettement/)
  })
})

describe('لا معطى لمواطن يصل مزوّداً (§10.3)', () => {
  it('فضاء المزوّد لا يذكر جداول المواطنين ولا المشاريع ولا المال', () => {
    const files = [...walk('app/[locale]/fournisseur'), 'lib/actions/portal.ts']
    const forbidden = /citizens|financial_profiles|housing_requests|application_documents|application_history|actual_expenses|project_budgets|purchase_orders|estimate_versions/
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(forbidden)
  })

  it('لا صلاحية مواطنين لدور المزوّد ولا لدور المواطن', () => {
    expect(ROLE_MATRIX.fournisseur).toEqual(['supplier.self'])
    expect(ROLE_MATRIX.citoyen).toEqual([])
  })

  it('صفحات المواطنين كلّها خلف صلاحية المواطنين', () => {
    const pages = [...walk('app/[locale]/admin/citoyens'), ...walk('app/[locale]/admin/demandes')].filter((f) => f.endsWith('page.tsx'))
    // + شاشتا «احذف» (السلّة، 29/11/2026): وراء citizens.delete
    expect(pages.length).toBe(7)
    for (const f of pages) {
      const src = readFileSync(f, 'utf8')
      if (f.replace(/\\/g, '/').endsWith('/supprimer/page.tsx')) {
        expect(src, f).toContain("await requireStaff(locale, 'citizens.delete')")
        continue
      }
      // «ابعث إيميل» (21/11/2026): الشاشة مشتركة مع الشريك، وتطلب صلاحية تسيير الحرفاء
      if (f.replace(/\\/g, '/').endsWith('/email/page.tsx')) expect(src).toContain('<DirectEmailPage {...props} audience="client" />')
      else expect(src, f).toMatch(/requireStaff\(locale, 'citizens\.read'\)/)
    }
    expect(readFileSync('components/DirectEmailPage.tsx', 'utf8')).toContain("await requireStaff(locale, audience === 'client' ? 'citizens.email' : 'suppliers.email')")
  })
})

describe('رقم الهاتف', () => {
  it('كما يكتبه الناس ← ثمانية أرقام', () => {
    expect(normalizePhone('20 111 222')).toBe('20111222')
    expect(normalizePhone('+216 20 111 222')).toBe('20111222')
    expect(normalizePhone('0021620111222')).toBe('20111222')
    expect(normalizePhone('216 98 765 432')).toBe('98765432')
    expect(normalizePhone('٢٠ ١١١ ٢٢٢')).toBe('20111222')
    expect(normalizePhone('71.234.567')).toBe('71234567')
  })

  it('وما ليس رقماً تونسياً يُرفض — لا تخمين', () => {
    for (const bad of ['', '2011122', '201112223', '10111222', 'abcdefgh', '+33 6 12 34 56 78']) {
      expect(normalizePhone(bad), bad).toBeNull()
    }
  })

  it('يُعرض بمسافاته', () => {
    expect(displayPhone('20111222')).toBe('20 111 222')
  })

  it('والقاعدة لا تقبل غير الثمانية أرقام، ولا رقماً مكرَّراً', () => {
    expect(SQL).toMatch(/phone text not null unique check \(phone ~ '\^\[0-9\]\{8\}\$'\)/)
  })
})
