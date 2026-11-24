import Icon from '@/components/Icon'
import type { Dict } from '@/lib/i18n'

/**
 * «مع شكون تتعامل؟» — البطاقة الصغيرة بجنب تصويرة الفريق (صاحب المشروع، 24/11/2026):
 *   «بطاقة صغيرة بعنوان "مع شكون تتعامل؟" فيها سطرين: فريق اللبنة يحضّرلك الديفي والعقد، ومسؤول الورشة
 *   يتابع الأشغال ويجاوبك على أسئلتك.»
 *
 * السطران كلامه هو، لا يُزاد عليهما دور ولا اسم: ما لم يقله لا يُكتب. تُعرض في أوّل شاشة وفي «من نحن؟».
 */
export default function TeamWho({ t, className = '', as: Title = 'h2' }: { t: Dict; className?: string; as?: 'h2' | 'h3' }) {
  const a = t.accueil
  const icons = ['file', 'helmet'] as const
  return (
    <div className={`team-who ${className}`}>
      <Title className="display text-base font-bold text-brand">{a.whoTitle}</Title>
      <ul className="mt-3 grid gap-3">
        {a.whoLines.map((line, i) => (
          <li key={line} className="flex items-start gap-3 text-sm leading-6 text-ink">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
              <Icon name={icons[i] ?? 'user'} className="size-5" />
            </span>
            <span className="min-w-0 pt-1.5">{line}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
