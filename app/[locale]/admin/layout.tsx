import Shell from '@/components/Shell'
import type { NavItem } from '@/components/NavLinks'
import { requireStaff, spaceLinks } from '@/lib/auth'
import { STAFF_ROLES } from '@/lib/rbac'
import { countArticlesToDecide } from '@/lib/choice-queries'
import { countPackFollowup } from '@/lib/partner-queries'
import { countNewAdRequests } from '@/lib/ad-queries'
import { countNewProApplications } from '@/lib/pro-queries'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { countPendingEstimates, countPendingNeeds, countPendingPrices, countPendingRequests, countPendingResets, countPendingTransports } from '@/lib/queries'
import { countModelProposals } from '@/lib/model-queries'
import { countToSort } from '@/lib/montage-queries'
import { countSocialToDo } from '@/lib/social-queries'
import { runDueSocialPosts } from '@/lib/social-publish'
import { after } from 'next/server'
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
  // تحت الاسم أدوار الفريق برك: دور «مزوّد» متاع شركتو (الحساب الواحد، 26/11/2026) يبان في «فضاءاتك»
  const staffRoles = session.roles.filter((r) => (STAFF_ROLES as readonly string[]).includes(r))

  // السرعة (25/11/2026، «البلاتفورم ثقيلة»): أرقام القائمة والجرس والأدوار والعرض تُقرأ الكلّ مع بعضها،
  // موش وحدة ورا وحدة — كانت قرابة خمسطاش رحلة للقاعدة، متتابعة، قبل كلّ صفحة.
  const when = <T,>(ok: boolean, read: () => Promise<T>, none: T): Promise<T> => (ok ? read() : Promise.resolve(none))
  const [
    stages,
    resets,
    proposals,
    estimatesWaiting,
    reports,
    requestsWaiting,
    needsWaiting,
    transportsWaiting,
    followup,
    articles,
    adRequests,
    pros,
    pricesPending,
    toSort,
    socialToDo,
    { data: roleRows },
    bell,
    { data: prefs },
  ] = await Promise.all([
    when(has('citizens.read'), () => countByStage(), null),
    when(has('citizens.read') && has('citizens.access'), () => countPendingResets(), 0),
    when(has('citizens.read') && has('citizens.models'), () => countModelProposals(), 0),
    when(has('estimates.read') && has('estimates.validate'), () => countPendingEstimates(), 0),
    when(has('sites.work') && has('sites.validate'), () => countReportsToValidate(session.userId), 0),
    when(has('purchases.read') && has('purchases.validate'), () => countPendingRequests(), 0),
    when(has('purchases.read') && has('purchases.needs'), () => countPendingNeeds(), 0),
    when(has('purchases.read') && has('purchases.transport'), () => countPendingTransports(), 0),
    when(has('suppliers.read'), () => countPackFollowup(), 0),
    when(has('suppliers.read') && has('suppliers.content'), () => countArticlesToDecide(), 0),
    when(has('suppliers.read'), () => countNewAdRequests(), 0),
    when(has('suppliers.read'), () => countNewProApplications(), 0),
    when(has('prices.read') && has('prices.validate'), () => countPendingPrices(), 0),
    // المونتاج والنشر (25/11/2026): اللي يستنّى الفرز، لمسؤول النشر وحدو
    when(has('media.publish'), () => countToSort(), 0),
    // المنشورات (30/11/2026): اللي يستنّى المصادقة + اللي تستنّى يد
    when(has('media.publish'), () => countSocialToDo(), 0),
    staffRoles.length
      ? sb().from('roles').select('name_ar, name_fr, sort').in('code', staffRoles).order('sort')
      : Promise.resolve({ data: [] as { name_ar: string; name_fr: string; sort: number }[] }),
    // الإشعارات: الجرس والنافذة (21/11/2026)
    session.mustChangePassword ? Promise.resolve(null) : getBell(session.userId, t, locale),
    // «العرض» (21/11/2026): حجم الكتابة وعرض القائمة والصفحة، من حساب صاحبها
    sb().from('users').select('display_prefs').eq('id', session.userId).maybeSingle(),
  ])

  // القائمة = ما بُني + ما يحقّ لصاحب الحساب. لا رابط لصفحة غير موجودة.
  // المرحلة 3 (21/11/2026، «كلّ فونكسيون وحدها»): ستّ مجموعات بعناوينها — الحرفاء، الدراسة والديفي،
  // الإنجاز، الشركاء، الكاتالوج والأسعار، الإعدادات — وكلّ باب بإيكونته.
  // أدوار الميدان (رئيس حضيرة، معماري…) لا تدخل إلّا الحضائر: قائمتها سطر واحد
  const g = t.nav.groups
  const fieldOnly = has('sites.work') && !has('catalog.read')
  const items: NavItem[] = fieldOnly || session.mustChangePassword ? [] : [{ href: base, label: t.nav.dashboard, icon: 'grid', short: t.app.short.dashboard }]
  // المنشورات (30/11/2026، «تبدا عندي انا الايكون هذاك نتاع بابليكاسيون»): فوق، بعد اللوحة — العلامة = اللي يستنّى
  // المصادقة + اللي تستنّى يد. والمبرمج اللي جا وقتو يتنشر بعد ما الصفحة توصل (after)، مهما كان شكون حلّ الإدارة
  if (has('media.publish')) items.push({ href: `${base}/publications`, label: t.nav.publications, badge: socialToDo || undefined, icon: 'megaphone' })
  if (!session.mustChangePassword) after(() => runDueSocialPosts().catch((e) => console.error('social due', e)))
  // ملفّ المشروع الواحد (26/11/2026): «في القائمة، اعمل مدخل «المشاريع»» — الباب الأوّل بعد اللوحة، كلّ مشروع ملفّ واحد
  if (has('projects.read')) items.push({ href: `${base}/projets`, label: t.nav.projects, icon: 'building' })

  // ── الحرفاء: من المطلب للجواب على العرض ──
  if (has('citizens.read') && stages) {
    const toAct = stages.new + stages.accepted + stages.remarks
    items.push({ href: `${base}/suivi`, label: t.nav.pipeline, badge: toAct || undefined, icon: 'kanban', short: t.app.short.pipeline, group: g.clients })
    items.push({ href: `${base}/demandes`, label: t.nav.requests, badge: stages.new || undefined, icon: 'file', short: t.app.short.requests, group: g.clients })
    items.push({ href: `${base}/reponses`, label: t.nav.offerAnswers, badge: stages.accepted + stages.remarks || undefined, icon: 'chat', group: g.clients })
    items.push({ href: `${base}/citoyens`, label: t.nav.citizens, badge: resets || undefined, icon: 'users', group: g.clients })
    items.push({ href: `${base}/modeles`, label: t.nav.models, badge: proposals || undefined, icon: 'home', group: g.clients })
    // السلّة (29/11/2026): لمن عندو citizens.delete برك
    if (has('citizens.delete')) items.push({ href: `${base}/corbeille`, label: t.nav.trash, icon: 'box', group: g.clients })
  }
  // سلّة المشاريع (30/11/2026): لمن عندو projects.delete وما عندوش سلّة الحرفاء
  if (has('projects.delete') && !(has('citizens.read') && stages && has('citizens.delete'))) items.push({ href: `${base}/corbeille`, label: t.nav.trash, icon: 'box', group: g.study })

  // ── الدراسة والديفي ──
  if (has('estimates.read')) {
    items.push({ href: `${base}/devis`, label: t.nav.estimates, badge: estimatesWaiting || undefined, icon: 'calc', group: g.study })
    items.push({ href: `${base}/postes`, label: t.nav.workItems, icon: 'bricks', group: g.study })
    items.push({ href: `${base}/tarifs`, label: t.nav.rates, icon: 'briefcase', group: g.study })
  }
  if (has('projects.read')) items.push({ href: `${base}/lots`, label: t.nav.lots, icon: 'box', group: g.study })
  if (has('rates.simulator') || has('rates.publish')) items.push({ href: `${base}/simulateur`, label: t.nav.simulatorAdmin, icon: 'calc', group: g.study })

  // ── الإنجاز ──
  if (has('sites.work')) {
    items.push({ href: `${base}/chantiers`, label: t.nav.sites, badge: reports || undefined, icon: 'helmet', group: fieldOnly ? undefined : g.works })
  }
  // المونتاج والنشر (25/11/2026): تصاوير الحضائر الكلّ، كلّ مشروع وحدو — لمسؤول النشر وحدو، والعلامة = اللي يستنّى الفرز
  if (has('media.publish')) {
    items.push({ href: `${base}/montage`, label: t.nav.montage, badge: toSort || undefined, icon: 'camera', group: fieldOnly ? undefined : g.works })
  }
  if (has('purchases.read')) {
    const waiting = requestsWaiting + needsWaiting + transportsWaiting
    items.push({ href: `${base}/achats`, label: t.nav.purchases, badge: waiting || undefined, icon: 'basket', group: g.works })
  }
  if (has('budgets.read')) items.push({ href: `${base}/depenses`, label: t.nav.expenses, icon: 'coins', group: g.works })
  // «كشف الحساب» (30/11/2026): الخدّام ولّا صاحب العهدة، إلى غاية نهار، يتطبع — والمالية تثبّت الخلاص بالمرجع
  if (has('budgets.read')) items.push({ href: `${base}/kashf`, label: t.nav.statement, icon: 'file', group: g.works })
  // مخابر التربة ومكاتب المراقبة لمشاريع الشركة (20/11/2026)
  if (has('projects.read')) items.push({ href: `${base}/prestataires`, label: t.nav.providers, icon: 'shield', group: g.works })
  // مهام المعماريين (الـCRM، 25/11/2026): من الإسناد حتى الردّ واعتماد اللَّبنة
  if (has('projects.read')) items.push({ href: `${base}/missions`, label: t.nav.missions, icon: 'architect', group: g.works })

  // ── الشركاء ──
  if (has('suppliers.read')) {
    // من ينتظر اتّصالاً بخصوص باكه (طلب، نهاية قريبة، حساب ينتظر التفعيل): الرقم على القائمة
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
    items.push({ href: `${base}/prix`, label: t.nav.prices, badge: pricesPending || undefined, icon: 'coins', group: g.catalog })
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
      bell={bell ? { data: bell, allHref: `${base}/notifications` } : undefined}
      display={display}
      spaces={spaceLinks(session, locale, t.spaces, 'admin')}
    >
      {children}
    </Shell>
  )
}
