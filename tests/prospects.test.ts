import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { TRADES } from '@/lib/partners'
import { GROUP_TRADE, PROSPECT_EXTRA_TRADES, PROSPECT_GROUPS, PROSPECT_STATUSES, contactSegments, isProspectStatus, isProspectTrade, newestFirst, prospectGroup } from '@/lib/prospects'

/**
 * «شركات نتّصل بها» — صاحب المشروع (20/11/2026) اختار للشركات التي في ملفّه «Repertoire et Prix
 * Bâtiment Tunisie v2»: قائمة في الإدارة نتّصل بها ونعرض عليها باكاً، لا «شركاء ظاهرين» قبل أن تسجّل.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261203090000_prospection.sql')
/** V4 (agent 4): the CRM list is now the Partners board; the old address checks the session, then forwards */
const PAGE = read('app/[locale]/admin/prospection/page.tsx')
const BOARD = read('components/admin/areas/partners/PartnersBoard.tsx')
const DATA = read('components/admin/areas/partners/data.ts')
const RULES = read('components/admin/areas/partners/board.ts')
const ACTIONS = read('lib/actions/prospects.ts')
// بطاقة الشريك (الـCRM، 25/11/2026): التفاصيل والأرقام المصدرية تبانو فيها
/** V4 (agent 4): the CRM card and the account are one partner file now (both addresses render PartnerFile) */
const CARD = [read('app/[locale]/admin/prospection/[ref]/page.tsx'), read('components/admin/areas/partners/PartnerFile.tsx'), read('components/admin/areas/partners/FileSection.tsx')].join('\n')
const CRM = read('supabase/migrations/20270108120000_crm_partenaires.sql')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

describe('شركات نتّصل بها', () => {
  it('الشركات الثماني عشرة من الملفّ، بلا تلفون (الملفّ يعطي المفتاح وحده)', () => {
    const rows = [...SQL.matchAll(/^ {2}\('((?:[^']|'')+)', '([a-z]+)', /gm)]
    expect(rows.length).toBe(18)
    for (const r of rows) expect(TRADES as readonly string[], r[1]).toContain(r[2])
    expect(SQL).toContain('insert into partner_prospects (company_name, trade, speciality, address, website, market_note) values')
    expect(SQL).not.toMatch(/\(\+216\)|Tél/)
  })

  it('الدفعة الثانية: تسع عشرة شركة جديدة، لا تكرار لما في القائمة، ولا مقاولات ولا مكاتب مراقبة', () => {
    const MORE = read('supabase/migrations/20261204090000_prospection_suite.sql')
    const rows = [...MORE.matchAll(/^ {2}\((\d+), '([^']+)',\s+'([a-z]+)',/gm)].map((m) => [m[1], m[2], m[3]])
    expect(rows.map((r) => Number(r[0]))).toEqual(Array.from({ length: 19 }, (_, i) => i + 1))
    expect(MORE).toContain('order by v.n;')
    for (const r of rows) expect(TRADES as readonly string[], r[1]).toContain(r[2])
    expect(MORE).toContain('where not exists (select 1 from partner_prospects p where lower(p.company_name) = lower(v.company_name))\norder by v.n;')
    for (const absent of ['Veritas', 'APAVE', 'Bouzguenda', 'Soroubat', 'Hydrosol', 'LABINA']) expect(MORE.split('\n').filter((l) => l.startsWith('  (')).join('\n'), absent).not.toContain(absent)
    expect(MORE).not.toMatch(/\(\+216\)|phone/)
  })

  it('أرقام v4: في «التواصل حسب المصدر» غير مؤكَّدة، لا في خانة الهاتف، ولا «اللَّبنة» ولا مقاولات', () => {
    const V4 = read('supabase/migrations/20261206090000_prospection_contacts.sql')
    expect(V4).toContain('add column source_contact text')
    expect(V4).not.toMatch(/\bphone\s*=|, phone[,)]/)
    const rows = [...V4.matchAll(/^ {2}\((\d+), +'((?:[^']|'')+)', '([a-z]+)',/gm)]
    expect(rows.map((r) => Number(r[1]))).toEqual(Array.from({ length: 25 }, (_, i) => i + 1))
    for (const r of rows) expect(TRADES as readonly string[], r[2]).toContain(r[3])
    const inserted = rows.map((r) => r[2]).join('\n')
    for (const absent of ['LABINA', 'اللَّبنة', 'SOROUBAT', 'SBF', 'Ben Mohamed', 'SIRP', 'Sotuca', 'GTI']) expect(inserted, absent).not.toContain(absent)
    expect(V4).toContain('where not exists (select 1 from partner_prospects p where lower(p.company_name) = lower(v.company_name))\norder by v.n;')
    expect(CARD).toContain('{p.sourceContact}')
  })

  it('كلّ رقم تونسي في نصّ المصدر يصير رابط اتّصال، والباقي يبقى كما هو', () => {
    const parts = contactSegments('Tél : 74 468 900 · SAV : 97 700 000')
    expect(parts.filter((s) => s.tel).map((s) => s.tel)).toEqual(['+21674468900', '+21697700000'])
    expect(parts.map((s) => s.text).join('')).toBe('Tél : 74 468 900 · SAV : 97 700 000')
    expect(contactSegments('Route de Gabès Km 1.5, 3003 Sfax').some((s) => s.tel)).toBe(false)
    expect(contactSegments('GSM : 29982003')[1]).toEqual({ text: '29982003', tel: '+21629982003' })
  })

  it('لا شيء منها للعموم: لا نظرة ولا صفحة عمومية تقرأ الجدول، ولا تصير مزوّداً ولا شريكاً', () => {
    expect(SQL).not.toMatch(/create view|insert into suppliers|partner_directory/)
    expect(SQL).toContain('alter table partner_prospects enable row level security;')
    expect(PAGE).toContain("await requireStaff(locale, 'suppliers.read')")
    expect(read('scripts/check-access.mjs')).toContain("['/ar/admin/prospection', { ...ALL_STAFF, fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }]")
  })

  it('الفريق وحده يكتب: من الجلسة، والحالة من القائمة، وكلّ تغيير في سجلّ التدقيق', () => {
    for (const name of ['addProspectAction', 'saveProspectCardAction', 'setProspectStageAction', 'addProspectContactAction', 'linkProspectPartnerAction', 'assignProspectsAction', 'importProspectsAction', 'inviteProspectAction']) {
      const body = bodyOf(ACTIONS, name)
      expect(body, name).toContain("await requireStaff(locale, 'suppliers.followup')")
      expect(body, name).toContain('await audit(actor, ')
      expect(body, name).not.toContain("from('suppliers')")
    }
    expect(bodyOf(ACTIONS, 'setProspectStageAction')).toContain('!isProspectStatus(stage)')
    // «سجّل» القديمة ولّات «بيانات قيد المراجعة»: حساب مخلوق ما يتحسبش مفعّل
    expect(isProspectStatus('signed')).toBe(false)
    expect(isProspectStatus('review')).toBe(true)
    expect(isProspectStatus('partner')).toBe(false)
  })

  it('مبوّبة كما طلب (20/11/2026): الشركات، المعماريون، الداخليون، الهندسة المدنية، الطوبوغرافيون — كلٌّ وحده', () => {
    expect(PROSPECT_GROUPS).toEqual(['societes', 'architectes', 'interieur', 'genie_civil', 'topographes'])
    expect(prospectGroup('architecte')).toBe('architectes')
    expect(prospectGroup('architecteinterieur')).toBe('interieur')
    expect(prospectGroup('genie_civil')).toBe('genie_civil')
    expect(prospectGroup('topographe')).toBe('topographes')
    for (const trade of [null, 'materiaux', 'menuiserie', 'banque', 'autre']) expect(prospectGroup(trade)).toBe('societes')
    for (const g of PROSPECT_GROUPS) {
      expect(ar.prospects.groups[g] && fr.prospects.groups[g], g).toBeTruthy()
      // ما يُزاد من بابٍ يبقى في نفس الباب
      expect(prospectGroup(GROUP_TRADE[g] || null), g).toBe(g)
    }
    // المهنتان في هذه القائمة وحدها: لا في دليل الشركاء ولا في التسجيل
    for (const x of PROSPECT_EXTRA_TRADES) {
      expect(TRADES as readonly string[]).not.toContain(x)
      expect(isProspectTrade(x)).toBe(true)
      expect(ar.prospects.extraTrades[x] && fr.prospects.extraTrades[x]).toBeTruthy()
    }
    expect(isProspectTrade('plombier')).toBe(false)
    const ABWAB = read('supabase/migrations/20261209090000_prospection_abwab.sql')
    // آخر كتابة للقيد: أصناف المزوّدين (24/11/2026)
    const LAST = read('supabase/migrations/20261231090000_categories_fournisseurs.sql')
    expect(LAST).toContain([...TRADES, ...PROSPECT_EXTRA_TRADES].map((x) => `'${x}'`).slice(-2).join(', '))
    for (const x of [...TRADES, ...PROSPECT_EXTRA_TRADES]) expect(LAST.split('partner_prospects_trade_check check')[1], x).toContain(`'${x}'`)
    // لا شيء كتبه الفريق يضيع في النقل
    expect(ABWAB).toContain("and (status <> 'new' or phone is not null or email is not null or note is not null or created_by is not null)")
    expect(BOARD).toContain('PROSPECT_GROUPS.map((g) =>')
    expect(BOARD).toContain("defaultTrade={GROUP_TRADE[group ?? 'societes']}")
    expect(bodyOf(ACTIONS, 'addProspectAction')).toContain('!isProspectTrade(trade)')
  })

  it('كلّ حالة لها اسمها بالعربية والفرنسية، ونفس القائمة في القاعدة', () => {
    expect(SQL).toContain("check (status in ('new', 'contacted', 'interested', 'refused', 'signed'))")
    // آخر كتابة للقيد: مراحل الـCRM (25/11/2026)
    const check = CRM.slice(CRM.indexOf('add constraint partner_prospects_status_check'))
    expect([...check.slice(0, check.indexOf('));')).matchAll(/'([a-z]+)'/g)].map((m) => m[1])).toEqual([...PROSPECT_STATUSES])
    for (const s of PROSPECT_STATUSES) {
      expect(ar.prospects.statuses[s]).toBeTruthy()
      expect(fr.prospects.statuses[s]).toBeTruthy()
    }
  })

  it('النصوص الفرنسية والمواقع تُعرض باتّجاهها: لا رقم ينقلب في السطر العربي', () => {
    expect(CARD).toContain('<p className="aa-source" dir="auto">')
    expect(CARD).toContain('name="website" dir="ltr"')
    expect(CARD).toContain('<p className="aa-source" dir="ltr">')
  })
})

describe('القائمة في صفحات (25/11/2026: «قسّم الشركاء المحتملين لصفحات»)', () => {
  it('خمسين في الصفحة، والقائمة ترسم الصفحة برك', () => {
    expect(BOARD).toContain('export const PAGE_SIZE = 50')
    expect(BOARD).toContain('const shown = view.shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)')
    expect(BOARD).toContain('const tableRows: Row[] = shown.map((r) => {')
    expect(BOARD).not.toContain('view.shown.map(')
    // صفحة برّا المدى ترجع لأقرب صفحة موجودة
    expect(BOARD).toContain("const page = Math.min(pageCount, Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1))")
    expect(PAGE).toContain("rename: { p: 'page' }")
  })

  it('الأرقام فوق تقعد على الكلّ، والفلاتر تقعد في روابط الصفحات', () => {
    // V4: the tabs count what the filters keep, and the pages keep the filters
    expect(RULES).toContain('for (const r of scoped) tabs[tabOf(r)] += 1')
    expect(BOARD).toContain("hrefOf={(n) => withParam(path, params, 'page', n > 1 ? String(n) : null)}")
  })

  it('«علّم الكلّ» على الصفحة، والتوزيع يرجّع لنفس الصفحة', () => {
    expect(ar.prospects.assign.selectAll).toBe('علّم الكلّ في الصفحة')
    expect(BOARD).toContain('<input type="hidden" name="back" value={withParam(`${base}/prospection`, params, \'page\', page > 1 ? String(page) : null)} />')
  })

  it('الكلمات بالعربي والفرنسي', () => {
    for (const dict of [ar, fr]) {
      for (const key of ['label', 'prev', 'next', 'showing', 'of'] as const) expect(dict.prospects.pages[key].length).toBeGreaterThan(1)
    }
  })
})

describe('الجدد في الأوّل (25/11/2026: «خلّي الجدد يطلعو الأوّلين»)', () => {
  const row = (ref: string, created_at: string) => ({ ref, created_at })

  it('الأحدث إضافةً يطلع في الأوّل', () => {
    const list = [row('PRS-0001', '2026-11-20T10:00:00.000+00:00'), row('PRS-0002', '2026-11-21T10:00:00.000+00:00'), row('PRS-0003', '2026-11-25T09:30:00.123456+00:00')]
    expect(newestFirst(list).map((x) => x.ref)).toEqual(['PRS-0003', 'PRS-0002', 'PRS-0001'])
  })

  it('نفس ملفّ الإكسيل (نفس الوقت) يقعد بترتيب الملفّ، والرقم يتقرا كرقم', () => {
    const at = '2026-11-25T22:00:00.000+00:00'
    const list = [row('PRS-10000', at), row('PRS-9999', at), row('PRS-0050', '2026-11-20T10:00:00.000+00:00'), row('PRS-9998', at)]
    expect(newestFirst(list).map((x) => x.ref)).toEqual(['PRS-9998', 'PRS-9999', 'PRS-10000', 'PRS-0050'])
  })

  it('ما يبدّلش القائمة الأصلية', () => {
    const list = [row('PRS-0001', '2026-11-20T10:00:00.000+00:00'), row('PRS-0002', '2026-11-21T10:00:00.000+00:00')]
    newestFirst(list)
    expect(list.map((x) => x.ref)).toEqual(['PRS-0001', 'PRS-0002'])
  })

  it('الصفحة ترتّب القائمة قبل ما تقسّمها لصفحات', () => {
    // V4: the rows come sorted (data.ts), the board cuts them into pages
    expect(DATA).toContain('return newestFirst(')
    expect(BOARD).toContain('const shown = view.shown.slice(')
  })
})
