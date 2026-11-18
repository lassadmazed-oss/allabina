import Shell from '@/components/Shell'
import type { NavItem } from '@/components/NavLinks'
import { requireStaff } from '@/lib/auth'
import { countArticlesToDecide } from '@/lib/choice-queries'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { countPendingEstimates, countPendingPrices, countPendingRequests, countPendingResets, countRequestsToDecide } from '@/lib/queries'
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
  if (has('citizens.read')) {
    const toDecide = has('citizens.decide') ? await countRequestsToDecide() : 0
    const resets = has('citizens.manage') ? await countPendingResets() : 0
    items.push({ href: `${base}/citoyens`, label: t.nav.citizens, badge: resets || undefined })
    items.push({ href: `${base}/demandes`, label: t.nav.requests, badge: toDecide || undefined })
    items.push({ href: `${base}/offres`, label: t.nav.offers })
    items.push({ href: `${base}/modeles`, label: t.nav.models })
  }
  if (has('catalog.read')) {
    items.push({ href: `${base}/categories`, label: t.nav.categories })
    items.push({ href: `${base}/materiaux`, label: t.nav.materials })
    items.push({ href: `${base}/unites`, label: t.nav.units })
  }
  if (has('prices.read')) {
    const pending = has('prices.validate') ? await countPendingPrices() : 0
    items.push({ href: `${base}/prix`, label: t.nav.prices, badge: pending || undefined })
  }
  if (has('suppliers.read')) {
    items.push({ href: `${base}/fournisseurs`, label: t.nav.suppliers })
    items.push({ href: `${base}/packs`, label: t.nav.packs })
    const articles = has('suppliers.manage') ? await countArticlesToDecide() : 0
    items.push({ href: `${base}/choix`, label: t.nav.choicesAdmin, badge: articles || undefined })
  }
  if (has('projects.read')) items.push({ href: `${base}/projets`, label: t.nav.projects })
  if (has('estimates.read')) {
    const waiting = has('estimates.validate') ? await countPendingEstimates() : 0
    items.push({ href: `${base}/devis`, label: t.nav.estimates, badge: waiting || undefined })
    items.push({ href: `${base}/tarifs`, label: t.nav.rates })
    items.push({ href: `${base}/postes`, label: t.nav.workItems })
    if (has('rates.manage')) items.push({ href: `${base}/simulateur`, label: t.nav.simulatorAdmin })
  }
  if (has('projects.read')) items.push({ href: `${base}/lots`, label: t.nav.lots })
  if (has('purchases.read')) {
    const waiting = has('purchases.validate') ? await countPendingRequests() : 0
    items.push({ href: `${base}/achats`, label: t.nav.purchases, badge: waiting || undefined })
  }
  if (has('budgets.read')) items.push({ href: `${base}/depenses`, label: t.nav.expenses })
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
