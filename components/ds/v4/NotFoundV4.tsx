'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import BackArrow from '@/components/BackArrow'
import { AccountLoader, useHeaderAccount } from '@/components/HeaderAccount'
import { ArrowGlyph, BareBrand, LogoMark } from '@/components/ds/b6/parts'
import { doorTiles } from '@/components/ds/v4/kit'
import type { v4publicAr } from '@/lib/i18n/v4/public'
import { localeOf } from '@/lib/back'
import { isPublicPath } from '@/lib/public-paths'
import '@/styles/ds/style.css'
import '@/styles/ds-b6.css'
import '@/styles/ds-v4.css'

/**
 * شريحة الأيقونات (32 KB) في قطعة وحدها: تتحمّل كي الرابط المكسور تحت قسم عمومي برك (أسفل الموقع يستعملها).
 * موش في not-found.tsx (الخادم): Next يبعث عنصر not-found مع كلّ صفحة تحت [locale]، فكانت تزيد 32 KB لكلّ صفحة.
 */
const LazySprite = dynamic(() => import('@/components/ds/parts').then((m) => m.DsSprite))

export type NotFoundV4Texts = {
  title: string
  body: string
  /** للزائر */
  home: string
  /** لمن هو داخل */
  goHome: string
  contact: string
  back: string
  chip: string
  doors: (typeof v4publicAr)['doors']
}

/**
 * «ما لقيناهاش» — بسيطة وخفيفة (صاحب المشروع 09/12: «simpler, no images, we need to save energy»): بلا تصويرة الحضيرة،
 * بلا أيقونات ثلاثية الأبعاد وبلا تصاور الأبواب. «404» بالعلامة الذهبية (SVG) في بلاصة الصفر، العنوان، سطر، زرّ وحيد
 * (الصفحة الرئيسية، ولّا فضاؤه لمن هو داخل) و«كلّمنا» رابط؛ والأبواب الأربعة للزائر روابط كلام برك.
 *
 * `not-found.tsx` ما ياخذش اللغة من المسار: الكلمات تجي باللغتين واللغة تتقرا من العنوان هنا. الحساب يتعرف في
 * المتصفّح (components/HeaderAccount.tsx) باش الصفحات العمومية تقعد مخبّية. تتحمّل كي الصفحة فعلاً ما تتلقاش
 * (components/ds/v4/NotFoundV4View.tsx، next/dynamic).
 */
export default function NotFoundV4({ texts }: { texts: { ar: NotFoundV4Texts; fr: NotFoundV4Texts } }) {
  const pathname = usePathname() ?? '/ar'
  const locale = localeOf(pathname) === 'fr' ? 'fr' : 'ar'
  const x = texts[locale]
  const fr = locale === 'fr'
  const user = useHeaderAccount()?.user ?? null
  const signedIn = user !== null

  return (
    <div className="ds">
      <div id="introuvable" className="flex min-h-dvh flex-col items-center justify-center px-5 py-20 text-center">
        <AccountLoader locale={locale} />
        {/* رابط مكسور تحت قسم عمومي (/ar/projet/…): أسفل الموقع يبان تحت، وأيقوناتو من الشريحة */}
        {isPublicPath(pathname) && <LazySprite />}
        <div className="no-print b6-back">
          <BackArrow label={x.back} signedIn={signedIn} />
        </div>
        <main className="flex w-full max-w-md flex-col items-center">
          <BareBrand href={`/${locale}`} label={fr ? 'Al Labina — accueil' : 'اللّبنة — الصفحة الرئيسية'} />
          {/* margins inline: styles/ds/style.css zeroes p/h1 margins outside the Tailwind layers, so mt-* would lose */}
          <p className="flex items-center gap-1 text-7xl font-extrabold leading-none text-[var(--ink)]" style={{ marginTop: 28 }} dir="ltr" aria-hidden="true">
            <span>4</span>
            <LogoMark id="v4-404-gold" className="h-[0.78em] w-[0.78em]" />
            <span>4</span>
          </p>
          <h1 className="text-2xl text-[var(--ink)]" style={{ marginTop: 22 }}>
            {x.title}
          </h1>
          <p className="text-[15px] leading-7 text-[var(--muted)]" style={{ marginTop: 8 }}>
            {x.body}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
            <Link id="introuvable-home" href={user ? user.home : `/${locale}`} className="btn btn-primary btn-lg">
              {signedIn ? x.goHome : x.home}
              <ArrowGlyph className="i b6-flip" />
            </Link>
            <Link id="introuvable-contact" href={`/${locale}/contact`} className="v4-link">
              {x.contact}
            </Link>
          </div>
          {/* الزائر: الأبواب الأربعة، كلام برك (اللي داخل عندو فضاؤه) */}
          {!signedIn && (
            <nav id="introuvable-doors" aria-label={x.doors.title} className="mt-10 w-full">
              <p className="text-sm text-[var(--muted)]" style={{ marginBottom: 12 }}>
                {x.doors.title}
              </p>
              <ul className="grid grid-cols-2 gap-2">
                {doorTiles(locale, x.doors).map((d) => (
                  <li key={d.title}>
                    <Link
                      href={d.href ?? `/${locale}`}
                      className="block rounded-xl border border-[var(--line)] bg-white px-3 py-2.5 text-sm font-semibold text-[var(--ink)] no-underline transition-colors hover:border-[var(--ink)]"
                    >
                      {d.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </main>
      </div>
    </div>
  )
}
