import Link from 'next/link'
import { headers } from 'next/headers'
import CommercialPitch, { type PitchTab } from '@/components/CommercialPitch'
import type { DeckAudience } from '@/components/CommercialDeck'
import Icon from '@/components/Icon'
import { Card, PageHeader, btnGhost, btnGold, btnSmall } from '@/components/ui'
import { getAdSpaces } from '@/lib/ad-queries'
import { requireStaff } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getLaunchOffer, getPackSettings, getPacks } from '@/lib/partner-queries'
import { getProspectByRef, getProspects } from '@/lib/prospect-queries'
import { prospectGroup } from '@/lib/prospects'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).tache.cards.commercial.title }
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
 * شاشة الكوميرسيال الميداني المستقلة (T3 — مهمّة واحدة: عرض الشركات فقط):
 * بلا 100 قائمة إدارة — يختار شركة، يفتح العرض التفاعلي (ملء الشاشة) + PDF، يوري الباكات الحيّة، ويبعث بالواتساب.
 */
export default async function TacheCommercialPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ref?: string; audience?: string; tab?: string; mode?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const tc = t.tache
  await requireStaff(locale, 'suppliers.read')

  const ref = sp.ref?.trim() || ''
  const [packs, settings, offer, adSpaces, prospect, allProspects, h] = await Promise.all([
    getPacks(true),
    getPackSettings(),
    getLaunchOffer(),
    getAdSpaces(true),
    ref ? getProspectByRef(ref) : Promise.resolve(null),
    getProspects(),
    headers(),
  ])

  const recentProspects = allProspects.filter((p) => !p.supplier_id && p.status !== 'refused').slice(0, 12)
  const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('x-forwarded-host') ?? h.get('host') ?? 'www.allabina.site'}`
  const inviteLink = prospect?.invite_token ? `${origin}/${locale}/fournisseur/inscription?invitation=${prospect.invite_token}` : null
  const initialTab = initialTabOf(sp.tab, prospect?.trade)
  const initialAudience: DeckAudience =
    sp.audience === 'supplier' || sp.audience === 'architect' || sp.audience === 'client'
      ? sp.audience
      : initialTab === 'architect' || initialTab === 'interior'
        ? 'architect'
        : 'supplier'
  const initialMode: 'deck' | 'offers' = sp.mode === 'offers' ? 'offers' : 'deck'

  return (
    <>
      <PageHeader
        title={tc.cards.commercial.title}
        lede={prospect ? `${prospect.company_name} · ${prospect.ref}` : tc.cards.commercial.desc}
        action={
          <div className="flex flex-wrap gap-2">
            <a href="/presentations" target="_blank" rel="noopener noreferrer" className={`${btnGold} ${btnSmall} gap-1.5`}>
              <Icon name="external" className="size-3.5" />
              {tc.commercialTabletDecks}
            </a>
            <Link href={`/${locale}/admin/prospection`} className={`${btnGhost} ${btnSmall}`}>
              {tc.commercialAddProspect}
            </Link>
          </div>
        }
      />

      {recentProspects.length > 0 && (
        <Card title={tc.commercialPickProspect} className="mb-5">
          <div className="flex flex-wrap gap-2">
            <Link href={`/${locale}/tache/commercial`} className={`${!prospect ? btnGold : btnGhost} ${btnSmall}`}>
              {tc.commercialAllGeneral}
            </Link>
            {recentProspects.map((pr) => (
              <Link
                key={pr.ref}
                href={`/${locale}/tache/commercial?ref=${encodeURIComponent(pr.ref)}`}
                className={`${prospect?.ref === pr.ref ? btnGold : btnGhost} ${btnSmall}`}
              >
                {pr.company_name}
              </Link>
            ))}
          </div>
        </Card>
      )}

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
