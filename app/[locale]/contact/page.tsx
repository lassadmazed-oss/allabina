import Link from 'next/link'
import Icon from '@/components/Icon'
import PublicHeader from '@/components/PublicHeader'
import { btnGhost, btnGold } from '@/components/ui'
import { CitizenLink } from '@/components/HeaderAccount'
import { COMPANY, capitalLabel, companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/contact', t), title: t.legal.contactTitle }
}

/**
 * «اتّصل بنا» والمعطيات القانونية — صفحة الدعم التي يطلبها المتجران، وهوية الشركة كما في مضمون
 * السجلّ الوطني للمؤسسات الذي بعثه صاحب المشروع (19/11/2026). لا رقم هاتف: لم يُعطَ بعد.
 */
export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const l = t.legal

  const facts: [string, React.ReactNode][] = [
    [l.legalName, `${COMPANY.legalName.ar} — ${COMPANY.legalName.fr}`],
    [l.form, COMPANY.form[locale]],
    [l.capital, capitalLabel(locale)],
    [l.rne, <span key="rne" className="num">{ltr(COMPANY.rne)}</span>],
    [l.activity, COMPANY.activity[locale]],
    [l.seat, COMPANY.address[locale]],
  ]

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/contact" />

      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{l.contactTitle}</h1>
        <p className="mt-1 max-w-2xl text-sm leading-7 text-ink-soft sm:text-base">{l.contactLede}</p>

        <section id="contact-ways" className="mt-5 grid gap-3 sm:grid-cols-2">
          <a href={`mailto:${COMPANY.email}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
              <Icon name="mail" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs text-muted">{l.emailLabel}</span>
              <span dir="ltr" className="block truncate text-base font-bold text-brand">
                {COMPANY.email}
              </span>
            </span>
          </a>
          <a id="contact-phone" href={companyPhoneHref()} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
              <Icon name="phone" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs text-muted">{l.phoneLabel}</span>
              <span dir="ltr" className="num block text-base font-bold text-brand">
                {companyPhoneLabel()}
              </span>
            </span>
          </a>
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 sm:col-span-2">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
              <Icon name="pin" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs text-muted">{l.addressLabel}</span>
              <span className="block text-sm leading-6 font-semibold text-ink">{COMPANY.address[locale]}</span>
            </span>
          </div>
        </section>

        <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-light bg-gold-soft p-4 sm:p-5">
          <div className="min-w-0">
            <h2 className="display text-lg font-bold text-brand-deep">{l.buildTitle}</h2>
            <p className="mt-1 text-sm text-ink-soft">{l.buildBody}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/${locale}/commencer`} className={btnGold}>
              {t.journey.title}
            </Link>
            {/* الحريف يمشي لمطلب جديد، والزائر يسجّل: يتختار في المتصفّح */}
            <CitizenLink citizenHref={`/${locale}/citoyen/demandes/nouvelle`} visitorHref={`/${locale}/citoyen/inscription`} className={btnGhost}>
              {t.site.heroSecond}
            </CitizenLink>
          </div>
        </section>

        <section id="mentions" className="mt-8 scroll-mt-20">
          <h2 className="display text-lg font-bold text-brand sm:text-xl">{l.companyTitle}</h2>
          <dl className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface">
            {facts.map(([label, value]) => (
              <div key={label} className="grid gap-0.5 px-4 py-3 sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-4">
                <dt className="text-xs font-semibold text-muted sm:text-sm">{label}</dt>
                <dd className="text-sm text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <h3 className="display mt-6 text-base font-bold text-brand">{l.hostingTitle}</h3>
          <p className="mt-1 text-sm leading-7 text-ink-soft">{l.hosting}</p>
          <p className="mt-4 text-sm">
            <Link href={`/${locale}/confidentialite`} className="tap inline-block font-semibold text-brand underline underline-offset-4">
              {l.privacyTitle}
            </Link>
          </p>
        </section>
      </main>
    </div>
  )
}
