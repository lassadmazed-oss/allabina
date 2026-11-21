'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import Icon, { type IconName } from '@/components/Icon'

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
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
          <h2 className="display text-base font-bold text-brand">{title}</h2>
          <button type="button" aria-label={closeLabel} onClick={() => ref.current?.close()} className="grid size-11 cursor-pointer place-items-center rounded-full text-ink-soft hover:bg-surface-2">
            <Icon name="close" />
          </button>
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
  badge?: number
  /** الباب مفتوح على هذا المسار وحده، لا على ما تحته (الصفحة الأولى) */
  exact?: boolean
  /** مسارات أخرى تُعلِّم هذا الباب: خطوات «ابدأ مشروعك» (المحاكي، الكاتالوج) */
  also?: string[]
}

/** أطول مسار مطابق هو المفتوح: «/ar» لا يبتلع «/ar/choix» */
function activeTab(pathname: string, tabs: Tab[]): string | null {
  let best: string | null = null
  let length = 0
  for (const { href, exact, also = [] } of tabs) {
    for (const path of [href.split('?')[0], ...also]) {
      const on = exact ? pathname === path : pathname === path || pathname.startsWith(`${path}/`)
      if (on && path.length > length) {
        best = href
        length = path.length
      }
    }
  }
  return best
}

/**
 * الشريط السفلي على الهاتف واللوحة. يختفي على الحاسوب (القائمة العادية تكفي) — في globals.css،
 * مع بقيّة تنسيقه، لا بصنف هنا.
 * `more`: باب أخير يفتح ورقة فيها الباقي.
 */
export function TabBar({ tabs, label, more }: { tabs: Tab[]; label: string; more?: { target: string; label: string; /** أرقام تنتظر في صفحات خارج الشريط */ badge?: number } }) {
  const pathname = usePathname()
  const active = activeTab(pathname, tabs)
  const cell = 'relative flex min-h-14 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 px-1 pt-1.5 pb-1 text-[11px] leading-4 font-semibold'

  return (
    <nav aria-label={label} data-tabbar className="app-tabbar">
      {tabs.map((tab) => {
        const on = tab.href === active
        return (
          <Link key={tab.href} href={tab.href} aria-current={on ? 'page' : undefined} className={`${cell} ${on ? 'text-brand' : 'text-muted'}`}>
            <span className={`absolute inset-x-5 top-0 h-0.5 rounded-full ${on ? 'bg-gold-light' : 'bg-transparent'}`} aria-hidden="true" />
            <span className="relative">
              <Icon name={tab.icon} />
              {tab.badge ? <span className="num absolute -end-2.5 -top-1 min-w-4 rounded-full bg-gold-light px-1 text-center text-[10px] leading-4 font-bold text-brand-deep">{tab.badge}</span> : null}
            </span>
            <span className="max-w-full truncate">{tab.label}</span>
          </Link>
        )
      })}
      {more && (
        <SheetButton target={more.target} className={`${cell} text-muted`}>
          <span className="relative">
            <Icon name="more" />
            {more.badge ? <span className="num absolute -end-2.5 -top-1 min-w-4 rounded-full bg-gold-light px-1 text-center text-[10px] leading-4 font-bold text-brand-deep">{more.badge}</span> : null}
          </span>
          <span className="max-w-full truncate">{more.label}</span>
        </SheetButton>
      )}
    </nav>
  )
}
