'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import BackArrow from '@/components/BackArrow'
import { AccountLoader, useHeaderAccount } from '@/components/HeaderAccount'
import { DsSprite, Ic3d } from '@/components/ds/parts'
import { ArrowGlyph, BareBrand, LogoMark } from '@/components/ds/b6/parts'
import { localeOf } from '@/lib/back'
import { isPublicPath } from '@/lib/public-paths'
import '@/styles/ds/style.css'
import '@/styles/ds-b6.css'

export type NotFoundTexts = { title: string; body: string; /** للزائر */ home: string; /** لمن هو داخل */ goHome: string; contact: string; back: string }
type Both<T> = { ar: T; fr: T }

/** «ولّا امشي لـ»: الأبواب اللي يدوّر عليها الزائر أكثر (نفس أيقونات رأس التصميم) */
const QUICK: { path: string; icon: string; ar: string; fr: string }[] = [
  { path: '/commencer', icon: 'house', ar: 'ابدأ مشروعك', fr: 'Démarrer mon projet' },
  { path: '/modeles', icon: 'blueprint', ar: 'نماذج', fr: 'Modèles' },
  { path: '/partenaires', icon: 'handshake', ar: 'الشركاء', fr: 'Partenaires' },
  { path: '/comment-ca-marche', icon: 'roadmap', ar: 'كيف تشتغل', fr: 'Comment ça marche' },
]

/**
 * «ما لقيناهاش» (25/11/2026، «إيه، زيد صفحة ما لقيناهاش بالعربي»): في بلاصة صفحة Next البيضاء بالإنجليزي.
 * `not-found.tsx` ما ياخذش اللغة من المسار، فالكلمات تجي باللغتين واللغة تتقرا من العنوان هنا.
 * الفلاش يطفو كيما صفحات الدخول (ما فمّاش رأس هنا)، ويطلع للصفحة الأمّ متاع الرابط المكسور.
 *
 * من هو داخل يرجع لفضائه: الحساب يتعرف في المتصفّح (components/HeaderAccount.tsx، 04/12/2026)، باش الصفحات
 * العمومية تنجّم تتخبّى (app/[locale]/not-found.tsx).
 *
 * بلبنات التصميم الجديد (الدفعة 6، 07/12/2026): الأرضية الدافية متاع «اتّصل بنا» بالشمس الصفراء والنقاط، العلامة فوق
 * (كيما صفحات الدخول)، «404» والصفر هو علامة اللَّبنة الذهبية، الأزرار الكبسولة، وأربعة أبواب بأيقوناتها. بلا الشريحة
 * وبلا الرأس: الصفحة خفيفة (رأس التصميم يلزمو اللغة من الخادم، وهنا ما عندناش).
 */
export default function NotFoundView({ texts }: { texts: Both<NotFoundTexts> }) {
  const pathname = usePathname() ?? '/ar'
  const locale = localeOf(pathname) === 'fr' ? 'fr' : 'ar'
  const x = texts[locale]
  const fr = locale === 'fr'
  const user = useHeaderAccount()?.user ?? null
  const signedIn = user !== null

  return (
    <div className="ds">
      <div id="introuvable" className="b6-bare">
        <AccountLoader locale={locale} />
        {/* رابط مكسور تحت قسم عمومي (/ar/projet/…): أسفل الموقع يبان تحت، وأيقوناتو من الشريحة */}
        {isPublicPath(pathname) && <DsSprite />}
        <span className="pt-sun" aria-hidden="true"></span>
        <span className="pt-dotgrid" aria-hidden="true"></span>
        <div className="no-print b6-back">
          <BackArrow label={x.back} signedIn={signedIn} />
        </div>
        <div className="container b6-bare-top">
          <BareBrand href={`/${locale}`} label={fr ? 'Al Labina — accueil' : 'اللّبنة — الصفحة الرئيسية'} />
        </div>
        <main className="container b6-bare-in">
          <p className="b6-code" aria-hidden="true">
            <span>4</span>
            <LogoMark id="b6-404-gold" className="b6-code-o" />
            <span>4</span>
          </p>
          <h1>{x.title}</h1>
          <p className="b6-lead">{x.body}</p>
          <div className="b6-acts">
            <Link id="introuvable-home" href={user ? user.home : `/${locale}`} className="btn btn-primary btn-lg">
              {signedIn ? x.goHome : x.home}
              <ArrowGlyph className="i b6-flip" />
            </Link>
            <Link id="introuvable-contact" href={`/${locale}/contact`} className="btn btn-outline-dark btn-lg">
              {x.contact}
            </Link>
          </div>
          {/* الزائر: أربعة أبواب بأيقوناتها (اللي داخل عندو فضاؤه) */}
          {!signedIn && (
            <nav className="b6-quick" aria-label={fr ? 'Pages utiles' : 'صفحات تنجّم تحتاجها'}>
              <p className="b6-quick-t">{fr ? 'Ou allez directement à :' : 'ولّا امشي ديراكت لـ:'}</p>
              <ul>
                {QUICK.map((q) => (
                  <li key={q.path}>
                    <Link className="chip" href={`/${locale}${q.path}`}>
                      <span className="chip-ic chip-ic--3d">
                        <Ic3d name={q.icon} size={36} />
                      </span>
                      {fr ? q.fr : q.ar}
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
