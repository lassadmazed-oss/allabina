/**
 * مراحل الـCRM وبطاقة الشريك (خطّة الشركاء قبل الحملة للعموم، 25/11/2026): «حساب مخلوق ما يتحسبش شريك مفعّل»،
 * «الـERP ينبّه للتكرار قبل خلق بطاقة ثانية»، و«من الجمعة الأولى، التقرير اللي يهمّك هو: قدّاش اتصلنا، قدّاش
 * فعّلنا، وين وقفوا الباقي».
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ENDINGS,
  PIPELINE,
  PROSPECT_STATUSES,
  activationOf,
  findDuplicates,
  isActivated,
  isOverdue,
  normalizeCompany,
  stageAfterContact,
  stageProblem,
  weekStart,
  type ActivationInput,
  type DuplicateCandidate,
} from '@/lib/prospects'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270108120000_crm_partenaires.sql')
const ACTIONS = read('lib/actions/prospects.ts')
/** V4 (agent 4): the CRM list is now the Partners board; the week's numbers are in the Friday report */
const LIST = read('components/admin/areas/partners/PartnersBoard.tsx')
const REPORT = read('app/[locale]/admin/prospection/rapport/page.tsx')
/** V4 (agent 4): the CRM card and the account are one partner file now (both addresses render PartnerFile) */
const CARD = [read('app/[locale]/admin/prospection/[ref]/page.tsx'), read('components/admin/areas/partners/PartnerFile.tsx'), read('components/admin/areas/partners/FileSection.tsx')].join('\n')

const supplier: ActivationInput = {
  trade: 'materiaux',
  status: 'active',
  email_confirmed_at: '2026-11-25T08:00:00Z',
  coordinates_verified_at: '2026-11-25T09:00:00Z',
  presentation: 'Dépôt de matériaux à Sfax.',
  governorate_code: '61',
  phone: '74000000',
  published_products: 3,
  specialties: [],
  zones: [],
  mission_types: [],
  availability: null,
}

describe('المسار', () => {
  it('ثمانية مراحل وزوز نهايات، بالترتيب، بأسماء عربي وفرنسي', () => {
    expect([...PIPELINE]).toEqual(['new', 'qualified', 'contacted', 'meeting', 'agreed', 'invited', 'review', 'active'])
    expect([...ENDINGS]).toEqual(['postponed', 'refused'])
    for (const s of PROSPECT_STATUSES) {
      expect(ar.prospects.statuses[s], s).toBeTruthy()
      expect(fr.prospects.statuses[s], s).toBeTruthy()
    }
    expect(ar.prospects.statuses.review).toBe('بيانات قيد المراجعة')
    expect(ar.prospects.statuses.agreed).toBe('موافقة مبدئية')
  })

  it('جاوب وهو في «جديد» ولّا «مؤهّل» ← «تمّ الاتصال»؛ ما جاوبش ولّا أبعد في المسار: ما تتبدّلش', () => {
    expect(stageAfterContact('new', 'reached')).toBe('contacted')
    expect(stageAfterContact('qualified', 'reached')).toBe('contacted')
    expect(stageAfterContact('new', 'no_answer')).toBeNull()
    expect(stageAfterContact('meeting', 'reached')).toBeNull()
  })

  it('المؤجّل بتاريخ بعد اليوم، المرفوض بسبب، المفعّل بحساب يعدّي الشروط', () => {
    const ok = { postponed_until: null, refusal_reason: null, supplier_id: null, activated: false }
    const today = '2026-11-25'
    expect(stageProblem('postponed', ok, today)).toBe('postponed_date')
    expect(stageProblem('postponed', { ...ok, postponed_until: '2026-11-25' }, today)).toBe('postponed_date')
    expect(stageProblem('postponed', { ...ok, postponed_until: '2026-12-15' }, today)).toBeNull()
    expect(stageProblem('refused', ok, today)).toBe('refusal_reason')
    expect(stageProblem('refused', { ...ok, refusal_reason: 'ما يحبّش منصّات' }, today)).toBeNull()
    expect(stageProblem('active', ok, today)).toBe('no_partner')
    expect(stageProblem('active', { ...ok, supplier_id: 'x' }, today)).toBe('not_activated')
    expect(stageProblem('active', { ...ok, supplier_id: 'x', activated: true }, today)).toBeNull()
    expect(stageProblem('meeting', ok, today)).toBeNull()
  })

  it('خطوة فاتت: تاريخها قبل اليوم وما زالت الجهة في الطريق', () => {
    expect(isOverdue({ status: 'contacted', next_step_on: '2026-11-24' }, '2026-11-25')).toBe(true)
    expect(isOverdue({ status: 'contacted', next_step_on: '2026-11-25' }, '2026-11-25')).toBe(false)
    expect(isOverdue({ status: 'active', next_step_on: '2026-11-01' }, '2026-11-25')).toBe(false)
    expect(isOverdue({ status: 'refused', next_step_on: '2026-11-01' }, '2026-11-25')).toBe(false)
    expect(isOverdue({ status: 'new', next_step_on: null }, '2026-11-25')).toBe(false)
  })

  it('الأسبوع يبدا الاثنين', () => {
    expect(weekStart('2026-11-25')).toBe('2026-11-23')
    expect(weekStart('2026-11-23')).toBe('2026-11-23')
    expect(weekStart('2026-11-29')).toBe('2026-11-23')
    expect(weekStart('2026-11-30')).toBe('2026-11-30')
  })
})

describe('«حساب مخلوق ما يتحسبش شريك مفعّل»', () => {
  it('المزوّد: بياناتو مثبّتة، دخل لفضائو، بطاقة الشركة، و3 منتجات منشورة', () => {
    expect(activationOf(supplier).map((i) => i.key)).toEqual(['verified', 'space', 'card', 'products'])
    expect(isActivated(activationOf(supplier))).toBe(true)
    for (const broken of [
      { coordinates_verified_at: null },
      { status: 'pending' },
      { email_confirmed_at: null },
      { presentation: '  ' },
      { governorate_code: null },
      { phone: null },
      { published_products: 2 },
    ]) {
      expect(isActivated(activationOf({ ...supplier, ...broken })), JSON.stringify(broken)).toBe(false)
    }
  })

  it('المعماري: ملفّو مثبّت، دخل لفضائو، اختصاصاتو، مناطق تدخّلو، والمهام وتوفّرو — بلا منتجات', () => {
    const archi = { ...supplier, trade: 'architecte', published_products: 0, presentation: null, specialties: ['villa'], zones: ['61'], mission_types: ['etude'], availability: 'available' }
    expect(activationOf(archi).map((i) => i.key)).toEqual(['verified', 'space', 'specialties', 'zones', 'missions'])
    expect(isActivated(activationOf(archi))).toBe(true)
    expect(isActivated(activationOf({ ...archi, zones: [] }))).toBe(false)
    expect(isActivated(activationOf({ ...archi, availability: null }))).toBe(false)
    expect(isActivated(activationOf({ ...archi, specialties: [] }))).toBe(false)
    // المعماري الداخلي ما عندوش قائمة اختصاصات في فضاءه
    expect(activationOf({ ...archi, trade: 'architecteinterieur', specialties: [] }).map((i) => i.key)).toEqual(['verified', 'space', 'zones', 'missions'])
  })

  it('البنك: بلا منتجات', () => {
    expect(activationOf({ ...supplier, trade: 'banque', published_products: 0 }).map((i) => i.key)).toEqual(['verified', 'space', 'card'])
  })

  it('«مفعّل» ما يتحطّش باليد: الخادم يفحص الحساب المربوط قبل ما يقبل', () => {
    const stage = ACTIONS.slice(ACTIONS.indexOf('export async function setProspectStageAction('), ACTIONS.indexOf('export async function addProspectContactAction('))
    expect(stage).toContain("const partner = stage === 'active' && supplierId ? await getLinkedPartner(supplierId) : null")
    expect(stage).toContain('activated: !!partner && isActivated(activationOf(partner))')
    expect(SQL).toContain("add constraint partner_prospects_active_partner check (status <> 'active' or supplier_id is not null)")
  })
})

describe('التكرار', () => {
  const rows: DuplicateCandidate[] = [
    { id: '1', ref: 'PRS-0001', name: 'Astral Tunisie · (AkzoNobel)', phone: null, email: null, kind: 'prospect' },
    { id: '2', ref: 'FRN-0004', name: 'Dépôt El Amen', phone: '74123456', email: 'contact@elamen.tn', kind: 'partner' },
    { id: '3', ref: 'PRS-0002', name: 'SOTUMAG', phone: null, email: null, kind: 'prospect' },
  ]

  it('الاسم بلا الشكل القانوني ولا الحروف المشكولة ولا الرموز', () => {
    expect(normalizeCompany('STE ASTRAL TUNISIE SARL')).toBe('astral')
    expect(normalizeCompany('Dépôt  El-Amen')).toBe('depotelamen')
    expect(normalizeCompany('شركة الأمان')).toBe(normalizeCompany('الأمان'))
  })

  it('نفس الاسم (ولّا واحد فيه الآخر)، نفس التليفون، ولّا نفس الإيميل', () => {
    expect(findDuplicates({ name: 'Ste Astral SARL', phone: null, email: null }, rows).map((r) => r.ref)).toEqual(['PRS-0001'])
    expect(findDuplicates({ name: 'Autre nom', phone: '74123456', email: null }, rows).map((r) => r.ref)).toEqual(['FRN-0004'])
    expect(findDuplicates({ name: 'Autre nom', phone: null, email: 'CONTACT@elamen.tn' }, rows).map((r) => r.ref)).toEqual(['FRN-0004'])
    expect(findDuplicates({ name: 'Briqueterie du Sud', phone: '29000000', email: null }, rows)).toEqual([])
    // اسم قصير ما يتقارنش بالاحتواء (SA، BTP…)
    expect(findDuplicates({ name: 'BTP', phone: null, email: null }, rows)).toEqual([])
    // البطاقة نفسها ما تتحسبش
    expect(findDuplicates({ name: 'SOTUMAG', phone: null, email: null }, rows, '3')).toEqual([])
  })

  it('الإضافة تستنّى «موش هي: زيد البطاقة» قبل ما تزيد بطاقة ثانية', () => {
    const add = ACTIONS.slice(ACTIONS.indexOf('export async function addProspectAction('), ACTIONS.indexOf('export async function saveProspectCardAction('))
    expect(add).toContain("if (str(form, 'confirm_duplicate') !== '1') {")
    expect(add).toContain('const duplicates = findDuplicates({ name, phone, email }, await getDuplicateCandidates())')
    expect(read('components/AddProspectForm.tsx')).toContain('name="confirm_duplicate" value="1"')
  })
})

describe('القاعدة والصفحات', () => {
  it('الترحيل: نسخة من الحالات قبل، «مهتمّ» ← موافقة مبدئية، «سجّل» ← قيد المراجعة، ولا شيء يُمحى', () => {
    expect(SQL.indexOf('create table sauvegarde_prospects_statuts as select id, status from partner_prospects;')).toBeLessThan(SQL.indexOf('update partner_prospects'))
    expect(SQL).toContain("update partner_prospects set status = 'agreed' where status = 'interested';")
    expect(SQL).toContain("update partner_prospects set status = 'review' where status = 'signed';")
    expect(SQL).toContain('alter table sauvegarde_prospects_statuts enable row level security;')
    expect(SQL).toContain('alter table partner_prospect_contacts enable row level security;')
    expect(SQL).not.toMatch(/\bdelete from\b|\bdrop table\b|\bdrop column\b/i)
  })

  it('بطاقة الشريك: المرحلة، سجلّ الاتصال، التفعيل، والبطاقة — للقراءة بـ suppliers.read، والكتابة بـ suppliers.followup', () => {
    expect(CARD).toContain("await Promise.all([requireStaff(locale, 'suppliers.read'), searchParams])")
    expect(CARD).toContain("session.permissions.has('suppliers.followup')")
    for (const id of ['id="stage"', 'id="contacts"', 'id="activation"', 'id="card"']) expect(CARD, id).toContain(id)
    expect(read('scripts/check-access.mjs')).toContain("'/ar/admin/prospection/PRS-0001'")
  })

  it('اللوحة: المسار (الخطوات بعددها)، جهاتي، الخطوة اللي فاتت، وبلا اتصال؛ أرقام الأسبوع في تقرير الجمعة', () => {
    expect(LIST).toContain('count: view.tabs[x]')
    expect(LIST).toContain("label: w.mine, on: !!mine")
    expect(LIST).toContain("label={w.todo.late}")
    expect(LIST).toContain("label={w.todo.stale}")
    expect(REPORT).toContain("tile('rc-contacts'")
    expect(REPORT).toContain('id="report-activated"')
  })

  it('فضاء المعماري: مناطق التدخّل، المهام، والتوفّر — يتحفظو للمعماري وللداخلي وحدهم', () => {
    // من 07/12/2026 (P2): في الخطوة 2 «أوقات العمل والموقع»، وتتحفظ بـsavePageStepAction
    const vitrine = read('app/[locale]/fournisseur/(portal)/vitrine/lieu/page.tsx')
    expect(vitrine).toContain("const takesMissions = trade === 'architecte' || trade === 'architecteinterieur'")
    for (const n of ['name="zones"', 'name="mission_types"', 'name="availability"']) expect(vitrine, n).toContain(n)
    const save = read('lib/actions/partners.ts')
    expect(save).toContain("if (trade === 'architecte' || trade === 'architecteinterieur') {")
    expect(save).toContain('mission_types: MISSION_TYPES.filter(')
    const step = read('lib/actions/esp-partenaire.ts')
    expect(step).toContain("if (form.has('missions') && (trade === 'architecte' || trade === 'architecteinterieur')) {")
    expect(step).toContain('payload.mission_types = MISSION_TYPES.filter(')
    expect(SQL).toContain("add column mission_types text[] not null default '{}' check (mission_types <@ array['etude', 'coordination', 'suivi']::text[])")
  })
})
