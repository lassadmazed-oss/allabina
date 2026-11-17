import Shell from '@/components/Shell'
import type { NavItem } from '@/components/NavLinks'
import { requireStaff } from '@/lib/auth'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { countPendingPrices } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireStaff(locale)
  const has = (p: string) => session.permissions.has(p)
  const base = `/${locale}/admin`

  // القائمة = ما بُني + ما يحقّ لصاحب الحساب. لا رابط لصفحة غير موجودة.
  const items: NavItem[] = [{ href: base, label: t.nav.dashboard }]
  if (has('catalog.read')) {
    items.push({ href: `${base}/categories`, label: t.nav.categories })
    items.push({ href: `${base}/materiaux`, label: t.nav.materials })
  }
  if (has('prices.read')) {
    const pending = has('prices.validate') ? await countPendingPrices() : 0
    items.push({ href: `${base}/prix`, label: t.nav.prices, badge: pending || undefined })
  }
  if (has('suppliers.read')) items.push({ href: `${base}/fournisseurs`, label: t.nav.suppliers })
  if (has('users.manage')) items.push({ href: `${base}/utilisateurs`, label: t.nav.users })
  if (has('audit.read')) items.push({ href: `${base}/journal`, label: t.nav.journal })

  const { data: roleRows } = session.roles.length
    ? await sb().from('roles').select('name_ar, name_fr, sort').in('code', session.roles).order('sort')
    : { data: [] }
  const roleLabel = (roleRows ?? []).map((r) => nameOf(locale, r)).join(' · ')

  return (
    <Shell
      locale={locale}
      t={t}
      spaceLabel={t.nav.adminSpace}
      userName={session.fullName}
      userRole={roleLabel}
      items={items}
    >
      {children}
    </Shell>
  )
}
