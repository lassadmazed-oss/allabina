import Link from 'next/link'
import { BoardHow, BoardSummary, BoardTiles } from '@/components/client/ChoicesBoard'
import { Ai } from '@/components/espaces/Ai'
import JourneySteps from '@/components/JourneySteps'
import SubmitOnce from '@/components/SubmitOnce'
import { Flash } from '@/components/ui'
import { chooseArchitectAction, saveBoardAction, sendBoardAction } from '@/lib/actions/board'
import { requireCitizen } from '@/lib/auth'
import { getMyBoard } from '@/lib/board-queries'
import { HOUSING_TYPES } from '@/lib/citizens'
import { pickMethod } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import { formatPercentDrop, formatQuantity } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { journeySteps, simulatorQuery } from '@/lib/journey'
import { readCarried } from '@/lib/journey-carry'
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
 */
export default async function MyProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; modele?: string; nature?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.choices
  const x = t.v4espaces.cx
  const session = await requireCitizen(locale)

  // السرعة (25/11/2026): اللوحة والنموذج والمعماريين والطرق مع بعضهم، موش وحدة ورا وحدة
  const [board, { data: modelRow }, everyArchitect, methods, carriedCookie, hasBanks] = await Promise.all([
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
  ])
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
  // آخر خطوة في «ابدأ مشروعك»: الشريط نفسه، وما سبق يُرجع إليه بضغطة
  const simulator = board && draft && board.project.details_confirmed ? `/${locale}/simulateur?${simulatorQuery(board.project)}` : null

  const settingsForm = (submit: string) => (
    <form action={saveBoardAction} className="es-form cx-ch-form">
      <input type="hidden" name="locale" value={locale} />
      {model && <input type="hidden" name="model_id" value={model.id} />}
      <div id="b-nature" className="cx-ch-chips">
        {(['construction', 'amenagement'] as const).map((k) => (
          <Link
            key={k}
            href={`/${locale}/citoyen/projet?nature=${k}${model ? `&modele=${model.id}` : ''}#b-nature`}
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
                      {m.discount_rate > 0 && <span className="num">{formatPercentDrop(m.discount_rate)}</span>}
                    </span>
                  </label>
                ))}
              </div>
              {/* «النسبة على الأشغال الكبرى وحدها»: كان فمّا نسبة برك (البلوك نفس الكلفة من 05/12/2026) */}
              {methods.some((m) => m.discount_rate > 0) && <span className="cx-ch-hint">{t.build.applies}</span>}
            </fieldset>
          )}
        </>
      )}
      <button type="submit" className="es-btn es-btn-sm es-btn-ink cx-ch-save">
        {submit}
      </button>
    </form>
  )

  return (
    <div className="cx-rq cx-ch">
      {/* on a phone with a board, «اختر» in each tile and the steps' «التشطيبات» already open the catalogue */}
      <header className={`cx-head cx-head--row cx-rq-head cx-ch-head${board && draft ? ' is-board' : ''}`}>
        <h1>{x.pages.choices}</h1>
        <Link href={`/${locale}/choix`} className="es-btn es-btn-sm es-btn-yellow cx-new">
          {c.title}
        </Link>
      </header>
      {draft && board && (
        <JourneySteps
          t={t}
          className="cx-ch-steps"
          steps={journeySteps(board.project.work_kind)}
          current="send"
          hrefs={{ project: `/${locale}/commencer`, data: simulator && `${simulator}&edit=1#sim-steps`, estimate: simulator && `${simulator}#sim-steps`, choices: `/${locale}/choix` }}
        />
      )}
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {board && draft && !board.project.details_confirmed && (
        <p id="area-suggested" className="cx-dnote">
          {t.choices.areaSuggested}
        </p>
      )}

      {!board || (sent && model) ? (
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
                  <Link href={`/${locale}/citoyen/demandes/${board.project.request_id}`} className="es-btn es-btn-sm es-btn-ink">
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
                <Link id="board-send" href={`/${locale}/citoyen/demandes/nouvelle?travaux=construction&projet=1`} className="es-btn es-btn-yellow cx-ch-send">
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
