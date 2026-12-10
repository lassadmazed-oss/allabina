import OfferDuration from '@/components/OfferDuration'
import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import { ClientOfferPill } from '@/components/status'
import { Flash } from '@/components/ui'
import ProjectPicker from '@/components/client/ProjectPicker'
import FinishesButton from '@/components/espaces/client/FinishesButton'
import { Ai, type AiName } from '@/components/espaces/Ai'
import { JourneyLine, journeyStates, journeyTone, journeyWords, statusWord } from '@/components/espaces/client/ProjectsHome'
import { getProjectCards } from '@/components/espaces/client/projects'
import { wantedStartLabel } from '@/components/admin/requests/wanted'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { uploadMyDocumentAction } from '@/lib/actions/citizen-portal'
import { myRequestChoices } from '@/lib/board-queries'
import { getFinishRequests } from '@/lib/client-space'
import { finishesOpen } from '@/lib/finishes'
import { requireCitizen } from '@/lib/auth'
import { APPLICATION_DOCUMENT_KINDS, FAMILY_FINANCE_FILE, citizenCanUpload, citizenVisibleHistory, type HistoryRow } from '@/lib/citizens'
import { liveProjectId, REQUEST_PROJECT } from '@/lib/client-bin'
import { getOffersForClient } from '@/lib/client-offer-queries'
import { clientSiteSummary } from '@/lib/client-site'
import { OFFER_HISTORY_KINDS } from '@/lib/client-offers'
import { getConstructionMethods } from '@/lib/construction-queries'
import LargeFileInput from '@/components/LargeFileInput'
import { acceptOf, fileTypeLabel, sizeLabel } from '@/lib/files'
import { countForm, formatDate, formatMoney, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { pickProjectAction, requestArchitectMeetingAction } from '@/lib/actions/board'
import { partnerSlug } from '@/lib/partners'
import { isUuid, todayIso } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { workLabel } from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).requests.one }
}

type Doc = { id: string; kind: string; title: string; mime: string; size_bytes: number; created_at: string }



/**
 * «Suivi du dossier» (§2.1 · §9): أين وصل مطلبي، ماذا يُنتظر منّي، وثائقي.
 *
 * Compact (owner, 08/12/2026: «show more on the screen without scrolling»): the title row says what and where, with
 * the state; then one box with the six steps, what happens now and what the team wrote, and the one thing to do
 * (the complement, the missing papers); the offer and the site on one row each; the papers, the details and the
 * history fold behind a one-line summary. On a computer the folds sit beside the rest.
 *
 * المطلب يُقرأ بمعرّفه **وبمعرّف ملفّ صاحب الجلسة معاً**: مطلب مواطن آخر
 * «غير موجود». والتاريخ يمرّ بـcitizenVisibleHistory — الملاحظات الداخلية
 * وسجلّ الاتّصالات لا تصل هذه الصفحة.
 */
export default async function MyRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const x = t.v4espaces.cx
  const session = await requireCitizen(locale)
  if (!isUuid(id)) notFound()

  const { data: request } = await sb()
    .from('housing_requests')
    .select(`id, ref, housing_type, work_kind, linear_meters, space_kind, governorate_code, desired_area_m2, finishing_level_code, description, status, decision_note, decided_at, simulation_id, created_at, details_requested_at, details_note, details_submitted_at, budget_amount, city, floors, has_plan, has_architect, architect_id, project_id, ${REQUEST_PROJECT}`)
    .eq('id', id)
    .eq('citizen_id', session.citizenId)
    // the bin (manager 10/12/2026): a binned request is «not found», a binned project counts as none (lib/client-bin.ts)
    .is('deleted_at', null)
    .maybeSingle()
  if (!request) notFound()
  const projectId = liveProjectId(request)

  // المطلب مطلبُه (فُحص أعلاه): الباقي، وعروض الأشغال معاه، في رحلة وحدة (السرعة، 25/11/2026)
  const [{ data: historyData }, { data: documentData }, governorates, { data: simulation }, methods, { data: architect }, { data: sentBoard }, offers, siteSummary, { count: askedCount }, choicesBy, finishReqs, cards] = await Promise.all([
    sb().from('application_history').select('id, kind, from_status, to_status, note, created_at').eq('request_id', id).order('created_at', { ascending: false }),
    sb().from('application_documents').select('id, kind, title, mime, size_bytes, created_at').eq('request_id', id).order('created_at', { ascending: false }),
    getGovernorates(),
    request.simulation_id
      ? sb().from('housing_simulations').select('result, completion_stage, construction_method').eq('id', request.simulation_id).eq('citizen_id', session.citizenId).maybeSingle()
      : Promise.resolve({ data: null }),
    // «وصلنا مطلبك» (23/11/2026): ملخّصه الكامل — الطريقة، المعماري اللي اختارو، واختياراته إن بعث من «مشروعي»
    getConstructionMethods(false),
    request.architect_id ? sb().from('suppliers').select('ref, company_name').eq('id', request.architect_id).maybeSingle() : Promise.resolve({ data: null }),
    // the newest set he sent (he may send them again after «بدّل اختياراتك», 09/12/2026; the older ones are history)
    sb().from('client_projects').select('sent_snapshot').eq('request_id', id).eq('citizen_id', session.citizenId).eq('status', 'sent').order('sent_at', { ascending: false }).limit(1).maybeSingle(),
    // عرض الأشغال (21/11/2026): المطلب مطلبُه، فعروضه عروضُه — الأحدث أوّلاً
    getOffersForClient(id),
    // «حضيرتك» (29/11/2026): المطلب مربوط بمشروع → كم تقرير صادقت عليه الإدارة
    projectId ? clientSiteSummary(projectId) : Promise.resolve(null),
    // «وثائقي» (08/12/2026): the papers the team still waits for on this request
    sb().from('document_asks').select('id', { count: 'exact', head: true }).eq('request_id', id).in('status', ['open', 'refused']),
    // finishes per project (owner 08/12/2026): this request's finishes, and his other projects for «لأيّا مشروع؟»
    myRequestChoices(session.citizenId),
    getFinishRequests(session.citizenId),
    // the same story as «مشروعي» (journey.ts): its steps, its word, who holds the move, the next step, the contract
    getProjectCards(session.citizenId),
  ])
  const history = citizenVisibleHistory((historyData ?? []) as HistoryRow[])
  const documents = (documentData ?? []) as Doc[]
  const status = request.status as string
  const statusLabels = t.requests.status as Record<string, string>
  const card = cards.find((c) => c.id === id) ?? null
  const journey = card?.journey ?? null
  const words = journey ? journeyWords(journey, card?.missing ?? 0, t) : null
  const tone = journey ? journeyTone(journey) : 'is-sent'
  const result = (simulation?.result ?? null) as { low?: number; high?: number } | null
  // ما حسبه في التقدير: المرحلة اللي طلبها والطريقة (محاكاة قديمة بلا مرحلة لا تعرض شيئاً)
  const stageName = simulation?.completion_stage ? ((t.sim.stages as Record<string, { name: string }>)[simulation.completion_stage as string]?.name ?? '') : ''
  const method = simulation?.completion_stage ? (methods.find((m) => m.code === simulation.construction_method) ?? null) : null
  const architectName = (architect as { ref?: string; company_name: string } | null)?.company_name ?? ''
  const architectRef = (architect as { ref?: string; company_name: string } | null)?.ref ?? ''
  const choicesCount = ((sentBoard?.sent_snapshot as { lines?: unknown[] } | null)?.lines ?? []).length
  // أوّل ما يوصل: «وصلنا مطلبك» برقمه وملخّصه في أعلى الشاشة — والرسالة العابرة لا تتكرّر فوقها
  const fresh = status === 'new'
  const flashOk = fresh && (sp.ok === 'request_deposited' || sp.ok === 'project_sent') ? undefined : sp.ok
  const latest = offers[0] ?? null
  const offerPage = (offerId: string) => `/${locale}/citoyen/demandes/${id}/offre/${offerId}`
  const offerKinds = OFFER_HISTORY_KINDS as readonly string[]
  /**
   * Once the contract is signed, the answered offer it came from is one line in the contract's row (its full page one
   * tap away): the deal is said once (manager 10/12/2026, the request page on one screen). A «sent» offer, or one with
   * no contract yet, keeps its box.
   */
  const offerInContract = Boolean(card?.contract && latest && latest.status !== 'sent')
  /** the earlier offers of this request, folded under the latest one (its box, or the contract's row) */
  const previousOffers =
    offers.length > 1 ? (
      <details className="cx-meet">
        <summary>
          {t.clientOffer.previous} <span className="num">({formatNumber(offers.length - 1)})</span>
        </summary>
        <ul className="cx-hist">
          {offers.slice(1).map((o) => (
            <li key={o.id}>
              <Link href={offerPage(o.id)} className="cx-inline-link num">
                {ltr(o.ref)}
              </Link>
              <ClientOfferPill status={o.status} t={t} client />
              <span className="num">{formatMoney(o.amount_ht, locale)}</span>
              <AmountWords amount={o.amount_ht} locale={locale} block={false} />
              <small className="num">{formatDate(o.sent_at)}</small>
            </li>
          ))}
        </ul>
      </details>
    ) : null
  const place = nameOf(locale, governorates.find((g) => g.code === request.governorate_code))
  const canUpload = citizenCanUpload(status)
  const missing = canUpload ? Math.max(askedCount ?? 0, status === 'missing_documents' ? 1 : 0) : 0
  const docsPage = `/${locale}/citoyen/documents#req-${request.ref}`
  // finishes per project: right after sending, one question; then one row with this request's finishes
  const fin = x.fin
  const finishable = finishesOpen(request)
  const finishes = finishable ? (choicesBy.get(id) ?? null) : null
  const askFinishes = finishable && !finishes && sp.ok === 'request_deposited'
  const pickHere = (label: string, className: string, buttonId: string) => (
    <form action={pickProjectAction} className="cx-rq-pick">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="request_id" value={id} />
      <button type="submit" className={className} id={buttonId}>
        {label}
      </button>
    </form>
  )

  // ما كُتب ليُبلَّغ إليه: القرار، أو الوثائق الناقصة
  const teamNote = request.decision_note ?? (status === 'missing_documents' ? (history.find((h) => h.to_status === 'missing_documents')?.note ?? null) : null)

  // تفاصيل المطلب: ما قاله وما حسبه، في صندوق يتطوى (محلول كي يكون المطلب جديد)
  const details = (
    <dl className="cx-facts cx-facts--2">
      <div>
        <dt>{t.requests.housingType}</dt>
        <dd>{workLabel(request, t)}</dd>
      </div>
      <div>
        <dt>{t.requests.governorate}</dt>
        <dd>{place}</dd>
      </div>
      {/* a fence is measured in metres, already said in its type line: no empty «المساحة المطلوبة —» (10/12/2026) */}
      {(request.work_kind !== 'cloture' || !!request.desired_area_m2) && (
        <div>
          <dt>{t.requests.area}</dt>
          <dd>
            {request.desired_area_m2 ? (
              <>
                <span className="num">{formatQuantity(Number(request.desired_area_m2))}</span> {t.projects.squareMeters}
              </>
            ) : (
              '—'
            )}
          </dd>
        </div>
      )}
      {/* مسار الحريف (20/11/2026): ما قاله في «ابدأ مشروعك» */}
      {request.city && (
        <div>
          <dt>{t.works.city}</dt>
          <dd dir="auto">{request.city}</dd>
        </div>
      )}
      {request.floors !== null && (
        <div>
          <dt>{t.works.floors}</dt>
          <dd className="num">{formatQuantity(Number(request.floors))}</dd>
        </div>
      )}
      {request.budget_amount !== null && (
        <div>
          <dt>{t.works.budget}</dt>
          <dd className="num">{formatMoney(Number(request.budget_amount), locale)}</dd>
          <AmountWords amount={Number(request.budget_amount)} locale={locale} className="cx-words" />
        </div>
      )}
      {request.has_plan !== null && (
        <div>
          <dt>{t.works.hasPlan}</dt>
          <dd>{request.has_plan ? t.works.planYes : t.works.planNo}</dd>
        </div>
      )}
      {request.has_architect !== null && (
        <div>
          <dt>{t.journey.hasArchitect}</dt>
          <dd>{request.has_architect ? t.journey.architectYes : t.journey.architectNo}</dd>
        </div>
      )}
      {stageName && (
        <div>
          <dt>{t.journey.stageWanted}</dt>
          <dd>{stageName}</dd>
        </div>
      )}
      {method && (
        <div>
          <dt>{t.build.label}</dt>
          <dd>{nameOf(locale, method)}</dd>
        </div>
      )}
      {choicesCount > 0 && (
        <div>
          <dt>{t.journey.withChoices}</dt>
          <dd>
            <span className="num">{formatNumber(choicesCount)}</span> {t.journey.pieces}
          </dd>
        </div>
      )}
      {/* مستوى التشطيب: موش جوابو (الحريف ما يتسألش عليه، 18/11/2026) — «شنوّة طلبت» = اللي جاوب عليه هو برك (09/12/2026) */}
      {/* the model and the month he wants to start: the same as the card's popup (card.asked, his answers only) */}
      {card?.asked.model && (
        <div>
          <dt>{x.journey.facts.model}</dt>
          <dd>{locale === 'fr' ? card.asked.model.fr : card.asked.model.ar}</dd>
        </div>
      )}
      {wantedStartLabel(card?.asked.start, locale) && (
        <div>
          <dt>{x.journey.facts.start}</dt>
          <dd>{wantedStartLabel(card?.asked.start, locale)}</dd>
        </div>
      )}
      {result && (
        <div className="is-wide">
          <dt>{t.space.attachedSimulation}</dt>
          <dd>
            {t.sim.between} <span className="num">{formatMoney(Number(result.low ?? 0), locale)}</span> {t.sim.and}{' '}
            <span className="num">{formatMoney(Number(result.high ?? 0), locale)}</span>
          </dd>
          <AmountWords amount={Number(result.low ?? 0)} locale={locale} className="cx-words" />
          <AmountWords amount={Number(result.high ?? 0)} locale={locale} className="cx-words" />
        </div>
      )}
      {request.description && (
        <div className="is-wide">
          <dt>{t.requests.description}</dt>
          <dd className="cx-pre" dir="auto">
            {request.description}
          </dd>
        </div>
      )}
      {architectName && (
        <div className="is-wide">
          <dt>{t.journey.pickArchitect}</dt>
          <dd>
            {architectRef ? (
              <Link href={`/${locale}/partenaires/${partnerSlug(architectRef)}#architect-portfolio`} className="cx-inline-link">
                {architectName}
              </Link>
            ) : (
              architectName
            )}
          </dd>
          <details className="cx-meet">
            <summary>{t.nav.meetingRequestTitle}</summary>
            <form action={requestArchitectMeetingAction} className="es-form">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="request_id" value={request.id} />
              <label className="es-field">
                <span>{t.nav.meetingDate}</span>
                <input name="preferred_date" type="date" dir="ltr" min={todayIso()} className="es-input" />
              </label>
              <label className="es-field">
                <span>{t.nav.meetingMode}</span>
                <select name="meeting_mode" defaultValue="call" className="es-input">
                  <option value="call">{t.nav.meetingModes.call}</option>
                  <option value="visit">{t.nav.meetingModes.visit}</option>
                  <option value="video">{t.nav.meetingModes.video}</option>
                </select>
              </label>
              <label className="es-field">
                <span>{t.nav.meetingNote}</span>
                <input name="message" maxLength={1000} className="es-input" />
              </label>
              <button type="submit" className="es-btn es-btn-ink es-btn-sm">
                {t.nav.meetingSubmit}
              </button>
            </form>
          </details>
        </div>
      )}
    </dl>
  )

  /** a fold: its 3D icon, its name, how many, and what it holds once open */
  // `wide`: folded on a phone (one screen), always open from 1024px (styles/v4/client-space.css, ::details-content)
  const fold = (props: { id: string; ai: AiName; label: string; count?: number; hot?: string; open?: boolean; wide?: boolean; children: React.ReactNode }) => (
    <details className="cx-fold" id={props.id} open={props.open} data-wide-open={props.wide ? '' : undefined}>
      <summary>
        <Ai name={props.ai} size={26} />
        <b>{props.label}</b>
        {props.count !== undefined && <span className="cx-fold-n num">{formatNumber(props.count)}</span>}
        {props.hot && <span className="cx-state is-open">{props.hot}</span>}
      </summary>
      <div className="cx-fold-in">{props.children}</div>
    </details>
  )

  return (
    <div className="cx-rq">
      <header className="cx-head cx-head--row cx-rq-head">
        <h1>
          {workLabel(request, t)} <span className="cx-ref num">{ltr(request.ref)}</span>
        </h1>
        <span className={`cx-state ${tone}`} id="rq-state">
          {words?.word ?? statusLabels[status] ?? status}
        </span>
        <p className="cx-rq-meta">
          {place} · <span className="num">{formatDate(request.created_at)}</span>
        </p>
      </header>
      <Flash ok={flashOk} err={sp.err} t={t} />

      <div className="cx-rq-grid">
        <div className="cx-rq-main">
          {fresh && (
            <div id="request-received" className="cx-box cx-rq-got">
              <Ai name="flag" size={36} />
              <p>
                <b>{t.journey.receivedTitle}</b>
                <span>{t.journey.receivedBody}</span>
              </p>
            </div>
          )}

          {askFinishes && (
            <section id="rq-finishes-ask" className="cx-box cx-rq-fin">
              <Ai name="sofa" size={36} />
              <p>
                <b>{fin.askTitle}</b>
                <span>{fin.askBody}</span>
              </p>
              <div className="cx-rq-fin-acts">
                {/* more than one project: «لأيّا مشروع؟» first, in the page's sheet */}
                {finishReqs.length > 1 ? (
                  <SheetOpen target="cx-pick" className="es-btn es-btn-yellow es-btn-sm" id="rq-finishes-yes">
                    {fin.yes}
                  </SheetOpen>
                ) : (
                  pickHere(fin.yes, 'es-btn es-btn-yellow es-btn-sm', 'rq-finishes-yes')
                )}
                <Link href={`/${locale}/citoyen/demandes/${id}`} className="es-btn es-btn-line es-btn-sm" id="rq-finishes-no">
                  {fin.notNow}
                </Link>
              </div>
            </section>
          )}
          {askFinishes && finishReqs.length > 1 && (
            <Sheet id="cx-pick" title={fin.which} closeLabel={t.v4espaces.frame.close}>
              <p className="cx-pp-note">{fin.whichBody}</p>
              <ProjectPicker locale={locale} t={t} requests={finishReqs} choices={choicesBy} governorates={governorates} current={id} states={journeyStates(cards, t)} />
            </Sheet>
          )}

          {/* where it stands, what happens now, what the team wrote, and the one thing to do */}
          <section className="cx-box cx-rq-now" id="rq-now" aria-label={t.space.steps}>
            {journey && <JourneyLine journey={journey} t={t} />}
            {/* a new request: «وصلنا مطلبك» above already says it; otherwise the next step for HIM (journey.ts) — but
                «follow your site» is the site's row just below, with its reports and its button (said once, 10/12/2026) */}
            {!fresh && words && !(journey?.next === 'site' && siteSummary) && (
              <p className="cx-rq-say">
                <b>{t.v4espaces.home.next}:</b> {words.next}
              </p>
            )}

            {teamNote && (
              <p className={`cx-dnote${status === 'refused' || status === 'missing_documents' ? ' is-bad' : ''}`}>
                <b>{t.space.teamNote}</b>
                <span dir="auto">{teamNote}</span>
              </p>
            )}

            {/* ── الفريق يطلب تكملة المعطيات: النموذج التكميلي ── */}
            {FAMILY_FINANCE_FILE && request.details_requested_at && citizenCanUpload(status) && (
              <div id="complement" className="cx-rq-do">
                {request.details_submitted_at ? (
                  <>
                    <span>
                      {t.space.complementDone} <span className="num">{formatDate(request.details_submitted_at)}</span>
                    </span>
                    <Link href={`/${locale}/citoyen/demandes/${id}/complement`} className="es-btn es-btn-line es-btn-sm">
                      {t.common.edit}
                    </Link>
                  </>
                ) : (
                  <>
                    <span>
                      <b>{t.space.complementAsked}</b>
                      {request.details_note && <small dir="auto">{request.details_note}</small>}
                    </span>
                    <Link href={`/${locale}/citoyen/demandes/${id}/complement`} className="es-btn es-btn-yellow es-btn-sm">
                      {t.space.complementCta}
                    </Link>
                  </>
                )}
              </div>
            )}

            {missing > 0 && (
              <div className="cx-rq-do" id="rq-missing">
                <span>
                  <b>{fill(x.docs.missing, { n: formatNumber(missing) })}</b>
                  <small>{x.pages.documents}</small>
                </span>
                <Link href={docsPage} className="es-btn es-btn-yellow es-btn-sm">
                  {x.docs.send}
                </Link>
              </div>
            )}
          </section>

          {latest && !offerInContract && (
            <section id="offre" className={`cx-box cx-rq-offer${latest.status === 'sent' ? ' is-new' : ''}`} aria-label={t.clientOffer.title}>
              <div className="cx-rq-offer-top">
                <div className="cx-rq-offer-sum">
                  <small>{latest.status === 'sent' ? t.clientOffer.newOffer : t.clientOffer.title}</small>
                  <b id="offer-amount" className="num">
                    {formatMoney(latest.amount_ht, locale)}
                  </b>
                  <AmountWords amount={latest.amount_ht} locale={locale} className="cx-words" />
                </div>
                <ClientOfferPill status={latest.status} t={t} client />
              </div>
              <p className="cx-rq-meta">
                <span className="num">{ltr(latest.ref)}</span> · {t.clientOffer.sentOn} <span className="num">{formatDate(latest.sent_at)}</span>
                {latest.valid_until && (
                  <>
                    {' · '}
                    {t.clientOffer.validUntil} <span className="num">{formatDate(latest.valid_until)}</span>
                  </>
                )}
                {latest.duration_days !== null && (
                  <>
                    {' · '}
                    <OfferDuration days={latest.duration_days} advance={latest.advance_percent} t={t} inline />
                  </>
                )}
              </p>
              {latest.message && (
                <p className="cx-dnote">
                  <b>{t.clientOffer.teamMessage}</b>
                  <span dir="auto">{latest.message}</span>
                </p>
              )}
              <Link id="offer-see" href={offerPage(latest.id)} className="es-btn es-btn-ink es-btn-sm">
                {t.clientOffer.see}
              </Link>
              {previousOffers}
            </section>
          )}

          {/* the contract (journey.ts): signed, its amount with tax, its date — the same as the card's popup */}
          {card?.contract && (
            <section id="rq-contract" className="cx-box cx-rq-row" aria-label={x.home.contract}>
              <Ai name="handshake" size={34} />
              <p>
                <b>
                  {x.home.contract}
                  {card.contract.ttc !== null && (
                    <>
                      {' · '}
                      <span className="num">{formatMoney(card.contract.ttc, locale)}</span> <small>{x.home.withTax}</small>
                    </>
                  )}
                </b>
                <small>{fill(x.home.signedOn, { date: formatDate(card.contract.signedOn) })}</small>
                {card.contract.ttc !== null && <AmountWords amount={card.contract.ttc} locale={locale} className="cx-words" />}
                {/* signed: the offer it came from in one line, its full page one tap away (manager 10/12/2026) */}
                {offerInContract && latest && (
                  <small id="offre" className="cx-rq-from">
                    {t.clientOffer.title}{' '}
                    <Link id="offer-see" href={offerPage(latest.id)} className="cx-inline-link num">
                      {ltr(latest.ref)}
                    </Link>
                    {latest.duration_days !== null && (
                      <>
                        {' · '}
                        <OfferDuration days={latest.duration_days} advance={latest.advance_percent} t={t} inline />
                      </>
                    )}
                  </small>
                )}
              </p>
              <Link id="rq-contract-link" href={`/${locale}/citoyen/devis?demande=${id}`} className="es-btn es-btn-line es-btn-sm">
                {t.v4espaces.home.see}
              </Link>
              {offerInContract && previousOffers}
            </section>
          )}

          {siteSummary && (
            <section id="client-site" className="cx-box cx-rq-row" aria-label={t.clientSite.title}>
              <Ai name="crane" size={34} />
              <p>
                <b>{t.clientSite.title}</b>
                {siteSummary.count > 0 && siteSummary.last ? (
                  <small>
                    {t.clientSite.cardCount}: <span className="num">{formatNumber(siteSummary.count)}</span> · {t.clientSite.cardLast}:{' '}
                    <span className="num">{formatDate(siteSummary.last)}</span>
                  </small>
                ) : (
                  <small>{t.clientSite.cardEmpty}</small>
                )}
              </p>
              <Link id="client-site-link" href={`/${locale}/citoyen/demandes/${id}/chantier`} className="es-btn es-btn-ink es-btn-sm">
                {/* on a phone the button sits beside the text: «شوف», the full words stay its name */}
                <span className="sr-only sm:not-sr-only">{t.clientSite.cardCta}</span>
                <span className="sm:hidden" aria-hidden="true">
                  {t.v4espaces.home.see}
                </span>
              </Link>
            </section>
          )}

          {finishable && !askFinishes && (
            <section id="rq-finishes" className="cx-box cx-rq-row" aria-label={x.pages.choices}>
              <Ai name="sofa" size={34} />
              <p>
                <b>{x.pages.choices}</b>
                {finishes && finishes.pieces > 0 ? (
                  <>
                    <small>
                      {fill(countForm(locale, finishes.pieces, fin.choices), { n: formatNumber(finishes.pieces), total: formatMoney(finishes.amount, locale) })} · {finishes.status === 'sent' ? fin.sent : fin.cart}
                    </small>
                    <AmountWords amount={finishes.amount} locale={locale} className="cx-words" />
                  </>
                ) : (
                  <small>{x.hints.noChoices}</small>
                )}
              </p>
              {/* one clear button (owner 09/12/2026, point 2): «اختار حاجاتك» / «بدّل اختياراتك» / «شوف اختياراتك» */}
              <FinishesButton locale={locale} t={t} requestId={id} set={finishes} className="es-btn es-btn-ink es-btn-sm" id="rq-finishes-go" />
            </section>
          )}
        </div>

        <div className="cx-rq-side">
          {/* «وصلنا مطلبك»: the full summary, open on a computer while the request is new (folded while the finishes question
              shows); on a phone one tap away, so the page is one screen (client compact, 09/12/2026) */}
          {fold({ id: 'request-recap', ai: 'blueprint', label: t.requests.details, wide: fresh && !askFinishes, children: details })}

          {fold({
            id: 'documents',
            ai: 'upload',
            label: t.space.myDocuments,
            count: documents.length,
            hot: missing > 0 ? fill(x.docs.missing, { n: formatNumber(missing) }) : undefined,
            children: (
              <>
                {documents.length === 0 ? (
                  <p className="cx-dquiet">{t.requests.noDocuments}</p>
                ) : (
                  <ul className="cx-files">
                    {documents.map((d) => (
                      <li key={d.id}>
                        <a href={`/api/files/citizen/${d.id}`} target="_blank" rel="noopener" className="cx-file-row">
                          <Ai name="upload" size={22} />
                          <b dir="auto">{d.title}</b>
                          <small>
                            {(t.requests.documentKinds as Record<string, string>)[d.kind] ?? d.kind}
                            <span className="num cx-file-size" dir="ltr">
                              {fileTypeLabel(d.mime)} {sizeLabel(d.size_bytes)}
                            </span>
                          </small>
                          <i>{x.docs.see}</i>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                {canUpload ? (
                  <form action={uploadMyDocumentAction} className="es-form cx-rq-up">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="request_id" value={id} />
                    <label className="es-field">
                      <span>{t.purchases.documentKind}</span>
                      <select id="md-kind" name="kind" required defaultValue="identite" className="es-input">
                        {APPLICATION_DOCUMENT_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {t.requests.documentKinds[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="es-field">
                      <span>{t.space.docTitle}</span>
                      <small>{t.common.optional}</small>
                      <input id="md-title" name="title" maxLength={120} className="es-input" dir="auto" />
                    </label>
                    <label className="es-field is-wide">
                      <span>{t.common.file}</span>
                      <LargeFileInput id="md-file" name="file" kind="citizen" required accept={acceptOf('citizen')} labels={t.notify.bigFile} pick={t.v4espaces.frame.pick} />
                    </label>
                    <button type="submit" className="es-btn es-btn-ink es-btn-sm">
                      {t.space.uploadDoc}
                    </button>
                  </form>
                ) : (
                  <p className="cx-dquiet">{t.space.closedForDocs}</p>
                )}
                <Link href={docsPage} className="cx-inline-link">
                  {x.pages.documents}
                </Link>
              </>
            ),
          })}

          {fold({
            id: 'rq-history',
            ai: 'roadmap',
            label: t.requests.history,
            count: history.length,
            children:
              history.length === 0 ? (
                <p className="cx-dquiet">{t.requests.historyEmpty}</p>
              ) : (
                <ol className="cx-hist">
                  {history.map((h) => (
                    <li key={h.id}>
                      <small className="num">{formatDate(h.created_at)}</small>
                      <b dir="auto">
                        {h.kind === 'status'
                          ? statusWord(h.to_status, t)
                          : h.kind === 'document'
                            ? `${t.requests.historyKinds.document}: ${h.note ?? ''}`
                            : h.kind === 'details_request'
                              ? t.space.historyDetailsRequest
                              : offerKinds.includes(h.kind)
                                ? (t.clientOffer.history as Record<string, string>)[h.kind]
                                : t.space.historyDetailsSubmitted}
                      </b>
                      {(h.kind === 'status' || h.kind === 'details_request') && h.note && <span dir="auto">{h.note}</span>}
                    </li>
                  ))}
                </ol>
              ),
          })}
        </div>
      </div>
    </div>
  )
}
