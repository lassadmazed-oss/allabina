'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import Icon, { type IconName } from '@/components/Icon'
import { activeNav } from '@/lib/nav-match'

/**
 * واجهة الهاتف كتطبيق (19/11/2026) — «كتيبة برشا وماهيش منظّمة … نحبّوها منظّمة من الأوّل، تتقبل
 * عند البلاي ستور والآب ستور» (صاحب المشروع).
 *
 * قطعتان تحتاجان المتصفّح، ولا شيء غيرهما:
 * - الورقة (`Sheet`): قائمة تطلع من تحت. محتواها يُرسم في الخادم ويُمرَّر كما هو؛ هنا الفتح والغلق.
 * - الشريط السفلي (`TabBar`): أربعة أو خمسة أبواب بأيقوناتها، والباب المفتوح معلَّم.
 * نفس التقسيم الذي يأخذه تطبيق حقيقي غداً: شريط أبواب + ورقة «المزيد».
 */

const open = (id: string) => (document.getElementById(id) as HTMLDialogElement | null)?.showModal()

/** زرّ يفتح ورقة — في الرأس («القائمة») أو في الشريط السفلي («المزيد») */
export function SheetButton({ target, label, className, children }: { target: string; label?: string; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" aria-haspopup="dialog" aria-controls={target} aria-label={label} onClick={() => open(target)} className={className}>
      {children}
    </button>
  )
}

/**
 * ورقة تطلع من تحت الشاشة. `<dialog>` الأصلي: يحبس التنقّل بالمفاتيح داخله ويُغلق بزرّ الرجوع.
 * تُغلق كذلك بالضغط خارجها، بزرّها، وعند أيّ انتقال (ضغطة على رابط أو تبدّل الصفحة).
 */
export function Sheet({ id, title, closeLabel, children }: { id: string; title: string; closeLabel: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()

  useEffect(() => {
    ref.current?.close()
  }, [pathname])

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- الغلق بالمفاتيح يضمنه <dialog> نفسه (Esc)
    <dialog
      ref={ref}
      id={id}
      aria-label={title}
      className="app-sheet"
      onClick={(event) => {
        const target = event.target as HTMLElement
        // خارج الورقة (الخلفية) أو رابط داخلها: تُغلق
        if (target === ref.current || target.closest('a')) ref.current?.close()
      }}
    >
      <div className="app-sheet-panel">
        {/* التصميم: مقبض صغير فوق، العنوان بـReadex ولبنة صفراء قبلو، والغلق دائرة بإطار رقيق */}
        <div className="sticky top-0 z-10 bg-surface px-4 pt-2 pb-3">
          <span className="mx-auto mb-2 block h-1 w-10 rounded-full bg-line-strong" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <h2 className="display flex items-center gap-2 text-lg font-semibold text-ink">
              <span className="h-[9px] w-4 shrink-0 rounded-[2px] bg-gold-light" aria-hidden="true" />
              {title}
            </h2>
            <button type="button" aria-label={closeLabel} onClick={() => ref.current?.close()} className="grid size-11 cursor-pointer place-items-center rounded-full border-[1.5px] border-line text-ink hover:border-ink">
              <Icon name="close" />
            </button>
          </div>
        </div>
        <div className="px-4 pt-4 pb-6">{children}</div>
      </div>
    </dialog>
  )
}

export type Tab = {
  href: string
  label: string
  icon: IconName
  badge?: number | string
  /** الباب مفتوح على هذا المسار وحده، لا على ما تحته (الصفحة الأولى) */
  exact?: boolean
  /** مسارات أخرى تُعلِّم هذا الباب: خطوات «ابدأ مشروعك» (المحاكي، الكاتالوج) */
  also?: string[]
}

/**
 * الشريط السفلي على الهاتف واللوحة. يختفي على الحاسوب (القائمة العادية تكفي) — في globals.css،
 * مع بقيّة تنسيقه، لا بصنف هنا.
 * `more`: باب أخير يفتح ورقة فيها الباقي.
 */
export function TabBar({ tabs, label, more }: { tabs: Tab[]; label: string; more?: { target: string; label: string; /** أرقام تنتظر في صفحات خارج الشريط */ badge?: number } }) {
  const pathname = usePathname()
  // أطول مسار مطابق هو المفتوح: «/ar» لا يبتلع «/ar/choix» (lib/nav-match.ts)
  const active = activeNav(pathname, tabs)
  // التصميم (الدفعة 5): الباب المفتوح أيقونتو في حبّة صفراء، والكتابة بـReadex
  const cell = 'relative flex min-h-14 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 px-1 pt-1.5 pb-1 font-display text-[11px] leading-4 font-medium'

  return (
    <nav aria-label={label} data-tabbar className="app-tabbar">
      {tabs.map((tab) => {
        const on = tab.href === active
        return (
          <Link key={tab.href} href={tab.href} aria-current={on ? 'page' : undefined} className={`${cell} ${on ? 'text-ink' : 'text-muted'}`}>
            <span className={`relative grid h-7 w-12 place-items-center rounded-full transition ${on ? 'bg-gold-light' : ''}`}>
              <Icon name={tab.icon} className="size-[1.3rem]" />
              {tab.badge ? <span className="num absolute -end-1.5 -top-1 min-w-4 rounded-full bg-ink px-1 text-center text-[10px] leading-4 font-bold text-gold-light">{tab.badge}</span> : null}
            </span>
            <span className="max-w-full truncate">{tab.label}</span>
          </Link>
        )
      })}
      {more && (
        <SheetButton target={more.target} className={`${cell} text-muted`}>
          <span className="relative grid h-7 w-12 place-items-center rounded-full">
            <Icon name="more" className="size-[1.3rem]" />
            {more.badge ? <span className="num absolute -end-1.5 -top-1 min-w-4 rounded-full bg-ink px-1 text-center text-[10px] leading-4 font-bold text-gold-light">{more.badge}</span> : null}
          </span>
          <span className="max-w-full truncate">{more.label}</span>
        </SheetButton>
      )}
    </nav>
  )
}
