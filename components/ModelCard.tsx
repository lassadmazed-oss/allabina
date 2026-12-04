import Link from 'next/link'
import PartnerLogo from '@/components/PartnerLogo'
import { formatQuantity } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { HouseModel } from '@/lib/model-queries'
import { coverOf } from '@/lib/models'
import { inLocale } from '@/lib/french-text'
import { fileImage } from '@/lib/file-image'

/**
 * بطاقة نموذج مسكن: من صمّمه، صورته، مساحته، غرفه وطوابقه — في المعرض وفي الصفحة الأولى.
 *
 * «كلّ نموذج باش يبدا فوق منّو حاجة فيها الأرشيتاكت X مثلاً، اللوجو نتاعو ولّا اسمو … باش نفهّمو
 * العباد والأرشيتاكت كيفاش باش تظهر البيبليكاسيون نتاعهم» (صاحب المشروع، 19/11/2026).
 * نموذجٌ بلا معماري حقيقي يحمل «المعماري X» مع كلمة «مثال»: لا اسم مخترَع يُقدَّم كأنّه حقيقي.
 *
 * `row`: على الهاتف صفّ قصير (الصورة ثمّ النصّ) بدل بطاقة طويلة — للمعرض حيث النماذج كثيرة
 * («كتيبة برشا وماهيش منظّمة»، 19/11/2026). من اللوحة فما فوق: البطاقة كما هي.
 *
 * `hidden`: نسخة في الشريط الدوّار (components/ModelsRoll.tsx) — ما تتقراش وما يوصللهاش زرّ Tab.
 * `sizes`: عرض الصورة كي البطاقة موش في شبكة (السطر الدوّار: ROLL_CARD_SIZES)، باش التليفون ياخو المقاس اللي يلزمو.
 * `priority` (السرعة 12): البطاقة اللي تبان أوّل ما تتحلّ الصفحة (فوق «النماذج»): صورتها ما تستنّاش (`eager`)، والأولى قبل
 * كلّ شيء (`high`). كانت «lazy» والمتصفّح ما يطلبها كان بعد ما يرسم الصفحة: هي أكبر حاجة في الشاشة الأولى.
 */
export default function ModelCard({
  model,
  logo = null,
  locale,
  t,
  row = false,
  hidden = false,
  sizes,
  priority,
}: {
  model: HouseModel
  /** شعار المعماري اللي صمّمو (04/12/2026، «الاركيتكت اللوغو نتاعو اسمه») — lib/architect-works.ts `architectLogos` */
  logo?: string | null
  locale: Locale
  t: Dict
  row?: boolean
  hidden?: boolean
  sizes?: string
  priority?: 'high' | 'eager'
}) {
  const cover = coverOf(model.images)
  const title = locale === 'fr' ? model.title_fr : model.title_ar
  const architect = inLocale(locale, model, ['architect_name']).architect_name
  return (
    <Link
      href={`/${locale}/modeles/${model.slug}`}
      tabIndex={hidden ? -1 : undefined}
      className={`group overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition hover:-translate-y-0.5 hover:border-gold-light hover:shadow-lg ${row ? 'grid grid-cols-[42%_minmax(0,1fr)] grid-rows-[auto_1fr] sm:flex sm:flex-col' : 'flex flex-col'}`}
    >
      <div className={`model-author flex items-center gap-2 border-b border-line ${row ? 'col-start-2 row-start-1 px-2.5 py-1.5 sm:px-3 sm:py-2' : 'px-3 py-2'}`}>
        <PartnerLogo id={model.architect_id ? logo : null} name={architect ?? 'X'} size="sm" />
        <span className="display min-w-0 flex-1 truncate text-sm font-bold text-brand">{architect ?? t.archi.exampleName}</span>
        {!model.architect_name && <span className="shrink-0 rounded-full bg-gold-soft px-2 py-0.5 text-[11px] font-bold text-gold">{t.archi.exampleTag}</span>}
      </div>
      <div className={`relative overflow-hidden bg-brand-soft ${row ? 'col-start-1 row-span-2 row-start-1 min-h-28 sm:aspect-[3/2] sm:min-h-0' : 'aspect-[3/2]'}`}>
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img {...fileImage(`/api/files/model/${cover.id}`, 'card', sizes ?? (row ? '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 42vw' : undefined))} alt={hidden ? '' : title} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority === 'high' ? 'high' : undefined} className={`size-full object-cover transition duration-500 group-hover:scale-[1.03] ${row ? 'absolute inset-0 sm:static' : ''}`} />
        ) : (
          <span className="display absolute inset-0 grid place-items-center text-3xl font-extrabold text-brand/30">{t.brand}</span>
        )}
        <span className={`num absolute rounded-full bg-white/95 font-extrabold text-brand shadow ${row ? 'start-2 top-2 px-2 py-0.5 text-xs sm:start-3 sm:top-3 sm:px-3 sm:py-1 sm:text-sm' : 'start-3 top-3 px-3 py-1 text-sm'}`}>
          {formatQuantity(model.area_m2)} {t.projects.squareMeters}
        </span>
      </div>
      <div className={`flex flex-1 flex-col ${row ? 'col-start-2 row-start-2 p-2.5 sm:p-4' : 'p-4'}`}>
        <h3 className={`display font-bold text-brand ${row ? 'text-sm sm:text-lg' : 'text-lg'}`}>{title}</h3>
        <p className={`mt-1 text-muted ${row ? 'text-xs leading-5 sm:text-sm' : 'text-sm'}`}>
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
        <span className={`mt-3 text-sm font-semibold text-gold group-hover:underline ${row ? 'hidden sm:inline' : ''}`}>{t.models.see}</span>
      </div>
    </Link>
  )
}
