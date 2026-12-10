import { NAV_AI, type AdminMenu } from '@/components/admin/doors'
import { dictText, PAGE_INDEX, visiblePages, type SearchPage } from '@/lib/admin-pages'
import { getSession } from '@/lib/auth'
import { getDict, type Locale } from '@/lib/i18n'

/**
 * The pages and actions the search box may offer this account (lib/admin-pages.ts), from the menu the sidebar renders:
 * its pages with their labels, tiles and 3D icons; «توّا» from its door; the projects (a door of their own) as the
 * sidebar decides them, on `projects.read`. Started with the menu in AdminShell and handed to the box as a promise: the
 * frame never waits for it.
 */
export async function searchPagesFor(menu: Promise<AdminMenu>, locale: Locale): Promise<SearchPage[]> {
  const [m, session] = await Promise.all([menu, getSession()])
  if (!session) return []
  const t = getDict(locale)
  const base = `/${locale}/admin`
  const has = (right: string) => !session.mustChangePassword && session.permissions.has(right)

  const side = new Map<string, { title: string; sub: string; ai: string }>()
  const today = m.doors.find((d) => d.key === 'today')
  if (today) side.set(base, { title: t.nav.dashboard, sub: today.label, ai: today.ai })
  const files = m.doors.find((d) => d.key === 'files')
  if (has('projects.read')) side.set(`${base}/projets`, { title: t.nav.projects, sub: files?.label ?? '', ai: NAV_AI.files })
  for (const g of m.groups) for (const p of g.pages) side.set(p.href.split('?')[0], { title: p.label, sub: g.label, ai: g.ai })

  return visiblePages(PAGE_INDEX, base, side, has, !session.mustChangePassword, (title) =>
    typeof title === 'string' ? dictText(t, title) : title[locale],
  )
}
