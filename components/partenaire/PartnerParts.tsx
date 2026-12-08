import Link from 'next/link'
import Icon from '@/components/Icon'
import { SpaceIcon } from '@/components/SpaceIcon'
import { btnGold } from '@/components/ui'
import type { IconName } from '@/components/Icon'
import { formatNumber, ltr } from '@/lib/format'
import { PAGE_STEPS, type PageStepNo } from '@/lib/esp-partenaire'
import type { EspPartenaire } from '@/lib/i18n/esp-partenaire'

/**
 * قطع فضاء الشريك (07/12/2026، P1–P5) بلغة التصميم في الفضاءات (components/ui.tsx، globals.css «لغة التصميم في
 * الفضاءات»): بطاقات بيضاء 18–22، الأصفر خلفية ولّا خطّ، عمرو لون كتابة على الأبيض.
 */

/** شريط الاكتمال: الرقم + الشريط الأصفر */
export function CompletionBar({ pct, label, id = 'completion' }: { pct: number; label: string; id?: string }) {
  return (
    <div id={id} className="grid gap-1.5">
      <p className="flex items-center justify-between gap-2 text-xs font-semibold text-ink-soft">
        <span>{label}</span>
        <span className="num font-extrabold text-ink">{ltr(`${pct}%`)}</span>
      </p>
      <div className="h-2.5 overflow-hidden rounded-full bg-white/80 ring-1 ring-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <span className="block h-full rounded-full bg-gold-light" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/** رقم واضح في بطاقة (P1): التسمية، الرقم الكبير، والحبّة تحتو — والبطاقة كاملة رابط لبابها */
export function Kpi({
  id,
  label,
  value,
  pill,
  tone = 'gray',
  href,
  icon,
}: {
  id: string
  label: string
  value: string
  pill: string
  tone?: 'green' | 'gold' | 'gray' | 'amber'
  href: string
  icon: IconName
}) {
  const pillCls = { green: 'bg-ok-soft text-ok', gold: 'bg-gold-light text-ink', gray: 'bg-surface-2 text-muted', amber: 'bg-warn-soft text-warn' }[tone]
  return (
    <Link id={id} href={href} className="flex h-full flex-col gap-1 rounded-[18px] border border-line bg-surface p-4 shadow-xs transition hover:border-ink">
      <span className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted">{label}</span>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ground">
          <SpaceIcon name={icon} size={24} />
        </span>
      </span>
      <span className="num display text-2xl font-extrabold text-ink sm:text-3xl">{value}</span>
      <span className={`mt-auto w-fit rounded-full px-2.5 py-0.5 font-display text-xs font-medium ${pillCls}`}>{pill}</span>
    </Link>
  )
}

/** شريط الخطوات الثلاثة (P2): كلّ خطوة شاشة وحدها، والكاملة بعلامة */
export function PageSteps({ base, current, done, d }: { base: string; current: PageStepNo; done: Record<PageStepNo, boolean>; d: EspPartenaire['page'] }) {
  const label = { 1: d.steps.s1, 2: d.steps.s2, 3: d.steps.s3 } as const
  return (
    <ol id="page-steps" aria-label={d.steps.label} className="mb-5 grid grid-cols-3 gap-1.5 sm:gap-2">
      {PAGE_STEPS.map(({ no, path }) => {
        const on = no === current
        return (
          <li key={no}>
            <Link
              href={`${base}${path}`}
              aria-current={on ? 'step' : undefined}
              className={`flex h-full min-h-12 items-center gap-2 rounded-[16px] border-[1.5px] px-2.5 py-2 font-display text-xs leading-5 font-medium transition sm:px-3 sm:text-sm ${
                on ? 'border-ink bg-ink text-white' : done[no] ? 'border-line bg-white text-ink hover:border-ink' : 'border-line bg-white/70 text-muted hover:border-ink'
              }`}
            >
              <span className={`num grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${on ? 'bg-gold-light text-ink' : done[no] ? 'bg-ok text-white' : 'bg-surface-2 text-muted'}`}>
                {done[no] && !on ? <Icon name="check" className="size-3.5" /> : formatNumber(no)}
              </span>
              <span className="min-w-0">{label[no]}</span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * زرّ الحفظ الذهبي الثابت في الأسفل (P2): يبعث النموذج (`form`) ولّا يهزّ لرابط. على الهاتف يقعد فوق شريط الأبواب.
 * `side`: سطر صغير على الجنب («الشعار: جاهز ✓»).
 */
export function StickySave({ label, form, href, side, id }: { label: string; form?: string; href?: string; side?: React.ReactNode; id: string }) {
  return (
    <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 mt-6 lg:bottom-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-line bg-white/95 px-4 py-3 shadow-[0_18px_40px_-18px_rgb(20_23_26/0.35)] backdrop-blur">
        <div className="min-w-0 text-xs leading-6 text-muted">{side}</div>
        {href ? (
          <Link id={id} href={href} className={btnGold}>
            {label}
            <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
          </Link>
        ) : (
          <button id={id} type="submit" form={form} className={btnGold}>
            {label}
            <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
          </button>
        )}
      </div>
    </div>
  )
}

/** تبويبات «طلبات الحرفاء» (P4): كلّ تبويب شاشة، بالعدد */
export function RequestTabs({ tabs, label }: { tabs: { href: string; label: string; count?: number; on: boolean; id: string }[]; label: string }) {
  return (
    <nav aria-label={label} className="mb-5 flex flex-wrap gap-1.5">
      {tabs.map((x) => (
        <Link
          key={x.href}
          id={x.id}
          href={x.href}
          aria-current={x.on ? 'page' : undefined}
          className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 font-display text-sm font-medium transition ${x.on ? 'bg-ink text-white' : 'border-[1.5px] border-line bg-white text-ink hover:border-ink'}`}
        >
          {x.label}
          {x.count !== undefined && <span className={`num rounded-full px-1.5 text-xs font-bold ${x.on ? 'bg-gold-light text-ink' : 'bg-surface-2 text-ink-soft'}`}>{ltr(formatNumber(x.count))}</span>}
        </Link>
      ))}
    </nav>
  )
}
