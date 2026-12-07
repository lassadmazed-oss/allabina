import { notFound } from 'next/navigation'
import { Ai } from '@/components/espaces/Ai'
import { HouseHero, NextBand, StageBars, WhatHappened, WithMe } from '@/components/espaces/HomeParts'
import SpaceFrame, { type Door } from '@/components/espaces/SpaceFrame'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead } from '@/components/espaces/kit'
import LeadList from '@/components/espaces/partner/LeadList'
import type { PartnerLead } from '@/components/espaces/server/leads'
import { getDict, toLocale } from '@/lib/i18n'

export const metadata = { robots: { index: false, follow: false } }

const IMG = {
  a: '/ds/images/phase-finish-520.webp',
  b: '/ds/images/phase-equip-520.webp',
  c: '/ds/images/phase-structure-520.webp',
  d: '/ds/images/proj-shop-480.webp',
  g: '/ds/images/proj-renovation-480.webp',
  villa: '/ds/images/proj-villa-800.webp',
}
const MORE = 'f-more'

/**
 * Development only (V4 agent 2, owner order F, rule F6): the proposal, BEFORE anything is rebuilt. Two homes with
 * sample data, built from the real kit and the home shapes shared with the admin (agent 3's rule 9,
 * components/espaces/HomeParts.tsx), so they can ship as they are once the owner says go:
 * - `?p=partner`: the partner's home is its requests; 3 doors (Requests, Items & page, Account); the newest waiting
 *   request is the «الخطوة الجاية» band; «Today» folds into the «⋯» sheet;
 * - `?p=architect`: the architect's home is the project being designed now (same shapes); missions and client
 *   requests waiting for him as 2 rows under it; 3 doors (مشاريعي · تصاميمي وصفحتي · الحساب);
 * - `?p=client` (`&at=site`): the client's home is «مشروعي»: the house, 7 bars, the next step and its one button,
 *   who is with me, «شنوّة صار»; 3 doors (مشروعي · اختياراتي · حسابي).
 * 404 everywhere but `next dev`. Shots: MOCK-F-*.
 */
export default async function OrderFMock({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ p?: string; at?: string; lead?: string }> }) {
  if (process.env.NODE_ENV !== 'development') notFound()
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const v = t.v4espaces
  const fr = locale === 'fr'
  const L = (ar: string, frText: string) => (fr ? frText : ar)
  const base = `/${locale}/fournisseur/apercu/f`

  if (sp.p === 'client') {
    const site = sp.at === 'site'
    const home = `${base}?p=client`
    const doors: Door[] = [
      { href: home, exact: true, label: L('مشروعي', 'Mon projet'), short: L('مشروعي', 'Mon projet'), ai: 'house' },
      { href: `${base}?p=choices`, label: L('اختياراتي', 'Mes choix'), short: L('اختياراتي', 'Mes choix'), ai: 'sofa' },
      { href: `${base}?p=me`, label: L('حسابي', 'Mon compte'), short: L('حسابي', 'Mon compte'), ai: 'avatar' },
    ]
    return (
      <SpaceFrame locale={locale} t={t} space="client" spaceLabel={t.nav.citizenSpace} home={home} userName={L('أمين بن صالح', 'Amine Ben Salah')} doors={doors} lean>
        <div className="es-home">
          <div className="grid gap-[10px]">
            <HouseHero img={site ? IMG.c : IMG.villa} title={L('دارك في صفاقس', 'Votre maison à Sfax')} sub={L('180 م² · S+2', '180 m² · S+2')} />
            <StageBars at={site ? 6 : 3} label={L(`المرحلة ${site ? 6 : 3} من 7`, `Étape ${site ? 6 : 3} sur 7`)} name={site ? L('الحضيرة', 'Chantier') : L('الديفي', 'Devis')} />
            <NextBand
              id="f-next"
              kicker={L('الخطوة الجاية', 'Prochaine étape')}
              text={site ? L('4 صور جداد من الحضيرة', '4 nouvelles photos du chantier') : L('الديفي متاعك حاضر', 'Votre devis est prêt')}
              action={
                <a href="#" className="es-btn es-btn-yellow">
                  {site ? L('شوفهم', 'Voir') : L('شوفو', 'Voir')}
                </a>
              }
            />
          </div>
          <div className="grid gap-[10px]">
            <WithMe name={L('فاطمة', 'Fatma')} role={L('المهندسة متاعك', 'votre ingénieure')} line={L('تجاوبك اليوم', 'Vous répond aujourd’hui')} tel="#" wa="#" waLabel={L('واتساب', 'WhatsApp')} callLabel={L('كلّمها', 'Appeler')} />
            <WhatHappened
              id="f-feed"
              title={L('شنوّة صار', 'Ce qui s’est passé')}
              items={
                site
                  ? [
                      { at: L('اليوم', 'Auj.'), text: L('4 صور جداد', '4 nouvelles photos') },
                      { at: '15/12', text: L('مضيت العقد', 'Contrat signé') },
                      { at: '10/12', text: L('وافقت على الديفي', 'Devis accepté') },
                    ]
                  : [
                      { at: L('اليوم', 'Auj.'), text: L('الديفي وصل', 'Devis reçu') },
                      { at: '01/12', text: L('اخترت التشطيب «مريح»', 'Finition « Confort » choisie') },
                      { at: '28/11', text: L('بعثت مطلبك', 'Demande envoyée') },
                    ]
              }
            />
          </div>
        </div>
      </SpaceFrame>
    )
  }

  if (sp.p === 'architect') {
    // ── the architect: home = the project I am designing now, in the same shapes as the client and the admin ──
    const home = `${base}?p=architect`
    const m = t.missions
    const doors: Door[] = [
      { href: home, exact: true, label: L('مشاريعي', 'Mes projets'), short: L('مشاريعي', 'Projets'), ai: 'blueprint', count: { value: 2, hot: true }, hint: v.partner.hints.waiting },
      { href: `${base}?p=designs`, label: L('تصاميمي وصفحتي', 'Modèles et page'), short: L('تصاميمي', 'Modèles'), ai: 'compass' },
      { href: `${base}?p=account`, label: L('الحساب', 'Compte'), short: L('الحساب', 'Compte'), ai: 'wallet' },
    ]
    const waiting = [
      { title: L('تصميم داخلي · فيلا في سوسة', 'Design intérieur · villa à Sousse'), sub: m.partnerStatuses.sent, icon: 'blueprint' as const },
      { title: 'Karim Jaziri', sub: L('قدّاش تكلّف فيلا 200 م²؟', 'Combien pour une villa de 200 m² ?'), icon: 'avatar' as const },
    ]
    return (
      <SpaceFrame locale={locale} t={t} space="company" spaceLabel={t.nav.architectSpace} home={home} userName={L('مكتب الأمل للهندسة', 'Atelier El Amal')} doors={doors} lean>
        <div className="es-home">
          <div className="grid gap-[10px]">
            <HouseHero img={IMG.villa} title={L('دار عائلة الطرابلسي', 'Maison Trabelsi')} sub={L('صفاقس · 180 م² · S+2', 'Sfax · 180 m² · S+2')} />
            <StageBars at={2} label={L('المرحلة 2 من 7', 'Étape 2 sur 7')} name={L('الدراسة', 'Étude')} />
            <NextBand
              id="f-next"
              kicker={L('الخطوة الجاية', 'Prochaine étape')}
              text={L('سلّم التصميم الأوّلي', 'Livrez l’avant-projet')}
              action={
                <a href="#" className="es-btn es-btn-yellow">
                  {L('ارفع', 'Déposer')}
                </a>
              }
            />
          </div>
          <div className="grid gap-[10px]">
            <WithMe name={L('فاطمة', 'Fatma')} role={L('مهندسة اللَّبنة', 'ingénieure AL LABINA')} line={L('تتابع المشروع', 'Suit le projet')} tel="#" wa="#" waLabel={L('واتساب', 'WhatsApp')} callLabel={L('كلّمها', 'Appeler')} />
            <section className="es-feed" id="f-waiting">
              <h2>
                {L('يستنّاوك', 'Vous attendent')} <span className="num">(2)</span>
              </h2>
              <div className="es-rows">
                {waiting.map((x) => (
                  <a key={x.title} href="#" className="es-row">
                    <span className="es-row-ic">
                      <Ai name={x.icon} size={30} />
                    </span>
                    <span className="es-row-txt">
                      <b>{x.title}</b>
                      <small>{x.sub}</small>
                    </span>
                  </a>
                ))}
              </div>
            </section>
            <WhatHappened
              id="f-feed"
              title={L('شنوّة صار', 'Ce qui s’est passé')}
              items={[
                { at: L('اليوم', 'Auj.'), text: L('الحريف بعث البلان', 'Le client a envoyé le plan') },
                { at: '05/12', text: L('قبلت المهمّة', 'Mission acceptée') },
              ]}
            />
          </div>
        </div>
      </SpaceFrame>
    )
  }

  // ── the partner: requests are home ──
  const page = `${base}?p=partner`
  const doors: Door[] = [
    { href: page, exact: true, label: L('الطلبات', 'Demandes'), short: L('الطلبات', 'Demandes'), ai: 'mail', count: { value: 3, hot: true }, hint: v.partner.hints.waiting },
    { href: `${base}?p=items`, label: L('سلعتي وصفحتي', 'Articles et page'), short: L('سلعتي', 'Articles'), ai: 'shop' },
    { href: `${base}?p=account`, label: L('الحساب', 'Compte'), short: L('الحساب', 'Compte'), ai: 'wallet' },
  ]
  const lead = (i: number, over: Partial<PartnerLead>): PartnerLead =>
    ({
      id: `00000000-0000-4000-8000-00000000000${i}`,
      full_name: 'Sami Ben Salah',
      phone: '22123456',
      email: null,
      message: L('سلام، نحبّ سوم 120 م² جليز للصالون والكوجينة، والتوصيل لصفاقس.', 'Bonjour, je voudrais un prix pour 120 m² de carrelage, livré à Sfax.'),
      status: 'new',
      created_at: '2026-12-06T10:00:00Z',
      kind: 'contact',
      amount: null,
      duration_years: null,
      article_id: null,
      reply_price: null,
      reply_delay_days: null,
      reply_note: null,
      replied_at: null,
      model: null,
      article: { name: 'جليز بورسلان 60×60', name_fr: 'Grès cérame 60×60' },
      project: null,
      cover: IMG.a,
      ...over,
    }) as PartnerLead
  const leads = [
    lead(1, {}),
    lead(2, { full_name: 'Leila Trabelsi', article: { name: 'فايونس بيت الحمّام', name_fr: 'Faïence salle de bain' }, cover: IMG.b, created_at: '2026-12-05T09:00:00Z' }),
    lead(3, { full_name: 'Karim Jaziri', article: null, cover: null, message: L('قدّاش تكلّف فيلا 200 م²؟', 'Combien pour une villa de 200 m² ?'), created_at: '2026-12-04T09:00:00Z' }),
    lead(4, { full_name: 'Nour Hamdi', article: { name: 'باب ألومنيوم بالتركيب', name_fr: 'Porte alu posée' }, cover: IMG.d, status: 'seen', created_at: '2026-12-03T09:00:00Z' }),
    lead(5, { full_name: 'Hichem Gharbi', article: { name: 'دهن داخلي', name_fr: 'Peinture intérieure' }, cover: IMG.g, status: 'seen', created_at: '2026-12-02T09:00:00Z' }),
    lead(6, { full_name: 'Amel Ferchichi', article: null, cover: null, status: 'seen', created_at: '2026-12-01T09:00:00Z' }),
  ]
  return (
    <SpaceFrame locale={locale} t={t} space="company" spaceLabel={t.nav.supplierSpace} home={page} userName={L('سيراميك الأمل', 'Céramique El Amal')} doors={doors} lean>
      <DoorHead title={L('الطلبات', 'Demandes')}>
        <SheetOpen target={MORE} className="es-btn es-btn-line es-btn-sm" label={v.frame.more}>
          ⋯
        </SheetOpen>
      </DoorHead>
      {/* the same «الخطوة الجاية» band as every home: the newest waiting request and its one button */}
      {!sp.lead && (
        <NextBand
          id="f-next"
          kicker={L('الخطوة الجاية', 'Prochaine étape')}
          text={L('Sami يستنّى سومك', 'Sami attend votre prix')}
          action={
            <a href={`${page}&lead=${leads[0].id}`} className="es-btn es-btn-yellow">
              {L('جاوب', 'Répondre')}
            </a>
          }
        />
      )}
      {/* home = the ones waiting for an answer; the others are one quiet link away */}
      <div className="mt-[10px]">
        <LeadList leads={leads.filter((l) => l.status === 'new')} locale={locale} t={t} page={page} open={sp.lead} empty={v.requests.empty.new} id="leads" waiting rowsFrom={sp.lead ? 0 : 1} />
      </div>
      <div className="es-quiet">
        <a href={`${page}&tab=all`} className="es-btn es-btn-ghost es-btn-sm">
          {L('الكلّ', 'Toutes')} <span className="num">(21)</span>
        </a>
      </div>
      <Sheet id={MORE} title={v.frame.more} closeLabel={v.frame.close}>
        <div className="es-rows">
          <a href="#" className="es-fold" id="f-fold">
            <span>{L('صفحتك', 'Votre page')}</span>
            <b className="num">70%</b>
            <span className="es-bar" aria-hidden="true">
              <i style={{ width: '70%' }} />
            </span>
          </a>
          {[L('جاوبت', 'Répondues'), L('طلبات الأسعار', 'Demandes de prix'), L('المهمّات', 'Missions'), L('الأخبار', 'Nouvelles'), L('علّم الكلّ مقروء', 'Tout marquer lu')].map((x) => (
            <a key={x} href="#" className="es-row">
              <span className="es-row-txt">
                <b>{x}</b>
              </span>
            </a>
          ))}
        </div>
      </Sheet>
    </SpaceFrame>
  )
}
