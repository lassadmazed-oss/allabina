import Link from 'next/link'
import { ltr } from '@/lib/format'
import type { StepState } from '@/lib/esp-admin'
import type { Locale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'

/**
 * قطع باك-أوفيس الإدارة كيما «استوديو التصميم» (07/12/2026، A1–A7): شريط الخطوات، بانر «الخطوة الجاية»، بطاقة
 * العدّاد، وسطر التبويبات. بلغة التصميم في الفضاءات (components/ui.tsx · globals.css)، موش بكلاسات الماكيت.
 */

export type Step = { key: string; label: string; state: StepState; href?: string }

/** شريط خطوات: «✓ 1 المرحلة» تمّت (أخضر) · «2 عرض الباك» توّا (أصفر) · الباقي بعد (ورقي) */
export function StepBar({ id, label, steps, stateLabel, className = 'mb-4' }: { id: string; label: string; steps: readonly Step[]; stateLabel: Record<StepState, string>; className?: string }) {
  return (
    <ol id={id} aria-label={label} className={`relative -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 ${className}`}>
      {steps.map((s, i) => {
        const cls =
          s.state === 'done'
            ? 'border-ok/30 bg-ok-soft text-ok'
            : s.state === 'now'
              ? 'border-gold-light bg-gold-light font-semibold text-ink shadow-[0_12px_24px_-16px_rgb(246_195_36/0.9)]'
              : 'border-line bg-white text-muted'
        const body = (
          <>
            <span className="num font-bold opacity-80">{s.state === 'done' ? '✓' : ltr(String(i + 1))}</span>
            <span>{s.label}</span>
            <span className="sr-only"> · {stateLabel[s.state]}</span>
          </>
        )
        return (
          <li key={s.key} data-step={s.key} data-state={s.state} aria-current={s.state === 'now' ? 'step' : undefined} className="shrink-0">
            {s.href ? (
              <Link href={s.href} className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border-[1.5px] px-3.5 font-display text-sm whitespace-nowrap transition hover:border-ink ${cls}`}>
                {body}
              </Link>
            ) : (
              <span className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border-[1.5px] px-3.5 font-display text-sm whitespace-nowrap ${cls}`}>{body}</span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** بانر «الخطوة الجاية»: سطر أصفر على اليمين، العنوان والجملة، والأزرار (زرّ واحد واضح، والباقي ثانوي) */
export function NextBanner({ id, kicker, title, lead, children }: { id: string; kicker?: string; title: React.ReactNode; lead?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section id={id} className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-line border-s-[5px] border-s-gold-light bg-surface px-4 py-3.5 shadow-xs sm:px-5">
      <div className="min-w-0 flex-1 basis-72">
        {kicker && <p className="mb-0.5 font-display text-xs font-semibold text-ink-soft">{kicker}</p>}
        <strong className="display block text-[1.05rem] leading-7 text-ink">{title}</strong>
        {lead && <div className="mt-0.5 text-sm leading-6 text-muted">{lead}</div>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </section>
  )
}

export type KpiTone = 'bad' | 'ok' | 'gold' | 'warn' | 'gray'
const KPI_TONE: Record<KpiTone, string> = {
  bad: 'bg-bad-soft text-bad',
  ok: 'bg-ok-soft text-ok',
  gold: 'bg-gold-light text-ink',
  warn: 'bg-warn-soft text-warn',
  gray: 'bg-surface-2 text-muted',
}

/** عدّاد مهمّ: العنوان صغير، الرقم كبير، وعلامة تحتو تقول الحالة — والبطاقة رابط لقائمتها */
export function Kpi({ id, label, value, badge, href, sub }: { id: string; label: string; value: string; badge?: { tone: KpiTone; text: string }; href?: string; sub?: React.ReactNode }) {
  const body = (
    <>
      <small className="block font-display text-xs font-medium text-muted">{label}</small>
      <strong className="num display mt-1 block text-3xl leading-none font-bold text-ink">{value}</strong>
      {sub}
      {badge && <span className={`mt-2 inline-flex rounded-full px-2.5 py-0.5 font-display text-xs font-semibold ${KPI_TONE[badge.tone]}`}>{badge.text}</span>}
    </>
  )
  const cls = 'block h-full rounded-[18px] border border-line bg-surface p-3.5 shadow-xs transition sm:p-4'
  return href ? (
    <Link id={id} href={href} className={`${cls} hover:border-ink`}>
      {body}
    </Link>
  ) : (
    <div id={id} className={cls}>
      {body}
    </div>
  )
}

/** علامة حبّة صغيرة بنفس ألوان العدّاد */
export function Tag({ tone, children, className = '' }: { tone: KpiTone; children: React.ReactNode; className?: string }) {
  return <span className={`inline-flex w-fit items-center gap-1 self-start rounded-full px-2.5 py-0.5 font-display text-xs font-semibold whitespace-nowrap ${KPI_TONE[tone]} ${className}`}>{children}</span>
}

/** سطر تبويبات (روابط) كيما الماكيت: حبّات في سطر واحد — المفتوحة فحمية والباقي خفيفة؛ يتسحب كان ضاق الهاتف */
export function TabLinks({ id, label, tabs }: { id: string; label: string; tabs: readonly { key: string; label: string; href: string; on: boolean; badge?: React.ReactNode }[] }) {
  return (
    <nav id={id} aria-label={label} className="relative -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          id={`${id}-${tab.key}`}
          href={tab.href}
          aria-current={tab.on ? 'page' : undefined}
          className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border-[1.5px] px-3.5 font-display text-sm font-medium whitespace-nowrap transition ${tab.on ? 'border-ink bg-ink text-white' : 'border-ink/20 bg-white/70 text-ink hover:border-ink'}`}
        >
          {tab.label}
          {tab.badge}
        </Link>
      ))}
    </nav>
  )
}

/**
 * A5 · مبدّل حساب الشاف الموحّد فوق الشاشات الثلاث، بالترتيب: «خلاص الفرقة · كشف الشاف · العهدة». العهدة: طلب الشاف
 * (`/chantiers/[id]/ahda`) كان هو في الفريق ويكتب المصاريف، ولّا «اعطي عهدة» للمكتب (`/projets/[id]/ahda`)، ولّا ما تبانش.
 */
export function ChefTabs({ locale, siteId, on, ahdaHref }: { locale: Locale; siteId: string; on: 'khlas' | 'kashf' | 'ahda'; ahdaHref: string | null }) {
  const p = espAdmin(locale).pay
  const base = `/${locale}/admin/chantiers/${siteId}`
  const list = [
    { key: 'khlas', label: p.tabs.khlas, href: `${base}/khlas` },
    { key: 'kashf', label: p.tabs.kashf, href: `${base}/kashf` },
    ...(ahdaHref ? [{ key: 'ahda', label: p.tabs.ahda, href: ahdaHref }] : []),
  ]
  return <TabLinks id="chef-account-tabs" label={p.tabsLabel} tabs={list.map((x) => ({ ...x, on: x.key === on }))} />
}
