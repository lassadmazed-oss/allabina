import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { CitizenNameInput } from '@/components/PublicPicks'
import PublicHeader from '@/components/PublicHeader'
import Turnstile from '@/components/Turnstile'
import { Banner, Field, Flash, btnGhost, btnPrimary } from '@/components/ui'
import { bookConsultationAction } from '@/lib/actions/consultation'
import { getSession } from '@/lib/auth'
import { CONSULT_STAGES, CONSULT_STARTS, consultQuery } from '@/lib/consultation'
import { formatMoney, formatQuantity } from '@/lib/format'
import { wilayaPlace } from '@/lib/hasiba'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { publicGovernorates } from '@/lib/public-cache'
import { NOINDEX } from '@/lib/seo'
import { choicesFrom, getSimulatorConfig, runSimulation } from '@/lib/simulator-data'
import { POOL_PARAM, POOL_TEXT, describePool, poolAdd, poolFromParam } from '@/lib/pool/estimate'

// طلب شخصي (مدخلات في العنوان): ما يتعدّش لـGoogle
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { ...NOINDEX, title: getDict(toLocale((await params).locale)).consult.title }
}

const one = (v: string | string[] | undefined): string => (typeof v === 'string' ? v : '')
const choice =
  'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm font-semibold text-ink has-[:checked]:border-brand has-[:checked]:bg-brand-soft'

/**
 * «احجز استشارة» (05/12/2026، من إضافات ملفّ Gemini اللي اختارها صاحب المشروع): زرّ تحت نتيجة الحاسبة ← هذي الشاشة
 * («كلّ زرّ شاشة جديدة»). التقدير يتحسب من جديد من العنوان ويتعرض فوق الفورم، والطلب يمشي بيه. الجواب فوق، والفورم
 * يتخبّى بعد ما يوصل. ما يتبعث للزائر حتّى SMS ولا إيميل: الفريق يكلّمو.
 */
export default async function ConsultationPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.consult
  const query = consultQuery(new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : []))).toString())
  const asked = one(sp.area) !== ''
  const [session, config, governorates, run] = await Promise.all([
    getSession(),
    getSimulatorConfig(),
    publicGovernorates(),
    asked ? runSimulation({ type: sp.type, stage: sp.stage, area: sp.area, floors: sp.floors, choices: choicesFrom(sp), method: one(sp.method), normalOnly: true }) : Promise.resolve(null),
  ])
  const ok = run?.ok ? run : null
  const snap = ok?.result.hasiba ?? null
  const wilaya = snap?.wilaya ? wilayaPlace(governorates, snap.wilaya) : null
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)
  const booked = one(sp.ok) === 'consult_booked'
  // «مسبح (اختياري)»: داخل في المدى، على سطر وحدو (owner 14/12; h_pool يمشي مع الطلب: consultQuery يخلّي خانات h_…)
  const pool = ok ? poolFromParam(one(sp[POOL_PARAM])) : null
  const poolIn = poolAdd(pool, config.settings.tax_mode === 'ttc' ? 'ttc' : 'ht', config.settings.vat_rate)
  const calc = `/${locale}/simulateur?kind=construction`

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/simulateur/consultation" />
      <main id="contenu" className="mx-auto max-w-3xl px-4 py-5 sm:py-8">
        {booked ? (
          <div id="consult-done" className="mb-5">
            <Banner tone="ok">
              <strong>{c.doneTitle}</strong> — {c.doneText}
            </Banner>
          </div>
        ) : (
          <Flash err={one(sp.err) || undefined} t={t} />
        )}

        <h1 className="display text-2xl font-extrabold text-brand-deep sm:text-3xl">{c.title}</h1>
        {!booked && <p className="mt-2 text-sm leading-7 text-ink-soft">{c.lede}</p>}

        <section id="consult-estimate" className="mt-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <h2 className="text-xs font-semibold text-muted">{c.estimate}</h2>
          {ok ? (
            <>
              <p className="mt-1 text-sm font-semibold text-ink">
                {t.requests.types[ok.type]} · <span className="num">{formatQuantity(ok.input.area)}</span> {t.projects.squareMeters} · <span className="num">{floorLabel(ok.input.floors)}</span> ·{' '}
                {t.sim.stages[ok.stage].name}
                {wilaya ? ` · ${nameOf(locale, wilaya)}` : ''}
              </p>
              <p className="display mt-2 text-xl font-extrabold text-brand-deep">
                {t.sim.between} <span className="num">{formatMoney(ok.result.low + poolIn.low, locale)}</span>
                <AmountWords amount={ok.result.low + poolIn.low} locale={locale} className="mb-1 text-xs font-normal" />
                {t.sim.and} <span className="num">{formatMoney(ok.result.high + poolIn.high, locale)}</span>
                <AmountWords amount={ok.result.high + poolIn.high} locale={locale} className="text-xs font-normal" />
              </p>
              <p className="mt-1 text-xs text-muted">{config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt}</p>
              {pool && (
                <p id="consult-pool" className="mt-3 border-t border-line pt-3 text-sm">
                  <span className="font-semibold text-ink">{POOL_TEXT.ofWhich[locale]}:</span> {describePool(pool, locale)}
                  <span className="mt-0.5 block text-xs text-muted">{POOL_TEXT.inTotal[locale]}</span>
                </p>
              )}
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-ink-soft">{c.noEstimate}</p>
              <Link href={calc} className={`${btnGhost} mt-3`}>
                {c.calc}
              </Link>
            </>
          )}
        </section>

        {!booked && (
          <form id="consult-form" action={bookConsultationAction} className="mt-5 grid scroll-mt-20 gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="q" value={ok ? query : ''} />
            {/* خانة لا يراها الإنسان: من ملأها روبوت */}
            <div aria-hidden="true" className="hidden">
              <label>
                Company URL
                <input name="company_url" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t.citizens.fullName}>
                <CitizenNameInput id="consult-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={session?.citizenId ? session.fullName : undefined} className="ui-input" />
              </Field>
              <Field label={t.citizens.phone} hint={t.citizens.phoneHint}>
                <input id="consult-phone" name="phone" type="tel" dir="ltr" required inputMode="numeric" autoComplete="tel" className="ui-input" />
              </Field>
            </div>
            <fieldset id="consult-stage">
              <legend className="mb-2 text-sm font-bold text-ink">{c.stage}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {CONSULT_STAGES.map((s) => (
                  <label key={s} className={choice}>
                    <input type="radio" name="project_stage" value={s} required className="size-4 accent-brand" />
                    {c.stages[s]}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset id="consult-start">
              <legend className="mb-2 text-sm font-bold text-ink">{c.start}</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {CONSULT_STARTS.map((s) => (
                  <label key={s} className={choice}>
                    <input type="radio" name="start_when" value={s} required className="size-4 accent-brand" />
                    {c.starts[s]}
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="text-xs leading-6 text-muted">{c.privacy}</p>
            <button id="consult-send" type="submit" className={`${btnPrimary} min-h-12`}>
              {c.send}
            </button>
            <Turnstile />
          </form>
        )}
      </main>
    </div>
  )
}
