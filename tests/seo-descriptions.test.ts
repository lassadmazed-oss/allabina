import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import {
  DESCRIPTION_MAX,
  PUBLIC_PATHS,
  articleDescription,
  clipDescription,
  composeDescription,
  methodDescription,
  modelDescription,
  partnerDescription,
  seoFor,
} from '@/lib/seo'

/**
 * نشرة Google — أوديت allabina.site (04/12/2026), «ابدا بنشرة Google»:
 * - 135 صفحة تفاصيل في كلّ لغة كانت تاخذ نفس الوصف العامّ؛
 * - 140 وصف أطول من 160 حرف؛
 * - /simulateur في الـ sitemap وهو يحوّل؛
 * - /favicon.ico 404 بصفحة 261 كيلو (العناوين الأخرى برّا /ar و/fr: الـ layout متاع اللغة يرمي 404 وNext يعطي
 *   صفحة الخطأ متاعو — global-not-found ما يخدمش عليهم، فما تبدّلوش هنا).
 */
const read = (path: string) => readFileSync(path, 'utf8')
const len = (s: string) => [...s].length
const long = 'كلمة '.repeat(80)

describe('الوصف يتقصّ على كلمة', () => {
  it('القصير يرجع كيف ما هو، بلا فراغات زايدة', () => {
    expect(clipDescription('  دار   بمساحة 120 م²  ')).toBe('دار بمساحة 120 م²')
    expect(clipDescription(null)).toBe('')
  })

  it('الطويل ما يفوتش الحدّ، ويوفى بـ«…» على كلمة كاملة', () => {
    const out = clipDescription(long)
    expect(len(out)).toBeLessThanOrEqual(DESCRIPTION_MAX)
    expect(out.endsWith('كلمة…')).toBe(true)
  })

  it('الرأس والدعوة يقعدو، والنصّ ياخذ اللي يقعد', () => {
    const out = composeDescription('رأس', long, 'اطلب ديفي.')
    expect(out.startsWith('رأس. ')).toBe(true)
    expect(out.endsWith(' اطلب ديفي.')).toBe(true)
    expect(len(out)).toBeLessThanOrEqual(DESCRIPTION_MAX)
    expect(composeDescription('رأس', '', 'اطلب ديفي.')).toBe('رأس. اطلب ديفي.')
    expect(composeDescription('رأس', 'نصّ قصير', '')).toBe('رأس. نصّ قصير.')
  })

  it('رأس أطول من الحدّ يتقصّ وحدو', () => {
    expect(len(composeDescription(long, 'نصّ', 'دعوة.'))).toBeLessThanOrEqual(DESCRIPTION_MAX)
  })
})

describe('كلّ صفحة تفاصيل توصف روحها', () => {
  for (const [locale, t] of [['ar', ar], ['fr', fr]] as const) {
    const d = t.seo.detail
    it(`${locale}: النموذج — النوع، المساحة، بيوت النوم والدعوة`, () => {
      const out = modelDescription(d, { title: 'Villa 300', type: t.requests.types.villa, area: '300', bedrooms: 4, summary: long })
      expect(out).toContain('Villa 300 — ')
      expect(out).toContain(t.requests.types.villa)
      expect(out).toContain('300')
      expect(out).toContain('4')
      expect(out.endsWith(d.cta)).toBe(true)
      expect(len(out)).toBeLessThanOrEqual(DESCRIPTION_MAX)
    })
    it(`${locale}: القطعة — الصنف والشركة، بلا ثمن`, () => {
      const out = articleDescription(d, { name: 'Article', category: 'Peinture', company: 'Société', description: long })
      expect(out).toContain('Peinture')
      expect(out).toContain('Société')
      expect(out.endsWith(d.cta)).toBe(true)
      expect(len(out)).toBeLessThanOrEqual(DESCRIPTION_MAX)
      expect(articleDescription(d, { name: 'Article', category: null, company: 'Société', description: null })).toContain('Société')
    })
    it(`${locale}: الشريك — المهنة والولاية`, () => {
      const out = partnerDescription(d, { company: 'Société', trade: t.partners.trades.architecte, place: 'Sfax', tagline: long })
      expect(out).toContain(t.partners.trades.architecte)
      expect(out).toContain('Sfax')
      expect(len(out)).toBeLessThanOrEqual(DESCRIPTION_MAX)
      expect(partnerDescription(d, { company: 'Société', trade: 'X', place: null, tagline: null })).toBe(`Société — X. ${d.cta}`)
    })
  }

  it('طريقة البناء: اسمها ومبدأها', () => {
    expect(methodDescription('البناء بالبلوك', 'بلوك يتركّب فوق بعضو')).toBe('البناء بالبلوك. بلوك يتركّب فوق بعضو.')
  })

  it('الصفحات تنادي الأوصاف، بلا ثمن', () => {
    const pages = {
      'app/[locale]/modeles/[slug]/page.tsx': 'modelDescription(t.seo.detail',
      'app/[locale]/choix/[ref]/page.tsx': 'articleDescription(t.seo.detail',
      'app/[locale]/partenaires/[ref]/page.tsx': 'partnerDescription(t.seo.detail',
      'app/[locale]/methodes/[code]/page.tsx': 'methodDescription(',
      'app/[locale]/realisations/[slug]/page.tsx': 'clipDescription(',
    }
    for (const [file, call] of Object.entries(pages)) {
      const meta = read(file).split('export async function generateMetadata')[1].split('export default')[0]
      expect(meta, file).toContain(call)
      expect(meta, file).not.toMatch(/price|formatMoney/)
    }
  })
})

describe('الأوصاف الثابتة ما تفوتش الحدّ', () => {
  for (const [locale, t] of [['ar', ar], ['fr', fr]] as const) {
    it(`${locale}: default وseo.pages`, () => {
      expect(len(t.seo.default), 'default').toBeLessThanOrEqual(DESCRIPTION_MAX)
      for (const [path, text] of Object.entries(t.seo.pages)) expect(len(text), path).toBeLessThanOrEqual(DESCRIPTION_MAX)
    })
  }

  it('الصفحات اللي كانت تحطّ مقدّمتها وصفاً ترجع لـ seo.pages', () => {
    for (const page of ['architectes', 'confidentialite', 'contact', 'financement', 'methodes', 'pro', 'professionnels', 'publicite', 'realisations']) {
      const meta = read(`app/[locale]/${page}/page.tsx`).split('export default')[0]
      expect(meta, page).not.toContain('description:')
      expect(fr.seo.pages, page).toHaveProperty(`/${page}`)
    }
  })

  it('og:description يتورّث من وصف الصفحة (ما يتكتبش في التخطيط)', () => {
    const meta = seoFor('ar', '/ar/modeles/villa', ar)
    expect(meta.description).toBe(ar.seo.default)
    expect((meta.openGraph as { description?: string }).description).toBeUndefined()
  })
})

describe('الـ sitemap والـ favicon', () => {
  it('/simulateur موش في الـ sitemap، ويحوّل دائماً', () => {
    expect(PUBLIC_PATHS as readonly string[]).not.toContain('/simulateur')
    expect(read('app/sitemap.ts')).not.toContain("'/simulateur'")
    expect(read('app/[locale]/simulateur/simulateur-view.tsx')).toContain('permanentRedirect(start)')
  })

  it('/favicon.ico موجود (ICO باللي فيه 3 قياسات)', () => {
    const ico = readFileSync('app/favicon.ico')
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([0, 1, 3])
  })
})

describe('علامات الاتّجاه', () => {
  it('⁦120⁩ متاع formatQuantity يولّي 120 في الوصف', () => {
    expect(clipDescription('دار بمساحة \u2066120\u2069 م²')).toBe('دار بمساحة 120 م²')
  })
})
