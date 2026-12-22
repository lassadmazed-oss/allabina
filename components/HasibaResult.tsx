import Link from 'next/link'
import Icon from '@/components/Icon'
import { btnGhost, btnPrimary } from '@/components/ui'
import { companyWhatsappHref } from '@/lib/company'
import { formatNumber } from '@/lib/format'
import { durationOf, regionOf, type HasibaParams, type HasibaSnapshot } from '@/lib/hasiba'
import type { Dict, Locale } from '@/lib/i18n'
import { STAGE_PARTS, type Stage } from '@/lib/simulator'

/** اختيارات الحاسبة كسطور «العنوان: الاختيار» — للنتيجة، للطباعة وللإدارة */
export function hasibaChoiceRows(snapshot: HasibaSnapshot, t: Dict, locale: Locale, wilayaName: string | null): [string, string][] {
  const h = t.hasiba
  const c = snapshot.choices
  const yes = (v: boolean) => (v ? h.yes : h.no)
  return [
    [h.regionLabel, `${wilayaName ? `${wilayaName} · ` : ''}${locale === 'fr' ? snapshot.region.label_fr : snapshot.region.label_ar}`],
    [h.walls, h.wallsOpts[c.walls].name],
    [h.foundation, h.foundationOpts[c.foundation].name],
    [h.toggles.bpe.name, yes(c.bpe)],
    [h.sanitary, h.sanitaryOpts[c.sanitary].name],
    [h.toggles.etanch.name, yes(c.etanch)],
    [h.toggles.somfy.name, yes(c.somfy)],
    [h.toggles.clim.name, yes(c.clim)],
    [h.toggles.solar.name, yes(c.solar)],
    [h.standing, h.standingOpts[c.standing].name],
    [h.flooring, h.flooringOpts[c.flooring]],
    [h.alu, h.aluOpts[c.alu]],
    [h.door, h.doorOpts[c.door]],
  ]
}

export function hasibaQuantityRows(snapshot: HasibaSnapshot, t: Dict): [string, string, string][] {
  const h = t.hasiba
  const q = snapshot.quantities
  return [
    [h.q.cement, formatNumber(q.cementBags), h.units.bags],
    [h.q.steel, formatNumber(q.steelTons, Number.isInteger(q.steelTons) ? 0 : 1), h.units.tons],
    [h.q.concrete, formatNumber(q.concreteM3), h.units.m3],
    [snapshot.choices.walls === 'blocs' ? h.q.blocs : h.q.briques, formatNumber(q.wallUnits), h.units.pieces],
    [h.q.tiles, formatNumber(q.tilesM2), h.units.m2],
    [h.q.cales, formatNumber(q.cales), h.units.pieces],
  ]
}

/**
 * تحت التقدير، كي «الحاسبة الذكية» هي اللي حسبت: اختياراته، نصيحة الجهة، المدّة والكمّيات التقريبية، و«اطبع ملخّص
 * التقدير» + «احكي معانا على واتساب» (رقم الشركة، «فيه واتساب» — 05/12/2026) بملخّص جاهز.
 */
export default function HasibaResultBlock({
  locale,
  t,
  snapshot,
  params,
  stage,
  wilayaName,
  printHref,
  consultHref,
  waText,
}: {
  locale: Locale
  t: Dict
  snapshot: HasibaSnapshot
  params: HasibaParams
  stage: Stage
  wilayaName: string | null
  printHref: string
  /** «احجز استشارة» (05/12/2026): شاشة وحدها بنفس المدخلات */
  consultHref: string
  waText: string
}) {
  const h = t.hasiba
  const region = regionOf(params, snapshot.wilaya)
  const advice = locale === 'fr' ? region.advice_fr : region.advice_ar
  const withFinishes = (STAGE_PARTS[stage] as readonly string[]).includes('finitions')
  return (
    <div id="h-result" className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <p className="display text-lg font-extrabold text-brand-deep">{h.inputsTitle}</p>
      <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
        {hasibaChoiceRows(snapshot, t, locale, wilayaName).map(([label, value]) => (
          <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line/60 pb-1.5">
            <dt className="text-muted">{label}</dt>
            <dd className="font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      {advice && (
        <div id="h-result-advice" className="mt-4 rounded-xl border border-gold-light bg-gold-soft px-3.5 py-2.5 text-sm leading-7 text-ink">
          <p className="flex items-center gap-2 text-xs font-bold text-ink-soft">
            <Icon name="bulb" className="size-4" />
            {h.advice}
          </p>
          <p className="mt-1">{advice}</p>
        </div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div id="h-result-duration" className="rounded-xl bg-surface-2 px-3.5 py-3">
          <p className="flex items-center gap-2 text-xs font-semibold text-muted">
            <Icon name="clock" className="size-4" />
            {h.duration}
          </p>
          <p className="mt-1 text-lg font-extrabold text-brand">
            <span dir="ltr" className="num">
              {durationOf(snapshot, h).min} – {durationOf(snapshot, h).max}
            </span>{' '}
            {durationOf(snapshot, h).unit}
          </p>
          <p className="text-xs text-muted">{durationOf(snapshot, h).note}</p>
        </div>
        <details id="h-result-quantities" className="rounded-xl bg-surface-2 px-3.5">
          {/* 44 بكسل للصبع (أوديت 05/12/2026): الحشو على السطر نفسو، موش على الصندوق */}
          <summary className="cursor-pointer py-3.5 text-xs font-semibold text-muted">{h.quantities}</summary>
          <dl className="grid gap-1 pb-3 text-sm">
            {hasibaQuantityRows(snapshot, t).map(([label, value, unit]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-ink-soft">{label}</dt>
                <dd className="font-semibold">
                  <span className="num">{value}</span> {unit}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      </div>

      {withFinishes && <p className="mt-3 rounded-lg bg-brand-soft px-3 py-2 text-xs leading-6 text-ink">{h.levelNote}</p>}

      <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
        <Link id="h-consult" href={consultHref} className={`${btnPrimary} min-h-12 gap-2`}>
          <Icon name="phone" className="size-5" />
          {h.consult}
        </Link>
        <Link id="h-print" href={printHref} className={`${btnGhost} min-h-12 gap-2`}>
          <Icon name="file" className="size-5" />
          {h.print}
        </Link>
        <a id="h-whatsapp" href={companyWhatsappHref(waText)} target="_blank" rel="noopener noreferrer" className={`${btnGhost} min-h-12 gap-2`}>
          <Icon name="chat" className="size-5" />
          {h.whatsapp}
        </a>
        <Link href={`/${locale}/etapes`} className="inline-flex min-h-12 items-center px-2 text-sm font-semibold text-brand underline underline-offset-4">
          {h.phasesLink}
        </Link>
        {/* برنامج «لبنة بلبنة» (05/12/2026): نفس الدار، مرحلة بمرحلة حسب الجيب */}
        <Link id="h-lbina" href={`/${locale}/brique-par-brique`} className="inline-flex min-h-12 items-center gap-1.5 px-2 text-sm font-semibold text-brand underline underline-offset-4">
          <Icon name="layers" className="size-4" />
          {t.lbina.fromCalc}
        </Link>
      </div>
    </div>
  )
}
