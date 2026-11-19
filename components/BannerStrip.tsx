import Link from 'next/link'
import PartnerLogo from '@/components/PartnerLogo'
import { getShownAds } from '@/lib/ad-queries'
import { adHref } from '@/lib/ads'
import type { Dict, Locale } from '@/lib/i18n'
import { getBanners } from '@/lib/partner-queries'
import { isTrade, partnerSlug } from '@/lib/partners'

/**
 * الشريط الإشهاري الدوّار — «بانيير إشهاري يعرّف بيه، ديما موجود، رولون»، ثمّ «المساحة الإشهارية
 * بالكلّية نعملوها كبيرة ومحترمة، وفيها لي برودوي» (صاحب المشروع، 19/11/2026).
 *
 * يدور فيه: الإعلانات (المساحتان، بصورها — وما هو للتجربة مكتوب عليه «تجربة»)، ثمّ كلّ شريكٍ ظاهر
 * باكُه يحمل البانيير (شعاره، اسمه، مهنته، وجملته إن صادق عليها الفريق). من يظهر يُقرأ من النظرتين
 * `ad_showcase` و`partner_banners` وحدهما. والحركة تتوقّف عند المرور ولمن طلب تقليل الحركة.
 */
export default async function BannerStrip({ locale, t, invite }: { locale: Locale; t: Dict; /** لا شيء يدور بعد: دعوة «مساحتك الإشهارية هنا» */ invite: boolean }) {
  const [ads, banners] = await Promise.all([getShownAds(), getBanners()])
  const p = t.partners
  const a = t.ads

  if (ads.length === 0 && banners.length === 0) {
    if (!invite) return null
    return (
      <aside id="banner-strip" aria-label={p.bannerLabel} className="border-b border-line bg-gold-soft">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
          <span className="display text-base font-bold text-brand-deep">{a.inviteTitle}</span>
          <span className="text-ink-soft">{a.inviteBody}</span>
          <Link href={`/${locale}/publicite`} className="font-semibold text-brand underline underline-offset-4">
            {a.advertise}
          </Link>
        </div>
      </aside>
    )
  }

  type Item = { key: string; node: (hidden: boolean) => React.ReactNode }
  const box = 'flex h-[4.5rem] items-center gap-3 rounded-xl border border-line bg-surface pe-4 transition hover:border-gold'
  const items: Item[] = [
    ...ads.map((x) => ({
      key: `ad-${x.id}`,
      node: (hidden: boolean) => {
        const link = adHref(x, locale)
        const body = (
          <>
            <span className="relative block h-full w-24 shrink-0 overflow-hidden rounded-s-xl bg-brand-soft">
              {/* eslint-disable-next-line @next/next/no-img-element -- تُقرأ من /api/files بعد فحص أنّ الإعلان ظاهر */}
              <img src={`/api/files/ad/${x.id}`} alt={hidden ? '' : x.title} loading="lazy" className="size-full object-cover" />
              {x.is_test && <span className="ad-test absolute inset-x-0 bottom-0 bg-warn py-0.5 text-center text-[10px] font-extrabold tracking-wide text-white">{a.testTag} · TEST</span>}
            </span>
            <span className="min-w-0">
              <span className="display block max-w-56 truncate text-sm font-bold text-brand">{x.title}</span>
              <span className="block max-w-56 truncate text-xs font-semibold text-gold">{x.advertiser_name}</span>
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
        <Link href={`/${locale}/partenaires/${partnerSlug(b.ref)}`} tabIndex={hidden ? -1 : undefined} className={`${box} ps-3`}>
          <PartnerLogo id={b.logo_media_id} name={b.company_name} />
          <span className="min-w-0">
            <span className="display block max-w-56 truncate text-sm font-bold text-brand">{b.company_name}</span>
            <span className="block max-w-64 truncate text-xs text-ink-soft">{b.slogan ?? (isTrade(b.trade) ? p.trades[b.trade] : b.trade)}</span>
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
    <aside id="banner-strip" aria-label={p.bannerLabel} className="banner-strip border-b border-line bg-canvas">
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
    </aside>
  )
}
