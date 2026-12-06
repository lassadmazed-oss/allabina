import Link from 'next/link'
import { headers } from 'next/headers'
import type { DeckAudience } from '@/components/CommercialDeck'
import CommercialPitch, { type PitchTab } from '@/components/CommercialPitch'
import { PageHeader, btnGhost } from '@/components/ui'
import { getAdSpaces } from '@/lib/ad-queries'
import { requireStaff } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getLaunchOffer, getPackSettings, getPacks } from '@/lib/partner-queries'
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
  const [packs, settings, offer, adSpaces, prospect, h] = await Promise.all([
    getPacks(true),
    getPackSettings(),
    getLaunchOffer(),
    getAdSpaces(true),
    ref ? getProspectByRef(ref) : Promise.resolve(null),
    headers(),
  ])

  const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('x-forwarded-host') ?? h.get('host') ?? 'www.allabina.site'}`
  const inviteLink = prospect?.invite_token ? `${origin}/${locale}/fournisseur/inscription?invitation=${prospect.invite_token}` : null
  const initialTab = initialTabOf(sp.tab, prospect?.trade)
  const initialAudience = initialAudienceOf(sp.audience, initialTab)
  const initialMode: 'deck' | 'offers' = sp.mode === 'offers' || (sp.tab === 'ads' && sp.mode !== 'deck') ? 'offers' : 'deck'

  return (
    <>
      <PageHeader
        title={c.title}
        lede={prospect ? `${prospect.company_name} · ${prospect.ref}` : c.lede}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={prospect ? `/${locale}/admin/prospection/${encodeURIComponent(prospect.ref)}` : `/${locale}/admin/prospection`} className={btnGhost}>
              {prospect ? c.backToCard : t.prospects.title}
            </Link>
            <Link href={`/${locale}/admin/abonnements`} className={btnGhost}>
              {c.toSubs}
            </Link>
          </div>
        }
      />

      <CommercialPitch
        locale={locale}
        origin={origin}
        packs={packs}
        adSpaces={adSpaces}
        annualRate={settings.annual_discount_rate}
        offer={offer}
        initialTab={initialTab}
        initialAudience={initialAudience}
        initialMode={initialMode}
        prospect={prospect ? { ref: prospect.ref, companyName: prospect.company_name, phone: prospect.phone, inviteLink } : null}
        t={t}
      />
    </>
  )
}
