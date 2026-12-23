import 'server-only'
import { cache } from 'react'
import type { NavItem } from '@/components/NavLinks'
import type { Session } from '@/lib/auth'
import type { Dict } from '@/lib/i18n'
import { DOOR_HOME, DOOR_ICON, DOORS, doorOf, type Door } from '@/lib/admin-doors'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { expenseAnalytics } from '@/lib/i18n/v4/expense-analytics'
import { fariqDict } from '@/lib/i18n/fariq'
import { fariqTeamDict } from '@/lib/i18n/fariq-team'
import { statsTexts } from '@/lib/i18n/v4/statistiques'
import { tunisToday } from '@/lib/sites'
import { ADMIN_COUNTS, readAdminCounts, type AdminCount } from '@/lib/admin-nav-counts'
import { houseIdOf } from '@/lib/house-team'
import { partnersOffice, seesPartnerMoney } from '@/lib/partner-office'

/**
 * كلّ صفحات الإدارة اللي يحقّلو يحلّها صاحب الحساب، بأرقامها — نفس القائمة اللي كانت في layout (المرحلة 3،
 * 21/11/2026)، تخرّجت لهنا باش «الأدوات» تقراها زادة (الأبواب الخمسة، 02/12/2026). لا رابط لصفحة غير موجودة.
 */
/**
 * The counters this account may see, from the 20 s cache (lib/admin-nav-counts.ts). The menu's badges AND «توّا»
 * (lib/today-queue.ts) read them here, with the same key, so both read the same cache entry and always agree (they can lag
 * ADMIN_COUNTS_FOR_S seconds). React `cache`: the frame and the page ask once per request (speed, 09/12/2026).
 */
export const adminCounts = cache(async (session: Session) => {
  const has = (p: string) => !session.mustChangePassword && session.permissions.has(p)
  // السرعة (09/12/2026، صاحب المشروع: «الإدارة بطيئة برشا، والأزرار بطيئة»): العدّادات (قرابة 25 طلب للقاعدة، وآلاف
  // السطور: المتابعة والباكات) كانت تتعاود في كلّ صفحة وبعد كلّ «حفظ» (الصفحة تترسم مرّتين). نفس الأرقام لكلّ من
  // عندو نفس الصلاحيات، فتتخبّى ADMIN_COUNTS_FOR_S ثانية (lib/admin-nav-counts.ts). المفتاح: شنوّة يحقّلو يشوف.
  // كلّ رقم لمن يتصرّف فيه (نفس الشروط اللي كانت هنا): الاسم يربط الشرط بالعدّاد في lib/admin-nav-counts.ts
  const want: Record<AdminCount, boolean> = {
    stages: has('citizens.read'),
    resets: has('citizens.read') && has('citizens.access'),
    proposals: has('citizens.read') && has('citizens.models'),
    estimatesWaiting: has('estimates.read') && has('estimates.validate'),
    reports: has('sites.work') && has('sites.validate'),
    requestsWaiting: has('purchases.read') && has('purchases.validate'),
    needsWaiting: has('purchases.read') && has('purchases.needs'),
    transportsWaiting: has('purchases.read') && has('purchases.transport'),
    // the sales agent sees the companies, not the money nor the partners' office (lib/partner-office.ts, 11/12/2026)
    followup: has('suppliers.read') && seesPartnerMoney({ has }),
    articles: has('suppliers.read') && has('suppliers.content'),
    adRequests: has('suppliers.read') && partnersOffice({ has }),
    pros: has('suppliers.read') && partnersOffice({ has }),
    pricesPending: has('prices.read') && has('prices.validate'),
    toSort: has('media.publish'),
    socialToDo: has('media.publish'),
    prospectsDue: has('suppliers.read'),
  }
  const keys = ADMIN_COUNTS.filter((name) => want[name]).join(',')
  return await readAdminCounts(keys, want.reports ? session.userId : null, tunisToday())
})

export async function adminNavItems(session: Session, t: Dict, base: string): Promise<NavItem[]> {
  const has = (p: string) => !session.mustChangePassword && session.permissions.has(p)
  // بدات قبل العدّادات: ما تزيدش موجة
  const house = houseIdOf(session)
  const { stages, resets, proposals, estimatesWaiting, reports, requestsWaiting, needsWaiting, transportsWaiting, followup, articles, adRequests, pros, pricesPending, toSort, socialToDo, prospectsDue } = await adminCounts(session)
  const houseId = await house

  const g = t.nav.groups
  const fieldOnly = has('sites.work') && !has('catalog.read')
  const items: NavItem[] = fieldOnly || session.mustChangePassword ? [] : [{ href: base, label: t.nav.dashboard, icon: 'grid', short: t.app.short.dashboard }]
  // المنشورات (30/11/2026، «تبدا عندي انا الايكون هذاك نتاع بابليكاسيون»): فوق، بعد اللوحة
  if (has('media.publish')) items.push({ href: `${base}/publications`, label: t.nav.publications, badge: socialToDo || undefined, icon: 'megaphone' })
  // ملفّ المشروع الواحد (26/11/2026): «في القائمة، اعمل مدخل «المشاريع»»
  if (has('projects.read')) items.push({ href: `${base}/projets`, label: t.nav.projects, icon: 'building' })

  // ── الحرفاء: من المطلب للجواب على العرض ──
  if (has('citizens.read') && stages) {
    const toAct = stages.new + stages.accepted + stages.remarks
    items.push({ href: `${base}/suivi`, label: t.nav.pipeline, badge: toAct || undefined, icon: 'kanban', short: t.app.short.pipeline, group: g.clients })
    items.push({ href: `${base}/demandes`, label: t.nav.requests, badge: stages.new || undefined, icon: 'file', short: t.app.short.requests, group: g.clients })
    items.push({ href: `${base}/reponses`, label: t.nav.offerAnswers, badge: stages.accepted + stages.remarks || undefined, icon: 'chat', group: g.clients })
    items.push({ href: `${base}/clients`, label: t.nav.citizens, badge: resets || undefined, icon: 'users', group: g.clients })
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
  // «الحاسبة الذكية» (05/12/2026): أرقام الحاسبة العمومية، الجهات، المدّة والمراحل
  if (has('rates.simulator') || has('rates.publish')) items.push({ href: `${base}/hasiba`, label: t.hasibaAdmin.nav, icon: 'calc', group: g.study })
  // برنامج «لبنة بلبنة» (05/12/2026): نفس صلاحيات الحاسبة
  if (has('rates.simulator') || has('rates.publish')) items.push({ href: `${base}/lbina`, label: t.lbinaAdmin.nav, icon: 'layers', group: g.study })

  // ── الإنجاز ──
  if (has('sites.work')) items.push({ href: `${base}/chantiers`, label: t.nav.sites, badge: reports || undefined, icon: 'helmet', group: fieldOnly ? undefined : g.works })
  // المونتاج والنشر (25/11/2026): لمسؤول النشر وحدو، والعلامة = اللي يستنّى الفرز
  if (has('media.publish')) {
    items.push({ href: `${base}/montage`, label: t.nav.montage, badge: toSort || undefined, icon: 'camera', group: fieldOnly ? undefined : g.works })
  }
  if (has('purchases.read')) {
    const waiting = requestsWaiting + needsWaiting + transportsWaiting
    items.push({ href: `${base}/achats`, label: t.nav.purchases, badge: waiting || undefined, icon: 'basket', group: g.works })
  }
  // V4 (07/12/2026): the money door opens on its overview page (agent 4 rebuilds it), for whoever may open it
  if (has('budgets.read') || seesPartnerMoney({ has })) items.push({ href: `${base}/finances`, label: t.v4admin.moneyHome, icon: 'coins', group: g.works })
  if (has('budgets.read')) items.push({ href: `${base}/depenses`, label: t.nav.expenses, icon: 'coins', group: g.works })
  // «تحليل المصاريف» (09/12/2026): its own permission, so the project leaders see it without the ledger
  if (has('expenses.analytics')) items.push({ href: `${base}/depenses/analyse`, label: expenseAnalytics(locale(base)).nav, icon: 'calc', group: g.works })
  // «كشف الحساب» (30/11/2026)
  if (has('budgets.read')) items.push({ href: `${base}/kashf`, label: t.nav.statement, icon: 'file', group: g.works })
  // مخابر التربة ومكاتب المراقبة (20/11/2026)
  if (has('projects.read')) items.push({ href: `${base}/prestataires`, label: t.nav.providers, icon: 'shield', group: g.works })
  // مهام المعماريين (25/11/2026)
  if (has('projects.read')) items.push({ href: `${base}/missions`, label: t.nav.missions, icon: 'architect', group: g.works })

  // ── الشركاء ──
  // the sales agent (Saif 11/12/2026): the companies and the packs, not the invoices nor the money — lib/partner-office.ts
  if (has('suppliers.read')) {
    const money = seesPartnerMoney({ has })
    const office = partnersOffice({ has })
    items.push({ href: `${base}/fournisseurs`, label: t.nav.suppliers, icon: 'store', group: g.partners })
    if (money) items.push({ href: `${base}/abonnements`, label: t.nav.packRequests, badge: followup || undefined, icon: 'star', group: g.partners })
    if (money) items.push({ href: `${base}/factures`, label: t.nav.invoices, icon: 'coins', group: g.partners })
    items.push({ href: `${base}/packs`, label: t.nav.packs, icon: 'settings', group: g.partners })
    if (office) items.push({ href: `${base}/choix`, label: t.nav.choicesAdmin, badge: articles || undefined, icon: 'choices', group: g.partners })
    if (office) items.push({ href: `${base}/publicite`, label: t.nav.ads, badge: adRequests || undefined, icon: 'megaphone', group: g.partners })
    if (office) items.push({ href: `${base}/candidatures`, label: t.nav.proApplications, badge: pros || undefined, icon: 'helmet', group: g.partners })
    items.push({ href: `${base}/prospection`, label: t.nav.prospects, badge: prospectsDue || undefined, icon: 'phone', group: g.partners })
  }
  // يهبّط منتوجات «اللَّبنة» (22/12/2026): اللي حلّهالو المدير من صفحة الفريق، مهما كان دورو
  if (houseId) items.push({ href: `${base}/produits`, label: locale(base) === 'fr' ? 'Produits Al Labina' : 'منتوجات اللَّبنة', icon: 'store', group: fieldOnly ? undefined : g.partners })
  // سلّة الشركاء (09/12/2026): لمن عندو suppliers.delete، كان «المحذوفات» موش في القائمة من قبل
  if (has('suppliers.delete') && !items.some((i) => i.href === `${base}/corbeille`)) items.push({ href: `${base}/corbeille`, label: t.nav.trash, icon: 'box', group: g.partners })

  // ── الكاتالوج والأسعار ──
  if (has('catalog.read')) {
    items.push({ href: `${base}/materiaux`, label: t.nav.materials, icon: 'box', group: g.catalog })
    items.push({ href: `${base}/categories`, label: t.nav.categories, icon: 'grid', group: g.catalog })
    items.push({ href: `${base}/unites`, label: t.nav.units, icon: 'tag', group: g.catalog })
  }
  if (has('prices.read')) items.push({ href: `${base}/prix`, label: t.nav.prices, badge: pricesPending || undefined, icon: 'coins', group: g.catalog })
  // «مرصد الأسوام» (05/12/2026): الجدول العمومي /prix والمرجع
  if (has('prices.manage')) items.push({ href: `${base}/prix-marche`, label: t.priceWatch.nav, icon: 'tag', group: g.catalog })

  // ── الإعدادات ──
  const settings = fieldOnly || session.mustChangePassword ? undefined : g.settings
  if (has('users.manage')) items.push({ href: `${base}/utilisateurs`, label: t.nav.users, icon: 'users', group: settings })
  // ملفّات الفريق (10/12/2026، «فريق اللّبنة» المرحلة الأولى): المنصب، المسؤول، تاريخ التعيينات
  if (has('staff.read')) items.push({ href: `${base}/equipe`, label: fariqDict(locale(base)).nav, icon: 'users', group: settings })
  // الفريق (Saif، 12/12/2026: «add another box for the company team»): النشاط والنقاط والأخبار للفريق الكلّ (كلّ واحد
  // يشوف روحو في «نشاطي»)، والمناصب والهيكل والبريم لمن عندو staff.read — الباب «الفريق» في «كلّ الصفحات»
  if (!session.mustChangePassword) {
    const ft = fariqTeamDict(locale(base))
    const seesTeam = has('staff.read') || has('audit.read')
    items.push({ href: `${base}/equipe/activite`, label: seesTeam ? ft.nav.activity : ft.nav.myActivity, icon: 'clock', group: settings })
    items.push({ href: `${base}/equipe/points`, label: ft.nav.points, icon: 'star', group: settings })
    items.push({ href: `${base}/equipe/akhbar`, label: ft.nav.news, icon: 'megaphone', group: settings })
    if (has('staff.read')) {
      items.push({ href: `${base}/equipe/fonctions`, label: ft.nav.positions, icon: 'plan', group: settings })
      items.push({ href: `${base}/equipe/organigramme`, label: ft.nav.org, icon: 'kanban', group: settings })
      items.push({ href: `${base}/equipe/primes`, label: ft.nav.primeRules, icon: 'coins', group: settings })
      items.push({ href: `${base}/equipe/primes/trimestre`, label: ft.nav.primeQuarter, icon: 'file', group: settings })
      items.push({ href: `${base}/equipe/primes/simulateur`, label: ft.nav.primeSim, icon: 'calc', group: settings })
    }
  }
  if (has('users.manage')) items.push({ href: `${base}/emails`, label: t.nav.emails, icon: 'mail', group: settings })
  if (has('users.manage')) items.push({ href: `${base}/sms`, label: t.nav.sms, icon: 'phone', group: settings })
  // «الإحصائيات» (سيف، 23/12/2026): زوّار الموقع، والناس الكلّ
  if (has('stats.read')) items.push({ href: `${base}/statistiques`, label: statsTexts(locale(base)).nav, icon: 'layers', group: settings })
  if (has('audit.read')) items.push({ href: `${base}/journal`, label: t.nav.journal, icon: 'file', group: settings })
  items.push({ href: `${base}/compte`, label: t.nav.account, icon: 'user', group: settings })
  // V4 (07/12/2026): every setting in one place, from the account sheet
  if (!fieldOnly && !session.mustChangePassword) items.push({ href: `${base}/outils`, label: t.v4admin.allSettings, icon: 'settings', group: settings })

  return byDoor(items, locale(base))
}

const locale = (base: string) => (base.startsWith('/fr/') ? 'fr' : 'ar')

/**
 * الأبواب الخمسة كيما «استوديو التصميم» (07/12/2026): ورقة القائمة على التليفون تتقسّم بالأبواب موش بالمجموعات القديمة —
 * كلّ صفحة عنوانها بابها، والترتيب ترتيب الأبواب (اليوم · الحرفاء والديفي · الورشات · الشركاء والعرض · المالية والباقات).
 * لمن ما عندوش كان «اليوم» وصفحاتو (أدوار الميدان، كلمة سرّ مؤقّتة) ما يتبدّل شيء.
 */
function byDoor(items: NavItem[], lang: 'ar' | 'fr'): NavItem[] {
  const doors = new Set(items.map((i) => doorOf(i.href)))
  if (doors.size <= 1 || items.every((i) => !i.group)) return items
  const label = espAdmin(lang).doors
  return DOORS.flatMap((d) => items.filter((i) => doorOf(i.href) === d).map((i) => ({ ...i, group: label[d] })))
}

/** باب من الأبواب الخمسة، كيما يتعرض في القائمة */
export type DoorItem = { key: Door; href: string; label: string; short: string; icon: (typeof DOOR_ICON)[Door]; badge?: number }

/**
 * الأبواب الخمسة من الصفحات اللي يحقّلو يحلّها: الباب يبان كان فيه صفحة وحدة على الأقلّ، والرقم متاعو = مجموع
 * أرقام صفحاتو. «اليوم» ديما (هو قائمة الخدمة)، ورقمو = كلّ اللي يستنّاك في الأبواب الكلّ — إلّا للّي لازم يبدّل كلمة
 * السرّ قبل كلّ شيء. الباب يحلّ صفحتو، وكان موش من حقّك يحلّ أوّل صفحة فيه تحقّلك.
 */
export function adminDoors(items: readonly NavItem[], t: Dict, base: string, mustChangePassword: boolean): DoorItem[] {
  if (mustChangePassword) return []
  const { doors: label, doorsShort: short } = espAdmin(locale(base))
  const sumOf = (list: readonly NavItem[]) => list.reduce((sum, i) => sum + (typeof i.badge === 'number' ? i.badge : 0), 0)
  const out: DoorItem[] = []
  for (const key of DOORS) {
    const inside = items.filter((i) => doorOf(i.href) === key)
    if (key !== 'today' && inside.length === 0) continue
    const home = `${base}${DOOR_HOME[key]}`
    // «المالية والباقات» صفحتها نظرة عامّة (A7) تبان لكلّ من عندو صفحة فيها؛ الباقي: صفحة الباب ولّا أوّل صفحة تحقّلك
    const href = key === 'today' || key === 'finance' || inside.some((i) => i.href === home) ? home : inside[0].href
    const badge = key === 'today' ? sumOf(items.filter((i) => doorOf(i.href) !== 'today')) : sumOf(inside)
    out.push({ key, href, label: label[key], short: short[key], icon: DOOR_ICON[key], badge: badge || undefined })
  }
  return out
}
