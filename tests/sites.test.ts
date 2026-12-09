import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { FIELD_ROLES, ROLE_MATRIX, STAFF_ROLES, normalizeGrant } from '@/lib/rbac'
import {
  BACKFILL_DAYS,
  COST_KINDS,
  REPORT_STEPS,
  SITE_ROLES,
  WEATHERS,
  accessOf,
  byPhase,
  costTotals,
  currentPhase,
  defaultSiteRole,
  defaultVat,
  isLate,
  lineAmount,
  nextStep,
  overallProgress,
  reportDateOk,
  stepOf,
  stepsFor,
  storyReady,
  storySlug,
  tunisToday,
  videoHost,
} from '@/lib/sites'

/**
 * متابعة الحضيرة وقصّة النجاح — طلب صاحب المشروع (18/11/2026).
 *
 * ما يُحرس هنا: من يرى الحضيرة ومن يكتب مصاريفها، حساب مصروف اليوم بالملّيم، أنّ المصروف
 * لا يدخل دفتر المال إلّا بالمصادقة، وأنّ ما يخرج للعموم هو القصّة المنشورة وصورها المختارة وحدها.
 */

const perms = (...codes: string[]) => new Set(codes)

describe('من يدخل الحضيرة', () => {
  it('بلا صلاحية العمل: لا أحد — ولو كان في الفريق', () => {
    expect(accessOf(perms('projects.read'), 'chef_chantier')).toBeNull()
  })

  it('له الصلاحية وليس في الفريق: لا يرى الحضيرة', () => {
    expect(accessOf(perms('sites.work'), null)).toBeNull()
    // صفة غير معروفة في القاعدة لا تفتح الباب
    expect(accessOf(perms('sites.work'), 'directeur')).toBeNull()
  })

  it('عضو الفريق يدخل بصفته؛ من له «الحضائر كلّها» يدخلها كلّها', () => {
    const none = { all: false, team: false, tasks: false, pay: false, expenses: false, costs: false, supply: false, receive: false, transport: false, story: false, validator: false }
    expect(accessOf(perms('sites.work'), 'architecte')).toEqual({ member: true, role: 'architecte', ...none })
    expect(accessOf(perms('sites.work', 'sites.all'), null)).toEqual({ member: false, role: null, ...none, all: true })
    expect(accessOf(perms('sites.work', 'sites.all', 'sites.validate'), null)?.validator).toBe(true)
    // الصلاحية القديمة المقسَّمة لا تفتح شيئاً: لا الحضائر كلّها ولا غيرها
    expect(accessOf(perms('sites.work', 'sites.manage'), null)).toBeNull()
  })

  it('ما يفعله في حضيرته هو ما أُعطي له هو، لا صفته في الفريق (24/11/2026)', () => {
    // رئيس مشروع بقالبه: مهامّ حضائره وخدّامتها ومصاريفها — في حضائر فريقه وحدها
    const chef = perms(...ROLE_MATRIX.chef_projet)
    expect(accessOf(chef, null)).toBeNull()
    expect(accessOf(chef, 'chef_projet')).toMatchObject({ member: true, all: false, team: false, tasks: true, pay: true, expenses: true, costs: true, story: false, validator: false })
    // «نجم نعطيه صلاحية باش يخلص خدام ولا ما يخلصش»: الخدّامة والمصاريف علامتان
    expect(accessOf(perms('sites.work', 'sites.pay'), 'chef_chantier')).toMatchObject({ pay: true, expenses: false, costs: true })
    expect(accessOf(perms('sites.work', 'sites.costs'), 'chef_chantier')).toMatchObject({ pay: false, expenses: true, costs: true })
    // صفة «رئيس حضيرة» بلا العلامتين لا تكتب مالاً
    expect(accessOf(perms('sites.work'), 'chef_chantier')).toMatchObject({ pay: false, expenses: false, costs: false })
  })

  it('الصفة المقترحة من دور الحساب', () => {
    expect(defaultSiteRole(['chef_chantier'])).toBe('chef_chantier')
    expect(defaultSiteRole(['ingenieur'])).toBe('ingenieur')
    expect(defaultSiteRole(['admin'])).toBe('autre')
  })
})

describe('أدوار الميدان في مصفوفة الصلاحيات', () => {
  it('لا تدخل إلّا الحضائر: لا كاتالوج، لا مشاريع، لا مال، لا مواطنين', () => {
    for (const role of FIELD_ROLES) {
      expect(STAFF_ROLES, role).toContain(role)
      // (إلّا «تحليل المصاريف» لرئيس المشروع، 09/12/2026: قراءة برك، لا تسجّل ولا تلغي)
      expect(ROLE_MATRIX[role].every((p) => p.startsWith('sites.') || (role === 'chef_projet' && p === 'expenses.analytics')), role).toBe(true)
      expect(ROLE_MATRIX[role], role).toContain('sites.work')
    }
  })

  it('رئيس المشروع يسيّر حضائره ولا يصادق: المصاريف تدخل الدفتر بقرار الإدارة', () => {
    expect(ROLE_MATRIX.chef_projet).toEqual(['sites.work', 'sites.tasks', 'sites.pay', 'sites.costs', 'sites.supply', 'sites.receive', 'sites.transport', 'expenses.analytics'])
    // «يظهروا له كان المشاريع اللي عطيناهم له … لا ما يزيدش عباد»
    expect(ROLE_MATRIX.chef_projet).not.toContain('sites.all')
    expect(ROLE_MATRIX.chef_projet).not.toContain('sites.team')
    const validators = (Object.keys(ROLE_MATRIX) as (keyof typeof ROLE_MATRIX)[]).filter((r) => ROLE_MATRIX[r].includes('sites.validate'))
    expect(validators.sort()).toEqual(['admin', 'resp_technique', 'super_admin'])
  })

  it('من يدير أو يصادق يدخل الحضائر (السلسلة في تعديل الصلاحيات من اللوحة)', () => {
    expect(normalizeGrant('chef_chantier', ['sites.tasks'])).toEqual(['sites.work', 'sites.tasks'])
    // الصلاحية المقسَّمة لا تُكتب من اللوحة
    expect(normalizeGrant('chef_chantier', ['sites.manage'])).toEqual([])
    expect(normalizeGrant('resp_financier', ['sites.validate'])).toEqual(['sites.work', 'sites.validate'])
  })
})

describe('تقرير اليوم', () => {
  it('«اليوم» يوم تونس: بعد منتصف الليل بالتوقيت العالمي يكون الغد قد بدأ هناك', () => {
    expect(tunisToday(new Date('2026-11-18T22:30:00Z'))).toBe('2026-11-18')
    expect(tunisToday(new Date('2026-11-18T23:30:00Z'))).toBe('2026-11-19')
  })

  it('لا تقرير في المستقبل، ولا أقدم من المسموح إلّا لمن يدير', () => {
    const today = '2026-11-18'
    expect(reportDateOk(today, today, false)).toBe(true)
    expect(reportDateOk('2026-11-19', today, true)).toBe(false)
    expect(reportDateOk('2026-11-11', today, false)).toBe(true)
    expect(BACKFILL_DAYS).toBe(7)
    expect(reportDateOk('2026-11-10', today, false)).toBe(false)
    expect(reportDateOk('2026-11-10', today, true)).toBe(true)
    expect(reportDateOk('2026-13-40', today, true)).toBe(false)
    expect(reportDateOk('18/11/2026', today, true)).toBe(false)
  })

  it('الخطوات: خمس لمن يكتب الخدّامة والمصاريف، ثلاث لغيره — وكلّ واحدة تفتح التي بعدها', () => {
    const both = { pay: true, expenses: true }
    const neither = { pay: false, expenses: false }
    expect(stepsFor(both)).toEqual(REPORT_STEPS)
    expect(stepsFor(neither)).toEqual(['jour', 'photos', 'envoi'])
    // من يكتب الخدّامة وحدها لا يرى خطوة المصاريف، والعكس
    expect(stepsFor({ pay: true, expenses: false })).toEqual(['jour', 'equipe', 'photos', 'envoi'])
    expect(stepsFor({ pay: false, expenses: true })).toEqual(['jour', 'frais', 'photos', 'envoi'])
    expect(nextStep('jour', both)).toBe('equipe')
    expect(nextStep('equipe', both)).toBe('frais')
    expect(nextStep('equipe', { pay: true, expenses: false })).toBe('photos')
    expect(nextStep('jour', neither)).toBe('photos')
    expect(nextStep('envoi', both)).toBe('envoi')
    // خطوة لا تحقّ له، أو كلمة أيّاً كانت في العنوان ← الأولى
    expect(stepOf('equipe', neither)).toBe('jour')
    expect(stepOf('frais', { pay: true, expenses: false })).toBe('jour')
    expect(stepOf('<script>', both)).toBe('jour')
    expect(stepOf('photos', neither)).toBe('photos')
  })

  it('مصروف اليوم بالملّيم: الكمّية × ثمن الوحدة، بلا كسور عائمة', () => {
    expect(lineAmount({ quantity: 3, unit_amount: 0.1 })).toBe(0.3)
    expect(lineAmount({ quantity: 2.5, unit_amount: 90 })).toBe(225)
    const totals = costTotals([
      { kind: 'labor', quantity: 1, unit_amount: 80, vat_rate: 0 },
      { kind: 'labor', quantity: 2, unit_amount: 90, vat_rate: 0 },
      { kind: 'labor', quantity: 4, unit_amount: 60, vat_rate: 0 },
      { kind: 'transport', quantity: 1, unit_amount: 45.5, vat_rate: 19 },
    ])
    // المكتوب هو ما دُفع (بالأداء)؛ دون أداء والأداء يُشتقّان منه
    expect(totals).toEqual({ labor: 500, other: 45.5, total: 545.5, ht: 538.235, vat: 7.265 })
    expect(costTotals([])).toEqual({ labor: 0, other: 0, total: 0, ht: 0, vat: 0 })
  })

  it('النسبة المقترحة: الأجور والنقل بلا أداء، والباقي بتسعة عشر — والمصادِق يصحّح', () => {
    expect(defaultVat('labor')).toBe(0)
    expect(defaultVat('transport')).toBe(0)
    expect(defaultVat('materials')).toBe(19)
    expect(defaultVat('equipment')).toBe(19)
  })

  it('مهمّة متأخّرة: فات أجلها ولم تكتمل', () => {
    expect(isLate({ status: 'todo', due_date: '2026-11-17' }, '2026-11-18')).toBe(true)
    expect(isLate({ status: 'done', due_date: '2026-11-17' }, '2026-11-18')).toBe(false)
    expect(isLate({ status: 'doing', due_date: '2026-11-18' }, '2026-11-18')).toBe(false)
    expect(isLate({ status: 'todo', due_date: null }, '2026-11-18')).toBe(false)
  })
})

describe('المراحل', () => {
  const phases = [{ code: 'etudes' }, { code: 'fondations' }, { code: 'finitions' }]

  it('التقدّم العامّ معدّل المراحل، والجارية أوّل مرحلة لم تكتمل', () => {
    const rows = [
      { phase_code: 'etudes', progress: 100 },
      { phase_code: 'fondations', progress: 40 },
    ]
    expect(overallProgress(phases, rows)).toBe(47)
    expect(currentPhase(phases, rows)?.code).toBe('fondations')
    expect(currentPhase(phases, [])?.code).toBe('etudes')
    // كلّها اكتملت: الأخيرة
    expect(currentPhase(phases, phases.map((p) => ({ phase_code: p.code, progress: 100 })))?.code).toBe('finitions')
    expect(currentPhase([], [])).toBeNull()
  })

  it('التقارير والصور تُجمع تحت مراحلها، وما لا مرحلة له تحت المفتاح الفارغ', () => {
    const grouped = byPhase([
      { id: 1, phase_code: 'fondations' },
      { id: 2, phase_code: null },
      { id: 3, phase_code: 'fondations' },
    ])
    expect(grouped.get('fondations')?.map((x) => x.id)).toEqual([1, 3])
    expect(grouped.get('')?.map((x) => x.id)).toEqual([2])
  })
})

describe('الفيديو رابطٌ من منصّة معروفة', () => {
  it('يوتيوب، فيسبوك، انستغرام، تيك توك — بـhttps', () => {
    expect(videoHost('https://www.youtube.com/watch?v=abc')).toBe('youtube')
    expect(videoHost('https://youtu.be/abc')).toBe('youtube')
    expect(videoHost('https://m.facebook.com/watch/?v=1')).toBe('facebook')
    expect(videoHost('https://fb.watch/abc/')).toBe('facebook')
    expect(videoHost('https://www.instagram.com/reel/abc/')).toBe('instagram')
    expect(videoHost('https://vm.tiktok.com/abc/')).toBe('tiktok')
  })

  it('غير ذلك يُرفض: الرابط يُعرض للعموم في قصّة النجاح', () => {
    for (const bad of [
      'http://www.youtube.com/watch?v=abc',
      'https://example.com/video',
      'https://youtube.com.evil.example/watch',
      'https://evilyoutube.com/watch',
      'https://user:pass@youtube.com/watch',
      'https://youtube.com:8443/watch',
      'javascript:alert(1)',
      'youtube.com/watch?v=abc',
      '',
    ]) {
      expect(videoHost(bad), bad).toBeNull()
    }
  })
})

describe('قصّة النجاح', () => {
  it('عنوانها العمومي من العنوان الفرنسي، بلا مرجع المشروع الداخلي', () => {
    const slug = storySlug('Maison de plain-pied à Sfax', 'be4e82f7-abf2-46db-9f97-8d6f30d8c75a')
    expect(slug).toBe('maison-de-plain-pied-a-sfax-be4e82')
    expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    expect(storySlug('دار', 'be4e82f7-abf2-46db-9f97-8d6f30d8c75a')).toBe('realisation-be4e82')
  })

  it('لا تُنشر بلا عنوان باللغتين وصورة مختارة', () => {
    expect(storyReady(null, 5)).toBe(false)
    expect(storyReady({ title_ar: 'دار', title_fr: 'Maison' }, 0)).toBe(false)
    expect(storyReady({ title_ar: ' ', title_fr: 'Maison' }, 3)).toBe(false)
    expect(storyReady({ title_ar: 'دار', title_fr: 'Maison' }, 1)).toBe(true)
  })

  it('الصفحة العمومية لا تقرأ اسم المشروع الداخلي ولا عنوانه ولا مالاً', () => {
    const queries = readFileSync('lib/site-queries.ts', 'utf8')
    const publicPart = queries.slice(queries.indexOf('const STORY_PUBLIC'))
    expect(publicPart).toContain("eq('status', 'published')")
    const select = queries.slice(queries.indexOf('const STORY_PUBLIC'), queries.indexOf('async function withCover'))
    for (const column of ['name', 'ref', 'address', 'land_reference', 'notes', 'technical_lead_id']) {
      expect(new RegExp(`projects\\([^)]*\\b${column}\\b`).test(select), column).toBe(false)
    }
    for (const page of ['app/[locale]/realisations/page.tsx', 'app/[locale]/realisations/[slug]/page.tsx', 'components/StoryCard.tsx']) {
      const src = readFileSync(page, 'utf8')
      // لا جلسة تُطلب، ولا جداول الحضيرة الداخلية تُقرأ من صفحة عمومية
      expect(src, page).not.toMatch(/getSiteProject|getReports|getCosts|getEntries|getMembers|getTasks|getMedia\b/)
      expect(src, page).not.toMatch(/formatMoney/)
    }
    // صور القصّة للعموم: المختارة وحدها
    expect(queries.slice(queries.indexOf('export async function getStoryMedia'), queries.indexOf('export type Story ='))).toContain("eq('in_story', true)")
  })
})

describe('القاعدة: المال لا يدخل الدفتر إلّا بالمصادقة', () => {
  const sql = readFileSync('supabase/migrations/20261123090000_chantiers.sql', 'utf8')
  const actions = readFileSync('lib/actions/sites.ts', 'utf8')

  it('مصروف الدفتر يُكتب في مكان واحد: دالّة المصادقة', () => {
    expect(sql).toContain('create function validate_site_report(p_report uuid, p_actor uuid)')
    const fn = sql.slice(sql.indexOf('create function validate_site_report'), sql.indexOf('alter table project_members enable row level security'))
    expect(fn).toContain("if rep.status <> 'submitted' then")
    expect(fn).toContain('insert into actual_expenses')
    expect(fn).toContain("update site_reports set status = 'validated'")
    // العمليات لا تكتب في دفتر المصاريف مباشرةً
    expect(actions).not.toMatch(/from\('actual_expenses'\)/)
    expect(actions).toContain("rpc('validate_site_report'")
  })

  it('تقريرٌ صودق عليه مجمَّد في القاعدة: هو وسطوره وما كُتب فيه', () => {
    for (const trigger of ['site_reports_frozen_trg', 'site_report_costs_frozen_trg', 'site_report_entries_frozen_trg']) expect(sql).toContain(`create trigger ${trigger}`)
    expect(sql).toContain("raise exception 'site_reports: a validated report is frozen'")
  })

  it('تقرير واحد لكلّ حضيرة في اليوم، وسطرٌ واحد لكلّ اختصاص', () => {
    expect(sql).toContain('unique (project_id, report_date)')
    expect(sql).toContain('create unique index site_report_costs_labor_idx on site_report_costs (report_id, labor_category_id)')
    expect(sql).toContain('unique (report_id, author_id)')
  })

  it('رموز المصاريف هي رموز دفتر المصاريف', () => {
    const gestion = readFileSync('supabase/migrations/20261118090000_gestion.sql', 'utf8')
    const ledger = gestion.slice(gestion.indexOf('create table actual_expenses'))
    for (const kind of ['labor', ...COST_KINDS]) expect(ledger.slice(0, ledger.indexOf(');')), kind).toContain(`'${kind}'`)
  })

  it('عدد التكرار في تعبير منتظم لا يتجاوز 255 (حدّ PostgreSQL)', () => {
    const counts = [...sql.matchAll(/\{(\d+)(?:,(\d+))?\}/g)].flatMap((m) => [Number(m[1]), Number(m[2] ?? 0)])
    for (const n of counts) expect(n).toBeLessThanOrEqual(255)
  })
})

describe('العمليات: من يكتب المصاريف، ومتى', () => {
  const actions = readFileSync('lib/actions/sites.ts', 'utf8')
  const body = (name: string) => {
    const start = actions.indexOf(`export async function ${name}(`)
    expect(start, name).toBeGreaterThan(-1)
    const next = actions.indexOf('\nexport async function ', start + 10)
    return actions.slice(start, next === -1 ? undefined : next)
  }

  it('الخدّامة لمن أُعطي الخدّامة، والمصاريف لمن أُعطي المصاريف — وفي المسودّة وحدها', () => {
    const gate = actions.slice(actions.indexOf('async function costsGate('), actions.indexOf('const amountOf'))
    // «نجم نعطيه صلاحية باش يخلص خدام ولا ما يخلصش» (24/11/2026): كلّ خطوة بعلامتها
    expect(gate).toContain("if (!(step === 'equipe' ? access.pay : access.expenses)) redirect(")
    for (const name of ['addReportWorkerAction', 'copyLastCrewAction']) expect(body(name), name).toContain("await costsGate(session, locale, projectId, date, 'equipe')")
    expect(body('addReportCostAction')).toContain("await costsGate(session, locale, projectId, date, 'frais')")
    // نزع سطر: الخطوة تُحسم من السطر نفسه في القاعدة، لا من النموذج
    expect(body('removeReportCostAction')).toContain("await costsGate(session, locale, projectId, date, line?.kind === 'labor' ? 'equipe' : 'frais')")
    expect(gate).toContain("if (report.status !== 'draft') redirect(")
    for (const name of ['addReportWorkerAction', 'copyLastCrewAction', 'addReportCostAction', 'removeReportCostAction']) expect(body(name), name).toContain('await costsGate(')
  })

  it('كلّ عملية تمرّ بباب الحضيرة بعد الهويّة', () => {
    const names = [...actions.matchAll(/export async function (\w+)\(/g)].map((m) => m[1])
    expect(names.length).toBeGreaterThanOrEqual(20)
    // القصّة لها بابها (25/11/2026): storyDoor — التكليف بها، أو علامتها في حضيرة يدخلها.
    // ونشرها لمسؤول النشر والمونتاج في الحضائر الكلّ (25/11/2026): علامتو هي الباب، بلا باب حضيرة
    for (const name of names) {
      if (name === 'publishStoryAction') expect(body(name)).toContain("requireStaff(locale, 'media.publish')")
      else expect(/await (gate|costsGate|storyDoor)\(/.test(body(name)), name).toBe(true)
    }
  })

  it('الإرسال لمن يسيّر الحضيرة، وتقرير بلا سطر لا يُبعث', () => {
    const submit = body('submitSiteReportAction')
    expect(submit).toContain("if (!access.costs) redirect(")
    expect(submit).toContain("'entry_required'")
    expect(submit.indexOf("report.status !== 'draft'")).toBeLessThan(submit.indexOf("status: 'submitted'"))
  })

  it('القصّة: عنوانها وصورها ونشرها عند مسؤول النشر والمونتاج وحدو (25/11/2026)', () => {
    for (const name of ['saveStoryAction', 'setStoryMediaAction']) expect(body(name), name).toContain("if (!access.publisher) redirect(withFlash(page, 'err', 'forbidden'))")
    expect(body('publishStoryAction')).toContain('storyReady(')
  })

  it('الصور تُفحص على الخادم كأيّ ملفّ، وعددها محدود', () => {
    const upload = body('uploadSitePhotosAction')
    expect(upload).toContain("storeUpload('site', file)")
    expect(upload).toContain('PHOTOS_PER_UPLOAD')
    expect(upload).toContain('PHOTOS_PER_REPORT')
    // سقف الطلب على الاستضافة 4,5 ميغا: حدّ الصورة تحته
    const files = readFileSync('lib/files.ts', 'utf8')
    expect(files).toMatch(/site: \{ maxBytes: 4 \* MIB/)
  })
})

describe('النصوص', () => {
  it('كلّ صفة، طقس، نوع مصروف وخطوة لها اسم باللغتين', () => {
    for (const dict of [ar, fr]) {
      for (const role of SITE_ROLES) expect(dict.chantier.siteRoles[role]).toBeTruthy()
      for (const w of WEATHERS) expect(dict.chantier.weathers[w]).toBeTruthy()
      for (const k of COST_KINDS) expect(dict.chantier.costKinds[k]).toBeTruthy()
      for (const s of REPORT_STEPS) expect(dict.chantier.stepNames[s]).toBeTruthy()
    }
  })

  it('رسائل العمليات موجودة في القاموس', () => {
    const actions = readFileSync('lib/actions/sites.ts', 'utf8')
    for (const m of actions.matchAll(/withFlash\([^,]+, 'ok', (?:[^)]*\? )?'([a-z_]+)'(?: : '([a-z_]+)')?\)/g)) {
      for (const code of [m[1], m[2]].filter(Boolean)) expect(ar.msg, code).toHaveProperty([code as string])
    }
    for (const m of actions.matchAll(/'err', '([a-z_]+)'\)/g)) expect(ar.err, m[1]).toHaveProperty([m[1]])
    for (const m of actions.matchAll(/error: '([a-z_]+)'/g)) expect(ar.err, m[1]).toHaveProperty([m[1]])
  })
})
