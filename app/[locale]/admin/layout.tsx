import Shell from '@/components/Shell'
import { requireStaff, spaceLinks } from '@/lib/auth'
import { STAFF_ROLES } from '@/lib/rbac'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getBell } from '@/lib/notification-queries'
import { adminDoors, adminNavItems } from '@/lib/admin-nav'
import { cleanDisplay } from '@/lib/display'
import { sb } from '@/lib/supabase'
import { NOINDEX } from '@/lib/seo'

/** فضاء الفريق: ما يدخلش للبحث (قبل كان يجي من التخطيط العامّ، 04/12/2026) */
export const metadata = NOINDEX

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

  // السرعة (25/11/2026، «البلاتفورم ثقيلة»): القائمة بأرقامها والجرس والأدوار والعرض تُقرأ الكلّ مع بعضها
  const [items, { data: roleRows }, bell, { data: prefs }] = await Promise.all([
    // القائمة = ما بُني + ما يحقّ لصاحب الحساب (lib/admin-nav.ts)
    adminNavItems(session, t, base),
    staffRoles.length
      ? sb().from('roles').select('name_ar, name_fr, sort').in('code', staffRoles).order('sort')
      : Promise.resolve({ data: [] as { name_ar: string; name_fr: string; sort: number }[] }),
    // الإشعارات: الجرس والنافذة (21/11/2026)
    session.mustChangePassword ? Promise.resolve(null) : getBell(session.userId, t, locale),
    // «العرض» (21/11/2026): حجم الكتابة وعرض القائمة والصفحة، من حساب صاحبها
    sb().from('users').select('display_prefs').eq('id', session.userId).maybeSingle(),
  ])
  // المنشورات المبرمجة اللي جا وقتها: ما عادش تتنشر ورا صفحات الإدارة (السرعة 6، 03/12/2026) — الكرون
  // متاع السخونة يتفقّدها كلّ خمس دقايق (lib/warm.ts)، والتليفون ما يتقاسم الخادم مع Meta

  // الأبواب الخمسة (النموذج V3، 02/12/2026): اليوم · الملفات · الحضائر · المالية · الأدوات — كلّ باب بصفحاتو
  const doors = adminDoors(items, t, base, session.mustChangePassword)
  const roleLabel = (roleRows ?? []).map((r) => nameOf(locale, r)).join(' · ')
  const display = cleanDisplay(prefs?.display_prefs)

  return (
    <Shell
      locale={locale}
      t={t}
      spaceLabel={t.nav.adminSpace}
      userName={session.fullName}
      userRole={roleLabel}
      items={items}
      doors={doors.length > 0 ? doors : undefined}
      bell={bell ? { data: bell, allHref: `${base}/notifications` } : undefined}
      display={display}
      spaces={spaceLinks(session, locale, t.spaces, 'admin')}
    >
      {children}
    </Shell>
  )
}
