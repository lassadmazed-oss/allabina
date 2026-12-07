import Shell from '@/components/Shell'
import { Banner, btnPrimary, btnSmall } from '@/components/ui'
import { resubmitCompanyAction } from '@/lib/actions/partners'
import { requireSupplier, spaceLinks, spacesOf } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { countNewLeads } from '@/lib/partner-queries'
import { partnerSpaceOf } from '@/lib/partners'
import { sb } from '@/lib/supabase'
import { countRfqsAwaiting } from '@/lib/supplier-rfq'
import { getBell, getUnreadElsewhere } from '@/lib/notification-queries'
import { countMissionsAwaiting } from '@/lib/mission-queries'

export default async function SupplierLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`

  const [{ data: supplier }, awaiting, leads, bell, missions, elsewhere] = await Promise.all([
    sb().from('suppliers').select('company_name, trade, rejection_reason').eq('id', session.supplierId).maybeSingle(),
    // طلبات أسعار مفتوحة لم يُجب عنها: الرقم على القائمة
    countRfqsAwaiting(session.supplierId),
    countNewLeads(session.supplierId),
    // إشعارات الشركة برك (04/12/2026، «الجرس كلّ فضاء وحدو»)
    getBell(session.userId, t, locale, 'company'),
    // مهام بعثها الفريق وما جاوبش عليها (الـCRM، 25/11/2026)
    countMissionsAwaiting(session.supplierId),
    // وعلى باب الحريف والإدارة في «فضاءاتك»: اللي ما تقراش فيهم
    getUnreadElsewhere(session.userId, 'company', spacesOf(session)),
  ])

  // المزوّد، المعماري، أو البنك: كلّ واحد قائمته (21/11/2026)
  const space = partnerSpaceOf(supplier?.trade as string | null)
  const n = t.nav
  const items = [
    { href: base, label: n.dashboard, icon: 'grid' as const, short: t.app.short.dashboard },
    ...(space === 'supplier'
      ? [
          { href: `${base}/demandes`, label: n.rfq, badge: awaiting || undefined, icon: 'file' as const, short: t.app.short.rfq },
          { href: `${base}/commandes`, label: n.myOrders, icon: 'box' as const, short: t.app.short.orders },
          { href: `${base}/produits`, label: n.products, icon: 'tag' as const, short: t.app.short.products },
        ]
      : []),
    // طلبات الاتّصال: للمعماري «الحرفاء اللي يطلبوك»، للبنك «طلبات التمويل»
    { href: `${base}/contacts`, label: space === 'bank' ? n.leadsBank : space === 'architect' ? n.leadsArchitect : n.leads, badge: leads || undefined, icon: 'users' as const, short: space === 'supplier' ? undefined : t.app.short.leads },
    // «المهام المسندة» و«ملفّ أعمالي»: للمعماري والمعماري الداخلي
    ...(space === 'architect'
      ? [
          { href: `${base}/missions`, label: n.myMissions, badge: missions || undefined, icon: 'file' as const },
          { href: `${base}/portfolio`, label: n.myPortfolio, icon: 'briefcase' as const },
        ]
      : []),
    // تصاميم المعماري: نماذج مساكن تحمل اسمه وشعاره
    ...(supplier?.trade === 'architecte' ? [{ href: `${base}/modeles`, label: n.myDesigns, icon: 'home' as const }] : []),
    { href: `${base}/entreprise`, label: n.company, icon: 'building' as const },
    { href: `${base}/vitrine`, label: n.vitrine, icon: 'store' as const },
    ...(space === 'supplier'
      ? [
          { href: `${base}/articles`, label: n.myArticles, icon: 'choices' as const },
          { href: `${base}/projets`, label: n.myRefProjects, icon: 'briefcase' as const },
        ]
      : []),
    { href: `${base}/abonnement`, label: n.subscription, icon: 'star' as const },
    // «كل شريك ينجم يعرّفنا على شريك آخر» (الـCRM، 25/11/2026)
    { href: `${base}/parrainage`, label: n.refer, icon: 'plus' as const },
  ]

  return (
    <Shell
      locale={locale}
      t={t}
      spaceLabel={space === 'bank' ? n.bankSpace : space === 'architect' ? n.architectSpace : n.supplierSpace}
      userName={supplier?.company_name ?? session.fullName}
      userRole={session.fullName}
      bell={{ data: bell, allHref: base, space: 'company' }}
      items={items}
      spaces={spaceLinks(session, locale, t.spaces, 'company', elsewhere)}
    >
      {/* الشكل الجديد V2، المرحلة الخامسة (02/12/2026): نفس شكل شاشات الحضيرة (.v2-site) وزايد شكل الفضاءات (.v2-space) — app/globals.css */}
      <div className="v2-site v2-space">
        {session.supplierStatus === 'pending' && (
          <div className="mb-5">
            <Banner tone="warn">{t.portal.pendingBanner}</Banner>
          </div>
        )}
        {/* «ما اتقبلش» بسبب (على طريقة مزاد، 03/12/2026): يقرا السبب، يصلّح، ويعاود يبعث */}
        {session.supplierStatus === 'rejected' && (
          <div id="company-rejected" className="mb-5 grid gap-3 rounded-2xl border border-bad/30 bg-bad-soft px-4 py-3">
            <p className="text-sm leading-6 text-ink">
              <span className="font-bold">{t.portal.rejectedBanner}</span> {(supplier?.rejection_reason as string | null | undefined) ?? ''}
            </p>
            <p className="text-xs leading-6 text-ink-soft">{t.portal.rejectedHint}</p>
            <form action={resubmitCompanyAction}>
              <input type="hidden" name="locale" value={locale} />
              <button id="company-resubmit" type="submit" className={`${btnPrimary} ${btnSmall}`}>
                {t.portal.resubmit}
              </button>
            </form>
          </div>
        )}
        {session.supplierStatus === 'suspended' && (
          <div className="mb-5">
            <Banner tone="bad">{t.portal.suspendedBanner}</Banner>
          </div>
        )}
        {children}
      </div>
    </Shell>
  )
}
