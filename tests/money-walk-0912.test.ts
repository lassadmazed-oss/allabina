import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getDict } from '@/lib/i18n'
import { monthsText } from '@/lib/lbina-text'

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
