import LoopTrack from '@/components/LoopTrack'
import ModelCard from '@/components/ModelCard'
import { ROLL_CARD_SIZES } from '@/lib/file-image'
import type { Dict, Locale } from '@/lib/i18n'
import type { HouseModel } from '@/lib/model-queries'

/**
 * نماذج المساكن تدور وحدها (صاحب المشروع، 29/11/2026): «نحبهم يدوروا … يقعدوا ديما يمشيوا ويدوروا،
 * وخلّي الخدم ليهم التوالى هما الأولين» — القائمة بالأحدث في الأوّل (getPublishedModels).
 *
 * نفس دوران واجهة الشركاء (components/AdShowcase.tsx، «.banner-strip» في app/globals.css): يقف كي تمرّ
 * عليه الفأرة أو تضغط عليه، ومن طلب في جهازه «حركة أقلّ» يلقاه سطراً يتسحب بالصبع بلا دوران.
 */
export default function ModelsRoll({ models, locale, t, id }: { models: HouseModel[]; locale: Locale; t: Dict; id?: string }) {
  if (models.length === 0) return null
  // القائمة تُكرَّر حتّى تملأ أعرض شاشة (اثنتا عشرة بطاقة)، ثمّ تُنسخ مرّة ثانية: نصف العرض = دورة كاملة
  const times = Math.max(1, Math.ceil(12 / models.length))
  const loop = Array.from({ length: times }, () => models).flat()
  const item = (model: HouseModel, key: string, hidden: boolean) => (
    <li key={key} aria-hidden={hidden || undefined} className="grid w-64 shrink-0 sm:w-72 lg:w-[22rem]">
      <ModelCard model={model} locale={locale} t={t} hidden={hidden} sizes={ROLL_CARD_SIZES} />
    </li>
  )
  return (
    <div id={id} className="banner-strip models-roll">
      {/* النسخة الثانية للدوران يزيدها المتصفّح (components/LoopTrack.tsx، السرعة 7) */}
      <LoopTrack className="banner-track banner-track--big" style={{ animationDuration: `${loop.length * 6}s` }}>
        {loop.map((m, i) => item(m, `a-${i}`, i >= models.length))}
      </LoopTrack>
    </div>
  )
}
