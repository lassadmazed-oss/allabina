import Shell from '@/components/Shell'
import type { NavItem } from '@/components/NavLinks'
import { requireStaff } from '@/lib/auth'
import { countArticlesToDecide } from '@/lib/choice-queries'
import { countPackFollowup } from '@/lib/partner-queries'
import { countNewAdRequests } from '@/lib/ad-queries'
import { countNewProApplications } from '@/lib/pro-queries'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { countPendingEstimates, countPendingNeeds, countPendingPrices, countPendingRequests, countPendingResets, countPendingTransports } from '@/lib/queries'
import { countModelProposals } from '@/lib/model-queries'
import { countToSort } from '@/lib/montage-queries'
import { countReportsToValidate } from '@/lib/site-queries'
import { getBell } from '@/lib/notification-queries'
import { countByStage } from '@/lib/pipeline-queries'
import { cleanDisplay } from '@/lib/display'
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
  // المرحلة 3 (21/11/2026، «كلّ فونكسيون وحدها»): ستّ مجموعات بعناوينها — الحرفاء، الدراسة والديفي،
  // الإنجاز، الشركاء، الكاتالوج والأسعار، الإعدادات — وكلّ باب بإيكونته.
  // أدوار الميدان (رئيس حضيرة، معماري…) لا تدخل إلّا الحضائر: قائمتها سطر واحد
  const g = t.nav.groups
  const fieldOnly = has('sites.work') && !has('catalog.read')
  const items: NavItem[] = fieldOnly || session.mustChangePassword ? [] : [{ href: base, label: t.nav.dashboard, icon: 'grid', short: t.app.short.dashboard }]

  // ── الحرفاء: من المطلب للجواب على العرض ──
  if (has('citizens.read')) {
    const stages = await countByStage()
    const toAct = stages.new + stages.accepted + stages.remarks
    const resets = has('citizens.access') ? await countPendingResets() : 0
    const proposals = has('citizens.models') ? await countModelProposals() : 0
    items.push({ href: `${base}/suivi`, label: t.nav.pipeline, badge: toAct || undefined, icon: 'kanban', short: t.app.short.pipeline, group: g.clients })
    items.push({ href: `${base}/demandes`, label: t.nav.requests, badge: stages.new || undefined, icon: 'file', short: t.app.short.requests, group: g.clients })
    items.push({ href: `${base}/reponses`, label: t.nav.offerAnswers, badge: stages.accepted + stages.remarks || undefined, icon: 'chat', group: g.clients })
    items.push({ href: `${base}/citoyens`, label: t.nav.citizens, badge: resets || undefined, icon: 'users', group: g.clients })
    items.push({ href: `${base}/modeles`, label: t.nav.models, badge: proposals || undefined, icon: 'home', group: g.clients })
  }

  // ── الدراسة والديفي ──
  if (has('estimates.read')) {
    const waiting = has('estimates.validate') ? await countPendingEstimates() : 0
    items.push({ href: `${base}/devis`, label: t.nav.estimates, badge: waiting || undefined, icon: 'calc', group: g.study })
    items.push({ href: `${base}/postes`, label: t.nav.workItems, icon: 'bricks', group: g.study })
    items.push({ href: `${base}/tarifs`, label: t.nav.rates, icon: 'briefcase', group: g.study })
  }
  if (has('projects.read')) items.push({ href: `${base}/lots`, label: t.nav.lots, icon: 'box', group: g.study })
  if (has('rates.simulator') || has('rates.publish')) items.push({ href: `${base}/simulateur`, label: t.nav.simulatorAdmin, icon: 'calc', group: g.study })

  // ── الإنجاز ──
  if (has('projects.read')) items.push({ href: `${base}/projets`, label: t.nav.projects, icon: 'building', group: g.works })
  if (has('sites.work')) {
    const reports = has('sites.validate') ? await countReportsToValidate() : 0
    items.push({ href: `${base}/chantiers`, label: t.nav.sites, badge: reports || undefined, icon: 'helmet', group: fieldOnly ? undefined : g.works })
  }
  // المونتاج والنشر (25/11/2026): تصاوير الحضائر الكلّ، كلّ مشروع وحدو — لمسؤول النشر وحدو، والعلامة = اللي يستنّى الفرز
  if (has('media.publish')) {
    const fresh = await countToSort()
    items.push({ href: `${base}/montage`, label: t.nav.montage, badge: fresh || undefined, icon: 'camera', group: fieldOnly ? undefined : g.works })
  }
  if (has('purchases.read')) {
    const [requestsWaiting, needsWaiting, transportsWaiting] = await Promise.all([
      has('purchases.validate') ? countPendingRequests() : 0,
      has('purchases.needs') ? countPendingNeeds() : 0,
      has('purchases.transport') ? countPendingTransports() : 0,
    ])
    const waiting = requestsWaiting + needsWaiting + transportsWaiting
    items.push({ href: `${base}/achats`, label: t.nav.purchases, badge: waiting || undefined, icon: 'basket', group: g.works })
  }
  if (has('budgets.read')) items.push({ href: `${base}/depenses`, label: t.nav.expenses, icon: 'coins', group: g.works })
  // مخابر التربة ومكاتب المراقبة لمشاريع الشركة (20/11/2026)
  if (has('projects.read')) items.push({ href: `${base}/prestataires`, label: t.nav.providers, icon: 'shield', group: g.works })
  // مهام المعماريين (الـCRM، 25/11/2026): من الإسناد حتى الردّ واعتماد اللَّبنة
  if (has('projects.read')) items.push({ href: `${base}/missions`, label: t.nav.missions, icon: 'architect', group: g.works })

  // ── الشركاء ──
  if (has('suppliers.read')) {
    // من ينتظر اتّصالاً بخصوص باكه (طلب، نهاية قريبة، حساب ينتظر التفعيل): الرقم على القائمة
    const followup = await countPackFollowup()
    const articles = has('suppliers.content') ? await countArticlesToDecide() : 0
    const adRequests = await countNewAdRequests()
    const pros = await countNewProApplications()
    items.push({ href: `${base}/fournisseurs`, label: t.nav.suppliers, icon: 'store', group: g.partners })
    // «الباك وحدها … والفاكتيراسيون وحدها» (21/11/2026): الطلبات، الفواتير، ثمّ الأثمان
    items.push({ href: `${base}/abonnements`, label: t.nav.packRequests, badge: followup || undefined, icon: 'star', group: g.partners })
    items.push({ href: `${base}/factures`, label: t.nav.invoices, icon: 'coins', group: g.partners })
    items.push({ href: `${base}/packs`, label: t.nav.packs, icon: 'settings', group: g.partners })
    items.push({ href: `${base}/choix`, label: t.nav.choicesAdmin, badge: articles || undefined, icon: 'choices', group: g.partners })
    items.push({ href: `${base}/publicite`, label: t.nav.ads, badge: adRequests || undefined, icon: 'megaphone', group: g.partners })
    items.push({ href: `${base}/candidatures`, label: t.nav.proApplications, badge: pros || undefined, icon: 'helmet', group: g.partners })
    // شركات ومعماريون نتّصل بهم ونعرض عليهم باكاً — بلا رقم: قائمة عمل لا تنبيه
    items.push({ href: `${base}/prospection`, label: t.nav.prospects, icon: 'phone', group: g.partners })
  }

  // ── الكاتالوج والأسعار ──
  if (has('catalog.read')) {
    items.push({ href: `${base}/materiaux`, label: t.nav.materials, icon: 'box', group: g.catalog })
    items.push({ href: `${base}/categories`, label: t.nav.categories, icon: 'grid', group: g.catalog })
    items.push({ href: `${base}/unites`, label: t.nav.units, icon: 'tag', group: g.catalog })
  }
  if (has('prices.read')) {
    const pending = has('prices.validate') ? await countPendingPrices() : 0
    items.push({ href: `${base}/prix`, label: t.nav.prices, badge: pending || undefined, icon: 'coins', group: g.catalog })
  }

  // ── الإعدادات ──
  const settings = fieldOnly || session.mustChangePassword ? undefined : g.settings
  if (has('users.manage')) items.push({ href: `${base}/utilisateurs`, label: t.nav.users, icon: 'users', group: settings })
  // كلّ دور وإيميلو، وتجربة لأيّ عنوان (21/11/2026)
  if (has('users.manage')) items.push({ href: `${base}/emails`, label: t.nav.emails, icon: 'mail', group: settings })
  // الدخول بكود SMS: مفتوح أو مسكّر، اسم المرسل، الحدود وما خرج (23/11/2026)
  if (has('users.manage')) items.push({ href: `${base}/sms`, label: t.nav.sms, icon: 'phone', group: settings })
  if (has('audit.read')) items.push({ href: `${base}/journal`, label: t.nav.journal, icon: 'file', group: settings })
  items.push({ href: `${base}/compte`, label: t.nav.account, icon: 'user', group: settings })

  const { data: roleRows } = session.roles.length
    ? await sb().from('roles').select('name_ar, name_fr, sort').in('code', session.roles).order('sort')
    : { data: [] }
  const roleLabel = (roleRows ?? []).map((r) => nameOf(locale, r)).join(' · ')
  // الإشعارات: الجرس والنافذة (21/11/2026)
  const bell = session.mustChangePassword ? null : await getBell(session.userId, t, locale)
  // «العرض» (21/11/2026): حجم الكتابة وعرض القائمة والصفحة، من حساب صاحبها
  const { data: prefs } = await sb().from('users').select('display_prefs').eq('id', session.userId).maybeSingle()
  const display = cleanDisplay(prefs?.display_prefs)

  return (
    <Shell
      locale={locale}
      t={t}
      spaceLabel={t.nav.adminSpace}
      userName={session.fullName}
      userRole={roleLabel}
      items={items}
      bell={bell ? { data: bell, allHref: `${base}/notifications` } : undefined}
      display={display}
    >
      {children}
    </Shell>
  )
}
