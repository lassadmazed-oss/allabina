import ArchitectWorkCard from '@/components/ArchitectWorkCard'
import LoopTrack from '@/components/LoopTrack'
import ModelCard from '@/components/ModelCard'
import { mixRoll, type ArchitectWork, type RollItem } from '@/lib/architect-works'
import { ROLL_CARD_SIZES } from '@/lib/file-image'
import type { Dict, Locale } from '@/lib/i18n'
import type { HouseModel } from '@/lib/model-queries'

/**
 * نماذج المساكن تدور وحدها (صاحب المشروع، 29/11/2026): «نحبهم يدوروا … يقعدوا ديما يمشيوا ويدوروا،
 * وخلّي الخدم ليهم التوالى هما الأولين» — القائمة بالأحدث في الأوّل (getPublishedModels).
 *
 * ومعاهم صورة وحدة من أعمال كلّ معماري (04/12/2026، `works`): نموذج ثمّ عمل معماري (lib/architect-works.ts)، باللوغو
 * والاسم. وبطاقة النموذج اللي صمّمو معماري فيها اللوغو متاعو (`logos`).
 *
 * نفس سطر واجهة الشركاء (components/LoopTrack.tsx): يدور وحدو، يتسحب باليد، يوقف كي تحطّ عليه صبعك ولّا الفأرة،
 * ويرجع يدور بعد أربع ثواني. ومن طلب في جهازه «حركة أقلّ» يلقاه سطراً يتسحب بلا دوران.
 *
 * `priority` (السرعة 12، 04/12/2026): كي الشريط في أعلى الصفحة («النماذج»)، صورة البطاقتين الأولين ما تستنّاش —
 * الأولى هي أكبر حاجة في الشاشة الأولى في التليفون، وكانت «lazy».
 */
export default function ModelsRoll({
  models,
  works = [],
  logos,
  locale,
  t,
  id,
  priority = false,
}: {
  models: HouseModel[]
  works?: readonly ArchitectWork[]
  logos?: ReadonlyMap<string, string | null>
  locale: Locale
  t: Dict
  id?: string
  priority?: boolean
}) {
  const items = mixRoll(models, works)
  if (items.length === 0) return null
  // القائمة تُكرَّر حتّى تملأ أعرض شاشة (اثنتا عشرة بطاقة)، ثمّ تُنسخ مرّة ثانية: نصف العرض = دورة كاملة
  const times = Math.max(1, Math.ceil(12 / items.length))
  const loop = Array.from({ length: times }, () => items).flat()
  const item = (x: RollItem, key: string, hidden: boolean, first?: 'high' | 'eager') => (
    <li key={key} aria-hidden={hidden || undefined} className="grid w-64 shrink-0 sm:w-72 lg:w-[22rem]">
      {x.kind === 'model' ? (
        <ModelCard model={x.model} logo={x.model.architect_id ? logos?.get(x.model.architect_id) : null} locale={locale} t={t} hidden={hidden} sizes={ROLL_CARD_SIZES} priority={first} />
      ) : (
        <ArchitectWorkCard work={x.work} locale={locale} t={t} hidden={hidden} sizes={ROLL_CARD_SIZES} />
      )}
    </li>
  )
  return (
    // النسخة الثانية للدوران يزيدها المتصفّح (components/LoopTrack.tsx، السرعة 7)
    <LoopTrack id={id} className="banner-strip models-roll" trackClassName="banner-track banner-track--big" seconds={loop.length * 6} arrows={{ prev: t.app.rollPrev, next: t.app.rollNext }}>
      {loop.map((x, i) => item(x, `a-${i}`, i >= items.length, !priority || i > 1 ? undefined : i === 0 ? 'high' : 'eager'))}
    </LoopTrack>
  )
}
