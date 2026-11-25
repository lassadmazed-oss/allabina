import Link from 'next/link'
import PartnerLogo from '@/components/PartnerLogo'
import { adHref } from '@/lib/ads'
import type { Dict, Locale } from '@/lib/i18n'
import { isTrade, partnerSlug } from '@/lib/partners'
import { publicAds, publicBanners } from '@/lib/public-cache'
import { fileImage } from '@/lib/file-image'

/**
 * الشريط الإشهاري الدوّار — «بانيير إشهاري يعرّف بيه، ديما موجود، رولون»، ثمّ «المساحة الإشهارية
 * بالكلّية نعملوها كبيرة ومحترمة، وفيها لي برودوي» (صاحب المشروع، 19/11/2026).
 *
 * يدور فيه: الإعلانات (المساحتان، بصورها — وما هو للتجربة مكتوب عليه «تجربة»)، ثمّ كلّ شريكٍ ظاهر
 * باكُه يحمل البانيير (شعاره، اسمه، مهنته، وجملته إن صادق عليها الفريق). من يظهر يُقرأ من النظرتين
 * `ad_showcase` و`partner_banners` وحدهما. والحركة تتوقّف عند المرور ولمن طلب تقليل الحركة.
 *
 * الشكل (21/11/2026، «نخلّيوهم لكن بديزاين أحلى»): سطرٌ واحد رفيع على أبيض، بلا علب — صورة صغيرة،
 * اسم، وصاحبه، يفصل بينها خطّ؛ وفي أوّله اسم المساحة «شركاء اللَّبنة» ثابتاً، والحافّتان تذوبان.
 */
export default async function BannerStrip({ locale, t, invite }: { locale: Locale; t: Dict; /** لا شيء يدور بعد: دعوة «مساحتك الإشهارية هنا» */ invite: boolean }) {
  const [ads, banners] = await Promise.all([publicAds(), publicBanners()])
  const p = t.partners
  const a = t.ads

  if (ads.length === 0 && banners.length === 0) {
    if (!invite) return null
    return (
      <aside id="banner-strip" aria-label={p.bannerLabel} className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
          <span className="display text-sm font-bold text-brand-deep">{a.inviteTitle}</span>
          <span className="text-muted">{a.inviteBody}</span>
          <Link href={`/${locale}/publicite`} className="font-semibold text-gold underline underline-offset-4">
            {a.advertise}
          </Link>
        </div>
      </aside>
    )
  }

  type Item = { key: string; node: (hidden: boolean) => React.ReactNode }
  const box = 'ad-chip flex h-14 items-center gap-3 px-4'
  const title = 'block max-w-56 truncate text-[0.8125rem] leading-5 font-semibold text-ink'
  const sub = 'block max-w-60 truncate text-[0.6875rem] leading-4 text-muted'
  const items: Item[] = [
    ...ads.map((x) => ({
      key: `ad-${x.id}`,
      node: (hidden: boolean) => {
        const link = adHref(x, locale)
        const body = (
          <>
            <span className="relative block h-11 w-[4.5rem] shrink-0 overflow-hidden rounded-md bg-brand-soft">
              {/* eslint-disable-next-line @next/next/no-img-element -- تُقرأ من /api/files بعد فحص أنّ الإعلان ظاهر */}
              <img {...fileImage(`/api/files/ad/${x.id}`, 'card')} alt={hidden ? '' : x.title} loading="lazy" className="size-full object-cover" />
              {x.is_test && <span className="ad-test absolute inset-x-0 bottom-0 bg-warn text-center text-[9px] leading-[1.7] font-bold text-white">{a.testTag} · TEST</span>}
            </span>
            <span className="min-w-0">
              <span className={title}>{x.title}</span>
              <span className={sub}>{x.advertiser_name}</span>
            </span>
          </>
        )
        return link ? (
          link.external ? (
            <a href={link.href} target="_blank" rel="noopener sponsored" tabIndex={hidden ? -1 : undefined} className={box}>
              {body}
            </a>
          ) : (
            <Link href={link.href} tabIndex={hidden ? -1 : undefined} className={box}>
              {body}
            </Link>
          )
        ) : (
          <span className={box}>{body}</span>
        )
      },
    })),
    ...banners.map((b) => ({
      key: `partner-${b.supplier_id}`,
      node: (hidden: boolean) => (
        <Link href={`/${locale}/partenaires/${partnerSlug(b.ref)}`} tabIndex={hidden ? -1 : undefined} className={box}>
          <PartnerLogo id={b.logo_media_id} name={b.company_name} size="sm" />
          <span className="min-w-0">
            <span className={title}>{b.company_name}</span>
            <span className={sub}>{b.slogan ?? (isTrade(b.trade) ? p.trades[b.trade] : b.trade)}</span>
          </span>
        </Link>
      ),
    })),
  ]

  // شريط يدور بلا انقطاع: القائمة تُكرَّر حتّى تملأ أعرض شاشة (أربع عشرة بطاقة)، ثمّ تُنسخ مرّة
  // ثانية للدوران. أقلّ من ذلك يترك فراغاً في آخر الدورة على الشاشات العريضة.
  const times = Math.max(1, Math.ceil(14 / items.length))
  const loop = Array.from({ length: times }, () => items).flat()

  return (
    <aside id="banner-strip" aria-label={p.bannerLabel} className="ad-strip border-b border-line bg-surface">
      {/* اسم المساحة ثابتاً في أوّل السطر: الزائر يفهم ما يدور، والشريك يرى أين يظهر */}
      <Link href={`/${locale}/partenaires`} className="ad-strip-label">
        {p.bannerLabel}
      </Link>
      <div className="banner-strip">
        <ul className="banner-track" style={{ animationDuration: `${loop.length * 7}s` }}>
          {loop.map((it, i) => (
            <li key={`a-${i}`} aria-hidden={i >= items.length || undefined} className="shrink-0">
              {it.node(i >= items.length)}
            </li>
          ))}
          {loop.map((it, i) => (
            <li key={`b-${i}`} aria-hidden className="shrink-0">
              {it.node(true)}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}
