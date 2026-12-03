import type { Metadata } from 'next'
import { COMPANY } from '@/lib/company'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * البحث — صاحب المشروع (25/11/2026): «let do seo … super powerful and smart and clean on google and bing … from a to z
 * … some powerful ai result geo».
 *
 * مكان واحد: الرابط الأصلي (canonical)، العربية والفرنسية (hreflang)، الوصف، الصورة متاع المشاركة، والفضاءات اللي ما
 * تدخلش للبحث. المسار يجي من الـmiddleware (رأس x-labina-path)، والتخطيط ([locale]/layout.tsx) يحسب منّو.
 */

export const SITE_URL = 'https://www.allabina.site'
export const OG_IMAGE = '/og.jpg'
export const SEO_LOCALES = ['ar', 'fr'] as const

/** الصفحات العمومية الثابتة — نفسها في sitemap.xml وفي الأوصاف (i18n: seo.pages). «العروض السكنية» مخبّية بكلمتو. */
export const PUBLIC_PATHS = [
  '',
  '/simulateur',
  '/commencer',
  '/modeles',
  '/architectes',
  '/partenaires',
  '/choix',
  '/realisations',
  '/methodes',
  '/financement',
  '/comment-ca-marche',
  '/presentation',
  '/contact',
  '/professionnels',
  '/packs',
  '/pro',
  '/publicite',
  '/application',
  '/confidentialite',
] as const

/** الفضاءات الخاصّة والنماذج: ما تدخلش للبحث */
const PRIVATE = /^\/(admin|citoyen|fournisseur|connexion|interdit|projet)(\/|$)|^\/choix\/[^/]+\/devis\/?$/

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
 * ما يزيدو التخطيط لكلّ صفحة. بلا مسار (فضاء محمي، الـmiddleware ما بعثوش) ولّا مسار خاصّ: noindex.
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
      description,
      locale: locale === 'fr' ? 'fr_TN' : 'ar_TN',
      alternateLocale: [locale === 'fr' ? 'ar_TN' : 'fr_TN'],
      images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: t.brand }],
    },
    twitter: { card: 'summary_large_image', images: [OG_IMAGE] },
  }
}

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
        logo: `${SITE_URL}/icons/icon-512.png`,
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
