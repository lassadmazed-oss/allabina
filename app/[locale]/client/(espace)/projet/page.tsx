import Link from 'next/link'
import { BoardHow, BoardSummary, BoardTiles, categoryIcon } from '@/components/client/ChoicesBoard'
import ProjectPicker, { ProjectLine, placeOf } from '@/components/client/ProjectPicker'
import { Ai } from '@/components/espaces/Ai'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { SHOP_ID, ShopBody, ShopOpen, type ShopTexts } from '@/components/espaces/client/ShopSheet'
import SubmitOnce from '@/components/SubmitOnce'
import { Flash } from '@/components/ui'
import { chooseArchitectAction, pickProjectAction, saveBoardAction, sendBoardAction } from '@/lib/actions/board'
import { requireCitizen } from '@/lib/auth'
import { getMyBoard, getMyCartFor, getMySentBoardFor, looseCartPieces, myRequestChoices } from '@/lib/board-queries'
import { getCatalogue } from '@/lib/choice-queries'
import { articleIn } from '@/lib/french-text'
import { HOUSING_TYPES } from '@/lib/citizens'
import { getFinishRequests, type FinishRequest } from '@/lib/client-space'
import { journeyStates } from '@/components/espaces/client/ProjectsHome'
import { getProjectCards } from '@/components/espaces/client/projects'
import { extraRate, pickMethod } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import { formatDate, formatNumber, formatPercentDrop, formatPercentRise, formatQuantity } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import { readCarried } from '@/lib/journey-carry'
import { getGovernorates } from '@/lib/queries'
import { getDirectory } from '@/lib/partner-queries'
import { partnerSlug } from '@/lib/partners'
import { AREA_MAX, AREA_MIN, FLOORS_MAX } from '@/lib/simulator'
import { sb } from '@/lib/supabase'
import { SPACE_KINDS, isSpaceKind, workLabel } from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4espaces.cx.pages.choices }
}

/**
 * «اختياراتي» — لوحة الحريف (المرحلة 3 من وجهة صاحب المشروع، 18/11/2026).
 *
 * «كلّ كليون عندو انترفاس ينجّم يقعد هو ومرتو يديفلوبي ويختار»: معطيات الدار، اختياراته
 * من الكاتالوج، معماريه، والتقدير الذي يتبع — ثمّ «ابعث مشروعي للَّبنة».
 * اللوحة تُقرأ من الجلسة: لا معرّف مشروع في العنوان.
 *
 * Compact (owner 08/12/2026: «more compact, takes less space, better organised»): one box with the house, the total
 * and the one action; the categories as small tiles; the architect, the share link and how the total adds up folded.
 * «معطياتي» left this page: they live in «الإعدادات» (/profil).
 *
 * Finishes per project (owner 08/12/2026): with requests, the page is the finishes of ONE of them — «لأيّا مشروع؟»
 * first (ProjectPicker), then that project's cart, its line («DEM-00002 · فيلا · المنستير») in place of the five
 * steps, and «ابعث اختياراتي» (sendBoardAction freezes it on that request). `?demande=` opens one: its cart, else its
 * newest sent set, read-only, with «بدّل اختياراتك» (a new cart copied from it), else the question before the cart with
 * no request becomes its cart. One open cart per request (09/12/2026): every form of a project's cart sends its request.
 * A client with no request keeps the board as it was.
 */
export default async function MyProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; modele?: string; nature?: string; demande?: string; catalogue?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.choices
  const x = t.v4espaces.cx
  const session = await requireCitizen(locale)

  // the chooser «لأيّا مشروع؟» says each project's state in the words of «مشروعي» (journey.ts): read only when it shows.
  // Speed (09/12/2026, report #1 C2): its cards start as soon as his requests are known, with the rest — they waited
  // alone between this round and the next.
  const finishRead = getFinishRequests(session.citizenId)
  const cardsRead = finishRead.then((reqs) => (reqs.length > 1 ? getProjectCards(session.citizenId) : null))
  // السرعة (25/11/2026): اللوحة والنموذج والمعماريين والطرق مع بعضهم، موش وحدة ورا وحدة
  const [board, { data: modelRow }, everyArchitect, methods, carriedCookie, hasBanks, finishReqs, choicesBy, governorates, cards] = await Promise.all([
    getMyBoard(session.citizenId),
    // انطلاقٌ من نموذج: معطياته تُقترح في النموذج (والحريف يؤكّدها)
    sp.modele && isUuid(sp.modele)
      ? sb().from('house_models').select('id, title_ar, title_fr, housing_type, area_m2, floors').eq('id', sp.modele).eq('status', 'published').maybeSingle()
      : Promise.resolve({ data: null }),
    getDirectory({ trade: 'architecte' }),
    getConstructionMethods(),
    readCarried(),
    // فضاء الحريف يقرا من القاعدة مباشرة، موش من حافظة الواجهة (tests/vitesse.test.ts)
    getDirectory({ trade: 'banque' }).then((banks) => banks.length > 0),
    finishRead,
    myRequestChoices(session.citizenId),
    getGovernorates(),
    cardsRead,
  ])
  const states = cards ? journeyStates(cards, t) : undefined
  const fin = x.fin
  // finishes per project, one open cart per request (09/12/2026): the project asked by the address (his own, open) —
  // its cart, else the newest set he sent — else the cart he works on (the one he touched last), and what to show
  const tiedId = board?.project.status === 'draft' ? board.project.request_id : null
  const asked = sp.demande && isUuid(sp.demande) ? (finishReqs.find((r) => r.id === sp.demande) ?? null) : null
  const askedSet = asked ? (choicesBy.get(asked.id) ?? null) : null
  const [sentFor, askedCart, loosePieces] = await Promise.all([
    asked && askedSet?.status === 'sent' ? getMySentBoardFor(session.citizenId, asked.id) : null,
    asked && askedSet?.status === 'draft' ? (asked.id === tiedId ? board : getMyCartFor(session.citizenId, asked.id)) : null,
    asked && !askedSet ? looseCartPieces(session.citizenId) : 0,
  ])
  const cartFor = askedCart ?? (!asked && tiedId ? board : null)
  const cartReq = askedCart ? asked : !asked && tiedId ? (finishReqs.find((r) => r.id === tiedId) ?? null) : null
  const mode: 'sent' | 'confirm' | 'cart' | 'pick' | 'board' = sentFor
    ? 'sent'
    : cartFor && cartReq
      ? 'cart'
      : asked
        ? 'confirm'
        : finishReqs.length > 0 && !sp.modele
          ? 'pick'
          : 'board'
  const project = mode === 'sent' ? asked : mode === 'cart' ? cartReq : null
  // picking stays in the space (owner 09/12/2026, point 4): a request's cart has the catalogue as a sheet over it
  const catalogue = mode === 'cart' ? await getCatalogue() : []
  const placeLine = (r: FinishRequest) => <ProjectLine r={r} place={placeOf(r, governorates, locale)} t={t} />

  const draft = board?.project.status === 'draft'
  const sent = board?.project.status === 'sent'
  const model = sent ? null : modelRow
  const architects = draft ? everyArchitect : []
  // مسار واحد (21/11/2026): من حسب داره زائراً ثمّ عمل حسابه ولا لوحة له بعد، نموذجه يُقترح بما حمله من التقدير
  const carried = !board && !model ? carriedCookie : null
  const methodCode = board?.method?.code ?? pickMethod(methods, carried?.construction_method ?? '')?.code ?? ''

  const house = model
    ? { type: model.housing_type as string, area: Number(model.area_m2), floors: Number(model.floors) }
    : board
      ? { type: board.project.housing_type as string, area: board.project.area_m2, floors: board.project.floors }
      : carried
        ? { type: carried.housing_type, area: carried.area_m2, floors: carried.floors }
        : { type: 'maison', area: 120, floors: 1 }
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)
  // دار أو تهيئة محلّ: زرّ يبدّل النموذج (شاشة أخرى، لا خانات تختفي بشفرة في المتصفّح)
  const nature: 'construction' | 'amenagement' = sp.nature === 'amenagement' || sp.nature === 'construction' ? sp.nature : model ? 'construction' : (board?.project.work_kind ?? carried?.work_kind ?? 'construction')
  const shop = nature === 'amenagement'
  const spaceFrom = board?.project.space_kind ?? carried?.space_kind ?? ''
  const space = isSpaceKind(spaceFrom) ? spaceFrom : SPACE_KINDS[0]
  const settingsForm = (submit: string, requestId?: string) => (
    <form action={saveBoardAction} className="es-form cx-ch-form">
      <input type="hidden" name="locale" value={locale} />
      {requestId && <input type="hidden" name="request_id" value={requestId} />}
      {model && <input type="hidden" name="model_id" value={model.id} />}
      <div id="b-nature" className="cx-ch-chips">
        {(['construction', 'amenagement'] as const).map((k) => (
          <Link
            key={k}
            href={`/${locale}/client/projet?nature=${k}${model ? `&modele=${model.id}` : ''}#b-nature`}
            aria-current={k === nature ? 'true' : undefined}
            className={`cx-ch-chip${k === nature ? ' is-on' : ''}`}
          >
            {t.works.kinds[k]}
          </Link>
        ))}
      </div>
      {shop ? (
        <div className="cx-ch-fields is-two">
          <input type="hidden" name="work_kind" value="amenagement" />
          <input type="hidden" name="housing_type" value="autre" />
          <input type="hidden" name="floors" value="1" />
          <label className="es-field">
            <span>{t.works.space}</span>
            <select id="b-space" name="space_kind" defaultValue={space} className="es-input">
              {SPACE_KINDS.map((s) => (
                <option key={s} value={s}>
                  {t.works.spaces[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="es-field">
            <span>{t.works.surface}</span>
            <input id="b-area" name="area_m2" type="number" dir="ltr" required min={AREA_MIN} max={AREA_MAX} step="any" defaultValue={house.area} className="es-input" />
          </label>
        </div>
      ) : (
        <>
          <div className="cx-ch-fields">
            <label className="es-field">
              <span>{t.sim.step1}</span>
              <select id="b-type" name="housing_type" defaultValue={house.type} className="es-input">
                {HOUSING_TYPES.map((h) => (
                  <option key={h} value={h}>
                    {t.requests.types[h]}
                  </option>
                ))}
              </select>
            </label>
            <label className="es-field">
              <span>{t.sim.area}</span>
              <input id="b-area" name="area_m2" type="number" dir="ltr" required min={AREA_MIN} max={AREA_MAX} step="any" defaultValue={house.area} className="es-input" />
            </label>
            <label className="es-field">
              <span>{t.sim.floors}</span>
              <select id="b-floors" name="floors" defaultValue={house.floors} className="es-input">
                {Array.from({ length: FLOORS_MAX }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {floorLabel(n)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!shop && methods.length > 1 && (
            <fieldset id="b-methods" className="cx-ch-methods">
              <legend>{t.build.label}</legend>
              <div className="cx-ch-chips">
                {methods.map((m) => (
                  <label key={m.code} className="cx-ch-radio">
                    <input type="radio" name="construction_method" value={m.code} defaultChecked={m.code === methodCode} className="sr-only" />
                    <span className="cx-ch-chip">
                      {nameOf(locale, m)}
                      {m.discount_rate !== 0 && <span className="num">{m.discount_rate > 0 ? formatPercentDrop(m.discount_rate) : formatPercentRise(extraRate(m))}</span>}
                    </span>
                  </label>
                ))}
              </div>
              {/* «النسبة على الأشغال الكبرى وحدها»: كان فمّا نسبة برك (البلوك نفس الكلفة من 05/12/2026) */}
              {methods.some((m) => m.discount_rate !== 0) && <span className="cx-ch-hint">{t.build.applies}</span>}
            </fieldset>
          )}
        </>
      )}
      <button type="submit" className="es-btn es-btn-sm es-btn-ink cx-ch-save">
        {submit}
      </button>
    </form>
  )

  const err = t.err as Record<string, string>
  const shopTexts: ShopTexts = {
    // the space's word is «سلّتي» (the catalogue's own page says «مشروعي»)
    add: c.addToProject,
    inProject: c.inProject,
    pendingPick: t.basket.pendingPick,
    added: fin.shop.added,
    removed: fin.shop.removed,
    seeCart: fin.shop.seeCart,
    generic: err.generic,
    errors: Object.fromEntries(['choice_client_only', 'not_found', 'article_gone', 'basket_full', 'project_missing'].map((code) => [code, err[code] ?? err.generic])),
    cart: fin.shop.cart,
    total: fin.total,
    confirm: fin.shop.confirm,
    confirmNote: fin.shop.confirmNote,
    emptyCart: fin.shop.emptyCart,
    emptyCategory: fin.shop.emptyCategory,
    less: fin.shop.less,
    more: fin.shop.more,
    quantity: c.quantity,
    remove: c.remove,
    by: c.by,
    units: c.unit,
    measure: fin.shop.measure,
  }
  /** the catalogue over the cart: its categories as tabs, the published pieces, his lines with the server's amounts */
  const shopSheet = (view: NonNullable<typeof board>, r: FinishRequest) => (
    <Sheet id={SHOP_ID} title={fin.pickMine} kicker={r.ref} closeLabel={t.v4espaces.frame.close} wide tall keepOnMove param={sp.catalogue ? 'catalogue' : undefined}>
      <ShopBody
        locale={locale}
        project={r.id}
        back={`/${locale}/client/projet?demande=${r.id}`}
        categories={view.categories
          .filter((cat) => cat.is_active || view.lines.some((l) => l.category_code === cat.code))
          .map((cat) => ({ code: cat.code, name: nameOf(locale, cat), icon: categoryIcon(cat.code) }))}
        articles={catalogue.map((raw) => {
          const a = articleIn(locale, raw)
          return { id: a.article_id, ref: a.ref, category: a.category_code, name: a.name, company: a.company_name, cover: a.cover, price: a.price, mode: a.quantity_mode }
        })}
        lines={view.lines.map((l) => ({ id: l.article_id, name: l.name, category: l.category_code, cover: l.cover, quantity: l.quantity, mode: l.quantity_mode, amount: l.amount, available: l.available }))}
        total={view.totals.choices}
        start={sp.catalogue === 'panier' ? 'cart' : null}
        texts={shopTexts}
      />
    </Sheet>
  )

  /** the cart of one project, or the set sent with it (read-only) */
  const projectView = (view: NonNullable<typeof board>, r: FinishRequest, editable: boolean) => {
    const has = view.lines.some((l) => l.available)
    const shopView = view.project.work_kind === 'amenagement'
    return (
      <div className="cx-ch-grid is-cart" data-request={r.ref}>
        <BoardSummary
          lines={view.lines}
          categories={view.categories}
          totals={view.totals}
          taxMode={view.tax_mode}
          locale={locale}
          t={t}
          amenagement={shopView}
          cart
          house={
            <>
              <b id="cx-project-line">{placeLine(r)}</b>
              <small>
                <span className="num">{formatQuantity(view.project.area_m2)}</span> {t.projects.squareMeters}
                {!shopView && ` · ${floorLabel(view.project.floors)}`}
              </small>
            </>
          }
          action={
            finishReqs.length > 1 ? (
              <SheetOpen target="cx-pick" className="cx-ch-go" id="cx-pick-open">
                {fin.change}
              </SheetOpen>
            ) : null
          }
          form={editable && !view.project.details_confirmed ? settingsForm(c.update, r.id) : undefined}
          formOpen
        >
          {!editable ? (
            <div className="cx-rq-do cx-ch-sent" id="cx-sent">
              <span>{fill(fin.sentOn, { date: formatDate((view.project.sent_at ?? '').slice(0, 10)) })}</span>
              {/* «بدّل اختياراتك» (owner 09/12/2026): a new cart copied from this set; this one stays as it was sent */}
              <form action={pickProjectAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="request_id" value={r.id} />
                <input type="hidden" name="change" value="1" />
                <button type="submit" id="cx-sent-change" className="es-btn es-btn-sm es-btn-yellow">
                  {fin.changeMine}
                </button>
              </form>
              <Link href={`/${locale}/client/demandes/${r.id}`} className="es-btn es-btn-sm es-btn-ink">
                {c.seeRequest}
              </Link>
            </div>
          ) : view.project.details_confirmed ? (
            <form action={sendBoardAction} className="cx-ch-sendform">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="request_id" value={r.id} />
              <SubmitOnce id="board-send" disabled={!has} className="es-btn es-btn-yellow cx-ch-send" pendingLabel={t.common.sending}>
                {fin.send}
              </SubmitOnce>
              {!has && (
                <p id="board-send-empty" className="cx-ch-hint">
                  {fin.empty}
                </p>
              )}
            </form>
          ) : (
            <p className="cx-ch-hint">{t.err.details_required}</p>
          )}
        </BoardSummary>
        <BoardTiles lines={view.lines} categories={view.categories} locale={locale} t={t} editable={editable} shop={editable} project={r.id} />
        {editable && shopSheet(view, r)}
        <div className="cx-rq-side cx-ch-side">
          <details id="board-share" className="cx-fold">
            <summary>
              <Ai name="mail" size={28} />
              <b>{c.share}</b>
            </summary>
            <div className="cx-fold-in">
              <p className="cx-ch-note">{c.shareHint}</p>
              <p className="cx-ch-link" dir="ltr">
                {`/${locale}/projet/${view.project.share_token}`}
              </p>
              <Link href={`/${locale}/projet/${view.project.share_token}`} className="es-btn es-btn-sm es-btn-line cx-ch-open">
                {c.share}
              </Link>
            </div>
          </details>
          {hasBanks && (
            <Link href={`/${locale}/financement`} className="cx-box cx-ch-bank">
              <Ai name="wallet" size={28} />
              <b>{t.bank.boardCta}</b>
            </Link>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="cx-rq cx-ch">
      {/* on a phone with a board, «اختر» in each tile already opens the catalogue */}
      <header className={`cx-head cx-head--row cx-rq-head cx-ch-head${mode === 'cart' || (mode === 'board' && board && draft) ? ' is-board' : ''}`}>
        <h1>{x.pages.choices}</h1>
        {mode === 'cart' ? (
          <ShopOpen className="es-btn es-btn-sm es-btn-yellow cx-new" id="cx-shop-open">
            {fin.pickMine}
          </ShopOpen>
        ) : (
          <Link href={`/${locale}/choix`} className="es-btn es-btn-sm es-btn-yellow cx-new">
            {c.title}
          </Link>
        )}
      </header>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {((mode === 'cart' && cartFor && !cartFor.project.details_confirmed) || (mode === 'board' && board && draft && !board.project.details_confirmed)) && (
        <p id="area-suggested" className="cx-dnote">
          {t.choices.areaSuggested}
        </p>
      )}

      {finishReqs.length > 1 && (mode === 'cart' || mode === 'sent') && (
        <Sheet id="cx-pick" title={fin.which} closeLabel={t.v4espaces.frame.close}>
          <p className="cx-pp-note">{fin.whichBody}</p>
          <ProjectPicker locale={locale} t={t} requests={finishReqs} choices={choicesBy} governorates={governorates} current={project?.id ?? null} states={states} />
        </Sheet>
      )}

      {mode === 'pick' ? (
        <section id="cx-which" className="cx-box cx-pp-box">
          <div className="cx-pp-head">
            <Ai name="sofa" size={34} />
            <p>
              <b>{fin.which}</b>
              <small>{fin.whichBody}</small>
            </p>
          </div>
          <ProjectPicker locale={locale} t={t} requests={finishReqs} choices={choicesBy} governorates={governorates} current={null} states={states} />
        </section>
      ) : mode === 'confirm' && asked ? (
        <section id="cx-move" className="cx-box cx-ch-move">
          <div className="cx-ch-house">
            <Ai name="sofa" size={30} />
            <p>
              <b>{fill(fin.forTitle, { ref: asked.ref })}</b>
              <small>{placeLine(asked)}</small>
            </p>
          </div>
          {/* the cart with no request (what he picked in the catalogue first) becomes this project's: asked once */}
          {loosePieces > 0 && (
            <p className="cx-dnote" id="cx-move-note">
              {fill(fin.move, { n: formatNumber(loosePieces) })}
            </p>
          )}
          <div className="cx-ch-acts">
            <form action={pickProjectAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="request_id" value={asked.id} />
              <input type="hidden" name="confirm" value="1" />
              <button type="submit" id="cx-move-yes" className="es-btn es-btn-yellow">
                {fin.yes}
              </button>
            </form>
            <Link href={`/${locale}/client/projet`} className="es-btn es-btn-line">
              {fin.cancel}
            </Link>
          </div>
        </section>
      ) : mode === 'sent' && sentFor && project ? (
        projectView(sentFor, project, false)
      ) : mode === 'cart' && cartFor && project ? (
        projectView(cartFor, project, true)
      ) : !board || (sent && model) ? (
        <section id="board-start" className="cx-box cx-ch-start">
          <div className="cx-ch-house">
            <Ai name="house" size={30} />
            <p>
              <b>{c.start}</b>
              <small>{model ? `${c.fromModel}: ${locale === 'ar' ? model.title_ar : model.title_fr}` : c.boardEmpty}</small>
            </p>
          </div>
          {settingsForm(c.start)}
        </section>
      ) : (
        <div className="cx-ch-grid">
          <BoardSummary
            lines={board.lines}
            categories={board.categories}
            totals={board.totals}
            taxMode={board.tax_mode}
            locale={locale}
            t={t}
            amenagement={board.project.work_kind === 'amenagement'}
            house={
              <>
                {board.project.work_kind === 'amenagement' ? (
                  <b>
                    {workLabel(board.project, t)} · <span className="num">{formatQuantity(board.project.area_m2)}</span> {t.projects.squareMeters}
                  </b>
                ) : (
                  <b>
                    {t.requests.types[board.project.housing_type]} · <span className="num">{formatQuantity(board.project.area_m2)}</span> {t.projects.squareMeters} · {floorLabel(board.project.floors)}
                    {board.method && ` · ${nameOf(locale, board.method)}`}
                  </b>
                )}
                {board.model && (
                  <small>
                    {c.fromModel}: {locale === 'ar' ? board.model.title_ar : board.model.title_fr}
                  </small>
                )}
              </>
            }
            form={
              draft && (
                <>
                  {board.model && (
                    <Link href={`/${locale}/modeles/${board.model.slug}`} className="cx-inline-link">
                      {c.fromModel}: {locale === 'ar' ? board.model.title_ar : board.model.title_fr}
                    </Link>
                  )}
                  {settingsForm(c.update)}
                </>
              )
            }
            formOpen={Boolean(sp.nature || model || !board.project.details_confirmed)}
          >
            {sent && (
              <p className="cx-rq-do cx-ch-sent">
                <span>{c.sentNote}</span>
                {board.project.request_id && (
                  <Link href={`/${locale}/client/demandes/${board.project.request_id}`} className="es-btn es-btn-sm es-btn-ink">
                    {c.seeRequest}
                  </Link>
                )}
              </p>
            )}
            {/*
              الدار (23/11/2026): «ابعث» يفتح شاشة «ابعثلنا» (وين الأرض، عندك بلان؟ عندك معماري؟) — وتُبعث ولو
              بلا تشطيبات: «ما نحبّش نختار تشطيبات، هي أوبسيون … ما تخلّينيش ندور في سيركل فيسيو».
              المحلّ كلفته اختياراته: يُبعث من هنا، وبقطعة واحدة على الأقلّ.
            */}
            {draft && board.project.work_kind !== 'amenagement' &&
              (board.project.details_confirmed ? (
                <Link id="board-send" href={`/${locale}/client/demandes/nouvelle?travaux=construction&projet=1`} className="es-btn es-btn-yellow cx-ch-send">
                  {c.send}
                </Link>
              ) : (
                <p className="cx-ch-hint">{t.err.details_required}</p>
              ))}
            {draft && board.project.work_kind !== 'amenagement' && board.project.details_confirmed && !board.lines.some((l) => l.available) && (
              <p id="board-send-empty" className="cx-ch-hint">
                {t.journey.emptyBasketOk}
              </p>
            )}
            {draft && board.project.work_kind === 'amenagement' && (
              <form action={sendBoardAction} className="cx-ch-sendform">
                <input type="hidden" name="locale" value={locale} />
                <SubmitOnce disabled={!board.lines.some((l) => l.available)} className="es-btn es-btn-yellow cx-ch-send" pendingLabel={t.common.sending}>
                  {c.send}
                </SubmitOnce>
                {!board.lines.some((l) => l.available) && <p className="cx-ch-hint">{t.err.project_empty}</p>}
              </form>
            )}
          </BoardSummary>
          <BoardTiles lines={board.lines} categories={board.categories} locale={locale} t={t} editable={draft} />

          <div className="cx-rq-side cx-ch-side">
            <div id="architecte" className="scroll-mt-4">
              <details className="cx-fold">
                <summary>
                  <Ai name="compass" size={28} />
                  <span className="cx-ch-sline">
                    <b>{c.architect}</b>
                    <small>{board.architect ? board.architect.company_name : c.noArchitect}</small>
                  </span>
                  {architects.length > 0 && (
                    <span className="cx-fold-n num" aria-label={c.architects}>
                      {architects.filter((a) => a.supplier_id !== board.project.architect_id).length}
                    </span>
                  )}
                </summary>
                <div className="cx-fold-in">
                  <p className="cx-ch-note">{c.architectHint}</p>
                  {board.architect && (
                    <div className="cx-ch-arch is-mine">
                      <Link href={`/${locale}/partenaires/${partnerSlug(board.architect.ref)}`}>{board.architect.company_name}</Link>
                      {draft && (
                        <form action={chooseArchitectAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="architect_id" value="" />
                          <button type="submit" className="es-btn es-btn-sm es-btn-line cx-ch-remove">
                            {c.remove}
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                  {draft && architects.length > 0 && (
                    <ul id="architects" className="cx-ch-archs">
                      {architects
                        .filter((a) => a.supplier_id !== board.project.architect_id)
                        .map((a) => (
                          <li key={a.supplier_id} className="cx-ch-arch">
                            <Link href={`/${locale}/partenaires/${partnerSlug(a.ref)}`}>{a.company_name}</Link>
                            <form action={chooseArchitectAction}>
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="architect_id" value={a.supplier_id} />
                              <button type="submit" className="es-btn es-btn-sm es-btn-line">
                                {c.chooseArchitect}
                              </button>
                            </form>
                          </li>
                        ))}
                    </ul>
                  )}
                  {draft && architects.length === 0 && !board.architect && (
                    <Link href={`/${locale}/partenaires?metier=architecte`} className="cx-inline-link">
                      {c.architects}
                    </Link>
                  )}
                </div>
              </details>
            </div>

            <details id="board-share" className="cx-fold">
              <summary>
                <Ai name="mail" size={28} />
                <b>{c.share}</b>
              </summary>
              <div className="cx-fold-in">
                <p className="cx-ch-note">{c.shareHint}</p>
                {/* بلا صنف «num»: هو يمنع انكسار السطر، والرمز أطول من شاشة الهاتف */}
                <p id="share-link" className="cx-ch-link" dir="ltr">
                  {`/${locale}/projet/${board.project.share_token}`}
                </p>
                <Link href={`/${locale}/projet/${board.project.share_token}`} className="es-btn es-btn-sm es-btn-line cx-ch-open">
                  {c.share}
                </Link>
              </div>
            </details>

            <BoardHow totals={board.totals} taxMode={board.tax_mode} locale={locale} t={t} amenagement={board.project.work_kind === 'amenagement'} />

            {/* «شوف البنوك الشريكة» كي يكون فمّا بنك شريك برك (أوديت 06/12/2026) */}
            {hasBanks && (
              <Link href={`/${locale}/financement`} className="cx-box cx-ch-bank">
                <Ai name="wallet" size={28} />
                <b>{t.bank.boardCta}</b>
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
