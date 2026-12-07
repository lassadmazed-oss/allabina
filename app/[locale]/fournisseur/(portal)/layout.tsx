import Shell from '@/components/Shell'
import { Banner, btnPrimary, btnSmall } from '@/components/ui'
import { resubmitCompanyAction } from '@/lib/actions/partners'
import { requireSupplier, spaceLinks, spacesOf } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { partnerSpaceOf } from '@/lib/partners'
import { sb } from '@/lib/supabase'
import { getBell, getUnreadElsewhere } from '@/lib/notification-queries'
import { partnerDoors } from '@/lib/esp-partenaire'
import { countersOf, getPartnerState } from '@/lib/esp-partenaire-queries'
import { ep } from '@/lib/i18n/esp-partenaire'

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

  const [{ data: supplier }, bell, elsewhere, state] = await Promise.all([
    sb().from('suppliers').select('company_name, trade, rejection_reason').eq('id', session.supplierId).maybeSingle(),
    // إشعارات الشركة برك (04/12/2026، «الجرس كلّ فضاء وحدو»)
    getBell(session.userId, t, locale, 'company'),
    // وعلى باب الحريف والإدارة في «فضاءاتك»: اللي ما تقراش فيهم
    getUnreadElsewhere(session.userId, 'company', spacesOf(session)),
    // علامات الأبواب: نفس القراءة اللي تستعملها الشاشة (cache)
    getPartnerState(session.supplierId, base),
  ])

  // المزوّد، المعماري، أو البنك (21/11/2026) — وخمسة أبواب بالضبط كيما «استوديو التصميم» (07/12/2026، P1–P5):
  // لوحة الانطلاق · صفحتي وواجهتي (%) · قطعي ونماذجي (x/y) · طلبات الحرفاء (الجديدة) · الباك والفواتير.
  // الصفحات القديمة (الكموند، الاتّصالات، المهام، المنتجات، الإحالة…) تقعد تحت بابها (lib/esp-partenaire.ts).
  const space = partnerSpaceOf(supplier?.trade as string | null)
  const items = partnerDoors(base, space, (supplier?.trade as string | null) ?? null, countersOf(state), ep(locale))
  const n = t.nav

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
