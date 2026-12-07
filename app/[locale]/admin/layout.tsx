import '@/styles/v4/admin-areas.css'
import '@/styles/v4/admin.css'
import AdminShell from '@/components/admin/AdminShell'
import { buildAdminMenu } from '@/components/admin/doors'
import { requireStaff, spaceLinks, spacesOf } from '@/lib/auth'
import { STAFF_ROLES } from '@/lib/rbac'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getBell, getUnreadElsewhere } from '@/lib/notification-queries'
import { adminNavItems } from '@/lib/admin-nav'
import { cleanDisplay } from '@/lib/display'
import { sb } from '@/lib/supabase'
import { NOINDEX } from '@/lib/seo'

/** فضاء الفريق: ما يدخلش للبحث (قبل كان يجي من التخطيط العامّ، 04/12/2026) */
export const metadata = NOINDEX

/**
 * The admin frame (V4, 07/12/2026: "the routing in the admin is so slow"). Only the session is awaited here; the menu with
 * its counters, the bell, the role names and the other spaces are started together and handed to AdminShell as promises, so
 * the frame and the page paint at once and each part streams in when ready.
 */
export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  // الهيكل يُرسم لمن دخل بكلمة مؤقّتة أيضاً — بقائمة فيها «حسابي» وحدها
  const session = await requireStaff(locale, undefined, { allowTemporary: true })
  const base = `/${locale}/admin`
  // تحت الاسم أدوار الفريق برك: دور «مزوّد» متاع شركتو (الحساب الواحد، 26/11/2026) يبان في «فضاءاتك»
  const staffRoles = session.roles.filter((r) => (STAFF_ROLES as readonly string[]).includes(r))

  // the pages this account may open, with their counters (lib/admin-nav.ts) → the six doors (components/admin/doors.ts)
  const menu = adminNavItems(session, t, base).then((items) =>
    buildAdminMenu(items, base, { doors: t.v4admin.doors, doorsShort: t.v4admin.doorsShort }, session.mustChangePassword),
  )
  const role = staffRoles.length
    ? Promise.resolve(sb().from('roles').select('name_ar, name_fr, sort').in('code', staffRoles).order('sort')).then(({ data }) =>
        (data ?? []).map((r) => nameOf(locale, r)).join(' · '),
      )
    : Promise.resolve('')
  // الإشعارات: إشعارات الإدارة برك (04/12/2026، «الجرس كلّ فضاء وحدو»)
  const bell = session.mustChangePassword ? null : getBell(session.userId, t, locale, 'admin')
  // «فضاءاتك»: على باب الحريف والشركة اللي ما تقراش فيهم
  const spaces = (session.mustChangePassword ? Promise.resolve({}) : getUnreadElsewhere(session.userId, 'admin', spacesOf(session))).then((elsewhere) =>
    spaceLinks(session, locale, t.spaces, 'admin', elsewhere),
  )

  return (
    <AdminShell locale={locale} t={t} userName={session.fullName} menu={menu} role={role} bell={bell} spaces={spaces} display={cleanDisplay(session.displayPrefs)}>
      {children}
    </AdminShell>
  )
}
