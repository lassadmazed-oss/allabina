'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import BackArrow from '@/components/BackArrow'
import { AccountLoader, useHeaderAccount } from '@/components/HeaderAccount'
import { DsSprite } from '@/components/ds/parts'
import { Ic3d } from '@/components/ds/light'
import { ArrowGlyph, BareBrand, LogoMark } from '@/components/ds/b6/parts'
import { DoorScreen, TileGrid, doorTiles } from '@/components/ds/v4/kit'
import type { v4publicAr } from '@/lib/i18n/v4/public'
import { localeOf } from '@/lib/back'
import { isPublicPath } from '@/lib/public-paths'
import '@/styles/ds/style.css'
import '@/styles/ds-b6.css'
import '@/styles/ds-v4.css'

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
 * «ما لقيناهاش» (V4، 07/12/2026): شاشة «باب» بالتصويرة — الحضيرة على جنب في الحاسوب وفوق في التليفون و«404» عليها
 * بالعلامة الذهبية في بلاصة الصفر؛ العنوان، سطر، زرّ وحيد (الصفحة الرئيسية، ولّا فضاؤه لمن هو داخل) و«كلّمنا» رابط،
 * والأبواب الأربعة بالتصاور للزائر.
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
    <DoorScreen
      id="introuvable"
      photo="chantier-hero"
      top={
        <>
          <AccountLoader locale={locale} />
          {/* رابط مكسور تحت قسم عمومي (/ar/projet/…): أسفل الموقع يبان تحت، وأيقوناتو من الشريحة */}
          {isPublicPath(pathname) && <DsSprite />}
          <div className="no-print b6-back">
            <BackArrow label={x.back} signedIn={signedIn} />
          </div>
        </>
      }
      brand={<BareBrand href={`/${locale}`} label={fr ? 'Al Labina — accueil' : 'اللّبنة — الصفحة الرئيسية'} />}
      chip={
        <>
          <Ic3d name="magnifier" size={28} eager />
          {x.chip}
        </>
      }
      mark={
        <p className="v4-code">
          <span>4</span>
          <LogoMark id="v4-404-gold" className="v4-code-o" />
          <span>4</span>
        </p>
      }
      title={x.title}
      lead={x.body}
      actions={
        <>
          <Link id="introuvable-home" href={user ? user.home : `/${locale}`} className="btn btn-primary btn-lg">
            {signedIn ? x.goHome : x.home}
            <ArrowGlyph className="i b6-flip" />
          </Link>
          <Link id="introuvable-contact" href={`/${locale}/contact`} className="v4-link">
            {x.contact}
          </Link>
        </>
      }
      more={
        // الزائر: الأبواب الأربعة بالتصاور (اللي داخل عندو فضاؤه)
        !signedIn && (
          <div className="v4-door-more">
            <p className="v4-door-more-t">{x.doors.title}</p>
            <TileGrid tiles={doorTiles(locale, x.doors)} label={x.doors.title} cols={2} />
          </div>
        )
      }
    />
  )
}
