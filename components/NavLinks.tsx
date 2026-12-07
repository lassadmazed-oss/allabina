'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { type IconName } from '@/components/Icon'
import LangLink from '@/components/LangLink'
import { SpaceIcon } from '@/components/SpaceIcon'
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
    // التصميم (الدفعة 5): كلّ باب أيقونتو ثلاثية الأبعاد على قرص أبيض، والمفتوح حبّة صفراء بكتابة فحمية (كيما «استوديو التصميم»)
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible lg:pb-0">
      {items.map((item, index) => {
        const on = item.href === active
        // المجموعة (المرحلة 3، 21/11/2026: «كلّ فونكسيون وحدها»): عنوانها فوق أوّل باب فيها
        const heading = item.group && item.group !== items[index - 1]?.group ? item.group : null
        return (
          <div key={item.href} className="contents">
          {heading && (
            <span className="hidden items-center gap-2 px-3 pt-4 pb-1 font-display text-[0.72rem] leading-4 font-medium break-words text-[#b4bac1] lg:flex">
              <span className="h-[7px] w-3 shrink-0 rounded-[2px] bg-gold-light" aria-hidden="true" />
              {heading}
            </span>
          )}
          <Link
            href={item.href}
            aria-current={on ? 'page' : undefined}
            className={`flex min-h-11 shrink-0 items-center justify-between gap-3 rounded-2xl py-1.5 ps-1.5 pe-3 font-display text-sm whitespace-nowrap transition lg:whitespace-normal ${
              on ? 'bg-gold-light font-medium text-ink' : 'text-white/80 hover:bg-white/8 hover:text-white'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              {item.icon && (
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white">
                  <SpaceIcon name={item.icon} size={22} />
                </span>
              )}
              <span className="min-w-0 leading-5 break-words">{item.label}</span>
            </span>
            {item.badge ? (
              <span className={`num shrink-0 rounded-full px-2 text-xs font-bold ${on ? 'bg-ink text-gold-light' : 'bg-white/15 text-white'}`}>{item.badge}</span>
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
    <LangLink href={href} other={other} className="font-display text-xs font-medium tracking-wide text-white/75 underline-offset-4 hover:text-white hover:underline">
      {label}
    </LangLink>
  )
}
