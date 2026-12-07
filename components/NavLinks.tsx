'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Icon, { type IconName } from '@/components/Icon'
import LangLink from '@/components/LangLink'
import { activeNav } from '@/lib/nav-match'

/** `icon` و`short`: للشريط السفلي على الهاتف (components/Shell.tsx) — الأيقونة، وتسمية تدخل في خانة ضيّقة */
export type NavItem = {
  href: string
  label: string
  /** رقم ينتظر، ولّا علامة الباب («35%»، «★») — 07/12/2026 */
  badge?: number | string
  icon?: IconName
  short?: string
  group?: string
  /** الباب مفتوح على مسارو وحدو، موش على اللي تحتو */
  exact?: boolean
  /** مسارات أخرى تعلّم هذا الباب (`*` = قطعة وحدة) — lib/nav-match.ts */
  also?: string[]
}

export default function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname()
  // أطول مطابقة هي المفتوحة: «/admin» لا يبتلع «/admin/materiaux»، والباب يتعلّم حتّى على مساراتو التابعة
  const active = activeNav(pathname, items)

  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible lg:pb-0">
      {items.map((item, index) => {
        const on = item.href === active
        // المجموعة (المرحلة 3، 21/11/2026: «كلّ فونكسيون وحدها»): عنوانها فوق أوّل باب فيها
        const heading = item.group && item.group !== items[index - 1]?.group ? item.group : null
        return (
          <div key={item.href} className="contents">
          {heading && <span className="hidden px-3 pt-4 pb-1 text-[0.7rem] leading-4 font-bold tracking-wide break-words text-gold-light/80 lg:block">{heading}</span>}
          <Link
            href={item.href}
            aria-current={on ? 'page' : undefined}
            className={`flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm whitespace-nowrap transition lg:whitespace-normal ${
              on ? 'bg-white/12 font-bold text-white' : 'text-white/75 hover:bg-white/8 hover:text-white'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className={`h-4 w-1 shrink-0 rounded-full ${on ? 'bg-gold-light' : 'bg-transparent'}`} aria-hidden="true" />
              {item.icon && <Icon name={item.icon} className="size-4 shrink-0 opacity-80" />}
              <span className="min-w-0 leading-5 break-words">{item.label}</span>
            </span>
            {item.badge ? (
              <span className="num shrink-0 rounded-full bg-gold-light px-2 text-xs font-bold text-brand-deep">{item.badge}</span>
            ) : null}
          </Link>
          </div>
        )
      })}
    </nav>
  )
}

/** نفس الصفحة باللغة الأخرى، بنفس الاختيارات (28/11/2026) */
export function LangSwitch({ locale, label }: { locale: string; label: string }) {
  const pathname = usePathname()
  const other = locale === 'ar' ? 'fr' : 'ar'
  const href = pathname.replace(/^\/(ar|fr)(?=\/|$)/, `/${other}`)
  return (
    <LangLink href={href} other={other} className="text-xs font-medium text-white/70 underline-offset-4 hover:text-white hover:underline">
      {label}
    </LangLink>
  )
}
