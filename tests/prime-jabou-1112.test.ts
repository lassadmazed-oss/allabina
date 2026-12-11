import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { formatMoney } from '@/lib/format'
import { primeDict } from '@/lib/i18n/prime'
import { notificationLine, type NotificationRow } from '@/lib/notifications'
import { PRIME_DEFAULTS, quarterBoard, type PrimeRule, type QuarterPerson } from '@/lib/prime'

/**
 * البريم، القطعة 2 (11/12/2026، Saif: «ابنيها بالاقتراحات هذي»): «جابو» في بطاقة المشروع (حقّ العقد يبدّلها)، والسطور
 * اليدوية (المدير يزيدها، الموظّف ياخذ إشعار)، و«جابو» ياخذ على كلّ دفعات المشروع.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const MIGRATION = '20270427130000_prime_jabou.sql'
const SQL = read(`supabase/migrations/${MIGRATION}`)
const QUERIES = read('lib/prime-queries.ts')
const ACTIONS = read('lib/actions/prime.ts')
const PROJECTS = read('lib/actions/projects.ts')
const kinds = (file: string) => {
  const sql = read(`supabase/migrations/${file}`)
  const i = sql.indexOf('add constraint notifications_kind_check')
  return [...sql.slice(i, sql.indexOf('));', i)).matchAll(/'([^']+)'/g)].map((m) => m[1])
}
const row = (payload: NotificationRow['payload']): NotificationRow => ({
  id: 1,
  kind: 'prime_line_added',
  request_id: null,
  payload,
  link: '/admin/compte/prime?q=2027-Q1#prime-lines',
  read_at: null,
  created_at: '2027-02-11T08:00:00Z',
})

let n = 0
const rule = (over: Partial<PrimeRule>): PrimeRule => ({
  id: `r${++n}`,
  source: 'activity',
  to_jar: false,
  role_ar: 'المكتب الفنّي',
  role_fr: null,
  unit_ar: 'دراسة',
  unit_fr: null,
  note_ar: null,
  note_fr: null,
  rate_bp: null,
  tiers: [],
  amount_millimes: 25_000,
  counter: 'manual',
  active: true,
  sort: n * 10,
  ...over,
})
const STUDY = rule({ id: 'study', amount_millimes: 25_000 })
const COMPLEX = rule({ id: 'complex', unit_ar: 'دراسة معقّدة', amount_millimes: 50_000 })
const REPORT = rule({ id: 'report', role_ar: 'رئيس المشروع', unit_ar: 'رابور', amount_millimes: 5_000, counter: 'weekly_report' })
const person = (over: Partial<QuarterPerson>): QuarterPerson => ({ id: 'p', name: 'x', role: 'المكتب الفنّي', days: 90, money: {}, counts: {}, ...over })

describe('the migration', () => {
  it('«جابو» is a staff file on the project, emptied if the file goes', () => {
    expect(SQL).toContain('add column if not exists brought_by_staff uuid references staff_files (id) on delete set null')
  })

  it('a manual line: a quarter, a person, a rule, 1 to 999 units, a reason; removing it marks it, never deletes', () => {
    expect(SQL).toContain("quarter text not null check (quarter ~ '^[0-9]{4}-Q[1-4]$')")
    expect(SQL).toContain('staff_id uuid not null references staff_files (id) on delete cascade')
    expect(SQL).toContain('rule_id uuid not null references prime_rules (id)')
    expect(SQL).toContain('quantity integer not null check (quantity between 1 and 999)')
    expect(SQL).toContain('note text not null check (char_length(trim(note)) between 2 and 300)')
    expect(SQL).toContain('check ((removed_at is null) = (removed_by is null))')
    expect(SQL).toContain('alter table prime_lines enable row level security;')
    expect(SQL).not.toMatch(/create policy/i)
    expect(ACTIONS).toContain(".update({ removed_at: new Date().toISOString(), removed_by: actor.userId })")
    expect(ACTIONS).not.toMatch(/from\('prime_lines'\)\s*\.delete/)
  })

  it('the bell rule keeps every kind of the last one and adds prime_line_added', () => {
    expect(kinds(MIGRATION)).toEqual([...kinds('20270425090000_bitaqa_achats.sql'), 'prime_line_added'])
  })
})

describe('manual lines in the quarter', () => {
  it('each manual rule counts its own units: a study and a complex study never mix', () => {
    const tech = person({ manual: { study: 3, complex: 1 } })
    const q = quarterBoard([STUDY, COMPLEX, REPORT], PRIME_DEFAULTS, { people: [tech], totals: {} })
    expect(q.rows[0].total).toBe(3 * 25_000 + 50_000)
  })

  it('a line for a rule of another role counts nothing; a manual line never feeds an automatic counter', () => {
    const chief = person({ role: 'رئيس المشروع', manual: { study: 4, report: 9 }, counts: { weekly_report: 2 } })
    const q = quarterBoard([STUDY, COMPLEX, REPORT], PRIME_DEFAULTS, { people: [chief], totals: {} })
    expect(q.rows[0].total).toBe(2 * 5_000)
  })

  it('the counter reads only the lines of the quarter that are still there', () => {
    expect(QUERIES).toContain(".from('prime_lines')")
    expect(QUERIES).toContain(".eq('quarter', quarter)")
    expect(QUERIES).toContain(".is('removed_at', null)")
    expect(QUERIES).toContain('export async function getPrimeQuarter(\n  from: string,\n  to: string,\n  quarter: string,')
  })
})

describe('«جابو» in the counter', () => {
  it('the bringer takes on every payment of the project, under his role, once even if he is also a member', () => {
    expect(QUERIES).toContain("select('id, ref, contract_vat_rate, brought_by_staff')")
    expect(QUERIES).toContain('const takers = new Set<number>()')
    expect(QUERIES).toContain('const b = bringer ? byStaff.get(bringer) : undefined')
    expect(QUERIES).toContain('if (b !== undefined) takers.add(b)')
    // no first-year limit on construction: every client payment of the quarter counts
    const block = QUERIES.slice(QUERIES.indexOf('for (const [project, ht] of projectHt)'), QUERIES.indexOf('const seen = new Set<string>()'))
    expect(block).not.toMatch(/isFirstYear/)
  })
})

describe('who may do what', () => {
  it('«جابو» goes with the contract right; a form without the field leaves it as it is; it must be a staff file', () => {
    expect(PROJECTS).toContain("const broughtTouched = canContract && form.has('brought_by_staff')")
    expect(PROJECTS).toContain("...(broughtTouched ? { brought_by_staff: broughtBy } : {}),")
    expect(PROJECTS).toContain(".from('staff_files').select('id').eq('id', broughtBy)")
  })

  it('adding and removing a line needs the right to change the bonus rules; both are logged', () => {
    const add = ACTIONS.slice(ACTIONS.indexOf('export async function addPrimeLineAction'), ACTIONS.indexOf('export async function removePrimeLineAction'))
    const remove = ACTIONS.slice(ACTIONS.indexOf('export async function removePrimeLineAction'))
    expect(add).toContain("await requireStaff(locale, 'staff.manage')")
    expect(remove).toContain("await requireStaff(locale, 'staff.manage')")
    expect(add).toContain("await audit(actor, 'prime.line_add', 'prime_line'")
    expect(remove).toContain("await audit(actor, 'prime.line_remove', 'prime_line'")
  })

  it('only an active manual rule of the person’s own role; the employee gets a notification that opens «بريمي»', () => {
    const add = ACTIONS.slice(ACTIONS.indexOf('export async function addPrimeLineAction'), ACTIONS.indexOf('export async function removePrimeLineAction'))
    expect(add).toContain("if (!r || !r.active || r.source !== 'activity' || r.counter !== 'manual') return fail('line_rule')")
    expect(add).toContain("if (!role || role !== r.role_ar) return fail('line_role')")
    expect(add).toContain("'prime_line_added',")
    expect(add).toContain('`/admin/compte/prime?q=${quarter.key}#prime-lines`')
  })
})

describe('the words', () => {
  it('the notification says what, how many, how much and why', () => {
    const p = { unit: 'دراسة ولّا مخطّطات مقبولة', unit_fr: 'Étude ou plans acceptés', quantity: 2, amount: 50, note: 'فيلا سوسة' }
    expect(notificationLine(row(p), ar, 'ar').text).toBe(`تزادلك في البريم: دراسة ولّا مخطّطات مقبولة × 2 (${formatMoney(50, 'ar')}) · «فيلا سوسة»`)
    expect(notificationLine(row(p), fr, 'fr').text).toContain('Ajouté à votre prime: Étude ou plans acceptés × 2')
  })

  it('every new text exists in Arabic and French, and French keeps its thin space before « : »', () => {
    const keys = ['linesTitle', 'linesHint', 'linesEmpty', 'addLine', 'newLine', 'linePerson', 'lineRule', 'lineQuantity', 'lineNote', 'lineProject', 'lineRemove', 'lineBy', 'lineUnits', 'noManualRules', 'mineLines'] as const
    for (const locale of ['ar', 'fr'] as const) {
      const d = primeDict(locale)
      for (const k of keys) expect(d[k], `${locale} ${k}`).toBeTruthy()
      for (const k of ['line_person', 'line_rule', 'line_role', 'line_quantity', 'line_note', 'line_gone'] as const) expect(d.err[k], `${locale} ${k}`).toBeTruthy()
    }
    const f = primeDict('fr')
    for (const text of [f.linesHint, f.lineNoteHint, f.noManualRules]) expect(text).not.toMatch(/ [:;?!]/)
    expect(ar.projects.broughtBy).toBe('شكون جاب الحريف؟')
    expect(fr.projects.broughtBy).toBe('Qui a apporté le client ?')
  })
})
