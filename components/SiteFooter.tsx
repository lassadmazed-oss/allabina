import Link from 'next/link'
import { BrandMark } from '@/components/Brand'
import { COMPANY, companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * أسفل كلّ صفحة عمومية: من وراء المنصّة (الشركة كما في السجلّ الوطني للمؤسسات)، كيف تتّصل بها،
 * وسياسة الخصوصية — ما يطلبه المتجران، وما يطمئن من يودع مطلبه.
 *
 * الشكل (الأسلوب الأوروبي، 21/11/2026): أزرق عميق بخطّ ذهبي من فوق — الصفحة تنتهي بتوقيع الشركة.
 */
export default function SiteFooter({ locale, t }: { locale: Locale; t: Dict }) {
  const l = t.legal
  const to = (p: string) => `/${locale}${p}`
  const links = [
    { href: to('/contact'), label: l.contactTitle },
    { href: to('/confidentialite'), label: l.privacyTitle },
    { href: to('/conditions'), label: l.termsTitle },
    { href: to('/presentation'), label: t.site.about },
    { href: to('/comment-ca-marche'), label: t.site.how },
    { href: to('/etapes'), label: t.etapes.nav },
    { href: to('/brique-par-brique'), label: t.lbina.nav },
    { href: to('/prix'), label: t.prix.nav },
    { href: to('/annuaire'), label: t.annuaire.nav },
    { href: to('/publicite'), label: t.app.advertise },
  ]
  return (
    <footer id="site-footer" className="no-print site-footer bg-brand-deep text-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-9 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-16 sm:py-14">
        <div className="min-w-0">
          <Link href={to('')} className="flex items-center gap-3">
            <BrandMark tile className="size-11" />
            <span className="display text-xl font-extrabold text-white">{t.brand}</span>
          </Link>
          <p className="mt-5 text-sm font-semibold text-white">{COMPANY.legalName[locale]}</p>
          <p className="text-xs leading-6 text-white/60">
            {COMPANY.form[locale]} · {l.rneShort} <span className="num">{ltr(COMPANY.rne)}</span>
          </p>
          <p className="text-xs leading-6 text-white/60">{COMPANY.address[locale]}</p>
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1">
            <a href={companyPhoneHref()} dir="ltr" className="num inline-flex min-h-11 items-center text-sm font-semibold text-gold-light underline-offset-4 hover:underline">
              {companyPhoneLabel()}
            </a>
            <a href={`mailto:${COMPANY.email}`} dir="ltr" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-light underline-offset-4 hover:underline">
              {COMPANY.email}
            </a>
          </p>
        </div>
        <nav aria-label={l.companyTitle} className="flex flex-wrap gap-x-5 gap-y-1 sm:max-w-xs sm:flex-col sm:items-start">
          {links.map((x) => (
            <Link key={x.href} href={x.href} className="inline-flex min-h-11 items-center text-sm font-medium text-white/75 transition hover:text-white">
              {x.label}
            </Link>
          ))}
        </nav>
      </div>
      <p className="border-t border-white/10 px-4 py-4 text-center text-xs text-white/50">
        © <span className="num">{ltr(String(new Date().getFullYear()))}</span> {COMPANY.legalName[locale]} — {l.rightsReserved}
      </p>
    </footer>
  )
}
