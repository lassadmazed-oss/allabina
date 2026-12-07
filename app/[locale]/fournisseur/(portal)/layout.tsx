import SpaceFrame, { type Door } from '@/components/espaces/SpaceFrame'
import { resubmitCompanyAction } from '@/lib/actions/partners'
import { requireSupplier, spaceLinks, spacesOf } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getBell, getUnreadElsewhere } from '@/lib/notification-queries'
import { getPartnerState } from '../_lib/state'

/** the pack's door shows its days left only when renewing is near: then something waits for the partner */
const RENEW_SOON_DAYS = 15

/**
 * The partner space (V4): five doors instead of 6 to 14 links, the same for a supplier, an architect and a bank,
 * each with its live counter. Every older page keeps its address and lives under one door (`also`).
 *  1. Today: how complete the page is (%)
 *  2. Requests: clients · team quotes · confirmed orders · missions (new + waiting)
 *  3. Catalogue (supplier, items x / y) · My designs (architect) · My clients (bank)
 *  4. My page & work (photos x / y)
 *  5. Pack & account (days left)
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
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`
  const d = t.v4espaces.partner

  const [state, bell, elsewhere] = await Promise.all([
    getPartnerState(session.supplierId, session.supplierStatus),
    // the company's notifications only («الجرس كلّ فضاء وحدو»)
    getBell(session.userId, t, locale, 'company'),
    getUnreadElsewhere(session.userId, 'company', spacesOf(session)),
  ])
  const space = state.kind
  const c = state.counts
  const n = t.nav

  const third: Door =
    space === 'supplier'
      ? { href: `${base}/articles`, label: d.doors.catalogue, short: d.short.catalogue, ai: 'pricetag', also: [`${base}/produits`] }
      : space === 'architect'
        ? { href: `${base}/modeles`, label: d.doors.designs, short: d.short.designs, ai: 'blueprint' }
        : { href: `${base}/clients`, label: d.doors.clients, short: d.short.clients, ai: 'handshake' }

  // a door carries a number only when something waits for the partner (manager, 07/12: the badges hid the icons, and
  // the %, the quotas and the days left are each said on their own page): requests to answer, a pack to renew soon.
  // The number is the badge; the hint only says what it counts, never the number again.
  const days = state.pack?.daysLeft
  const renewSoon = days !== null && days !== undefined && days <= RENEW_SOON_DAYS
  const doors: Door[] = [
    { href: base, exact: true, label: d.doors.today, short: d.short.today, ai: 'flag' },
    {
      href: `${base}/contacts`,
      label: d.doors.requests,
      short: d.short.requests,
      ai: 'mail',
      count: c.waiting > 0 ? { value: c.waiting, hot: true } : undefined,
      hint: c.waiting > 0 ? d.hints.waiting : undefined,
      also: [`${base}/demandes`, `${base}/commandes`, `${base}/missions`],
    },
    third,
    {
      href: `${base}/vitrine`,
      label: space === 'bank' ? d.doors.pageBank : d.doors.page,
      short: d.short.page,
      ai: 'shop',
      also: [`${base}/entreprise`, `${base}/portfolio`, `${base}/projets`],
    },
    {
      href: `${base}/abonnement`,
      label: d.doors.pack,
      short: d.short.pack,
      ai: 'medal',
      count: renewSoon ? { value: formatNumber(Math.max(0, days)), hot: true } : undefined,
      hint: renewSoon ? d.hints.daysLeft : days === null || days === undefined ? (state.pack?.is_free ? undefined : d.hints.noPack) : undefined,
      also: [`${base}/parrainage`],
    },
  ]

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
      spaceLabel={space === 'bank' ? n.bankSpace : space === 'architect' ? n.architectSpace : n.supplierSpace}
      home={base}
      userName={state.name || session.fullName}
      userRole={session.fullName}
      doors={doors}
      bell={{ data: bell, allHref: base, space: 'company' }}
      spaces={spaceLinks(session, locale, t.spaces, 'company', elsewhere)}
      notice={notice}
    >
      {children}
    </SpaceFrame>
  )
}
