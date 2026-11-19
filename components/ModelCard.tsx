import Link from 'next/link'
import PartnerLogo from '@/components/PartnerLogo'
import { formatQuantity } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { HouseModel } from '@/lib/model-queries'
import { coverOf } from '@/lib/models'

/**
 * بطاقة نموذج مسكن: من صمّمه، صورته، مساحته، غرفه وطوابقه — في المعرض وفي الصفحة الأولى.
 *
 * «كلّ نموذج باش يبدا فوق منّو حاجة فيها الأرشيتاكت X مثلاً، اللوجو نتاعو ولّا اسمو … باش نفهّمو
 * العباد والأرشيتاكت كيفاش باش تظهر البيبليكاسيون نتاعهم» (صاحب المشروع، 19/11/2026).
 * نموذجٌ بلا معماري حقيقي يحمل «المعماري X» مع كلمة «مثال»: لا اسم مخترَع يُقدَّم كأنّه حقيقي.
 */
export default function ModelCard({ model, locale, t }: { model: HouseModel; locale: Locale; t: Dict }) {
  const cover = coverOf(model.images)
  const title = locale === 'fr' ? model.title_fr : model.title_ar
  return (
    <Link
      href={`/${locale}/modeles/${model.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition hover:-translate-y-0.5 hover:border-gold-light hover:shadow-lg"
    >
      <div className="model-author flex items-center gap-2 border-b border-line px-3 py-2">
        <PartnerLogo id={null} name={model.architect_name ?? 'X'} size="sm" />
        <span className="display min-w-0 flex-1 truncate text-sm font-bold text-brand">{model.architect_name ?? t.archi.exampleName}</span>
        {!model.architect_name && <span className="shrink-0 rounded-full bg-gold-soft px-2 py-0.5 text-[11px] font-bold text-gold">{t.archi.exampleTag}</span>}
      </div>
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
