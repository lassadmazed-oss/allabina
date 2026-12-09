import Link from 'next/link'
import Icon from '@/components/Icon'
import { SpaceIcon } from '@/components/SpaceIcon'
import type { EquipeDict } from '@/lib/i18n/esp-equipe'
import type { TacheDef, TacheKey } from '@/lib/tache'

/**
 * بطاقات مهام الشخص (T0 … T8، «استوديو التصميم»): نفس البطاقات في شاشة «مهامي» وفي المعاينة الحيّة متاع المدير (T0) —
 * باش اللي يشوفو المدير هو بالضبط اللي يشوفو الشخص. الأولى بإطار أصفر، كلّ وحدة برمزها، وصفها، وزرّها.
 * بلا قاعدة وبلا خادم: تتستعمل في الصفحة وفي المعاينة (مكوّن المتصفّح).
 */
export default function TaskCards({
  defs,
  words,
  locale,
  counts = {},
  preview = false,
  compact = false,
}: {
  defs: readonly Pick<TacheDef, 'key' | 'code' | 'icon'>[]
  words: EquipeDict
  locale: string
  /** كم حاجة تستنّى في كلّ مهمّة (الطلبات، التقارير…) */
  counts?: Partial<Record<TacheKey, number>>
  /** المعاينة: بطاقات بلا روابط */
  preview?: boolean
  /** المعاينة في شاشة تليفون صغيرة: عمود واحد */
  compact?: boolean
}) {
  // compact (09/12/2026, one screen with the eight): two tiles to a row on a phone — the icon, the code, the name; from
  // 640px the line under the name and the call to action come back, four to a row on a computer. The preview (T0) is
  // the phone's look, so what the director sees is what the person sees.
  const wide = !compact
  return (
    <ul id={preview ? 'tache-preview-cards' : 'tache-hub-cards'} className={`grid grid-cols-2 gap-2 ${wide ? 'sm:gap-3 lg:grid-cols-4' : ''}`}>
      {defs.map((def, i) => {
        const copy = words.tasks[def.key]
        const first = i === 0
        const count = counts[def.key] ?? 0
        const body = (
          <>
            <div className="flex items-start justify-between gap-1.5">
              <span className={`grid size-9 shrink-0 place-items-center rounded-full ${wide ? 'sm:size-12' : ''} ${first ? 'bg-gold-light' : 'bg-ground'}`}>
                <SpaceIcon name={def.icon} size={wide ? 28 : 24} />
              </span>
              <span className="flex flex-wrap items-center justify-end gap-1">
                {count > 0 && (
                  <span data-tache-count={def.key} className="num rounded-full bg-gold-light px-2 py-0.5 font-display text-[11px] font-bold text-ink">
                    {count} {words.waiting}
                  </span>
                )}
                <span className="num rounded-full bg-ink px-2 py-0.5 font-display text-[11px] font-medium text-white" dir="ltr">
                  {def.code}
                </span>
              </span>
            </div>
            <div>
              <h2 className={`display text-[0.85rem] leading-snug font-extrabold text-ink ${wide ? 'sm:text-base' : ''}`}>{copy.label}</h2>
              <p className={`mt-1 text-xs leading-5 text-ink-soft ${wide ? 'max-sm:hidden' : 'hidden'}`}>{copy.desc}</p>
            </div>
            <span
              className={`mt-auto items-center gap-1 font-display text-xs font-semibold text-ink underline decoration-gold-light decoration-2 underline-offset-4 ${
                wide ? 'hidden sm:inline-flex' : 'hidden'
              }`}
            >
              {copy.cta}
              <Icon name="chevron" className="size-3.5 rtl:rotate-180" />
            </span>
          </>
        )
        const cls = `group flex h-full flex-col gap-2 rounded-[20px] border-[1.5px] bg-surface p-3 shadow-[0_1px_2px_rgb(20_23_26/0.04),0_18px_40px_-30px_rgb(20_23_26/0.32)] ${
          wide ? 'sm:gap-3 sm:p-4' : ''
        } ${first ? 'border-gold-light bg-gold-soft' : 'border-line'}`
        return (
          <li key={def.key} data-tache={def.key}>
            {preview ? (
              <div className={cls}>{body}</div>
            ) : (
              <Link href={`/${locale}/tache/${def.key}`} className={`${cls} transition hover:-translate-y-0.5 hover:border-ink`}>
                {body}
              </Link>
            )}
          </li>
        )
      })}
    </ul>
  )
}
