import Link from 'next/link'
import NavLinks, { LangSwitch, type NavItem } from '@/components/NavLinks'
import { logoutAction } from '@/lib/actions/auth'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * هيكل الفضاءين (الإدارة والمزوّد): قائمة زرقاء، أرضية بيضاء، وعلامة ذهبية
 * على العنصر المفتوح. على الهاتف القائمة شريطٌ أفقي يُسحب — بلا زرّ ولا
 * قائمة منسدلة تحتاج شفرة في المتصفّح.
 *
 * والقائمة لا تعرض إلّا ما بُني فعلاً وما يحقّ لصاحب الحساب: لا رابط ميّت.
 */
export default function Shell({
  locale,
  t,
  spaceLabel,
  userName,
  userRole,
  items,
  children,
}: {
  locale: Locale
  t: Dict
  spaceLabel: string
  userName: string
  userRole?: string
  items: NavItem[]
  children: React.ReactNode
}) {
  return (
    <div className="min-h-dvh bg-canvas lg:flex">
      <aside className="bg-brand text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col">
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <Link href={`/${locale}`} className="block">
            <span className="display block text-xl font-extrabold">{t.brand}</span>
            <span className="block text-xs font-medium text-gold-light">{spaceLabel}</span>
          </Link>
          <div className="lg:hidden">
            <LangSwitch locale={locale} label={t.common.otherLang} />
          </div>
        </div>

        <div className="lg:flex-1 lg:overflow-y-auto">
          <NavLinks items={items} />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3">
          <div className="min-w-0">
            <span className="block truncate text-sm font-semibold">{userName}</span>
            {userRole && <span className="block truncate text-xs text-white/60">{userRole}</span>}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden lg:inline">
              <LangSwitch locale={locale} label={t.common.otherLang} />
            </span>
            <form action={logoutAction}>
              <input type="hidden" name="locale" value={locale} />
              <button
                type="submit"
                className="cursor-pointer rounded-md border border-white/20 px-2.5 py-1 text-xs font-medium text-white/85 hover:bg-white/10"
              >
                {t.common.logout}
              </button>
            </form>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  )
}
