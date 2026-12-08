import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { floatStatement, workerStatement } from '@/lib/sites'

const read = (p: string) => readFileSync(p, 'utf8')
const page = read('app/[locale]/admin/chantiers/[id]/kashf/page.tsx')
const site = read('app/[locale]/admin/chantiers/[id]/page.tsx')
const khlas = read('app/[locale]/admin/chantiers/[id]/khlas/page.tsx')
const day = read('components/SiteDay.tsx')

/**
 * «كشف حسابي» لرئيس الحظيرة (05/12/2026): عهدتو بالسطور (تسلّم، رجّع، صرف، عطى للخدّامة، الباقي) والفرقة من الأوّل
 * (الأيّام، المستحق، الأكونت، الخلاص، الباقي ليه) — بلا ما يقيّد بيدو.
 */
describe('«كشف حسابي» — الشاشة', () => {
  it('same door as «الخلاص»: sites.work + pay/validator/all on this site', () => {
    expect(page).toContain("requireStaff(locale, 'sites.work')")
    expect(page).toContain('if (!access || !(access.pay || access.validator || access.all)) notFound()')
  })

  it('the float is his own only (session.userId), never another holder', () => {
    expect(page).toContain('getFloatLedger(id, session.userId)')
    expect(page).toContain('floats.get(session.userId)')
    expect(page).not.toMatch(/getFloatHolders|personne=|searchParams/)
  })

  it('float totals go through floatStatement and the team through workerStatement up to today', () => {
    expect(page).toContain('floatStatement({')
    expect(page).toMatch(/workerStatement\(\s*ledger\.attendance\.filter\(\(l\) => l\.worker_id === w\.id\),\s*ledger\.payments\.filter\(\(x\) => x\.worker_id === w\.id\),\s*today,?\s*\)/)
  })

  it('has the float, the lines and the team table, printable', () => {
    for (const id of ['kashf-mine', 'kashf-mine-float', 'kashf-mine-given', 'kashf-mine-spent', 'kashf-mine-team', 'kashf-mine-table', 'kashf-mine-cards']) expect(page).toContain(`id="${id}"`)
    expect(page).toContain('print-doc')
    expect(page).toContain('<PrintButton')
  })

  it('every amount has its words', () => {
    const money = page.match(/formatMoney\(/g) ?? []
    const words = page.match(/<AmountWords /g) ?? []
    expect(money.length).toBeGreaterThan(0)
    expect(words.length).toBe(money.length)
  })

  it('no negative figure: the over-spent float and over-paid worker say it in words', () => {
    expect(page).toContain('money(Math.abs(fTotals.inHand))')
    expect(page).toContain('money(Math.abs(st.balance))')
    expect(page).toContain('m.inHandOver')
    expect(page).toContain('p.over')
  })
})

describe('«كشف حسابي» — الأبواب', () => {
  it('a pill on the site page, a button on the float card, and a button on «الخلاص»', () => {
    expect(site).toContain('id="nav-kashf"')
    expect(site).toContain('href={`${page}/kashf`}')
    expect(site).toContain('statementHref={access.pay || access.validator || access.all ? `${page}/kashf` : null}')
    expect(day).toContain('id="ma-caisse-kashf"')
    // A5 «استوديو التصميم» (07/12/2026): الزرّ اللي في رأس «الخلاص» ولّى تبويب في المبدّل الموحّد (خلاص الفرقة · كشف الشاف · العهدة)
    expect(khlas).toContain('<ChefTabs locale={locale} siteId={id} on="khlas"')
    expect(page).toContain('<ChefTabs locale={locale} siteId={id} on="kashf"')
  })
})

describe('«كشف حسابي» — النصوص', () => {
  it('ar and fr have the same keys', () => {
    expect(Object.keys(ar.chantier.pay.mine).sort()).toEqual(Object.keys(fr.chantier.pay.mine).sort())
    expect(ar.chantier.pay.mine.title).toBe('كشف حسابي')
    expect(ar.chantier.pay.mine.paidWorkers).toBe('عطيت للخدّامة')
  })
})

describe('«كشف حسابي» — الحساب', () => {
  it('his example: float 500, gave a 20 advance, spent 30 → 450 in hand', () => {
    expect(floatStatement({ given: [500], returned: [], spent: [30], paidWorkers: [20] })).toEqual({ given: 500, returned: 0, spent: 30, paidWorkers: 20, inHand: 450 })
  })

  it('a worker: 3 validated days at 50, one waiting, 20 advance → 130 left, 1 day pending', () => {
    const line = (date: string, status: string) => ({ report_date: date, status, quantity: 1, amount: 50 })
    const st = workerStatement(
      [line('2026-12-01', 'validated'), line('2026-12-02', 'validated'), line('2026-12-03', 'validated'), line('2026-12-04', 'submitted')],
      [{ kind: 'advance', amount: 20, week_end: '2026-12-05', paid_on: '2026-12-02', cancelled: false }],
      '2026-12-05',
    )
    expect(st.quantity).toBe(3)
    expect(st.earned).toBe(150)
    expect(st.advances).toBe(20)
    expect(st.balance).toBe(130)
    expect(st.pendingQuantity).toBe(1)
  })
})
