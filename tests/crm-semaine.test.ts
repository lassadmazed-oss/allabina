/**
 * الـCRM، الدفعة الثانية (25/11/2026): أدوات الأسبوع الأوّل في خطّته — «المنسّق يوزّع القوائم، يمنع التكرار»،
 * «الفريق التجاري يحضّر أول قائمة صفاقس حسب الأصناف»، «دعوة للفضاء → متابعة التفعيل»، و«من الجمعة الأولى،
 * التقرير اللي يهمّك هو: قدّاش اتصلنا، قدّاش فعّلنا، وين وقفوا الباقي، وشنوّة مازال ناقص».
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { SUPPLIER_CATEGORIES } from '@/lib/partners'
import { MAX_IMPORT_ROWS, detectSeparator, headerMap, isAddable, labelMap, markDuplicates, normalizeLabel, parseImport, splitLine } from '@/lib/prospect-import'
import { ALTERNATES, PLAN_GOALS, inGovernorate, weekBounds, weekReport, type ReportLog, type ReportProspect } from '@/lib/prospect-report'
import { canInvite, signupDefaultsOf, stageAfterInvite, stageAfterSignup, whatsappNumber, type DuplicateCandidate } from '@/lib/prospects'

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270110120000_crm_semaine.sql')
const ACTIONS = read('lib/actions/prospects.ts')
const INVITE = read('lib/prospect-invite.ts')
const AUTH = read('lib/actions/auth.ts')
const QUERIES = read('lib/prospect-queries.ts')
/** V4 (agent 4): the CRM list is now the Partners board (the old address forwards to it with its filters) */
const LIST = read('components/admin/areas/partners/PartnersBoard.tsx')
const RULES = read('components/admin/areas/partners/board.ts')
const OLD = read('app/[locale]/admin/prospection/page.tsx')
/** V4 (agent 4): the CRM card and the account are one partner file now (both addresses render PartnerFile) */
const CARD = [read('app/[locale]/admin/prospection/[ref]/page.tsx'), read('components/admin/areas/partners/PartnerFile.tsx'), read('components/admin/areas/partners/FileSection.tsx')].join('\n')
const IMPORT = read('app/[locale]/admin/prospection/import/page.tsx')
const REPORT = read('app/[locale]/admin/prospection/rapport/page.tsx')
const SIGNUP = read('app/[locale]/fournisseur/inscription/page.tsx')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

const trades = labelMap([
  ['materiaux', [ar.partners.trades.materiaux, fr.partners.trades.materiaux]],
  ['ciment', [ar.partners.trades.ciment, fr.partners.trades.ciment]],
  ['architecte', [ar.partners.trades.architecte, fr.partners.trades.architecte]],
])
const governorates = labelMap([
  ['61', ['صفاقس', 'Sfax']],
  ['11', ['تونس', 'Tunis']],
])
const options = { trades, governorates, defaults: { trade: null, governorate: null, source: 'قائمة صفاقس 1' } }

describe('إدخال قائمة من Excel', () => {
  it('الكلمة بلا شكل: الحروف الكبيرة، الحركات، الهمزة والتاء المربوطة ما يفرّقوش', () => {
    expect(normalizeLabel(' SFAX ')).toBe(normalizeLabel('sfax'))
    expect(normalizeLabel('صَفاقِس')).toBe(normalizeLabel('صفاقس'))
    expect(normalizeLabel('Téléphone')).toBe('telephone')
    expect(normalizeLabel('الولاية')).toBe(normalizeLabel('الولايه'))
  })

  it('الفاصل: Tab من Excel، «;» ولّا «,» من CSV، والخانة بين «"» تقبل الفاصل', () => {
    expect(detectSeparator('a\tb\tc')).toBe('\t')
    expect(detectSeparator('a;b;c')).toBe(';')
    expect(detectSeparator('a,b,c')).toBe(',')
    expect(splitLine('"Ste X; Sfax";ciment;"a ""b"""', ';')).toEqual(['Ste X; Sfax', 'ciment', 'a "b"'])
  })

  it('سطر العناوين يتعرف بالعربي والفرنسي، والترتيب ما يهمّش', () => {
    expect(headerMap(['التليفون', 'الاسم', 'الصنف'])).toEqual({ phone: 0, company_name: 1, trade: 2 })
    expect(headerMap(['Raison sociale', 'Gouvernorat', 'E-mail'])).toEqual({ company_name: 0, governorate: 1, email: 2 })
    // بلا عمود الاسم موش سطر عناوين
    expect(headerMap(['Briqueterie X', '74 000 000'])).toBeNull()
  })

  it('لصقة Excel بعناوين: كلّ سطر بخاناته، الصنف والولاية بالاسم، التليفون بالشكل متاع المنصّة', () => {
    const text = 'الاسم\tالتليفون\tالصنف\tالولاية\tالإيميل\nBriqueterie Essai\t74 123 456\tإسمنت، جير وجبس\tSfax\tcontact@essai.tn\n\nDépôt Sud\t+216 98 765 432\tmateriaux\tصفاقس\t'
    const { rows, header, tooMany } = parseImport(text, options)
    expect(header).toBe(true)
    expect(tooMany).toBe(false)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ line: 2, company_name: 'Briqueterie Essai', phone: '74123456', trade: 'ciment', governorate: '61', email: 'contact@essai.tn', source: 'قائمة صفاقس 1', problems: [], warnings: [] })
    // السطر الفارغ يتنحّى، ورقم السطر يقعد كيما في اللصقة
    expect(rows[1]).toMatchObject({ line: 4, phone: '98765432', trade: 'materiaux', governorate: '61', email: null })
  })

  it('بلا عناوين: الترتيب الثابت (الاسم · الصنف · التليفون · الإيميل · الولاية · جهة الاتصال · المصدر · ملاحظة)', () => {
    const { rows, header } = parseImport('Ste Béton\tciment\t74000000\t\tTunis\tMounir\t\tvu au salon', options)
    expect(header).toBe(false)
    expect(rows[0]).toMatchObject({ company_name: 'Ste Béton', trade: 'ciment', phone: '74000000', governorate: '11', contact_name: 'Mounir', note: 'vu au salon', source: 'قائمة صفاقس 1' })
  })

  it('الغلطات توقف السطر، والصنف ولّا الولاية اللي ما عرفناهمش تحذير برك', () => {
    const { rows } = parseImport('X\tbriques rouges\t123\tpas-un-mail\tMars', options)
    expect(rows[0].problems).toEqual(['name', 'phone', 'email'])
    expect(rows[0].warnings).toEqual(['trade_unknown', 'governorate_unknown'])
    expect(rows[0].trade).toBeNull()
    // خانة فيها زوز أرقام: الأوّل
    expect(parseImport('Société Y\t\t74 111 222 / 98 333 444', options).rows[0].phone).toBe('74111222')
  })

  it('الخانات الفارغة تاخذ اللي اختارو الفريق للدفعة الكلّ', () => {
    const { rows } = parseImport('Dépôt Z', { ...options, defaults: { trade: 'materiaux', governorate: '61', source: 'قائمة 25/11/2026' } })
    expect(rows[0]).toMatchObject({ trade: 'materiaux', governorate: '61', source: 'قائمة 25/11/2026' })
  })

  it('دفعة وحدة حدّها 1000 سطر', () => {
    const text = Array.from({ length: MAX_IMPORT_ROWS + 5 }, (_, i) => `Société ${i}`).join('\n')
    const parsed = parseImport(text, options)
    expect(parsed.rows).toHaveLength(MAX_IMPORT_ROWS)
    expect(parsed.tooMany).toBe(true)
  })

  it('التكرار: مع اللي عندنا (جهات وشركاء) ومع السطور اللي قبلو، وما يتزاد كان الجديد بلا غلطة', () => {
    const existing: DuplicateCandidate[] = [
      { id: 'p1', ref: 'PRS-0012', name: 'ASTRAL', phone: null, email: null, kind: 'prospect' },
      { id: 's1', ref: 'FRN-0003', name: 'Dépôt Nord', phone: '71000000', email: null, kind: 'partner' },
    ]
    const { rows } = parseImport('Ste ASTRAL SARL\nAutre\t\t71 000 000\nNouvelle Briqueterie\nNOUVELLE BRIQUETERIE sarl\nX', options)
    const marked = markDuplicates(rows, existing)
    expect(marked[0].duplicate?.ref).toBe('PRS-0012')
    expect(marked[1].duplicate?.ref).toBe('FRN-0003')
    expect(marked[2].duplicate).toBeNull()
    expect(marked[3].repeatOf).toBe(3)
    expect(marked.map(isAddable)).toEqual([false, false, true, false, false])
  })

  it('العملية: «ثبّت» ما يزيد حتّى شيء، و«زيد» يزيد اللي isAddable برك، بالمسؤول المختار', () => {
    const body = bodyOf(ACTIONS, 'importProspectsAction')
    expect(body).toContain("requireStaff(locale, 'suppliers.followup')")
    expect(body.indexOf("str(form, 'step') !== 'add'")).toBeLessThan(body.indexOf(".from('partner_prospects')"))
    expect(body).toContain('const addable = rows.filter(isAddable)')
    expect(body).toContain('addable.map((r) => ({')
    expect(body).toContain('markDuplicates(parsed.rows, await getDuplicateCandidates())')
    // المسؤول من اللي يتابعو الشركاء، موش أيّ حساب
    expect(body).toContain('(await getProspectOwners()).some((o) => o.id === values.owner_id)')
    expect(IMPORT).toContain("requireStaff(locale, 'suppliers.followup')")
  })
})

describe('التوزيع', () => {
  it('«المنسّق يوزّع القوائم»: الجهات المعلّمة لمسؤول يتابع الشركاء، والرجوع للقائمة بفلاترها', () => {
    const body = bodyOf(ACTIONS, 'assignProspectsAction')
    expect(body).toContain("requireStaff(locale, 'suppliers.followup')")
    expect(body).toContain("form.getAll('ids').map(String).filter(isUuid)")
    expect(body).toContain('(await getProspectOwners()).some((o) => o.id === owner)')
    expect(body).toContain("audit(actor, 'prospect.assign'")
    expect(ACTIONS).toContain('back.startsWith(`${base}?`) || back === base')
    // الخانات تابعة لاستمارة التوزيع (BulkForm)، والاستمارة كان لمن يتابع، والرجوع للقائمة القديمة يحوّل للّوحة بفلاترها
    expect(LIST).toContain('{canManage && tableRows.some((r) => r.select) ? (')
    expect(LIST).toContain('<Submit formAction={assignProspectsAction}')
    expect(LIST).toContain("select: canManage && r.prospect_id ? r.prospect_id : undefined")
    expect(LIST).toContain('<input type="hidden" name="back" value={withParam(`${base}/prospection`, params, \'page\', page > 1 ? String(page) : null)} />')
    expect(OLD).toContain("keep: ['groupe', 'moi', 'categorie', 'wilaya', 'responsable', 'source', 'statut']")
  })

  it('الفلاتر: الصنف، الولاية (ولّا التغطية)، المسؤول («بلا مسؤول» زادة)، والدفعة', () => {
    // V4: in the board's Filters sheet (tests/v4-admin-areas-board.test.ts runs them on rows)
    expect(RULES).toContain('(!f.wilaya || r.governorate_code === f.wilaya || (r.coverage ?? []).includes(f.wilaya))')
    expect(RULES).toContain("(!f.owner || (f.owner === 'none' ? !r.owner_id : r.owner_id === f.owner))")
    expect(RULES).toContain('(!f.source || r.source === f.source)')
    expect(LIST).toContain("const owner = sp.responsable === 'aucun' ? 'none'")
  })
})

describe('الدعوة للفضاء', () => {
  it('الرابط يخدم ما دامت البطاقة موش مربوطة، موش مرفوضة، وموش مفعّلة', () => {
    expect(canInvite({ status: 'agreed', supplier_id: null })).toBe(true)
    expect(canInvite({ status: 'postponed', supplier_id: null })).toBe(true)
    expect(canInvite({ status: 'refused', supplier_id: null })).toBe(false)
    expect(canInvite({ status: 'review', supplier_id: 'x' })).toBe(false)
  })

  it('تحضير الدعوة يحطّها «دعوة» كي تكون قبلها؛ التسجيل منها يحطّها «قيد المراجعة»', () => {
    expect(stageAfterInvite('new')).toBe('invited')
    expect(stageAfterInvite('agreed')).toBe('invited')
    expect(stageAfterInvite('invited')).toBeNull()
    expect(stageAfterInvite('postponed')).toBeNull()
    expect(stageAfterSignup('invited')).toBe('review')
    expect(stageAfterSignup('postponed')).toBe('review')
    expect(stageAfterSignup('review')).toBeNull()
    expect(stageAfterSignup('refused')).toBeNull()
  })

  it('التسجيل يتعمّر بنوع الحساب وصنفو من البطاقة', () => {
    expect(signupDefaultsOf('ciment')).toEqual({ kind: 'fournisseur', category: 'ciment' })
    expect(signupDefaultsOf('architecte')).toEqual({ kind: 'architecte' })
    expect(signupDefaultsOf('genie_civil')).toEqual({})
    expect(signupDefaultsOf(null)).toEqual({})
    expect(whatsappNumber('98765432')).toBe('21698765432')
    expect(whatsappNumber(null)).toBeNull()
  })

  it('الرابط: 18 بايت عشوائيين (24 حرف)، وحيد في القاعدة، ونفس الرابط كي تعاود', () => {
    const body = bodyOf(ACTIONS, 'inviteProspectAction')
    expect(body).toContain("requireStaff(locale, 'suppliers.followup')")
    expect(body).toContain("(before.invite_token as string | null) ?? randomBytes(18).toString('base64url')")
    expect(Buffer.alloc(18).toString('base64url')).toHaveLength(24)
    expect(SQL).toContain('create unique index partner_prospects_invite_token_key on partner_prospects (invite_token) where invite_token is not null')
    expect(SQL).toContain("check (invite_token is null or invite_token ~ '^[A-Za-z0-9_-]{24}$')")
    // المنصّة ما تبعث حتّى شيء: لا إيميل ولا رسالة من هوني
    expect(body).not.toMatch(/sendEmail|emailPartner|sms/i)
  })

  it('الربط عند التسجيل: موش عملية سيرفر، ما يربطش بطاقة مربوطة ولّا مرفوضة، وما يكسّرش التسجيل', () => {
    expect(INVITE.startsWith("import 'server-only'")).toBe(true)
    expect(ACTIONS).not.toContain('export async function linkInvitedSignup')
    expect(INVITE).toContain(".is('supplier_id', null)")
    const lookup = bodyOf(QUERIES, 'getProspectByInvite')
    expect(lookup).toContain(".is('supplier_id', null)")
    expect(lookup).toContain(".neq('status', 'refused')")
    expect(lookup).toContain('/^[A-Za-z0-9_-]{24}$/.test(token)')
    // التسجيل الجديد وتسجيل من جديد على حساب ما تأكّدش: الزوز يربطو
    // التسجيل بالرقم وحدو في auth.ts (الحساب الواحد، الدفعة الثانية): مرّة وحدة
    expect(AUTH.match(/await linkInvitedSignup\(/g)).toHaveLength(1)
    expect(SIGNUP).toContain('invitation={invited ? sp.invitation : undefined}')
  })

  it('في البطاقة: الرسالة جاهزة للنسخ، واتساب والإيميل من جهاز الفريق؛ ما تبانش كي البطاقة مربوطة', () => {
    // V4: the invitation is a sheet, built only for a card with no account
    expect(CARD).toContain('if (prospect && !account) {')
    expect(CARD).toContain('{prospect && invite ? (\n        <Sheet id="invite"')
    expect(CARD).toContain('https://wa.me/')
    expect(CARD).toContain('mailto:')
    for (const d of [ar, fr]) {
      expect(d.prospects.invite.text).toContain('{company}')
      expect(d.prospects.invite.text).toContain('{link}')
    }
  })

  it('نصّ المكالمة كيما كتبو في الخطّة، وبلا وعد بصفقات', () => {
    expect(ar.prospects.script.supplier).toContain('قاعدين نكوّنوا شبكة مزوّدين لمشاريعنا، ونبدأوا بصفاقس')
    expect(ar.prospects.script.architect).toContain('اللبنة تتولّى تنفيذ المشاريع')
    expect(ar.prospects.script.noPromise).toBe('ما نوعدوش الشريك بعدد صفقات مضمون.')
  })
})

describe('تقرير الجمعة', () => {
  const base = { trade: 'ciment', owner_id: 'u1', supplier_id: null, governorate_code: '61', coverage: ['61'], stage_changed_at: '2026-11-24T08:00:00Z', next_step_on: null, postponed_until: null }
  const prospects: ReportProspect[] = [
    { ...base, id: 'a', ref: 'PRS-0001', company_name: 'A', status: 'active', supplier_id: 's1' },
    { ...base, id: 'b', ref: 'PRS-0002', company_name: 'B', status: 'review', supplier_id: 's2', stage_changed_at: '2026-11-10T08:00:00Z' },
    { ...base, id: 'c', ref: 'PRS-0003', company_name: 'C', status: 'contacted', trade: 'materiaux', next_step_on: '2026-11-20' },
    { ...base, id: 'd', ref: 'PRS-0004', company_name: 'D', status: 'postponed', postponed_until: '2026-11-28' },
    { ...base, id: 'e', ref: 'PRS-0005', company_name: 'E', status: 'refused' },
    { ...base, id: 'f', ref: 'PRS-0006', company_name: 'F', status: 'active', trade: 'architecte', governorate_code: '11', coverage: ['11'] },
  ]
  const logs: ReportLog[] = [
    { prospect_id: 'c', kind: 'call', outcome: 'reached', stage_to: null, note: null, created_by: 'u2' },
    { prospect_id: 'c', kind: 'stage', outcome: null, stage_to: 'contacted', note: null, created_by: 'u2' },
    { prospect_id: 'd', kind: 'call', outcome: 'no_answer', stage_to: null, note: null, created_by: 'u2' },
    { prospect_id: 'b', kind: 'visit', outcome: 'reached', stage_to: null, note: null, created_by: 'u1' },
    { prospect_id: 'b', kind: 'stage', outcome: null, stage_to: 'meeting', note: null, created_by: 'u1' },
    { prospect_id: 'a', kind: 'stage', outcome: null, stage_to: 'active', note: null, created_by: 'u3' },
    { prospect_id: 'e', kind: 'stage', outcome: null, stage_to: 'refused', note: 'ما يخدمش إلّا بالكاش', created_by: 'u2' },
    // جهة موش في الولاية المختارة: ما تتحسبش
    { prospect_id: 'zz', kind: 'call', outcome: 'reached', stage_to: null, note: null, created_by: 'u2' },
  ]
  const activation = new Map([['b', [{ key: 'verified' as const, ok: true }, { key: 'products' as const, ok: false }]]])
  const report = weekReport({ prospects, logs, activation, categories: SUPPLIER_CATEGORIES, today: '2026-11-25' })

  it('«قدّاش اتصلنا»: الاتصالات، اللي جاوبو، الزيارات، المواعيد والرفض', () => {
    expect(report).toMatchObject({ contacts: 3, reached: 2, noAnswer: 1, visits: 1, meetings: 1, refused: 1, activated: 1 })
    expect(report.refusals).toEqual([{ ref: 'PRS-0005', company_name: 'E', reason: 'ما يخدمش إلّا بالكاش' }])
  })

  it('كلّ واحد من الفريق: اتصالاتو، ومواعيدو؛ «شركاء تفعّلوا من قائمته» للمسؤول على الجهة', () => {
    expect(report.agents.get('u2')).toMatchObject({ contacts: 2, reached: 1 })
    expect(report.agents.get('u1')).toMatchObject({ contacts: 1, meetings: 1, activated: 1 })
    expect(report.agents.get('u3')).toBeUndefined()
  })

  it('«قدّاش فعّلنا» في الكلّ مقابل أهداف الخطّة', () => {
    expect(report.active).toEqual({ suppliers: 1, architects: 1, interior: 0 })
    expect(PLAN_GOALS).toEqual({ suppliers: 500, architects: 50 })
  })

  it('«وين وقفوا الباقي»: المراحل، الشروط الناقصة، الملفات الواقفة، والمؤجّلين اللي يرجعو', () => {
    expect(report.stages).toMatchObject({ active: 2, review: 1, contacted: 1, postponed: 1, refused: 1 })
    expect(report.blockers).toEqual({ products: 1 })
    expect(report.stalled).toEqual([{ ref: 'PRS-0002', company_name: 'B', status: 'review', days: 15, missing: ['products'] }])
    expect(report.overdue).toBe(1)
    expect(report.comingBack).toEqual([{ ref: 'PRS-0004', company_name: 'D', on: '2026-11-28' }])
  })

  it('«شنوّة مازال ناقص»: الأصناف الناقصة الأوّلين، وزوز مفعّلين على الأقلّ في كلّ صنف', () => {
    expect(ALTERNATES).toBe(2)
    expect(report.coverage).toHaveLength(SUPPLIER_CATEGORIES.length)
    expect(report.coverage.at(-1)).toEqual({ trade: 'ciment', active: 1, inProgress: 1 })
    expect(report.coverage.find((c) => c.trade === 'materiaux')).toEqual({ trade: 'materiaux', active: 0, inProgress: 1 })
  })

  it('الولاية: ولايتها ولّا وحدة من مناطق تغطيتها؛ والأسبوع من الاثنين للاثنين', () => {
    expect(inGovernorate({ governorate_code: '11', coverage: ['61'] }, '61')).toBe(true)
    expect(inGovernorate({ governorate_code: '11', coverage: [] }, '61')).toBe(false)
    expect(inGovernorate({ governorate_code: null, coverage: [] }, null)).toBe(true)
    expect(weekBounds('2026-11-23')).toEqual({ from: '2026-11-23', to: '2026-11-30' })
  })

  it('الصفحة لمن يشوف الشركاء، وما تبعث حتّى شيء', () => {
    expect(REPORT).toContain("await requireStaff(locale, 'suppliers.read')")
    expect(REPORT).not.toMatch(/sendEmail|emailPartner/)
  })
})
