import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import TeamWho from '@/components/TeamWho'
import { btnGhost, btnPrimary } from '@/components/ui'
import { TEAM_PHOTO } from '@/lib/company'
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
  return { ...pageSeo(locale, '/presentation', t), title: t.site.about }
}

/** «Présentation de AL LABINA» (§12.1): ما هي، لمن، وكيف تشتغل — بلا وعد لا تسنده المنصّة */
export default async function PresentationPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)

  const blocks = [
    [t.site.aboutCitizenTitle, t.site.aboutCitizenBody],
    [t.site.aboutSupplierTitle, t.site.aboutSupplierBody],
    [t.site.aboutMethodTitle, t.site.aboutMethodBody],
  ] as const

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/presentation" />
      <main className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
        <h1 className="display text-3xl font-extrabold text-brand sm:text-4xl">{t.site.aboutTitle}</h1>
        <p className="mt-1 text-lg font-semibold text-gold">{t.tagline}</p>
        <p className="mt-4 text-ink-soft">{t.site.aboutLede}</p>

        {/*
          «تعرّف على فريقنا» (24/11/2026) يفتح هنا: التصويرة، من يتعاقد معك ومن يتابع ورشتك — بكلام صاحب المشروع.
          لا اسم ولا وجه لم يعطه هو: يوم يبعث التصويرة الحقيقية والأسماء، مكانها هذا القسم.
        */}
        <section id="equipe" className="mt-8 scroll-mt-24 overflow-hidden rounded-2xl border border-line bg-surface">
          {/* التصويرة تحت عنوان «فريق اللَّبنة» تُقرأ «هذا فريقنا»: لا تُعرض هنا إلّا تصويرة الفريق الحقيقية (lib/company.ts) */}
          {TEAM_PHOTO.isTeam && (
            // eslint-disable-next-line @next/next/no-img-element -- صورة ثابتة في public/accueil
            <img src={TEAM_PHOTO.src} alt={t.accueil.teamPhotoAlt} width={1600} height={1000} className="aspect-[16/9] w-full object-cover" />
          )}
          <div className="p-5">
            <h2 className="display text-xl font-bold text-brand">{t.accueil.teamTitle}</h2>
            <p className="mt-2 text-sm leading-7 text-ink-soft">{t.accueil.heroBody}</p>
            <TeamWho t={t} as="h3" className="mt-5 border-t border-line pt-4" />
          </div>
        </section>

        <div className="mt-8 grid gap-4">
          {blocks.map(([title, body]) => (
            <section key={title} className="rounded-2xl border border-line bg-surface p-5">
              <h2 className="display text-lg font-bold text-brand">{title}</h2>
              <p className="mt-1 text-sm leading-7 text-ink-soft">{body}</p>
            </section>
          ))}
        </div>

        <p className="mt-6 rounded-lg bg-surface-2 px-4 py-3 text-xs leading-6 text-ink-soft">{t.site.aboutNote}</p>

        <div className="mt-8 flex flex-wrap gap-2">
          <Link href={`/${locale}/commencer`} className={btnPrimary}>
            {t.journey.title}
          </Link>
          <Link href={`/${locale}/comment-ca-marche`} className={btnGhost}>
            {t.site.how}
          </Link>
        </div>
      </main>
    </div>
  )
}
