import EmailRequiredSheet from '@/components/EmailRequiredSheet'
import SpaceFrame, { type Door } from '@/components/espaces/SpaceFrame'
import { resubmitCompanyAction } from '@/lib/actions/partners'
import { requireSupplier, spaceLinks, spacesOf } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { settingsText } from '@/lib/i18n/v4/settings'
import { getBell, getUnreadElsewhere } from '@/lib/notification-queries'
import { personEmail } from '@/lib/person-email'
import { getPartnerState } from '../_lib/state'

/** the pack's door shows its days left only when renewing is near: then something waits for the partner */
const RENEW_SOON_DAYS = 15

/**
 * The partner space (V4, order F): three doors instead of 6 to 14 links, the same for a supplier, an architect and
 * a bank. Every older page keeps its address and lives under one door (`also`). The frame is `lean`: no back arrow
 * on a door's home, the language in the account sheet.
 */
export default async function PartnerLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireSupplier(locale, { house: true })
  const base = `/${locale}/fournisseur`
  const d = t.v4espaces.partner

  const [state, bell, elsewhere, email] = await Promise.all([
    getPartnerState(session.supplierId, session.supplierStatus),
    // the company's notifications only («الجرس كلّ فضاء وحدو»)
    getBell(session.userId, t, locale, 'company'),
    getUnreadElsewhere(session.userId, 'company', spacesOf(session)),
    // owner 10/12/2026: no e-mail on any of his files (company or client) = «أكمل إيميلك», until he writes one; the team never
    // a management product account has no e-mail of its own: the management holds its password (22/12/2026)
    session.kind === 'staff' || session.house ? Promise.resolve('staff') : personEmail(session.userId),
  ])
  const space = state.kind
  const c = state.counts
  const n = t.nav

  // order F (owner's go, 07/12/2026: "10 or 100 times easier"): 3 doors instead of 5, the same for the three kinds.
  // 1. what waits for me (home): requests for a supplier or a bank, «مشاريعي» for an architect; the old «اليوم», the
  //    requests' tabs, the team's quotes, orders, missions and clients live under it (`also`, nothing deleted)
  // 2. what I show: items + page (supplier), designs + page (architect), page (bank)
  // 3. the account: pack, invoices, referral
  // A door carries a number only when something waits: requests to answer, a pack to renew soon.
  const h = t.v4espaces.home
  const days = state.pack?.daysLeft
  const renewSoon = days !== null && days !== undefined && days <= RENEW_SOON_DAYS
  const pageAlso = [`${base}/vitrine`, `${base}/entreprise`, `${base}/portfolio`, `${base}/projets`]
  // «بطاقة اللّبنة» (11/12/2026): تبويب التخفيض تحت نفس الباب
  pageAlso.push(`${base}/carte`)
  const show: Door =
    space === 'supplier'
      ? { href: `${base}/articles`, label: h.doors.itemsPage, short: h.short.items, ai: 'shop', also: [`${base}/produits`, ...pageAlso] }
      : space === 'architect'
        ? { href: `${base}/modeles`, label: h.doors.designsPage, short: h.short.designs, ai: 'compass', also: pageAlso }
        : { href: `${base}/vitrine`, label: h.doors.page, short: h.short.page, ai: 'shop', also: pageAlso }
  const doors: Door[] = [
    {
      href: base,
      exact: true,
      label: space === 'architect' ? h.doors.projects : h.doors.requests,
      short: space === 'architect' ? h.short.projects : h.short.requests,
      ai: space === 'architect' ? 'blueprint' : 'mail',
      count: c.waiting > 0 ? { value: c.waiting, hot: true } : undefined,
      hint: c.waiting > 0 ? d.hints.waiting : undefined,
      also: [`${base}/contacts`, `${base}/demandes`, `${base}/commandes`, `${base}/missions`, `${base}/clients`],
    },
    show,
    {
      href: `${base}/abonnement`,
      label: h.doors.account,
      short: h.short.account,
      ai: 'wallet',
      count: renewSoon ? { value: formatNumber(Math.max(0, days)), hot: true } : undefined,
      hint: renewSoon ? d.hints.daysLeft : days === null || days === undefined ? (state.pack?.is_free ? undefined : d.hints.noPack) : undefined,
      also: [`${base}/parrainage`],
    },
  ]

  // a management product account (22/12/2026): the items, nothing else (requireSupplier refuses the rest)
  const shownDoors = session.house ? [{ href: `${base}/articles`, label: h.short.items, short: h.short.items, ai: 'shop' as const }] : doors

  // pending, refused (with its reason and a way to send again), suspended: above every page
  const notice = (
    <>
      {session.supplierStatus === 'pending' && <div className="es-note is-warn">{t.portal.pendingBanner}</div>}
      {session.supplierStatus === 'rejected' && (
        <div id="company-rejected" className="es-note is-bad">
          <p>
            <b>{t.portal.rejectedBanner}</b> {state.rejectionReason ?? ''}
          </p>
          <p className="text-xs">{t.portal.rejectedHint}</p>
          <form action={resubmitCompanyAction}>
            <input type="hidden" name="locale" value={locale} />
            <button id="company-resubmit" type="submit" className="es-btn es-btn-ink es-btn-sm">
              {t.portal.resubmit}
            </button>
          </form>
        </div>
      )}
      {session.supplierStatus === 'suspended' && <div className="es-note is-bad">{t.portal.suspendedBanner}</div>}
    </>
  )

  return (
    <SpaceFrame
      locale={locale}
      t={t}
      space="company"
      spaceLabel={session.house ? (locale === 'fr' ? 'Produits Al Labina' : 'منتوجات اللَّبنة') : space === 'bank' ? n.bankSpace : space === 'architect' ? n.architectSpace : n.supplierSpace}
      home={session.house ? `${base}/articles` : base}
      userName={session.house ? session.fullName : state.name || session.fullName}
      userRole={session.fullName}
      doors={shownDoors}
      bell={session.house ? undefined : { data: bell, allHref: `${base}?nouvelles=1`, space: 'company' }}
      spaces={spaceLinks(session, locale, t.spaces, 'company', elsewhere)}
      notice={notice}
      extra={session.house ? [] : [{ href: `${base}/compte`, label: settingsText(locale).title }]}
      lean
    >
      {children}
      {!email && <EmailRequiredSheet locale={locale} />}
    </SpaceFrame>
  )
}
