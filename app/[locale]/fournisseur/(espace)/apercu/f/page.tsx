import { notFound } from 'next/navigation'
import ClientHome from '@/components/espaces/client/ClientHome'
import DevisView from '@/components/espaces/client/DevisView'
import OfferView from '@/components/espaces/client/OfferView'
import SendView, { type SendViewProps } from '@/components/espaces/client/SendView'
import { houseImage } from '@/components/espaces/homes'
import SpaceFrame, { type Door } from '@/components/espaces/SpaceFrame'
import PartnerHome from '@/components/espaces/partner/PartnerHome'
import type { PartnerLead } from '@/components/espaces/server/leads'
import { getDict, toLocale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import type { NotificationLine } from '@/lib/notifications'

export const metadata = { robots: { index: false, follow: false } }

const IMG = {
  a: '/ds/images/phase-finish-520.webp',
  b: '/ds/images/phase-equip-520.webp',
  d: '/ds/images/proj-shop-480.webp',
  g: '/ds/images/proj-renovation-480.webp',
}

/**
 * Development only (V4 agent 2, owner order F): the three homes as they ship — the REAL views
 * (`components/espaces/partner/PartnerHome`, `components/espaces/client/ClientHome`) with sample data, in a frame with
 * the real doors, so they can be seen and measured before the local database exists:
 * - `?p=partner` (default): a supplier's home = its requests (`&lead=<id>` opens one, `&nouvelles=1` the news);
 * - `?p=architect`: the mission in hand on top;
 * - `?p=client` (`&at=site`): «مشروعي».
 * - `?p=offer` (`&etape=accepter`): the client's quote, the answer in a sheet (`OfferView`);
 * - `?p=devis`: «الديفي والعقد», the same answer sheets (`DevisView`).
 * - `?p=send` (`&k=guided|house|cloture|amenagement|immeuble|kinds`, `&wanted_start=2027-03`): «ابعثلنا» (`SendView`), only
 *   what is missing; `guided` = from «ابدأ مشروعك» (the house, the governorate and the month are known).
 * 404 everywhere but `next dev`. Shots: MOCK-F-*.
 */
export default async function OrderFMock({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ p?: string; at?: string; lead?: string; nouvelles?: string; etape?: string; multi?: string; k?: string; wanted_start?: string }> }) {
  if (process.env.NODE_ENV !== 'development') notFound()
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const v = t.v4espaces
  const h = v.home
  const fr = locale === 'fr'
  const L = (ar: string, frText: string) => (fr ? frText : ar)
  const base = `/${locale}/fournisseur/apercu/f`
  // `&multi=1`: an account with a client file AND a company — the space's pill becomes the switch («فضاءاتك»)
  const spacesOf = (current: 'client' | 'company') =>
    sp.multi
      ? [
          { key: 'client', href: `${base}?p=client&multi=1`, label: t.spaces.client, current: current === 'client', unread: current === 'client' ? 0 : 2 },
          { key: 'company', href: `${base}?p=architect&multi=1`, label: t.spaces.company, current: current === 'company', unread: current === 'company' ? 0 : 1 },
        ]
      : undefined
  const note = (id: number, text: string, at: string, read = true): NotificationLine => ({ id, text, ref: null, href: null, read, seen: read, at })
  const today = new Date().toISOString()

  // the client's quote, shared by `?p=offer` and `?p=devis`
  const sampleOffer = {
    id: '00000000-0000-4000-8000-0000000000f1',
    ref: 'OF-2026-0042',
    status: 'sent' as const,
    amount_ht: 248600,
    valid_until: '2027-01-15',
    duration_days: 240,
    advance_percent: 20,
    message: L('درسنا البلان متاعك، والعرض فيه التشطيب «مريح» اللي اخترتو.', 'Nous avons étudié votre plan ; l’offre inclut la finition « Confort » choisie.'),
    sent_at: '2026-12-07T09:00:00Z',
    responded_at: null,
    response_note: null,
  }
  const sampleSheets = {
    offer: sampleOffer,
    requestId: '00000000-0000-4000-8000-0000000000e1',
    amountTtc: 295834,
    estimateRef: 'DV-2026-0117 · v2',
    estimateTitle: L('فيلا R+1 · صفاقس', 'Villa R+1 · Sfax'),
  }
  const clientDoors = (here: string): Door[] => [
    { href: `${base}?p=client`, exact: true, label: h.doors.project, short: h.short.project, ai: 'house', also: [here] },
    { href: `${base}?p=choices`, label: h.doors.choices, short: h.short.choices, ai: 'sofa' },
    { href: `${base}?p=me`, label: h.doors.me, short: h.short.me, ai: 'avatar' },
  ]

  if (sp.p === 'offer') {
    // the client's quote (OfferView): «نوافق» opens its sheet (`&etape=accepter` opens it on arrival, as the old address)
    const step = sp.etape === 'accepter' || sp.etape === 'remarques' ? sp.etape : null
    return (
      <SpaceFrame locale={locale} t={t} space="client" spaceLabel={t.nav.citizenSpace} home={`${base}?p=client`} userName={L('أمين بن صالح', 'Amine Ben Salah')} doors={clientDoors(`${base}?p=offer`)} spaces={spacesOf('client')} lean>
        <OfferView locale={locale} t={t} {...sampleSheets} answerable step={step} note={null} />
      </SpaceFrame>
    )
  }

  if (sp.p === 'send') {
    // «ابعثلنا» (SendView), order F: one known line + «بدّل», then only what is missing; the rest under «زيد تفاصيل»
    const k = sp.k ?? 'guided'
    const kind: SendViewProps['kind'] = k === 'kinds' ? null : k === 'guided' || k === 'house' ? 'construction' : k === 'cloture' || k === 'amenagement' || k === 'immeuble' ? k : 'construction'
    const guided = k === 'guided'
    const send = `${base}?p=send`
    const view: SendViewProps = {
      locale,
      t,
      page: send,
      base,
      kind,
      title: kind === null ? t.nav.newRequest : guided ? t.journey.sendTitle : kind === 'immeuble' ? `${t.nav.newRequest} · ${t.works.planKinds.immeuble}` : `${t.nav.newRequest} · ${t.works.kinds[kind]}`,
      // from «ابدأ مشروعك» the month comes in the link; elsewhere only when `&wanted_start=` is given
      sp: { wanted_start: sp.wanted_start ?? (guided ? '2027-03' : undefined) },
      recap: guided
        ? {
            house: { type: 'maison', area: 180, floors: 2, method: L('ياجور', 'Brique'), stage: 'gros_oeuvre' },
            estimate: { low: 214000, high: 236500 },
            picks: { lines: [], total: 0, left: 0 },
            change: `${send}&k=house`,
            journey: { project: '#', data: '#', estimate: '#', choices: null },
          }
        : null,
      draft: false,
      hidden: guided ? [['from_estimate', '1'], ['type', 'maison'], ['area', '180'], ['floors', '2'], ['stage', 'gros_oeuvre']] : [],
      attached: {},
      values: {
        gov: guided || k === 'cloture' || k === 'amenagement' ? '61' : '',
        city: '',
        budget: '',
        note: '',
        type: 'maison',
        area: '',
        ml: k === 'cloture' ? '40' : '',
        space: 'cafe',
        surface: k === 'amenagement' ? '90' : '',
        floors: '',
        plan: '',
        architect: '',
      },
      sizeKnown: k === 'cloture' || k === 'amenagement',
      governorates: [
        { code: '11', label: L('تونس', 'Tunis') },
        { code: '21', label: L('نابل', 'Nabeul') },
        { code: '51', label: L('سوسة', 'Sousse') },
        { code: '52', label: L('المنستير', 'Monastir') },
        { code: '61', label: L('صفاقس', 'Sfax') },
        { code: '82', label: L('مدنين', 'Médenine') },
      ],
      architects: [
        { supplier_id: '00000000-0000-4000-8000-0000000000a1', company_name: L('مكتب ليلى للهندسة', 'Atelier Leila Architecture') },
        { supplier_id: '00000000-0000-4000-8000-0000000000a2', company_name: L('بيت ودار', 'Bayt & Dar') },
      ],
      contact: { name: L('أمين بن صالح', 'Amine Ben Salah'), phone: '29000001' },
    }
    return (
      <SpaceFrame locale={locale} t={t} space="client" spaceLabel={t.nav.citizenSpace} home={`${base}?p=client`} userName={L('أمين بن صالح', 'Amine Ben Salah')} doors={clientDoors(send)} spaces={spacesOf('client')} lean>
        <SendView {...view} />
      </SpaceFrame>
    )
  }

  if (sp.p === 'devis') {
    // «الديفي والعقد» (DevisView): the same answer sheets; the big parts as bars
    return (
      <SpaceFrame locale={locale} t={t} space="client" spaceLabel={t.nav.citizenSpace} home={`${base}?p=client`} userName={L('أمين بن صالح', 'Amine Ben Salah')} doors={clientDoors(`${base}?p=devis`)} spaces={spacesOf('client')} lean>
        <DevisView
          locale={locale}
          t={t}
          quote={{
            sheets: sampleSheets,
            status: 'sent',
            ht: 248600,
            tax: 47234,
            ttc: 295834,
            months: 8,
            answerable: true,
            page: `${base}?p=offer`,
            sections: [
              { part: 'gros_oeuvre', share: 46, amount: 136083.64 },
              { part: 'second_oeuvre', share: 24, amount: 71000.16 },
              { part: 'finitions', share: 22, amount: 65083.48 },
              { part: 'exterieurs', share: 8, amount: 23666.72 },
            ],
          }}
          empty={null}
          contract={null}
          more={[
            { id: 'more-requests', href: '#', label: t.clientSpace.myRequests },
            { id: 'client-new-request', href: '#', label: t.clientSpace.newRequest },
          ]}
          requests={null}
        />
      </SpaceFrame>
    )
  }

  if (sp.p === 'client') {
    const site = sp.at === 'site'
    const home = `${base}?p=client${site ? '&at=site' : ''}`
    const doors: Door[] = [
      { href: home, exact: true, label: h.doors.project, short: h.short.project, ai: 'house' },
      { href: `${base}?p=choices`, label: h.doors.choices, short: h.short.choices, ai: 'sofa' },
      { href: `${base}?p=me`, label: h.doors.me, short: h.short.me, ai: 'avatar' },
    ]
    const d = t.clientSpace
    return (
      <SpaceFrame locale={locale} t={t} space="client" spaceLabel={t.nav.citizenSpace} home={home} userName={L('أمين بن صالح', 'Amine Ben Salah')} doors={doors} spaces={spacesOf('client')} lean>
        <ClientHome
          locale={locale}
          t={t}
          page={home}
          house={{ img: houseImage('villa'), title: fill(h.client.houseIn, { city: L('صفاقس', 'Sfax') }), sub: `${fill(h.client.area, { n: 180 })} · ${fill(h.architect.floors, { n: 3 })}` }}
          bar={site ? 6 : 4}
          band={
            site
              ? { text: fill(h.client.photos, { n: 4 }), action: { label: h.client.lookThem, href: '#', gold: true, id: 'home-site' } }
              : { text: h.client.offre, action: { label: h.client.look, href: '#', gold: true, id: 'home-offer' } }
          }
          withMe={{ name: L('فاطمة', 'Fatma'), phone: '22123456' }}
          news={
            site
              ? [note(3, L('4 صور جداد من الحضيرة', '4 nouvelles photos du chantier'), today, false), note(2, L('مضيت العقد', 'Contrat signé'), '2026-12-01T09:00:00Z'), note(1, L('وافقت على الديفي', 'Devis accepté'), '2026-11-28T09:00:00Z')]
              : [note(3, L('الديفي متاعك وصل', 'Votre devis est arrivé'), today, false), note(2, L('بدات الدراسة', 'Étude commencée'), '2026-12-01T09:00:00Z'), note(1, L('مطلبك وصلنا', 'Demande bien reçue'), '2026-11-28T09:00:00Z')]
          }
          newsOpen={!!sp.nouvelles}
          addEmail={null}
          more={[
            { id: 'more-devis', href: '#', label: d.doors.devis },
            { id: 'more-photos', href: '#', label: d.doors.photos, count: site ? 24 : undefined },
            { id: 'more-requests', href: '#', label: d.myRequests },
            { id: 'more-voice', href: '#', label: d.doors.voice },
            { id: 'more-news', href: `${home}&nouvelles=1`, label: h.news, count: 1 },
          ]}
        />
      </SpaceFrame>
    )
  }

  const architect = sp.p === 'architect'
  const page = `${base}?p=${architect ? 'architect' : 'partner'}`
  const doors: Door[] = [
    {
      href: page,
      exact: true,
      label: architect ? h.doors.projects : h.doors.requests,
      short: architect ? h.short.projects : h.short.requests,
      ai: architect ? 'blueprint' : 'mail',
      count: { value: architect ? 2 : 3, hot: true },
      hint: v.partner.hints.waiting,
    },
    architect
      ? { href: `${base}?p=designs`, label: h.doors.designsPage, short: h.short.designs, ai: 'compass' }
      : { href: `${base}?p=items`, label: h.doors.itemsPage, short: h.short.items, ai: 'shop' },
    { href: `${base}?p=account`, label: h.doors.account, short: h.short.account, ai: 'wallet' },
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
  const leads = architect
    ? [lead(3, { full_name: 'Karim Jaziri', article: null, cover: null, kind: 'consultation', message: L('قدّاش تكلّف فيلا 200 م²؟', 'Combien pour une villa de 200 m² ?'), created_at: '2026-12-04T09:00:00Z' })]
    : [
        lead(1, {}),
        lead(2, { full_name: 'Leila Trabelsi', article: { name: 'فايونس بيت الحمّام', name_fr: 'Faïence salle de bain', quantity_mode: null }, cover: IMG.b, created_at: '2026-12-05T09:00:00Z' }),
        lead(3, { full_name: 'Karim Jaziri', article: null, cover: null, message: L('قدّاش تكلّف فيلا 200 م²؟', 'Combien pour une villa de 200 m² ?'), created_at: '2026-12-04T09:00:00Z' }),
        lead(4, { full_name: 'Nour Hamdi', article: { name: 'باب ألومنيوم بالتركيب', name_fr: 'Porte alu posée', quantity_mode: null }, cover: IMG.d, status: 'seen', created_at: '2026-12-03T09:00:00Z' }),
        lead(5, { full_name: 'Hichem Gharbi', article: { name: 'دهن داخلي', name_fr: 'Peinture intérieure', quantity_mode: null }, cover: IMG.g, status: 'seen', created_at: '2026-12-02T09:00:00Z' }),
      ]
  const news = architect
    ? [note(2, L('الحريف بعث البلان', 'Le client a envoyé le plan'), today, false), note(1, L('قبلت المهمّة', 'Mission acceptée'), '2026-12-05T09:00:00Z')]
    : [note(2, L('طلب جديد من Sami', 'Nouvelle demande de Sami'), today, false), note(1, L('صفحتك تقبلت', 'Votre page est validée'), '2026-12-01T09:00:00Z')]
  const m = t.missions

  return (
    <SpaceFrame locale={locale} t={t} space="company" spaceLabel={architect ? t.nav.architectSpace : t.nav.supplierSpace} home={page} userName={architect ? L('مكتب الأمل للهندسة', 'Atelier El Amal') : L('سيراميك الأمل', 'Céramique El Amal')} doors={doors} spaces={spacesOf('company')} lean>
      <PartnerHome
        locale={locale}
        t={t}
        title={architect ? h.doors.projects : h.doors.requests}
        page={page}
        hero={architect ? { img: houseImage('villa'), title: L('فيلا عائلية', 'Villa familiale'), sub: L('فيلا · صفاقس · 180 م² · طوابق: 3', 'Villa · Sfax · 180 m² · niveaux : 3'), bar: 2, stageName: h.stages[1] } : null}
        withMe={architect ? { name: L('فاطمة', 'Fatma'), phone: '22123456' } : null}
        band={
          architect
            ? { text: fill(h.architect.accepted, { kind: m.kinds.avant_projet }), action: { label: h.architect.upload, href: '#', gold: true, id: 'home-mission' } }
            : { text: fill(h.partner.waitsPrice, { name: 'Sami' }), action: { label: h.partner.reply, href: `${page}&lead=${leads[0].id}`, gold: true, id: 'home-reply' } }
        }
        bandLead={architect ? null : leads[0].id}
        leads={leads}
        open={sp.lead}
        missions={architect ? [{ href: '#', title: L('تصميم داخلي · فيلا في سوسة', 'Design intérieur · villa à Sousse'), sub: m.kinds.design_interieur }] : []}
        all={{ href: '#', count: architect ? 6 : 21 }}
        more={[
          { id: 'more-replied', href: '#', label: h.partner.answered, count: 9 },
          { id: 'more-closed', href: '#', label: h.partner.closed, count: 7 },
          ...(architect ? [{ id: 'more-missions', href: '#', label: v.requests.missions, count: 1 }] : [{ id: 'more-rfq', href: '#', label: v.requests.rfq, count: 2 }, { id: 'more-orders', href: '#', label: v.requests.orders }]),
          { id: 'more-public', href: '#', label: h.partner.publicPage },
          { id: 'more-news', href: `${page}&nouvelles=1`, label: h.news, count: 1 },
        ]}
        fold={{ percent: 70, href: '#' }}
        news={news}
        newsOpen={!!sp.nouvelles}
      />
    </SpaceFrame>
  )
}
