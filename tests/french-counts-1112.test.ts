import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fillText, formatNumber } from '@/lib/format'
import { getDict } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { ep } from '@/lib/i18n/esp-partenaire'
import { expenseAnalytics, fillIn } from '@/lib/i18n/v4/expense-analytics'
import { fill } from '@/lib/lbina-text'

/**
 * Saif 11/12/2026 («اي ابدا»): the French counts, like the Arabic ones (tests/arabic-counts-1012.test.ts).
 * A token with no Arabic letter is French: 0 and 1 take the singular, 2 and more the plural —
 * `{n} {n|photo|photos}` → «1 photo», «2 photos». Before: «1 ouvriers sur 1 chantiers», «1 factures», «1 jours».
 */
const read = (p: string) => readFileSync(p, 'utf8')

describe('the French token', () => {
  it('0 and 1 singular, 2 and more plural, ∞ plural', () => {
    const t = '{n} {n|photo|photos}'
    expect([0, 1, 2, 3, 11, 1200].map((n) => fillText(t, { n }))).toEqual(['0 photo', '1 photo', '2 photos', '3 photos', '11 photos', '1200 photos'])
    expect(fillText(t, { n: '∞' })).toBe('∞ photos')
    expect(fillText('{n} {n|jour|jours}', { n: '1,5' })).toBe('1,5 jour')
    expect(fillText('{n} {n|jour|jours}', { n: '2,5' })).toBe('2,5 jours')
    expect(fillText(t, { n: formatNumber(1) })).toMatch(/1.* photo$/)
    expect(fillText(t, { n: formatNumber(1200) })).toMatch(/200.* photos$/)
    // the Arabic rule is untouched
    expect(fillText('{n} {n|تصويرة|تصاور}', { n: 2 })).toBe('2 تصويرة')
    expect(fillText('{n} {n|تصويرة|تصاور}', { n: 5 })).toBe('5 تصاور')
  })
})

describe('the French texts read right with 1', () => {
  const fr = getDict('fr')
  it('workers, invoices, users, results, photos, days…', () => {
    expect(fill(fr.v4admin.today.payWho, { w: 1, s: 1 })).toBe('1 ouvrier sur 1 chantier')
    expect(fill(fr.v4admin.today.payWho, { w: 12, s: 3 })).toBe('12 ouvriers sur 3 chantiers')
    expect(fill(espAdmin('fr').finance.kpiInvoicesCount, { n: 1 })).toBe('1 facture')
    expect(fill(espAdmin('fr').finance.teamUsers, { n: 1 })).toBe('1 utilisateur')
    expect(fill(espAdmin('fr').today.payWhy, { site: 'Sfax', n: 1, date: '12/12' })).toBe('Sfax · 1 ouvrier attend sa paie (12/12)')
    expect(fill(espAdmin('fr').today.payWhy, { site: 'Sfax', n: 4, date: '12/12' })).toBe('Sfax · 4 ouvriers attendent leur paie (12/12)')
    expect(fill(espAdmin('fr').today.partnersMore, { n: 1 })).toBe('1 autre partenaire à relancer')
    expect(fill(fr.v4espaces.cx.home.days, { n: 1 })).toBe('1 jour')
    expect(fill(fr.v4espaces.cx.home.photos, { n: 1 })).toBe('1 photo')
    expect(fill(fr.v4espaces.home.client.photos, { n: 1 })).toBe('1 nouvelle photo')
    expect(fill(fr.v4espaces.send.picksLeft, { n: 1 })).toBe('1 retiré du catalogue : il ne part pas.')
    expect(fill(fr.v4espaces.company.scopeLine, { c: 1, z: 2 })).toBe('1 famille · 2 zones de livraison')
    expect(fill(fr.notify.kinds.lead_replied_days, { n: 1 })).toBe('délai 1 jour')
    expect(fill(fr.lbina.booklet.unlockedValue, { n: 1, stages: 20 })).toBe('1 étape complète sur 20')
    expect(fill(ep('fr').req.itemsCount, { n: 1 })).toBe('1 ligne')
    expect(fill(ep('fr').req.waDays, { days: 1 })).toBe(', délai 1 jour')
    expect(fill(ep('fr').items.quotaFree, { x: 1 })).toBe('1 article')
    expect(fillIn(expenseAnalytics('fr').others, { n: 1 })).toBe('et 1 autre')
  })

  it('the one caller that used .replace now fills the token', () => {
    expect(read('components/espaces/client/SendPicks.tsx')).toContain('{fillText(s.picksLeft, { n: formatNumber(picks.left) })}')
  })
})

describe('guard: no new «{n} + plural noun» in the French texts', () => {
  const NOUNS = [
    'photos', 'articles', 'projets', 'jours', 'factures', 'utilisateurs', 'résultats', 'places', 'familles', 'zones', 'chambres',
    'étapes', 'ouvriers', 'chantiers', 'lignes', 'nouvelles', 'autres', 'partenaires', 'publiés', 'retirés', 'proches', 'modèles',
    'demandes', 'entreprises', 'agences', 'documents', 'pièces', 'clients', 'semaines', 'heures', 'minutes', 'vidéos', 'offres',
  ]
  // {stages} is always 20; a limit or a fixed number never 1; lines that already pick their form in code
  const ALLOWED = new Set(['stages', 'total', 'list'])
  const ALLOWED_LINES = [/^\s*(one|two|few|many): '/, /\{ one: '\{n\} /, /upsellTitle: /, /atOnce: /, /≈ \{n\} éléments/, /\{m\} éléments/, /deckBody: /]
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const p = join(dir, name)
      return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : []
    })
  const re = new RegExp(String.raw`(?<!\$)\{(\w+)\}[\s\u00A0\u202F]+(?:sur[\s\u00A0\u202F]+\{(\w+)\}[\s\u00A0\u202F]+|/[\s\u00A0\u202F]+\{(\w+)\}[\s\u00A0\u202F]+)?(?:\w+[\s\u00A0\u202F]+)?(${NOUNS.join('|')})\b`, 'g')

  it('every French number before a counted noun goes through {n|singular|plural}', () => {
    const bad: string[] = []
    for (const f of files('lib/i18n')) {
      if (/[\\/]ar\.ts$/.test(f)) continue
      read(f).split('\n').forEach((line, i) => {
        if (/[\u0600-\u06FF]/.test(line) || ALLOWED_LINES.some((r) => r.test(line))) return
        for (const m of line.matchAll(re)) {
          const counted = m[2] ?? m[3] ?? m[1]
          if (!ALLOWED.has(counted)) bad.push(`${f}:${i + 1} ${m[0]}`)
        }
      })
    }
    expect(bad).toEqual([])
  })
})
