import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parentOf } from '@/lib/back'
import { CARD_DOCUMENT_KINDS, DOCUMENT_KINDS, isDocumentKind } from '@/lib/budget'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { CONTRACT_MODES, INSTALLMENT_UNITS, PROJECT_CARD_DOCUMENTS, contractAmounts, defaultProjectName, fitsContract, installmentAmount, installmentsSummary } from '@/lib/project-card'

/**
 * بطاقة المشروع — صاحب المشروع، 24/11/2026 (كلام منطوق):
 *   «عندنا مشاريع ناخذوهم إحنا بحكم تجربتنا … ماذا بينا حاجة في الأدمين ندخلو مشروع نحنا بالديتاي، نعملو
 *   السويفي ونعطيو لي تاش للناس اللي مش تخدم … والكونتابل يبدا عندو لي ديتاي وش دخل وش خرج.»
 *   ثمّ، بعد التصوّر: «باهي ابدا بالأولى: بطاقة المشروع».
 *
 * القطعة الأولى: المشروع يُكتب بحريفه وعقده وأقساطه. ما قُبض وما صُرف والكيسة والبنك في القطع التالية.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261229093000_fiche_projet.sql')
const ACTIONS = read('lib/actions/projects.ts')
const FORM = read('components/ProjectForm.tsx')
const CARD = read('components/ProjectCard.tsx')
const PAGE = read('app/[locale]/admin/projets/[id]/page.tsx')
const EDIT = read('app/[locale]/admin/projets/[id]/modifier/page.tsx')
const LIST = read('app/[locale]/admin/projets/page.tsx') + read('components/admin/projects/FileCards.tsx')

describe('العقد: رقمٌ واحد يُكتب، وثلاثة تُقرأ', () => {
  it('مكتوب دون أداء: الأداء يُزاد عليه', () => {
    expect(contractAmounts({ amount: 100000, mode: 'HT', vatRate: 19 })).toEqual({ ht: 100000, vat: 19000, ttc: 119000 })
    expect(contractAmounts({ amount: 85000.5, mode: 'HT', vatRate: 0 })).toEqual({ ht: 85000.5, vat: 0, ttc: 85000.5 })
  })

  it('مكتوب بالأداء: ما دون الأداء يُحسب منه، ومجموع الرقمين هو المكتوب دائماً', () => {
    expect(contractAmounts({ amount: 119000, mode: 'TTC', vatRate: 19 })).toEqual({ ht: 100000, vat: 19000, ttc: 119000 })
    const odd = contractAmounts({ amount: 100000, mode: 'TTC', vatRate: 19 })!
    expect(odd.ht).toBe(84033.613)
    expect(odd.ttc).toBe(100000)
    expect(Math.round((odd.ht + odd.vat) * 1000)).toBe(100000000)
  })

  it('بلا مبلغ: لا عقد (null)، لا عقد بصفر', () => {
    for (const amount of [null, undefined, 0, -5, Number.NaN]) expect(contractAmounts({ amount, mode: 'HT', vatRate: 19 })).toBeNull()
  })

  it('الصيغتان فقط', () => {
    expect([...CONTRACT_MODES]).toEqual(['HT', 'TTC'])
  })
})

describe('الأقساط: بالأداء، ولا تفوت مبلغ العقد', () => {
  it('القسط مبلغاً أو نسبةً من العقد بالأداء، مقرَّبة للملّيم', () => {
    expect(installmentAmount(35700, 'amount', 119000)).toBe(35700)
    expect(installmentAmount(30, 'percent', 119000)).toBe(35700)
    expect(installmentAmount(33.33, 'percent', 119000)).toBe(39662.7)
    expect(installmentAmount(100, 'percent', 84033.613)).toBe(84033.613)
    // مبلغٌ بلا عقد مكتوب يبقى مبلغاً؛ نسبةٌ بلا عقد لا معنى لها
    expect(installmentAmount(500, 'amount', null)).toBe(500)
    expect(installmentAmount(30, 'percent', null)).toBeNull()
  })

  it('قيمة غير صالحة ← null، لا تخمين', () => {
    for (const value of [null, 0, -1, Number.NaN]) expect(installmentAmount(value, 'amount', 119000)).toBeNull()
    expect(installmentAmount(101, 'percent', 119000)).toBeNull()
    expect([...INSTALLMENT_UNITS]).toEqual(['amount', 'percent'])
  })

  it('المجموع مقابل العقد: بقي، اكتمل، أو فات', () => {
    expect(installmentsSummary(119000, [35700, 47600])).toEqual({ total: 83300, rest: 35700, over: 0, complete: false })
    expect(installmentsSummary(119000, [35700, 47600, 35700])).toEqual({ total: 119000, rest: 0, over: 0, complete: true })
    // نُقص مبلغ العقد بعد كتابة الأقساط: الفرق يُقال، لا يُخفى
    expect(installmentsSummary(100000, [35700, 47600, 35700])).toEqual({ total: 119000, rest: 0, over: 19000, complete: false })
    expect(installmentsSummary(null, [500])).toEqual({ total: 500, rest: 0, over: 0, complete: false })
    expect(installmentsSummary(119000, [])).toEqual({ total: 0, rest: 119000, over: 0, complete: false })
  })

  it('قسطٌ جديد يدخل حتّى آخر ملّيم من العقد، ولا يتجاوزه', () => {
    expect(fitsContract(119000, [35700, 47600], 35700)).toBe(true)
    expect(fitsContract(119000, [35700, 47600], 35700.001)).toBe(false)
    // ثلاثة أثلاث: 0,1 + 0,2 لا تصير 0,30000000000000004
    expect(fitsContract(0.3, [0.1, 0.2], 0.001)).toBe(false)
    expect(fitsContract(0.3, [0.1], 0.2)).toBe(true)
  })

  it('في العملية: العقد قبل الأقساط، والتجاوز مرفوض، ولمن يدير المشاريع أو الميزانية', () => {
    const add = ACTIONS.slice(ACTIONS.indexOf('export async function addInstallmentAction'), ACTIONS.indexOf('export async function removeInstallmentAction'))
    expect(add).toContain("if (!actor.permissions.has('projects.contract') && !actor.permissions.has('budgets.instalments')) redirect(`/${locale}/interdit`)")
    expect(add).toContain("if (!contract) redirect(back('err', 'contract_first'))")
    expect(add).toContain("if (!fitsContract(contract.ttc, existing.map((r) => Number(r.amount)), amount)) redirect(back('err', 'installment_over'))")
    expect(add).toContain("if (!project || project.status === 'archived')")
    const remove = ACTIONS.slice(ACTIONS.indexOf('export async function removeInstallmentAction'), ACTIONS.indexOf('// ───────────────────────────────────────────────── اللوطات'))
    expect(remove).toContain("if (!actor.permissions.has('projects.contract') && !actor.permissions.has('budgets.instalments')) redirect(`/${locale}/interdit`)")
    // القسط المنزوع يبقى في سجلّ التدقيق
    expect(remove).toContain("await audit(actor, 'project.installment_remove', 'project', projectId, { before })")
  })
})

describe('اسم المشروع: إن تُرك فارغاً، الحريف ونوع الأشغال', () => {
  it('«اسم الحريف — نوع الأشغال»', () => {
    expect(defaultProjectName('  محمّد بن علي ', 'سور')).toBe('محمّد بن علي — سور')
    expect(defaultProjectName('', 'سور')).toBe('سور')
    expect(defaultProjectName('x'.repeat(200), 'سور')).toHaveLength(160)
    expect(ACTIONS).toContain("const name = (str(form, 'name') || defaultProjectName(clientName, nameOf(locale, type as { name_ar: string; name_fr: string }))).slice(0, 160)")
  })
})

describe('القاعدة: الحريف والعقد على المشروع، والأقساط في جدولها', () => {
  it('نوعا الأشغال الجديدان بكلمتَي «ابدأ مشروعك»', () => {
    expect(SQL).toContain("('cloture', 'سور', 'Clôture', 9)")
    expect(SQL).toContain("('amenagement', 'تهيئة محلّ', 'Aménagement de local', 10)")
    expect(ar.works.kinds.cloture).toBe('سور')
    expect(ar.works.kinds.amenagement).toBe('تهيئة محلّ')
  })

  it('تفاصيل البناء اختيارية: سورٌ بلا مساحة ولا طوابق ولا مستوى تشطيب', () => {
    for (const column of ['built_area_m2', 'floors', 'dwellings', 'finishing_level_code']) expect(SQL).toContain(`alter column ${column} drop not null`)
    // والمصادقة على ديفيه تحفظ لقطة مشروعه: ربط مستوى التشطيب اختياري
    expect(SQL).toContain('left join finishing_levels l on l.code = p.finishing_level_code')
    expect(SQL).not.toMatch(/\n\s+join finishing_levels l on/)
  })

  it('الحريف والعقد: هاتف بثمانية أرقام، مبلغ موجب، صيغة ونسبة', () => {
    expect(SQL).toContain("client_phone ~ '^[2-9][0-9]{7}$'")
    expect(SQL).toContain('contract_amount numeric(16, 3) check (contract_amount is null or contract_amount > 0)')
    expect(SQL).toContain("contract_tax_mode text not null default 'HT' check (contract_tax_mode in ('HT', 'TTC'))")
    expect(SQL).toContain('contract_vat_rate numeric(5, 2) not null default 19 check (contract_vat_rate between 0 and 100)')
  })

  it('الأقساط: مبلغ موجب، مغلقة على العموم (RLS)، والمشروع لا يُمحى من تحتها', () => {
    expect(SQL).toContain('create table if not exists project_installments (')
    expect(SQL).toContain('project_id uuid not null references projects (id) on delete restrict')
    expect(SQL).toContain('amount numeric(16, 3) not null check (amount > 0)')
    expect(SQL).toContain('alter table project_installments enable row level security;')
    expect(SQL).toContain('revoke all on all tables in schema public from anon, authenticated;')
  })

  it('وثيقتان جديدتان للبطاقة، وقائمة وثائق الشراءات لم تتبدّل', () => {
    expect(SQL).toContain("'justificatif_paiement', 'contrat', 'devis_client', 'autre'")
    expect([...CARD_DOCUMENT_KINDS]).toEqual(['contrat', 'devis_client'])
    expect([...PROJECT_CARD_DOCUMENTS]).toEqual(['contrat', 'devis_client', 'autre'])
    expect(DOCUMENT_KINDS).not.toContain('contrat')
    for (const kind of PROJECT_CARD_DOCUMENTS) expect(isDocumentKind(kind), kind).toBe(true)
    for (const dict of [ar, fr]) for (const kind of CARD_DOCUMENT_KINDS) expect((dict.purchases.documentKinds as Record<string, string>)[kind], kind).toBeTruthy()
  })
})

describe('النموذج: الأشغال، الحريف، العقد، الرزنامة — وتفاصيل البناء مطويّة', () => {
  it('الأقسام بترتيب السؤال', () => {
    const order = ['{p.cardWork}', 'name="project_type_code"', 'name="governorate_code"', '{p.cardClient}', 'name="client_name"', 'name="client_phone"', '{p.cardContract}', 'name="contract_amount"', 'name="contract_tax_mode"', 'name="contract_vat_rate"', '{p.cardCalendar}', 'name="technical_lead_id"', '<details id="prj-building"', 'name="built_area_m2"', 'name="finishing_level_code"']
    const at = order.map((piece) => FORM.indexOf(piece))
    for (const [i, piece] of order.entries()) expect(at[i], piece).toBeGreaterThan(-1)
    expect([...at].sort((x, y) => x - y)).toEqual(at)
  })

  it('مشروع جديد يُكتب بحريفه؛ تفاصيل البناء غير إجبارية', () => {
    expect(FORM).toContain('name="client_name" required={!values.id}')
    // the contract and the calendar are folds too now (admin compact, 09/12/2026): the building's own closing tag
    const building = FORM.slice(FORM.indexOf('<details id="prj-building"'), FORM.indexOf('</details>', FORM.indexOf('<details id="prj-building"')))
    expect(building).toContain('name="built_area_m2"')
    expect(building).not.toContain('required')
    expect(ACTIONS).toContain("if ((!id && !clientName) || (clientName && (clientName.length < 2 || clientName.length > 120))) redirect(withFlash(page, 'err', 'client_required'))")
    expect(ACTIONS).toContain("if (phoneRaw && !clientPhone) redirect(withFlash(page, 'err', 'phone_invalid'))")
    // خانة فارغة تبقى فارغة: لا صفر ولا «طابق واحد» مفترَض
    expect(ACTIONS).toContain('const floors = floorsRaw ? Number.parseInt(floorsRaw, 10) : null')
    expect(ACTIONS).toContain('finishing_level_code: level || null,')
  })
})

describe('الصفحة: البطاقة للقراءة، والتعديل في شاشته', () => {
  it('«عدّل البطاقة» في الورقة (V4)، لمن يدير المشاريع؛ بعد الحفظ لا يُرجَع إلى النموذج', () => {
    // V4 (agent 3): the edit opens in the file's sheet (`?modifier=1`), its form data read only then; the old address
    // checks the permission and opens the sheet (with the save action's `?err=`)
    expect(EDIT).toContain("await requireStaff(locale, 'projects.file')")
    expect(EDIT).toContain("const q = new URLSearchParams({ modifier: '1' })")
    expect(PAGE).toContain("const editing = canManage && sp.modifier === '1'")
    expect(PAGE).toContain('editing ? getProjectFormData() : Promise.resolve(null)')
    expect(PAGE).toContain('<Link id="project-edit" href={editHref}')
    expect(ACTIONS).toContain('const page = id ? `${base}/${id}/modifier` : `${base}/nouveau`')
    expect(ACTIONS).toContain("redirect(withFlash(`${base}/${id}`, 'ok', 'saved'))")
    expect(parentOf('/ar/admin/projets/abc/modifier')).toBe('/ar/admin/projets/abc')
    expect(read('lib/back.ts')).toContain("const FORM_ENDINGS = ['nouveau', 'nouvelle', 'complement', 'modifier']")
  })

  it('مبلغ العقد وأقساطه لمن يرى مبالغ الديفيات وحده (العون التجاري يرى المشروع بلا مبالغ)', () => {
    expect(PAGE).toMatch(/const contract = canSeeEstimates\s*\?\s*contractAmounts\(/)
    expect(PAGE).toContain('canSeeEstimates ? getInstallments(id) : Promise.resolve([])')
    expect(PAGE).toMatch(/\{canSeeEstimates && \(\s*<>\s*<ContractCard/)
    // هاتف الحريف، وحريف المطلب: لمن يحقّ له الاطّلاع على الحرفاء. المهندس ومسؤول المشتريات يريان الاسم وحده.
    expect(PAGE).toContain("const seesClients = has('citizens.read')")
    expect(PAGE).toContain('client_phone: project.client_phone as string | null }, seesClients)')
    const queries = read('lib/project-queries.ts')
    expect(queries).toContain('phone: seesClients ? project.client_phone : null')
    expect(queries).toContain('if (!seesClients) return null')
  })

  it('كلّ مبلغ تحته حروفه («بلسان القلم»)', () => {
    expect(CARD.split('<AmountWords amount=').length - 1).toBe(5)
    // + الميزانية اللي جات من المطلب (26/11/2026)
    for (const amount of ['amount={value}', 'amount={r.amount}', 'amount={summary.total}', 'amount={summary.rest}', 'amount={project.budget_amount}']) expect(CARD, amount).toContain(`<AmountWords ${amount} locale={locale} />`)
  })

  it('ما لم يُكتب لا يُعرض ولا يُخترع: لا «طوابق: 1» لسور، لا في البطاقة ولا في الديفي ولا في قصّة النجاح', () => {
    expect(CARD).toContain('{project.floors !== null && <Fact label={p.floors}>')
    expect(read('components/EstimateDocument.tsx')).toContain('if (floors !== null) info.push([t.projects.floors, formatNumber(floors)])')
    expect(read('lib/site-queries.ts')).toContain('floors: r.projects?.floors == null ? null : Number(r.projects.floors),')
    expect(read('components/StoryCard.tsx')).toContain('{area !== null && area > 0 && (')
    // V4 F6 (07/12): the list cards show no numbers at all (the area is on the file)
    expect(LIST).not.toContain('built_area_m2')
  })

  it('القائمة: الحريف تحت اسم المشروع، ويُبحث باسمه', () => {
    expect(read('components/admin/projects/queries.ts')).toContain('client_name.ilike.%${q}%')
    expect(LIST).toContain('p.client_name && !p.name.includes(p.client_name) ? p.client_name : null')
  })
})

describe('النصوص: نفس المفاتيح باللغتين، وستّ أفكار لبيان القسط', () => {
  it('الفرنسية كاملة', () => {
    const keys = ['card', 'editCard', 'cardSave', 'cardWork', 'cardClient', 'cardContract', 'cardCalendar', 'cardBuilding', 'clientName', 'clientPhone', 'contractAmount', 'contractSignedOn', 'contractRef', 'noContract', 'installments', 'installmentsHint', 'addInstallment', 'installmentsTotal', 'installmentsRest', 'installmentsOver', 'installmentsNeedContract'] as const
    for (const key of keys) {
      expect(ar.projects[key].length, key).toBeGreaterThan(1)
      expect(fr.projects[key].length, key).toBeGreaterThan(1)
    }
    expect(ar.projects.installmentIdeas).toHaveLength(6)
    expect(fr.projects.installmentIdeas).toHaveLength(6)
    for (const code of ['client_required', 'contract_amount', 'installment_label', 'installment_amount', 'installment_over', 'contract_first'] as const) expect(ar.err[code] && fr.err[code], code).toBeTruthy()
    for (const code of ['installment_added', 'installment_removed', 'project_created'] as const) expect(ar.msg[code] && fr.msg[code], code).toBeTruthy()
  })

  it('لا رقم مخترَع في النصوص: لا نسبة قسط ولا مبلغ', () => {
    for (const dict of [ar, fr]) expect(JSON.stringify([dict.projects.installmentIdeas, dict.projects.installmentsHint, dict.projects.installmentLabelHint])).not.toMatch(/\d/)
  })
})
