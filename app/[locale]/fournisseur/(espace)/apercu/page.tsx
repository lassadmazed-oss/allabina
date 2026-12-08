import { notFound } from 'next/navigation'
import { PriceTag } from '@/components/price'
import SpaceFrame, { type Door } from '@/components/espaces/SpaceFrame'
import { Ai } from '@/components/espaces/Ai'
import { SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead, Empty, Money, PhotoCard, Pill, Row, Steps, TabLinks } from '@/components/espaces/kit'
import LeadList from '@/components/espaces/partner/LeadList'
import PageTabs from '@/components/espaces/partner/PageTabs'
import RequestsTabs from '@/components/espaces/partner/RequestsTabs'
import type { PartnerLead } from '@/components/espaces/server/leads'
import { formatDate } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import type { Unit } from '@/lib/queries'

export const metadata = { robots: { index: false, follow: false } }

const IMG = {
  a: '/ds/images/phase-finish-520.webp',
  b: '/ds/images/phase-equip-520.webp',
  c: '/ds/images/phase-structure-520.webp',
  d: '/ds/images/proj-shop-480.webp',
  e: '/ds/images/proj-villa-480.webp',
  f: '/ds/images/proj-house-480.webp',
  g: '/ds/images/proj-renovation-480.webp',
  h: '/ds/images/proj-cafe-480.webp',
  i: '/ds/images/proj-extension-480.webp',
}
const PAGES = ['today', 'requests', 'catalogue', 'item', 'prices', 'page', 'company'] as const
type MockPage = (typeof PAGES)[number]

/**
 * Development only (V4, agent 2): the partner space's first screens with sample data, laid out exactly like the real
 * pages (same frame, same kit, same partner components), to check them against the owner's compact bar
 * (07/12 night) before the local database exists. `?p=today|requests|catalogue|item|prices|page`. 404 everywhere
 * but `next dev`; the shots are named MOCK-*. Remove once every page is seen with the test accounts.
 */
export default async function PartnerMock({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ p?: string; lead?: string }> }) {
  if (process.env.NODE_ENV !== 'development') notFound()
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const v = t.v4espaces
  const d = v.partner
  const k = v.catalogue
  const r = v.requests
  const fr = locale === 'fr'
  const page: MockPage = (PAGES as readonly string[]).includes(sp.p ?? '') ? (sp.p as MockPage) : 'today'
  const base = `/${locale}/fournisseur/apercu`
  const at = (p: MockPage) => `${base}?p=${p}`

  const doors: Door[] = [
    // as the real layout: a number only where something waits (3 requests); 24 days left is not yet «renew soon»
    { href: at('today'), exact: true, label: d.doors.today, short: d.short.today, ai: 'flag' },
    { href: at('requests'), label: d.doors.requests, short: d.short.requests, ai: 'mail', count: { value: 3, hot: true }, hint: d.hints.waiting },
    { href: at('catalogue'), label: d.doors.catalogue, short: d.short.catalogue, ai: 'pricetag' },
    { href: at('page'), label: d.doors.page, short: d.short.page, ai: 'shop' },
    { href: `${base}?p=pack`, label: d.doors.pack, short: d.short.pack, ai: 'medal' },
  ]
  // the frame marks the open door by address; the mock's doors differ only by `?p=`
  const current = page === 'item' ? 'catalogue' : page === 'prices' ? 'catalogue' : page === 'company' ? 'page' : page

  const lead = (i: number, over: Partial<PartnerLead>): PartnerLead =>
    ({
      id: `00000000-0000-4000-8000-00000000000${i}`,
      full_name: 'Sami Ben Salah',
      phone: '22123456',
      email: null,
      message: fr ? 'Bonjour, je voudrais un prix pour 120 m² de carrelage, livré à Sfax.' : 'سلام، نحبّ سوم 120 م² جليز للصالون والكوجينة، والتوصيل لصفاقس.',
      status: 'new',
      created_at: '2026-12-06T10:00:00Z',
      kind: 'contact',
      amount: null,
      duration_years: null,
      article_id: null,
      reply_price: null,
      quantity: null,
      reply_days: null,
      reply_note: null,
      replied_at: null,
      model: null,
      article: { name: 'جليز بورسلان 60×60', name_fr: 'Grès cérame 60×60', quantity_mode: null },
      project: null,
      cover: IMG.a,
      ...over,
    }) as PartnerLead
  const leads = [
    lead(1, {}),
    lead(2, { full_name: 'Leila Trabelsi', article: { name: 'فايونس بيت الحمّام', name_fr: 'Faïence salle de bain', quantity_mode: null }, cover: IMG.b, created_at: '2026-12-05T09:00:00Z' }),
    lead(3, { full_name: 'Karim Jaziri', article: null, cover: null, message: fr ? 'Combien pour une villa de 200 m² ?' : 'قدّاش تكلّف فيلا 200 م²؟', status: 'seen', created_at: '2026-12-04T09:00:00Z' }),
    lead(4, { full_name: 'Nour Hamdi', article: { name: 'باب ألومنيوم بالتركيب', name_fr: 'Porte alu posée', quantity_mode: null }, cover: IMG.d, status: 'seen', created_at: '2026-12-03T09:00:00Z' }),
    lead(5, { full_name: 'Hichem Gharbi', article: { name: 'دهن داخلي', name_fr: 'Peinture intérieure', quantity_mode: null }, cover: IMG.g, status: 'seen', created_at: '2026-12-02T09:00:00Z' }),
    lead(6, { full_name: 'Amel Ferchichi', article: null, cover: null, status: 'seen', created_at: '2026-12-01T09:00:00Z' }),
  ]
  const items = [
    { name: fr ? 'Grès cérame 60×60' : 'جليز بورسلان 60×60', kind: fr ? 'Carrelage · m²' : 'جليز · م²', price: 38.5, img: IMG.a, status: 'published' },
    { name: fr ? 'Faïence salle de bain' : 'فايونس بيت الحمّام', kind: fr ? 'Faïence · m²' : 'فايونس · م²', price: 29, img: IMG.b, status: 'published' },
    { name: fr ? 'Porte alu posée' : 'باب ألومنيوم بالتركيب', kind: fr ? 'Menuiserie · unité' : 'نجارة · وحدة', price: 1450, img: IMG.d, status: 'pending' },
    { name: fr ? 'Peinture intérieure' : 'دهن داخلي', kind: fr ? 'Peinture · m²' : 'دهن · م²', price: 12.8, img: IMG.g, status: 'published' },
    { name: fr ? 'Plinthe assortie' : 'بلانت متناسق', kind: fr ? 'Carrelage · ml' : 'جليز · م.ط', price: 9.5, img: IMG.f, status: 'refused' },
    { name: fr ? 'Mosaïque cuisine' : 'موزاييك كوجينة', kind: fr ? 'Faïence · m²' : 'فايونس · م²', price: 54, img: IMG.h, status: 'published' },
    { name: fr ? 'Seuil marbre' : 'عتبة رخام', kind: fr ? 'Marbre · ml' : 'رخام · م.ط', price: 65, img: IMG.e, status: 'published' },
    { name: fr ? 'Colle carrelage' : 'لصقة جليز', kind: fr ? 'Colle · sac' : 'لصقة · كيس', price: 18.2, img: IMG.c, status: 'published' },
  ]
  const TONE = { pending: 'hot', published: 'ok', refused: 'bad', archived: undefined } as const
  const units = [{ code: 'M2', name_ar: 'م²', name_fr: 'm²', symbol: 'm²', dimension: 'area', is_active: true }] as Unit[]

  const body = (() => {
    switch (page) {
      case 'today': {
        const steps = (['details', 'place', 'work'] as const).map((key, i) => ({ key, title: v.steps[key].title, text: i === 1 ? v.checks.hours : v.steps[key].text, done: i === 0 }))
        return (
          <>
            <DoorHead title={v.today.hello.replace('{name}', fr ? 'Céramique El Amal' : 'سيراميك الأمل')} lead={v.today.leadLive}>
              <a href="#" className="es-btn es-btn-line es-btn-sm">
                {v.today.viewPage}
              </a>
            </DoorHead>
            <section className="mb-3">
              <div className="es-sec-h">
                <h2>{v.steps.title}</h2>
                <span className="es-words num">70%</span>
              </div>
              <Steps compact steps={steps} doneLabel={v.steps.done} render={(step, index, b, cls) => <SheetOpen target="x" className={cls}>{b}</SheetOpen>} />
              <SheetOpen target="x" className="es-steps-next">
                {v.today.next} <b>{steps[1].text}</b>
              </SheetOpen>
            </section>
            <section>
              <div className="es-sec-h">
                <h2>{v.today.newest}</h2>
                <a href={at('requests')} className="es-btn es-btn-ghost es-btn-sm">
                  {v.today.allRequests}
                </a>
              </div>
              <div className="es-rows">
                {leads.slice(0, 4).map((l) => (
                  <Row key={l.id} href="#" img={l.cover} icon="avatar" title={l.full_name} sub={(fr ? l.article?.name_fr : l.article?.name) ?? l.message ?? ''} end={<>{l.status === 'new' && <Pill tone="hot">{t.partners.newLead}</Pill>}<small className="es-words">{formatDate(l.created_at)}</small></>} />
                ))}
              </div>
            </section>
            <section className="mt-3">
              <div className="es-sec-h">
                <h2>{t.space.notifications}</h2>
              </div>
              <ul className="es-rows">
                {/* two different news: the same news twice is grouped (components/espaces/notices.ts) */}
                {[
                  { text: fr ? 'Votre article « Grès cérame 60×60 » est publié.' : 'منتوجك «جليز بورسلان 60×60» تنشر.', at: '06/12/2026', unread: true },
                  { text: fr ? 'Votre pack Pro est actif jusqu’au 31/12/2026.' : 'باقتك «برو» خدّامة حتّى 31/12/2026.', at: '01/12/2026', unread: false },
                ].map((n) => (
                  <li key={n.text} className={`es-row${n.unread ? ' is-unread' : ''}`} style={{ gridTemplateColumns: '1fr auto' }}>
                    <span className="min-w-0 text-sm leading-6">{n.text}</span>
                    <small className="es-words">{n.at}</small>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )
      }
      case 'requests':
        return (
          <>
            <DoorHead title={r.title} lead={r.lead}>
              {!sp.lead && (
                <a href={`${at('requests')}&lead=${leads[0].id}`} className="es-btn es-btn-yellow es-btn-sm">
                  {r.replyNewest}
                </a>
              )}
            </DoorHead>
            <RequestsTabs locale={locale} t={t} kind="supplier" on="new" counts={{ new: 3, replied: 5, closed: 12, rfq: 1, missions: 0 }} />
            <LeadList leads={leads} locale={locale} t={t} page={at('requests')} open={sp.lead} empty={r.empty.new} id="leads" />
            <details className="es-more mt-3">
              <summary className="es-btn es-btn-line es-btn-sm">{v.frame.more}</summary>
              <button type="button" className="es-btn es-btn-line es-btn-sm mt-2">
                {r.seenAll}
              </button>
            </details>
          </>
        )
      case 'catalogue':
        return (
          <>
            <DoorHead title={k.title} lead={k.quota.replace('{n}', '8').replace('{max}', '25')}>
              <button type="button" className="es-btn es-btn-yellow es-btn-sm">
                {k.add}
              </button>
            </DoorHead>
            <TabLinks
              label={k.title}
              tabs={[
                { href: at('catalogue'), label: k.states.all, on: true },
                { href: '#p', label: k.states.pending, count: 1, on: false },
                { href: '#ok', label: k.states.published, count: 6, on: false },
                { href: '#no', label: k.states.refused, count: 1, hot: true, on: false },
                { href: '#ar', label: k.states.archived, on: false },
                { href: at('prices'), label: k.refPrices, on: false },
              ]}
            />
            <div className="es-grid">
              {items.map((a) => (
                <PhotoCard key={a.name} href={at('item')} src={a.img} title={a.name} sub={a.kind} badge={<Pill tone={TONE[a.status as keyof typeof TONE]}>{t.choices.statuses[a.status as keyof typeof t.choices.statuses]}</Pill>}>
                  <Money amount={a.price} locale={locale} />
                </PhotoCard>
              ))}
            </div>
          </>
        )
      case 'item':
        return (
          <>
            <DoorHead title={items[0].name} lead={`ART-0042 · ${items[0].kind}`}>
              <Pill tone="ok">{t.choices.statuses.published}</Pill>
            </DoorHead>
            <div className="es-split">
              <section>
                <div className="es-sec-h">
                  <h2>
                    {t.choices.photos} <span className="es-words">{k.photosOf.replace('{n}', '3').replace('{max}', '4')}</span>
                  </h2>
                  <button type="button" className="es-btn es-btn-yellow es-btn-sm">
                    {k.addPhoto}
                  </button>
                </div>
                <ul className="es-grid">
                  {[IMG.a, IMG.h, IMG.b].map((src) => (
                    <li key={src} className="es-photo is-bare">
                      <span className="es-photo-img">
                        {/* eslint-disable-next-line @next/next/no-img-element -- sample */}
                        <img src={src} alt="" />
                      </span>
                      <span className="es-photo-x">
                        <button type="button">{t.partners.remove}</button>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="es-card">
                <h2 className="sr-only">{t.choices.editTitle}</h2>
                <form className="es-form">
                  <label className="es-field">
                    <span>{t.choices.name}</span>
                    <input className="es-input" defaultValue={items[0].name} />
                  </label>
                  <label className="es-field">
                    <span>{k.kind}</span>
                    <select className="es-input">
                      <option>{items[0].kind}</option>
                    </select>
                  </label>
                  <label className="es-field">
                    <span>{t.choices.price}</span>
                    <input className="es-input" dir="ltr" defaultValue="38,500" />
                  </label>
                  <details className="es-more">
                    <summary className="es-btn es-btn-line es-btn-sm">{k.moreDetails}</summary>
                  </details>
                  <button type="button" className="es-btn es-btn-yellow es-btn-block">
                    {t.common.save}
                  </button>
                </form>
                <div className="es-foot-acts">
                  <a href="#" className="es-btn es-btn-line es-btn-sm">
                    {k.seeLive}
                  </a>
                  <button type="button" className="es-btn es-btn-ghost es-btn-sm">
                    {k.archive}
                  </button>
                </div>
              </section>
            </div>
          </>
        )
      case 'prices':
        return (
          <>
            <DoorHead title={k.refPrices} lead={t.v4espaces.catalogue.refLead}>
              <button type="button" className="es-btn es-btn-yellow es-btn-sm">
                {t.common.add}
              </button>
            </DoorHead>
            <TabLinks
              label={k.title}
              tabs={[
                { href: at('catalogue'), label: k.title, on: false },
                { href: at('prices'), label: k.refPrices, on: true },
              ]}
            />
            <div className="es-grid">
              {items.slice(0, 6).map((a, i) => (
                <PhotoCard key={a.name} href="#" src={a.img} title={a.name} sub={`MAT-00${i + 1}`} badge={i === 2 ? <Pill tone="hot">{(t.prices.status as Record<string, string>).pending}</Pill> : <Pill tone="ok">{(t.prices.status as Record<string, string>).validated}</Pill>}>
                  <PriceTag amount={a.price} unit="M2" tax="HT" locale={locale} units={units} strong />
                </PhotoCard>
              ))}
            </div>
          </>
        )
      case 'page':
        return (
          <>
            <DoorHead title={v.page.title} lead={v.page.leadLive}>
              <Pill tone="ok">{t.safhati.state.live}</Pill>
              <a href="#" className="es-btn es-btn-line es-btn-sm">
                {t.partners.viewPage}
              </a>
            </DoorHead>
            <PageTabs locale={locale} t={t} kind="supplier" on="page" />
            <section className="es-prow">
              <span className="es-pcard-logo">
                <Ai name="shop" size={34} />
              </span>
              <span className="es-row-txt">
                <b>{fr ? 'Céramique El Amal' : 'سيراميك الأمل'}</b>
                <small>{fr ? 'Fournisseur · Carrelage · Sfax' : 'مزوّد · جليز · صفاقس'}</small>
                <small>{fr ? 'Carrelage et faïence, livrés partout en Tunisie.' : 'جليز وفايونس، بالتوصيل لكامل تونس.'}</small>
              </span>
              <button type="button" className="es-btn es-btn-ink es-btn-sm">
                {v.page.editCard}
              </button>
            </section>
            <section>
              <div className="es-sec-h">
                <h2>
                  {v.page.photos} <span className="es-words num">6 / 10</span>
                </h2>
                <button type="button" className="es-btn es-btn-yellow es-btn-sm">
                  {v.page.addPhotos}
                </button>
              </div>
              <ul className="es-grid">
                {[IMG.e, IMG.f, IMG.a, IMG.g, IMG.h, IMG.i].map((src, index) => (
                  <li key={src} className="es-photo is-bare">
                    <span className="es-photo-img">
                      {/* eslint-disable-next-line @next/next/no-img-element -- sample */}
                      <img src={src} alt="" />
                      {index === 0 && <Pill tone="ink">{t.safhati.photos.cover}</Pill>}
                    </span>
                    <span className="es-photo-x">
                      <button type="button">{t.partners.remove}</button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <div className="es-rows mt-3">
              <Row href="#" icon="bulb" title={v.page.about} sub="8:00–18:00" />
              <Row href="#" icon="pricetag" title={v.page.toCatalogue} sub={v.page.items.replace('{n}', '6')} />
              <Row href="#" icon="medal" title="Pack Pro" sub={`${t.safhati.packs.until} 31/12/2026`} />
            </div>
          </>
        )
      case 'company':
        return (
          <>
            <DoorHead title={v.company.title} lead={v.company.lead}>
              <Pill tone="ok">{t.suppliers.verified}</Pill>
            </DoorHead>
            <PageTabs locale={locale} t={t} kind="supplier" on="company" />
            <div className="es-split">
            <section className="es-card">
              <form className="es-form">
                <div className="es-form-row">
                  <label className="es-field">
                    <span>{t.suppliers.contact}</span>
                    <input className="es-input" defaultValue="Mohamed Ben Ali" />
                  </label>
                  <label className="es-field">
                    <span>{v.company.whatsapp}</span>
                    <input className="es-input" dir="ltr" defaultValue="22 123 456" />
                  </label>
                </div>
                <label className="es-field">
                  <span>{t.suppliers.email}</span>
                  <input className="es-input" dir="ltr" defaultValue="contact@ceramique-elamal.tn" />
                </label>
                <label className="es-field">
                  <span>{t.suppliers.taxId}</span>
                  <input className="es-input" dir="ltr" defaultValue="1234567/A/M/000" />
                </label>
                <label className="es-field">
                  <span>{t.suppliers.paymentTerms}</span>
                  <input className="es-input" defaultValue={fr ? '50 % à la commande, le reste à la livraison' : '50% مع الطلبية والباقي عند التسليم'} />
                </label>
                <p className="es-words">{v.company.recheck}</p>
                <button type="button" className="es-btn es-btn-yellow es-btn-block">
                  {t.common.save}
                </button>
              </form>
            </section>
            <div className="es-rows content-start">
              <Row href="#" icon="pin" title={v.company.scope} sub={v.company.scopeLine.replace('{c}', '3').replace('{z}', '5')} />
            </div>
            </div>
          </>
        )
    }
  })()

  return (
    <SpaceFrame locale={locale} t={t} space="company" spaceLabel={t.nav.supplierSpace} home={at('today')} userName={fr ? 'Céramique El Amal' : 'سيراميك الأمل'} doors={doors.map((x) => ({ ...x, exact: true, also: x.href === at(current) ? [`/${locale}/fournisseur/apercu`] : undefined }))}>
      {body ?? <Empty icon="medal" title="—" />}
    </SpaceFrame>
  )
}
