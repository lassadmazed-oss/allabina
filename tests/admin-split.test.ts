import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { partnerDoors } from '@/lib/esp-partenaire'
import { ar } from '@/lib/i18n/ar'
import { ep } from '@/lib/i18n/esp-partenaire'
import { fr } from '@/lib/i18n/fr'
import { partnerSpaceOf } from '@/lib/partners'
import { PIPELINE_STAGES, TEAM_ACTION_STAGES, pipelineStage } from '@/lib/pipeline'

/**
 * المرحلة 3 من خطّة 21/11/2026: «كلّ فونكسيون وحدها … المطالب وحدهم، الديفيات وحدهم، الردود على الديفيات
 * وحدهم»، لوحة تتبّع الحريف، إدارة «توصّلهم للنتيجة»، فضاء الشريك حسب مهنته، ولغة شركة تبني لا ملفّ سكن.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const LAYOUT = (read('app/[locale]/admin/layout.tsx') + read('lib/admin-nav.ts'))

describe('مرحلة الحريف تُقرأ ممّا هو موجود', () => {
  const at = (status: string, hasEstimate = false, lastOffer: string | null = null) => pipelineStage({ status, hasEstimate, lastOffer })

  it('الأسبقية: الورشة، ثمّ جواب الحريف، ثمّ العرض، ثمّ الديفي، ثمّ الدراسة', () => {
    expect(at('new')).toBe('new')
    expect(at('under_study')).toBe('study')
    expect(at('pending_decision', true)).toBe('devis')
    expect(at('under_study', true, 'sent')).toBe('offer_sent')
    expect(at('under_study', true, 'accepted')).toBe('accepted')
    expect(at('under_study', true, 'declined')).toBe('remarks')
    expect(at('in_progress', true, 'accepted')).toBe('site')
    expect(at('completed', true, 'accepted')).toBe('done')
    expect(at('refused', true, 'declined')).toBe('closed')
    // عرض مسحوب ولّا معوَّض: يرجع للديفي
    expect(at('under_study', true, 'withdrawn')).toBe('devis')
  })

  it('المراحل اللي تستنّى الفريق: مطلب جديد، قبل العرض، عندو ملاحظات', () => {
    expect([...TEAM_ACTION_STAGES]).toEqual(['new', 'accepted', 'remarks'])
    for (const s of [...PIPELINE_STAGES, 'closed'] as const) {
      expect(ar.pipeline.stages[s], s).toBeTruthy()
      expect(fr.pipeline.stages[s], s).toBeTruthy()
      expect(ar.pipeline.todo[s], s).toBeTruthy()
    }
  })
})

describe('الإدارة مقسومة', () => {
  it('القائمة ستّ مجموعات بعناوينها؛ «المشاريع» بعد اللوحة (ملفّ المشروع، 26/11/2026)، ثمّ الحرفاء: المتابعة، المطالب، العروض وأجوبتها', () => {
    for (const g of ['clients', 'study', 'works', 'partners', 'catalog', 'settings'] as const) {
      expect(ar.nav.groups[g]).toBeTruthy()
      expect(fr.nav.groups[g]).toBeTruthy()
    }
    const order = ['/projets`', '/suivi`', '/demandes`', '/reponses`', '/clients`', '/devis`', '/chantiers`', '/fournisseurs`', '/materiaux`', '/utilisateurs`'].map((p) => LAYOUT.indexOf(p))
    for (const i of order) expect(i).toBeGreaterThan(0)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(LAYOUT).toContain('group: g.clients')
    expect(read('components/NavLinks.tsx')).toContain('const heading = item.group && item.group !== items[index - 1]?.group ? item.group : null')
  })

  it('الصفحتان الجديدتان: متابعة الحرفاء والعروض وأجوبتها، بصلاحية الحرفاء', () => {
    expect(read('app/[locale]/admin/suivi/page.tsx')).toContain("await requireStaff(locale, 'citizens.read')")
    expect(read('app/[locale]/admin/reponses/page.tsx')).toContain("await requireStaff(locale, 'citizens.read')")
  })

  it('«اليوم» (V3، 02/12/2026): قائمة العمل فوق، والأرقام تحت مطويّة؛ والحرفاء والشركاء فيها', () => {
    // F6 (07/12): the list and the fold are drawn by components/admin/today/Now.tsx
    const page = read('components/admin/today/Now.tsx')
    const queue = read('lib/today-queue.ts')
    expect(page.indexOf('id="today-list"')).toBeGreaterThan(0)
    expect(page.indexOf('id="today-list"')).toBeLessThan(page.indexOf('id="today-numbers"'))
    // live A1's three counters (07/12/2026) are kept, inside the fold (merge of origin/v1: order F keeps one list on top)
    const today = read('app/[locale]/admin/page.tsx')
    expect(today).toContain('<div id="today-kpis">')
    expect(today).toContain('{kpis}')
    for (const k of ['todoNew', 'todoAccepted', 'todoRemarks', 'todoPacks', 'todoPros', 'todoAds', 'todoArticles', 'todoModels']) {
      expect(queue, k).toContain(`d.${k},`)
      expect((ar.dashboard as Record<string, string>)[k], k).toBeTruthy()
      expect((fr.dashboard as Record<string, string>)[k], k).toBeTruthy()
    }
  })
})

describe('فضاء الشريك حسب مهنته', () => {
  it('المزوّد، المعماري، البنك', () => {
    expect(partnerSpaceOf('materiaux')).toBe('supplier')
    expect(partnerSpaceOf('architecte')).toBe('architect')
    expect(partnerSpaceOf('architecteinterieur')).toBe('architect')
    expect(partnerSpaceOf('banque')).toBe('bank')
    expect(partnerSpaceOf(null)).toBe('supplier')
  })

  it('طلبات الأسعار والطلبيات والمنتجات للمزوّد وحده', () => {
    const layout = read('app/[locale]/fournisseur/(portal)/layout.tsx')
    // V4 (07/12/2026): five doors; the catalogue door is the supplier's, team quotes and orders are tabs of «Requests»
    expect(layout).toMatch(/space === 'supplier'\s+\? \{ href: `\$\{base\}\/articles`/)
    expect(read('components/espaces/partner/RequestsTabs.tsx')).toMatch(/kind === 'supplier'\s+\? \[\s+\{ href: `\$\{base\}\/demandes`/)
    expect(layout).toContain("spaceLabel={space === 'bank' ? n.bankSpace : space === 'architect' ? n.architectSpace : n.supplierSpace}")
    // compact (07/12 night): Today no longer repeats the doors' numbers (items x/y lives on the supplier's door)
    expect(read('app/[locale]/fournisseur/(portal)/page.tsx')).not.toContain('partner-stats')
    // live P1–P5 (07/12/2026): the same rule in lib/esp-partenaire.ts — price requests and items for the supplier only
    const counters = { completion: 50, items: { count: 1, max: 10 }, requests: 0 }
    const hrefs = (space: 'supplier' | 'architect' | 'bank', trade: string) => partnerDoors('/ar/fournisseur', space, trade, counters, ep('ar')).map((x) => x.href)
    expect(hrefs('supplier', 'fournisseur')).toEqual(expect.arrayContaining(['/ar/fournisseur/demandes', '/ar/fournisseur/articles']))
    expect(hrefs('architect', 'architecte')).not.toContain('/ar/fournisseur/demandes')
    expect(hrefs('architect', 'architecte')).not.toContain('/ar/fournisseur/articles')
    expect(hrefs('bank', 'banque')).not.toContain('/ar/fournisseur/articles')
  })
})

describe('لغة شركة تبني', () => {
  it('لا «مطلب سكن» ولا «مواطن» في القاموس العربي، ولا «citoyen» في الفرنسي', () => {
    const arSrc = read('lib/i18n/ar.ts')
    expect(arSrc).not.toMatch(/مطلب سكن|مطالب السكن|مواطن/)
    expect(read('lib/i18n/fr.ts')).not.toMatch(/[Cc]itoyen|demande de logement/i)
    // الشعار هو اسم الموقع (05/12/2026)
    // سيف 19/12/2026: اسم الموقع «نبني للحياة»
    expect(ar.tagline).toBe('نبني للحياة')
  })

  it('«كيف تشتغل» نفس الخطوات السبع متاع «ابدأ مشروعك»', () => {
    expect(read('components/Steps.tsx')).toContain('t.journey.how.map(')
    expect(ar.journey.how).toHaveLength(7)
  })

  it('حالات المطلب بأسمائها الجديدة، والقاعدة ما تبدّلتش', () => {
    expect(ar.requests.status.accepted_conditional).toBe('مقبول')
    expect(ar.requests.status.refused).toBe('ما تمّش')
    expect(ar.requests.status.completed).toBe('تسلّم')
  })
})
