import Link from 'next/link'
import { formatQuantity } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { HouseModel } from '@/lib/model-queries'
import { coverOf } from '@/lib/models'

/** بطاقة نموذج مسكن: صورته، مساحته، غرفه وطوابقه — في المعرض وفي الصفحة الأولى */
export default function ModelCard({ model, locale, t }: { model: HouseModel; locale: Locale; t: Dict }) {
  const cover = coverOf(model.images)
  const title = locale === 'fr' ? model.title_fr : model.title_ar
  return (
    <Link
      href={`/${locale}/modeles/${model.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition hover:-translate-y-0.5 hover:border-gold-light hover:shadow-lg"
    >
      <div className="relative aspect-[3/2] overflow-hidden bg-brand-soft">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/files/model/${cover.id}`} alt={title} loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-[1.03]" />
        ) : (
          <span className="display absolute inset-0 grid place-items-center text-3xl font-extrabold text-brand/30">{t.brand}</span>
        )}
        <span className="num absolute start-3 top-3 rounded-full bg-white/95 px-3 py-1 text-sm font-extrabold text-brand shadow">
          {formatQuantity(model.area_m2)} {t.projects.squareMeters}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="display text-lg font-bold text-brand">{title}</h3>
        {model.architect_name && (
          <p className="mt-0.5 text-xs font-semibold text-gold">
            {t.archi.designedBy}: {model.architect_name}
          </p>
        )}
        <p className="mt-1 text-sm text-muted">
          {(t.requests.types as Record<string, string>)[model.housing_type] ?? model.housing_type}
          {model.bedrooms !== null && (
            <>
              {' · '}
              {t.models.bedrooms}: <span className="num font-semibold text-ink">{formatQuantity(model.bedrooms)}</span>
            </>
          )}
          {' · '}
          {t.sim.floors}: <span className="num font-semibold text-ink">{formatQuantity(model.floors)}</span>
        </p>
        <span className="mt-3 text-sm font-semibold text-gold group-hover:underline">{t.models.see}</span>
      </div>
    </Link>
  )
}
