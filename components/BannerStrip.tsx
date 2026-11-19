import Link from 'next/link'
import PartnerLogo from '@/components/PartnerLogo'
import type { Dict, Locale } from '@/lib/i18n'
import { getBanners } from '@/lib/partner-queries'
import { isTrade, partnerSlug } from '@/lib/partners'

/**
 * الشريط الإشهاري الدوّار — «نصنعو مساحة إشهارية للّي يشري من عندنا باك: بانيير إشهاري يعرّف
 * بيه، ديما موجود، رولون» (صاحب المشروع، 19/11/2026).
 *
 * كلّ شريكٍ ظاهر باكُه يحمل البانيير يدخل الشريط وحده: شعاره، اسمه، مهنته، وجملته إن صادق عليها
 * الفريق. لا صورة تُرفع ولا رابط خارجي: البانيير يفتح صفحة الشريك في المنصّة.
 * من يظهر يُقرأ من النظرة `partner_banners` وحدها. والحركة تتوقّف لمن طلب تقليل الحركة.
 */
export default async function BannerStrip({ locale, t, invite }: { locale: Locale; t: Dict; /** بلا بانيير بعد: دعوة «مساحتك الإشهارية هنا» */ invite: boolean }) {
  const banners = await getBanners()
  const p = t.partners

  if (banners.length === 0) {
    if (!invite) return null
    return (
      <aside id="banner-strip" aria-label={p.bannerLabel} className="border-b border-line bg-gold-soft">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
          <span className="display font-bold text-brand-deep">{p.bannerInviteTitle}</span>
          <span className="text-ink-soft">{p.bannerInviteBody}</span>
          <Link href={`/${locale}/packs`} className="font-semibold text-brand underline underline-offset-4">
            {p.becomeCta}
          </Link>
        </div>
      </aside>
    )
  }

  // شريط يدور بلا انقطاع: القائمة تُكرَّر حتّى تملأ العرض، ثمّ تُنسخ مرّة ثانية للدوران
  const times = Math.max(1, Math.ceil(8 / banners.length))
  const loop = Array.from({ length: times }, () => banners).flat()
  const item = (b: (typeof banners)[number], key: string, hidden: boolean) => (
    <li key={key} aria-hidden={hidden || undefined} className="shrink-0">
      <Link
        href={`/${locale}/partenaires/${partnerSlug(b.ref)}`}
        tabIndex={hidden ? -1 : undefined}
        className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-1.5 transition hover:border-gold"
      >
        <PartnerLogo id={b.logo_media_id} name={b.company_name} size="sm" />
        <span className="min-w-0">
          <span className="display block max-w-56 truncate text-sm font-bold text-brand">{b.company_name}</span>
          <span className="block max-w-64 truncate text-xs text-ink-soft">{b.slogan ?? (isTrade(b.trade) ? p.trades[b.trade] : b.trade)}</span>
        </span>
      </Link>
    </li>
  )

  return (
    <aside id="banner-strip" aria-label={p.bannerLabel} className="banner-strip border-b border-line bg-canvas">
      <ul className="banner-track" style={{ animationDuration: `${loop.length * 6}s` }}>
        {loop.map((b, i) => item(b, `a-${i}`, i >= banners.length))}
        {loop.map((b, i) => item(b, `b-${i}`, true))}
      </ul>
    </aside>
  )
}
