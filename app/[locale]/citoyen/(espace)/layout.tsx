import EmailRequiredSheet from '@/components/EmailRequiredSheet'
import ClientFrame, { type HubPage } from '@/components/espaces/client/ClientFrame'
import { missingDocuments, totalOf } from '@/components/espaces/client/documents'
import { requireCitizen, spaceLinks, spacesOf } from '@/lib/auth'
import { CARD_PRICE_TTC } from '@/lib/carte'
import { activeCardOf, getCardOpenFresh } from '@/lib/carte-queries'
import { displayPhone, isOpenRequest } from '@/lib/citizens'
import { myCartLine } from '@/lib/board-queries'
import { getClientRequests } from '@/lib/client-space'
import { countForm, currencyLabel, fillText, formatDate, formatMoney, formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { fill } from '@/lib/lbina-text'
import { getBell, getUnreadElsewhere } from '@/lib/notification-queries'
import { personEmail } from '@/lib/person-email'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * فضاء الحريف (owner, 08/12/2026: «the client espace router should be something like profile that holds all the stuff
 * cleanly … a completely different design for the espace client»): its own frame, components/espaces/client/ClientFrame —
 * no door bar any more: a side bar on a computer, a bottom bar on a phone (owner, 08/12/2026), with the pages:
 *  - «مشروعي»: the home; the quote and the contract, every request and its offer, the site photos live under it (`also`)
 *  - «وثائقي»: what the team asks me to send, with the red count of what is missing (components/espaces/client/documents.ts)
 *  - «اختياراتي»: the finishes of each project (its cart, or the set sent with it); the hint says «N قطعة · X د.ت»
 *  - «الإعدادات»: the account (agent 3's page). On a phone it is in «حسابي» (`menu`)
 * plus the other spaces of the account, the language, the public site and «اخرج». Every old address is kept: nothing
 * is deleted, each page sits under one page of the hub. The partner space keeps SpaceFrame.
 */
export default async function CitizenLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireCitizen(locale)
  const base = `/${locale}/citoyen`
  const x = t.v4espaces.cx

  // إشعارات الحريف برك (04/12/2026، صاحب المشروع: «الجرس كلّ فضاء وحدو»)، وعلى باب الشركة والإدارة اللي ما تقراش فيهم
  const [bell, elsewhere, requests, cart, { data: me }, missing, email, card, cardOpen] = await Promise.all([
    getBell(session.userId, t, locale, 'client'),
    getUnreadElsewhere(session.userId, 'client', spacesOf(session)),
    getClientRequests(session.citizenId),
    myCartLine(session.citizenId),
    sb().from('citizens').select('phone').eq('id', session.citizenId).maybeSingle(),
    missingDocuments(session.citizenId).then(totalOf),
    // owner 10/12/2026: no e-mail on any of his files = «أكمل إيميلك», until he writes one (the team never)
    session.kind === 'staff' ? Promise.resolve('staff') : personEmail(session.userId),
    // «بطاقتي» (بطاقة اللّبنة، القطعة الثانية 11/12/2026): «صالحة حتّى …» ولّا السوم في العام
    activeCardOf(session.citizenId, tunisToday()),
    // Saif 17/12/2026: البطاقة مخبّية حتّى يكثرو الشركاء — «بطاقتي» تبان كان لصاحب بطاقة
    getCardOpenFresh(),
  ])
  const mine = carteText(locale).mine
  const open = requests.filter((r) => isOpenRequest(r.status)).length

  const pages: HubPage[] = [
    {
      href: base,
      exact: true,
      label: x.pages.project,
      short: x.tabs.project,
      hint: open ? fill(x.hints.projects, { n: formatNumber(open) }) : x.hints.noProject,
      ai: 'house',
      also: [`${base}/devis`, `${base}/demandes`, `${base}/chantier`],
    },
    {
      href: `${base}/documents`,
      label: x.pages.documents,
      short: x.tabs.documents,
      hint: missing ? fill(x.hints.documents, { n: formatNumber(missing) }) : x.hints.noDocuments,
      ai: 'upload',
      count: { value: missing, hot: true, label: fill(x.hints.documents, { n: formatNumber(missing) }) },
    },
    { href: `${base}/projet`, label: x.pages.choices, short: x.tabs.choices, hint: cart ? fill(countForm(locale, cart.pieces, x.fin.choices), { n: formatNumber(cart.pieces), total: formatMoney(cart.amount, locale) }) : x.hints.noChoices, ai: 'sofa' },
    ...(cardOpen || card ? [{
      href: `${base}/carte`,
      label: mine.title,
      hint: card ? fillText(mine.hintActive, { date: formatDate(card.valid_until) }) : fillText(mine.hintNone, { price: `${formatNumber(CARD_PRICE_TTC)} ${currencyLabel(locale)}` }),
      ai: 'wallet' as const,
      menu: true,
    }] : []),
    { href: `${base}/profil`, label: x.pages.settings, hint: x.hints.settings, ai: 'key', menu: true },
  ]

  return (
    <ClientFrame
      locale={locale}
      t={t}
      spaceLabel={t.nav.citizenSpace}
      home={base}
      userName={session.fullName}
      userPhone={me?.phone ? displayPhone(me.phone as string) : null}
      pages={pages}
      bell={{ data: bell, allHref: `${base}?nouvelles=1`, space: 'client' }}
      spaces={spaceLinks(session, locale, t.spaces, 'client', elsewhere)}
    >
      {/* the pages not yet redone keep the V2 look (.v2-site .v2-space, app/globals.css) inside the new frame */}
      <div className="v2-site v2-space">{children}</div>
      {!email && <EmailRequiredSheet locale={locale} />}
    </ClientFrame>
  )
}
