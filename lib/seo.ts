import type { Metadata } from 'next'
import { COMPANY, OFFICES } from '@/lib/company'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * البحث — صاحب المشروع (25/11/2026): «let do seo … super powerful and smart and clean on google and bing … from a to z
 * … some powerful ai result geo».
 *
 * مكان واحد: الرابط الأصلي (canonical)، العربية والفرنسية (hreflang)، الوصف، الصورة متاع المشاركة، والفضاءات اللي ما
 * تدخلش للبحث. كلّ صفحة عمومية تعطي مسارها هي في generateMetadata متاعها (pageSeo)، والفضاءات المحميّة تاخذ
 * noindex من التخطيط متاعها (الصفحات العمومية المخبّية، 04/12/2026: قبل كان المسار يجي من رأس يحطّو الـmiddleware
 * ويقراه التخطيط، وهذا كان يخلّي كلّ صفحة تترسم من جديد لكلّ زائر).
 */

export const SITE_URL = 'https://www.allabina.site'
/**
 * Speed (10/12/2026, #3a): any spelling of this site's address (no www, http, a trailing slash) becomes the one the site
 * answers on, SITE_URL, so no link we write (emails, SMS, invitations) costs the visitor a redirect. Other hosts
 * (localhost, a preview) stay as they are.
 */
export const siteBase = (raw: string): string => {
  const url = raw.trim().replace(/\/+$/, '')
  return /^https?:\/\/(www\.)?allabina\.site$/i.test(url) ? SITE_URL : url
}
/** صورة المشاركة بالشعار النهائي (06/12/2026): اسم جديد، باش الشبكات ما تقعدش على القديمة */
export const OG_IMAGE = '/og-labina.jpg'
export const SEO_LOCALES = ['ar', 'fr'] as const

/**
 * الصفحات العمومية الثابتة — نفسها في sitemap.xml وفي الأوصاف (i18n: seo.pages). «العروض السكنية» مخبّية بكلمتو.
 * «/simulateur» موش هنا (أوديت 04/12/2026): وحدو يحوّل لـ«/commencer»، وGoogle كان يعدّو «Page avec redirection».
 * وصفو يقعد في seo.pages لخطوات المحاكي (?kind=…).
 */
export const PUBLIC_PATHS = [
  '',
  '/commencer',
  '/modeles',
  '/architectes',
  '/partenaires',
  '/annuaire',
  '/prix',
  '/etapes',
  '/brique-par-brique',
  '/carte-labina',
  // «المنزل الاقتصادي السريع» (15/12/2026): من بعد ما الطلب ولّا يوصل للفريق
  '/maison-eco',
  // «ابني دارك بالتقسيط» (سيف 22/12/2026)
  '/taqsit',
  '/choix',
  '/realisations',
  '/methodes',
  '/financement',
  '/comment-ca-marche',
  // «الأسئلة المتكرّرة» (Saif 17/12/2026)
  '/questions',
  '/presentation',
  '/contact',
  '/professionnels',
  '/packs',
  '/pro',
  '/publicite',
  '/application',
  '/confidentialite',
  '/conditions',
] as const

/** الفضاءات الخاصّة والنماذج: ما تدخلش للبحث */
const PRIVATE = /^\/(admin|client|fournisseur|connexion|interdit|projet)(\/|$)|^\/choix\/[^/]+\/devis\/?$/

export const isPrivatePath = (path: string): boolean => PRIVATE.test(path)

/** «/ar/contact» ← { locale: 'ar', path: '/contact' } ؛ «/fr» ← { locale: 'fr', path: '' } */
export function splitPath(pathname: string | null): { locale: Locale | null; path: string } | null {
  if (!pathname) return null
  const m = /^\/(ar|fr)(\/.*)?$/.exec(pathname)
  if (!m) return null
  const path = (m[2] ?? '').replace(/\/+$/, '')
  return { locale: m[1] as Locale, path }
}

/** «ar» و«fr» وx-default (العربية هي الافتراضية) */
export const languagesOf = (path: string): Record<string, string> => ({
  ar: `${SITE_URL}/ar${path}`,
  fr: `${SITE_URL}/fr${path}`,
  'x-default': `${SITE_URL}/ar${path}`,
})

/**
 * الرابط الأصلي، اللغتين، الوصف وصورة المشاركة لمسار. بلا مسار ولّا مسار خاصّ: noindex.
 * الصفحة تنجّم تبدّل العنوان والوصف في generateMetadata متاعها (Next يدمج).
 */
export function seoFor(locale: Locale, pathname: string | null, t: Dict): Metadata {
  const base: Metadata = { metadataBase: new URL(SITE_URL) }
  const where = splitPath(pathname)
  if (!where || isPrivatePath(where.path)) return { ...base, robots: { index: false, follow: false } }

  const url = `${SITE_URL}/${locale}${where.path}`
  const pages = t.seo.pages as Record<string, string>
  const description = pages[where.path || '/'] ?? t.seo.default
  return {
    ...base,
    description,
    alternates: { canonical: url, languages: languagesOf(where.path) },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 } },
    openGraph: {
      type: 'website',
      siteName: t.brand,
      url,
      // بلا description هنا (04/12/2026): Next يورّث og:description من وصف الصفحة، فصفحة التفاصيل اللي تكتب وصفها
      // تبان بيه في المشاركة زادة — قبل كانت og:description تقعد الوصف العامّ
      locale: locale === 'fr' ? 'fr_TN' : 'ar_TN',
      alternateLocale: [locale === 'fr' ? 'ar_TN' : 'fr_TN'],
      images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: t.brand }],
    },
    twitter: { card: 'summary_large_image', images: [OG_IMAGE] },
  }
}

/**
 * الصفحة العمومية تعطي مسارها هي (بعد اللغة: '' للأولى، '/modeles'، `/modeles/${slug}`…) — بلا ما تقرا رؤوس الطلب،
 * باش تنجّم تتخبّى وتتبعث جاهزة للزوّار (الصفحات العمومية المخبّية، 04/12/2026). كلّ صفحة تحت app/[locale] برّا
 * الفضاءات تناديها في generateMetadata (tests/static-public.test.ts يثبّت).
 */
export const pageSeo = (locale: Locale, path: string, t: Dict): Metadata => seoFor(locale, `/${locale}${path}`, t)

/** الفضاءات المحميّة (التخطيط متاعها): ما تدخلش للبحث */
export const NOINDEX: Metadata = { robots: { index: false, follow: false } }

/** الشبكات متاع الشركة (sameAs في البطاقة المهيكلة) */
export const SOCIAL_PROFILES = ['https://www.facebook.com/profile.php?id=61596999448685', 'https://www.instagram.com/allabina11/', 'https://www.tiktok.com/@allabina11'] as const

/**
 * بطاقة الشركة لجوجل وبينغ ومحرّكات الذكاء الاصطناعي (schema.org GeneralContractor + WebSite) — نفس الهويّة القانونية
 * اللي في lib/company.ts (السجلّ الوطني)، بلا إسم المسيّر ولا هاتف السجلّ.
 */
export function organizationJsonLd(locale: Locale, t: Dict): Record<string, unknown> {
  const home = `${SITE_URL}/${locale}`
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'GeneralContractor',
        '@id': `${SITE_URL}/#organization`,
        name: t.brand,
        alternateName: ['AL LABINA', 'اللَّبنة', 'Al Labina', COMPANY.legalName.fr],
        legalName: COMPANY.legalName.fr,
        description: t.seo.organization,
        url: home,
        logo: `${SITE_URL}/icons/labina-512.png`,
        image: `${SITE_URL}${OG_IMAGE}`,
        telephone: `+216${COMPANY.phone}`,
        email: COMPANY.email,
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Avenue Hédi Nouira, Immeuble La Couronne, 6e étage, bureau B02',
          postalCode: '3027',
          addressLocality: 'Sfax',
          addressRegion: 'Sfax',
          addressCountry: 'TN',
        },
        // المكاتب المفتوحة برك (21/12/2026: تونس وسوسة «قريبا» ما يتعطاوش لقوقل)؛ صفاقس = المقرّ (address فوق)
        location: OFFICES.filter((o) => !o.soon).map((o) => ({
          '@type': 'Place',
          name: `AL LABINA ${o.city.fr}`,
          address: { '@type': 'PostalAddress', streetAddress: o.address.fr, addressLocality: o.city.fr, addressRegion: o.city.fr, addressCountry: 'TN' },
        })),
        areaServed: { '@type': 'Country', name: 'Tunisia' },
        identifier: { '@type': 'PropertyValue', propertyID: 'RNE', value: COMPANY.rne },
        knowsLanguage: ['ar', 'fr'],
        sameAs: [...SOCIAL_PROFILES],
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: SITE_URL,
        name: t.brand,
        inLanguage: locale === 'fr' ? 'fr-TN' : 'ar-TN',
        publisher: { '@id': `${SITE_URL}/#organization` },
      },
    ],
  }
}

/**
 * أوصاف صفحات التفاصيل (أوديت 04/12/2026): 135 صفحة في كلّ لغة (نموذج، قطعة، شريك، طريقة بناء) كانت تاخذ نفس
 * الوصف العامّ، وGoogle يحسبهم نسخ («Détectée, actuellement non indexée»: 207). توّا كلّ صفحة توصف روحها من
 * معطياتها، في سطر واحد ما يفوتش DESCRIPTION_MAX حرف (Google يقصّ اللي فوق ~155–160).
 * بلا أسعار: المبلغ المكتوب في الموقع يجي ديما بحروفو تحتو، والوصف ما فيهوش بلاصة.
 */
export const DESCRIPTION_MAX = 155

// علامات الاتّجاه المخفيّة (formatQuantity يحطّ ⁦120⁩ للصفحة) ما عندهاش معنى في وصف البحث
const flat = (s: string | null | undefined): string =>
  (s ?? '')
    .replace(/[‎‏⁦-⁩]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
const lengthOf = (s: string): number => [...s].length
const sentence = (s: string): string => (/[.!?؟…]$/u.test(s) ? s : `${s}.`)
const fill = (template: string, vars: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (all, key: string) => (key in vars ? String(vars[key]) : all))

/** يقصّ على كلمة كاملة ويزيد «…»؛ النصّ القصير يرجع كيف ما هو (بلا فراغات زايدة) */
export function clipDescription(text: string | null | undefined, max = DESCRIPTION_MAX): string {
  const s = flat(text)
  if (lengthOf(s) <= max) return s
  const cut = [...s].slice(0, max - 1).join('')
  const space = cut.lastIndexOf(' ')
  const word = space >= Math.floor(max * 0.6) ? cut.slice(0, space) : cut
  return `${word.replace(/[\s,.;:،؛·—–-]+$/u, '')}…`
}

/**
 * «الرأس. النصّ. الدعوة.» — الرأس والدعوة يقعدو ديما، والنصّ ياخذ اللي يقعد من البلاصة (ولّا يتنحّى كان ما
 * قعدتلوش 20 حرف). رأس وحدو أطول من الحدّ يتقصّ.
 */
export function composeDescription(head: string, body: string | null | undefined, tail = '', max = DESCRIPTION_MAX): string {
  const h = sentence(flat(head))
  const t = flat(tail)
  const fixed = lengthOf(h) + (t ? 1 + lengthOf(t) : 0)
  if (fixed > max) return clipDescription(h, max)
  const b = flat(body)
  const room = max - fixed - 1
  const middle = !b || room < 20 ? '' : lengthOf(b) <= room ? sentence(b) : clipDescription(b, room)
  return [h, middle, t].filter(Boolean).join(' ')
}

type DetailText = Dict['seo']['detail']

export function modelDescription(
  text: DetailText,
  m: { title: string; type: string; area: string; bedrooms: number | null; summary: string | null },
): string {
  const head = `${m.title} — ${fill(text.model, { type: m.type, area: m.area })}${m.bedrooms ? fill(text.bedrooms, { n: m.bedrooms }) : ''}`
  return composeDescription(head, m.summary, text.cta)
}

export function articleDescription(
  text: DetailText,
  a: { name: string; category: string | null; company: string; description: string | null },
): string {
  const head = `${a.name} — ${a.category ? fill(text.article, { category: a.category, company: a.company }) : fill(text.articleNoCategory, { company: a.company })}`
  return composeDescription(head, a.description, text.cta)
}

export function partnerDescription(
  text: DetailText,
  p: { company: string; trade: string; place: string | null; tagline: string | null },
): string {
  const head = `${p.company} — ${p.place ? fill(text.partner, { trade: p.trade, place: p.place }) : p.trade}`
  return composeDescription(head, p.tagline, text.cta)
}

export const methodDescription = (name: string, principle: string | null): string => composeDescription(name, principle)
