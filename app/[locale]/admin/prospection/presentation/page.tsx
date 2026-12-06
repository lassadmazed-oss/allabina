import Link from 'next/link'
import { headers } from 'next/headers'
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

/**
 * واجهة العرض التجاري للكوميرسيال: الباكات (`les packs`) للمزوّدين والمعماريين + مساحات الإشهار والبانيير (`publicité`)
 * في شاشة واحدة بسيطة وعصرية، مع إرسال مباشر عبر واتساب وربط تلقائي ببطاقة الشريك إن فُتحت منها (`?ref=PRS-...`).
 */
export default async function CommercialPresentationPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ tab?: string; ref?: string }>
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
        prospect={prospect ? { ref: prospect.ref, companyName: prospect.company_name, phone: prospect.phone, inviteLink } : null}
        t={t}
      />
    </>
  )
}
