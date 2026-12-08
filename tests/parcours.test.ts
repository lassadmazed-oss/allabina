import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { PUBLIC_SECTIONS } from '@/lib/public-paths'
import { PLAN_WORK_KINDS, REQUEST_WORK_KINDS, WORK_KINDS, asksFloors, isPlanWorkKind, isRequestWorkKind } from '@/lib/work-kinds'

/**
 * مسار الحريف — الشطر الأوّل (صاحب المشروع، 20/11/2026: «ابدا ابني المسار متاع الحريف»): «ابدأ مشروعك»،
 * أشغال على البلان بلا سعر متر، «قدّاش عندك» قبل الحساب، الحساب وقت «ابعثلنا»، والمحاكي كما هو.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261213090000_parcours.sql')
const START = read('app/[locale]/commencer/commencer-view.tsx')
const PLAN = read('components/ds/wizard/PlanWizard.tsx')
// «ابعثلنا» order F (07/12/2026): the page loads, SendView draws the form
const FORM = read('app/[locale]/citoyen/(espace)/demandes/nouvelle/page.tsx') + read('components/espaces/client/SendView.tsx')
const ACTIONS = read('lib/actions/citizen-portal.ts')
const deposit = ACTIONS.slice(ACTIONS.indexOf('export async function depositRequestAction('), ACTIONS.indexOf('export async function uploadMyDocumentAction('))

describe('الأنواع', () => {
  it('المحاكي يبقى بأنواعه الثلاثة؛ عمارة، مصنع، توسعة، وبناء موجود على البلان', () => {
    expect(WORK_KINDS).toEqual(['construction', 'cloture', 'amenagement'])
    expect(PLAN_WORK_KINDS).toEqual(['immeuble', 'usine', 'extension', 'existant'])
    expect(REQUEST_WORK_KINDS).toEqual([...WORK_KINDS, ...PLAN_WORK_KINDS])
    expect(isPlanWorkKind('construction')).toBe(false)
    expect(isRequestWorkKind('usine')).toBe(true)
    expect(asksFloors('immeuble') && asksFloors('extension') && asksFloors('existant')).toBe(true)
    expect(asksFloors('usine')).toBe(false)
    const simulator = read('app/[locale]/simulateur/simulateur-view.tsx')
    expect(simulator).not.toMatch(/PLAN_WORK_KINDS|planKinds/)
  })

  it('القاعدة: نفس القائمة، و«عندك بلان؟» واجب على البلان', () => {
    expect(SQL).toContain(`check (work_kind in (${REQUEST_WORK_KINDS.map((k) => `'${k}'`).join(', ')}))`)
    expect(SQL).toContain("check (work_kind not in ('immeuble', 'usine', 'extension', 'existant') or has_plan is not null)")
    for (const col of ['budget_amount numeric(14, 3)', 'city text', 'floors smallint', 'has_plan boolean', 'architect_id uuid references suppliers (id) on delete set null']) {
      expect(SQL, col).toContain(col)
    }
  })

  it('كلّ نوع له اسمه وشرحه بالعربية والفرنسية', () => {
    for (const k of PLAN_WORK_KINDS) {
      expect(ar.works.planKinds[k] && ar.works.planKindHints[k], k).toBeTruthy()
      expect(fr.works.planKinds[k] && fr.works.planKindHints[k], k).toBeTruthy()
    }
    expect(ar.journey.how.length).toBe(7)
    expect(fr.journey.how.length).toBe(7)
    expect(ar.journey.how[6].body).toContain('ضمان عشر سنين')
  })
})

describe('«ابدأ مشروعك» — عمومية، بلا حساب', () => {
  it('صفحة عمومية بالرأس والأسفل، في الرأس وقائمته، وفي الصفحة الأولى', () => {
    expect(PUBLIC_SECTIONS as readonly string[]).toContain('commencer')
    // رأس التصميم (06/12/2026): «ابدأ مشروعك» فعل الرأس وأوّل زرّ في قائمة الهاتف؛ وفي الأولى أوّل فعل في الواجهة
    const header = read('components/PublicHeader.tsx')
    // أمر F (07/12/2026): «ابدأ مشروعك» ← /commencer/maison (يكمّل من وين وقف)؛ في الأولى «احسب داري» و«مشروع آخر» ← /commencer
    expect(header).toContain("<Link className=\"nav-cta magnetic\" href={to('/commencer/maison')}>")
    expect(header).toContain("<Link className=\"btn btn-primary\" href={to('/commencer/maison')}>\n              {L('ابدأ مشروعك', t.journey.title)}")
    // صاحب المشروع 08/12/2026: الواجهة رجعت كيما الموقع المنشور، أوّل فعل فيها «احكيلنا على مشروعك» ← /commencer
    expect(read('app/[locale]/page.tsx')).toContain('<HomeHero locale={locale} calc={t.v4public.calc.homeCta} />')
    expect(read('components/ds/home/HomeTop.tsx')).toContain("<Link className=\"btn-hero magnetic\" href={to('/commencer')}>")
    expect(START).not.toMatch(/requireCitizen|requireStaff|from\('housing_requests'\)/)
  })

  it('المحسوب إلى المحاكي كما هو؛ على البلان: وين، قدّاش عندك، عندك بلان؟ ثمّ الملخّص', () => {
    expect(START).toContain('`/${locale}/simulateur?kind=${k}`')
    // devis.html (07/12/2026): المعالج في المتصفّح؛ نفس المعطيات تمشي في العنوان (الملخّص يتشارك) وفي نموذج الطلب
    expect(START).toContain('<PlanWizard')
    for (const field of ['name="gov"', 'name="ville"']) expect(PLAN, field).toContain(field)
    for (const key of ['surface', 'etages', 'budget', 'plan']) expect(PLAN, key).toContain(`q.set('${key}'`)
    expect(PLAN).toContain("q.set('etape', 'recap')")
    expect(PLAN).toContain("window.history.replaceState(window.history.state, '', `${path}?${q.toString()}`)")
    // الروابط القديمة (?gov=…&surface=…&etape=recap) تبدا منها
    for (const key of ['sp.gov', 'sp.surface', 'sp.etages', 'sp.budget', 'sp.plan', 'sp.etape']) expect(START, key).toContain(key)
  })

  it('«ابعثلنا»: الحساب وقته — التسجيل ثمّ النموذج معمّراً في فضاء الحريف', () => {
    expect(PLAN).toContain('const sendHref = citizen ? target : `/${locale}/citoyen/entrer?next=${encodeURIComponent(target)}`')
    expect(PLAN).toContain("const target = `/${locale}/citoyen/demandes/nouvelle?${new URLSearchParams([['travaux', kind], ...carry(), ['note', note()]]).toString()}`")
    // الحريف يتعرف في المتصفّح: الصفحة تتخبّى لكلّ زائر
    expect(PLAN).toContain('const citizen = !!user?.citizen')
    expect(read('lib/form.ts')).toContain('(citoyen|simulateur|choix|fournisseur/inscription)')
  })
})

describe('النموذج والإرسال', () => {
  it('النموذج في فضاء الحريف: البلان، المعماري، عندك بلان؟، و«قدّاش عندك» لكلّ نوع', () => {
    expect(FORM).toContain('await requireCitizen(locale)')
    for (const field of ['name="plan_file"', 'name="architect_id"', 'name="has_plan"', 'name="city"', 'name="floors"']) expect(FORM, field).toContain(field)
    expect(FORM.match(/\{budgetField\}/g)?.length).toBe(4)
    expect(FORM).toContain("getDirectory({ trade: 'architecte' })")
  })

  it('الإرسال: المعماري من الدليل، البلان وثيقة «plan» في المطلب، لا يُخمَّن شيء', () => {
    // منذ 23/11/2026 نفس الأسئلة لبناء الدار: الفحص في مكان واحد (lib/request-answers.ts)، والإيداع يمرّ به
    const answers = read('lib/request-answers.ts')
    expect(deposit).toContain('const asked = onPlan || house ? await readPlanAnswers(form, { architect: house }) : null')
    expect(deposit).toContain("if (asked && !asked.ok) redirect(withFlash(page, 'err', asked.error))")
    expect(answers).toContain("if (planAnswer !== 'oui' && planAnswer !== 'non') return { ok: false, error: 'plan_required' }")
    expect(answers).toContain(".from('partner_directory').select('supplier_id').eq('supplier_id', architectId).eq('trade', 'architecte')")
    expect(answers).toContain("await storeFormFile('citizen', form, 'plan_file')")
    expect(answers).toContain(".insert({ request_id: requestId, kind: 'plan',")
    expect(deposit).toContain('await attachPlan(String(data), answers?.plan ?? null, session.userId)')
    expect(deposit).toContain('budget > BUDGET_MAX')
    expect(ar.err.plan_required && fr.err.plan_required).toBeTruthy()
  })

  it('الإدارة وفضاء الحريف يعرضان ما قاله: المدينة، الطوابق، قدّاش عنده، البلان، المعماري', () => {
    const admin = read('app/[locale]/admin/demandes/[id]/page.tsx')
    for (const piece of ['request.budget_amount', 'request.has_plan', 'request.city', 'architect:suppliers!housing_requests_architect_id_fkey']) expect(admin, piece).toContain(piece)
    const mine = read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')
    expect(mine).toContain('budget_amount, city, floors, has_plan')
  })
})
