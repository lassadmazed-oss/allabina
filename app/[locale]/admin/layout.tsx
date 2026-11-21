import Shell from '@/components/Shell'
import type { NavItem } from '@/components/NavLinks'
import { requireStaff } from '@/lib/auth'
import { countArticlesToDecide } from '@/lib/choice-queries'
import { countPackFollowup } from '@/lib/partner-queries'
import { countNewAdRequests } from '@/lib/ad-queries'
import { countNewProApplications } from '@/lib/pro-queries'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { countPendingEstimates, countPendingPrices, countPendingRequests, countPendingResets, countRequestsToDecide } from '@/lib/queries'
import { countModelProposals } from '@/lib/model-queries'
import { countReportsToValidate } from '@/lib/site-queries'
import { getBell } from '@/lib/notification-queries'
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
  // الهيكل يُرسم لمن دخل بكلمة مؤقّتة أيضاً — بقائمة فيها «حسابي» وحدها
  const session = await requireStaff(locale, undefined, { allowTemporary: true })
  const has = (p: string) => !session.mustChangePassword && session.permissions.has(p)
  const base = `/${locale}/admin`

  // القائمة = ما بُني + ما يحقّ لصاحب الحساب. لا رابط لصفحة غير موجودة.
  // أدوار الميدان (رئيس حضيرة، معماري…) لا تدخل إلّا الحضائر: قائمتها سطر واحد
  const fieldOnly = has('sites.work') && !has('catalog.read')
  const items: NavItem[] = fieldOnly || session.mustChangePassword ? [] : [{ href: base, label: t.nav.dashboard, icon: 'grid', short: t.app.short.dashboard }]
  if (has('sites.work')) {
    const reports = has('sites.validate') ? await countReportsToValidate() : 0
    items.push({ href: `${base}/chantiers`, label: t.nav.sites, badge: reports || undefined, icon: 'helmet' })
  }
  if (has('citizens.read')) {
    const toDecide = has('citizens.decide') ? await countRequestsToDecide() : 0
    const resets = has('citizens.manage') ? await countPendingResets() : 0
    items.push({ href: `${base}/citoyens`, label: t.nav.citizens, badge: resets || undefined, icon: 'users' })
    items.push({ href: `${base}/demandes`, label: t.nav.requests, badge: toDecide || undefined, icon: 'file', short: t.app.short.requests })
    const proposals = has('citizens.manage') ? await countModelProposals() : 0
    items.push({ href: `${base}/modeles`, label: t.nav.models, badge: proposals || undefined })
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
    // من ينتظر اتّصالاً بخصوص باكه (طلب، نهاية قريبة، حساب ينتظر التفعيل): الرقم على القائمة
    const followup = await countPackFollowup()
    items.push({ href: `${base}/packs`, label: t.nav.packs, badge: followup || undefined })
    const articles = has('suppliers.manage') ? await countArticlesToDecide() : 0
    items.push({ href: `${base}/choix`, label: t.nav.choicesAdmin, badge: articles || undefined })
    // المساحات الإشهارية: طلبات المعلنين الجديدة
    const adRequests = await countNewAdRequests()
    items.push({ href: `${base}/publicite`, label: t.nav.ads, badge: adRequests || undefined })
    // «مهني تحبّ تخدم؟»: الطلبات الجديدة التي لم تُدرَس بعد
    const pros = await countNewProApplications()
    items.push({ href: `${base}/candidatures`, label: t.nav.proApplications, badge: pros || undefined })
    // شركات مصنّعة نتّصل بها ونعرض عليها باكاً (ملفّ صاحب المشروع، 20/11/2026) — بلا رقم: قائمة عمل لا تنبيه
    items.push({ href: `${base}/prospection`, label: t.nav.prospects })
  }
  if (has('projects.read')) {
    items.push({ href: `${base}/projets`, label: t.nav.projects })
    // مخابر التربة ومكاتب المراقبة لمشاريع الشركة (20/11/2026)
    items.push({ href: `${base}/prestataires`, label: t.nav.providers })
  }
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
  items.push({ href: `${base}/compte`, label: t.nav.account })

  const { data: roleRows } = session.roles.length
    ? await sb().from('roles').select('name_ar, name_fr, sort').in('code', session.roles).order('sort')
    : { data: [] }
  const roleLabel = (roleRows ?? []).map((r) => nameOf(locale, r)).join(' · ')
  // الإشعارات: الجرس والنافذة (21/11/2026)
  const bell = session.mustChangePassword ? null : await getBell(session.userId, t, locale)

  return (
    <Shell
      locale={locale}
      t={t}
      spaceLabel={t.nav.adminSpace}
      userName={session.fullName}
      userRole={roleLabel}
      items={items}
      bell={bell ? { data: bell, allHref: `${base}/notifications` } : undefined}
    >
      {children}
    </Shell>
  )
}
