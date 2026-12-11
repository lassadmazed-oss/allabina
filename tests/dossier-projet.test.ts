import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { withFlash } from '@/lib/form'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { FILE_STAGES, FILE_TABS, NEXT_ACTIONS, TAB_OF, currentVersion, fileStep, isFileTab, nextHrefOf, projectsOfClient, tabOf, withContractPriced, type FileFacts } from '@/lib/project-file'

/**
 * ملفّ المشروع الواحد (26/11/2026) — مراجعة الكرّاس: «في القائمة، اعمل مدخل «المشاريع». داخل الملف:
 * المطلب · الدراسة والكميات · الديفي والموافقات · العقد والدفعات · الحظيرة والتسليم. فوق الصفحة: المرحلة،
 * المسؤول، المطلوب الجاي وتاريخه. نفس الحريف ينجم يكون عنده أكثر من مشروع.» · «تفتح رقم مشروع واحد وتلقى
 * الديفي والعقد والتقرير من نفس الصفحة.» ثمّ كلمته: «باهي كمّل ملفّ المشروع الواحد في الإدارة».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const PAGE = read('app/[locale]/admin/projets/[id]/page.tsx')
const LIST = read('app/[locale]/admin/projets/page.tsx') + read('components/admin/projects/FileCards.tsx')
const CLIENT = read('app/[locale]/admin/citoyens/[id]/page.tsx')
const LAYOUT = (read('app/[locale]/admin/layout.tsx') + read('lib/admin-nav.ts'))
const HEAD = read('components/ProjectFile.tsx')
// V4 (agent 3): the file's head, stage strip and card, drawn with the admin kit
const PARTS = read('components/admin/projects/FileParts.tsx')
const BAND = PARTS.slice(PARTS.indexOf('export function FileStages'), PARTS.indexOf('export type FileFactsData'))
const QUERIES = read('lib/project-file-queries.ts')
// الخانات و«افتح» متاع الخطوة الجاية: نفس الحساب في الملفّ وفي «اليوم» (V3، 02/12/2026)
const FILE = read('lib/project-file.ts')

const facts = (over: Partial<FileFacts> = {}): FileFacts => ({
  status: 'study',
  createdAt: '2026-11-20T09:00:00Z',
  contractSignedOn: null,
  contractPriced: true,
  installments: 0,
  requests: [],
  metres: [],
  versions: [],
  unconfirmed: 0,
  offers: [],
  reports: [],
  receivedOn: null,
  ...over,
})

const version = (over: Partial<FileFacts['versions'][number]> = {}) => ({ id: 'v1', status: 'draft', created_at: '2026-11-22T09:00:00Z', submitted_at: null, decided_at: null, ...over })
const offer = (over: Partial<FileFacts['offers'][number]> = {}) => ({ version_id: 'v1', status: 'sent', sent_at: '2026-11-24T10:00:00Z', responded_at: null, ...over })

describe('المرحلة والمطلوب الجاي (fileStep)', () => {
  it('مطلب برك: اعمل الميتري، من تاريخ المطلب', () => {
    const s = fileStep(facts({ requests: [{ created_at: '2026-11-18T08:00:00Z' }] }))
    expect(s).toMatchObject({ stage: 'demande', tab: 'resume', next: 'metre_start', who: 'lead', since: '2026-11-18T08:00:00Z' })
  })

  it('مشروع بلا مطلب: التاريخ تاريخ المشروع', () => {
    expect(fileStep(facts()).since).toBe('2026-11-20T09:00:00Z')
  })

  it('ميتري مفتوح ← كمّلو؛ ميتري مصادق ← اعمل الديفي، بالميتري الصحيح', () => {
    const open = fileStep(facts({ metres: [{ id: 'm1', status: 'draft', created_at: '2026-11-21T08:00:00Z', validated_at: null }] }))
    expect(open).toMatchObject({ stage: 'etude', tab: 'etude', next: 'metre_finish', metreId: 'm1', since: '2026-11-21T08:00:00Z' })
    const done = fileStep(
      facts({
        metres: [
          { id: 'm1', status: 'draft', created_at: '2026-11-21T08:00:00Z', validated_at: null },
          { id: 'm2', status: 'validated', created_at: '2026-11-21T09:00:00Z', validated_at: '2026-11-22T07:00:00Z' },
        ],
      })
    )
    expect(done).toMatchObject({ stage: 'etude', next: 'devis_make', metreId: 'm2', since: '2026-11-22T07:00:00Z' })
  })

  it('الديفي: الأسوام الناقصة قبل كلّ شيء، ثمّ المصادقة، ثمّ العرض', () => {
    expect(fileStep(facts({ versions: [version()], unconfirmed: 4 }))).toMatchObject({ stage: 'devis', tab: 'etude', next: 'prices_confirm', who: 'finance', count: 4, versionId: 'v1' })
    expect(fileStep(facts({ versions: [version()] }))).toMatchObject({ next: 'devis_submit', who: 'lead' })
    expect(fileStep(facts({ versions: [version({ status: 'pending_validation', submitted_at: '2026-11-23T08:00:00Z' })] }))).toMatchObject({ next: 'devis_validate', who: 'validator', since: '2026-11-23T08:00:00Z' })
    expect(fileStep(facts({ versions: [version({ status: 'validated', decided_at: '2026-11-23T12:00:00Z' })] }))).toMatchObject({ next: 'offer_send', who: 'office', since: '2026-11-23T12:00:00Z' })
    expect(fileStep(facts({ versions: [version({ status: 'validated' })], unconfirmed: 1 })).next).toBe('prices_confirm')
    expect(fileStep(facts({ versions: [version({ status: 'refused' })] })).next).toBe('devis_rework')
  })

  it('الإصدار الحالي آخر واحد موش مؤرشف', () => {
    const f = facts({ versions: [version({ id: 'old', created_at: '2026-11-21T00:00:00Z' }), version({ id: 'new', created_at: '2026-11-23T00:00:00Z' }), version({ id: 'arch', status: 'archived', created_at: '2026-11-25T00:00:00Z' })] })
    expect(currentVersion(f)?.id).toBe('new')
  })

  it('العرض عند الحريف: يستنّى جوابو من نهار البعث؛ رفض ← إصدار جديد', () => {
    const sent = fileStep(facts({ versions: [version({ status: 'validated' })], offers: [offer()] }))
    expect(sent).toMatchObject({ stage: 'offre', tab: 'etude', next: 'client_answer', who: 'client', since: '2026-11-24T10:00:00Z' })
    const declined = fileStep(facts({ versions: [version({ status: 'validated' })], offers: [offer({ status: 'declined', responded_at: '2026-11-25T10:00:00Z' })] }))
    expect(declined).toMatchObject({ stage: 'offre', next: 'offer_rework', since: '2026-11-25T10:00:00Z' })
    // إصدار جديد بعد الرفض ← رجعنا للديفي
    const reworked = fileStep(
      facts({
        versions: [version({ status: 'archived' }), version({ id: 'v2', created_at: '2026-11-26T08:00:00Z' })],
        offers: [offer({ status: 'declined', responded_at: '2026-11-25T10:00:00Z' })],
      })
    )
    expect(reworked).toMatchObject({ stage: 'devis', next: 'devis_submit', versionId: 'v2' })
    // عرض مسحوب ما يحسبش
    expect(fileStep(facts({ versions: [version({ status: 'validated' })], offers: [offer({ status: 'withdrawn' })] })).next).toBe('offer_send')
  })

  it('العرض مقبول ← العقد؛ ممضي ← الأقساط ثمّ الحظيرة', () => {
    const accepted = fileStep(facts({ versions: [version({ status: 'validated' })], offers: [offer({ status: 'accepted', responded_at: '2026-11-25T11:00:00Z' })] }))
    expect(accepted).toMatchObject({ stage: 'contrat', tab: 'finance', next: 'contract_sign', who: 'office', since: '2026-11-25T11:00:00Z' })
    expect(fileStep(facts({ contractSignedOn: '2026-11-26' }))).toMatchObject({ stage: 'contrat', next: 'installments_plan', since: '2026-11-26' })
    // ممضي بلا مبلغ: المبلغ قبل الأقساط (كانت «اكتب الأقساط» والأقساط تستنّى المبلغ — حلقة، 05/12/2026)
    expect(fileStep(facts({ contractSignedOn: '2026-11-26', contractPriced: false }))).toMatchObject({ stage: 'contrat', next: 'contract_amount', who: 'office', since: '2026-11-26' })
    expect(fileStep(facts({ contractSignedOn: '2026-11-26', contractPriced: false, installments: 2 })).next).toBe('contract_amount')
    expect(fileStep(facts({ contractSignedOn: '2026-11-26', installments: 3 }))).toMatchObject({ stage: 'contrat', next: 'site_start' })
  })

  it('الحظيرة: التقارير اللي تستنّى قبل المتابعة، وآخر تقرير كتاريخ', () => {
    const waiting = fileStep(facts({ status: 'active', reports: [{ status: 'submitted', report_date: '2026-11-25', submitted_at: '2026-11-25T17:00:00Z' }, { status: 'submitted', report_date: '2026-11-26', submitted_at: '2026-11-26T17:00:00Z' }] }))
    expect(waiting).toMatchObject({ stage: 'chantier', tab: 'chantier', next: 'report_validate', count: 2, since: '2026-11-25T17:00:00Z' })
    expect(fileStep(facts({ status: 'active', reports: [{ status: 'validated', report_date: '2026-11-24', submitted_at: null }] }))).toMatchObject({ next: 'site_follow', who: 'site', since: '2026-11-24' })
  })

  it('مسلَّم ومؤرشف: ما فمّا حتّى خطوة', () => {
    expect(fileStep(facts({ status: 'done' }))).toMatchObject({ stage: 'livre', tab: 'chantier', next: null })
    expect(fileStep(facts({ status: 'active', receivedOn: '2026-11-26' }))).toMatchObject({ stage: 'livre', since: '2026-11-26' })
    expect(fileStep(facts({ status: 'archived', contractSignedOn: '2026-11-26' }))).toMatchObject({ stage: 'archive', next: null })
  })

  it('التاريخ ديما من القاعدة: ما نخترعوش آجال', () => {
    const src = read('lib/project-file.ts')
    expect(src).not.toMatch(/new Date\(|Date\.now\(/)
  })
})

describe('الخانات الأربعة كيما الماكيتة V3', () => {
  it('بالترتيب متاع الماكيتة، وكلّ مرحلة عندها خانتها', () => {
    expect(FILE_TABS).toEqual(['resume', 'etude', 'chantier', 'finance'])
    expect(ar.projectFile.tabs).toEqual({ resume: 'نظرة عامّة', etude: 'الدراسة والديفي', chantier: 'الحضيرة', finance: 'المالية' })
    for (const s of FILE_STAGES) expect(FILE_TABS).toContain(TAB_OF[s])
    expect(isFileTab('etude')).toBe(true)
    expect(isFileTab('budget')).toBe(false)
  })

  it('الروابط القديمة (إشعارات، إيميلات) تحلّ الخانة اللي ولّى فيها محتواها', () => {
    expect(tabOf('demande')).toBe('resume')
    expect(tabOf('devis')).toBe('etude')
    expect(tabOf('contrat')).toBe('finance')
    expect(tabOf('chantier')).toBe('chantier')
    expect(tabOf('budget')).toBe(null)
    expect(tabOf(undefined)).toBe(null)
    expect(tabOf('constructor')).toBe(null)
  })

  it('زرّ الخطوة الجاية يقول شنوّة يعمل، بالزوز لغات', () => {
    for (const a of NEXT_ACTIONS) {
      expect(ar.projectFile.go[a]).toBeTruthy()
      expect(fr.projectFile.go[a]).toBeTruthy()
    }
    expect(ar.projectFile.go.prices_confirm).toBe('كمّل الأسوام')
    expect(ar.projectFile.go.contract_amount).toBe('اكتب مبلغ العقد')
    expect(HEAD).toContain('{step.next ? f.go[step.next] : f.open}')
    expect(read('lib/today-queue.ts')).toContain('cta: href ? f.go[s.next] : y.openFile,')
  })

  it('«اكتب مبلغ العقد» يحلّ «عدّل البطاقة» عند العقد؛ بلا صلاحية العقد خانة المالية', () => {
    const s = fileStep(facts({ contractSignedOn: '2026-11-26', contractPriced: false }))
    const all = (p: string) => p !== 'none'
    const tabs = ['resume', 'etude', 'chantier', 'finance'] as const
    expect(nextHrefOf(s, { locale: 'ar', projectId: 'p', tabs, has: all, siteAccess: false })).toBe('/ar/admin/projets/p/modifier#prj-contract')
    expect(nextHrefOf(s, { locale: 'ar', projectId: 'p', tabs, has: (p) => p !== 'projects.contract', siteAccess: false })).toBe('/ar/admin/projets/p?tab=finance')
    const plan = fileStep(facts({ contractSignedOn: '2026-11-26' }))
    expect(nextHrefOf(plan, { locale: 'ar', projectId: 'p', tabs, has: all, siteAccess: false })).toBe('/ar/admin/projets/p?tab=finance#echeancier')
    const start = fileStep(facts({ contractSignedOn: '2026-11-26', installments: 2 }))
    expect(nextHrefOf(start, { locale: 'ar', projectId: 'p', tabs, has: all, siteAccess: false })).toBe('/ar/admin/projets/p?tab=resume#prj-status')
    expect(withContractPriced({ contract_amount: null }).contract_priced).toBe(false)
    expect(withContractPriced({ contract_amount: '0' }).contract_priced).toBe(true)
  })

  it('كلّ مرحلة وكلّ خطوة مكتوبة بالزوز لغات', () => {
    for (const s of FILE_STAGES) {
      expect(ar.projectFile.stages[s]).toBeTruthy()
      expect(fr.projectFile.stages[s]).toBeTruthy()
    }
    for (const a of NEXT_ACTIONS) {
      expect(ar.projectFile.actions[a]).toBeTruthy()
      expect(fr.projectFile.actions[a]).toBeTruthy()
    }
  })

  it('كلّ خانة شاشة (?tab=) والخانة الحاليّة مميّزة', () => {
    expect(PAGE).toContain('items={tabs.map((x) => ({ id: `file-tab-${x}`, href: x === open ? here : `${here}?tab=${x}`, label: v.file.tabs[x], on: x === open }))}')
    expect(read('components/admin/kit/Chips.tsx')).toContain("aria-current={c.on ? 'page' : undefined}")
    expect(PAGE).toContain("{open === 'resume' && <ResumeTab />}")
    expect(PAGE).toContain("{open === 'etude' && <EtudeTab />}")
    expect(PAGE).toContain("{open === 'chantier' && <ChantierTab />}")
    expect(PAGE).toContain("{open === 'finance' && <FinanceTab />}")
  })

  it('بلا ?tab= تتحلّ «نظرة عامّة»، وخانة ممنوعة ما تتحلّش', () => {
    expect(PAGE).toContain('const wanted = tabOf(sp.tab)')
    // V4 F6.2: without ?tab= the file is one page and «كلّ التفاصيل» stays folded; a tab not allowed stays closed
    expect(PAGE).toContain('const open: FileTab | null = wanted && tabs.includes(wanted) ? wanted : null')
    expect(PAGE).toContain('const tab: FileTab = open ?? tabs[0]')
  })

  it('«نظرة عامّة»: المرحلة فوق (شريط)، البطاقة بحالتها، والمطالب مطويّة', () => {
    // V4 (agent 3): the stage is the 7-step strip under the title, on every tab
    expect(PAGE).toContain('<FileStages step={await stepRead} t={t} />')
    expect(PARTS).toContain('export function FileStages(')
    expect(PAGE).toContain('<form id="project-status" action={setProjectStatusAction}')
    expect(PAGE).toContain('<Select id="prj-status" name="to"')
    expect(PAGE).toContain('<details id="file-requests-fold"')
    // الأزرار الثلاثة اللي كانت فوق الخانات ولّات كلّ واحد في خانتو
    expect(PAGE).not.toContain('id="project-links"')
    expect(PAGE).toContain('id="file-budget"')
  })

  it('ملخّص كلّ خانة كيما V3: الدراسة، الميزانية والدفعات، والحضيرة قبل ما تبدا', () => {
    // «الدراسة والديفي»: النسخة الحاليّة + الأسوام المؤقّتة/الناقصة + «افتح الديفي» و«العروض»
    expect(PAGE).toContain('{canSeeEstimates && <StudySummary />}')
    expect(PAGE).toContain('id="file-study"')
    expect(PAGE).toContain("rpc('estimate_unconfirmed_lines', { p_version: current.id })")
    expect(PAGE).toContain('id="file-unconfirmed"')
    expect(PAGE).toContain('id="file-open-devis" href={`/${locale}/admin/devis/${line.id}`}')
    expect(PAGE).toContain('<Link href="#offres"')
    expect(PAGE).toContain('<Card id="offres"')
    // «المالية»: المحيَّنة والملتزَم به والمدفوع من نفس حساب الميزانية
    expect(PAGE).toContain("has('budgets.read') ? getBudgetRows(id) : Promise.resolve([])")
    expect(PAGE).toContain('const money = budgetTotals(budgetRows)')
    expect(PAGE).toContain('{f.moneyTitle}')
    // الرابور: قبل ما تبدا الحضيرة نقولو وقتاش يتفتح
    expect(PAGE).toContain("status === 'active' || step.stage === 'livre' ? f.noReports : f.reportsLater")
    for (const k of ['studyTitle', 'studyHint', 'unconfirmedLabel', 'openDevis', 'moneyTitle', 'reportsLater'] as const) {
      expect(ar.projectFile[k]).toBeTruthy()
      expect(fr.projectFile[k]).toBeTruthy()
    }
  })

  it('الجزء الثالث كيما V3: المرجع · الولاية · المساحة، «الوثائق والقرارات»، و«الأصلية» في الميزانية', () => {
    // تحت العنوان: المرجع · الولاية · المساحة (V4: the creation date is on the card)
    expect(PAGE).toContain('nameOf(locale, project.governorates as unknown as Named | null)')
    expect(PAGE).toContain('name={project.name as string}\n        sub={lede}\n        more={')
    expect(PARTS).toContain('{ label: p.createdAt, value:')
    // «الوثائق والقرارات» في «نظرة عامّة» (V4: three tiles), كلّ واحدة بصلاحيتها
    expect(PAGE).toContain('<FileDecisions />')
    expect(PAGE).toContain('<div id="file-decisions">')
    expect(PAGE).toContain("if (!canSeeEstimates && !siteAccess && !seesBudget) return null")
    expect(PAGE).toContain(".eq('status', 'validated').order('created_at', { ascending: false }).limit(1).maybeSingle()")
    expect(PAGE).toContain('{canSeeEstimates && (\n            <Stat\n              ai="calculator"\n              label={f.validatedVersion}')
    expect(PAGE).toContain('{siteAccess && lastReport && (\n            <Stat\n              ai="hardhat"\n              label={f.lastReport}')
    expect(PAGE).toContain('{seesBudget && (\n            <Stat\n              ai="wallet"\n              label={f.initialBudget}')
    // «المالية»: الأصلية قبل المحيَّنة
    expect(PAGE.indexOf('label={t.budget.initial}')).toBeGreaterThan(0)
    expect(PAGE.indexOf('label={t.budget.initial}')).toBeLessThan(PAGE.indexOf('label={t.budget.current}'))
    for (const k of ['decisionsTitle', 'validatedVersion', 'initialBudget'] as const) {
      expect(ar.projectFile[k]).toBeTruthy()
      expect(fr.projectFile[k]).toBeTruthy()
    }
  })

  it('الصلاحيات ما تتدمجش: كلّ خانة بصلاحيتها', () => {
    expect(PAGE).toContain('const tabs = fileTabsFor(has)')
    expect(FILE).toContain("if (tab === 'etude') return canSeeEstimates || has('citizens.read')")
    expect(FILE).toContain("if (tab === 'finance') return canSeeEstimates || canSeeDocuments || has('budgets.read')")
    // الميتريات داخل «الدراسة والديفي» بـestimates.read وحدها (العروض بـcitizens.read)
    expect(PAGE).toContain('{canSeeEstimates && (\n          <MetresCard')
    // المبالغ (العقد، الأقساط، الديفيات) بـestimates.read؛ المطالب والعروض بـcitizens.read؛ التقارير بالحضيرة
    expect(PAGE).toContain("const canSeeEstimates = has('estimates.read')")
    expect(PAGE).toContain("const seesClients = has('citizens.read')")
    // V4 speed (agent 3): the offers are read with the versions, not after them
    expect(PAGE).toContain("seesClients ? factsRead.then((pf) => getOffersByVersions(pf.versions.map((v) => v.id))) : Promise.resolve([])")
    expect(PAGE).toContain("siteAccess ? sb().from('site_reports')")
    // الرأس بلا مبالغ (V4: the stage strip and the next-step band)
    expect(BAND.length).toBeGreaterThan(500)
    expect(BAND).not.toMatch(/formatMoney|AmountWords|Money|amount/)
    expect(QUERIES).not.toMatch(/contract_amount|total|amount_ht/)
  })

  it('الرأس: المرحلة، المسؤول، المطلوب الجاي وتاريخه، وزرّ للشاشة اللي فيها الخطوة', () => {
    expect(BAND).toContain('id="file-stage"')
    expect(BAND).toContain('id="file-lead"')
    expect(BAND).toContain('id="file-next"')
    expect(BAND).toContain('id="file-next-open"')
    expect(BAND).toContain('<section id="file-head"')
    // V4 speed (agent 3): the head streams in (Suspense) once the step and the site access are read
    expect(PAGE).toContain('const [step, siteAccess] = await Promise.all([stepRead, accessRead])')
    // live A3 (07/12/2026): the gold button speaks the step's words («ولّد العرض وابعث للحريف»…) — tests/espaces-admin.test.ts
    expect(PAGE).toContain('<FileNext step={step} lead={leadName} href={nextHrefOf(step, { locale, projectId: id, tabs, has, siteAccess: !!siteAccess })} t={t} goLabels={e.file.go} />')
    // the older head component keeps the same marks
    expect(HEAD).toContain('id="file-stage"')
    expect(HEAD).toContain('id="file-next-open"')
    expect(FILE).toContain("return devis && c.has('citizens.offer') ? `${devis}/offre` : devis")
  })
})

describe('القائمة، الحريف والرجوع', () => {
  it('«المشاريع» الباب الأوّل في القائمة بعد اللوحة', () => {
    const dash = LAYOUT.indexOf('label: t.nav.dashboard')
    const projects = LAYOUT.indexOf("items.push({ href: `${base}/projets`, label: t.nav.projects, icon: 'building' })")
    expect(projects).toBeGreaterThan(dash)
    expect(projects).toBeLessThan(LAYOUT.indexOf('// ── الحرفاء'))
    expect(LAYOUT.split('`${base}/projets`').length - 1).toBe(1)
  })

  it('قائمة المشاريع: المرحلة على الصورة، والمطلوب الجاي في «توّا»', () => {
    // V4 F6 (owner's order F, 07/12): «الملفّات» = one search + 4 chips; the stage is a badge on the photo and the 7 bars;
    // the next step is a line of «توّا», not a sentence on the card. Old `?etape=` links still filter.
    // speed 09/12/2026 (tests/speed-projects-list.test.ts): the facts come with the list (FILE_EMBED)
    expect(LIST).toContain('getFileStepsOf(rows.map(withContractPriced))')
    expect(LIST).toContain("{step ? <span className={`ak-pc-stage${step.next ? ' ak-pc-stage--now' : ''}`}>{f.stages[step.stage]}</span> : null}")
    expect(LIST).toContain('(mine ? myProjects : all).filter((p) => !stage || steps.get(p.id)?.stage === stage)')
  })

  it('نفس الحريف ينجم يكون عنده أكثر من مشروع: الكلّ في صفحتو وفي ملفّ كلّ مشروع', () => {
    expect(CLIENT).toContain('id="client-projects"')
    expect(CLIENT).toContain("const seesProjects = has('projects.read')")
    expect(PAGE).toContain('id="file-other-projects"')
    const list = projectsOfClient([
      { project: { id: 'a', created_at: '2026-11-01' } },
      { project: null },
      { project: { id: 'b', created_at: '2026-11-20' } },
      { project: { id: 'a', created_at: '2026-11-01' } },
    ])
    expect(list.map((p) => p.id)).toEqual(['b', 'a'])
  })

  it('كلّ حفظ يرجع لخانتو', () => {
    expect(read('lib/actions/projects.ts')).toContain('const page = `${base}/${projectId}?tab=finance`')
    expect(read('lib/actions/projects.ts')).toContain('const page = `${base}/${projectId}?tab=chantier`')
    expect(read('lib/actions/metres.ts')).toContain('?tab=etude#metres')
    expect(read('components/MetresCard.tsx')).toContain('?tab=etude#metres')
    expect(read('lib/actions/purchases.ts')).toContain('?tab=chantier#achats')
    expect(PAGE).toContain('back={`${here}?tab=finance#documents`}')
  })

  it('الرسالة تتكتب قبل العلامة (#) باش تبان', () => {
    expect(withFlash('/ar/admin/projets/x#metres', 'ok', 'saved')).toBe('/ar/admin/projets/x?ok=saved#metres')
    expect(withFlash('/ar/admin/projets/x?tab=etude#metres', 'err', 'generic')).toBe('/ar/admin/projets/x?tab=etude&err=generic#metres')
    expect(withFlash('/ar/admin/devis', 'ok', 'a b')).toBe('/ar/admin/devis?ok=a%20b')
  })

  it('الرجوع بعد وثيقة: خانة الملفّ مقبولة، وغيرها من الـquery لا', () => {
    const src = read('lib/actions/expenses.ts')
    // + ?cancel=<id> of the expenses ledger (09/12/2026): a failed cancel reopens its sheet
    expect(src).toContain('/^[^?#]*(\\?(tab=[a-z]+|cancel=[0-9a-f-]{36}))?(#[\\w-]+)?$/.test(back)')
    const ok = (b: string) => /^[^?#]*(\?(tab=[a-z]+|cancel=[0-9a-f-]{36}))?(#[\w-]+)?$/.test(b)
    expect(ok('/ar/admin/projets/x?tab=finance#documents')).toBe(true)
    expect(ok('/ar/admin/projets/x#documents')).toBe(true)
    expect(ok('/ar/admin/depenses?cancel=4e6ad203-5180-47b3-b719-908b8dc27993')).toBe(true)
    expect(ok('/ar/admin/projets/x?next=https://evil')).toBe(false)
    expect(ok('/ar/admin/depenses?cancel=x&next=https://evil')).toBe(false)
  })
})
