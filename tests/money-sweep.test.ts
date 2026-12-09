import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DB_FLASH_CODES, dbFlash } from '@/lib/db-flash'
import { getDict } from '@/lib/i18n'

/**
 * Money pages, action sweep (owner 09/12/2026: «adding expenses doesn't work at all in the admin; some options also
 * don't work; the user experience is so bad»; manager: sweep every button of the money pages, fix the expenses form,
 * every flash says what happened). Agent 4.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const EXPENSES = read('lib/actions/expenses.ts')
const PURCHASES = read('lib/actions/purchases.ts')
const KASHF = read('lib/actions/kashf.ts')
const ADS = read('lib/actions/ads.ts')
const PARTNERS = read('lib/actions/partners.ts')
const FORM = read('components/ExpenseForm.tsx')
const LEDGER = read('app/[locale]/admin/depenses/page.tsx')
const MIGRATION = read('supabase/migrations/20270413150000_v4_general_expenses.sql')
/** one top-level function, up to its closing brace at the start of a line */
const body = (src: string, fn: string) => {
  const at = src.indexOf(`export async function ${fn}(`)
  expect(at, fn).toBeGreaterThan(-1)
  return src.slice(at, src.indexOf('\n}\n', at) + 2)
}

describe('general expenses «بلا مشروع (مصاريف عامّة)»', () => {
  it('the database allows an expense with no project, with no lot and never for an invoice payment', () => {
    expect(MIGRATION).toContain('alter table actual_expenses alter column project_id drop not null;')
    expect(MIGRATION).toContain('check (project_id is not null or work_category_id is null)')
    expect(MIGRATION).toContain('check (project_id is not null or payment_id is null)')
    // money stays immutable: the migration changes no row and leaves the guard alone
    const sql = MIGRATION.replace(/^--.*$/gm, '')
    expect(sql).not.toMatch(/\bupdate actual_expenses\b|\bdelete from\b|money_guard/)
  })

  it('the action records it with no project and no lot, and says so when the database is not migrated yet', () => {
    const record = body(EXPENSES, 'recordExpenseAction')
    expect(record).toContain("const general = str(form, 'project_id') === GENERAL")
    expect(record).toContain("const lotId = general ? '' : str(form, 'work_category_id')")
    expect(record).toContain("if (!general && !isUuid(projectId)) redirect(withFlash(page, 'err', 'project_required'))")
    expect(record).toContain('project_id: general ? null : projectId,')
    expect(record).toContain("general && error?.code === '23502' ? 'expense_general_unavailable' : dbFlash('expenses', error)")
    expect(EXPENSES).toContain("const GENERAL = 'general'")
  })

  it('the form asks what, how much, when, then which project; «بلا مشروع» is the first choice', () => {
    const order = ['name="label"', 'name="kind"', 'name="amount"', 'name="amount_basis"', 'name="vat_rate"', 'name="expense_date"', 'name="project_id"', 'name="work_category_id"', 'name="payee"', 'name="source"']
    const at = order.map((s) => FORM.indexOf(s))
    expect(at.every((i) => i > 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(FORM).toMatch(/<option value="" disabled>\s*\{x\.pickProject\}\s*<\/option>\s*<option value="general">\{x\.generalProject\}<\/option>/)
    // the payee and the voucher fold behind one line
    expect(FORM).toMatch(/<details id="exp-more" className="ak-fold[^"]*">[\s\S]*name="payee"[\s\S]*name="source"[\s\S]*<\/details>/)
  })
})

describe('the ledger (/admin/depenses)', () => {
  it('«سجّل مصروفاً» sits at the top, in the head', () => {
    expect(LEDGER).toMatch(/<PageHead\s+title=\{t\.expenses\.title\}\s+action=\{\s*canExpense \? \(\s*<Btn sheet=\{NEW_SHEET\}/)
  })

  it('the new line comes back first, highlighted, with a «new» badge', () => {
    expect(EXPENSES).toContain("redirect(withNew(withFlash(page, 'ok', 'expense_recorded'), data.id))")
    expect(LEDGER).toContain('const rows = fresh ? [...listed.filter((r) => r.id === fresh), ...listed.filter((r) => r.id !== fresh)] : listed')
    expect(LEDGER).toContain("tone: e.cancelled_at ? ('dim' as const) : e.id === fresh ? ('gold' as const) : undefined,")
    expect(LEDGER).toContain('<Pill tone="gold">{t.expenses.newBadge}</Pill>')
  })

  it('a filter for the general expenses, and a general line says so instead of a project link', () => {
    expect(LEDGER).toContain("if (general) query = query.is('project_id', null)")
    expect(LEDGER).toContain('<option value="general">{t.expenses.generalShort}</option>')
    expect(LEDGER).toMatch(/project: e\.project_id \? \(\s*<Link/)
  })

  it('a direct expense is cancelled from the ledger itself, with its reason; a failed cancel reopens its sheet', () => {
    expect(LEDGER).toContain('const cancellable = (r: Row) => canCancel && !r.cancelled_at && !r.payment_id')
    expect(LEDGER).toContain('<form id="expense-cancel-form" action={cancelExpenseAction} className="grid gap-3">')
    expect(LEDGER).toContain('<input type="hidden" name="back" value={`${here}?cancel=${toCancel.id}`} />')
    expect(LEDGER).toContain('defaultOpen={!!sp.err && !toCancel}')
    // the action accepts that way back, and nothing else of the query
    expect(EXPENSES).toContain('(\\?(tab=[a-z]+|cancel=[0-9a-f-]{36}))?')
  })
})

describe('every flash says what happened', () => {
  it('no bare «generic» left in the money actions: a database refusal is named (and logged)', () => {
    for (const src of [EXPENSES, PURCHASES, KASHF, ADS]) {
      expect(src).not.toContain("'generic'")
      expect(src).toContain("import { dbFlash } from '@/lib/db-flash'")
    }
    for (const fn of ['savePackAction', 'createPackAction', 'savePackSettingsAction', 'markPackInvoicePaidAction', 'cancelPackInvoiceAction']) {
      expect(body(PARTNERS, fn)).not.toContain("'generic'")
    }
  })

  it('Postgres codes become words', () => {
    expect(dbFlash('t', { code: '23505' })).toBe('db_duplicate')
    expect(dbFlash('t', { code: '23503' })).toBe('db_missing')
    expect(dbFlash('t', { code: '23514' })).toBe('db_invalid')
    expect(dbFlash('t', { code: 'P0001' })).toBe('db_locked')
    expect(dbFlash('t', null)).toBe('db_failed')
  })

  it('withdrawing or cancelling a request, cancelling an order, hiding an ad: each its own words', () => {
    expect(body(PURCHASES, 'moveRequestAction')).toContain("to === 'submitted' ? 'request_submitted' : to === 'draft' ? 'request_withdrawn' : 'request_cancelled'")
    expect(body(PURCHASES, 'moveOrderAction')).toContain("to === 'sent' ? 'order_sent' : 'order_cancelled'")
    expect(body(ADS, 'setAdActiveAction')).toContain("active ? 'ad_shown' : 'ad_hidden'")
  })

  it('every new code has its text in Arabic and in French', () => {
    for (const locale of ['ar', 'fr'] as const) {
      const t = getDict(locale) as unknown as { msg: Record<string, string>; err: Record<string, string>; expenses: Record<string, unknown> }
      for (const code of [...DB_FLASH_CODES, 'expense_general_unavailable']) expect(t.err[code], `${locale} err ${code}`).toBeTruthy()
      for (const code of ['request_withdrawn', 'request_cancelled', 'order_cancelled', 'ad_hidden', 'ad_shown', 'expense_recorded', 'cancelled']) expect(t.msg[code], `${locale} msg ${code}`).toBeTruthy()
      for (const key of ['generalProject', 'generalShort', 'generalHint', 'pickProject', 'whatPh', 'more', 'newBadge', 'cancelTitle', 'cancelHint']) expect(t.expenses[key], `${locale} expenses.${key}`).toBeTruthy()
    }
  })
})

describe('the expense form never fails silently (owner 09/12: «adding expenses doesn’t work at all»)', () => {
  const FORM = read('components/ExpenseForm.tsx')
  const FM = read('components/admin/kit/FieldMessages.tsx')

  it('a stopped form writes its message under the field, opens the fold and takes the cursor there', () => {
    expect(FM).toContain("form.addEventListener('invalid', onInvalid, true)")
    expect(FM).toContain('event.preventDefault()')
    expect(FM).toContain('details.open = true')
    expect(FM).toContain("note.setAttribute('role', 'alert')")
    expect(FM).toContain('field.focus()')
    // and goes once the field is right
    expect(FM).toMatch(/if \(!field\.name \|\| !field\.(?:checkValidity\(\)|validity\.valid)\) return\s*document\.getElementById\(idOf\(field\.name\)\)\?\.remove\(\)/)
  })

  it('the expense form and its cancel sheet both carry it, with a message for each required field', () => {
    expect(FORM).toContain('<FieldMessages messages={x.need} fallback={x.needAny} />')
    expect(read('app/[locale]/admin/depenses/page.tsx')).toContain('<FieldMessages messages={{ reason: t.err.reason_required }} fallback={t.expenses.needAny} />')
    for (const name of ['label', 'amount', 'vat_rate', 'expense_date', 'project_id']) expect(FORM, name).toMatch(new RegExp(`name="${name}"[^>]*required`))
    for (const locale of ['ar', 'fr'] as const) {
      const x = getDict(locale).expenses as unknown as Record<string, unknown> & { need: Record<string, string> }
      for (const name of ['label', 'amount', 'vat_rate', 'expense_date', 'project_id']) expect(x.need[name], `${locale} need.${name}`).toBeTruthy()
      expect(x.needAny, `${locale} needAny`).toBeTruthy()
      expect(x.noProject, `${locale} noProject`).toBeTruthy()
    }
  })

  it('an amount the action would refuse is stopped in the page, with its message', () => {
    expect(FORM).toMatch(/id="exp-amount" name="amount"[^>]*pattern="/)
    expect(FORM).toMatch(/id="exp-vat" name="vat_rate"[^>]*pattern="/)
  })

  it('no open project: the form says so and gives the ways out (general expense, or the files door)', () => {
    expect(FORM).toMatch(/\(projects \?\? \[\]\)\.length === 0 \?[\s\S]*\{x\.noProject\}[\s\S]*href=\{`\/\$\{locale\}\/admin\/projets`\}/)
  })

  it('the office payment of the account statement starts on cash', () => {
    expect(read('app/[locale]/admin/kashf/page.tsx')).toContain('<select id="kp-method" name="method" defaultValue="especes"')
  })
})
