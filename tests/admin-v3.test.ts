import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DOORS, DOOR_HOME, TOOL_GROUPS, adminSegment, doorOf, longestMatch, normalizeSearch, toolGroupOf } from '@/lib/admin-doors'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * الإدارة V3 (النموذج AL_LABINA_Administration_V3، صاحب المشروع، 02/12/2026: «عملها من الكل»): خمسة أبواب، كلّ صفحة
 * تتبع باب بأوّل كلمة في مسارها، والروابط ما تتبدّلش.
 */
const read = (file: string) => readFileSync(file, 'utf8')

describe('الأبواب الخمسة', () => {
  it('كلّ صفحة تتبع بابها، واللي موش معروف للأدوات', () => {
    expect(adminSegment('/ar/admin')).toBe('')
    expect(adminSegment('/fr/admin/projets/x')).toBe('projets')
    expect(adminSegment('/ar/citoyen')).toBeNull()
    expect(doorOf('/ar/admin')).toBe('today')
    expect(doorOf('/ar/admin/notifications')).toBe('today')
    expect(doorOf('/ar/admin/metres/abc')).toBe('files')
    expect(doorOf('/ar/admin/devis/abc/offre')).toBe('files')
    expect(doorOf('/ar/admin/chantiers/abc/rapport/2026-12-02')).toBe('sites')
    expect(doorOf('/ar/admin/factures')).toBe('finance')
    expect(doorOf('/ar/admin/kashf')).toBe('finance')
    expect(doorOf('/ar/admin/materiaux')).toBe('tools')
    expect(doorOf('/ar/admin/page-jdida')).toBe('tools')
    expect(doorOf('/ar/fournisseur')).toBeNull()
  })

  it('صفحة الباب تتبع نفس الباب', () => {
    for (const d of DOORS) expect(doorOf(`/ar/admin${DOOR_HOME[d]}`), d).toBe(d)
  })

  it('الأدوات أربع مجموعات، وكلّ صفحة في مجموعة وحدة برك', () => {
    const all = TOOL_GROUPS.flatMap((g) => g.segments as readonly string[])
    expect(new Set(all).size).toBe(all.length)
    for (const seg of all) expect(doorOf(`/ar/admin/${seg}`), seg).toBe('tools')
    expect(toolGroupOf('/ar/admin/publications')).toBe('site')
    expect(toolGroupOf('/ar/admin/utilisateurs/x')).toBe('settings')
    for (const g of TOOL_GROUPS) for (const d of [ar, fr]) expect(d.admin3.tools.groups[g.key], g.key).toBeTruthy()
  })

  it('البحث بلا شكل ولا همزات، والرابط الأطول يغلب', () => {
    expect(normalizeSearch('  الصلاحيّات ')).toBe(normalizeSearch('الصلاحيات'))
    expect(normalizeSearch('أسعار')).toBe('اسعار')
    expect(normalizeSearch('Matériaux')).toBe('materiaux')
    const items = [{ href: '/ar/admin' }, { href: '/ar/admin/chantiers' }, { href: '/ar/admin/chantiers/x' }]
    expect(longestMatch('/ar/admin/chantiers/x/rapport', items)?.href).toBe('/ar/admin/chantiers/x')
    expect(longestMatch('/ar/admin/chantiersx', items)?.href).toBe('/ar/admin')
    expect(longestMatch('/fr/admin', items)).toBeNull()
  })
})

describe('باب «الحضائر» كيما النموذج', () => {
  const PAGE = read('app/[locale]/admin/chantiers/page.tsx')
  it('«في التنفيذ» و«بقية الملفات» بعددهم، والجارية أوّلاً كان فمّا', () => {
    expect(PAGE).toContain("const running = all.filter((s) => s.status === 'active')")
    expect(PAGE).toContain("sp.etat === 'autres' || (sp.etat !== 'en-cours' && running.length === 0) ? 'other' : 'active'")
    expect(PAGE).toContain('id="sites-tabs"')
    expect(PAGE).toContain('<Empty>{s3.empty}</Empty>')
    // المصادقة فوق تحسب الحضائر الكلّ، موش اللي في الخانة برك
    expect(PAGE).toContain('const waiting = validator ? all.filter((s) => s.toValidate > 0) : []')
  })
  it('«ملف المشروع» لمن يشوف الملفات برك', () => {
    expect(PAGE).toContain("const seesFiles = session.permissions.has('projects.read')")
    expect(PAGE.match(/\{seesFiles && \(/g)?.length).toBe(2)
  })
  it('النصوص بالعربي والفرنسي', () => {
    expect(ar.admin3.sites.active).toBe('في التنفيذ')
    expect(ar.admin3.sites.other).toBe('بقية الملفات')
    for (const d of [ar, fr]) for (const v of Object.values(d.admin3.sites)) expect(v.length).toBeGreaterThan(0)
  })
})

describe('«المالية»: شنوّة يلزم يتقبض', () => {
  const PAGE = read('app/[locale]/admin/finances/page.tsx')
  it('فواتير الباقات المبعوثة وما تخلّصتش، بالحروف، لمن يطّلع على الشركاء', () => {
    expect(PAGE).toContain("has('suppliers.read')\n      ? sb().from('pack_invoices').select('status, amount_ht, amount_vat, amount_ttc').eq('status', 'issued')")
    expect(PAGE).toContain('amount_ttc: Number(r.amount_ttc)')
    expect(PAGE).toContain('sub={<AmountWords amount={invoicesDue} locale={locale} />}')
    expect(PAGE).toContain('href={`${base}/factures?statut=issued`}')
    expect(ar.admin3.finance.invoicesDue).toBe('فواتير الباقات للقبض')
  })
})
