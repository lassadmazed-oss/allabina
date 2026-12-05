import Link from 'next/link'
import Icon from '@/components/Icon'
import PublicHeader from '@/components/PublicHeader'
import { btnGhost, btnGold } from '@/components/ui'
import { isolateNumbers } from '@/lib/format'
import { publicHasiba } from '@/lib/public-cache'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'

/** صفحة عمومية مخبّية (كيما /presentation): المراحل تتبدّل من الإدارة («الحاسبة الذكية» ← «المدّة والمراحل») */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/etapes', t), title: t.etapes.title }
}

/**
 * «مراحل البناء» (05/12/2026، من ملفّ al_labina.html، صاحب المشروع: «المدة تقريبية … ومدة كل مرحلة … وبارامترابل من
 * الإدارة»): ستّة مراحل، لكلّ وحدة نصيبها من الميزانية ومدّتها ونصيحة. الأرقام في النصّ تتعزل (ما تنقلبش).
 */
export default async function PhasesPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const e = t.etapes
  const { params: hp } = await publicHasiba()
  const fr = locale === 'fr'
  const pick = (ar: string, frText: string) => isolateNumbers(fr && frText ? frText : ar)

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/etapes" />
      <main id="contenu" className="mx-auto max-w-4xl px-4 py-8 sm:py-12">
        <h1 className="display text-3xl font-extrabold text-brand sm:text-4xl">{e.title}</h1>
        <p className="mt-3 max-w-2xl leading-7 text-ink-soft">{e.lede}</p>

        <ol id="etapes-list" className="mt-8 grid gap-4">
          {hp.phases.map((phase) => (
            <li key={phase.num} id={`etape-${phase.num}`} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="sim-step-num num shrink-0" aria-hidden>
                  {phase.num}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="display text-lg font-bold text-brand-deep sm:text-xl">{pick(phase.title_ar, phase.title_fr)}</h2>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-soft px-2.5 py-1 text-ink">
                      <Icon name="coins" className="size-4" />
                      {pick(phase.share_ar, phase.share_fr)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-ink-soft">
                      <Icon name="clock" className="size-4" />
                      <span className="sr-only">{e.duration}: </span>
                      {pick(phase.duration_ar, phase.duration_fr)}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-7 text-ink-soft">{pick(phase.desc_ar, phase.desc_fr)}</p>
                  {(phase.tip_ar || phase.tip_fr) && (
                    <div className="mt-3 rounded-xl border border-gold-light bg-gold-soft/60 px-3.5 py-2.5 text-sm leading-7 text-ink">
                      <p className="flex items-center gap-2 text-xs font-bold text-ink-soft">
                        <Icon name="bulb" className="size-4" />
                        {e.tip}
                      </p>
                      <p className="mt-1">{pick(phase.tip_ar, phase.tip_fr)}</p>
                    </div>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>

        <p className="mt-6 rounded-lg bg-surface-2 px-4 py-3 text-xs leading-6 text-ink-soft">{e.note}</p>

        <div className="mt-8 flex flex-wrap gap-2">
          <Link href={`/${locale}/simulateur?kind=construction`} className={`${btnGold} min-h-12 gap-2`}>
            <Icon name="calc" className="size-5" />
            {e.cta}
          </Link>
          <Link href={`/${locale}/commencer`} className={`${btnGhost} min-h-12`}>
            {t.annuaire.start}
          </Link>
          {/* برنامج «لبنة بلبنة» (05/12/2026): المراحل الستّة مفصّلة على 20 لبنة بكلفتها */}
          <Link id="etapes-lbina" href={`/${locale}/brique-par-brique`} className={`${btnGhost} min-h-12 gap-2`}>
            <Icon name="layers" className="size-5" />
            {isolateNumbers(t.lbina.fromPhases)}
          </Link>
        </div>
      </main>
    </div>
  )
}
