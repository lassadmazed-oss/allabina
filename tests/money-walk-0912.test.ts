import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getDict } from '@/lib/i18n'
import { monthsText } from '@/lib/lbina-text'
import { proposedStart } from '@/lib/partners'
import { floatState } from '@/lib/sites'

/**
 * Money walk, end to end (manager 09/12/2026: every money path whole on :3302 — expense → analytics, request →
 * order → delivery → supplier payment, pack → invoice → paid → print, worksite advance and its return — and the
 * numbers agreeing wherever they show). Agent 4. One block per fix.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const plain = (s: string) => s.replace(/[⁦-⁩]/g, '')

describe('F1 · /admin/finances: «مصاريف الورشات (الشهر)» counts the worksites only', () => {
  it('the tile leaves out the general expenses (no project), like «المصاريف الحقيقية» under it', () => {
    const src = read('lib/esp-admin-queries.ts')
    const at = src.indexOf('export async function financeKpis(')
    const fn = src.slice(at, src.indexOf('\n}\n', at))
    expect(fn).toMatch(/from\('actual_expenses'\)[^\n]*\.is\('cancelled_at', null\)[^\n]*\.not\('project_id', 'is', null\)/)
  })
})

describe('F4 · pack invoices say «3 أشهر», never «3 شهراً»', () => {
  const files = [
    'components/PackInvoice.tsx',
    'components/PackProforma.tsx',
    'components/PartnerStatement.tsx',
    'app/[locale]/admin/factures/page.tsx',
    'app/[locale]/admin/abonnements/page.tsx',
    'app/[locale]/fournisseur/(portal)/abonnement/page.tsx',
  ]
  it('every month count goes through monthsText', () => {
    for (const f of files) {
      const src = read(f)
      expect(src, f).not.toMatch(/p\.monthsUnit/)
      expect(src, f).toMatch(/monthsText\(t\.lbina, /)
    }
  })
  it('one, three, twelve — Arabic and French', () => {
    const ar = getDict('ar').lbina
    const fr = getDict('fr').lbina
    expect(plain(monthsText(ar, 1))).toBe('شهر واحد')
    expect(plain(monthsText(ar, 3))).toBe('3 أشهر')
    expect(plain(monthsText(ar, 12))).toBe('12 شهر')
    expect(plain(monthsText(fr, 3))).toBe('3 mois')
  })
})

describe('F3 · a purchase request keeps the size: MAT-00012-D12 «حديد Ø12», not its parent', () => {
  it('the whole reference is read, the variant suffix included', () => {
    const src = read('lib/actions/purchases.ts')
    const at = src.indexOf('export async function addRequestItemAction(')
    const fn = src.slice(at, src.indexOf('\n}\n', at))
    const re = new RegExp(fn.match(/match\(\/(.+?)\/i\)/)![1], 'i')
    expect('MAT-00012-D12 — حديد Ø12'.match(re)?.[0]).toBe('MAT-00012-D12')
    expect('MAT-00001-TRAX — جرّار'.match(re)?.[0]).toBe('MAT-00001-TRAX')
    expect('MAT-00012 — حديد بناء محلزن'.match(re)?.[0]).toBe('MAT-00012')
  })
  it('a quote line too (pickMaterial in the estimates actions reads the same catalogue)', () => {
    const src = read('lib/actions/estimates.ts')
    const at = src.indexOf('async function pickMaterial(')
    const fn = src.slice(at, src.indexOf('\n}\n', at))
    const re = new RegExp(fn.match(/match\(\/(.+?)\/i\)/)![1], 'i')
    expect('MAT-00012-D12 — حديد Ø12'.match(re)?.[0]).toBe('MAT-00012-D12')
    expect('MAT-00012 — حديد بناء محلزن'.match(re)?.[0]).toBe('MAT-00012')
    expect(src).not.toMatch(/match\(\/MAT-\\d\{3,\}\/i\)/)
  })
})

describe('F2 · «بلا مشروع» greys the lot on the expense form', () => {
  it('the lot turns off and empties while «general» is picked, and looks it', () => {
    const form = read('components/ExpenseForm.tsx')
    expect(form).toContain('<OffWhen watch="exp-project" value="general" target="exp-lot" />')
    expect(form).toMatch(/id="exp-lot"[^>]*disabled:opacity-50!/)
    const off = read('components/admin/kit/OffWhen.tsx')
    expect(off.startsWith("'use client'")).toBe(true)
    expect(off).toContain('field.disabled = off')
    expect(off).toContain("if (off) field.value = ''")
  })
})

describe('F6 · an advance: «تسلّم» is what he received; what he gave back shows on its own', () => {
  it('600 received, 250 returned: received 600, returned 250, 350 left — as the account statement says', () => {
    expect(floatState([600], [], [], [250])).toEqual({ given: 600, returned: 250, spent: 0, pending: 0, left: 350 })
    expect(floatState([500], [120], [30], [50]).left).toBe(300)
    expect(floatState([100], [], []).returned).toBe(0)
  })
  it('getFloats hands the returns apart, and each place that shows «تسلّم» shows «رجّع» under it', () => {
    const q = read('lib/site-day-queries.ts')
    expect(q).toMatch(/returns\.filter\(\(r\) => r\.user_id === user\)\.map\(\(r\) => r\.amount\)\s*\)/)
    expect(q).not.toMatch(/-r\.amount/)
    expect(read('components/SiteDay.tsx').match(/state\.returned > 0/g)?.length).toBe(2)
    expect(read('app/[locale]/admin/projets/[id]/ahda/page.tsx')).toMatch(/s\.returned > 0[\s\S]{0,160}f\.returned/)
  })
  it('the words, Arabic and French (the statement’s own)', () => {
    expect(getDict('ar').chantier.float.returned).toBe('رجّع')
    expect(getDict('fr').chantier.float.returned).toBe('Rendu')
  })
})

describe('F8 · a renewal is proposed after the last pack still to run', () => {
  it('a queued pack counts: the default start is the latest end, not the running pack’s', () => {
    const card = read('components/PartnerPackCard.tsx')
    expect(card).toContain(".filter((s) => s.status === 'active' && s.ends_on > today)")
    expect(card).toContain('proposedStart(today, coveredUntil, ')
    expect(card).not.toContain('proposedStart(today, running?.ends_on')
  })
  it('proposedStart: a renewal waits, an upgrade starts today', () => {
    expect(proposedStart('2026-12-09', '2027-01-20', false)).toBe('2027-01-20')
    expect(proposedStart('2026-12-09', '2027-01-20', true)).toBe('2026-12-09')
  })
})

describe('F5 · a cancel with no reason says so in the page, in our words (not the browser’s English bubble)', () => {
  it('the four money cancel boxes carry FieldMessages, each form with an id of its own', () => {
    const cases = [
      ['app/[locale]/admin/commandes/[id]/page.tsx', 'pay-cancel-${p.id}'],
      ['components/PartnerPackCard.tsx', 'sub-cancel-${s.id}'],
      ['app/[locale]/admin/kashf/page.tsx', 'return-cancel-${r.id}'],
      ['components/SiteDay.tsx', 'advance-cancel-${a.id}'],
    ]
    for (const [file, id] of cases) {
      const src = read(file)
      const at = src.indexOf(`id={\`${id}\`}`)
      expect(at, file).toBeGreaterThan(-1)
      expect(src.slice(at, at + 700), file).toContain('<FieldMessages messages={{ reason: t.err.reason_required }} fallback={t.err.generic} />')
    }
  })
})
