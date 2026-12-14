import type { DeckAudience } from '@/components/CommercialDeck'
import CommercialPitch, { type PitchTab } from '@/components/CommercialPitch'
import { MoreItem, PageHead } from '@/components/admin/kit'
import { getAdSpaces } from '@/lib/ad-queries'
import { requireStaff } from '@/lib/auth'
import { siteUrl } from '@/lib/emails'
import { getDict, toLocale } from '@/lib/i18n'
import { getLaunchOffer, getPackSettings, getPacks, getTrialOffer } from '@/lib/partner-queries'
import { getProspectByRef } from '@/lib/prospect-queries'
import { prospectGroup } from '@/lib/prospects'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).admin3.commercial.title }
}

function initialTabOf(rawTab: string | undefined, trade: string | null | undefined): PitchTab {
  if (rawTab === 'catalogue' || rawTab === 'architect' || rawTab === 'interior' || rawTab === 'ads') return rawTab
  if (trade) {
    const g = prospectGroup(trade)
    if (g === 'architectes') return 'architect'
    if (g === 'interieur') return 'interior'
  }
  return 'catalogue'
}

function initialAudienceOf(rawAudience: string | undefined, tab: PitchTab): DeckAudience {
  if (rawAudience === 'supplier' || rawAudience === 'architect' || rawAudience === 'client') return rawAudience
  if (tab === 'architect' || tab === 'interior') return 'architect'
  return 'supplier'
}

/**
 * واجهة العرض التجاري للكوميرسيال:
 * 1) عرض تقديمي مرئي شاشة بشاشة (للمزوّدين والشركات · للمعماريين · للحريف) بلقطات حقيقية من المنصّة.
 * 2) الباكات (`les packs`) + مساحات الإشهار والبانيير (`publicité`) مع إرسال مباشر عبر واتساب.
 * Admin compact (owner 08/12/2026, part B): no lede; back to the partner's card (or the board); the prospect on the
 * title's line; «subscriptions» behind «more».
 */
export default async function CommercialPresentationPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ tab?: string; ref?: string; audience?: string; mode?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.admin3.commercial
  await requireStaff(locale, 'suppliers.read')

  const ref = sp.ref?.trim() || ''
  const [packs, settings, offer, adSpaces, prospect, trial] = await Promise.all([
    getPacks(true),
    getPackSettings(),
    getLaunchOffer(),
    getAdSpaces(true),
    ref ? getProspectByRef(ref) : Promise.resolve(null),
    getTrialOffer(),
  ])

  // the site's own address (lib/emails siteUrl), not the host the admin happens to browse: links sent out say www.allabina.site
  const origin = siteUrl()
  const inviteLink = prospect?.invite_token ? `${origin}/${locale}/fournisseur/inscription?invitation=${prospect.invite_token}` : null
  const initialTab = initialTabOf(sp.tab, prospect?.trade)
  const initialAudience = initialAudienceOf(sp.audience, initialTab)
  const initialMode: 'deck' | 'offers' = sp.mode === 'offers' || (sp.tab === 'ads' && sp.mode !== 'deck') ? 'offers' : 'deck'

  return (
    <>
      <PageHead
        title={c.title}
        sub={prospect ? `${prospect.company_name} · ${prospect.ref}` : undefined}
        back={
          prospect
            ? { href: `/${locale}/admin/prospection/${encodeURIComponent(prospect.ref)}`, label: c.backToCard }
            : { href: `/${locale}/admin/fournisseurs`, label: t.v4adminAreas.board.title }
        }
        more={<MoreItem href={`/${locale}/admin/abonnements`} ai="handshake" label={c.toSubs} />}
        moreLabel={t.v4admin.more}
        closeLabel={t.v4admin.close}
      />

      <CommercialPitch
        locale={locale}
        origin={origin}
        packs={packs}
        adSpaces={adSpaces}
        annualRate={settings.annual_discount_rate}
        offer={offer}
        trial={trial}
        initialTab={initialTab}
        initialAudience={initialAudience}
        initialMode={initialMode}
        prospect={prospect ? { ref: prospect.ref, companyName: prospect.company_name, phone: prospect.phone, inviteLink } : null}
        // speed (11/12/2026): only the parts the pitch reads (PitchDict), not the whole dictionary
        t={{ admin3: { commercial: c }, partners: t.partners, subs: t.subs }}
      />
    </>
  )
}
