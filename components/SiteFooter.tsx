import Link from 'next/link'
import { BrandMark } from '@/components/Brand'
import { COMPANY, companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * أسفل كلّ صفحة عمومية: من وراء المنصّة (الشركة كما في السجلّ الوطني للمؤسسات)، كيف تتّصل بها،
 * وسياسة الخصوصية — ما يطلبه المتجران، وما يطمئن من يودع مطلبه.
 */
export default function SiteFooter({ locale, t }: { locale: Locale; t: Dict }) {
  const l = t.legal
  const to = (p: string) => `/${locale}${p}`
  const links = [
    { href: to('/contact'), label: l.contactTitle },
    { href: to('/confidentialite'), label: l.privacyTitle },
    { href: to('/presentation'), label: t.site.about },
    { href: to('/comment-ca-marche'), label: t.site.how },
    { href: to('/publicite'), label: t.app.advertise },
  ]
  return (
    <footer id="site-footer" className="no-print border-t border-line bg-canvas">
      <div className="mx-auto grid max-w-6xl gap-5 px-4 py-7 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:py-9">
        <div className="min-w-0">
          <Link href={to('')} className="flex items-center gap-2.5">
            <BrandMark className="h-9 w-auto" />
            <span className="display text-lg font-extrabold text-brand">{t.brand}</span>
          </Link>
          <p className="mt-2 text-sm font-semibold text-ink">{COMPANY.legalName[locale]}</p>
          <p className="text-xs leading-6 text-muted">
            {COMPANY.form[locale]} · {l.rneShort} <span className="num">{ltr(COMPANY.rne)}</span>
          </p>
          <p className="text-xs leading-6 text-muted">{COMPANY.address[locale]}</p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            <a href={companyPhoneHref()} dir="ltr" className="num inline-block text-sm font-semibold text-brand underline-offset-4 hover:underline">
              {companyPhoneLabel()}
            </a>
            <a href={`mailto:${COMPANY.email}`} dir="ltr" className="inline-block text-sm font-semibold text-brand underline-offset-4 hover:underline">
              {COMPANY.email}
            </a>
          </p>
        </div>
        <nav aria-label={l.companyTitle} className="flex flex-wrap gap-x-4 gap-y-1 sm:max-w-xs sm:flex-col sm:items-start">
          {links.map((x) => (
            <Link key={x.href} href={x.href} className="inline-flex min-h-9 items-center text-sm font-semibold text-ink-soft hover:text-brand">
              {x.label}
            </Link>
          ))}
        </nav>
      </div>
      <p className="border-t border-line py-3 text-center text-xs text-muted">
        © <span className="num">{ltr(String(new Date().getFullYear()))}</span> {COMPANY.legalName[locale]} — {l.rightsReserved}
      </p>
    </footer>
  )
}
