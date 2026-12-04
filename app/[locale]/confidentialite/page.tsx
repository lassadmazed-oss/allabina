import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { COMPANY } from '@/lib/company'
import { formatDate } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

/** يتبدّل كلّما تبدّل نصّ السياسة (lib/i18n: legal.*). لا يُصدَّر: ملفّ الصفحة لا يصدّر إلّا ما يعرفه Next */
const PRIVACY_UPDATED = '2026-12-04'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/confidentialite', t), title: t.legal.privacyTitle }
}

/**
 * سياسة الخصوصية — رابطها يطلبه المتجران. مكتوبة ممّا تفعله المنصّة فعلاً: ما تطلبه النماذج، من
 * يرى ماذا (الصلاحيات، طلبات الشركاء)، المزوّدون التقنيون الثلاثة، وكعكة الجلسة وحدها.
 * إن تبدّل شيء من هذا في الشفرة، يتبدّل النصّ وتاريخه.
 */
export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const l = t.legal

  const list = (items: readonly string[]) => (
    <ul className="mt-2 grid list-disc gap-1.5 ps-5 text-sm leading-7 text-ink-soft marker:text-gold">
      {items.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  )
  const sections: { id: string; title: string; body: React.ReactNode }[] = [
    { id: 'responsable', title: l.whoTitle, body: <p className="mt-2 text-sm leading-7 text-ink-soft">{l.whoBody}</p> },
    { id: 'donnees', title: l.collectTitle, body: list(l.collect) },
    { id: 'finalites', title: l.whyTitle, body: list(l.why) },
    { id: 'destinataires', title: l.whoSeesTitle, body: list(l.whoSees) },
    { id: 'cookies', title: l.cookiesTitle, body: <p className="mt-2 text-sm leading-7 text-ink-soft">{l.cookies}</p> },
    { id: 'conservation', title: l.keepTitle, body: <p className="mt-2 text-sm leading-7 text-ink-soft">{l.keep}</p> },
    { id: 'securite', title: l.securityTitle, body: <p className="mt-2 text-sm leading-7 text-ink-soft">{l.security}</p> },
    {
      id: 'droits',
      title: l.rightsTitle,
      body: (
        <>
          <p className="mt-2 text-sm leading-7 text-ink-soft">{l.rights}</p>
          <p className="mt-2">
            <a href={`mailto:${COMPANY.email}`} dir="ltr" className="text-base font-bold text-brand underline underline-offset-4">
              {COMPANY.email}
            </a>
          </p>
          <p className="mt-2 text-sm leading-7 text-ink-soft">{l.deleteNote}</p>
        </>
      ),
    },
    { id: 'modifications', title: l.changesTitle, body: <p className="mt-2 text-sm leading-7 text-ink-soft">{l.changes}</p> },
  ]

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/confidentialite" />

      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{l.privacyTitle}</h1>
        <p className="mt-1 text-xs text-muted">
          {l.updated}: <span className="num">{formatDate(PRIVACY_UPDATED)}</span>
        </p>
        <p className="mt-3 text-sm leading-7 text-ink-soft sm:text-base">{l.privacyLede}</p>

        <div className="mt-5 grid gap-3">
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-20 rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <h2 className="display text-base font-bold text-brand sm:text-lg">{s.title}</h2>
              {s.body}
            </section>
          ))}
        </div>

        <p className="mt-6 text-sm">
          <Link href={`/${locale}/contact#mentions`} className="font-semibold text-brand underline underline-offset-4">
            {l.companyTitle}
          </Link>
        </p>
      </main>
    </div>
  )
}
