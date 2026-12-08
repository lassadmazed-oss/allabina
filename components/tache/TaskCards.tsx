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
  return (
    <ul id={preview ? 'tache-preview-cards' : 'tache-hub-cards'} className={`grid gap-3 ${compact ? '' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
      {defs.map((def, i) => {
        const copy = words.tasks[def.key]
        const first = i === 0
        const count = counts[def.key] ?? 0
        const body = (
          <>
            <div className="flex items-start justify-between gap-2">
              <span className={`grid shrink-0 place-items-center rounded-full ${compact ? 'size-11' : 'size-14'} ${first ? 'bg-gold-light' : 'bg-ground'}`}>
                <SpaceIcon name={def.icon} size={compact ? 28 : 38} />
              </span>
              <span className="flex items-center gap-1.5">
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
              <h2 className={`display font-extrabold text-ink ${compact ? 'text-[0.95rem]' : 'text-lg'}`}>{copy.label}</h2>
              <p className={`mt-1 leading-6 text-ink-soft ${compact ? 'text-xs' : 'text-sm'}`}>{copy.desc}</p>
            </div>
            <span
              className={`mt-auto inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full px-4 text-center font-display text-sm font-medium ${
                first ? 'bg-gold-light text-ink' : 'bg-ink text-white'
              }`}
            >
              {copy.cta}
              <Icon name="chevron" className="size-4 rtl:rotate-180" />
            </span>
          </>
        )
        const cls = `group flex h-full flex-col gap-3 rounded-[22px] border-[1.5px] bg-surface ${compact ? 'p-3.5' : 'p-5'} shadow-[0_1px_2px_rgb(20_23_26/0.04),0_18px_40px_-30px_rgb(20_23_26/0.32)] ${
          first ? 'border-gold-light bg-gold-soft' : 'border-line'
        }`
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
